# CLAUDE.md

Build, test, and packaging commands live in `package.json`. Mechanical checks (single runtime dep `@anthropic-ai/sdk`, marketplace README markers, and relative doc links) are enforced by `scripts/check-docs.mjs`. Keep only irreducible judgment calls here:

- **Anthropic-compatible surface**: The extension talks to MiniMax's Anthropic-compatible API (`api.minimaxi.com/anthropic` for China, `api.minimax.io/anthropic` for Global); `@anthropic-ai/sdk` appends `/v1/messages` automatically.
- **Proposed API boundary**: M3 thinking blocks rely on VS Code Insiders' proposed `languageModelThinkingPart` API — guard access cleanly so stable VS Code never crashes.
- **Marketplace README markers**: Preserve `<!-- marketplace-readme:remove-start -->` / `<!-- marketplace-readme:remove-end -->` in `README.md` because `npm run prepare:readme` strips that block before `vsce package`.
- **Video payload cap**: Keep inline `type: "video"` request bodies within the 64 MB hard cap.
