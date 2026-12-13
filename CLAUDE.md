# CLAUDE.md

Build, test, and packaging commands live in `package.json`. Mechanical checks (single runtime dep `@anthropic-ai/sdk`, marketplace README markers, and relative doc links) are enforced by `scripts/check-docs.mjs`. Keep only irreducible judgment calls here:

- **Anthropic-compatible surface**: The extension talks to MiniMax's Anthropic-compatible API (`api.minimaxi.com/anthropic` for China, `api.minimax.io/anthropic` for Global); `@anthropic-ai/sdk` appends `/v1/messages` automatically.
- **Proposed API boundary**: M3 thinking blocks rely on VS Code Insiders' proposed `languageModelThinkingPart` API — guard access cleanly so stable VS Code never crashes.
- **Marketplace README markers**: Preserve `<!-- marketplace-readme:remove-start -->` / `<!-- marketplace-readme:remove-end -->` in `README.md` because `npm run prepare:readme` strips that block before `vsce package`.
- **Video payload cap**: Keep inline `type: "video"` request bodies within the 64 MB hard cap.
- **Server tools stay opt-in**: `minimax.serverTools.webSearch` appends `{ type: "web_search_20250305", name: "web_search" }` after the client tools. MiniMax executes it upstream, so never re-emit it as a client `tool_use`, never give it a `cache_control` breakpoint, and never count it against `MINIMAX_TOOLS_LIMIT`. A `stop_reason: "pause_turn"` response carries no final answer — append its content verbatim as an assistant message and request again.
- **DeepSeek-Flash thinking flags**: `DeepSeek-Flash` (DeepSeek V4.1 Flash on M Plan) is the only model that sets both `thinking.supportsAdaptive` and `thinking.supportsEffort`; M4 / M3.1-Flash answer `disabled` with HTTP 400. Its picker price is the peak rate — off-peak is half.
