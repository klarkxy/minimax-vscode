# 更新日志

> 英文版见 [CHANGELOG.md](./CHANGELOG.md)。

## 2.9.0 — 2026-12-14

### 新增 — M Plan 里的 DeepSeek V4.1 Flash

- **新增 picker 条目：`DeepSeek V4.1 Flash`（`DeepSeek-Flash`）。** MiniMax 于 2026-12-13 把自部署的 DeepSeek V4.1 Flash 纳入 M Plan 全档位，走同一套 Anthropic 兼容接口，picker id 为 `DeepSeek-Flash`。已对线上端点实测：1M 上下文（~530K token 的 prompt 成功，~1.1M 返回 HTTP 400）、支持工具调用与图片输入、不支持视频输入，并且**接受** `thinking: { type: "disabled" }`（与 M4 / M3.1-Flash 不同），所以 picker 里同时给出「思考开关」和 `output_config.effort` 深度下拉。价格与 DeepSeek 官方刊例一致，picker 显示高峰时段价（每百万 token ¥2 / ¥8 / ¥0.04，海外 $0.30 / $1.20 / $0.006），tooltip 注明闲时五折。已加入 `minimax.visibleModels` 默认值与 Claude Code 采集白名单。

### 新增 — 服务端联网搜索（默认关闭）

- **`minimax.serverTools.webSearch`（默认 `false`）。** 开启后，Copilot Chat 的主 Agent 请求会声明 MiniMax 服务端工具 `{ type: "web_search_20250305", name: "web_search" }`，模型在 MiniMax 服务端完成搜索并直接作答——不需要 `uvx` MCP 进程，也不需要 `tool_use` / `tool_result` 回传。每次搜索单独计费（¥0.03 / $0.01）。`server_tool_use` 会在对话里显示为 `🔍` 标记并写入输出通道；若响应以 `stop_reason: "pause_turn"` 结束（搜索轮次到上限、尚无最终答案），扩展会把该次 content 原样追加为 assistant 消息再请求一次，最多续跑 4 轮。后台辅助请求（todo tracker、设置解析、终端提示、标题与摘要）不会挂载该工具，非 MiniMax 官方端点与未声明该能力的模型同样不会收到。

### 修复 — 上述两项的 review 意见

- **续跑被截断时会明确提示**：用完续跑上限，或 `pause_turn` 响应没有可回放的 content 时，改为在对话里给出可见提示，不再静默返回半截回答。
- **每轮状态改为循环结束后统一收尾**：回放标记与缓存诊断原先在第一轮 `pause_turn` 就被锁死，后续轮次的 `thinking` 块与 `signature` 全部丢失；`charsPerToken` 也只在第一轮校准（续跑轮次已追加检索结果，继续用准备阶段的字符数会系统性拉低比值）。
- **关闭思考时 `minimax.sampling` 的 `temperature` / `topP` 现在生效**：原先的判断是「存在 thinking 对象」而不是 `thinking.type === "adaptive"`。
- **`package.json` 的 `minimax.claudeCode.allowedModels` 默认值补上 `DeepSeek-Flash`**：此前只改了代码兜底列表，而未改过该设置的用户实际拿到的是 schema 默认值。
- **思考能力改为两个模式字段**（`toggleMode` / `depthMode`），Claude Code 代理的路由判断改读注册表，不再硬编码模型 id。
- **`DeepSeek-Flash` 适用 64 MB 多模态请求体上限**；`minimax.serverTools.webSearch` 作用域设为 application。

## 2.8.0 — 2026-12-04

### 新增 — MiniMax M4

- **新增 picker 条目：`MiniMax M4`（`MiniMax-M4`）。** 3T 参数开源旗舰，1M 上下文，原生图片 + 视频输入，思考始终开启，深度在 picker 里选（`low` / `medium` / `high` / `xhigh` / `max`，默认 `max`，以 `output_config.effort` 发送）。全窗口统一计价：每百万 token $0.80 / $3.10 / $0.05（中国站 ¥5.00 / ¥20.00 / ¥0.30），因此 picker 默认显示 1M，`minimax.enableM31MContext` 不作用于它。
- **闲时徽标。** 状态栏与面板会显示 MiniMax 闲时时段（每日 23:00–次日 09:00，UTC+8）是否开启。该时段内在 MiniMax Code 里使用文本模型，订阅额度按 0.5 倍扣除；徽标只陈述时段，实际扣减以平台为准。时段按固定 UTC+8 偏移计算，不受本机时区影响；面板打开时会自己在边界重绘。

### 变更 — M2.7 / M2.7-highspeed 退役

- **`MiniMax-M2.7` 与 `MiniMax-M2.7-highspeed` 退出 picker。** 两者已于 2026-11-18 在上游退役（按量请求直接失败，M Plan 请求自动路由到 M3.1-Flash）。`minimax.visibleModels`、`minimax.sampling`、`minimax.claudeCode.routing.*Model` 以及 `chat.utilitySmallModel` / `chat.utilityModel` 里残留的 id 会在启动时改写为 M3.1-Flash，覆盖用户、工作区与文件夹三级作用域。`minimax.modelIdOverrides` 与 `minimax.experimental.modelDefPresets` 的条目**不会**被改绑（它们的值是为 M2.7 写的），`minimax.claudeCode.allowedModels` 保留旧 id，历史 Claude Code 日志照常统计。Claude Code 代理会把手动设置的 `MiniMax-M2.7` / `MiniMax-M2.7-highspeed` 改写为 `MiniMax-M3.1-Flash`。
- **Claude Code Haiku 档默认改为 `MiniMax-M3.1-Flash`**（原为 `MiniMax-M3`）。显式设置过该档位的用户保持原选择。
- **代理会归一化「强制思考」模型的请求。** 对 M4 / M3.1-Flash 把 `thinking` 改写为 `{ type: "adaptive" }`、`temperature` 固定为 1 并去掉 `top_p`，因为上游对 `disabled` 会返回 HTTP 400。
- **Token Plan 读取在多个 `model_remains` 条目之间保持一致。** 只有周额度的条目（M4 / 图片 / 视频在 Go、Explore、Build 档）不带 5 小时字段，账户级 5 小时额度取自带该字段的条目，周额度与到期时间也优先取同一条；完全没有 5 小时窗口的账户显示占位符而不是 `0%`。

### 变更 — VSIX 内容

- **发布的 VSIX 不再夹带临时文件与开发态文件。** `tmp/`、任何 `tmp-*` 文件或目录、`.husky/`、`scripts/`、`tsconfig*.json`、`.prettierignore`、`.idea/` 与 `Thumbs.db` 都不再进包；随扩展发布的 SKILL 文件用显式白名单保留。`format:diff` 也会跳过 `.vscodeignore`（Prettier 无法推断它的 parser）。

## 2.7.0 — 2026-10-31

### 变更 — M3.1 Flash 正式版（#15）

- **`MiniMax M3.1 Flash（Preview）` 换成正式版 `MiniMax M3.1 Flash`（`MiniMax-M3.1-Flash`）。** 启动时会把 `minimax.visibleModels`、`minimax.sampling`、`minimax.modelIdOverrides`、`minimax.experimental.modelDefPresets` 与 `minimax.claudeCode.routing.*Model` 里的旧 ID `MiniMax-M3.1-Flash-Preview` 改写成新 ID；`minimax.claudeCode.allowedModels` 保留旧 ID 并补上新 ID，历史 Claude Code 日志照常计入面板。Claude Code 代理也会把手动设置的 `MiniMax-M3.1-Flash-Preview` 改写为 `MiniMax-M3.1-Flash`。
- **思考深度下拉。** M3.1-Flash 始终开启思考（传 `thinking: { type: "disabled" }` 会返回 400），所以它的 picker 条目提供思考深度下拉代替开关：`low` / `medium` / `high` / `xhigh` / `max`，以 `output_config.effort` 发送，默认 `max`，与官方默认值一致。
- **统一计价，完整 1M 窗口。** M3.1-Flash 全窗口统一按每百万 token ¥1.00 / ¥4.00 / ¥0.10（国际站 $0.15 / $0.60 / $0.015）计费，picker 默认显示 1M。`minimax.enableM31MContext` 与 **MiniMax: 切换 M3 1M 上下文** 现在只作用于 M3 与 M3-Priority，>512K 计费提示也只在这两个条目上显示。

### 新增 — Claude Code 路由（可选，#14）

- **把 Claude Code 的模型档位路由到 MiniMax。** 新增 `minimax.claudeCode.routing.*` 设置，默认关闭。开启后在 `127.0.0.1:4000` 起本地代理，为从 VS Code 启动的 Claude Code 会话设置 `ANTHROPIC_BASE_URL` 与配置好的 `ANTHROPIC_DEFAULT_{HAIKU,SONNET,OPUS}_MODEL`。`MiniMax-*` 请求用当前密钥池的 key 发往 MiniMax，其余请求带着用户自己的 Claude 凭据原样透传。Haiku 档默认 `MiniMax-M3`，可用命令另选；`MiniMax-M3-Priority` 会改写为 `MiniMax-M3` + `service_tier: "priority"`。
- **按窗口生效、需要密钥。** 环境变量写在窗口自己的扩展宿主进程与终端上，不写进机器级设置；代理只接受带每个配置文件专属 secret 的请求，同机其他进程无法使用你的 MiniMax key。
- **从 `minimax.apiKey` 导入 key。** 写在用户设置里的 key 会在激活时移入 SecretStorage，并清空明文设置。

## 2.6.0 — 2026-09-28

### 新增 — M3.1 Flash（预览版）

