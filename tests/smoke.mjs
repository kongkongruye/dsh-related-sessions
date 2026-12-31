import { apply } from '../index.js'

function createUnit() {
  const tables = new Map()
  let globalValue = null
  return {
    data(table) {
      if (!tables.has(table)) tables.set(table, new Map())
      return tables.get(table)
    },
    getGlobal() { return globalValue },
    async loadAll() {
      const loaded = {}
      for (const [name, map] of tables) loaded[name] = Object.fromEntries(map)
      return { tables: loaded, global: globalValue }
    },
    async putRecord(table, key, value) { this.data(table).set(key, value) },
    async deleteRecord(table, key) { this.data(table).delete(key) },
    async setGlobal(value) { globalValue = value },
    async close() {},
  }
}

const units = new Map()
const routes = new Map()
const listeners = new Map()
const searchCalls = []
const llmRequests = []
let cleanup = null
let nextReply = '{"queries":[]}'
let slowIndexAttempts = 0
let firstEmptyAttempts = 0
const HOME = 'D:\\workspace\\project-a'

function unitFor(name) {
  if (!units.has(name)) units.set(name, createUnit())
  return units.get(name)
}
function records() { return unitFor('session_recall').data('turns') }

function searchHit(sessionId, title, snippet, extra = {}) {
  return {
    sessionId,
    title,
    cwd: extra.cwd || HOME,
    createdAt: 1700000000000,
    match: {
      field: extra.field || 'prompt',
      seq: 5,
      time: extra.time || 1700000100000,
      snippet,
      highlights: [],
    },
    ...extra,
  }
}

const searchHits = {
  '星海科技': [
    searchHit('session-a', '当前会话不应推荐', '不应出现'),
    searchHit('session-private-hit', '[私密] 星海科技内部讨论', '不应出现'),
    searchHit('session-old-xinghai', '星海科技投资价值分析', '之前讨论过星海科技的估值和现金流', { field: 'response' }),
    searchHit('session-old-xinghai-child', '子会话不应推荐', '不应出现', { parentSession: 'session-parent' }),
    searchHit('session-old-xinghai-2', '星海科技分红与资本开支', '上次聊到资本开支和自由现金流'),
  ],
  '现金流': [
    searchHit('session-old-xinghai', '星海科技投资价值分析', '之前讨论过星海科技的估值和现金流', { field: 'response' }),
    searchHit('session-old-cashflow', '现金流分析框架', '经营现金流、资本开支与自由现金流'),
  ],
  '首查为空': [
    searchHit('session-after-retry', '首查为空后找到的会话', '索引稍后就绪时应该再次尝试'),
  ],
  '慢索引主题': [
    searchHit('session-slow-index-hit', '刚完成索引的相关会话', '索引稍后完成时应被推荐'),
  ],
  '不应检索的词': [
    searchHit('session-should-not-appear', '关闭时不应被检索', '不应出现'),
  ],
  '工作区主题': [
    searchHit('session-workspace-hit', '同一工作区的相关会话', '只在当前工作区里被找到'),
    searchHit('session-other-workspace', '其他工作区的会话', '不应出现在工作区范围的推荐里', { cwd: 'D:\\workspace\\project-b' }),
  ],
  '凭据测试': [
    searchHit('session-manual-secret', '凭据测试旧会话', '联系 alice@example.com，token=sk-test_FAKE_TOKEN_1234567890，Bearer TESTFAKETOKENabcdefghijklmnop'),
    searchHit('session-manual-private', '[私密] 凭据测试私有会话', '不应出现'),
    searchHit('session-manual-plain', '凭据测试普通旧会话', '这条可以正常显示'),
  ],
}

const sessionSearch = {
  capabilities: () => ({ enabled: true, indexedFields: ['title', 'prompt', 'response'], maxLimit: 100 }),
  async search(requestOrQuery, options) {
    const request = typeof requestOrQuery === 'string' ? { query: requestOrQuery } : requestOrQuery
    searchCalls.push({ query: request.query, request, options })
    if (request.query === '慢索引主题') {
      slowIndexAttempts += 1
      if (slowIndexAttempts === 1) return { items: [], hasMore: false, complete: false }
    }
    if (request.query === '首查为空') {
      firstEmptyAttempts += 1
      if (firstEmptyAttempts === 1) return { items: [], hasMore: false, complete: true }
    }
    let items = (searchHits[request.query] || []).slice()
    if (request.scope?.kind === 'workspace') {
      items = items.filter((hit) => request.scope.paths.includes(hit.cwd))
    }
    return { items, hasMore: false, complete: true }
  },
}

