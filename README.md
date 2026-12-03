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
  Pick <b>MiniMax M4 / M3.1 Flash / M3</b> from the Copilot Chat model picker.
</p>

## Features

- **M4 / M3.1-Flash / M3 in the Copilot Chat model picker** with pricing in the tooltip. All three accept native image and video input; M4 and M3.1-Flash always think and expose a depth dropdown, M3 keeps the on/off switch.
- **Native video input on M4 / M3.1-Flash / M3** — `type: "video"` parts inline, with a hard 64 MB request body cap.
- **Thinking controls in the picker** — a thinking-depth dropdown (`low` / `medium` / `high` / `xhigh` / `max`, default `max`) for M4 and M3.1-Flash, and a binary `disabled` / `adaptive` switch for M3.
- **Use MiniMax for Copilot utility flows** — configure Agent helpers, titles, summaries, and the Source Control ✨ commit button through MiniMax.
- **Per-model sampling** — `temperature` / `topK` / `topP` / `frequencyPenalty` overrides per model.
- **Off-peak badge** — the status bar and the dashboard show when MiniMax's off-peak window (daily 23:00–09:00, UTC+8) is open. MiniMax deducts subscription quota at 0.5× for text-model usage inside MiniMax Code during that window; the badge states the window and leaves the actual deduction to the platform.
- **Cumulative usage tracker** — per-model input / output / cache tokens across the extension lifetime.
- **Claude Code routing (opt-in)** — run Claude Code's Haiku tier (or any tier) on MiniMax through a local proxy, with the same API key; other tiers keep your own Claude login. See [Claude Code routing](#claude-code-routing).
- **Usage dashboard** — today / 7-day / 30-day views, 30-day bar chart, per-model breakdown, platform `coding_plan/remains`, and Claude Code JSONL ingest.
- **mmx-cli status detection** — dashboard shows whether the official MiniMax CLI / auth / SKILL is set up; copy the install prompt to the clipboard.
- **MiniMax Web Search MCP (Agent Mode)** — VS Code's MCP runtime launches `uvx minimax-coding-plan-mcp` automatically once you've set an API key and a recognised host; the extension injects the key + host as env and re-fires the definition when either changes.
- **Diagnostics** — per-request classifier, cache-hit stats, verbose mode dumps every request to disk.

## Screenshots

