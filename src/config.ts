import * as vscode from 'vscode';
import * as path from 'node:path';
import {
	CONFIG_SECTION,
	DEFAULT_BASE_URL_CHINA,
	DEFAULT_CLAUDE_CODE_LOG_PATH,
	resolvePlatformHost,
	type PlatformHost,
} from './consts';

export type DebugMode = 'minimal' | 'metadata' | 'verbose';

/**
 * Get the MiniMax Anthropic-compatible API base URL. The Anthropic SDK
 * appends `/v1/messages` automatically, so the configured URL is the host
 * prefix (e.g. `https://api.minimaxi.com/anthropic`).
 *
 * Default falls back to `DEFAULT_BASE_URL_CHINA` to match
 * `package.json#contributes.configuration.minimax.apiBaseUrl.default`.
 * The endpoint selector (`autoSelectEndpointIfUnset`) overwrites the
 * setting on first activation for non-Chinese locales, so a fresh
 * install with an English locale ends up on the global endpoint
 * before any user code reads the URL.
 */
export function getBaseUrl(): string {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	const url = config.get<string>('apiBaseUrl');
	if (typeof url === 'string' && url.trim().length > 0) {
		return url.trim();
	}
	return DEFAULT_BASE_URL_CHINA;
}

/**
 * Resolve the user's configured `minimax.apiBaseUrl` to the short
 * platform identifier used by the dashboard's
 * `coding_plan/remains` fetcher and the 401/402 action buttons. See
 * `resolvePlatformHost` in `consts.ts` for the matching rules.
 */
export function getApiHostForPlatform(): PlatformHost {
	return resolvePlatformHost(getBaseUrl());
}

/**
 * Resolve the API model ID to send to the endpoint.
 *
 * Users can override model IDs via the `modelIdOverrides` setting object
 * (e.g. for third-party API proxies). Falls back to the VS Code model ID
 * when no override is configured.
 */
export function getApiModelId(vscodeModelId: string): string {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	const overrides = config.get<Record<string, string>>('modelIdOverrides');
	const override = overrides?.[vscodeModelId]?.trim();
	return override || vscodeModelId;
}

/**
 * Resolve the API model ID for the request builder, distinguishing
 * "no override set" from "override exists". Returns the first of:
 *
 * 1. The user's `modelIdOverrides[pickerId]` entry, if set.
 * 2. The registry-declared `apiModelId` for variants that share an
 *    upstream model with another picker entry (e.g. M3-Priority's
 *    `apiModelId: 'MiniMax-M3'`). Without this fallback the chain
 *    would fall through to step 3 and the upstream would receive
 *    a picker-only ID it does not recognize.
 * 3. The picker ID itself (the historical default).
 *
 * The chain has to be implemented here rather than as `||` in the
 * call site because `getApiModelId` collapses "no override" and
 * "override equals picker ID" into the same truthy return — a
 * `|| modelDef?.apiModelId` fallback never fires.
 *
 * `registryApiModelId` is optional so the helper can also be used
 * from contexts (e.g. unit tests) where the registry is not in scope.
 */
export function resolveApiModelId(pickerId: string, registryApiModelId?: string): string {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	const overrides = config.get<Record<string, string>>('modelIdOverrides');
	const override = overrides?.[pickerId]?.trim();
	if (override) {
		return override;
	}
	return registryApiModelId || pickerId;
}

/**
 * Diagnostic mode. `verbose` also enables metadata logs.
 */
export function getDebugMode(): DebugMode {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	return normalizeDebugMode(config.get<unknown>('debugMode')) ?? 'minimal';
}

/**
 * Whether to log privacy-preserving diagnostic debug information.
 */
export function getDebugLoggingEnabled(): boolean {
	return getDebugMode() !== 'minimal';
}

/**
 * Whether to write full MiniMax request payloads to disk.
 */
export function getRequestDumpEnabled(): boolean {
	return getDebugMode() === 'verbose';
}

/**
 * Resolve the configured max output tokens limit. Returns `undefined`
 * when set to 0 (API default — no limit).
 *
 * Reads `minimax.maxOutputTokens` first. Falls back to the legacy
 * `minimax.maxTokens` key for backward compatibility (the setting
 * was renamed in 2.3.0 because the old name was easily confused
 * with `minimax.enableM31MContext`, which controls the input
 * context window). The legacy key will be removed in 3.0.
 */
