/**
 * 相关会话 (Related conversations) — Host half.
 *
 * After each normally completed turn, a lightweight default-model call extracts
 * a few search queries. Those queries are used to search local historical
 * sessions (title, user prompt, assistant response only) through DSH's
 * `sessionSearch` service. Up to three related root sessions are stored for
 * the turn and offered to the Client half for display under the reply.
 */
export const name = 'related-sessions'
export const inject = ['storage', 'webServer']

const UNIT_NAME = 'session_recall'
const API_PATH = '/api/related-sessions'
const MAX_BODY_BYTES = 96 * 1024
const MAX_QUERIES = 4
const MAX_SESSIONS = 3
const MAX_STORED_TURNS = 120
const SNAPSHOT_TURNS = 40
const MAX_RELATED_TITLE = 100
const MAX_RELATED_SNIPPET = 180
const SEARCH_LIMIT = 24
const MANUAL_SEARCH_LIMIT = 8
const MAX_HIDDEN_SESSIONS = 500
const PRIVATE_MARKERS = ['[私密]', '[private]', '[no-recall]', '[不参与回忆]']
const VALID_SCOPES = new Set(['global', 'workspace'])

const REDACTIONS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED PRIVATE KEY]'],
  [/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED]'],
  [/\b(?:sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{8,}|xox[baprs]-[A-Za-z0-9-]{8,}|AKIA[0-9A-Z]{12,})\b/g, '[REDACTED CREDENTIAL]'],
  [/\b(password|passwd|pwd|secret|token|api[_-]?key)\s*[:=]\s*[^\s,;]{4,}/gi, '$1=[REDACTED]'],
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[已隐藏邮箱]'],
]

function redactText(value) {
  let text = String(value ?? '')
  for (const [pattern, replacement] of REDACTIONS) text = text.replace(pattern, replacement)
  return text
}

function isPrivateTitle(value) {
  const text = String(value ?? '')
  return PRIVATE_MARKERS.some((marker) => text.includes(marker))
}

function normalizeHidden(value) {
  const out = []
  if (!Array.isArray(value)) return out
  for (const entry of value) {
    if (typeof entry !== 'string' || !entry || out.includes(entry)) continue
    out.push(entry)
    if (out.length >= MAX_HIDDEN_SESSIONS) break
  }
  return out
}

function sanitizeRecord(record, hidden) {
  if (!record || typeof record !== 'object' || !Array.isArray(record.sessions)) return null
  const sessions = []
  const seen = new Set()
  for (const session of record.sessions) {
    if (!session || typeof session.sessionId !== 'string' || seen.has(session.sessionId)) continue
    if (hidden && hidden.has(session.sessionId)) continue
    const rawTitle = String(session.title ?? '（未命名会话）')
    if (isPrivateTitle(rawTitle)) continue
    seen.add(session.sessionId)
    sessions.push({
      sessionId: session.sessionId,
      title: clampText(redactText(rawTitle), MAX_RELATED_TITLE),
      snippet: clampText(redactText(session.snippet ?? ''), MAX_RELATED_SNIPPET),
      field: typeof session.field === 'string' ? session.field : '',
      matchedAt: Number.isFinite(session.matchedAt) ? session.matchedAt : null,
      cwd: typeof session.cwd === 'string' ? session.cwd : null,
    })
    if (sessions.length >= MAX_SESSIONS) break
  }
  if (sessions.length === 0) return null
  const { queries: _queries, ...rest } = record
  return { ...rest, sessions }
}

const RECALL_SYSTEM_PROMPT = [
  '你是「相关会话」插件的后台检索词提取器。读刚刚结束的一轮对话，给出用于在本机历史会话中检索相关旧对话的关键词。',
  '只输出一个 JSON 对象：{"queries":["..."]}。不要 Markdown 代码块，不要解释。没有可检索主题时输出 {"queries":[]}。',
  '给出 1–4 个短关键词，每个 2–20 字，按重要性排序；优先公司/股票/项目/产品/主题的专有名词、股票代码或别名；避免“投资”“问题”“怎么”“这个”等过于宽泛的词。只输出关键词，不要句子。',
  '只依据对话里实际出现的主题；不要编造实体，不要摘要对话，不要给出建议。',
].join('\n')

function httpError(message, status = 400) {
  const error = new Error(message)
  error.status = status
  return error
}

