import * as vscode from 'vscode';
import { isChineseLocale } from './consts';

/**
 * Lightweight i18n module — zero dependencies, follows VS Code display language.
 *
 *  - en / en-US / en-*      → English (default)
 *  - zh-cn                  → Simplified Chinese
 *  - all other locales      → English until translated
 */

function isZh(): boolean {
	return isChineseLocale(vscode.env.language);
}

// ---- Translation dictionaries ----

type Translations = Record<string, string>;

const zh: Translations = {
	// Model descriptions
	'model.M4.detail': '3T 参数开源旗舰：1M 上下文、长程编码，思考深度可调',
	'model.M3.detail': '历史模型：原生多模态、1M 上下文 Frontier Coding 模型',
	'model.M3-Priority.detail': '历史模型 · M3 优先服务：响应更快、失败率更低（计费档位见 tooltip）',
	'model.M3.1-Flash.detail': '新一代 Flash：原生多模态、1M 上下文 Frontier Coding 模型，思考深度可调',
	'model.DeepSeek-Flash.detail': 'M Plan 内的 DeepSeek V4.1 Flash：1M 上下文、思考可开关、闲时五折',
	// Server tools (MiniMax-hosted web_search)
	'serverTools.searchMarker': '🔍 搜索：{0}',
	'serverTools.truncated':
		'⚠️ 联网搜索轮次已达上限，本次回答可能不完整。可以让模型继续，或缩小问题范围后重试。',
	// Thinking mode — dropdown labels (rendered in Copilot Chat model picker)
	'thinking.on': '开启',
	'thinking.off': '关闭',
	'thinking.on.desc': '模型输出 typed thinking 推理轨迹（默认）。思考开启时 temperature 强制为 1、禁 top_p。',
	'thinking.off.desc': '关闭 typed thinking 内容块（M3 与 DeepSeek V4.1 Flash 支持；M4 / M3.1-Flash 不支持）。关闭后 `minimax.sampling` 的 temperature / topP 生效。',
	// Thinking depth — M3.1-Flash dropdown (output_config.effort)
	'reasoningEffort.low': '低',
	'reasoningEffort.low.desc': '思考最浅：响应最快、输出 token 最少。',
	'reasoningEffort.medium': '中',
	'reasoningEffort.medium.desc': '适度思考，兼顾速度与质量。',
	'reasoningEffort.high': '高',
	'reasoningEffort.high.desc': '更充分的思考，适合多数编码任务。',
	'reasoningEffort.xhigh': '超高',
	'reasoningEffort.xhigh.desc': '深入思考，适合复杂的多步任务。',
	'reasoningEffort.max': '最高',
	'reasoningEffort.max.desc': '最深入的思考（默认，与官方默认值一致）：质量最高，延迟和输出 token 也最多。',

	// M3 1M context — toggle / warning copy
	'm31m.toggledOn': 'M3 / M3-Priority 上下文已开启至 1M（`minimax.enableM31MContext = true`）——超过 512K 的请求按对应 >512K 档位费率计费。',
	'm31m.toggledOff': 'M3 / M3-Priority 上下文已恢复为安全默认值 512K（`minimax.enableM31MContext = false`）。',
	'm31m.warning.title': '开启 M3 / M3-Priority 1M 上下文窗口',
	'm31m.warning.body':
		'将把模型选择器中 **MiniMax-M3** 与 **MiniMax-M3-Priority** 的上下文窗口从安全默认值 512K 抬升至官方规格 1,000,000（**MiniMax-M4** 与 **MiniMax-M3.1-Flash** 统一计价，默认就是 1M，不受此开关影响）。\n\n请确认以下条件均已满足：\n• 你的 MiniMax 账号已通过销售开通了 **>512K 输入层**——未开通时 API 会直接返回 HTTP 400。\n• 你清楚 >512K 部分按 **1.5 倍费率**（标准 M3）或 **3 倍费率**（M3-Priority）计费，具体以 picker tooltip 中显示的速率为准。\n• Token Plan 套餐内额度也按对应档位扣减。\n\n若不确定，可以先保持关闭；后续随时可调。',
	'm31m.warning.confirm': '我已了解，启用 1M',

	// API Key
	'auth.apiKeyRequiredDetail': '请先配置 API Key',
	// {0} = the resolved platform URL (e.g. `https://platform.minimaxi.com`),
	// or the raw `minimax.apiBaseUrl` when the configured endpoint is a
	// third-party proxy. Do NOT hard-code `platform.minimaxi.com` here —
	// international users with the China-flavored prompt or vice versa
	// would land on a platform they don't have an account on.
	'auth.prompt': '请输入 MiniMax Token Plan API Key（从 {0} 获取）。',
	'auth.placeholder': 'eyJ... 或 sk-...',
	'auth.emptyValidation': 'API Key 不能为空',
	'auth.saved': 'API Key 已安全保存。',
	'auth.removed': 'API Key 已移除。',
	'auth.notConfigured': 'API Key 未配置，请在命令面板运行 "MiniMax: 设置 API Key"。',

	// API Key pool
	'keys.managerUnavailable': 'MiniMax 钥匙管理器不可用，请重载窗口。',
	'keys.emptyName': '名称不能为空。',
	'keys.duplicateName': '名称 "{0}" 已被使用。',
	'keys.emptySecret': 'API Key 不能为空。',
	'keys.promptName': '为这把 API Key 起个名字（例如 `copilot-1`、`个人`、`工作`）。',
	'keys.placeholderName': 'copilot-1',
	'keys.promptSecret': '粘贴 MiniMax API Key，将安全保存到 VS Code SecretStorage。',
	'keys.placeholderSecret': 'eyJ... 或 sk-...',
	'keys.activeSuffix': '当前',
	'keys.legacyDetail': '旧单 Key 槽（endpoint：{0}）',
	'keys.added': '已保存 API Key "{0}"（区域：{1}），已设为当前。',
	'keys.addFailed': '添加 API Key 失败：{0}',
	'keys.switchTitle': '切换当前 API Key',
	'keys.switchPlaceholder': '选择要切换的 Key',
	'keys.switched': '已切换到 {0}。',
	'keys.switchFailed': '切换 API Key 失败：{0}',
	'keys.renameTitle': '重命名 API Key',
	'keys.renamePlaceholder': '选择要重命名的 Key',
	'keys.renamed': '已重命名为 "{0}"。',
	'keys.renameFailed': '重命名 API Key 失败：{0}',
	'keys.deleteTitle': '删除 API Key',
	'keys.deletePlaceholder': '选择要删除的 Key',
	'keys.deleteConfirm': '确认删除 "{0}"？该操作会同时清除已保存的密钥，且不可恢复。',
	'keys.deleteConfirmYes': '删除',
	'keys.deleted': '已删除 "{0}"。',
	'keys.deleteFailed': '删除 API Key 失败：{0}',
	'keys.manageTitle': '管理 MiniMax API Key',
	'keys.managePlaceholder': '选择要执行的操作',
	'keys.actionAdd': '$(add) 添加 API Key',
	'keys.actionAddDesc': '保存新 Key，自动识别区域，设为当前',
	'keys.actionSwitch': '$(arrow-swap) 切换 API Key',
	'keys.actionSwitchDesc': '选择一把已保存的 Key 设为当前',
	'keys.actionRename': '$(edit) 重命名 API Key',
	'keys.actionRenameDesc': '修改 Key 的显示名',
	'keys.actionDelete': '$(trash) 删除 API Key',
	'keys.actionDeleteDesc': '删除 Key 及其已保存的密钥',
	'keys.emptyPool': '尚未保存任何 API Key，请先运行 "MiniMax: 添加 API Key"。',
	'keys.legacyName': '旧 Key（已迁移）',
	'keys.legacyNotProbed': '旧 Key（尚未识别区域，运行 "MiniMax: 重新识别当前 API Key 区域"）',
	'keys.actionReprobe': '$(refresh) 重新识别当前 API Key 区域',
	'keys.actionReprobeDesc': '对当前 Key 重新打双端探测以确定 China / Global 归属',
	'keys.reprobed': '已重新识别 "{0}"（区域：{1}，端点：{2}）。',
	'keys.reprobeNoActive': '当前没有可识别的 API Key，请先运行 "MiniMax: 添加 API Key"。',
	'keys.reprobeMissingSecret': '当前 API Key 在 SecretStorage 中已无密钥，请重新添加或选择其他 Key。',


	// Request
	'request.toolsLimitExceeded':
		'MiniMax 单次 tools 请求最多支持 {0} 个 functions，当前请求包含 {1} 个。请先用 VS Code 的 Configure Tools 关闭不常用的工具。',
	'request.preflightRoundLimitExceeded':
		'实验性稳定工具列表设置已尝试 {0} 轮，仍无法得到稳定的已启用工具列表。请关闭该实验性设置，或先用 VS Code 的 Configure Tools 关闭不常用的工具。',
	'request.bodyTooLarge':
		'估算请求体 {0} MB，已超过 {1} 官方上限 {2} MB。请减小附件 / 上下文长度；大视频可走 Files API 上传后用 mm_file:// 引用。',
	'request.imageTooLarge':
		'附件图片约 {0} MB，超过 Anthropic 兼容接口单图内联上限 {1} MB。请压缩图片或改为外链。',
	'request.videoTooLarge':
		'附件视频约 {0} MB，超过 Anthropic 兼容接口单视频内联上限 {1} MB。请压缩视频，或先用 Files API 上传 (mm_file://) 后再用引用形式。',
	'notice.toolDrift':
		'⚠️ 工具列表不稳定，缓存命中率可能下降。',

	// Errors
	'error.http.400': '[{0}] 请求体格式错误。请根据错误信息提示修改请求体。',
	'error.http.401': '[{0}] API Key 被拒绝。请确认 Key 与当前配置的端点（{1}）匹配，且未被吊销。',
	'error.http.402': '[{0}] 当前端点余额不足。若使用 Token Plan Key，请确认 Key 是在当前配置端点（{1}）下签发的。',
	'error.http.upstreamSuffix': '上游：{0}',
	'error.http.403': '[{0}] 权限被拒绝。请检查 API Key 的权限范围。',
	'error.http.408': '[{0}] 请求超时。请稍后重试。',
	'error.http.413': '[{0}] 请求体过大。请减小 max_tokens / 上下文长度后重试。',
	'error.http.422': '[{0}] 请求体参数错误。请根据错误信息提示修改相关参数。',
	'error.http.429': '[{0}] 请求速率达到上限。请合理规划您的请求速率。',
	'error.http.500': '[{0}] 服务器内部故障。请等待后重试。',
	'error.http.503': '[{0}] 服务器负载过高。请稍后重试您的请求。',
	'error.http.529': '[{0}] 上游服务过载（Anthropic overload）。请稍后重试。',
	'error.http.generic': '[{0}] 服务返回错误响应。',
	'error.action.setApiKey': '设置 API Key',
	'error.action.createApiKey': '创建 API Key',
	'error.action.viewDetails': '错误详情',
	'error.network.dns': '[{0}] DNS 解析失败。请检查网络连接、防火墙或代理设置，以及自定义 baseUrl。',
	'error.network.unreachable':
		'[{0}] 目标不可达或拒绝连接。请检查自定义 baseUrl、代理服务、网络连接或防火墙设置。',
	'error.network.interrupted': '[{0}] 连接被中断。请检查网络连接、防火墙或代理设置，或稍后重试。',
	'error.network.timeout': '[{0}] 连接超时。请稍后重试，或检查网络连接、防火墙或代理设置。',
	'error.network.tls': '[{0}] TLS/证书校验失败。请检查代理、证书配置或自定义 baseUrl。',
	'error.network.aborted': '[{0}] 请求已中止。如果不是主动取消，请检查网络连接或代理设置。',
	'error.network.protocol': '[{0}] HTTP 连接或响应解析失败。请检查代理设置或自定义 baseUrl。',
	'error.network.configuration': '[{0}] 请求配置无效。请检查自定义 baseUrl 或扩展设置。',
	'error.network.generic': '[{0}] 网络请求失败。请检查网络连接、防火墙或代理设置。',
	'error.unknown': 'MiniMax 请求失败：{0}',

	// Pricing (per million tokens, ¥)
	'pricing.unlisted': '见官方',
	'pricing.largeContextHint.standard': '提示：上方显示的是 ≤512K 档位的费率。请求输入超过 512K 的部分按 **1.5 倍** /M 计费（¥4.2 输入 / ¥16.8 输出 / ¥0.84 缓存读取）。',
	'pricing.largeContextHint.priority': '提示：上方显示的是 ≤512K 档位的费率。请求输入超过 512K 的部分按 **3 倍** /M 计费（¥6.3 输入 / ¥25.2 输出 / ¥1.26 缓存读取）——这是优先级档位（1.5×）与 >512K 档位（再加 1.5×）叠加后的结果。',

	// Extension
	'extension.activateFailed': 'MiniMax 激活失败，请运行 "MiniMax: 显示日志" 查看详情。',
	'extension.deactivateFailed': 'MiniMax 停用异常',
	'extension.welcomeFailed': '欢迎引导加载异常',
	'extension.openRequestDumpsFolderFailed': '打开请求 dump 目录失败，请运行 "MiniMax: 显示日志" 查看详情。',
	// Endpoint switch toast (commands.ts#switchBaseUrl)
	'endpoint.switchedGlobal': '已切换至全球端点（api.minimax.io）。',
	'endpoint.switchedChina': '已切换至中国端点（api.minimaxi.com）。',

	// Set Copilot's chat.utility* models
	'commit.pickModelTitle': '选择要写入的 chat model',
	'commit.pickModelPlaceholder': '选择要写入的模型',
	'commit.pickTargetTitle': '选择要写入的设置',
	'commit.pickTargetPlaceholder': '勾选要覆盖的 chat.* 设置',
	'commit.targetUtilitySmall': 'commit / 意图检测 (utilitySmallModel)',
	'commit.targetUtilitySmallDetail': 'Source Control 标题栏 ✨ 按钮、内联 chat 进度、commit 消息生成',
	'commit.targetUtility': '标题 / 摘要 (utilityModel)',
	'commit.targetUtilityDetail': 'Copilot 的通用后台 / 兜底流（标题、摘要等）',
	'commit.currentlySelected': '当前已选中',
	'commit.noModels': '当前没有可用的 chat model，请先安装 MiniMax 或其它 LM provider 扩展。',
	'commit.modelListFailed': '读取 chat model 列表失败，请检查 Copilot Chat 是否已安装并启用。',
	'commit.setupComplete': '已将 {0} 写入 {1} 个 chat.* 设置。重启 Copilot Chat 后生效。',

	// Usage / status
	'usage.empty': '暂未产生任何请求。打开 Copilot Chat，选用一个 MiniMax 模型并发送消息即可。',
	'status.thinking': '思考模式',
	'status.reasoningEffort': '思考深度',
	'usage.resetDone': '已清空用量统计。',

	// Plan status bar (`src/dashboard/planStatusBar.ts`).
	// The bar lives in VS Code's status bar (not the dashboard webview),
	// so it has to compute its own copy at render time — it cannot reach
	// into the webview's pre-baked i18n payload.
	'statusBar.plan.fiveHour': '5小时',
	'statusBar.plan.weekly': '周',
	'statusBar.plan.unlimitedText': '无限',
	'statusBar.plan.noKey':
		'未配置 API Key，无法读取 Token Plan。运行 "MiniMax: Set API Key" 配置。',
	'statusBar.plan.loading': '正在加载 Token Plan ...',
	'statusBar.plan.weeklyUnlimited': 'Token Plan 周限额为无限',
	'statusBar.plan.usedPair': '已用 {0} / {1}',
	'statusBar.plan.remaining': '剩余 {0}%',
	'statusBar.plan.usedHeader': '已用 {0}%',
	'statusBar.plan.resetsIn': '重置',
	'statusBar.plan.activeKey': '当前 Key: {0}',
	'statusBar.plan.activeMarker': ' ●当前',
	'statusBar.plan.otherKeyCompact': '  {0}  5h {1}  周 {2}',
	'statusBar.plan.openDashboard': '点击打开 Dashboard 查看详情',
	'statusBar.plan.noFiveHourWindow': '该套餐下的模型只消耗周额度，没有 5 小时窗口',
	'statusBar.offPeak.text': '闲时 0.5×',
	'statusBar.offPeak.tooltip': 'MiniMax 闲时时段（每日 23:00–次日 09:00，UTC+8）：在 MiniMax Code 内使用文本模型时，订阅额度按 0.5 倍扣除。\n本扩展发出的请求是否享受该优惠，以平台实际计费为准。',

	// mmx-cli — the extension only copies the official install
	// prompt to the clipboard. The user decides what to do next.
	'mmx.promptCopied': '官方安装指令已复制到剪贴板。',
	'mmx.copyFailed': '写入剪贴板失败。',

	// Dashboard — MiniMax Web Search MCP status card (rendered as a
	// compact badge + short note next to the existing mmx-cli section).
	// Mirrors the `mmx.*` naming so future localisation stays uniform.
	'mcp.sectionTitle': 'MiniMax Web Search MCP（Agent Mode）',
	'mcp.subtitle':
		'由 VS Code 启动 uvx minimax-coding-plan-mcp，自动把已配置的 API Key / host 注入子进程环境。Agent Mode 在 Configure Tools 中可勾选 web_search。',
	'mcp.providerLabel': 'MCP provider',
	'mcp.providerStatus': '已注册',
	'mcp.providerStatusDisabled': '未注册',
	'mcp.keyLabel': 'API Key',
	'mcp.keyReady': '已配置',
	'mcp.keyMissing': '未配置',
	'mcp.hostLabel': 'API host',
	'mcp.hostUnknown': '未识别',
	'mcp.commandLabel': '启动命令',
	'mcp.commandHelp':
		'需要在本机安装 uvx（Windows: powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"）。',
	'mcp.openDocs': '查看官方文档',
	'mcp.openDashboardLogs': '打开日志',
	'mcp.refreshed': 'MCP provider 已刷新，下次 Agent Mode 调用时生效。',
	'mcp.providerNotRegistered': 'MCP provider 未注册。请重启 VS Code 后重试，或检查 MiniMax 扩展是否正常激活。',
	'mcp.refreshFailed': '刷新 MCP provider 失败，请查看 MiniMax 日志输出。',

	// MCP (MiniMax Web Search MCP) — surfaced via the dashboard
	// status card and the `MiniMax: Show Logs` channel. The MCP server
	// itself is wired up via `contributes.mcpServerDefinitionProviders`
	// in package.json + `vscode.lm.registerMcpServerDefinitionProvider`
	// in src/runtime/mcp.ts; these strings are only the user-facing
	// explanation of why the server is or isn't currently available.
	'mcp.resolveError.missingKey':
		'未配置 API Key。请先运行 "MiniMax: 设置 API Key"，然后再启用 Agent Mode 工具。',
	'mcp.resolveError.unknownHost':
		'当前 apiBaseUrl 解析不到 MiniMax 官方 host（{0}），MCP 服务已暂停。请切换到 China 或 Global 端点。',
	'mcp.resolveError.unsupportedHost':
		'检测到第三方代理 baseUrl（{0}）。出于安全考虑，暂不向代理 host 注入 API Key；请将 baseUrl 改回 MiniMax 官方端点。',

	// Claude Code (JSONL log ingest)
	'claudeCode.folderMissing': '找不到 Claude Code 日志目录：{0}',
	'claudeCode.showUsageEmpty': '暂无 Claude Code 用量记录。请运行 Claude Code CLI 或 Claude Code VSCode 扩展产生一些会话。',

	// Claude Code routing proxy
	'claudeCode.missingKey': '未配置 MiniMax API Key。请在 VS Code 命令面板运行 "MiniMax: 添加 API Key"。',
	'claudeCode.portBusy': 'MiniMax：端口 {0} 被其他程序占用，Claude Code 路由已关闭。请修改 `minimax.claudeCode.routing.port`。（{1}）',
	'claudeCode.envApplied': 'MiniMax：新的 Claude Code 会话将使用 {0}。请新建会话（或重启已打开的会话）以生效。',
	'claudeCode.envRemoved': 'MiniMax：已关闭 Claude Code 路由，并恢复了之前的 Claude Code 环境变量。请重启已打开的 Claude Code 会话。',
	'claudeCode.envShadowed': 'MiniMax：`claudeCode.environmentVariables` 中设置了 {0}，它会覆盖 Claude Code 路由。如需通过 MiniMax 路由，请删除这些条目（自定义网关可改用 `minimax.claudeCode.routing.passthroughUrl`）。',
	'claudeCode.forbidden': '此 MiniMax 路由代理属于另一个 VS Code 会话。请在自己的 VS Code 中开启路由，或从 Claude Code 的环境中移除指向它的 ANTHROPIC_BASE_URL。',
	'claudeCode.portForeign': 'MiniMax：端口 {0} 正被另一个 MiniMax 路由代理使用（PID {1}，来自其他 VS Code 安装、配置文件或旧版本扩展），它使用的是另一套 API Key 和设置，因此本窗口不会使用它，Claude Code 路由已关闭。请在此处修改 `minimax.claudeCode.routing.port`，或关闭另一个实例。',
	'claudeCode.terminalDescription': 'MiniMax：将 Claude Code 的模型覆盖路由到 MiniMax',
	'claudeCode.status.owner': 'MiniMax → Claude Code：本窗口在端口 {0} 运行路由代理。\n{1}',
	'claudeCode.status.shared': 'MiniMax → Claude Code：路由代理（端口 {0}）由另一个 VS Code 窗口运行。\n{1}',
	'claudeCode.status.noKey': 'MiniMax → Claude Code：请先添加 API Key 以启用路由。',
	'claudeCode.menu.enable': '启用 Claude Code 路由',
	'claudeCode.menu.disable': '停用 Claude Code 路由',
	'claudeCode.menu.settings': '路由设置（模型 / 端口）',
	'claudeCode.menu.keys': '管理 API Key',
	'claudeCode.menu.logs': '查看日志',
	'claudeCode.menu.haikuModel': '选择 Claude Code Haiku 模型',
	'claudeCode.haikuPicker.title': '选择 Claude Code Haiku 使用的模型',
	'claudeCode.haikuPicker.placeholder': '设置 `minimax.claudeCode.routing.haikuModel`',
	'claudeCode.haikuPicker.current': '当前已选中',
	'claudeCode.haikuPicker.resetLabel': '（使用 Anthropic 默认 Haiku）',
	'claudeCode.haikuPicker.resetDetail': '将 `minimax.claudeCode.routing.haikuModel` 设为空字符串',
	'claudeCode.haikuPicker.updated': '已将 Claude Code Haiku 模型设置为 {0}。请新建（或重启）Claude Code 会话以生效。',
};