export function getMaxTokens(): number | undefined {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	// Prefer the new key. If the user hasn't set the new key
	// (`config.get` returns its `0` default), fall through to the
	// legacy key. We distinguish "unset" from "explicitly 0" by
	// checking `inspect()`: an "unset" key has no
	// `globalValue` / `workspaceValue` / `workspaceFolderValue`.
	const inspection = config.inspect<number>('maxOutputTokens');
	const newIsSet =
		inspection?.globalValue !== undefined ||
		inspection?.workspaceValue !== undefined ||
		inspection?.workspaceFolderValue !== undefined;
	if (newIsSet) {
		const value = config.get<number>('maxOutputTokens', 0);
		return value > 0 ? value : undefined;
	}
	const legacy = config.get<number>('maxTokens', 0);
	return legacy > 0 ? legacy : undefined;
}

/**
 * Whether the user has lifted MiniMax-M3 from the safe 512K default
 * to the official 1M context window via `minimax.enableM31MContext`.
 *
 * Default is `false`. The toggle is wired through the
 * `minimax.toggleM31MContext` command (see `runtime/commands.ts`),
 * which pops a modal warning about the 1.5× billing rate and the need
 * for sales-granted >512K access before flipping the setting. Going
 * through the command (rather than editing `settings.json` directly)
 * is what makes the warning visible to the user.
 */
export function isM31MContextEnabled(): boolean {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	return config.get<boolean>('enableM31MContext', false);
}

/**
 * Target context window for MiniMax-M3 in the picker. Returns the
 * 1M cap when `minimax.enableM31MContext` is on, otherwise the
 * safe 512K default. The picker indicator is rendered against this
 * number, so changing this is what makes the "上下文窗口: N / M"
 * label update live (the provider listens to
 * `onDidChangeConfiguration` on this setting and fires
 * `onDidChangeLanguageModelChatInformation`).
 */
export function getM3ContextWindow(): number {
	return isM31MContextEnabled() ? 1_000_000 : 512_000;
}

export function getStabilizeToolListEnabled(): boolean {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	return config.get<boolean>('experimental.stabilizeToolList', false);
}

/**
 * Whether to declare MiniMax's server-side `web_search` tool
 * (`{ type: "web_search_20250305", name: "web_search" }`) on every
 * chat request. Off by default: each search is billed separately
 * (¥0.03 / $0.01 per call) and the feature is still Beta upstream.
 *
 * Docs: https://platform.minimax.io/docs/guides/server-tools
 */
export function getServerWebSearchEnabled(): boolean {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	return config.get<boolean>('serverTools.webSearch', false);
}

export interface ClaudeCodeRoutingConfig {
	enabled: boolean;
	port: number;
	/** Empty = automatic; see `resolvePassthroughUrl` in `claudeCode/env.ts`. */
	passthroughUrl: string;
	models: { haiku: string; sonnet: string; opus: string };
}

/**
 * Settings for the Claude Code routing proxy (`minimax.claudeCode.routing.*`).
 * The port is clamped to the published `[1024, 65535]` range and falls
 * back to `4000` for hand-edited garbage.
 */
export function getClaudeCodeRoutingConfig(): ClaudeCodeRoutingConfig {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	const port = config.get<number>('claudeCode.routing.port', 4000);
	return {
		enabled: config.get<boolean>('claudeCode.routing.enabled', false),
		port: Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : 4000,
		passthroughUrl: config.get<string>('claudeCode.routing.passthroughUrl', '').trim(),
		models: {
			haiku: config.get<string>('claudeCode.routing.haikuModel', 'MiniMax-M3.1-Flash'),
			sonnet: config.get<string>('claudeCode.routing.sonnetModel', ''),
			opus: config.get<string>('claudeCode.routing.opusModel', ''),
		},
	};
}

/**
 * Whether the usage dashboard should also ingest token usage from
 * Claude Code CLI / the Claude Code VSCode extension. Reads
 * JSONL session files under `~/.claude/projects` (configurable via
 * `minimax.claudeCode.logPath`) on a 30 s poll. Default `true`.
 */
export function getIncludeClaudeCode(): boolean {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	return config.get<boolean>('dashboard.includeClaudeCode', true);
}

