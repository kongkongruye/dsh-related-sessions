// Drives the real shipped client component with a minimal React/module-loader stub.
// Verifies "Merge into this chat" inserts the official session reference into the
// current draft and never sends, submits, or calls the network by itself.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const clientSource = fs.readFileSync(path.join(here, '..', 'client.js'), 'utf8')

// --- Official mention algorithm (mirrors @deepseek-ai/dsh-session-reference/grammar). ---
function encodeSessionReferenceUri(sessionId) {
  let binary = ''
  for (const byte of new TextEncoder().encode(JSON.stringify(sessionId))) binary += String.fromCharCode(byte)
  return 'dsh-session:' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}
function officialMention(sessionId, label) {
  const safeLabel = (label ?? sessionId).replace(/[\\\]]/gu, (match) => '\\' + match)
  return `@[${safeLabel}](${encodeSessionReferenceUri(sessionId)})`
}

// --- Minimal React with hook slots we can seed and inspect. ---
const hooks = { slots: [], index: 0 }
function resetHooks(snapshot) {
  hooks.slots = [snapshot]
  hooks.index = 0
}
const React = {
  createElement(type, props, ...children) {
    return { type, props: props || {}, children }
  },
  useState(initial) {
    const index = hooks.index
    hooks.index += 1
    if (!(index in hooks.slots)) hooks.slots[index] = initial
    return [hooks.slots[index], (next) => {
      hooks.slots[index] = typeof next === 'function' ? next(hooks.slots[index]) : next
    }]
  },
  useEffect() {},
}

let captured = null
globalThis.window = {
  __ModuleLoader__: { load(definition) { captured = definition } },
}
// Any accidental network use during the merge click is a test failure.
globalThis.fetch = () => { throw new Error('network must not be used by merge') }
globalThis.document = { hidden: false }
new Function(clientSource)()
assert.equal(captured?.id, 'dsh-related-sessions', 'client module loaded')
const mod = captured.factory((name) => {
  if (name === 'react') return React
  throw new Error('unexpected client dependency: ' + name)
})
assert.ok(Array.isArray(mod.inject), 'module exposes inject list')
assert.equal(typeof mod.apply, 'function', 'module exposes apply')

// --- Fake Host/Client services used by apply() and the merge action. ---
let dicts = null
let registered = null
const currentSessionId = 'current-session'
const bindingCtx = { kind: 'current-session-scope' }
const services = {}
const makeInput = (overrides = {}) => ({
  canInsertReferences: () => true,
  addReferences: () => true,
  focus: () => {},
  notify: () => {},
  // These must never be called by the merge action.
  setDraft: () => { throw new Error('merge must not replace the draft') },
  submit: () => { throw new Error('merge must not submit') },
  ...overrides,
})
let input = makeInput()
let added = []
let focusCalls = 0
let notified = []
let forCtx = null
input = makeInput({
  addReferences(refs) { added = refs.map((ref) => ({ ...ref })); return true },
  focus() { focusCalls += 1 },
  notify(level, text) { notified.push([level, text]) },
})
services.locale = {
  register(ns, value) { dicts = value; return () => {} },
  bind() {
    return (key, params) => {
      let text = dicts?.zh?.[key] ?? key
      if (params) {
        text = text.replace(/\{(\w+)\}/g, (match, name) => (
          Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
        ))
      }
      return text
    }
  },
}
services.slots = {
  inject(key, callback) { callback(); return () => {} },
  register(entry, component) { registered = { entry, component }; return () => {} },
}
services.sessions = {
  binding(id) { return id === currentSessionId ? { ctx: bindingCtx, sessionId: id } : undefined },
}
services.conversation = {
  input: {
    for(ctx) { forCtx = ctx; return input },
  },
}
const fakeCtx = {
  get(name) { return services[name] },
  effect(fn) { fn() },
  slots: services.slots,
  layout: services.layout,
  locale: services.locale,
}

mod.apply(fakeCtx)
assert.equal(registered?.entry?.name, 'conversation.chat.turnTail', 'turn-tail slot registered')

const target = {
  sessionId: 'old-session',
  title: '旧会话 [标题]\\x',
  snippet: '旧会话里的一段内容',
  field: 'prompt',
  matchedAt: Date.now(),
}
const state = {
  enabled: true,
  recommendations: [{ sessionId: currentSessionId, turn: 3, sessions: [target] }],
}
const snapshot = { state, error: null, loading: false }

function walk(node, visit) {
  if (node === null || node === undefined) return
  if (Array.isArray(node)) { for (const child of node) walk(child, visit); return }
  if (typeof node !== 'object') return
  visit(node)
  if (node.children) walk(node.children, visit)
}
function renderTurnChip() {
  const wrapper = registered.component({ sessionId: currentSessionId, turn: { turn: 3 }, useWorkspaces: () => [] })
  hooks.index = 0
  return wrapper.type(wrapper.props)
}
function findButton(tree, label) {
  let found = null
  walk(tree, (node) => {
    if (node.type === 'button' && node.children?.length === 1 && node.children[0] === label) found = node
  })
  assert.ok(found, 'button found: ' + label)
  return found
}

// --- Success path: click merges the official reference into the draft only. ---
resetHooks(snapshot)
const tree = renderTurnChip()
const mergeButton = findButton(tree, '合并到当前对话')
assert.equal(mergeButton.props.disabled, false, 'merge button enabled')
mergeButton.props.onClick()
const expected = officialMention(target.sessionId, target.title)
assert.equal(forCtx, bindingCtx, 'composer resolved for the current session scope')
assert.equal(added.length, 1, 'exactly one reference inserted')
assert.deepEqual(added[0], {
  source: 'reference',
  ref: expected,
  label: target.title,
  appearance: 'session',
  clipboardText: expected,
}, 'official session mention inserted as an atomic chip')
assert.equal(focusCalls, 1, 'composer focused')
assert.deepEqual(notified, [['info', dicts.zh.mergedNotice]], 'composer notice shown')
assert.deepEqual(hooks.slots[3], { [target.sessionId]: true }, 'button state becomes Added to draft')
console.log('PASS merge inserts official session reference into draft; no send / no network')

// --- Failure path: unavailable composer reports it and inserts nothing. ---
added = []
focusCalls = 0
notified = []
input = makeInput({
  canInsertReferences: () => false,
  addReferences(refs) { added = refs; return true },
  focus() { focusCalls += 1 },
  notify(level, text) { notified.push([level, text]) },
})
services.conversation.input.for = (ctx) => { forCtx = ctx; return input }
resetHooks(snapshot)
const blockedTree = renderTurnChip()
findButton(blockedTree, '合并到当前对话').props.onClick()
assert.equal(added.length, 0, 'no reference inserted while composer is blocked')
assert.equal(focusCalls, 0, 'composer not focused on failure')
assert.equal(notified.length, 0, 'no success notice on failure')
assert.equal(hooks.slots[2], dicts.zh.mergeBlocked, 'failure reason shown to the user')
console.log('PASS blocked composer -> nothing inserted, user-visible reason shown')

console.log('ALL RELATED SESSIONS CLIENT MERGE TESTS PASSED')