- **新增 picker 条目：`MiniMax M3.1 Flash（Preview）`。** 后训练版 M3（`MiniMax-M3.1-Flash-Preview`）加入 Copilot Chat 模型选择器，与 `MiniMax-M3`、`MiniMax-M3-Priority`、`MiniMax-M2.7`、`MiniMax-M2.7-highspeed` 并列，默认出现在 `minimax.visibleModels` 里。它完整继承 M3 的配置：原生图片 + 视频输入、`adaptive` / `disabled` 思考开关下拉、同样默认 512K 的上下文窗口，以及同一行 `m3` 定价（国际站 $0.30 / $1.20 / $0.06 每百万 token，中国站 ¥2.10 / ¥8.40 / ¥0.42）。
- **1M 上下文开关现在覆盖整个 M3 家族。** `minimax.enableM31MContext` 与 `minimax.toggleM31MContext` 命令把 `MiniMax-M3.1-Flash-Preview` 一起纳入，与 M3、M3-Priority 同步（关闭 512K / 开启 1M），模态警告文案也列全了受影响的条目。超过 512K 的部分按标准费率 1.5× 计费（M3 / M3.1-Flash-Preview），M3-Priority 为 3×。
- **Claude Code 接入识别新模型。** `minimax.claudeCode.allowedModels` 默认值新增 `MiniMax-M3.1-Flash-Preview`，Claude Code 走到该模型的流量会计入用量面板，而不会被 MiniMax 模型白名单丢弃。

## 2.5.6 — 2026-07-10

### 修复 — BYOK Agent utility model 配置

- **设置 Copilot 工具模型命令现在默认同时勾选两个 utility 槽。** VS Code 1.128 不再为 BYOK Agent 主模型自动分配 Copilot utility model；`chat.utilitySmallModel` 未配置时，Agent 模式会在请求到达 MiniMax 之前报 `No utility model is configured for 'copilot-utility-small'`。现在运行 **MiniMax: 设置 Copilot 工具模型** 会默认同时选择 `chat.utilitySmallModel` 和 `chat.utilityModel`。
- **首次引导补充 BYOK Agent 的必要配置。** Walkthrough、安装步骤、命令表和故障排查均说明何时运行 utility model 命令，并提供 `chat.byokUtilityModelDefault: mainAgent` 作为替代方案。扩展不会静默修改这个 VS Code 全局设置，因为它也会影响用户安装的其他 BYOK provider。

## 2.5.4 — 2026-07-01

### 修复 — M3 / M3-Priority picker 定价

- **开启 `minimax.enableM31MContext` 后，picker 价格列不再虚高。** 之前 1M 开关会把整行 pricing 切到 >512K 档（`m3Large` / `m3LargePriority`），让 picker 显示 ¥4.2 / ¥16.8 / ¥0.84（M3）和 ¥6.3 / ¥25.2 / ¥1.26（M3-Priority）的*全 token* 价。真实上游费率是按请求区间计算的：≤512K 输入按基础档计费（¥2.1 / ¥3.15），只有超过 512K 的部分才按 1.5×（M3）或 3×（M3-Priority）计费。现在 picker 显示的是基础档费率，开启 1M 时 `formatPricingTooltip` 会追加一行 `>512K` 提示，把溢出部分按 token 算的实际费率写在 tooltip 里。修正了 2.5.3 release notes 中把虚高费率描述为正确行为的说法。
- **`maxInputTokens` 跟随 1M 开关正确变化（关 512K，开 1M）。** picker 的「位置: N / M」指标按 `maxInputTokens` 渲染。现在开关开就抬到 1M，关就回到 512K——不需要 reload 窗口（provider 监听 `onDidChangeConfiguration` 后会触发 change emitter）。新增回归测试 `M3 maxInputTokens tracks the toggle exactly: 512K off, 1M on, never 2M` 把这条契约钉死。

### 修复 — 模型选择器「Manage Language Models」context-size 列受上游渲染规则影响

- **关闭 1M 开关后，M3 / M3-Priority 的「Manage Language Models」context-size 列正确显示 `"512K"`，不再误报为 `"1M"`。** VS Code 自己的 `chatModelsWidget.ts`（`TokenLimitsColumnRenderer.renderModelElement`，`microsoft/vscode` 仓库）的渲染规则是**把 `maxInputTokens + maxOutputTokens` 求和后再用 `formatTokenCount()` 格式化**——把"输出上限"和"输入上限"加在一起当"context size"。先前的 `maxOutputTokens: 512_000` 让总和越过 1M 阈值（`512K + 512K = 1_024_000 → "1M"`），不论 1M 开关是开是关 picker 都显示 "1M"，与 512K 的真实输入上限不符。现在 M3 / M3-Priority 的 `maxOutputTokens` 改为 `0`，让列直接显示 `formatTokenCount(maxInputTokens)`——关闭时 "512K"、开启时 "1M"。**实际请求里的 `max_tokens` 参数不读这个字段**——`request.ts` 故意用用户的 `minimax.maxOutputTokens` 设置，所以这只是显示层调整，不影响 API 调用。和 `deepseek-v4-for-copilot` 之前在 PR Vizards/deepseek-v4-for-copilot#71 里用的同样思路。新增回归测试 `M3 picker displays "512K" when the 1M toggle is off (regression: was "1M")` 把这条契约钉死。

## 2.5.3 — 2026-07-01

### 新增 — M3 优先服务变体

- **新增 picker 条目 `MiniMax M3 (Priority)`。** 与 `MiniMax-M3` 共用同一个上游模型，但每条 Anthropic 请求都会带 `service_tier: "priority"`，响应更快、失败率更低，按 **标准价 1.5 倍**计费（开启 >512K 输入档后为 **3 倍**）。默认加入 `minimax.visibleModels`。注册表中声明了 `apiModelId: 'MiniMax-M3'`，picker ID 仍解析到同一个上游模型，针对 picker ID 的 `minimax.modelIdOverrides` 旧配置保持兼容。
- **1M 上下文开关同时影响 M3 与 M3-Priority。** `minimax.enableM31MContext` 和 `minimax.toggleM31MContext` 命令的警告文案现在同时提到两个条目；抬升至 1M 后 picker tooltip 会切换到 `m3Large` / `m3LargePriority` 计费档，避免用户在不知情的情况下被按 >512K 档位计费。

### 修复

- **`minimax.modelIdOverrides` 不再被新变体忽略。** 请求解析 API model id 时把 picker ID 作为优先 key，未命中才回落到注册表的 `apiModelId`。修复前按变体配置的覆盖（比如把 M3-Priority 路由到第三方代理）会被静默丢弃，按标准 M3 配置的覆盖会被静默应用到 M3-Priority 请求上。
- **`service_tier: "priority"` 不再被 `minimax.experimental.modelDefPresets` 覆盖。** `ModelDefinition` 新增 `extraReserved` 字段，注册表用它来锁定"用户不可改"的键。priority 变体现在即使用户在 preset 里设了任何值，priority 服务档（以及对应的 1.5× / 3× 计费）都会保留——之前只要用户设了 preset 就会被静默抹掉。

## 2.5.2 — 2026-06-29

### 优化 — Token Plan 轮询与看板显示

- **轮询器与缓存共用同一套指纹空间。** [`tokenPlanPoller`](src/dashboard/tokenPlanPoller.ts) 之前按 key 给每把 Key 生成 `poll:${key.id}` 指纹，而 [`PlanCache`](src/dashboard/aggregator.ts) 用的是 `(apiKey, host)` 哈希——两个命名空间完全对不上。结果是 `PlanCache.read(platform)` 看不到轮询器刚花钱拉回来的快照，每次打开看板都要重发一次 `coding_plan/remains`。轮询器现在改走 [`planCacheFingerprint`](src/dashboard/aggregator.ts)（和缓存同一份 `(apiKey, host)` 实现），所以任何 TTL 还新鲜的快照都会被 `PlanCache.read(platform)` 和其他 tab 里的 `refreshKey` 直接命中复用。
- **`PlanCache.refresh` 先按指纹命中，再回填 keyId。** [`PlanCache.refresh`](src/dashboard/aggregator.ts) 之前要求调用方先传 `keyId`，不同 keyId 下即使 `(apiKey, host)` 完全一样也会被判成两个快照、`refreshKey` 互相看不到。现在加了 fingerprint → keyId 反向回退：TTL 内的 `refreshKey(B)` 会直接复用 keyId=A 那条缓存并落到 B 名下，零网络往返；in-flight 的请求同理，并发的 `refreshKey(B)` 在 `refreshKey(A)` 还没结算时直接拿 A 的结果，不再并发打两次。
- **`DashboardPanel.refresh` 始终走轮询器。** 之前面板只在 `force: true`（用户手动按 Refresh）时才用轮询器，自动 pulse 和 chat-turn notifier 触发的刷新会回退到只刷 active key 的 `planCache.refresh(platform)`。现在面板把 `force` 透传给 `poller.refresh({ force })`，所有命名 Key 都从共享缓存拿快照，非 force 路径仍然尊重 TTL。实际效果：打开看板、切 API Key、让 chat-turn notifier 自动 pulse 一下，都不会再触发多余的 `coding_plan/remains` 请求（只要轮询器里有新鲜数据）。

### 修复 — 周配额无限制的显示

- **状态栏 Tooltip 在 weekly unlimited 时显示 `∞`，不再是 `?`。** [`buildPoolTooltip`](src/dashboard/planStatusBar.ts) 之前只从 `weeklyPercentage` 派生周列；当平台返回 `weeklyUnlimited: true` 时没给百分比数字，结果就是渲染成 `?`。现在 tooltip 先判断 `weeklyUnlimited`，active key 行和其他 Key 概览行都正确显示 `∞`，跟看板卡片上的样式对齐。
- **`platformSection` 和 `tokenPlanSection` 现在共用同一个渲染器。** [`webview/main.ts`](src/dashboard/webview/main.ts) 里这两个函数已经走偏——active key 走的是彩虹色 `∞` 条，legacy `platformSection` 入口画的是 0% 灰色进度条 + `∞` reset pill。两边现在统一走 `renderPlanCards` helper，无限制的彩虹条和卡片布局在所有展示 Token Plan 的地方一致。`planBar` / `planUnlimitedBar` / `renderPlanCards` 被抽成命名 helper，重复的内联实现一并删除。

