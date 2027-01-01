# Changelog

## 0.3.0 — 2027-01-01

- Add **Merge into this chat** to each per-turn recommendation. It inserts the conversation's official `dsh-session:` `@` reference into the current composer without sending; after the user sends, DSH's session-reference service brings a bounded read-only text snapshot into the current conversation.
- Keep recommendations non-injecting by default: nothing is added to the model context until the user explicitly clicks merge and sends the draft.
- Show an “Added to draft” state and a composer notice; explain the snapshot limits and updated privacy behavior in the panel, READMEs, and package description.
- Declare the client conversation and session-controller packages as load-order dependencies.

## 0.2.0 — 2026-12-29

- First public release under the `dsh-related-sessions` package name.
- Automatic per-turn related-conversation recommendations using the current default model and DSH local session search.
- Reads only conversation titles, user prompts, and assistant replies; never injects old content into the current conversation.
- Sidebar panel with recommendation toggle, workspace/global scope, manual search, hidden-conversation restoration, and recommendation-record clearing.
- Excludes private-marked, child, current, and archived conversations; redacts known credential shapes and email addresses from stored titles and snippets.
- Recommendation records store only session id, title, short snippet, matched field, time, and working directory.
- Retries incomplete or empty local-index lookups so freshly finished turns are not silently missed.
- No third-party runtime dependencies and no build step.
