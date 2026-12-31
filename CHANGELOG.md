# Changelog

## 0.2.0 — 2026-12-29

- First public release under the `dsh-related-sessions` package name.
- Automatic per-turn related-conversation recommendations using the current default model and DSH local session search.
- Reads only conversation titles, user prompts, and assistant replies; never injects old content into the current conversation.
- Sidebar panel with recommendation toggle, workspace/global scope, manual search, hidden-conversation restoration, and recommendation-record clearing.
- Excludes private-marked, child, current, and archived conversations; redacts known credential shapes and email addresses from stored titles and snippets.
- Recommendation records store only session id, title, short snippet, matched field, time, and working directory.
- Retries incomplete or empty local-index lookups so freshly finished turns are not silently missed.
- No third-party runtime dependencies and no build step.