function sendJson(res, status, body) {
  if (res.writableEnded || res.destroyed) return
  const text = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.end(text)
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let tooLarge = false
    req.on('data', (chunk) => {
      if (tooLarge) return
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        tooLarge = true
        chunks.length = 0
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooLarge) return reject(httpError('请求内容太大', 413))
      if (size === 0) return resolve({})
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return reject(httpError('请求格式不正确'))
        }
        resolve(parsed)
      } catch {
        reject(httpError('请求不是有效的 JSON'))
      }
    })
    req.on('error', reject)
  })
}

function clampText(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

function queryList(value) {
  let list = value
  if (typeof list === 'string') list = list.split(/[\n,，、;；]+/)
  if (!Array.isArray(list)) return []
  const out = []
  for (const entry of list) {
    let raw = entry
    if (entry && typeof entry === 'object') raw = entry.query ?? entry.text ?? entry.keyword ?? ''
    const text = clampText(raw, 24)
    if (text.length < 2 || out.includes(text)) continue
    out.push(text)
    if (out.length >= MAX_QUERIES) break
  }
  return out
}

function parseQueries(raw) {
  if (typeof raw !== 'string') return { queries: [], parsed: false }
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim()
  let parsed = null
  try {
    parsed = JSON.parse(text)
  } catch {
    const objectStart = text.indexOf('{')
    const objectEnd = text.lastIndexOf('}')
    if (objectStart >= 0 && objectEnd > objectStart) {
      try { parsed = JSON.parse(text.slice(objectStart, objectEnd + 1)) } catch {}
    }
    if (parsed === null) {
      const arrayStart = text.indexOf('[')
      const arrayEnd = text.lastIndexOf(']')
      if (arrayStart >= 0 && arrayEnd > arrayStart) {
        try { parsed = JSON.parse(text.slice(arrayStart, arrayEnd + 1)) } catch {}
      }
    }
  }
  if (parsed === null) return { queries: [], parsed: false }
  if (Array.isArray(parsed)) return { queries: queryList(parsed), parsed: true }
  if (typeof parsed === 'object') {
    const value = parsed.queries
      ?? parsed.relatedQueries
      ?? parsed.related_queries
      ?? parsed.keywords
    if (value === undefined) return { queries: [], parsed: true }
    return { queries: queryList(value), parsed: true }
  }
  return { queries: [], parsed: false }
}

function textParts(content) {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  return content
    .filter((part) => part && part.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('\n')
    .trim()
}

function sleep(ms, signal) {
  return new Promise((resolve) => {
    function finish() {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }
    function onAbort() {
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(finish, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function apply(ctx) {
  ctx.inject(['storage', 'webServer'], (inner) => {
    inner.effect(() => {
      let disposed = false
      let unit = null
      let ready = null
      let initialized = false
      let settings = { enabled: true, scope: 'global', hiddenSessions: [] }
      const turns = new Map()
      let writeChain = Promise.resolve()
      let extractionChain = Promise.resolve()
      let extractionRunning = 0
      let lastError = null
      let lastCheckedAt = null
      const extractionControllers = new Set()
      const turnBuffers = new Map()

      function enqueue(task) {
        const run = writeChain.then(task, task)
        writeChain = run.catch(() => {})
        return run
      }

      async function saveRecord(record) {
        const key = record.sessionId + ':' + record.turn
        turns.set(key, record)
        await unit.putRecord('turns', key, record)
        while (turns.size > MAX_STORED_TURNS) {
          let oldestKey = null
          let oldestAt = Number.POSITIVE_INFINITY
          for (const [candidateKey, candidate] of turns) {
            const at = Number.isFinite(candidate.createdAt) ? candidate.createdAt : 0
            if (at < oldestAt) {
              oldestAt = at
              oldestKey = candidateKey
            }
          }
          if (oldestKey === null) break
          turns.delete(oldestKey)
          try {
            await unit.deleteRecord('turns', oldestKey)
          } catch (error) {
            console.error('[session-recall] could not prune a recommendation record:', error)
          }
        }
      }

      function snapshot(extra = {}) {
        const searchService = typeof inner.get === 'function' ? inner.get('sessionSearch') : undefined
        const hidden = new Set(settings.hiddenSessions)
        const recommendations = settings.enabled
          ? [...turns.values()]
            .map((record) => ({
              ...record,
              sessions: (Array.isArray(record.sessions) ? record.sessions : [])
                .filter((session) => session
                  && !hidden.has(session.sessionId)
                  && !isPrivateTitle(session.title))
                .slice(0, MAX_SESSIONS),
            }))
            .filter((record) => record.sessions.length > 0)
            .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
            .slice(0, SNAPSHOT_TURNS)
          : []
        return {
          ok: true,
          now: Date.now(),
          enabled: settings.enabled === true,
          scope: settings.scope,
          hiddenCount: settings.hiddenSessions.length,
          settings: { enabled: settings.enabled === true, scope: settings.scope },
          searchAvailable: Boolean(searchService && typeof searchService.search === 'function'),
          lastError,
          lastCheckedAt,
          running: extractionRunning > 0,
          recommendations,
          ...extra,
        }
      }

      async function initialize() {
        const backend = inner.storage.backend.get('json')
        if (!backend || !backend.kv) throw new Error('未找到 JSON storage backend')
        const opened = await backend.kv.open({
          name: UNIT_NAME, version: 1, tables: ['turns'], hasGlobal: true,
        })
        if (disposed) {
          await opened.close()
          return
        }
        unit = opened
        const loaded = await opened.loadAll()
        const global = loaded.global && typeof loaded.global === 'object' ? loaded.global : {}
        settings = {
          enabled: global.enabled !== false,
          scope: VALID_SCOPES.has(global.scope) ? global.scope : 'global',
          hiddenSessions: normalizeHidden(global.hiddenSessions),
        }
        const hidden = new Set(settings.hiddenSessions)
        for (const [key, record] of Object.entries(loaded.tables?.turns ?? {})) {
          const cleaned = sanitizeRecord(record, hidden)
          if (!cleaned) {
            try { await unit.deleteRecord('turns', key) } catch (error) { console.error('[related-sessions] could not prune a privacy-filtered record:', error) }
            continue
          }
          turns.set(key, cleaned)
          if (JSON.stringify(cleaned) !== JSON.stringify(record)) {
            try { await unit.putRecord('turns', key, cleaned) } catch (error) { console.error('[related-sessions] could not sanitize a stored record:', error) }
          }
        }
        initialized = true
      }

      async function searchSessions(sample, queries, signal) {
        const service = typeof inner.get === 'function' ? inner.get('sessionSearch') : undefined
        if (!service || typeof service.search !== 'function') {
          lastError = '本地会话检索服务不可用'
          return { sessions: [], complete: true }
        }
        let enabled = true
        let capabilities = null
        try {
          if (typeof service.capabilities === 'function') capabilities = service.capabilities()
          if (capabilities && capabilities.enabled === false) enabled = false
        } catch {}
        if (!enabled) {
          lastError = '本地会话检索未启用'
          return { sessions: [], complete: true }
        }
        let scope = { kind: 'global' }
        if (settings.scope === 'workspace') {
          if (typeof sample.cwd !== 'string' || !sample.cwd) {
            lastError = '当前会话没有工作目录，无法按工作区检索；可在面板改为全部本地会话。'
            return { sessions: [], complete: true }
          }
          scope = { kind: 'workspace', paths: [sample.cwd] }
        }
        const limit = Math.max(MAX_SESSIONS, Math.min(SEARCH_LIMIT, Number(capabilities?.maxLimit) || SEARCH_LIMIT))
        const hidden = new Set(settings.hiddenSessions)
        const pages = []
        let succeeded = 0
        let lastFailure = null
        let allComplete = true
        for (const query of queries.slice(0, MAX_QUERIES)) {
          try {
            const result = await service.search({
              query,
              scope,
              fields: ['title', 'prompt', 'response'],
              excludeSessionIds: [sample.sessionId],
              origins: [null],
              limit,
            }, { preferContentExcerpt: true, signal })
            pages.push(Array.isArray(result?.items) ? result.items : [])
            if (result?.complete === false) allComplete = false
            succeeded += 1
          } catch (error) {
            if (signal?.aborted) throw error
            lastFailure = error
            allComplete = false
            pages.push([])
          }
        }
        if (succeeded === 0) {
          lastError = lastFailure instanceof Error
            ? lastFailure.message
            : (lastFailure ? String(lastFailure) : '相关会话检索失败')
          return { sessions: [], complete: true }
        }
        lastError = null
        const seen = new Set([sample.sessionId])
        const picked = []
        for (let rank = 0; rank < limit && picked.length < MAX_SESSIONS; rank += 1) {
          for (const page of pages) {
            const hit = page[rank]
            if (!hit || !hit.sessionId) continue
            if (seen.has(hit.sessionId)) continue
            if (hit.parentSession) continue
            if (hidden.has(hit.sessionId)) continue
            if (isPrivateTitle(hit.title)) continue
            seen.add(hit.sessionId)
            picked.push({
              sessionId: hit.sessionId,
              title: clampText(redactText(hit.title || '（未命名会话）'), MAX_RELATED_TITLE),
              snippet: clampText(redactText(hit.match?.snippet || ''), MAX_RELATED_SNIPPET),
              field: hit.match?.field || '',
              matchedAt: Number.isFinite(hit.match?.time)
                ? hit.match.time
                : (Number.isFinite(hit.createdAt) ? hit.createdAt : null),
              cwd: hit.cwd || null,
            })
            if (picked.length >= MAX_SESSIONS) break
          }
        }
        return { sessions: picked, complete: allComplete }
      }

      async function extractForTurn(sample) {
        await ready
        if (disposed || !initialized || settings.enabled !== true) return
        lastCheckedAt = Date.now()
        lastError = null
        if (settings.scope === 'workspace' && (typeof sample.cwd !== 'string' || !sample.cwd)) {
          lastError = '当前会话没有工作目录，无法按工作区检索；可在面板改为全部本地会话。'
          return
        }
        const llm = typeof inner.get === 'function' ? inner.get('llm') : undefined
        const defaults = typeof inner.get === 'function' ? inner.get('agentDefaultModel') : undefined
        if (!llm || typeof llm.prepareCall !== 'function' || !defaults || typeof defaults.currentSelection !== 'function') {
          lastError = '当前 profile 没有可用的默认模型'
          return
        }
        let selection
        try { selection = defaults.currentSelection() } catch { selection = null }
        if (!selection || typeof selection.provider !== 'string' || typeof selection.model !== 'string') {
          lastError = '当前 profile 没有可用的默认模型'
          return
        }

        extractionRunning += 1
        const controller = new AbortController()
        extractionControllers.add(controller)
        let timer = setTimeout(() => controller.abort(), 30000)
        try {
          const call = await llm.prepareCall(
            { provider: selection.provider, model: selection.model, maxTokens: 600 },
            controller.signal,
            (controls, model) => {
              const lowest = model?.reasoning?.efforts?.[0]?.id
              return lowest === undefined ? controls : { ...controls, reasoningEffort: lowest }
            },
          )
          if (controller.signal.aborted) return
          const payload = {
            now: new Date().toISOString(),
            user: sample.userText.slice(-5000),
            assistant: sample.assistantText.slice(-6000),
          }
          let delta = ''
          const blocks = new Map()
          let finishKind = null
          for await (const chunk of call.stream({
            ...call.config,
            system: RECALL_SYSTEM_PROMPT,
            messages: [{ role: 'user', content: [{ type: 'text', text: JSON.stringify(payload) }] }],
            signal: controller.signal,
          })) {
            if (!chunk || typeof chunk !== 'object') continue
            if (chunk.type === 'text-delta' && typeof chunk.text === 'string') delta += chunk.text
            else if (chunk.type === 'block-end' && chunk.block?.type === 'text' && typeof chunk.block.text === 'string') blocks.set(chunk.index, chunk.block.text)
            else if (chunk.type === 'finish') finishKind = chunk.reason?.kind ?? null
          }
          if (controller.signal.aborted) return
          if (finishKind === 'error' || finishKind === 'aborted') {
            lastError = '检索词提取请求失败'
            return
          }
          let reply = delta.trim()
          if (!reply) {
            reply = [...blocks.entries()].sort((a, b) => a[0] - b[0]).map((entry) => entry[1]).join('').trim()
          }
          if (!reply) {
            lastError = '检索词提取请求没有返回内容'
            return
          }
          const parsed = parseQueries(reply)
          if (!parsed.parsed) {
            lastError = '无法解析模型返回的检索词'
            return
          }
          if (parsed.queries.length === 0) {
            lastError = null
            return
          }

          clearTimeout(timer)
          timer = setTimeout(() => controller.abort(), 15000)
          let sessions = []
          for (let attempt = 0; attempt < 3; attempt += 1) {
            const result = await searchSessions(sample, parsed.queries, controller.signal)
            if (controller.signal.aborted) return
            sessions = result.sessions
            if (sessions.length > 0) break
            // A just-finished turn may be one index refresh behind; retry even
            // when the provider currently reports complete, and retry an
            // explicitly incomplete index up to three times.
            if (result.complete && attempt >= 1) break
            if (attempt < 2) await sleep(attempt === 0 ? 600 : 1200, controller.signal)
            if (controller.signal.aborted) return
          }
          if (sessions.length === 0) return

          const record = {
            sessionId: sample.sessionId,
            turn: sample.turn,
            queryCount: parsed.queries.length,
            sessions,
            createdAt: Date.now(),
          }
          await enqueue(async () => {
            if (disposed || !initialized || settings.enabled !== true) return
            await saveRecord(record)
          })
        } catch (error) {
          if (!disposed && !controller.signal.aborted) {
            lastError = error instanceof Error ? error.message : String(error)
            console.error('[session-recall] extraction failed:', error)
          }
        } finally {
          clearTimeout(timer)
          extractionControllers.delete(controller)
          extractionRunning -= 1
        }
      }

      function queueExtraction(sample) {
        extractionChain = extractionChain.then(() => extractForTurn(sample)).catch((error) => {
          console.error('[session-recall] extraction queue failed:', error)
        })
      }

      function onSessionEvent(session, event) {
        if (disposed || !event || typeof event !== 'object') return
        try {
          const sessionId = session?.id
          if (!sessionId) return
          if (event.type === 'turn/start') {
            turnBuffers.set(sessionId, { turn: event.data?.turn ?? null, users: [], assistant: '' })
            return
          }
          if (event.type === 'user/message') {
            if (event.data?.source?.kind !== 'user') return
            const text = textParts(event.data?.content)
            if (!text) return
            const bucket = turnBuffers.get(sessionId) || { turn: null, users: [], assistant: '' }
            bucket.users.push(text)
            turnBuffers.set(sessionId, bucket)
            return
          }
          if (event.type === 'assistant/message') {
            const text = textParts(event.data?.message?.content)
            if (!text) return
            const bucket = turnBuffers.get(sessionId)
            if (bucket) bucket.assistant = text
            return
          }
          if (event.type === 'turn/end') {
            const bucket = turnBuffers.get(sessionId)
            turnBuffers.delete(sessionId)
            if (!bucket || !bucket.users.length || !bucket.assistant) return
            if (event.data?.reason?.kind && event.data.reason.kind !== 'completed') return
            if (!initialized || settings.enabled !== true) return
            const userText = bucket.users.join('\n\n').trim()
            const assistantText = bucket.assistant.trim()
            if (userText.length < 4 || assistantText.length < 4) return
            queueExtraction({
              sessionId,
              turn: event.data?.turn ?? bucket.turn,
              seq: event.seq,
              cwd: typeof session?.header?.cwd === 'string' ? session.header.cwd : '',
              userText,
              assistantText,
            })
          }
        } catch (error) {
          console.error('[session-recall] failed to observe a session event:', error)
        }
      }

      const disposeSessionEvent = inner.on('session/event', onSessionEvent)
      ready = initialize()
      ready.catch((error) => console.error('[session-recall] initialization failed:', error))

      async function manualSearch(query, excludeSessionId) {
        const service = typeof inner.get === 'function' ? inner.get('sessionSearch') : undefined
        if (!service || typeof service.search !== 'function') throw httpError('本地会话检索服务不可用。', 503)
        let capabilities = null
        try {
          if (typeof service.capabilities === 'function') capabilities = service.capabilities()
        } catch {}
        if (capabilities && capabilities.enabled === false) throw httpError('本地会话检索未启用。', 503)
        const limit = Math.max(MANUAL_SEARCH_LIMIT, Math.min(SEARCH_LIMIT, Number(capabilities?.maxLimit) || SEARCH_LIMIT))
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 15000)
        try {
          const result = await service.search({
            query,
            scope: { kind: 'global' },
            fields: ['title', 'prompt', 'response'],
            excludeSessionIds: excludeSessionId ? [excludeSessionId] : [],
            origins: [null],
            limit,
          }, { preferContentExcerpt: true, signal: controller.signal })
          const out = []
          const seen = new Set(excludeSessionId ? [excludeSessionId] : [])
          for (const hit of (Array.isArray(result?.items) ? result.items : [])) {
            if (!hit || !hit.sessionId || seen.has(hit.sessionId)) continue
            if (hit.parentSession) continue
            if (isPrivateTitle(hit.title)) continue
            seen.add(hit.sessionId)
            out.push({
              sessionId: hit.sessionId,
              title: clampText(redactText(hit.title || '（未命名会话）'), MAX_RELATED_TITLE),
              snippet: clampText(redactText(hit.match?.snippet || ''), MAX_RELATED_SNIPPET),
              field: hit.match?.field || '',
              matchedAt: Number.isFinite(hit.match?.time)
                ? hit.match.time
                : (Number.isFinite(hit.createdAt) ? hit.createdAt : null),
              cwd: hit.cwd || null,
            })
            if (out.length >= MANUAL_SEARCH_LIMIT) break
          }
          return { query, results: out, complete: result?.complete !== false }
        } catch (error) {
          if (controller.signal.aborted) throw httpError('搜索超时，请稍后重试。', 504)
          throw error
        } finally {
          clearTimeout(timer)
        }
      }

      async function mutate(body) {
        await ready
        if (!initialized) throw httpError('相关会话存储尚未就绪，请稍后重试。', 503)
        if (body.action === 'setEnabled') {
          return enqueue(async () => {
            settings.enabled = body.enabled === true
            await unit.setGlobal({ ...settings })
            return snapshot()
          })
        }
        if (body.action === 'setScope') {
          if (!VALID_SCOPES.has(body.scope)) throw httpError('搜索范围无效。')
          return enqueue(async () => {
            settings.scope = body.scope
            await unit.setGlobal({ ...settings })
            return snapshot()
          })
        }
        if (body.action === 'dismiss') {
          if (typeof body.sessionId !== 'string' || !body.sessionId) throw httpError('缺少要隐藏的会话。')
          return enqueue(async () => {
            if (!settings.hiddenSessions.includes(body.sessionId)) {
              settings.hiddenSessions.push(body.sessionId)
              while (settings.hiddenSessions.length > MAX_HIDDEN_SESSIONS) settings.hiddenSessions.shift()
              await unit.setGlobal({ ...settings })
            }
            return snapshot()
          })
        }
        if (body.action === 'restoreHidden') {
          return enqueue(async () => {
            settings.hiddenSessions = []
            await unit.setGlobal({ ...settings })
            return snapshot()
          })
        }
        if (body.action === 'clear') {
          return enqueue(async () => {
            for (const key of [...turns.keys()]) {
              turns.delete(key)
              try { await unit.deleteRecord('turns', key) } catch (error) { console.error('[session-recall] could not clear a recommendation record:', error) }
            }
            return snapshot()
          })
        }
        throw httpError('未知操作。')
      }

      async function handle(req, res) {
        try {
          if (req.method === 'GET') {
            await ready
            sendJson(res, 200, snapshot())
            return
          }
          if (req.method === 'POST') {
            const body = await readJsonBody(req)
            if (body.action === 'manualSearch') {
              await ready
              const query = clampText(body.query, 80)
              if (query.length < 2) throw httpError('请输入至少 2 个字符。')
              const result = await manualSearch(query, typeof body.sessionId === 'string' ? body.sessionId : '')
              sendJson(res, 200, { ok: true, ...result })
              return
            }
            const result = await mutate(body)
            sendJson(res, 200, result)
            return
          }
          sendJson(res, 405, { ok: false, error: '只接受 GET 或 POST。' })
        } catch (error) {
          const status = typeof error?.status === 'number' ? error.status : 500
          if (status >= 500) console.error('[session-recall] request failed:', error)
          sendJson(res, status, { ok: false, error: error instanceof Error ? error.message : String(error) })
        }
      }

      const disposeRoute = inner.webServer.register({ kind: 'exact', path: API_PATH, handler: handle })
      return async () => {
        disposed = true
        try { disposeRoute?.() } catch {}
        try { if (typeof disposeSessionEvent === 'function') disposeSessionEvent() } catch {}
        for (const controller of extractionControllers) controller.abort()
        try { await extractionChain } catch {}
        try { await ready } catch {}
        try { await writeChain } catch {}
        if (unit) {
          try { await unit.close() } catch (error) { console.error('[session-recall] storage close failed:', error) }
          unit = null
        }
      }
    }, 'session-recall: storage, local search and API')
  })
}
