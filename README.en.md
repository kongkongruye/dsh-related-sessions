# Related conversations

**After each turn, find the old conversations that relate to it. Recommend them by default — never inject them; open only when you choose, or merge one into this chat explicitly.**

A standalone plugin for DeepSeek Harness (DSH). After every normally completed turn, the current default model extracts a few search terms from that turn. DSH's local session search then looks for related material in conversation **titles, user prompts, and assistant replies**. Related old conversations appear below the reply. The plugin does not inject old content automatically and does not build a long-term memory store; you can explicitly click **Merge into this chat** and send the reference to bring a read-only snapshot of that conversation into the current chat.

> A third-party community plugin, not affiliated with or endorsed by DeepSeek.

## What it does

- **Automatic per-turn recommendations**: after a normally completed turn, the current default model extracts 1–4 short search terms, then the plugin uses DSH local session search.
- **Reads only three fields**: title, user prompt, and assistant reply. It does not ask for reasoning, tool calls, or tool output.
- **Card below the reply**: when matches exist, shows “Related local conversations (N)” with title, short snippet, matched field, and time. Click the title or Open to open the original conversation.
- **Merge into this chat (optional)**: every recommendation has a **Merge into this chat** button. It only inserts an official `@` session reference (`dsh-session:` mention) into the current draft; it does **not** send automatically. When you add a question or send it, DSH's session-reference service captures a read-only text snapshot of that conversation as background for this conversation. The old conversation log is not rewritten.
- **Sidebar panel**: on/off switch, search scope, status, recent recommendations, manual search, clear, and hidden-item management.
- **Manual search**: if automatic recommendations miss it, type keywords in the panel. Manual search always covers all local conversations (up to 8 results) and applies the same private-title filter and snippet redaction. Changing the input clears old results; an incomplete local index is disclosed.
- **Scope**: automatic recommendations can search “All local conversations (including other workspaces)” or “Only the current workspace”. In workspace scope, a turn with no working directory is skipped with a visible message instead of silently falling back to global search.
- **Low interruption**: no card when nothing matches. At most 3 recommendations; current session, child sessions with a parent, and archived sessions (filtered by the UI) are excluded.
- **Never recommend and clear**: every recommendation can be marked “Never recommend”. This removes it from automatic recommendations and “Recently recommended”, but **manual search still finds it**. The panel shows the hidden count and restores them in one click. Recommendation records can be cleared without deleting the original conversations.
- **Privacy controls**:
  - Conversations whose titles contain `[私密]`, `[private]`, `[no-recall]`, or `[不参与回忆]` are excluded from recommendations and manual results.
  - Known credential shapes in titles/snippets (private-key blocks, Bearer tokens, `sk-`/`ghp_`/`xoxb-`/`AKIA...`, `password=`/`token=` assignments, email addresses) are redacted before storage/display.
  - New records store only session id, title, short snippet, matched field, match time, and working directory; no search terms or full conversations are stored. Upgrading strips search terms from old records and re-redacts/re-filters stored snippets.
- **Independent switch**: turning automatic recommendations off stops the extractor model call and local searches. Existing records are kept and shown again when re-enabled. Manual search remains available.

## What it does not do

- It never injects old conversation content automatically; only after you click **Merge into this chat** and send the reference does DSH bring it in as a read-only snapshot.
- It does not literally merge two session logs, does not fork, and does not modify history; it creates no follow-ups, investment reviews, scheduled tasks, or memory database.
- It does not search other chat sources online or send data to a plugin server.
- It does not read or modify other plugins' data; search goes through DSH's `sessionSearch` service.
- It does not backfill turns that happened before installation.

## Install

Requires DSH `^0.4.0-rc.1` and an enabled local session search service (`sessionSearch`) in the profile.

Install from GitHub (pin the release tag):

```sh
dsh plugin --profile desktop add github:kongkongruye/dsh-related-sessions#v0.3.0
# Web profile:
dsh plugin --profile web add github:kongkongruye/dsh-related-sessions#v0.3.0
```

You can also open **Plugins → Add plugin** in DSH and paste the same GitHub address. If your DSH version only accepts a local directory, clone `https://github.com/kongkongruye/dsh-related-sessions.git` first and select the cloned directory.

Enable the plugin; if the host is not using hot reload, fully restart DSH. The sidebar gets a **Related conversations** entry. There are no third-party runtime dependencies and no build step.

> Upgrading from the local `@local/session-recall`: the public plugin keeps the same local storage unit, so existing recommendations and the on/off setting are preserved. Disable the old local bundle after installing the public one to avoid running both.

## Settings and use

Sidebar **Related conversations**:

| Control | Effect |
|---|---|
| Recommend related local conversations | Master switch. Turning it off stops model calls and automatic search; existing records stay |
| Recommendation scope | All local conversations (including other workspaces) or only the current workspace |
| Hidden count / Restore hidden | Shows how many conversations were hidden via “Never recommend”; hiding affects only automatic and recent recommendations, while manual search still finds them. Restoring makes them eligible again |
| Clear recommendation records | Two-step confirmation; deletes local recommendation records, never original conversations |
| Search local conversations | Manual keyword search with title, snippet, historical match time, and field (up to 8 results); opens the original conversation |

Below a reply:

- “Related local conversations (N)”: click a title or Open to open the conversation; click **Merge into this chat** to add a reference to that conversation to the current draft (not sent automatically; sending brings in the read-only snapshot); click Never recommend to hide it from automatic recommendations.
- After a successful merge, the row shows “Added to draft” and a notice appears at the composer. You can keep editing, add a question, or remove the reference before sending.
- The card appears only when auto-recommendations are on, a match exists for this turn, and it is not hidden or archived.

