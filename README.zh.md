<p align="center">
  <img src="icon/icon.png" alt="MiniMax Copilot" width="120">
</p>

<h1 align="center">MiniMax Copilot</h1>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=klarkxy.minimax-vscode-copilot"><img src="https://img.shields.io/badge/VS%20Code%20Marketplace-Install-007ACC?logo=visualstudiocode&logoColor=white&style=for-the-badge" alt="从 VS Code Marketplace 安装"></a>
</p>

<p align="center">
  <a href="https://github.com/klarkxy/minimax-vscode/blob/main/README.md">English</a>
  ·
  <a href="https://github.com/klarkxy/minimax-vscode/blob/main/README.zh.md"><b>简体中文</b></a>
</p>

<p align="center">
  在 GitHub Copilot Chat 模型选择器中直接使用 <b>MiniMax M4 / M3.1-Flash / DeepSeek V4.1 Flash / M3</b>，并可选通过本地代理将 Claude Code 路由至 MiniMax。
</p>

## 核心特性

- **Copilot Chat 原生接入**：通过 `vscode.LanguageModelChatProvider` 注册 M4、M3.1-Flash、DeepSeek V4.1 Flash、M3，支持图片/视频输入与思考深度控制。
- **共享密钥池与双区域端点**：支持中国区（`api.minimaxi.com/anthropic`）与国际区（`api.minimax.io/anthropic`），命令面板一键切换（`minimax.switchToChina` / `minimax.switchToGlobal`）。
- **可选 Claude Code 路由**：通过本地代理将 Claude Code 模型档位转发至 MiniMax，共用同一套 API Key 池。
- **Copilot 辅助能力**：支持 Agent 助手、会话标题、摘要与提交信息生成。
- **服务端联网搜索（默认关闭）**：开启 `minimax.serverTools.webSearch` 后，模型会在同一次请求内调用 MiniMax 托管的 `web_search`，无需 `uvx` MCP 进程，也无需工具回传。每次搜索单独计费（¥0.03 / $0.01）。

## 环境要求

- VS Code `1.111.0+`（渲染 M3 思考块需要 VS Code Insiders）
- MiniMax Token Plan API Key
- 已安装并登录 GitHub Copilot Chat（使用 Copilot Chat 模型时需要）

## 快速开始

1. 从 [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=klarkxy.minimax-vscode-copilot) 或 [GitHub Releases](https://github.com/klarkxy/minimax-vscode/releases) 安装扩展。
2. 打开命令面板（`Ctrl+Shift+P` / `Cmd+Shift+P`）执行 **MiniMax: Set API Key**。
3. 在 Copilot Chat 模型选择器中选择 **MiniMax M4**、**M3.1-Flash**、**DeepSeek V4.1 Flash** 或 **M3**。

## 开发与测试

```bash
npm ci
npm run compile          # 类型检查与打包
npm test                 # 单元测试
npm run format:check     # Prettier 格式检查
node scripts/check-docs.mjs
```

更新记录见 [CHANGELOG.zh.md](CHANGELOG.zh.md)。

## License

见 [LICENSE](LICENSE)。