## 2.5.1 — 2026-06-28

### 修复

- **Marketplace README 截图改为从 GitHub 读取。** v2.5.0 已经把 dashboard 和状态栏截图加进源码 README，但 Marketplace 页面需要稳定的 HTTPS 图片地址。现在截图指向 `raw.githubusercontent.com`，同时 `.vscodeignore` 排除 `image/**`，所以 VSIX 不打包这两张截图，Marketplace 仍能正常显示。
- **中文 README 同步保留截图区。** `README.zh.md` 现在也包含 dashboard 与状态栏截图，方便直接在 GitHub 中文文档里查看。

## 2.5.0 — 2026-06-27

### 新增 — 命名 API Key 池

- **多把命名 API Key。** 跑 **MiniMax: 添加 API Key** 给 Key 起个名字，扩展会自动探测 China / Global 官方 `coding_plan/remains` 端点，选对区域，把密钥存到 VS Code SecretStorage，设为当前。Key 自己的 `apiBaseUrl` 是聊天请求走哪个 Anthropic 兼容端点的唯一事实来源；旧 `minimax.apiBaseUrl` 只作为空池 fallback，不再被同步改写。想加多少把都行。
- **5 个新命令**，并与历史 "设置/清除" 并存：
  - **MiniMax: 添加 API Key** — 起名 + 输入 + 区域探测 + 设为当前。
  - **MiniMax: 切换 API Key** — 从池里选一把；后续请求跟随该 Key 自己的端点。
  - **MiniMax: 重命名 API Key** — 改显示名，密钥不动。
  - **MiniMax: 删除 API Key** — 选 Key、确认、清掉密钥和元数据，当前 Key 自动轮换到下一把。
  - **MiniMax: 管理 API Key** — 子菜单：添加 / 切换 / 重命名 / 删除。
- **状态栏镜像当前 Key。** 右侧 quota 项展示成 `copilot-1 5h 73%` / `Week 11%`，而不是匿名的 `5h 73%`。Tooltip 列出所有已命名 Key 的区域和指纹，一眼能看出今天跑的是哪把 Key 的 quota。
- **用量面板新增 "API Keys" 区。** 在 "总" 视图顶部列出所有已命名 Key，当前 Key 标记徽章；行内 5 个按钮（添加 / 切换 / 重命名 / 删除 / 管理）都转调上面那 5 个 `minimax.*` 命令。
- **按 Key 拆分本地用量。** `UsageStore` 现在按 `keyId` 给 Copilot 用量分桶。默认跟随当前 Key；后续按需加 "全部 Key 汇总"，不会默认显示。Claude Code JSONL 仍作独立来源，不强行归到某把 Key。
- **跨窗口同步。** `KeyManager.onDidChange` 推到聊天模型选择器、用量面板、状态栏、PlanCache。`secrets.onDidChange` 监听 `minimax-vscode.apiKeys.*` 整个前缀，窗口 A 添加/切换/删除，窗口 B 不用重载就立刻刷新。
- **切换 active key 失效 PlanCache 并重注册 MCP provider。** `runtime/commands.ts` 在 `KeyManager.onDidChange` 上多挂了一对：清空所有 `(apiKey, host)` 指纹的 quota 缓存（旧身份已不匹配新 Key），并触发 `mcp.refreshDefinitions()`，让 VS Code 在下次 MCP spawn 时拿到新 Key + endpoint。SecretStorage 之外被清掉的旧单 Key 槽也每轮重新探测，对应面板条目会出现 `密钥丢失` 警告标签，而不是默默走 legacy fallback。
- **Add Key 自动探测为辅助决策。** `KeyManager.addApiKey` 会并行对官方 China / Global 两个 host 跑 `coding_plan/remains`，取最窄结果填入 `region` / `apiBaseUrl`。两边都成功时默认走 China endpoint（和 `autoSelectEndpointIfUnset` 一致）；都不成功时 Key 仍保存但 `region: 'custom'`，并保留用户当前配置的 `minimax.apiBaseUrl`，面板会显示为 "未识别"。用户可以随时通过切换 Key 或 **MiniMax: 重新探测当前 API Key** 修正。

### 新增 — 终端环境注入

- **系统提示词和工具描述现在会带上宿主终端信息。** [`injectTerminalEnvironment`](src/provider/terminalEnvironment.ts) 生成一个短环境块（OS、shell、默认工作目录、可用时的 `git status` 短 SHA），每轮聊天前置到 system prompt；同一块也追加到工具 `description`，让 MCP server / `Activate_*` 占位工具能判断是否该开子进程。
- **可关闭。** 新设置 `minimax.experimental.injectTerminalEnvironment` 默认 `true`；高级用户需要贴近上游基线时可以关掉，关闭后不会被静默重新开启。

### 新增 — Chat 模型 BYOK 标记

- 所有 chat model 现在都在 [`LanguageModelChatInformation`](src/provider/models.ts) 上声明 `isBYOK: true`。MiniMax Token Plan 计费和 Copilot premium-request 预算完全分离；宿主识别该标记后不会把这次往返扣到 Copilot 自己的额度里。

### 变更 — Provider 请求体

- **相邻同 role 消息会在发 API 前合并。** Anthropic 兼容协议拒绝连续 `user` 或连续 `assistant` 消息；当 Copilot 把 tool result 等内容拆成相邻片段时，转换层现在会按顺序合并内容块，不丢内容、不改 role，也保留 tool-call / tool-result 配对。

### 变更

- **历史 `minimax.setApiKey` 命令现在标题为 "添加 API Key"**，实际走命名 Key 池，不再直接写 `minimax-vscode.apiKey` 旧槽。旧单 Key 槽保留为只读 fallback（兼容没重跑初始化流程的老用户），在面板里被标记为 "Default"。
- **`minimax.clearApiKey` 现在标题为 "移除 API Key"**：有命名 Key 时打开和 `minimax.deleteApiKey` 一样的二次确认；池为空时回退到清旧槽。

### 修复

- **M2.7 系列不再声明原生图片输入能力。** MiniMax 的 Anthropic 兼容 API 对 M2.x 家族只接受文本和工具调用内容块；图片和视频块仅 M3 支持。模型选择器能力、converter 测试和 README 模型表已同步这个边界，避免把图片附件作为不受支持的 `image` 块转发给 `MiniMax-M2.7` / `MiniMax-M2.7-highspeed`。

### 新增 — Key 拥有 host

MiniMax API Key 现在是 Anthropic 兼容端点的事实来源。`minimax.apiBaseUrl` 已废弃，只在命名 Key 池没有 active entry 时作为 fallback 读取。切换 active key 不再改写设置，自定义代理用户保留自己的代理 URL。

- **旧单 Key 槽激活时自动迁移。** `activate()` 会把旧 `secrets['minimax-vscode.apiKey']` 复制成命名池里的 `__legacy__` entry，并异步探测 region / endpoint。探测未完成前，请求路径仍 fallback 到旧配置。
- **新增 `KeyManager.reprobeActiveKey()` 与命令 `MiniMax: 重新探测当前 API Key`。** 对当前 Key 重新跑 China / Global 官方探测；若结果是 `unsupported`，entry 保持 `region: 'custom'` 并继续 fallback 到用户配置的 `minimax.apiBaseUrl`，保护自定义代理。
- **请求路径读取 active key host。** 聊天请求、PlanCache、Dashboard quota card、MCP provider definition 都改为先读 active key 的 `apiBaseUrl`，再 fallback 到旧设置。

### 移除

- **`minimax.switchToGlobal` / `minimax.switchToChina` 命令移除。** 已由 **MiniMax: 重新探测当前 API Key** 替代；旧 keybinding 需要改到新命令。

## 2.4.1 — 402/429 直接落到聊天里，`.vscodeignore` 屏蔽 `*.log`

### 修复

- **402/429 不再触发 Copilot 的"达到上限/升级"弹窗。** MiniMax 上游返回 `402 Insufficient Balance` 或 `429 Rate Limit` 时，Copilot Chat 之前会把它当成 Copilot 自家的配额错误，在请求上方弹一个误导性的"达到上限/升级"模态框。[`streamChatCompletion`](src/provider/stream.ts) 现在会识别 `MiniMaxRequestError` 上的这两种状态码，调用 `progress.report(new LanguageModelTextPart(...))` 把本地化后的 `userSummary`（如 `[402] 当前端点余额不足…`）作为普通聊天文本发出去，而不是抛出错误——用户能在会话里直接看到这条消息。其它状态码（401 / 500 / 503 / 529 / …）保持原来的抛错路径，结构化的动作按钮照常弹出。`instanceof MiniMaxRequestError` 守卫保证非 MiniMax 错误不受影响，行为零变化。

- **`.vscodeignore` 现在对 `**/*.log` 做全局屏蔽。** `.gitignore` 早就忽略 `*.log` 了，但 `vsce package` 只看 `.vscodeignore`——一次随手 `> test-all.log` 就会把日志静默打进 VSIX 变成 `extension/test-all.log`（v2.4.0 那一版差点把整套单元测试输出打进去）。在 `.vscodeignore` 里同步加上这条规则，未来的临时日志文件即便出现在 `.gitignore` 覆盖不到的子目录，也不会再漏出去。和 2.3.1 关掉的 Windows 保留设备名 / `.claude/memory` 是一类问题。