## How it works

1. After a normally completed turn, read that turn's user text and assistant text.
2. Ask the current default model for 1–4 short search terms (send only the turn text; not reasoning or tool output).
3. Search `title`, `prompt`, and `response` through `sessionSearch`; the default automatic scope is all local conversations and can be limited to the current workspace.
4. Exclude the current session, child sessions, private-marked conversations, and hidden conversations; redact titles/snippets.
5. Merge multiple query result lists round-robin, deduplicate by session, and keep at most three.
6. Save a recommendation record (id, title, short snippet, matched field, match time, working directory). The UI matches it by session id and turn.
7. The local index may lag the just-finished turn. Empty first looks or incomplete indexes are retried up to three times so a fresh turn is not silently missed.

## Data and privacy

- Recommendation records live in local `DSH_HOME/storages/session_recall.json` (the unit name is kept for upgrade compatibility).
- Stored fields: session id, title, short snippet, matched field, match time, working directory. **New versions do not store search terms.**
- The extractor sends only that turn's user text (up to about 5,000 characters) and assistant text (up to about 6,000 characters) to the current default DSH model. The model provider may be off-device and charges follow your plan. It does not read reasoning, tool output, or other plugins' data.
- Automatic search uses `sessionSearch` fields `title`, `prompt`, `response`; the plugin has no server and does not send data to the plugin author.
- Known credential shapes are redacted, but this is not a complete data-loss-prevention system. For conversations you are unsure about, mark the title or turn automatic recommendations off/clear records.
- Title markers must be present when a session is searched or saved. If a session is recommended first and renamed later, the old stored title/snippet may remain. Use Clear recommendation records; a session whose title is marked private is also filtered from manual search.
- Clearing and hiding affect only this plugin's local records. They never modify/delete original conversations or change DSH login, workspaces, or attachments.
- Each turn adds one model call using the current default model; cost and whether data leaves this machine depend on your model provider. Running this alongside Revisit makes two model calls per turn in total. Turn off automatic recommendations in this panel if you do not need them.
- Merging takes effect only after **you send** a message containing the reference: DSH's session-reference service reads that old conversation's current surface (direct user text, assistant text, and user checkpoints), creates a size-bounded read-only snapshot, and records it in the current session log. The snapshot is sent to the current default model with the conversation; the provider may be off-device. Snapshots may be truncated and omit tool calls, tool output, and reasoning; the source conversation is unchanged.

## Known limitations

- Applies only to normally completed new turns after installation; no backfill.
- Search-term quality affects recall. A related old conversation that uses different wording may be missed; overly broad terms can produce loosely related suggestions.
- At most 3 recommendations per turn; no card when nothing matches.
- Depends on the DSH default model and local session search. Unavailable services, model errors, or unparsable replies appear as the latest error in the panel.
- Uses DSH session events, slots, session search, and session opening APIs; a DSH upgrade may require adaptation.
- Manual search is always global, independent of the automatic scope setting, so it remains useful when automatic recommendations are off or narrow. Hidden conversations still appear in manual search; archived conversations are not shown.
- No vector/semantic retrieval or cross-device sync; result quality follows DSH's local session index.
- Content brought in by merging is decided by DSH's official session-reference mechanism: at most 3 referenced sessions per message, with each snapshot bounded by the current model's context budget. Long snapshots are truncated (DSH may store the full text separately and tell the model how to read it on demand).
- Merging needs an editable current composer (the session is not removed, not submitting, and not a non-continuable child session). If unavailable, the button reports it and does nothing; the plugin checks at click time, so the button is not pre-disabled for these conditions.
- Merging relies on DSH's session-reference and composer-insertion interfaces and was verified on local DSH `0.4.0-rc.2`; earlier DSH versions may report “merging is unavailable”.

## Feedback

If you try the plugin and find a problem or have a suggestion, please open a [GitHub issue](https://github.com/kongkongruye/dsh-related-sessions/issues/new/choose). Please include:

- DSH version, operating system, and how you installed it (GitHub tag or local directory);
- whether something was missed, irrelevant, broken, or unexpectedly slow/costly;
- what you expected and what you saw;
- a minimal reproduction.

Please do not paste real sensitive conversations, credentials, personal information, or full local paths into an issue; use a synthetic or redacted example instead.

## Development and tests

```sh
node --check index.js
node --check client.js
node tests/smoke.mjs
node tests/client-merge.mjs
```

Host smoke tests cover normal extraction/recommendations, incomplete-index retries, empty first-look retries, workspace scope, off/on, hide/restore, manual search (private filtering/redaction/no storage), and clearing records.

The client merge test drives the real turn-tail component exported by `client.js` with minimal React and Cordis stubs. It verifies that **Merge into this chat** inserts the official `dsh-session:` reference, calls only `addReferences` / `focus` / `notify`, never sends or touches the network, and reports the reason without inserting when the composer is unavailable.

## Compatibility

- Verified with: DSH `0.4.0-rc.2` (recommendations and manual search were verified on `0.4.0-rc.1`; merging needs the session-reference and composer-insertion interfaces)
- Declared: `engines.dsh = ^0.4.0-rc.1`
- Uses DSH services/extension points `storage`, `webServer`, `sessionSearch`, `agentDefaultModel`, `llm`, `slots`, `layout`, `locale`, and `uiWorkspace`, plus the client `sessions` and `conversation` (composer) services and the official `dsh-session:` reference grammar; these internal interfaces may change across DSH releases.

## License

[MIT](LICENSE). Replace “DSH plugin contributors” in the copyright line with the actual public repository author if desired.