/**
 * Absolute path to the directory containing Claude Code JSONL session
 * logs. Defaults to `~/.claude/projects` on all platforms.
 *
 * Supports a leading `~` (expanded to the user's home directory via
 * `process.env.HOME` on POSIX and `process.env.USERPROFILE` on
 * Windows). Other tilde forms (`~user/foo`) are left verbatim — the
 * local install is always for the current user.
 */
export function getClaudeCodeLogPath(): string {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	const raw = config.get<string>('claudeCode.logPath', DEFAULT_CLAUDE_CODE_LOG_PATH);
	return expandHome(raw);
}

/**
 * Poll interval (in milliseconds) for the Claude Code log ingester.
 * Default `30 000` (30 s); clamped to `[5 000, 600 000]` even if the
 * user edits `settings.json` to a value outside the published schema.
 */
export function getClaudeCodePollIntervalMs(): number {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	const value = config.get<number>('claudeCode.pollIntervalMs', 30_000);
	if (!Number.isFinite(value)) return 30_000;
	if (value < 5_000) return 5_000;
	if (value > 600_000) return 600_000;
	return value;
}

/**
 * Default allowlist of model IDs the Claude Code ingester counts in the
 * dashboard. Users can override via `minimax.claudeCode.allowedModels`.
 *
 * The Claude Code JSONL session log records every model the CLI / VSCode
 * extension talked to — not just MiniMax. If the user has Claude Code
 * configured to talk to a different provider (or a local LLM with the
 * same Anthropic-compatible surface), those rows show up in the JSONL
 * too. The dashboard's job is to count MiniMax usage, so we filter to
 * this allowlist before recording anything.
 */
export const DEFAULT_CLAUDE_CODE_ALLOWED_MODELS: readonly string[] = [
	'MiniMax-M4',
	'MiniMax-M3.1-Flash',
	'DeepSeek-Flash',
	// Retired preview id: still counted so historical Claude Code logs
	// keep showing up in the dashboard.
	'MiniMax-M3.1-Flash-Preview',
	'MiniMax-M3',
	'MiniMax-M3-Priority',
	// Retired on 2026-11-18 upstream, but historical JSONL lines still
	// name them and must keep counting.
	'MiniMax-M2.7',
	'MiniMax-M2.7-highspeed',
	'MiniMax-M2.5',
	'MiniMax-M2.5-highspeed',
	'MiniMax-M2.1',
	'MiniMax-M2.1-highspeed',
	'MiniMax-M2',
];

/**
 * Read the configured `minimax.claudeCode.allowedModels`, falling back
 * to `DEFAULT_CLAUDE_CODE_ALLOWED_MODELS` when the setting is missing
 * or malformed. Empty arrays collapse to the default so a user who
 * accidentally wipes the list does not silently disable the dashboard.
 */
export function getClaudeCodeAllowedModels(): readonly string[] {
	return readAllowedModels('claudeCode.allowedModels', DEFAULT_CLAUDE_CODE_ALLOWED_MODELS);
}

/** Shared helper for the `*.allowedModels` readers. Filters
 *  out non-string / empty entries and falls back to the default when
 *  the user has wiped the list. */
function readAllowedModels(
	key: string,
	fallback: readonly string[],
): readonly string[] {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	const raw = config.get<unknown>(key);
	if (!Array.isArray(raw)) return fallback;
	const filtered = raw.filter(
		(value): value is string => typeof value === 'string' && value.trim().length > 0,
	);
	return filtered.length > 0 ? filtered : fallback;
}

/** Shared helper for the poll-interval readers. Clamps to
 *  `[5 000, 600 000]` so a bad settings.json entry cannot stall the
 *  ingester or hammer the disk. */
function readClampedPollInterval(key: string): number {
	const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
	const value = config.get<number>(key, 30_000);
	if (!Number.isFinite(value)) return 30_000;
	if (value < 5_000) return 5_000;
	if (value > 600_000) return 600_000;
	return value;
}

function expandHome(p: string): string {
	if (!p || !p.startsWith('~')) return p;
	const home = process.env.HOME || process.env.USERPROFILE || '';
	if (!home) return p;
	if (p === '~') return home;
	if (p.startsWith('~/') || p.startsWith('~\\')) {
		return path.join(home, p.slice(2));
	}
	return p;
}

function normalizeDebugMode(value: unknown): DebugMode | undefined {
	if (value === 'minimal' || value === 'metadata' || value === 'verbose') {
		return value;
	}
	return undefined;
}