## 2.3.1 — 清理遗留的 `nul` 文件，加固 `.vscodeignore`

### 修复

- **Marketplace 拒绝了 v2.3.0，理由是 `The extension contains an entry extension/nul which is unsafe for extraction.`** 项目根目录里有一个 0 字节的 `nul` 文件（Windows 上 `>nul` shell 重定向遗留下来的产物）。Marketplace 验证器会扫 VSIX 里所有文件名，把 Windows 保留设备名（`nul` / `con` / `prn` / `aux` / `com1`-`com9` / `lpt1`-`lpt9`）全部 reject，**跟构建主机的操作系统无关**——Linux/macOS 上把一个名为 `nul` 的文件打进去也算违规，因为终端用户在 Windows 上解压时会失败。文件已删除，[.vscodeignore](.vscodeignore) 现在在根目录 deny 完整保留名集合，以后再出现 `>nul` / `>con` 之类的失误也不会再漏出去。
- **`.claude/memory/release-workflow.md` 被悄悄打进了 VSIX**（1.9 KB 的本地 memory 笔记变成了 `extension/.claude/memory/release-workflow.md`）。这条路径已经加进 [.vscodeignore](.vscodeignore) 拒绝列表。工作区里的文件不是扩展资源。

### 发布流水线

- `release.yml` 现在同时在 `push: tags: ['v*']` 上触发，`publish` job 在 tag push 时也会跑（除了 `release_created == 'true'` 之外）。这意味着手动切版本（`git tag vX.Y.Z && git push origin vX.Y.Z`）走的流程跟 release-please 自动切完全一样：构建、挂到 GitHub Release、（新增）自动发布到 VS Code Marketplace 和 Open VSX。之前 `release.yml` 里**根本没有 `vsce publish` 这一步**——每个版本都得手动走 `rescue.yml`（或者本地 `vsce publish`）推到 marketplace，这正是 v2.3.0 的 `nul` 漏出去没人拦的根因。
- `rescue.yml` 不变，继续作为"重推现有 tag、不切新版本"的逃生通道。

## 2.3.0 — 砍掉自研 commit 流水线，改走 Copilot 工具模型路由

> **注意：** 本版删除了一个原本公开的命令和设置。
> 之前给 `MiniMax: Generate Commit Message` 绑过快捷键、或在
> `settings.json` 里设过 `minimax.commitModel` 的用户，需要迁移到新路径。

### 移除

- **`MiniMax: Generate Commit Message` 命令和 `minimax.commitModel` 设置被删除。** 想用 MiniMax（或其它 provider）生成 commit message，在用户设置里写 `chat.utilitySmallModel: <vendor>/<id>`，或者跑新增的 **MiniMax: 设置 Copilot 工具模型** 命令——两段式 QuickPick 先选 model，再勾选要覆盖的 `chat.*` 设置（默认 `chat.utilitySmallModel` 对应 ✨ 按钮 family，可选 `chat.utilityModel` 对应标题/摘要 family）。新路径走 VS Code 内置的 ✨ 按钮（Source Control 标题栏），自动尊重 Copilot 的 `commitMessageGeneration.instructions` 和 `localeOverride`。
- `src/git/commitMessage.ts` 和 `src/git/scm.ts` 模块（以及它们的 `test/git.test.ts`）删除。`enabledApiProposals: contribSourceControlInputBoxMenu` 声明也删了——不再占用 input-box 菜单槽位。
- `commit.*` i18n 键从 12 个压缩到 1 个（`commit.setupComplete`）。

### 原因

VS Code 的 `ILanguageModelsService` 已经会把 `chat.utilitySmallModel` 路由到扩展注册的 provider（包括我们）——见 [utilityModelContribution 源码](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/chat/browser/utilityModelContribution.ts)。我们另开炉灶的 commit pipeline 是重复造轮子，且和 Copilot UX 越来越割裂。新路径反而更强：自动支持 `github.copilot.chat.commitMessageGeneration.instructions`（项目级格式）、`github.copilot.chat.localeOverride`（输出语言）、`.github/commit-message-instructions.md`（团队规则文件），这些我们老 pipeline 一直没读。

### 修复

- **移除了四个与「用量面板」重复的命令（`Show Provider Status`、`Show Usage`、`Reset Usage`、`Show Pricing`）。** 价格表改为直接写在 README 中（CNY 和 USD 双表并排），不再通过 `Show Pricing` 命令即时渲染。移除 `src/i18n.ts` 中不再使用的 `status.*`、`usage.*`、`pricing.*` i18n key（保留仍在用的 `status.thinking`、`usage.resetDone`、`pricing.unlisted`）。 把 `package.nls.zh-cn.json` 改名为 `package.nls.zh.json`。VS Code 的 NLS 查找是按 `-` 从右往左逐段剥掉再匹配的，所以 `zh-Hans-CN`（Windows 10/11 报告的简体中文 BCP 47 标签）会沿着 `zh-hans-cn` → `zh-hans` → `zh` 一直试到底，因为找不到文件最终回退到英文 fallback——结果就是中文用户命令面板里看到的是英文。新名字在第二跳就落到 `zh` 段，所有中文 locale 变体（`zh-cn` / `zh-hans-cn` / `zh-hans` / `zh` …）都能命中。非中文 locale 的行为完全不变。
- **端点分类在所有代码路径上都不再被伪造。** `isChinaBaseUrl()`（`pickPricingTable()` 用来选 CNY 还是 USD 价表，也用于 Show Pricing 的国旗标记）和 `showPricing()` 里 inline 的 `baseUrl.includes('minimaxi.com')` 都是在原始 URL 上做子串匹配——这正是 LRN-20260611-005 标记的可伪造模式。如果有人把 `minimax.apiBaseUrl` 设成 `https://api.minimax.io@my-proxy.example.com/v1`，请求其实发到 proxy 主机，但代码会按"国际"分类。两个调用点都改成走加固过的 `resolvePlatformHost()`（用 `new URL().hostname` 严格相等）。401/402 按钮也顺便简化成共用新的 `resolvePlatformUrl()` / `displayPlatformUrl()` helper。对合法的 `api.minimaxi.com` / `api.minimax.io` URL 行为完全不变。
- **`auth.prompt` 和 `pricing.note` 不再把"对方平台"的链接发给"己方用户"。** 这两个字符串之前是**按 locale 锁定**的（`zh-cn` → `platform.minimaxi.com`，`en` → `platform.minimax.io`），结果是中文 locale 用户配国际端点时拿到 `platform.minimaxi.com`（没有账号登不上去），反之亦然。两个字符串都加 `{0}` 占位符，由 caller（`auth.ts:promptForApiKey`）根据 `minimax.apiBaseUrl` 通过 `displayPlatformUrl()` 解析后传入。第三方代理用户拿到的是自己配的原始 URL，不再是被硬编码到某一半的平台链接。
- **`minimax.maxTokens` 重命名为 `minimax.maxOutputTokens`** —— 之前的名字跟 `minimax.enableM31MContext`（控制**输入**上下文窗口，而不是输出上限）容易混。代码读新 key，旧 `minimax.maxTokens` 留作 deprecated fallback，老 `settings.json` 条目继续生效；旧 key 在 JSON schema 里加了 `deprecationMessage`，3.0 时彻底删除。

## 2.2.0 — README 重排、配置统一、用量看板接入 Claude Code JSONL

### 界面

- **用量看板改为页签形式。** 原来平铺堆叠的「MiniMax 用量面板」和「Claude Code 用量」两块，现在统一在 `<nav class="tabs" role="tablist">` 下，按 `总 / copilot / claude / codex / opencode` 顺序排列。**没有数据源的页签直接隐藏**，防止用户点进空白页签产生误解。当前激活的页签记到 webview state 里，刷新或关掉再开都会回到上次停留的位置。仅 `总` 有数据时不画页签栏，回退到原来的单 section 布局。
- **「总」页签改为所有来源的逐项求和。** 原先「本地 token 统计」改名为「copilot」页签，单独显示 Copilot Chat 的用量；「总」页签改读一个新增的 `view.total` 聚合字段，对 `copilot` + `claudeCode`（以及未来的 `codex` / `opencode`）做逐项求和，按模型按日期合并 `perModel` 与 `dailySeries`。只有单一来源时 `total === 该来源`（数值完全一致），所以单源场景视觉上没变化。
- **数字用 K / M / B 单位显示。** 之前饼图图例和按模型表里 `18,234,290 3.3%` 这种数字会撑爆一行，现在显示成 `18.23M 3.3%`。柱状图悬浮提示里的「按日总量」仍保留完整数字（`fmtFull`），那里的精度更有用。

### 文档

- 重排版 README 增强可读性：新增命令参考表、按模型分节、定价可视化、思考模式描述。
- 厘清 M3 上下文处理说明，重写"高级设置"入门文案，统一中英文命令名。

### 新增