const llm = {
  async prepareCall(config) {
    return {
      config,
      async *stream(request) {
        llmRequests.push(request)
        yield { type: 'text-delta', text: nextReply }
        yield { type: 'finish', reason: { kind: 'completed' } }
      },
    }
  },
}

const inner = {
  effect(fn) { const dispose = fn(); cleanup = dispose; return dispose },
  on(event, fn) { listeners.set(event, fn); return () => listeners.delete(event) },
  storage: {
    backend: {
      get(name) {
        if (name !== 'json') return undefined
        return {
          kv: {
            open: async ({ name: unitName }) => unitFor(unitName),
          },
        }
      },
    },
  },
  webServer: { register(route) { routes.set(route.path, route); return () => routes.delete(route.path) } },
  get(name) {
    if (name === 'llm') return llm
    if (name === 'sessionSearch') return sessionSearch
    if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'mock', model: 'mock' }) }
    return undefined
  },
}
const ctx = { inject(_deps, cb) { cb(inner) } }

function assert(ok, message) { if (!ok) throw new Error('ASSERT: ' + message) }
function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)) }
async function waitFor(predicate, label, timeout = 6000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (predicate()) return
    await wait(20)
  }
  throw new Error('TIMEOUT: ' + label)
}

function fireTurn(sessionId, turn, userText, assistantText) {
  const listener = listeners.get('session/event')
  assert(typeof listener === 'function', 'session/event listener registered')
  const session = { id: sessionId, header: { cwd: HOME } }
  listener(session, { type: 'turn/start', data: { turn } })
  listener(session, {
    type: 'user/message',
    data: { source: { kind: 'user' }, content: [{ type: 'text', text: userText }] },
  })
  listener(session, {
    type: 'assistant/message',
    data: {
      turn,
      step: 2,
      message: {
        role: 'assistant',
        content: [
          { type: 'reasoning', text: 'SECRET_REASONING_MUST_NOT_BE_SENT' },
          { type: 'tool-call', name: 'fs', arguments: 'SECRET_TOOL_INPUT' },
          { type: 'text', text: assistantText },
        ],
      },
    },
  })
  listener(session, { type: 'turn/end', seq: 100 + turn, data: { turn, reason: { kind: 'completed' } } })
}

function request(method, body) {
  return new Promise((resolve, reject) => {
    const req = {
      method,
      on(ev, fn) {
        if (ev === 'data') fn(Buffer.from(JSON.stringify(body ?? {})))
        if (ev === 'end') fn()
        if (ev === 'error') {}
      },
    }
    const res = {
      writableEnded: false, destroyed: false, statusCode: 0, headers: {},
      setHeader(key, value) { this.headers[key.toLowerCase()] = value },
      end(text) {
        this.writableEnded = true
        try {
          resolve({ status: this.statusCode, data: JSON.parse(text) })
        } catch (error) {
          reject(error)
        }
      },
    }
    routes.get('/api/related-sessions').handler(req, res).catch(reject)
  })
}

apply(ctx)
await wait(30)
assert(typeof listeners.get('session/event') === 'function', 'session/event listener registered')