const en: Translations = {
	// Model descriptions
	'model.M4.detail': '3T-parameter open-weight flagship: 1M context, long-horizon coding, tunable thinking depth',
	'model.M3.detail': 'Legacy: native multimodal, 1M context frontier coding model',
	'model.M3-Priority.detail': 'Legacy: M3 with priority access — faster response, lower failure rate (see tooltip for billing)',
	'model.M3.1-Flash.detail': 'Next-generation Flash: native multimodal, 1M context frontier coding model with tunable thinking depth',
	'model.DeepSeek-Flash.detail': 'DeepSeek V4.1 Flash on M Plan: 1M context, thinking can be turned off, half price off-peak',
	// Server tools (MiniMax-hosted web_search)
	'serverTools.searchMarker': '🔍 Searched: {0}',
	'serverTools.truncated':
		'⚠️ The server-side search round limit was reached, so this answer may be incomplete. Ask the model to continue, or narrow the question and retry.',
	// Thinking mode — toggle / status labels
	'thinking.on': 'On',
	'thinking.off': 'Off',
	'thinking.on.desc':
		'Model emits a typed thinking block (default). Forces temperature=1, drops top_p per Anthropic constraint.',
	'thinking.off.desc':
		'Turns off the typed thinking block (M3 and DeepSeek V4.1 Flash; M4 / M3.1-Flash always think). `minimax.sampling` temperature/topP then take effect.',
	// Thinking depth — M3.1-Flash dropdown (output_config.effort)
	'reasoningEffort.low': 'Low',
	'reasoningEffort.low.desc': 'Shallowest thinking: fastest responses, fewest output tokens.',
	'reasoningEffort.medium': 'Medium',
	'reasoningEffort.medium.desc': 'Moderate thinking that balances speed and quality.',
	'reasoningEffort.high': 'High',
	'reasoningEffort.high.desc': 'Thorough thinking for most coding tasks.',
	'reasoningEffort.xhigh': 'Extra high',
	'reasoningEffort.xhigh.desc': 'Deep thinking for complex multi-step tasks.',
	'reasoningEffort.max': 'Max',
	'reasoningEffort.max.desc': 'Deepest thinking (default, same as the upstream default): best quality, highest latency and output tokens.',

	// M3 1M context — toggle / warning copy
	'm31m.toggledOn': 'M3 / M3-Priority context window lifted to 1M (`minimax.enableM31MContext = true`) — requests above 512K are billed at the >512K tier rate for each model.',
	'm31m.toggledOff': 'M3 / M3-Priority context window restored to the safe 512K default (`minimax.enableM31MContext = false`).',
	'm31m.warning.title': 'Lift MiniMax-M3 / MiniMax-M3-Priority context window to 1M',
	'm31m.warning.body':
		'This raises the **MiniMax-M3** and **MiniMax-M3-Priority** entries in the model picker from the safe 512K default up to the official 1,000,000-token cap (**MiniMax-M4** and **MiniMax-M3.1-Flash** are billed flat and already advertise 1M, so this switch leaves them as is).\n\nMake sure all of the following apply:\n• Your MiniMax account has been granted the **>512K input tier** by sales — without it the upstream API will return HTTP 400 for requests above 512K.\n• You understand that the >512K portion is billed at **1.5× the per-token rate** for standard M3 or **3× the per-token rate** for M3-Priority (see the rate shown in the picker tooltip, or the [pricing page](https://platform.minimax.io/docs/pricing/overview)).\n• Token Plan quota also deducts at the corresponding tier rate.\n\nIf unsure, leave it off — you can flip it on later at any time.',
	'm31m.warning.confirm': 'I understand, enable 1M',

	// API Key
	'auth.apiKeyRequiredDetail': 'Set an API key first',
	// {0} = the resolved platform URL (e.g. `https://platform.minimax.io`),
	// or the raw `minimax.apiBaseUrl` when the configured endpoint is a
	// third-party proxy. Do NOT hard-code `platform.minimax.io` here —
	// Chinese-locale users with the international-flavored prompt or
	// vice versa would land on a platform they don't have an account on.
	'auth.prompt': 'Enter your MiniMax Token Plan API key (from {0}).',
	'auth.placeholder': 'eyJ... or sk-...',
	'auth.emptyValidation': 'API key cannot be empty',
	'auth.saved': 'API key saved securely.',
	'auth.removed': 'API key removed.',
	'auth.notConfigured':
		'API key not configured. Run "MiniMax: Set API Key" from the command palette.',

	// API Key pool
	'keys.managerUnavailable': 'MiniMax key manager is not available. Please reload the window.',
	'keys.emptyName': 'Name is required.',
	'keys.duplicateName': 'Name "{0}" is already in use.',
	'keys.emptySecret': 'API key cannot be empty.',
	'keys.promptName': 'Name this API key (e.g. `copilot-1`, `personal`, `work`).',
	'keys.placeholderName': 'copilot-1',
	'keys.promptSecret': 'Paste the MiniMax API key. It will be stored in VS Code SecretStorage.',
	'keys.placeholderSecret': 'eyJ... or sk-...',
	'keys.activeSuffix': 'active',
	'keys.legacyDetail': 'Legacy single-key slot (endpoint: {0})',
	'keys.added': 'API key "{0}" saved (region: {1}). It is now active.',
	'keys.addFailed': 'Could not add the API key: {0}',
	'keys.switchTitle': 'Switch active API key',
	'keys.switchPlaceholder': 'Pick a key to make active',
	'keys.switched': 'Switched to {0}.',
	'keys.switchFailed': 'Could not switch the API key: {0}',
	'keys.renameTitle': 'Rename API key',
	'keys.renamePlaceholder': 'Pick a key to rename',
	'keys.renamed': 'Renamed to "{0}".',
	'keys.renameFailed': 'Could not rename the API key: {0}',
	'keys.deleteTitle': 'Delete API key',
	'keys.deletePlaceholder': 'Pick a key to delete',
	'keys.deleteConfirm': 'Delete "{0}"? This removes the stored secret and cannot be undone.',
	'keys.deleteConfirmYes': 'Delete',
	'keys.deleted': 'Deleted "{0}".',
	'keys.deleteFailed': 'Could not delete the API key: {0}',
	'keys.manageTitle': 'Manage MiniMax API keys',
	'keys.managePlaceholder': 'Pick an action',
	'keys.actionAdd': '$(add) Add API key',
	'keys.actionAddDesc': 'Save a new key, auto-detect region, set active',
	'keys.actionSwitch': '$(arrow-swap) Switch API key',
	'keys.actionSwitchDesc': 'Pick an existing key to make active',
	'keys.actionRename': '$(edit) Rename API key',
	'keys.actionRenameDesc': 'Change a key\'s display name',
	'keys.actionDelete': '$(trash) Delete API key',
	'keys.actionDeleteDesc': 'Remove a key and its stored secret',
	'keys.emptyPool': 'No API keys yet. Run "MiniMax: Add API key" first.',
	'keys.legacyName': 'Legacy (migrated)',
	'keys.legacyNotProbed': 'Legacy key (region not detected yet — run "MiniMax: Re-probe Active API Key")',
	'keys.actionReprobe': '$(refresh) Re-probe active API key',
	'keys.actionReprobeDesc': 'Re-detect China / Global region for the active key',
	'keys.reprobed': 'Re-probed "{0}" — region: {1}, endpoint: {2}.',
	'keys.reprobeNoActive': 'No active API key to re-probe. Add one first via "MiniMax: Add API key".',
	'keys.reprobeMissingSecret': 'The active key has no secret in SecretStorage. Re-add it or pick a different key.',

	// Request
	'request.toolsLimitExceeded':
		'MiniMax supports at most {0} functions per tools request, but {1} were provided. Disable unused tools via VS Code Configure Tools.',
	'request.preflightRoundLimitExceeded':
		'The experimental stabilize-tool-list setting has hit the {0}-round limit without a stable enabled tool list. Disable the experimental setting or trim tools via VS Code Configure Tools.',
	'request.bodyTooLarge':
		'Estimated request body is {0} MB, over the {2} MB limit for {1}. Trim attachments / context, or upload large videos via the Files API and reference them as mm_file://.',
	'request.imageTooLarge':
		'Attached image is ~{0} MB, over the {1} MB inline image cap on the Anthropic-compatible endpoint. Compress the image or upload it as a URL.',
	'request.videoTooLarge':
		'Attached video is ~{0} MB, over the {1} MB inline video cap on the Anthropic-compatible endpoint. Compress the video or upload it via the Files API (mm_file://) and reference it that way.',
	'notice.toolDrift':
		'⚠️ Tool list is unstable, cache hit rate may drop.',

	// Errors
	'error.http.400': '[{0}] Bad request. Please review the error message and adjust the request body.',
	'error.http.401': '[{0}] API key rejected. Confirm the key matches the configured endpoint ({1}) and has not been revoked.',
	'error.http.402': '[{0}] Insufficient balance on this surface. If you are using a Token Plan key, confirm it was issued for the configured endpoint ({1}).',
	'error.http.upstreamSuffix': 'Upstream: {0}',
	'error.http.403': '[{0}] Permission denied. Please check the API key scope.',
	'error.http.408': '[{0}] Request timeout. Please retry later.',
	'error.http.413': '[{0}] Request payload too large. Reduce max_tokens / context size and retry.',
	'error.http.422': '[{0}] Request parameter error. Please adjust the relevant parameters.',
	'error.http.429': '[{0}] Rate limit reached. Please slow down your request rate.',
	'error.http.500': '[{0}] Internal server error. Please retry later.',
	'error.http.503': '[{0}] Server overloaded. Please retry later.',
	'error.http.529': '[{0}] Upstream overloaded (Anthropic overload). Please retry later.',
	'error.http.generic': '[{0}] Service returned an error response.',
	'error.action.setApiKey': 'Set API Key',
	'error.action.createApiKey': 'Create API Key',
	'error.action.viewDetails': 'View error details',
	'error.network.dns': '[{0}] DNS resolution failed. Check network, firewall, proxy, and custom baseUrl.',
	'error.network.unreachable':
		'[{0}] Host unreachable or refused connection. Check custom baseUrl, proxy, and network.',
	'error.network.interrupted': '[{0}] Connection interrupted. Check network, firewall, proxy, or retry later.',
	'error.network.timeout': '[{0}] Connection timed out. Check network, firewall, proxy, or retry later.',
	'error.network.tls': '[{0}] TLS/certificate validation failed. Check proxy and certificate settings.',
	'error.network.aborted': '[{0}] Request aborted. If not intentional, check network or proxy settings.',
	'error.network.protocol': '[{0}] HTTP connection or response parsing failed. Check proxy and custom baseUrl.',
	'error.network.configuration': '[{0}] Invalid request configuration. Check custom baseUrl or extension settings.',
	'error.network.generic': '[{0}] Network request failed. Check network, firewall, and proxy settings.',
	'error.unknown': 'MiniMax request failed: {0}',

	// Pricing (per million tokens, currency follows the user's apiBaseUrl)
	'pricing.unlisted': 'see official',
	'pricing.largeContextHint.standard': 'Note: the rates above are the ≤512K tier. The portion of any request that exceeds 512K input tokens is billed at **1.5×** /M ($0.6 input / $2.4 output / $0.12 cache read).',
	'pricing.largeContextHint.priority': 'Note: the rates above are the ≤512K tier. The portion of any request that exceeds 512K input tokens is billed at **3×** /M ($0.9 input / $3.6 output / $0.18 cache read) — the priority 1.5× and the >512K 1.5× stacked.',

	// Extension
	'extension.activateFailed': 'MiniMax activation failed. Run "MiniMax: Show Logs" for details.',
	'extension.deactivateFailed': 'MiniMax deactivation failed',
	'extension.welcomeFailed': 'Welcome flow failed to load',
	'extension.openRequestDumpsFolderFailed': 'Failed to open request dumps folder. Run "MiniMax: Show Logs" for details.',
	// Endpoint switch toast (commands.ts#switchBaseUrl)
	'endpoint.switchedGlobal': 'Switched to the global endpoint (api.minimax.io).',
	'endpoint.switchedChina': 'Switched to the China endpoint (api.minimaxi.com).',

	// Set Copilot's chat.utility* models
	'commit.pickModelTitle': 'Pick a chat model',
	'commit.pickModelPlaceholder': 'Choose a model to write',
	'commit.pickTargetTitle': 'Pick settings to overwrite',
	'commit.pickTargetPlaceholder': 'Check the chat.* settings to overwrite',
	'commit.targetUtilitySmall': 'commit / intent detection (utilitySmallModel)',
	'commit.targetUtilitySmallDetail': 'Source Control title bar ✨ button, inline chat progress, commit message generation',
	'commit.targetUtility': 'titles / summaries (utilityModel)',
	'commit.targetUtilityDetail': "Copilot's general background / fallback flows (titles, summaries, etc.)",
	'commit.currentlySelected': 'Currently selected',
	'commit.noModels': 'No chat models are registered. Install MiniMax or another LM provider extension first.',
	'commit.modelListFailed': 'Failed to list chat models. Make sure Copilot Chat is installed and enabled.',
	'commit.setupComplete': 'Wrote {0} to {1} chat.* setting(s). Restart Copilot Chat for the change to take effect.',

	// Usage / status
	'usage.empty': 'No requests have been made yet. Open Copilot Chat, pick a MiniMax model, and send a message.',
	'status.thinking': 'Thinking Mode',
	'status.reasoningEffort': 'Thinking Depth',
	'usage.resetDone': 'Usage statistics have been reset.',

	// Plan status bar (`src/dashboard/planStatusBar.ts`).
	'statusBar.plan.fiveHour': '5h',
	'statusBar.plan.weekly': 'Week',
	'statusBar.plan.unlimitedText': '∞',
	'statusBar.plan.noKey':
		'No API key configured. Run "MiniMax: Set API Key" to fetch the Token Plan quota.',
	'statusBar.plan.loading': 'Loading Token Plan ...',
	'statusBar.plan.weeklyUnlimited': 'Weekly limit: unlimited',
	'statusBar.plan.usedPair': 'Used {0} / {1}',
	'statusBar.plan.remaining': '{0}% remaining',
	'statusBar.plan.usedHeader': '{0}% used',
	'statusBar.plan.resetsIn': 'Resets in',
	'statusBar.plan.activeKey': 'Active key: {0}',
	'statusBar.plan.activeMarker': ' ● active',
	'statusBar.plan.otherKeyCompact': '  {0}  5h {1}  Wk {2}',
	'statusBar.plan.openDashboard': 'Click to open the dashboard for details',
	'statusBar.plan.noFiveHourWindow': 'Models on this plan consume the weekly quota only — there is no 5-hour window',
	'statusBar.offPeak.text': 'Off-peak 0.5×',
	'statusBar.offPeak.tooltip': 'MiniMax off-peak hours (daily 23:00–09:00, UTC+8): text-model usage inside MiniMax Code deducts the subscription quota at 0.5×.\nWhether requests sent by this extension get the discount depends on the platform\'s actual billing.',

	// mmx-cli — the extension only copies the official install
	// prompt to the clipboard. The user decides what to do next.
	'mmx.promptCopied': 'Official install prompt copied to clipboard.',
	'mmx.copyFailed': 'Could not write to clipboard.',

	// Dashboard — MiniMax Web Search MCP status card.
	'mcp.sectionTitle': 'MiniMax Web Search MCP (Agent Mode)',
	'mcp.subtitle':
		'VS Code launches uvx minimax-coding-plan-mcp and injects the configured API Key / host as env. Toggle web_search on from Configure Tools in Agent Mode.',
	'mcp.providerLabel': 'MCP provider',
	'mcp.providerStatus': 'Registered',
	'mcp.providerStatusDisabled': 'Not registered',
	'mcp.keyLabel': 'API Key',
	'mcp.keyReady': 'Configured',
	'mcp.keyMissing': 'Missing',
	'mcp.hostLabel': 'API host',
	'mcp.hostUnknown': 'Unrecognised',
	'mcp.commandLabel': 'Launch command',
	'mcp.commandHelp':
		'Requires uvx on PATH (Windows: powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex").',
	'mcp.openDocs': 'Open official docs',
	'mcp.openDashboardLogs': 'Open logs',
	'mcp.refreshed': 'MCP provider refreshed. Takes effect on the next Agent Mode call.',
	'mcp.providerNotRegistered': 'MCP provider is not registered yet. Restart VS Code or check whether the MiniMax extension activated correctly.',
	'mcp.refreshFailed': 'Failed to refresh the MCP provider. Check the MiniMax logs for details.',

	// MCP (MiniMax Web Search MCP) — surfaced via the dashboard
	// status card and the `MiniMax: Show Logs` channel. The MCP server
	// itself is wired up via `contributes.mcpServerDefinitionProviders`
	// in package.json + `vscode.lm.registerMcpServerDefinitionProvider`
	// in src/runtime/mcp.ts; these strings are only the user-facing
	// explanation of why the server is or isn't currently available.
	'mcp.resolveError.missingKey':
		'No API key configured. Run "MiniMax: Set API Key" and then re-enable Agent Mode tools.',
	'mcp.resolveError.unknownHost':
		'Could not resolve the current apiBaseUrl ({0}) to a MiniMax platform. The MCP server is paused. Switch to the China or Global endpoint.',
	'mcp.resolveError.unsupportedHost':
		'Detected a third-party proxy baseUrl ({0}). For safety we will not inject the API key into a proxy host — switch back to a MiniMax official endpoint.',

	// Claude Code (JSONL log ingest)
	'claudeCode.folderMissing': 'Could not find the Claude Code log directory: {0}',
	'claudeCode.showUsageEmpty': 'No Claude Code usage recorded yet. Run the Claude Code CLI or the Claude Code VSCode extension to generate some sessions.',

	// Claude Code routing proxy
	'claudeCode.missingKey': 'MiniMax API key is not configured. Run "MiniMax: Add API Key" from the VS Code command palette.',
	'claudeCode.portBusy': 'MiniMax: port {0} is used by another program, so Claude Code routing is off. Change `minimax.claudeCode.routing.port`. ({1})',
	'claudeCode.envApplied': 'MiniMax: new Claude Code sessions will use {0}. Start a new session (or restart open ones) to apply.',
	'claudeCode.envRemoved': 'MiniMax: Claude Code routing is off and your previous Claude Code environment was restored. Restart open Claude Code sessions to apply.',
	'claudeCode.envShadowed': 'MiniMax: `claudeCode.environmentVariables` sets {0}, which overrides Claude Code routing. Remove those entries to route through MiniMax (use `minimax.claudeCode.routing.passthroughUrl` for a custom gateway).',
	'claudeCode.forbidden': 'This MiniMax routing proxy belongs to another VS Code session. Turn routing on in your own VS Code, or remove the ANTHROPIC_BASE_URL pointing at it from your Claude Code environment.',
	'claudeCode.portForeign': 'MiniMax: port {0} is used by another MiniMax routing proxy (PID {1}) from a different VS Code installation, profile or extension version. It serves other API keys and settings, so this window does not use it and Claude Code routing is off. Change `minimax.claudeCode.routing.port` here, or close the other instance.',
	'claudeCode.terminalDescription': 'MiniMax: routes Claude Code model overrides to MiniMax',
	'claudeCode.status.owner': 'MiniMax → Claude Code: this window runs the routing proxy on port {0}.\n{1}',
	'claudeCode.status.shared': 'MiniMax → Claude Code: the routing proxy (port {0}) runs in another VS Code window.\n{1}',
	'claudeCode.status.noKey': 'MiniMax → Claude Code: add an API key to enable routing.',
	'claudeCode.menu.enable': 'Enable Claude Code routing',
	'claudeCode.menu.disable': 'Disable Claude Code routing',
	'claudeCode.menu.settings': 'Routing settings (models / port)',
	'claudeCode.menu.keys': 'Manage API keys',
	'claudeCode.menu.logs': 'Show logs',
	'claudeCode.menu.haikuModel': 'Pick Claude Code Haiku model',
	'claudeCode.haikuPicker.title': 'Pick the model for Claude Code Haiku',
	'claudeCode.haikuPicker.placeholder': 'Sets `minimax.claudeCode.routing.haikuModel`',
	'claudeCode.haikuPicker.current': 'Currently selected',
	'claudeCode.haikuPicker.resetLabel': '(use Anthropic’s default Haiku)',
	'claudeCode.haikuPicker.resetDetail': 'Clears `minimax.claudeCode.routing.haikuModel`',
	'claudeCode.haikuPicker.updated': 'Claude Code Haiku model set to {0}. Start a new (or restart an open) Claude Code session to apply.',

};

const dictionaries: Record<'en' | 'zh', Translations> = { en, zh };

/**
 * Translate a key to the current display language.
 * Falls back to the key itself when no translation is available, so missing
 * entries are obvious in the UI instead of silently returning blanks.
 */
export function t(key: string, ...args: unknown[]): string {
	const dict = dictionaries[isZh() ? 'zh' : 'en'];
	const template = dict[key] ?? key;
	return formatTemplate(template, args);
}

function formatTemplate(template: string, args: unknown[]): string {
	if (args.length === 0) {
		return template;
	}
	return template.replace(/\{(\d+)\}/g, (_match, index: string) => {
		const value = args[Number(index)];
		return value === undefined ? '' : String(value);
	});
}
