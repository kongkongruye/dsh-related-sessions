window.__ModuleLoader__.load({
  id: 'dsh-related-sessions',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useState } = React

    const PACKAGE_NAME = 'dsh-related-sessions'
    const PANEL_ID = PACKAGE_NAME + ':panel'
    const NS = 'relatedSessions'
    const ENDPOINT = '/api/related-sessions'
    const POLL_MS = 6000
    const EMPTY_IDS = []

    const TEXT = {
      navTitle: ['相关会话', 'Related conversations'],
      title: ['相关会话', 'Related conversations'],
      kicker: ['把本地聊过的相关内容找回来', 'Bring related local conversations back into view'],
      subtitle: ['每轮对话结束后自动推荐相关旧会话；默认只推荐、不注入，点开才看；也可以把旧会话合并到当前对话。', 'After each turn, related old conversations are recommended automatically — never injected and opened only when you choose. You can also merge one into this chat.'],
      enableLabel: ['自动推荐相关的本地会话', 'Recommend related local conversations'],
      settingsTitle: ['推荐设置', 'Recommendation settings'],
      enableHint: ['每轮结束后，后台用当前默认模型提取检索词，在本地会话的标题、你的提问和助手回答里寻找相关内容；有结果就显示在回复下方。关闭后不再生成新的推荐。', 'After each turn, the current default model extracts search terms. Related material is looked up in local conversation titles, your prompts, and assistant replies, then shown below the reply. Turning this off stops new recommendations.'],
      callNote: ['每轮会多一次模型调用，使用当前默认模型；费用与数据是否离开本机取决于你配置的模型提供方。需要 DSH 本地会话检索服务。', 'Each turn adds one model call using the current default model; cost and whether data leaves this machine depend on your model provider. DSH local session search must be enabled.'],
      localNote: ['只读本地会话，不修改原对话；每轮会把该轮最多约 5000 字用户文字和 6000 字助手正文发给当前默认模型。新推荐记录只保存会话 id、标题、短片段、命中字段、命中时间、工作目录，不保存检索词或完整对话。短片段和标题中的密钥、邮箱等会先脱敏；标题含 [私密]、[private]、[no-recall] 或 [不参与回忆] 的会话不进入推荐（保存后改名不追溯已有记录，可清空记录）。点击「合并到当前对话」只会把官方会话引用加入输入框，你发送后由 DSH 生成该会话的只读文本快照并写入当前会话（受长度上限限制，省略工具输出与推理），原会话不修改；不发送就不会带入。', 'Local conversations are only read, never modified. Each turn sends up to about 5,000 user characters and 6,000 assistant characters to the current default model. New records store only session id, title, short snippet, matched field, match time, and working directory — not search terms or full conversations. Secrets and emails in titles/snippets are redacted; conversations whose titles contain [私密], [private], [no-recall], or [不参与回忆] are excluded (renaming after capture does not rewrite old records; clear records if needed). Clicking “Merge into this chat” only adds an official session reference to your draft. After you send it, DSH captures a read-only text snapshot of that conversation into this chat (bounded in size; tool output and reasoning are omitted). The original is unchanged, and nothing is brought in until you send.'],
      scopeTitle: ['自动推荐范围', 'Recommendation scope'],
      scopeGlobal: ['本机全部会话（含其他工作区）', 'All local conversations (including other workspaces)'],
      scopeWorkspace: ['仅当前工作区', 'Only the current workspace'],
      scopeHint: ['自动推荐会在这个范围里读取标题、你的提问和助手回答。手动搜索始终查找全部本地会话。', 'Automatic recommendations read titles, your prompts, and assistant replies within this scope. Manual search always looks across all local conversations.'],
      scopeLabel: ['搜索范围', 'Search scope'],
      scopeNotice: ['自动推荐范围已更新。', 'Recommendation scope updated.'],
      manualTitle: ['搜索本地会话', 'Search local conversations'],
      manualHint: ['自动推荐没找到时，可以自己搜。只搜索标题、你的提问和助手回答；最多显示 8 条，已归档会话不显示。', 'If automatic recommendations miss it, search yourself. Only titles, your prompts, and assistant replies are searched; up to 8 results, with archived conversations hidden.'],
      manualPlaceholder: ['输入关键词，例如：星海科技', 'Enter keywords, e.g. 星海科技'],
      manualLabel: ['手动搜索本地会话', 'Search local conversations manually'],
      manualSearch: ['搜索', 'Search'],
      manualSearching: ['正在搜索…', 'Searching…'],
      manualEmpty: ['没有找到相关会话。', 'No related conversations found.'],
      manualError: ['搜索失败：{message}', 'Search failed: {message}'],
      manualResults: ['“{query}”的搜索结果（{n}）', 'Search results for “{query}” ({n})'],
      manualIncomplete: ['本地索引尚未就绪，结果可能不完整。', 'The local index is not ready yet; results may be incomplete.'],
      manualOff: ['自动推荐已关闭，但仍可手动搜索。', 'Auto-recommendations are off, but manual search still works.'],
      dismiss: ['不再推荐', 'Never recommend'],
      dismissed: ['已隐藏，不再自动推荐或出现在最近推荐里；可在面板恢复隐藏。手动搜索仍可找到它。', 'Hidden from automatic and recent recommendations. Restore it in the panel at any time; manual search still finds it.'],
      hiddenCount: ['已隐藏 {n} 个会话', '{n} hidden conversations'],
      restoreHidden: ['恢复隐藏', 'Restore hidden'],
      restoreNotice: ['已恢复隐藏的会话。', 'Hidden conversations restored.'],
      clear: ['清空推荐记录', 'Clear recommendations'],
      clearConfirm: ['确认清空', 'Confirm clear'],
      cancel: ['取消', 'Cancel'],
      clearHint: ['清空只删除本机的推荐记录，不会删除原会话。', 'Clearing removes only local recommendation records, never the original conversations.'],
      clearConfirmHint: ['确定清空全部推荐记录？原会话不会被删除。', 'Clear all recommendation records? Original conversations will not be deleted.'],
      clearNotice: ['已清空推荐记录。', 'Recommendation records cleared.'],
      searchUnavailable: ['本地会话检索服务不可用，暂时无法推荐相关会话。', 'Local session search is unavailable, so related conversations cannot be recommended.'],
      error: ['相关会话检索出错：{message}', 'Related-conversation search error: {message}'],
      running: ['正在读取刚结束的对话…', 'Reading the last turn…'],
      recentTitle: ['最近推荐的会话', 'Recently recommended'],
      recentEmpty: ['还没有推荐。完成一轮对话后，有相关历史会话时会显示在这里。', 'Nothing yet. After a completed turn, related conversations will appear here.'],
      recentOff: ['自动推荐已关闭；重新开启后会显示已有和新的相关会话。', 'Auto-recommendations are off. Existing and new related conversations will appear when turned back on.'],
      relatedTitle: ['本地相关会话（{n}）', 'Related local conversations ({n})'],
      relatedHint: ['从本地历史里找到的相关内容，点击打开；或合并到当前对话。', 'Found in local history — open to revisit, or merge into this chat.'],
      open: ['打开', 'Open'],
      merge: ['合并到当前对话', 'Merge into this chat'],
      merged: ['已加入输入框', 'Added to draft'],
      mergeHint: ['把该会话的引用加入输入框；发送后 DSH 会把它的只读文本快照带入当前对话。不会修改原会话。', 'Adds a reference to this conversation to your draft; after you send, DSH brings its read-only text snapshot into this chat. The original is unchanged.'],
      mergeBlocked: ['当前输入框不可用（可能正在发送或已禁用），这次没有合并，请稍后再试。', 'The composer cannot take a reference right now (it may be busy or disabled). Nothing was merged; please try again.'],
      mergeUnavailable: ['当前 DSH 版本没有提供会话引用或输入框接口，暂时无法合并到当前对话。', 'This DSH version does not expose the session-reference or composer API, so merging is unavailable.'],
      mergedNotice: ['已把相关会话的引用加入输入框；发送后会以只读快照并入当前对话。', 'The related conversation reference is in the draft; send it to merge a read-only snapshot into this chat.'],
      fieldTitle: ['会话标题', 'Conversation title'],
      fieldPrompt: ['你当时的提问', 'Your earlier prompt'],
      fieldResponse: ['助手当时的回答', 'Earlier assistant reply'],
      fieldOther: ['相关内容', 'Matching content'],
      meta: ['{field} · 历史命中 {when}', '{field} · matched {when}'],
      recommendedAt: ['推荐于 {when}', 'Recommended {when}'],
      noticeEnabled: ['已开启自动推荐。', 'Auto-recommendations are on.'],
      noticeDisabled: ['已关闭自动推荐；已有记录保留，重新开启后会再次显示。', 'Auto-recommendations are off. Existing records are kept and reappear when turned back on.'],
      noticeFailed: ['操作失败：{message}', 'Something went wrong: {message}'],
      loadFailed: ['暂时读不到相关会话设置', 'Related conversations are temporarily unavailable'],
      loading: ['正在读取…', 'Loading…'],
      retry: ['重试', 'Retry'],
    }

    const DICTS = Object.keys(TEXT).reduce(
      function build(result, key) {
        result.zh[key] = TEXT[key][0]
        result.en[key] = TEXT[key][1]
        return result
      },
      { zh: {}, en: {} },
    )

    function fallbackTranslate(key, params) {
      const entry = TEXT[key]
      const template = entry === undefined ? key : entry[0]
      if (!params) return template
      return template.replace(/\{(\w+)\}/g, function replace(match, name) {
        return Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
      })
    }

    function encodeSessionReferenceUri(sessionId) {
      const bytes = new TextEncoder().encode(JSON.stringify(sessionId))
      let binary = ''
      for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index])
      return 'dsh-session:' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
    }

    function formatSessionReferenceMention(sessionId, label) {
      const text = String(label === undefined || label === null || label === '' ? sessionId : label)
        .replace(/[\\\]]/g, function escape(match) { return '\\' + match })
      return '@[' + text + '](' + encodeSessionReferenceUri(sessionId) + ')'
    }

    let cache = { state: null, error: null, loading: true }
    const listeners = new Set()
    let inFlight = null

    function publish(patch) {
      cache = Object.assign({}, cache, patch)
      for (const listener of listeners) {
        try { listener(cache) } catch (error) { console.error('[related-sessions] listener failed', error) }
      }
    }

    async function parseResponse(response) {
      let data
      try {
        data = await response.json()
      } catch {
        throw new Error('HTTP ' + response.status)
      }
      if (!response.ok || !data || data.ok === false) {
        throw new Error(data && data.error ? data.error : 'HTTP ' + response.status)
      }
      return data
    }

    function refreshFromHost() {
      if (inFlight) return inFlight
      inFlight = (async function load() {
        try {
          const response = await fetch(ENDPOINT, { credentials: 'same-origin', cache: 'no-store' })
          const data = await parseResponse(response)
          publish({ state: data, error: null, loading: false })
          return data
        } catch (error) {
          publish({ error: error instanceof Error ? error.message : String(error), loading: false })
          throw error
        } finally {
          inFlight = null
        }
      })()
      return inFlight
    }

    async function postJson(payload) {
      let response
      try {
        response = await fetch(ENDPOINT, {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      } catch (error) {
        throw new Error(error instanceof Error ? error.message : String(error))
      }
      return parseResponse(response)
    }

    async function act(payload) {
      const data = await postJson(payload)
      publish({ state: data, error: null, loading: false })
      return data
    }

    let pollTimer = null
    function tickCache() {
      if (typeof document !== 'undefined' && document.hidden) return
      refreshFromHost().catch(function ignore() {})
    }
    function ensurePolling() {
      if (pollTimer !== null) return
      pollTimer = setInterval(tickCache, POLL_MS)
    }
    function releasePollingIfIdle() {
      if (listeners.size === 0 && pollTimer !== null) {
        clearInterval(pollTimer)
        pollTimer = null
      }
    }

    function useCache() {
      const [snapshot, setSnapshot] = useState(cache)
      useEffect(function subscribe() {
        function listener(next) { setSnapshot(next) }
        listeners.add(listener)
        setSnapshot(cache)
        ensurePolling()
        if (!cache.state && !inFlight) refreshFromHost().catch(function ignore() {})
        function onFocus() { tickCache() }
        window.addEventListener('focus', onFocus)
        return function dispose() {
          listeners.delete(listener)
          releasePollingIfIdle()
          window.removeEventListener('focus', onFocus)
        }
      }, [])
      return snapshot
    }

    function iconSvg(size) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 64 64', 'aria-hidden': 'true',
        focusable: 'false', style: { display: 'block', flex: 'none' },
      },
        h('path', {
          d: 'M12 16h24a6 6 0 0 1 6 6v9a6 6 0 0 1-6 6H24l-8 8v-8h-4a6 6 0 0 1-6-6v-9a6 6 0 0 1 6-6z',
          fill: 'none', stroke: 'currentColor', strokeWidth: 3.2, strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M31 32h16a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6h-3l-7 7v-7h-6a6 6 0 0 1-6-6v-8a6 6 0 0 1 6-6z',
          fill: 'none', stroke: 'currentColor', strokeWidth: 3.2, strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M34 40h10M34 45h6',
          fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round',
        }),
      )
    }

    function pad2(n) { return String(n).padStart(2, '0') }

    function formatTimestamp(ms) {
      if (ms === null || ms === undefined) return ''
      const d = new Date(ms)
      if (Number.isNaN(d.getTime())) return ''
      return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
    }

    function fieldLabel(t, field) {
      if (field === 'title') return t('fieldTitle')
      if (field === 'prompt') return t('fieldPrompt')
      if (field === 'response') return t('fieldResponse')
      return t('fieldOther')
    }

    const CSS = `
      .sr-page { height: 100%; overflow-y: auto; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); box-sizing: border-box; }
      .sr-page * { box-sizing: border-box; }
      .sr-canvas { max-width: 880px; margin: 0 auto; padding: 44px 30px 72px; }
      .sr-hero { display: flex; align-items: flex-start; gap: 18px; margin-bottom: 26px; }
      .sr-hero-mark { width: 54px; height: 54px; flex: none; display: flex; align-items: center; justify-content: center; border-radius: 17px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); }
      .sr-kicker { margin: 2px 0 4px; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); }
      .sr-title { margin: 0; font-size: 30px; line-height: 1.2; font-weight: 680; }
      .sr-sub { margin: 7px 0 0; color: var(--dsw-alias-label-secondary); font-size: 14px; line-height: 1.6; }
      .sr-card { margin-top: 24px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; padding: 19px; background: var(--dsw-alias-bg-layer-1); }
      .sr-card h2 { margin: 0; font-size: 16px; }
      .sr-card p { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.65; }
      .sr-settingrow { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 15px; }
      .sr-inline { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
      .sr-switch { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; cursor: pointer; }
      .sr-switch input { width: 16px; height: 16px; accent-color: var(--dsw-alias-brand-primary); }
      .sr-select { font: inherit; font-size: 13px; line-height: 1.3; padding: 7px 26px 7px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); max-width: 100%; }
      .sr-select:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
      .sr-searchrow { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
      .sr-input { flex: 1; min-width: 0; font: inherit; font-size: 13px; line-height: 1.4; padding: 8px 11px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }
      .sr-input::placeholder { color: var(--dsw-alias-label-secondary); }
      .sr-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
      .sr-status { margin-top: 12px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
      .sr-status-error { color: var(--dsw-alias-state-error-primary); }
      .sr-notice { margin: 16px 0 0; padding: 11px 14px; border-radius: 11px; font-size: 13px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); }
      .sr-notice-ok { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, transparent); }
      .sr-notice-error { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent); }
      .sr-empty { text-align: center; padding: 34px 20px 38px; color: var(--dsw-alias-label-secondary); border: 1px dashed var(--dsw-alias-border-l2); border-radius: 16px; margin-top: 24px; font-size: 13px; }
      .sr-list { list-style: none; padding: 0; margin: 14px 0 0; display: flex; flex-direction: column; gap: 9px; }
      .sr-item { display: flex; align-items: flex-start; gap: 12px; padding: 13px 14px; border-radius: 13px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
      .sr-itemmain { flex: 1; min-width: 0; }
      .sr-itemtitle { padding: 0; border: 0; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 14px; font-weight: 600; text-align: left; cursor: pointer; overflow-wrap: anywhere; }
      .sr-itemtitle:hover { text-decoration: underline; }
      .sr-itemtitle:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; border-radius: 3px; }
      .sr-quote { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.55; overflow-wrap: anywhere; }
      .sr-meta { margin-top: 5px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
      .sr-btn { font: inherit; font-size: 12px; line-height: 1.2; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; padding: 7px 11px; cursor: pointer; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); white-space: nowrap; flex: none; }
      .sr-btn-small { padding: 6px 9px; font-size: 11px; }
      .sr-btn:hover { background: var(--dsw-alias-bg-layer-2); }
      .sr-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
      .sr-btn:disabled { opacity: .5; cursor: default; }
      .sr-foot { margin-top: 16px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.6; }
      .sr-hiddenbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
      .sr-turn { margin: 10px 0 2px; padding: 11px 13px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--dsw-alias-border-l1)); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-family: inherit; }
      .sr-turn-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 7px; color: var(--dsw-alias-brand-primary); font-size: 12px; font-weight: 650; }
      .sr-turn-hint { color: var(--dsw-alias-label-secondary); font-weight: 400; }
      .sr-turn-item { display: flex; align-items: flex-start; gap: 10px; padding: 7px 0; border-top: 1px solid var(--dsw-alias-border-l1); }
      .sr-turn-itemmain { flex: 1; min-width: 0; }
      .sr-turn-title { padding: 0; border: 0; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 14px; font-weight: 600; text-align: left; cursor: pointer; overflow-wrap: anywhere; }
      .sr-turn-title:hover { text-decoration: underline; }
      .sr-turn-title:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; border-radius: 3px; }
      .sr-turn-quote { margin-top: 3px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
      .sr-turn-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; flex: 0 1 auto; max-width: 58%; }
      @media (max-width: 720px) { .sr-canvas { padding: 28px 16px 55px; } .sr-hero-mark { width: 44px; height: 44px; border-radius: 14px; } .sr-title { font-size: 26px; } .sr-item { flex-wrap: wrap; } .sr-turn-item { flex-wrap: wrap; } .sr-turn-actions { max-width: 100%; justify-content: flex-start; } }
    `

    function RecallNavIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 20
      const active = Boolean(props && props.active)
      return h('span', {
        style: {
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          color: active ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-label-secondary)',
        },
      }, iconSvg(size))
    }

    function RecallPanel(props) {
      const t = props.t
      const snapshot = useCache()
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState(null)
      const [confirmClear, setConfirmClear] = useState(false)
      const [manualQuery, setManualQuery] = useState('')
      const [manualBusy, setManualBusy] = useState(false)
      const [manualResults, setManualResults] = useState(null)
      const [manualError, setManualError] = useState(null)
      const [manualSubmittedQuery, setManualSubmittedQuery] = useState('')
      const [manualComplete, setManualComplete] = useState(true)
      const archivedSessionIds = props.useWorkspaces
        ? props.useWorkspaces(function selectArchived(workspaceSnapshot) {
          return workspaceSnapshot.archivedSessionIds
        })
        : EMPTY_IDS
      const state = snapshot.state

      useEffect(function clearNotice() {
        if (!notice) return undefined
        const timer = setTimeout(function clear() { setNotice(null) }, 6500)
        return function cancel() { clearTimeout(timer) }
      }, [notice])

      function errorMessage(error) {
        return error instanceof Error ? error.message : String(error)
      }

      async function runAction(payload, okText) {
        if (busy) return
        setBusy(true)
        setNotice(null)
        try {
          await act(payload)
          if (okText) setNotice({ tone: 'ok', text: okText })
        } catch (error) {
          setNotice({ tone: 'error', text: t('noticeFailed', { message: errorMessage(error) }) })
        } finally {
          setBusy(false)
        }
      }

      function saveEnabled(next) {
        runAction({ action: 'setEnabled', enabled: next }, t(next ? 'noticeEnabled' : 'noticeDisabled'))
      }

      function saveScope(next) {
        runAction({ action: 'setScope', scope: next }, t('scopeNotice'))
      }

      function dismissSession(sessionId) {
        runAction({ action: 'dismiss', sessionId }, t('dismissed'))
      }

      function restoreHidden() {
        runAction({ action: 'restoreHidden' }, t('restoreNotice'))
      }

      function clearAll() {
        setConfirmClear(false)
        runAction({ action: 'clear' }, t('clearNotice'))
      }

      async function searchManual() {
        const query = manualQuery.trim()
        if (query.length < 2 || manualBusy) return
        setManualBusy(true)
        setManualError(null)
        try {
          const data = await postJson({ action: 'manualSearch', query })
          setManualResults(Array.isArray(data.results) ? data.results : [])
          setManualSubmittedQuery(query)
          setManualComplete(data.complete !== false)
        } catch (error) {
          setManualError(errorMessage(error))
          setManualResults(null)
          setManualSubmittedQuery('')
        } finally {
          setManualBusy(false)
        }
      }

      function openSession(sessionId) {
        if (sessionId && typeof props.openSession === 'function') props.openSession(sessionId)
      }

      const archived = Array.isArray(archivedSessionIds) ? archivedSessionIds : EMPTY_IDS
      function isVisible(session) {
        return session && typeof session.sessionId === 'string' && !archived.includes(session.sessionId)
      }

      function sessionRow(session, allowDismiss, actionsBusy) {
        const when = formatTimestamp(session.matchedAt)
        const meta = when
          ? t('meta', { field: fieldLabel(t, session.field), when })
          : fieldLabel(t, session.field)
        return h('li', { key: session.sessionId, className: 'sr-item' },
          h('div', { className: 'sr-itemmain' },
            h('button', {
              type: 'button', className: 'sr-itemtitle',
              onClick: function open() { openSession(session.sessionId) },
            }, session.title),
            session.snippet ? h('div', { className: 'sr-quote' }, session.snippet) : null,
            h('div', { className: 'sr-meta' }, meta),
            session.recommendedAt
              ? h('div', { className: 'sr-meta' }, t('recommendedAt', { when: formatTimestamp(session.recommendedAt) }))
              : null,
          ),
          h('div', { className: 'sr-inline' },
            h('button', {
              type: 'button', className: 'sr-btn',
              'aria-label': t('open') + ': ' + session.title,
              onClick: function open() { openSession(session.sessionId) },
            }, t('open')),
            allowDismiss
              ? h('button', {
                  type: 'button', className: 'sr-btn sr-btn-small',
                  disabled: actionsBusy,
                  'aria-label': t('dismiss') + ': ' + session.title,
                  onClick: function dismiss() { dismissSession(session.sessionId) },
                }, t('dismiss'))
              : null,
          ),
        )
      }

      const hero = h('div', { className: 'sr-hero' },
        h('div', { className: 'sr-hero-mark' }, iconSvg(28)),
        h('div', null,
          h('p', { className: 'sr-kicker' }, t('kicker')),
          h('h1', { className: 'sr-title' }, t('title')),
          h('p', { className: 'sr-sub' }, t('subtitle')),
        ),
      )

      if (!state) {
        return h('div', { className: 'sr-page' },
          h('style', null, CSS),
          h('div', { className: 'sr-canvas' },
            hero,
            snapshot.error
              ? h('div', { className: 'sr-empty', role: 'alert' },
                  h('div', null, t('loadFailed')),
                  h('p', null, snapshot.error),
                  h('div', { style: { marginTop: '14px' } }, h('button', { type: 'button', className: 'sr-btn', onClick: function retry() { refreshFromHost().catch(function ignore() {}) } }, t('retry'))),
                )
              : h('div', { className: 'sr-empty' }, t('loading')),
          ),
        )
      }

      const seen = new Set()
      const recent = []
      for (const record of (state.recommendations || [])) {
        for (const session of (record.sessions || [])) {
          if (!isVisible(session) || seen.has(session.sessionId)) continue
          seen.add(session.sessionId)
          recent.push({ ...session, recommendedAt: record.createdAt })
          if (recent.length >= 12) break
        }
        if (recent.length >= 12) break
      }

      const scope = state.settings && state.settings.scope === 'workspace' ? 'workspace' : 'global'
      const manualVisible = Array.isArray(manualResults) ? manualResults.filter(isVisible) : []
      const hiddenCount = Number.isFinite(state.hiddenCount) ? state.hiddenCount : 0

      return h('div', { className: 'sr-page' },
        h('style', null, CSS),
        h('div', { className: 'sr-canvas' },
          hero,
          snapshot.error
            ? h('div', { className: 'sr-notice sr-notice-error', role: 'alert' },
                t('noticeFailed', { message: snapshot.error }), ' ',
                h('button', { type: 'button', className: 'sr-btn', onClick: function retry() { refreshFromHost().catch(function ignore() {}) } }, t('retry')),
              )
            : null,
          h('section', { className: 'sr-card', 'aria-labelledby': 'sr-settings-title' },
            h('h2', { id: 'sr-settings-title' }, t('settingsTitle')),
            h('p', null, t('enableHint')),
            h('div', { className: 'sr-settingrow' },
              h('label', { className: 'sr-switch' },
                h('input', {
                  type: 'checkbox', checked: state.enabled === true, disabled: busy,
                  onChange: function toggle(event) { saveEnabled(event.target.checked) },
                }),
                t('enableLabel'),
              ),
            ),
            h('div', { className: 'sr-settingrow' },
              h('label', { htmlFor: 'sr-scope', className: 'sr-switch' }, t('scopeTitle')),
              h('select', {
                id: 'sr-scope', className: 'sr-select', value: scope, disabled: busy,
                'aria-label': t('scopeLabel'),
                onChange: function change(event) { saveScope(event.target.value) },
              },
                h('option', { value: 'global' }, t('scopeGlobal')),
                h('option', { value: 'workspace' }, t('scopeWorkspace')),
              ),
            ),
            h('p', null, t('scopeHint')),
            state.running ? h('div', { className: 'sr-status' }, t('running')) : null,
            state.searchAvailable === false
              ? h('div', { className: 'sr-status sr-status-error' }, t('searchUnavailable'))
              : null,
            state.lastError
              ? h('div', { className: 'sr-status sr-status-error', role: 'alert' }, t('error', { message: state.lastError }))
              : null,
            h('div', { className: 'sr-status' }, t('callNote')),
            h('div', { className: 'sr-settingrow' },
              hiddenCount > 0
                ? h('span', { className: 'sr-status', style: { marginTop: 0 } }, t('hiddenCount', { n: hiddenCount }))
                : null,
              hiddenCount > 0
                ? h('button', { type: 'button', className: 'sr-btn sr-btn-small', disabled: busy, onClick: restoreHidden }, t('restoreHidden'))
                : null,
              confirmClear
                ? h('span', { className: 'sr-inline' },
                    h('span', { className: 'sr-status', style: { marginTop: 0 } }, t('clearConfirmHint')),
                    h('button', { type: 'button', className: 'sr-btn sr-btn-small', disabled: busy, onClick: clearAll, autoFocus: true }, t('clearConfirm')),
                    h('button', { type: 'button', className: 'sr-btn sr-btn-small', disabled: busy, onClick: function cancel() { setConfirmClear(false) } }, t('cancel')),
                  )
                : h('span', { className: 'sr-inline' },
                    h('button', { type: 'button', className: 'sr-btn sr-btn-small', disabled: busy, onClick: function ask() { setConfirmClear(true) } }, t('clear')),
                    h('span', { className: 'sr-status', style: { marginTop: 0 } }, t('clearHint')),
                  ),
            ),
          ),
          notice ? h('div', { className: 'sr-notice ' + (notice.tone === 'ok' ? 'sr-notice-ok' : 'sr-notice-error'), role: notice.tone === 'ok' ? 'status' : 'alert' }, notice.text) : null,
          h('section', { className: 'sr-card', 'aria-labelledby': 'sr-manual-title' },
            h('h2', { id: 'sr-manual-title' }, t('manualTitle')),
            h('p', null, t('manualHint')),
            state.enabled === false ? h('div', { className: 'sr-status' }, t('manualOff')) : null,
            h('div', { className: 'sr-searchrow' },
              h('input', {
                type: 'search', className: 'sr-input', value: manualQuery, disabled: manualBusy,
                placeholder: t('manualPlaceholder'), 'aria-label': t('manualLabel'), maxLength: 80,
                onChange: function change(event) {
                  setManualQuery(event.target.value)
                  setManualResults(null)
                  setManualError(null)
                  setManualSubmittedQuery('')
                },
                onKeyDown: function key(event) { if (event.key === 'Enter') { event.preventDefault(); searchManual() } },
              }),
              h('button', { type: 'button', className: 'sr-btn', disabled: manualBusy || manualQuery.trim().length < 2, onClick: searchManual }, manualBusy ? t('manualSearching') : t('manualSearch')),
            ),
            manualError ? h('div', { className: 'sr-status sr-status-error', role: 'alert' }, t('manualError', { message: manualError })) : null,
            manualResults !== null
              ? (manualVisible.length === 0
                  ? h('div', { className: 'sr-status' }, t('manualEmpty'))
                  : h('div', null,
                      h('div', { className: 'sr-status' }, t('manualResults', { query: manualSubmittedQuery, n: manualVisible.length })),
                      manualComplete ? null : h('div', { className: 'sr-status' }, t('manualIncomplete')),
                      h('ul', { className: 'sr-list' },
                        manualVisible.map(function renderManual(session) { return sessionRow(session, false, false) }),
                      ),
                    ))
              : null,
          ),
          h('section', { className: 'sr-card', 'aria-labelledby': 'sr-recent-title' },
            h('h2', { id: 'sr-recent-title' }, t('recentTitle')),
            recent.length === 0
              ? h('div', { className: 'sr-empty' }, t(state.enabled === true ? 'recentEmpty' : 'recentOff'))
              : h('ul', { className: 'sr-list' },
                  recent.map(function renderItem(session) { return sessionRow(session, true, busy) }),
                ),
          ),
          h('div', { className: 'sr-foot' }, t('localNote')),
        ),
      )
    }

    function TurnRecallChip(props) {
      const t = props.t
      const snapshot = useCache()
      const [busyId, setBusyId] = useState('')
      const [failure, setFailure] = useState('')
      const [mergedIds, setMergedIds] = useState(function initMerged() { return {} })
      const state = snapshot.state
      const sessionId = props.sessionId
      const turn = props.turn && typeof props.turn === 'object' ? props.turn.turn : undefined
      const archivedSessionIds = props.useWorkspaces
        ? props.useWorkspaces(function selectArchived(workspaceSnapshot) {
          return workspaceSnapshot.archivedSessionIds
        })
        : EMPTY_IDS
      if (!state || typeof sessionId !== 'string' || typeof turn !== 'number') return null
      if (state.enabled === false) return null
      const record = (state.recommendations || []).find(function matching(item) {
        return item && item.sessionId === sessionId && item.turn === turn
      })
      if (!record || !Array.isArray(record.sessions)) return null
      const archived = Array.isArray(archivedSessionIds) ? archivedSessionIds : EMPTY_IDS
      const sessions = record.sessions.filter(function visible(session) {
        return session && typeof session.sessionId === 'string' && !archived.includes(session.sessionId)
      }).slice(0, 3)
      if (sessions.length === 0) return null

      function openSession(id) {
        if (id && typeof props.openSession === 'function') props.openSession(id)
      }

      async function dismissSession(id) {
        if (busyId) return
        setBusyId(id)
        setFailure('')
        try {
          await act({ action: 'dismiss', sessionId: id })
        } catch (error) {
          setFailure(error instanceof Error ? error.message : String(error))
        } finally {
          setBusyId('')
        }
      }

      function mergeSession(session) {
        if (busyId || mergedIds[session.sessionId]) return
        setFailure('')
        let result
        try {
          result = props.mergeSession(sessionId, session)
        } catch (error) {
          result = { ok: false, reason: 'error' }
        }
        if (result && result.ok) {
          setMergedIds(function markInserted(previous) {
            const next = Object.assign({}, previous)
            next[session.sessionId] = true
            return next
          })
        } else {
          setFailure(t(result && result.reason === 'blocked' ? 'mergeBlocked' : 'mergeUnavailable'))
        }
      }

      return h('div', { className: 'sr-turn', role: 'group', 'aria-label': t('relatedTitle', { n: sessions.length }) },
        h('style', null, CSS),
        h('div', { className: 'sr-turn-head' },
          h('span', null, t('relatedTitle', { n: sessions.length })),
          h('span', { className: 'sr-turn-hint' }, t('relatedHint')),
        ),
        sessions.map(function renderSession(session) {
          const snippet = session.snippet ? String(session.snippet).slice(0, 180) : ''
          const when = formatTimestamp(session.matchedAt)
          const meta = when
            ? t('meta', { field: fieldLabel(t, session.field), when })
            : fieldLabel(t, session.field)
          return h('div', { key: session.sessionId, className: 'sr-turn-item' },
            h('div', { className: 'sr-turn-itemmain' },
              h('button', {
                type: 'button', className: 'sr-turn-title',
                onClick: function open() { openSession(session.sessionId) },
              }, session.title),
              snippet ? h('div', { className: 'sr-turn-quote' }, snippet) : null,
              h('div', { className: 'sr-turn-quote' }, meta),
            ),
            h('div', { className: 'sr-turn-actions' },
              h('button', {
                type: 'button', className: 'sr-btn',
                'aria-label': t('open') + ': ' + session.title,
                onClick: function open() { openSession(session.sessionId) },
              }, t('open')),
              h('button', {
                type: 'button', className: 'sr-btn',
                disabled: busyId === session.sessionId || Boolean(mergedIds[session.sessionId]),
                title: t('mergeHint'),
                'aria-label': (mergedIds[session.sessionId] ? t('merged') : t('merge')) + ': ' + session.title,
                onClick: function merge() { mergeSession(session) },
              }, mergedIds[session.sessionId] ? t('merged') : t('merge')),
              h('button', {
                type: 'button', className: 'sr-btn sr-btn-small',
                disabled: busyId === session.sessionId,
                'aria-label': t('dismiss') + ': ' + session.title,
                onClick: function dismiss() { dismissSession(session.sessionId) },
              }, t('dismiss')),
            ),
          )
        }),
        failure ? h('div', { className: 'sr-turn-quote', role: 'alert' }, t('noticeFailed', { message: failure })) : null,
      )
    }

    function apply(ctx) {
      const locale = ctx.get ? ctx.get('locale') : undefined
      let translate = fallbackTranslate
      if (locale) {
        try {
          ctx.effect(function registerLocale() { return locale.register(NS, DICTS) }, 'related-sessions: locale')
          translate = locale.bind(NS)
        } catch (error) {
          console.error('[related-sessions] locale registration failed', error)
        }
      }

      function openSession(sessionId) {
        if (!sessionId) return
        try {
          const ui = ctx.get ? ctx.get('uiWorkspace') : undefined
          if (ui && typeof ui.openSession === 'function') ui.openSession(sessionId)
        } catch (error) {
          console.error('[related-sessions] could not open session', error)
        }
      }

      function mergeSession(currentSessionId, target) {
        try {
          const sessions = ctx.get ? ctx.get('sessions') : undefined
          const conversation = ctx.get ? ctx.get('conversation') : undefined
          if (!sessions || typeof sessions.binding !== 'function' || !conversation
            || !conversation.input || typeof conversation.input.for !== 'function') {
            return { ok: false, reason: 'unavailable' }
          }
          const binding = sessions.binding(currentSessionId)
          if (!binding || !binding.ctx) return { ok: false, reason: 'unavailable' }
          const input = conversation.input.for(binding.ctx)
          if (!input || typeof input.addReferences !== 'function'
            || typeof input.canInsertReferences !== 'function' || !input.canInsertReferences()) {
            return { ok: false, reason: 'blocked' }
          }
          const label = typeof target.title === 'string' && target.title.trim()
            ? target.title.trim()
            : target.sessionId
          const mention = formatSessionReferenceMention(target.sessionId, label)
          const inserted = input.addReferences([{
            source: 'reference', ref: mention, label: label,
            appearance: 'session', clipboardText: mention,
          }])
          if (!inserted) return { ok: false, reason: 'blocked' }
          if (typeof input.focus === 'function') input.focus()
          if (typeof input.notify === 'function') input.notify('info', translate('mergedNotice'))
          return { ok: true }
        } catch (error) {
          console.error('[related-sessions] could not merge session reference', error)
          return { ok: false, reason: 'error' }
        }
      }

      function RecallPanelEntry(props) {
        return h(RecallPanel, { ...props, t: translate, openSession })
      }

      function RecallTurnChip(props) {
        return h(TurnRecallChip, { ...props, t: translate, openSession, mergeSession })
      }

      ctx.effect(function registerEntry() {
        const disposeLauncher = ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist', id: PANEL_ID, order: 45,
            label: function label() { return translate('navTitle') },
          }, RecallNavIcon)
        })
        const disposeMain = ctx.slots.inject('main', function () {
          return ctx.slots.register({ name: 'main', key: PANEL_ID }, RecallPanelEntry)
        })
        return function disposeEntry() {
          try {
            const layout = ctx.get ? ctx.get('layout') : undefined
            const panelInfo = layout && layout.panelInfo && typeof layout.panelInfo.getSnapshot === 'function'
              ? layout.panelInfo.getSnapshot()
              : null
            if (panelInfo && panelInfo.activePanelId === PANEL_ID && typeof layout.selectPanel === 'function') layout.selectPanel(null)
          } catch {}
          try { disposeMain() } catch {}
          try { disposeLauncher() } catch {}
        }
      }, 'related-sessions: sidebar entry and main panel')

      ctx.effect(function registerTurnChip() {
        const disposeChip = ctx.slots.inject('conversation.chat.turnTail', function () {
          return ctx.slots.register({
            name: 'conversation.chat.turnTail', id: 'related-sessions:related', order: 26,
          }, RecallTurnChip)
        })
        return function disposeChipRegistration() {
          try { disposeChip() } catch {}
        }
      }, 'related-sessions: per-turn related conversation card')
    }

    return { inject: ['slots', 'layout', 'locale', 'uiWorkspace'], apply }
  },
})