![MiniMax usage dashboard](https://raw.githubusercontent.com/klarkxy/minimax-vscode/main/image/dashboard.png)

![MiniMax quota status bar](https://raw.githubusercontent.com/klarkxy/minimax-vscode/main/image/%E7%8A%B6%E6%80%81%E6%A0%8F.png)

## Getting Started

### Prerequisites

- **VS Code 1.111.0+**
- **GitHub Copilot Chat** installed and signed in (for the Copilot Chat models; not needed for [Claude Code routing](#claude-code-routing))
- A MiniMax [Token Plan](https://platform.minimax.io/user-center/payment/token-plan) subscription and API key
- **VS Code Insiders** to render M3 thinking blocks via the proposed `languageModelThinkingPart` API

### Installation

1. Install from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=klarkxy.minimax-vscode-copilot) (or build a `.vsix` from source with `npm run package`).
2. Run **MiniMax: Add API Key** from the command palette, give it a name, and paste your Token Plan key. The extension auto-detects China vs Global and stores the key in SecretStorage. Use **MiniMax: Manage API Keys** to add more, switch, rename, or delete.
3. Open Copilot Chat, pick **MiniMax M4** (or M3.1-Flash / M3).
4. On VS Code 1.128+, run **MiniMax: Set Copilot's Utility Models** before using Agent mode with MiniMax. Choose a MiniMax model, keep both utility slots selected, then reload Copilot Chat.

### Endpoint

On first activation, if `minimax.apiBaseUrl` is still at its default, the extension picks `https://api.minimax.io/anthropic` automatically. Once you set the URL manually or run the switch command, the auto-picked value is preserved.

## Claude Code routing

Optional, and off by default. It lets Claude Code run some of its model tiers on MiniMax, for example the **Haiku** tier that Claude Code uses for background tasks, session titles, Explore and other subagents, and `/model haiku`. Every other tier keeps using your own Claude subscription or API login. GitHub Copilot Chat is not required for this.

It uses the same API key pool as the Copilot Chat models, so one key can serve Copilot Chat, Claude Code, or both. The usage dashboard shows each frontend in its own tab.

To turn it on, add a key (**MiniMax: Add API Key**) and run **MiniMax: Enable Claude Code Routing**. The extension then:

1. Starts a local proxy on `http://127.0.0.1:4000`.
2. Sets these variables for every **new** Claude Code session started from that VS Code window (Claude Code extension sessions, and `claude` run in its terminals):

   ```json
   {
   	"ANTHROPIC_BASE_URL": "http://127.0.0.1:4000/<secret>",
   	"ANTHROPIC_DEFAULT_HAIKU_MODEL": "MiniMax-M3.1-Flash"
   }
   ```

   `<secret>` is a random path the proxy requires on every request; it is kept in your VS Code profile and shared by your windows.

3. Routes each request by its `model`. `MiniMax-*` models go to MiniMax with your key. Everything else (Opus, Sonnet, OAuth / usage endpoints) is passed through unchanged with **your own** Claude credentials, to the `ANTHROPIC_BASE_URL` you had before (if any) or to `api.anthropic.com`.

`ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_API_KEY` are never set, because they would replace your Claude login on every request. The proxy adds the MiniMax key itself. Changes apply to **new** Claude Code sessions; restart open ones. A standalone `claude` outside VS Code is never redirected.

How your environment and settings are handled:

- The variables are set in the window's extension host process (Claude Code copies its environment into each session it starts) and in its terminals, never in a settings file. They exist only while that window runs, so Claude Code is never left pointing at a dead port, and nobody else sees them.
- Only `ANTHROPIC_BASE_URL` and the tiers you set a model for are set. A tier left empty is not touched, so your own `ANTHROPIC_DEFAULT_OPUS_MODEL` (for example) stays as it is. Turning routing off, or disabling the extension, puts back the values the window started with.
- `claudeCode.environmentVariables` is applied on top of that environment, so your own entries there for these variables win over routing; the extension warns when that happens. Use `minimax.claudeCode.routing.passthroughUrl` for a custom gateway instead.
- Earlier versions wrote routing into `claudeCode.environmentVariables`; those entries are removed (and your previous values restored) on the next start.

**Shared remote accounts.** `claudeCode.environmentVariables` is a machine setting, so over Remote-SSH it is stored on the server and applies to everyone using that account. That is why routing no longer goes there: when several people share one remote login, only the windows that turned routing on are routed, and the proxy refuses requests without its secret (HTTP 403), so nobody else's sessions can use your MiniMax key, even though the proxy port is reachable by every process on the server.

Multiple windows share one proxy as long as they belong to the same VS Code installation and profile (and therefore the same API keys, settings and secret). The proxy reads the active key, region and passthrough upstream on every request, so it does not matter which window started it. A MiniMax proxy from another installation (e.g. Insiders next to Stable), another profile or an older build of this extension is recognised through its health check and never used. Set a different `minimax.claudeCode.routing.port` there to run both.

Claude Code prints a one-time note that `MiniMax-M3.1-Flash` is not in its model catalog and assumes a 200K context window; that is expected.

## Models

| Model                  | Context (spec / effective) | Native media input | Notes                                                                                                                                                                   |
| ---------------------- | -------------------------: | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **MiniMax M4**         |      1,000,000 / 1,000,000 | ✅ image + video   | 3T-parameter open-weight flagship for long-horizon coding. Thinking is always on, with a depth dropdown (default `max`); the full 1M window is billed at one flat rate. |
| **MiniMax M3.1 Flash** |      1,000,000 / 1,000,000 | ✅ image + video   | Next-generation Flash model. Thinking is always on, with a depth dropdown (default `max`); the full 1M window is billed at one flat rate.                               |
| **MiniMax M3**         |        1,000,000 / 512,000 | ✅ image + video   | Top-tier coding; native video input (MP4 / AVI / MOV / MKV). Effective cap is 512K until the >512K tier is fully rolled out.                                            |

Users with >512K access can run **MiniMax: Toggle M3 1M Context** to lift the M3 / M3-Priority cap (the command pops a modal warning about 1.5× billing before flipping the switch). The full spec is on the [Supported models page](https://platform.minimax.io/docs/guides/text-generation).

**Retired models:** M2.7 / M2.7-highspeed were retired upstream on 2026-11-18 and are no longer in the picker; ids left in your settings are rewritten to `MiniMax-M3.1-Flash` on startup. M2.5 / M2.1 / M2 were never in the picker.

## Pricing

Prices are in **USD** (billed in USD for international users). The picker tooltip picks its table from your active `minimax.apiBaseUrl` **and** VS Code's display language: the China endpoint always shows CNY, and the international endpoint also shows CNY when VS Code's language is Chinese — only a non-Chinese UI on the international endpoint gets the USD table. See the [pricing page](https://platform.minimax.io/docs/pricing/overview) for the latest.

### Pay-as-you-go (per million tokens)

| Model                                 | Input | Output | Cache read | Cache write |
| ------------------------------------- | ----: | -----: | ---------: | ----------: |
| **MiniMax M4**                        | $0.80 |  $3.10 |      $0.05 |           — |
| **MiniMax M3.1 Flash**                | $0.15 |  $0.60 |     $0.015 |           — |
| **MiniMax M3 (≤512K input)**          | $0.30 |  $1.20 |      $0.06 |           — |
| **MiniMax M3 (>512K input, limited)** | $0.60 |  $2.40 |      $0.12 |           — |

The >512K input tier is in limited rollout; see the [pricing page](https://platform.minimax.io/docs/pricing/overview) for the latest. Token Plan subscription is billed separately — see below.

### Token Plan subscription

A Subscription Key covers language models plus speech / video / music / image endpoints through a shared usage bar. Deducts from the included quota at each endpoint's pay-as-you-go price; purchased Credits cover any overrun.

| Tier    |    Price (USD) | Quota windows           | Agent usage |
| ------- | -------------: | ----------------------- | ----------: |
| Starter |  $20 per month | 5-hour rolling + weekly |  3-4 agents |
| Pro     |  $50 per month | 5-hour rolling + weekly |  4-5 agents |
| Max     | $120 per month | 5-hour rolling + weekly |  6-7 agents |

## Settings

| Setting                                                | Default                                                                                                      | Purpose                                                                                                                                                                                |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `minimax.apiBaseUrl`                                   | _auto-picked_                                                                                                | Anthropic-compatible base URL. Auto-picked on first activation; defaults to `https://api.minimax.io/anthropic`.                                                                        |
| `minimax.visibleModels`                                | _all M-series_                                                                                               | Restrict which models appear in the picker. Defaults to `MiniMax-M4 / MiniMax-M3.1-Flash / MiniMax-M3 / MiniMax-M3-Priority`.                                                          |
| `minimax.maxOutputTokens`                              | `0`                                                                                                          | Output cap. `0` lets the model decide. See `minimax.enableM31MContext` for the input/context window.                                                                                   |
| `minimax.enableM31MContext`                            | `false`                                                                                                      | Lift M3 / M3-Priority from 512K to 1M context. Off by default; the toggle command pops a billing warning first.                                                                        |
| `minimax.sampling`                                     | `{}`                                                                                                         | Per-model `temperature` / `topP` / `topK` / `frequencyPenalty` overrides. Keys: `MiniMax-M4`, `MiniMax-M3.1-Flash`, `MiniMax-M3`, `MiniMax-M3-Priority`.                               |
| `minimax.experimental.modelDefPresets`                 | `{}`                                                                                                         | Per-model escape hatch for request body fields.                                                                                                                                        |
| `minimax.debugMode`                                    | `minimal`                                                                                                    | `minimal` / `metadata` / `verbose`.                                                                                                                                                    |
| `minimax.modelIdOverrides`                             | `{}`                                                                                                         | Map picker IDs to API IDs (useful for proxies).                                                                                                                                        |
| `minimax.dashboard.includeClaudeCode`                  | `true`                                                                                                       | Master toggle for the Claude Code JSONL ingest section.                                                                                                                                |
| `minimax.claudeCode.logPath`                           | `~/.claude/projects`                                                                                         | Root directory the ingester walks.                                                                                                                                                     |
| `minimax.claudeCode.pollIntervalMs`                    | `30000`                                                                                                      | Scan interval in milliseconds. Clamped to `[5000, 600000]`.                                                                                                                            |
| `minimax.experimental.stabilizeToolList`               | `false`                                                                                                      | Synthesise preflight tool calls to keep the upstream prompt cache warm. **Experimental.**                                                                                              |
| `minimax.claudeCode.routing.enabled`                   | `false`                                                                                                      | Route Claude Code model tiers to MiniMax through the local proxy. See [Claude Code routing](#claude-code-routing).                                                                     |
| `minimax.claudeCode.routing.haikuModel`                | `MiniMax-M3.1-Flash`                                                                                         | MiniMax model for Claude Code's Haiku tier. Empty = Anthropic's Haiku.                                                                                                                 |
| `minimax.claudeCode.routing.sonnetModel` / `opusModel` | empty                                                                                                        | Optional MiniMax models for the Sonnet / Opus tiers. Empty = Anthropic's model.                                                                                                        |
| `minimax.claudeCode.routing.port`                      | `4000`                                                                                                       | Proxy port, shared by the windows of one installation and profile.                                                                                                                     |
| `minimax.claudeCode.routing.passthroughUrl`            | empty                                                                                                        | Upstream for non-MiniMax traffic. Empty = the `ANTHROPIC_BASE_URL` VS Code started with, else `https://api.anthropic.com`.                                                             |
| `minimax.claudeCode.allowedModels`                     | `MiniMax-M4 / M3.1-Flash / M3.1-Flash-Preview / M3 / M3-Priority / M2.7 / M2.7-highspeed / M2.5 / M2.1 / M2` | Allowlist of model IDs counted in the Claude Code section of the dashboard. Claude Code may be talking to other Anthropic-compatible providers; only MiniMax-related rows are counted. |

## Commands

| Command                                                       | Purpose                                                                                                   |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **MiniMax: Add API Key**                                      | Name a new key, auto-detect its region (China / Global / unknown), store in SecretStorage, make it active |
| **MiniMax: Remove API Key**                                   | Remove the active named key (or the legacy single-key slot if the pool is empty)                          |
| **MiniMax: Manage API Keys**                                  | Open a sub-menu: Add / Switch / Rename / Delete                                                           |
| **MiniMax: Switch API Key**                                   | Pick an existing named key to make active (mirrors its endpoint)                                          |
| **MiniMax: Rename API Key**                                   | Change a named key's display name                                                                         |
| **MiniMax: Delete API Key**                                   | Pick a named key to delete (with confirmation)                                                            |
| **MiniMax: Set Copilot's Utility Models**                     | Pick a chat model and write it to both `chat.utilitySmallModel` and `chat.utilityModel` by default        |
| **MiniMax: Toggle M3 1M Context**                             | Lift M3's picker entry to 1M (with billing warning)                                                       |
| **MiniMax: Switch to Global API (`minimax.io/anthropic`)**    | Switch to the international Anthropic endpoint                                                            |
| **MiniMax: Switch to Chinese API (`minimaxi.com/anthropic`)** | Switch to the China-region Anthropic endpoint                                                             |
| **MiniMax: Show Logs**                                        | Focus the MiniMax output channel                                                                          |
| **MiniMax: Open Request Dumps Folder**                        | Reveal verbose request dumps                                                                              |
| **MiniMax: Open Usage Dashboard**                             | Open the usage dashboard                                                                                  |
| **MiniMax: Enable / Disable Claude Code Routing**             | Turn Claude Code routing on or off (also available from the `MiniMax CC` status bar item)                 |
| **MiniMax: Claude Code Routing…**                             | Routing menu: enable / disable, settings, Haiku model, keys, logs                                         |
| **MiniMax: Pick Claude Code Haiku Model**                     | Pick the MiniMax model for Claude Code's Haiku tier                                                       |
| **MiniMax: Rescan Claude Code Logs**                          | Force a fresh read of the Claude Code JSONL log directory                                                 |
| **MiniMax: Open Claude Code Log Folder**                      | Reveal the resolved Claude Code log directory in the OS file manager                                      |
| **MiniMax: Copy mmx-cli install prompt**                      | Copy the verbatim three-step install prompt to the clipboard                                              |
| **MiniMax: Refresh MiniMax Web Search MCP**                   | Re-resolve the MCP provider so VS Code picks up the latest API key / host on the next spawn               |

## Troubleshooting

- **No models in the picker** — open **MiniMax: Open Usage Dashboard** to see whether an API key is set and which models are visible.
- **HTTP 404 from the gateway** — make sure `minimax.apiBaseUrl` is `https://api.minimax.io/anthropic`, not a third-party proxy that expects the OpenAI protocol.
- **"API key is missing its secret" warning in the dashboard** — VS Code SecretStorage lost the entry (e.g. after a settings reset or a workspace migration). Run **MiniMax: Add API Key** to re-add the key, or **MiniMax: Delete API Key** to drop the orphan metadata. The dashboard shows a `secret missing` badge next to affected entries.
- **"API key not configured"** — run **MiniMax: Add API Key**; the key is stored in VS Code SecretStorage, not in `settings.json`. A key written into the user setting `minimax.apiKey` is moved into SecretStorage on activation and the setting is cleared.
- **Claude Code requests still go to Anthropic** — routing is opt-in: run **MiniMax: Enable Claude Code Routing**, then start a **new** Claude Code session. The `MiniMax CC` status bar item shows the proxy state, and **MiniMax: Show Logs** prints `[ClaudeCode] POST /v1/messages model=MiniMax-M3 → MiniMax` for routed requests.
- **`MiniMax CC` shows an error about the proxy port** — another program, or a MiniMax proxy from another VS Code installation / profile, holds the port. Change `minimax.claudeCode.routing.port`.
- **`No utility model is configured for 'copilot-utility-small'` in Agent mode** — run **MiniMax: Set Copilot's Utility Models**, keep both utility slots selected, then reload Copilot Chat. Alternatively set `chat.byokUtilityModelDefault` to `mainAgent` in user settings.
- **Source Control ✨ button does not invoke MiniMax** — run **MiniMax: Set Copilot's Utility Models** to set `chat.utilitySmallModel` to a MiniMax model, then restart Copilot Chat.
- **M3 picker still shows 512K after toggling 1M on** — switch models in the picker once; some Copilot Chat versions cache the entry until the next message.