- **用量看板：Claude Code JSONL 接入。** 用量看板现在和**本扩展自己的 token 统计**一起，**额外显示 Claude Code CLI 和 Claude Code VSCode 扩展**产生的 token 用量。之前这两个客户端的 API 请求直接打到服务端，绕过了本扩展的网络层，看板自然抓不到——这次给补上。
  - **后台轮询器读 `~/.claude/projects/**/*.jsonl`**，默认 30 秒扫一遍日志目录，解析每条 `type: "assistant"` 行的 `message.usage`，把每模型 / 每日 / 每月累计写进一个独立的 Memento store（新模块 `src/dashboard/claudeCodeIngest.ts`）。游标状态同样存进 memento——重启从上次字节继续，**绝不重读历史数据**。1000 项 uuid LRU 防止 Claude Code 写到一半时被重复计数。文件被截断 / 轮转时游标自动归零。
  - **用量看板新增「Claude Code 用量」section。** 紧挨在「本地 token 统计」卡片下方，左侧加了一道**强调色边**便于一眼区分。展示今日 / 近 7 日 / 近 30 日卡片、按模型拆分表、近 30 日柱状图、最近同步时间、解析后的日志路径、追踪的文件数、以及解析失败的行数。订阅 ingester 的 store，每次轮询拿到新数据就重新渲染。
  - **三个新设置（都在原 `minimax.*` 命名空间下）**：
    - `minimax.dashboard.includeClaudeCode`（boolean，默认 `true`）—— 总开关。关掉后，看板**保留 section**，显示「在设置中已关闭」的提示横幅加「打开设置」按钮。
    - `minimax.claudeCode.logPath`（string，默认 `~/.claude/projects`）—— Claude Code 写 JSONL 会话日志的根目录。支持 `~` 展开（POSIX 和 Windows 都生效）。
    - `minimax.claudeCode.pollIntervalMs`（integer，默认 `30000`，夹在 `[5000, 600000]` 之间）—— 扫描间隔。
  - **两个新命令：** `MiniMax: 重新扫描 Claude Code 日志` 和 `MiniMax: 打开 Claude Code 日志目录`。看板的 section 上也有一个「立即重新扫描」按钮，底层调用同一个 handler。
  - **`MiniMax: 查看用量` 命令扩展。** Markdown 报告底部现在多了一节清晰的「## Claude Code（独立数据源）」，包含今日合计、按模型拆分、以及解析后的日志路径。和本地 store 的数据**完全独立、视觉上分开**。
  - **独立生命周期。** Ingester 在 `runtime/lifecycle.ts` 的 provider 注册之后构造并启动。运行时改任意一个 Claude Code 设置都会把现有 ingester 拆掉、下一个 tick 重建，秒级生效。

### 迁移

- 新增的两个 Memento key（`minimax-vscode.claudeCodeUsageStats`、`minimax-vscode.claudeCodeIngestCursor`）都是**纯增量**的。原有的 `USAGE_STATS_KEY` 数据完全不受影响。
- **不需要数据回填**——首次运行时游标是空的，第一次轮询从字节 0 开始读全量。
- 卸载扩展后这两个新 key 是惰性的，会被 VS Code 定期回收。
- **`minimax.thinking.enabled` 设置和 `MiniMax: 切换 M3 思考模式` 命令被移除。** 思考开关现在是 **Copilot Chat 模型选择器**里 M3 的下拉菜单（per-model configuration），选中的值原样作为 `thinking: { type: "disabled" | "adaptive" }` 送到 Anthropic 兼容端点。从 2.1.9 升级上来的用户如果 `settings.json` 里还有 `minimax.thinking.enabled: false`，可以删掉那一行——2.2.0+ 已经完全不读这个 key 了。

### 修复

- `minimax.experimental.modelDefPresets` 的 `tools` 键现在真正与主工具列表合并（之前被保留键守卫静默忽略）。

## 2.1.9 — M3 原生视频输入 + 思考开关

