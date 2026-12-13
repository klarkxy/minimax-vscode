<p align="center">
  <img src="icon/icon.png" alt="MiniMax Copilot" width="120">
</p>

<h1 align="center">MiniMax Copilot</h1>

<p align="center">
  <!-- marketplace-readme:remove-start -->
  <a href="https://marketplace.visualstudio.com/items?itemName=klarkxy.minimax-vscode-copilot"><img src="https://img.shields.io/badge/VS%20Code%20Marketplace-Install-007ACC?logo=visualstudiocode&logoColor=white&style=for-the-badge" alt="Install from VS Code Marketplace"></a>
  <br/>
  <!-- marketplace-readme:remove-end -->
</p>

<p align="center">
  <a href="https://github.com/klarkxy/minimax-vscode/blob/main/README.md"><b>English</b></a>
  ·
  <a href="https://github.com/klarkxy/minimax-vscode/blob/main/README.zh.md">简体中文</a>
</p>

<p align="center">
  Use <b>MiniMax M4 / M3.1-Flash / DeepSeek V4.1 Flash / M3</b> directly from the GitHub Copilot Chat model picker, or route Claude Code tiers through a local proxy.
</p>

## Features

- **Copilot Chat native models**: Registers MiniMax M4, M3.1-Flash, DeepSeek V4.1 Flash, and M3 via `vscode.LanguageModelChatProvider` with image/video input and thinking-depth controls.
- **Shared API key pool & endpoints**: Supports both China (`api.minimaxi.com/anthropic`) and Global (`api.minimax.io/anthropic`) endpoints with one-click switching (`minimax.switchToChina` / `minimax.switchToGlobal`).
- **Optional Claude Code routing**: Route Claude Code model tiers to MiniMax via a local proxy sharing the same API key pool.
- **Copilot utility flows**: Supports Agent helpers, chat titles, summaries, and Source Control commit messages.
- **Server-side web search (opt-in)**: Enable `minimax.serverTools.webSearch` to let the model run MiniMax's hosted `web_search` inside the same request — no `uvx` MCP process and no tool round-trip. Billed per search (¥0.03 / $0.01).

## Requirements

- VS Code `1.111.0+` (VS Code Insiders for M3 `languageModelThinkingPart` rendering)
- A MiniMax Token Plan API key
- GitHub Copilot Chat installed and signed in (for Copilot Chat models)

## Quick Start

1. Install **MiniMax Copilot** from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=klarkxy.minimax-vscode-copilot) (or from a `.vsix` in [GitHub Releases](https://github.com/klarkxy/minimax-vscode/releases)).
2. Run **MiniMax: Set API Key** from the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`).
3. Open Copilot Chat and select **MiniMax M4**, **M3.1-Flash**, **DeepSeek V4.1 Flash**, or **M3** from the model picker.

## Development & Testing

```bash
npm ci
npm run compile          # Typecheck + package check
npm test                 # Run unit tests
npm run format:check     # Prettier check
node scripts/check-docs.mjs
```

See [CHANGELOG.md](CHANGELOG.md) for release history.

## License

See [LICENSE](LICENSE).