// 1. A completed turn extracts queries and recommends related local sessions.
nextReply = JSON.stringify({ queries: ['星海科技', '现金流'] })
fireTurn('session-a', 1, '帮我简单聊聊星海科技的现金流。', '星海科技的现金流主要看经营回款和资本开支。')
await waitFor(() => records().has('session-a:1'), 'recommendation stored for the turn')
const first = records().get('session-a:1')
assert(first.sessionId === 'session-a' && first.turn === 1, 'recommendation identity')
assert(first.queries === undefined, 'query strings are not stored')
assert(first.queryCount === 2, 'query count stored instead')
assert(first.sessions.length === 3, 'three related sessions stored')
assert(first.sessions.every((entry) => entry.sessionId !== 'session-a'), 'current session excluded')
assert(!first.sessions.some((entry) => entry.sessionId === 'session-old-xinghai-child'), 'child session excluded')
assert(!first.sessions.some((entry) => entry.sessionId === 'session-private-hit'), 'private-marked title excluded')
assert(first.sessions.some((entry) => entry.sessionId === 'session-old-xinghai'), 'direct related session included')
assert(first.sessions.some((entry) => entry.sessionId === 'session-old-xinghai-2'), 'second related session included')
assert(first.sessions.some((entry) => entry.sessionId === 'session-old-cashflow'), 'second query brought a diverse result')
assert(first.sessions.every((entry) => entry.title && typeof entry.snippet === 'string'), 'title and snippet stored')
const payload = llmRequests[0].messages[0].content[0].text
assert(payload.includes('帮我简单聊聊星海科技的现金流。'), 'user text sent to the query extractor')
assert(payload.includes('星海科技的现金流主要看经营回款和资本开支。'), 'assistant text sent to the query extractor')
assert(!payload.includes('SECRET_REASONING_MUST_NOT_BE_SENT'), 'reasoning excluded')
assert(!payload.includes('SECRET_TOOL_INPUT'), 'tool input excluded')
assert(llmRequests[0].system.includes('"queries"'), 'extractor asks for a queries JSON object')
assert(searchCalls.length === 2 && searchCalls[0].query === '星海科技' && searchCalls[1].query === '现金流', 'queries searched in order')
assert(searchCalls[0].request.fields.join(',') === 'title,prompt,response', 'only title/prompt/response fields searched')
assert(searchCalls[0].request.scope && searchCalls[0].request.scope.kind === 'global', 'global local-session search by default')
assert(searchCalls[0].request.excludeSessionIds.includes('session-a'), 'current session excluded from search')
assert(searchCalls[0].request.origins.length === 1 && searchCalls[0].request.origins[0] === null, 'root sessions only')
assert(searchCalls[0].options.preferContentExcerpt === true, 'content excerpts requested')
const snapshot1 = (await request('GET')).data
assert(snapshot1.ok === true && snapshot1.enabled === true, 'snapshot reports enabled')
assert(snapshot1.searchAvailable === true && snapshot1.lastError == null, 'snapshot reports search availability')
assert(snapshot1.recommendations.some((entry) => entry.sessionId === 'session-a' && entry.turn === 1), 'snapshot exposes the recommendation')
console.log('PASS completed turn → query extraction → filtered related local sessions stored')

// 2. An incomplete search index is retried.
const beforeSlow = searchCalls.length
nextReply = JSON.stringify({ queries: ['慢索引主题'] })
fireTurn('session-b', 1, '聊聊一个慢索引主题。', '这是一个用于验证索引稍后就绪的简短回答。')
await waitFor(() => records().has('session-b:1'), 'incomplete-index retry stored a recommendation')
const slow = records().get('session-b:1')
assert(slow.sessions.length === 1 && slow.sessions[0].sessionId === 'session-slow-index-hit', 'later search result stored')
assert(slowIndexAttempts === 2, 'incomplete search was retried once')
assert(searchCalls.length === beforeSlow + 2, 'exactly two search attempts for the incomplete index')
console.log('PASS incomplete local index → search retried and related session found')

// 3. Even an empty "complete" first look gets one more chance for freshness.
const beforeEmptyRetry = searchCalls.length
nextReply = JSON.stringify({ queries: ['首查为空'] })
fireTurn('session-c', 1, '聊一个首查为空的话题。', '这是一个用于验证首查为空后重试的简短回答。')
await waitFor(() => records().has('session-c:1'), 'empty-first-look retry stored a recommendation')
const afterEmpty = records().get('session-c:1')
assert(afterEmpty.sessions[0].sessionId === 'session-after-retry', 'second look found the session')
assert(firstEmptyAttempts === 2, 'empty complete look retried once')
assert(searchCalls.length === beforeEmptyRetry + 2, 'two search attempts for the empty first look')
console.log('PASS empty but complete first look → one freshness retry')

// 4. Workspace scope confines automatic search to the current workspace.
const scoped = await request('POST', { action: 'setScope', scope: 'workspace' })
assert(scoped.status === 200 && scoped.data.scope === 'workspace', 'workspace scope persisted')
const beforeScoped = searchCalls.length
nextReply = JSON.stringify({ queries: ['工作区主题'] })
fireTurn('session-e', 1, '只聊当前工作区的主题。', '这是一个用于验证工作区范围检索的简短回答。')
await waitFor(() => records().has('session-e:1'), 'workspace-scoped recommendation stored')
const scopedRecord = records().get('session-e:1')
assert(searchCalls[beforeScoped].request.scope.kind === 'workspace', 'workspace scope sent to search')
assert(searchCalls[beforeScoped].request.scope.paths[0] === HOME, 'current session cwd used as scope')
assert(scopedRecord.sessions.length === 1 && scopedRecord.sessions[0].sessionId === 'session-workspace-hit', 'only same-workspace hit stored')
const backGlobal = await request('POST', { action: 'setScope', scope: 'global' })
assert(backGlobal.status === 200 && backGlobal.data.scope === 'global', 'global scope restored')
console.log('PASS workspace scope → only current workspace searched')