对齐官方 [platform.minimaxi.com 文档](https://platform.minimaxi.com/docs/api-reference/text-anthropic-api)。

### 新增

- **M3 原生视频输入。** 对齐官方 MiniMax Anthropic 兼容 API 文档：M3 现在接受内联 `type: "video"` 内容块（MP4 / AVI / MOV / MKV），以及通过 Files API 上传后用 `mm_file://{file_id}` 引用。早期版本对视频附件会**静默丢弃**——和早期图片输入 bug 同一类病，现在一并修掉。convert 层对不支持的容器会打 warning 后丢弃；request 层加了 64 MB 整请求体预检，在 API 返回 413 之前用本地化错误拦下。
- **`minimax.thinking.enabled`（仅 M3 生效）+ 配套命令 `MiniMax: 切换 M3 思考模式`。** 官方文档只暴露二值开关 `thinking: { type: "disabled" | "adaptive" }`——没有「思考强度」「预算」「分步」一类旋钮可以转。本扩展通过两种方式提供开关：
  - `minimax.thinking.enabled` boolean 设置（默认 `true`）
  - 命令面板里的「切换 M3 思考模式」命令——一键翻转设置并弹本地化提示

  M2.x 永远 `adaptive`，因为官方说 `disabled` 对 M2 系列是 no-op，所以开关对 M2.7 / M2.7-highspeed 是 no-op。M3 把它关掉之后，`minimax.sampling` 里的 `temperature` / `topP` 终于能真正生效——`temperature=1`、禁 `top_p` 这条 Anthropic 约束只在 thinking 开启时生效。
  - **移除了 Copilot Chat 模型选择器里的每模型下拉菜单。** 早期版本照着 DeepSeek-for-Copilot 的样子用 `configurationSchema` 渲染下拉，但宿主每次重新渲染都会把 schema 的 `default` 重新应用：用户第一次点「关闭」被悄悄吞掉，第二次点就跳回「开启」。改成「设置 + 命令」组合后行为稳定。

### 测试

- `test/convertVideo.test.ts` 覆盖视频转换（base64 块、MOV 容器、不支持容器丢弃、M2.x 丢弃）和 thinking 开关（M2.x 永远 adaptive、M3 默认值 + 覆盖）。`test/helpers/vscodeMock.ts` 的 vscode mock 现在也导出 `LanguageModelChatMessageRole`，让 convert 层可以端到端跑测试。

## 2.1.8 — 修复：不再硬依赖 VS Code 内置 Git 扩展

- **移除对 `vscode.git` 的硬扩展依赖。** 现在即使内置 Git
  扩展加载失败——例如远端 UI 模式未装 `git`、`git.enabled`
  被关闭，或 Git 扩展自身无法 activate——本扩展也能正常
  激活。修复 [#1](https://github.com/klarkxy/minimax-vscode/issues/1)。
- **主体功能完全不受影响。** 语言模型 provider、Copilot chat、
  面板、视觉、工具调用、mmx-cli 这些模块本来就与 Git 无关。
- **`Generate Commit Message` 在 Git 不可用时优雅降级。**
  `getGitApi()` 在那种场景下原本就会返回 `undefined`，本命令
  捕获后弹中英文的 `commit.gitUnavailable` 提示并退出——
  不会崩溃。SCM 输入框菜单项也用 `when: scmProvider == git`
  守卫了，没 Git provider 时自动灰显。

## 2.1.7 — mmx-cli 状态持久化、面板秒开、auth 检测更准

- **mmx-cli 状态现在跨 VS Code 重启保留。** 新增 `MmxCliCache`
  （Memento 持久化，shape 与现有的 `PlanCache` 对齐）保存最近一次
  探测结果。面板打开的第一帧直接渲染缓存状态，后台异步重探——
  重启后不再看到"未知 → 变绿"的闪烁。
- **面板不再被平台请求阻塞。** `refresh()` 现在先同步画出本地计数
  - 缓存的平台 quota 快照，再后台触发 `planCache.refresh()`，新数据
    到达后再次重绘。新增 `plan: 'loading'` 源状态，in-flight 期间用
    "正在加载 Token Plan 数据..." 横幅占位。
- **mmx auth 默认不再 shell out。** 快路径直接读 `~/.mmx/config.json`
  （0 subprocess、0 网络），既快又准：mmx ≥ 1.0 把 key 显示成
  `sk-c…4fB4`（中间是真 `…`），并且 `mmx auth status` 每次还会顺带
  跑一遍 quota 抓取。config 文件不存在时仍走 CLI fallback。
- **点"重新检测"会写盘。** 走 `MmxCliCache.refresh()` 写 memento，
  下次开面板同样秒出。
- **mmx 步骤仅显示未完成项。** 状态卡下面那三行"完成 X"绿条现在
  只在对应步骤未完成时才出现——三项都绿时整块折叠，只剩 3 个状态
  卡 + "Agent 已就绪"注脚 + 2 个按钮。
- **跨日 usage 回归测试。** `test/usage.test.ts` 新增 cross-day
  测试：直接把昨天的 bucket 写进 memento，验证 `record()` 不会
  覆盖昨天的数据，`readRange(7)` 也能正确合并两天。

### 验证

- TypeScript clean (`tsc -p ./ --noEmit`)
- 单元测试：**99/99 pass**（原 78；mmx config auth 快路径 +13，
  新增 `MmxCliCache` +6，跨日回归 +1，新 `platform: 'loading'`
  plumbing 检查 +1）

## 2.1.6 — mmx-cli：只探测 + 端点对应的官方指令

Dashboard 退回最小可用形态：本扩展**只**探测 mmx-cli 的三个状态
（PATH 上的可执行文件、`mmx auth` 是否登录、Agent SKILL 是否安装），
**不**替用户执行 `npm install -g` / `mmx auth login` / `npx skills add`
中的任何一步——所有装包操作由用户（或用户的 AI Agent）在扩展之外完成。

mmx-cli 板块唯一保留的动作是"复制官方三步安装指令到剪贴板"，**语言
随端点配置自动选择**（`minimaxi.com` → 简体中文，否则 → English）。
prompt 里只含 `sk-xxxxx` 占位符，粘贴前用户自己把 Token Plan Key
填进去（或直接在终端里跑这三条命令）。

这一版同时删掉了扩展内的 `npm install -g` / `mmx auth login` /
`npx skills add` 路径——这些调用在 Windows 上一直踩"command not
found"类型的坑（npm `PATHEXT`、PATH 没刷新、扩展无法响应的 UAC
弹窗），既然用户已经是安装的实际执行者，扩展就不必再绕这一圈了。

### 验证

- TypeScript clean (`tsc -p ./ --noEmit`)
- 单元测试：**78/78 pass**（重写后的测试断言：locale-aware 的
  prompt 按 `china` / `global` 返回中文/英文，且 prompt 里不含任何
  真实 key token）
- 冒烟：`mmxInstallPrompt('china')` 和 `mmxInstallPrompt('global')`
  返回的字符串与官方文档原版一致

## 2.1.5 — mmx-cli 安装：把 `npm install -g` 交给 Copilot Chat

把扩展内"代跑 `npm install -g mmx-cli`"换成"复制官方指令到剪贴板 +
打开 Copilot chat"。Agent 拥有扩展所没有的包管理器访问能力（能响应
交互式 UAC 弹窗、装构建工具、在 npm 临时错误时重试），所以让用户
把官方三步 prompt 粘到 chat 里发出去，比我们默默跑更稳。

### 变更

- **Dashboard "Install mmx-cli" 按钮** 与
  **`MiniMax: Install mmx-cli`** 命令现在都把官方 prompt 复制到
  剪贴板并打开新 Copilot chat，让用户粘过去发。扩展不再调用 shell。
- **API key 仍然安全**：prompt 里 key 只以字面 `sk-xxxxx` 占位符出现。
  第 2 步（`mmx auth login`）**仍然**由扩展来跑——key 从 SecretStorage
  拿出来走 argv 传，**不**进 chat 文本、**不**进磁盘上的会话历史、
  **不**进 agent 视野。
- 第 2、3 步（登录 + 安装 SKILL）作为独立按钮保留在 Dashboard，agent
  跑完第 1 步后用户一路点过去即可。
- 新增 dashboard 文案 + 新增 `mmxInstallPrompt()` /
  `copyMmxInstallPromptToChat()` 导出（便于测试）。

### 验证

- TypeScript clean (`tsc -p ./ --noEmit`)
- 单元测试：**84/84 pass**（新增 2 个：prompt 含三步、prompt 不含
  真实 key）

## 2.1.4 — 修 mmx-cli 安装在 Windows 上 `npm not found on PATH` 的问题

修复 **MiniMax: 安装 mmx-cli** 命令在 Windows 上报
`npm not found on PATH` 的问题——明明 PowerShell 里 `npm --version`
跑得好好的。

### Bug

原 `installMmxCli` 直接 `execFile('npm', …)`，传的是裸二进制名。
Windows 上 `execFile` **不**走 `PATHEXT` 解析，文件名叫 `npm` 就
按字面找，npm 真正装的是 `npm.cmd`，于是 `ENOENT`（Node 18+ 还
会直接 `EINVAL` 拦截 `.cmd` / `.bat` 的直接 spawn，作为一项安全
加固）。任何 PATH 上没有字面 `npm.exe` 的 Windows 机器都中招。

### 修复

- 新增 `mmxCli.resolveNpmBin()`：先跑 `where npm`，**优先选 `.cmd`**
  那一行；找不到时按 Windows 常见安装位置挨个查
  （`%ProgramFiles%\nodejs`、`%APPDATA%\npm`、nvm-windows、fnm、
  Volta），结果带缓存。
- `run()` 内部对任何 `.cmd` / `.bat` 目标自动包一层 `cmd.exe /c …`，
  绕开 Node 18+ 的 `EINVAL` 拦截。传给 `mmx auth login
--api-key <key>` 的 API Key 仍然走 Node 的 argv 转义路径，**不**
  经过 shell，"不在进程列表里露 Key" 的原有保证不变。
- **MiniMax: 安装 mmx-cli** 失败时如果错误信息是 npm 缺失，多弹
  一个 **重新加载窗口** 按钮——那些"装完 Node 之后才开 VS Code"
  的用户点一下就能拿到新 PATH，不用手动重启。

### 验证

- TypeScript clean (`tsc -p ./ --noEmit`)
- 单元测试：**82/82 pass**（新增 2 个针对 `resolveNpmBin` /
  `resolveNpmEnv` 的测试）
- Windows 实测：`cmd.exe /c C:\Program Files\nodejs\npm.cmd
--version` → `11.6.2` ✅

## 2.1.3 — 集成 mmx-cli

把官方多模态命令行 `mmx` 作为 Token Plan 的可选伴生工具集成进来。
安装后，Agent（Copilot Chat、Claude Code、Cursor 等）就能用同一个
Token Plan API Key 调用图像、视频、音乐、语音、视觉理解与网络检索
等全部多模态能力。

### 新增

- **Dashboard 底部新增 mmx-cli 板块。** 展示三个状态徽标
  （CLI 已安装、`mmx auth` 已登录、Agent skill 已安装），
  以及一份三步清单和一个"重新检测"按钮。清单对照官方入门文档
  (`platform.minimaxi.com/docs/token-plan/minimax-cli`)：
  1. `npm install -g mmx-cli`
  2. `mmx auth login --api-key <key>`（复用 SecretStorage 里
     已存的 Key；若没有则提示用户去设置）
  3. `npx skills add MiniMax-AI/cli -y -g`
     三步全部完成后会显示绿色"Agent 就绪"提示，告诉用户 Agent
     现在可以在提示词里直接调用 mmx。
- **新增命令 `MiniMax: 安装 mmx-cli`。** 按顺序引导完成以上三步，
  并在最后打开 Dashboard。SKILL 步骤在 `npx` 不可用或拉取失败
  时会回退到把内置 `SKILL.md`（在 `skills/minimax-cli/` 下）
  拷贝到 `~/.{claude,copilot,mmx}/skills/minimax-cli/SKILL.md`。
- **内置 `SKILL.md`**（位于 `skills/minimax-cli/`）。作为
  `npx skills` 无法访问官方仓库时的离线回退方案，内容与官方
  `MiniMax-AI/cli` slug 一致。

## 2.1.2 — 状态栏瘦身、Dashboard 重排、CI 修复

三条线：状态栏只留两项平台额度；Dashboard 的 Token Plan 区重排后
进度条和重置时间对齐；release-please workflow 修好后 CI 重新能跑。

### 变更

- **状态栏去掉了“今日 token”项。** `$(graph) MiniMax 1.2k` 这个
  槽位没了。今日 token 总量去 Dashboard（**MiniMax: Open Usage Dashboard**）
  和 **MiniMax: Show Usage** 命令里看。
- **状态栏改为显示“已用%”。** `5h 54%` / `Week 88%` 表示“已用 54%
  / 88%”。色阶阈值（≥85% 红、60-85% 黄、<60% 绿）跟 Dashboard
  进度条一致。Tooltip 里仍保留 `已用 X / Y`、`剩余 Z%` 完整对账信息。
- **额度状态栏颜色改为纯文字色。** `$(bolt) 5h …` 和
  `$(calendar) Week …` 现在只换文字色，不再染底色，跟状态栏
  整体融为一体。
- **Dashboard Token Plan 区重排。** 5h / 周两窗口各一张卡：
  进度条上显示百分比，重置时间挪到标题右端成小药丸。原来的
  孤儿周限额进度条、重复的 “Used: X / Y” 数据卡、按模型明细表
  全部移除。卡片标题统一为 `GENERAL · 5h` / `周额度`。
- **清理了不再使用的 i18n key**（原本只服务于被删的状态栏项）：
  `status.tooltip`、`status.tooltipEmpty`、`status.tooltipActive`、
  以及重复的 `status.tooltipActive_zh`。
- **修复 release-please workflow**。`.github/workflows/release.yml`
  之前在 step `if:` 里引用了 `secrets.*`，被 GitHub Actions 表达式
  语法拒绝，整条 workflow 一直 validate 失败。改成只用 `vars.*`
  判定，secret 是否存在移到 step 内部的 bash 守卫里。
- **从 `release.yml` 里移除了市场推送步骤。** 之前 `Publish to
VS Code Marketplace` 和 `Publish to Open VSX` 两个 step 是用
  `vars.PUBLISH_*` 开关守着的，但开关从来没被设过，是死代码。
  整体删除。等以后要推市场时，改用 `rescue.yml` 手动跑；它的
  三个推送开关现在默认全部 `false`，避免“token 为空还去推”的
  silent failure。
- **三个 workflow 全部切换到 Node.js 24**。GitHub 将在
  2026-06-16 弃用第三方 Action 的 Node 20 runtime，
  `release-please-action@v4` 现在每次跑都会 warn。我们
  三个 workflow（CI / Release / Rescue）都在 job 级设了
  `FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: 'true'` 提前切。
  以后 `googleapis/*` 和 `actions/*` 发布 Node-24 版本后
  可以删掉这个 env。

Dashboard 环形图中心仍显示 all-in token 总量（input + cacheWrite +
cacheRead + output），这个数字乘上价格表就是估算的账单。legend
里 4 个分项独立显示，缓存占了多少一眼能看到。

## 2.1.1 — 双币种价格表 + token 环形图

价格表按 `minimax.apiBaseUrl` 与 `vscode.env.language` 自动在 USD /
CNY 之间切换，用量面板的「local」卡片也重画成了带百分比的环形图。

### 新增功能

- **USD / CNY 双币种价格支持。** 之前单一的 CNY 价表拆成
  `PRICING_CNY` 和 `PRICING_USD`，新增的 `pickPricingTable()` helper 在
  运行时按下面的规则选表：
  - `apiBaseUrl` 里包含 `minimaxi.com` → 强制 CNY (¥)，无视语言环境。
  - 否则，中文 locale（`zh`、`zh-*`、`zh_*`）→ CNY (¥)。
  - 其它全部 → USD ($)。
  - `MODELS` 改名 `MODEL_TEMPLATES`，新增 `getModels(baseUrl)` 在运行时
    把 `pricing` 字段从选中的表里展开。所有展示价格的 UI 入口
    （模型选择器 tooltip、**MiniMax: Show Pricing** 命令、commit model
    选择器、replay marker）都改成走 `getModels()`，币种符号与用户
    实际结算币种保持一致。
  - `README.md` 现在以 USD 为主表，`README.zh.md` 以 CNY 为主表，两份
    README 都新增了一段提示，说明国内/国际价格站点之间的差异，并指出
    模型选择器与 **Show Pricing** 命令会按当前 `minimax.apiBaseUrl`
    自动渲染对应的那张表。
  - `isChineseLocale()` 与 `isChinaBaseUrl()` 两个 helper 从
    `src/models/registry.ts` 导出，方便以后其它代码复用同一套路由逻辑。
  - `ModelPricing.currency` 字段类型从硬编码的 `'CNY'` 放宽为
    `'CNY' | 'USD'`。
- **状态栏额度项（`5h 73%` / `Week 11%`）。** 在现有
  `$(graph) MiniMax 1.2k` 计数器的右边新增两个 `StatusBarItem`，
  一眼看到平台的 5h / 周额度：
  时显示 `∞`）。
  - 颜色走内置的 `statusBarItem.remoteBackground` /
    `warningBackground` / `errorBackground` 三个主题 token
    （剩得多则绿、少则红），亮色 / 暗色主题都跟得上。
  - hover 显示 `X / Y · 重置 Hh Mm` 简报，跟 Dashboard 的卡片一致
    （平台未报 total 时不显示 `X / Y`，跟下面那条修复同源）。点击
    直接打开 Dashboard。
  - 未配 API Key 时两项都是灰色破折号，hover 提示运行
    **MiniMax: Set API Key**。
- **Dashboard 与状态栏共享 `PlanCache`。** `src/dashboard/aggregator.ts`
  里新增 `createPlanCache()`，把 `coding_plan/remains` 的最近一次成功
  响应缓存在一个 in-process 仓库里，广播给所有订阅者（Dashboard 面板、
  状态栏额度项、以及将来可能的新表面）。并发 `refresh()` 会合并到
  同一个 HTTP 请求上，底层 `fetchPlanUsage` 的 8 秒 TTL 仍负责节流。
  扩展在 `AuthManager.onDidChangeApiKey` 触发时主动 `invalidate()`，
  切换 API Key 后额度会立刻按新 Key 重新拉取。
- **事件驱动的 plan 刷新——不装后台定时器。** 计划缓存在以下五个
  原有事件上主动 pulse（这些都是扩展关键路径上已有的信号，不是额外
  装的轮询）：
  1. 扩展激活 / 首次注册命令（VS Code 打开几秒后状态栏就有真实数字，
     不用等用户开 Dashboard）。
  2. `AuthManager.onDidChangeApiKey`（设 Key / 清 Key / 换 Key）。
  3. `vscode.workspace.onDidChangeConfiguration` 监听
     `minimax.apiBaseUrl`（**MiniMax: Switch to Global / Chinese API**
     走的是改配置不改 auth 状态，必须额外接上）。
  4. `ChatTurnNotifier.onTurnEnd`——新增的事件源，由
     `MiniMaxChatProvider.provideLanguageModelChatResponse` 在
     `streamChatCompletion` resolve / throw 之后（**finally** 里）发
     射，**每轮 Copilot 对话一次**（不是每条内部 API 请求）。notifier
     自身带 30 秒最小间隔，用户连续发 10 轮对话也最多只触发
     一次平台拉取。
  5. Dashboard 打开 / Refresh / 切到可见（原有路径，**也**改成走共享
     cache，Dashboard 与状态栏一定渲染同一份快照）。
     完全不装 `setInterval`，空闲时零后台网络流量。
     `DashboardPanel.refresh()` 也从直接调 `fetchPlanUsage` 改成走
     `planCache.refresh()`，两个消费者看到的快照永远一致。

### 修复

- **用量面板的 local 卡片重画为环形图。** 之前一排 key-value 列表
  （input / cache read / cache write / output）现在改为 `conic-gradient`
  渲染的环形图 + 带配色的 legend，同时显示每种 token 的数量与占比。
  配色复用了面板里已经在用的 `var(--accent)` / `var(--good)` /
  `var(--warn)` / `var(--bad)` 四个 token，颜色跟随主题自动适配。
  `requests` 计数保留在环形图下方的独立一行；视口 ≤480 px 时环形图与
  legend 自动改为纵向堆叠，保证小屏可读。
- **Token Plan 面板不再显示无意义的 "0 / 0"。** 部分平台配额模型
  （最典型的是 `general`）会返回 `current_interval_remaining_percent`
  却**不**返回 `current_interval_total_count`，导致进度条明明有真实
  百分比，下面的 `已用 / 合计` 却永远显示 `0 / 0`。参考
  [minimax-status](https://github.com/JochenYang/minimax-status) 的做法，
  渲染器现在按下面的规则处理：
  - 进度条：当 `total === 0` 时，不渲染 "X / Y" 这一段，只剩进度条 +
    百分比。
  - 5h / 周限额卡片：当没有 total 时，整行 `Used` 直接隐藏，卡片退化为
    只剩"重置倒计时"那一行，跟 minimax-status 的
    "title · reset-time" 布局一致。
  - 按模型拆分的明细表：当某个模型没有 total 时，把 used / 合计两列
    渲染成破折号 `—`，让表格的对齐保持稳定。
    平台在 total 缺失时确实没办法算出真实的"已用"次数——
    `current_interval_usage_count` 字段在配额模型上不可信（详见
    [minimax-status/.../api.js](https://github.com/JochenYang/minimax-status)
    的注释），与其硬塞一个 `0 / 0`，不如直接隐掉。
- **token 计数器不再重复统计 Anthropic cache 字段。** Anthropic
  Messages API 的 `input_tokens` 是**增量、未缓存**的那部分输入，
  `cache_creation_input_tokens` / `cache_read_input_tokens` 是
  **在它之上**额外报告的（同样包含已缓存前缀）。老版 `totalTokens()`
  把四个字段全加起来，结果每个 cache 写入轮次都把整段 prompt prefix
  多算一次——1M 系统 prompt + 一天 50 轮对话经常被记成 50M 幻影 token。
  `totalTokens()` 现在只算 `input + output`；另增 `totalBilledTokens()`
  helper 返回 `input + cacheWrite + cacheRead + output` 这个"全口径"
  数字，给需要乘价格表的场景用。Dashboard 圆环中心显示净额，legend
  里仍把 cache 拆开显示（这样用户能看出这一天有多少流量走了缓存）。
- **状态栏的今日 token 项被删了。** `$(graph) MiniMax 43.66M`
  那一项去掉，原因是：（1）这个数字其实是 cache 重复统计 bug 的副
  作用，会误导人；（2）跟 5h / 周限额挤一起太占空间。今日 token
  总数现在去 Dashboard（**MiniMax: Open Usage Dashboard**）和
  **MiniMax: Show Usage** 命令里看，状态栏只保留 2 个平台额度项。
- **额度状态栏颜色改为纯文字色。** `$(bolt) 5h …` 和
  `$(calendar) Week …` 这两个项现在只换文字色（绿/黄/红），不再染
  底色，跟状态栏整体融为一体。

## 2.0.0 — 改名为 MiniMax Copilot + 移除思考强度选择器

这一版把市场化的改名和一轮行为修复打包发布。其中一部分对用户可见（UI 元素没了、Copilot 状态栏的上下文统计数字变正确了）；大部分是底层加固。

### 新增功能

- **用量面板（Usage Dashboard）** —— 新增命令 **`MiniMax: Open Usage Dashboard`**，并在状态栏增加可点击入口，展示今日 / 近 7 日 / 近 30 日的 token 用量（输入、缓存读取、缓存写入、输出、请求数），数据来源是本地累计计数器。配置了 API Key 时，仪表盘还会顺带从平台 `coding_plan/remains` 拉取 5h 重置 / 周限额 / 套餐到期时间，未配置时优雅降级。用量计数器现在会正确累加 `requests`（之前没有），并按日分桶，让仪表盘的 30 日柱状图能跨过零点正确累加。

### 破坏性变更

- **Marketplace 展示名改为 MiniMax Copilot**，让「为 GitHub Copilot 提供 MiniMax 模型」这层意图一眼可读。扩展 ID（`klarkxy.minimax-vscode`）、publisher、命令名、配置项、walkthrough、SecretStorage key **均不变**——已安装用户原地升级，所有配置保留。
- **移除模型选择器里的四档「思考模式」下拉菜单。** MiniMax 的 Anthropic 兼容端点只接受一个二值开关
  `thinking: { type: "disabled" | "adaptive" }`（详见
  [OpenAPI 规范](https://platform.minimaxi.com/docs/api-reference/text/api/openapi-chat-anthropic.json)），根本没有
  `budget_tokens` 字段、没有 `reasoning_effort` URL 参数、Anthropic 兼容通道上也没有 `reasoning_split` 字段。官方的 `Mini-Agent` 参考实现印证了这一点：写死
  `extra_body={"reasoning_split": true}`，根本没有 UI / 配置项 / 环境变量可调。发这些字段直接触发 HTTP 404。
  - 对所有支持 thinking 的模型，**永远**只发
    `thinking: { type: "adaptive" }`，并强制 `temperature: 1`、去掉 `top_p`，遵守 Anthropic 约束。
  - 将来若 MiniMax 真的发布档位参数，把下拉菜单加回来只需要改 `src/provider/models.ts` 一个文件。

### 新增功能

- **per-model sampling 覆盖。** 新增顶层
  `minimax.sampling` 配置对象，按 model ID 单独设置
  `temperature` / `topP` / `topK` / `frequencyPenalty`，免改代码。
  当模型处于 `thinking: adaptive` 模式时 `temperature` / `topP` 被忽略（Anthropic 约束），
  `topK` / `frequencyPenalty` 永远生效。示例：
  `{ "MiniMax-M2.7": { "temperature": 0.2, "topK": 40 } }`。
- **per-model `extra` 转义舱。** 新增实验性
  `minimax.experimental.modelDefPresets` 对象，把任意键合并进 Anthropic 请求体。
  `stop_sequences` / `service_tier` / `metadata` 或将来 MiniMax 加的任何字段都能用。
  11 个 reserved keys（Anthropic 必需的字段以及被约束的
  `temperature` / `top_p` / `top_k` / `frequency_penalty`）会被拒绝覆盖；
  `tools` 与现有工具数组合并而非替换。
- **Anthropic `cache_control` 断点（system + 最后一个 tool）。**
  系统提示词和最后一个工具定义现在都挂上
  `cache_control: { type: "ephemeral" }`，让它们计入后续轮次的缓存前缀。
  新增的 `enforceCacheControlBudget()` helper 把总数控制在 Anthropic 的 4 断点上限以内；
  主机（Copilot）自己也会发断点，超出 4 时会先砍 in-message 的那批，避免 400。

### 修复

- **Copilot 状态栏的上下文统计现在能正确显示 cache 写入成本。**
  `reportCopilotContextUsage` 之前只把 `usage.input_tokens` 当成 `prompt_tokens` 上报，
  这会在 cache 写入轮次严重低估真实计算开销（Anthropic 对写 cache 的输入前缀按完整输入价收费）。
  现在 data part 把 `input_tokens + cache_creation_input_tokens + cache_read_input_tokens` 三者聚合，
  与 oai-compatible-copilot 上游一致；零用量轮次直接跳过，不再闪 `0+0=0`。
- **Git commit message 生成器现在能真正拿到 diff。**
  `buildScmContext` 之前从 VS Code Git 扩展的 typed `state.diff` 字段读 diff，
  但现代 VS Code 里这个字段总是空的，导致 prompt 里只有文件列表、模型只能凭文件名瞎编。
  新增的 `extractDiffViaGitCli` 兜底层用 `child_process.spawn` 跑
  `git --no-pager diff --staged --diff-filter=d`（拿不到 staged 时退到
  `git --no-pager diff HEAD --diff-filter=d`），并设了 16 MiB / 10 秒的硬上限。
  spawn 错误优雅退化，prompt 至少还能给出文件列表。

### 备注

- 1.6.0 → 2.0.0 的版本号提升**部分是表面改动**（改名）**部分是实质改动**（以上所有项）。在 settings sync、DevOps 脚本里硬编码 `klarkxy.minimax-vscode` 的不用动，ID 不变。
- `MiniMax*` chat info 上的 `configurationSchema` 字段现在永远是 undefined。自定义自动化如果之前 introspection 这个选择器 schema 找 `reasoningEffort` 字段，需要适配。

## 1.6.0 — 仅 Anthropic 协议、M3 锁 512K、模型选择器内显示价格、端点自动选择、Git 提交信息生成

这是一个**破坏性更新**。扩展现在**只**走 MiniMax 的 Anthropic 兼容端点，原有的 OpenAI 兼容传输已被彻底移除。

### 为什么要切到 Anthropic？

MiniMax 官方在新接入时**只推荐**走 Anthropic 兼容通道：它原生支持 thinking 块、image 内容块、工具调用以及 Anthropic 自带的 `signature_delta` 签名校验。OpenAI 兼容传输仅保留给那些**尚未**在 Anthropic 端点上线的老模型 —— 但 M 系列编程模型早已不在这个名单里。

### 模型能力升级

- **MiniMax M3 现在是头牌模型**：
  - 原生支持 Anthropic `thinking` 参数，通过 `budget_tokens` 控制思考深度（轻量 1024 / 标准 8192 / 深度 32768）。
  - 原生支持 `image` 内容块；之前针对 M3 设置的 `imageInput: false` 已解除。
  - **实际可用上下文锁定 512K。** 官方规格是 1M，但 >512K 输入层级当前处于「限时限量供应」状态，且 API 会直接拒绝 `max_tokens > 512_000` 的请求。展示上我们仍以 1M 作为头部数字（让 VS Code 显示模型的真实目标），但**实际生效的输入 + 输出都锁在 512K**，等官方全量放开后再放宽。

### 价格展示进 UI

- 每个模型新增 `pricing` 字段，结构为 `{ input, output, cacheRead, cacheWrite, currency, note }`。
- 模型选择器在 `detail` 行里直接显示 `¥X.XX 入 / ¥Y.YY 出 /M tokens`；完整的明细（含缓存读写与备注）放进 tooltip。
- 新增命令 **MiniMax: Show Pricing**，在 Markdown 预览中打开完整价格表，包括 M3 的「7 天限时五折」提示以及 >512K 层级的限量警告。

价格数据采集自
[platform.minimaxi.com/docs/guides/pricing-paygo](https://platform.minimaxi.com/docs/guides/pricing-paygo)
以及
[Token Plan 页](https://platform.minimaxi.com/subscribe/token-plan?tab=api-enterprise)。
M2.5 / M2.1 / M2 这些历史模型 MiniMax 已不再推荐，本版本也不再随扩展发布；如有需要可由用户自行通过 `minimax.modelIdOverrides` 与 `minimax.visibleModels` 重新加回来。

### 新增 / 变更的配置

| 配置项                                      | 变更                | 默认值                               |
| ------------------------------------------- | ------------------- | ------------------------------------ |
| `minimax.apiBaseUrl`                        | 改为 Anthropic 端点 | `https://api.minimaxi.com/anthropic` |
| `minimax.maxTokens`                         | 硬上限生效          | `0`                                  |
| `minimax.commitModel`                       | 新增                | `MiniMax-M2.7`                       |
| 新增命令 `MiniMax: Show Pricing`            | —                   | —                                    |
| 新增命令 `MiniMax: Generate Commit Message` | —                   | —                                    |

`switchToGlobal` / `switchToChina` 命令现在也直接指向 Anthropic 兼容端点。

### Git 提交信息生成

- 新增命令 **MiniMax: Generate Commit Message**，同时挂到 `scm/inputBox/title` 菜单上，与 Copilot 自带的 sparkle 按钮并排显示。
- 通过 VS Code 自带的 Git 扩展读取**已暂存**的改动（暂存区为空时退回到工作区改动），diff 上限 32 KB，文件列表最多 80 条；若输入框里已有草稿会把它当作「待润色」输入。
- 输出按 Conventional Commits 风格（`<type>(<scope>)<!>: <subject>` + 可选 bullet body），`temperature: 0.2`、`max_tokens: 256`，保证稳定可复现。
- 模型由 `minimax.commitModel` 决定，默认 `MiniMax-M2.7`；复杂重构可手动切到 `MiniMax-M3`。

### 架构变更

- 依赖：`openai` → `@anthropic-ai/sdk`（Apache 2.0）。
- 新增 `MiniMaxClient.completeChat()` 非流式 helper，给提交信息生成器（以及将来任何一次性工具调用）使用，省去流式回调的繁琐。
- `src/types.ts` 改为镜像 Anthropic Messages API 的结构：`messages[].content` 现在是内容块数组；`system` 升级为顶层字段；`thinking.type ∈ {enabled, disabled}`；`tool_use.id` / `tool_result.tool_use_id` 等都按 Anthropic 习惯命名。
- `src/provider/replay` 中的 marker 现在携带 `thinkingBlocks`（含 `signature` 字段），替代旧的 `reasoningDetails`，让模型在跨会话拼接思考时能完成签名校验。
- `src/provider/convert.ts` 把 system 消息提取到顶层 `system` 字段，输出 `tool_use` / `tool_result` 内容块，并把图片部分直接转成 Anthropic `image` 块（支持 base64 与 data-URI）。
- `src/provider/stream.ts` 消费 Anthropic 流事件：`message_start` / `content_block_start` / `content_block_delta`（含 `text_delta` / `thinking_delta` / `input_json_delta` / `signature_delta`）/ `content_block_stop` / `message_delta` / `message_stop`。
- 用量统计沿用 Anthropic `usage` 形状：`input_tokens` / `output_tokens` / `cache_read_input_tokens` / `cache_creation_input_tokens`。
- 错误映射补全 403、408、413、529（Anthropic 过载）。

### 构建

- `npm run compile`（tsc）与 `npm run build`（esbuild）均通过。
- 产物：`out/extension.js` 226 KB（比之前 161 KB 略大，主要来自 Anthropic SDK；后续可以做一次 tree-shaking 优化）。

### 迁移提示

- 包名、vendor ID、命令 ID、walkthrough ID、SecretStorage key 以及大部分配置 key 保持不变。
- `minimax.apiBaseUrl` 默认值变更：旧的 `https://api.minimax.io/v1` / `https://api.minimaxi.com/v1` 仍然可用（我们原样读取），新默认是 Anthropic 端点。
- 模型从默认选择器中**移除**：M2.5、M2.5-highspeed、M2.1、M2.1-highspeed、M2。MiniMax 已不再推荐这批模型；如有需要，可自行通过 `minimax.modelIdOverrides` 与 `minimax.visibleModels` 重新加回。
- **端点自动选择**：首次激活时，若 `minimax.apiBaseUrl` 仍是出厂默认，扩展会按 `vscode.env.language` 自动选择端点（`zh*` → 国内，其它 → 国际）。该选择会持久化，后续手动修改会永久覆盖。

## 1.5.0 — 用 deepseek-v4-for-copilot 架构重构

（沿用之前的描述，详见 README 和 git 历史）