// 5. Turning the feature off stops new extraction and hides stored recommendations.
const disabled = await request('POST', { action: 'setEnabled', enabled: false })
assert(disabled.data.ok === true && disabled.data.enabled === false, 'disable persisted')
assert(disabled.data.recommendations.length === 0, 'recommendations hidden when disabled')
const llmBefore = llmRequests.length
const searchBefore = searchCalls.length
const recordsBefore = records().size
nextReply = JSON.stringify({ queries: ['不应检索的词'] })
fireTurn('session-d', 1, '关闭后不应再检索的话题。', '关闭后不应产生新的相关会话记录。')
await wait(250)
assert(llmRequests.length === llmBefore, 'no model call when disabled')
assert(searchCalls.length === searchBefore, 'no search when disabled')
assert(records().size === recordsBefore, 'no new recommendation record when disabled')
assert(!records().has('session-d:1'), 'disabled turn not stored')
console.log('PASS disabled → no model call, no local search, no new recommendation')

// 6. Re-enabling restores stored recommendations.
const enabled = await request('POST', { action: 'setEnabled', enabled: true })
assert(enabled.data.ok === true && enabled.data.enabled === true, 'enable persisted')
assert(enabled.data.recommendations.some((entry) => entry.sessionId === 'session-a' && entry.turn === 1), 'old recommendations reappear')
console.log('PASS re-enabled → stored recommendations reappear')

// 7. Dismiss hides a recommendation everywhere and can be restored.
const dismissed = await request('POST', { action: 'dismiss', sessionId: 'session-old-cashflow' })
assert(dismissed.status === 200 && dismissed.data.hiddenCount === 1, 'dismiss persisted')
assert(!dismissed.data.recommendations.some((entry) => entry.sessions.some((session) => session.sessionId === 'session-old-cashflow')), 'dismissed target hidden from snapshot')
const hiddenManual = await request('POST', { action: 'manualSearch', query: '现金流' })
assert(hiddenManual.status === 200 && hiddenManual.data.results.some((entry) => entry.sessionId === 'session-old-cashflow'), 'hidden session is still found by manual search')
const restored = await request('POST', { action: 'restoreHidden' })
assert(restored.data.hiddenCount === 0, 'hidden sessions restored')
assert(restored.data.recommendations.some((entry) => entry.sessions.some((session) => session.sessionId === 'session-old-cashflow')), 'restored target reappears')
console.log('PASS dismiss / restore hidden recommendations')

// 8. Manual search works without storing a turn, filters private titles, and redacts secrets.
const countBeforeManual = records().size
const manual = await request('POST', { action: 'manualSearch', query: '凭据测试' })
assert(manual.status === 200 && manual.data.ok === true, 'manual search succeeds')
assert(manual.data.results.length === 2, 'private manual result excluded')
assert(manual.data.results.every((entry) => !entry.title.includes('[私密]')), 'private manual title excluded')
const manualSecret = manual.data.results.find((entry) => entry.sessionId === 'session-manual-secret')
assert(manualSecret, 'manual result can contain a redacted hit')
assert(!manualSecret.snippet.includes('alice@example.com'), 'email redacted from manual snippet')
assert(!manualSecret.snippet.includes('sk-test_FAKE_TOKEN_1234567890'), 'API key redacted from manual snippet')
assert(!manualSecret.snippet.includes('Bearer TESTFAKETOKENabcdefghijklmnop'), 'Bearer token redacted from manual snippet')
assert(records().size === countBeforeManual, 'manual search did not store a recommendation')
const tooShort = await request('POST', { action: 'manualSearch', query: 'a' })
assert(tooShort.status === 400 && tooShort.data.ok === false, 'short manual query rejected')
console.log('PASS manual search → private filtered, secrets redacted, nothing stored')

// 9. Clear removes local recommendation records.
const cleared = await request('POST', { action: 'clear' })
assert(cleared.status === 200 && cleared.data.recommendations.length === 0, 'clear empties recommendations')
assert(records().size === 0, 'stored recommendation records removed')
console.log('PASS clear recommendation records')

if (typeof cleanup === 'function') await cleanup()
console.log('ALL RELATED SESSIONS HOST SMOKE TESTS PASSED')
