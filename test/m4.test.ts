// Tests for MiniMax-M4: registry entry, flat pricing, the thinking-depth
// dropdown, the always-on thinking payload, the Claude Code allowlist,
// the retired-id migration, and the 64 MB multimodal body cap.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { findModelById, getModels } from '../src/models/registry.js';
import {
	REASONING_EFFORT_KEY,
	THINKING_ENABLED_KEY,
	formatPricingTooltip,
	getConfiguredReasoningEffort,
	getConfiguredThinkingEffort,
	toChatInfo,
	type ModelConfigurationOptions,
} from '../src/provider/models.js';
import {
	buildThinkingPayload,
	enforceRequestBodySizeLimit,
	withReasoningEffort,
} from '../src/provider/request.js';
import {
	DEFAULT_CLAUDE_CODE_ALLOWED_MODELS,
	getClaudeCodeRoutingConfig,
} from '../src/config.js';
import {
	migrateLegacyModelIds,
	migrateModelIdValue,
	migrateVendorPrefixedModelId,
} from '../src/runtime/legacyModelIds.js';
import type { ConvertedConversation, MiniMaxMessage } from '../src/types.js';
import { env, mockConfig, mockFolderConfig, resetMockConfig, workspace } from './helpers/vscodeMock.js';

const M4 = 'MiniMax-M4';
const FLASH = 'MiniMax-M3.1-Flash';
const CNY_BASE_URL = 'https://api.minimaxi.com/anthropic';
const USD_BASE_URL = 'https://api.minimax.io/anthropic';

function opts(config: Record<string, unknown>): ModelConfigurationOptions {
	return { modelConfiguration: config } as unknown as ModelConfigurationOptions;
}

test.beforeEach(() => {
	resetMockConfig();
});

test('registry: M4 is registered, leads the picker order, and is multimodal', () => {
	assert.equal(getModels()[0]!.id, M4);
	const m4 = findModelById(M4)!;
	assert.equal(m4.capabilities.imageInput, true);
	assert.equal(m4.capabilities.videoInput, true);
	assert.equal(m4.capabilities.thinking, true);
	assert.equal(m4.thinking.supportsEffort, true);
	assert.equal(m4.thinking.supportsAdaptive, false);
	assert.equal(m4.maxInputTokens, 1_000_000);
	assert.equal(m4.maxOutputTokens, 0);
});

test('registry: flat pricing in CNY and USD', () => {
	const saved = env.language;
	try {
		env.language = 'en';
		const usd = findModelById(M4, USD_BASE_URL)!.pricing;
		assert.deepEqual([usd.input, usd.output, usd.cacheRead, usd.currency], [0.8, 3.1, 0.05, 'USD']);
		const cny = findModelById(M4, CNY_BASE_URL)!.pricing;
		assert.deepEqual([cny.input, cny.output, cny.cacheRead, cny.currency], [5, 20, 0.3, 'CNY']);
	} finally {
		env.language = saved;
	}
});

test('registry: advertises 1M regardless of the M3 1M toggle', () => {
	for (const enabled of [false, true]) {
		mockConfig['minimax.enableM31MContext'] = enabled;
		assert.equal(findModelById(M4)!.maxInputTokens, 1_000_000);
	}
});

test('tooltip: no >512K surcharge hint for the flat-priced M4', () => {
	const tooltip = formatPricingTooltip(findModelById(M4, CNY_BASE_URL)!);
	assert.doesNotMatch(tooltip, /512K/);
});

test('picker: M4 gets the depth dropdown', () => {
	type Schema = { configurationSchema?: { properties: Record<string, { enum: string[]; default: string }> } };
	const info = toChatInfo(findModelById(M4)!, true) as unknown as Schema;
	const props = info.configurationSchema!.properties;
	assert.deepEqual(Object.keys(props), [REASONING_EFFORT_KEY]);
	assert.deepEqual(props[REASONING_EFFORT_KEY].enum, ['low', 'medium', 'high', 'xhigh', 'max']);
	assert.equal(props[REASONING_EFFORT_KEY].default, 'max');
});

test('getConfiguredReasoningEffort: reads the dropdown, defaults to max', () => {
	assert.equal(getConfiguredReasoningEffort(M4, opts({ [REASONING_EFFORT_KEY]: 'low' })), 'low');
	assert.equal(getConfiguredReasoningEffort(M4, opts({ [REASONING_EFFORT_KEY]: 'xhigh' })), 'xhigh');
	assert.equal(getConfiguredReasoningEffort(M4, opts({})), 'max');
	assert.equal(getConfiguredReasoningEffort(M4), 'max');
	// M3 never sends output_config.
	assert.equal(getConfiguredReasoningEffort('MiniMax-M3', opts({ [REASONING_EFFORT_KEY]: 'low' })), undefined);
});

test('thinking payload: M4 always sends adaptive, even with a stale off switch', () => {
	const m4 = findModelById(M4)!;
	assert.equal(getConfiguredThinkingEffort(M4, opts({ [THINKING_ENABLED_KEY]: 'false' })), 'adaptive');
	assert.deepEqual(buildThinkingPayload(m4, 'disabled'), { type: 'adaptive' });
});

test('withReasoningEffort: M4 output_config carries the picked effort', () => {
	assert.deepEqual(withReasoningEffort(undefined, 'high'), { output_config: { effort: 'high' } });
});

test('Claude Code: M4 is in the default allowlist and haiku defaults to M3.1-Flash', () => {
	assert.ok(DEFAULT_CLAUDE_CODE_ALLOWED_MODELS.includes(M4));
	assert.ok(DEFAULT_CLAUDE_CODE_ALLOWED_MODELS.includes(FLASH));
	assert.equal(getClaudeCodeRoutingConfig().models.haiku, FLASH);
});

test('request builder: M4 keeps the 64 MB multimodal body cap', () => {
	const perImage = Math.floor((6 * 1024 * 1024 * 4) / 3);
	const conv: ConvertedConversation = {
		messages: Array.from({ length: 7 }, (): MiniMaxMessage => ({
			role: 'user',
			content: [
				{
					type: 'image',
					source: { type: 'base64', media_type: 'image/png', data: 'A'.repeat(perImage) },
				},
			],
		})),
	};
	// ~42 MB: under M4's 64 MB cap, over the 32 MB fallback for ids the
	// registry does not know.
	enforceRequestBodySizeLimit(conv, M4);
	assert.throws(() => enforceRequestBodySizeLimit(conv, 'some-unknown-model'), /MB|请求体/);
});

test('migration: retired M2.7 ids are rewritten to M3.1-Flash', () => {
	assert.deepEqual(
		migrateModelIdValue('idArray', ['MiniMax-M3', 'MiniMax-M2.7', 'MiniMax-M2.7-highspeed']),
		['MiniMax-M3', FLASH],
	);
	assert.equal(migrateModelIdValue('idString', 'MiniMax-M2.7'), FLASH);
	assert.deepEqual(
		migrateModelIdValue('idKeyedObject', { 'MiniMax-M2.7': { topK: 5 } }),
		{ [FLASH]: { topK: 5 } },
	);
	// The allowlist keeps the retired ids so historical logs still count.
	assert.deepEqual(migrateModelIdValue('allowlist', ['MiniMax-M2.7']), ['MiniMax-M2.7', FLASH]);
});

test('migration: overrides and presets are not rebound to a different model', () => {
	// Their values were written for M2.7: handing them to M3.1-Flash
	// would send Flash requests to M2.7's upstream id, or carry
	// M2.7-only request-body fields.
	assert.equal(migrateModelIdValue('idKeyedObjectRenamesOnly', { 'MiniMax-M2.7': 'proxy-m27' }), undefined);
	assert.equal(
		migrateModelIdValue('idKeyedObjectRenamesOnly', { 'MiniMax-M2.7-highspeed': { stop_sequences: ['x'] } }),
		undefined,
	);
	// A pure rename still rebinds.
	assert.deepEqual(
		migrateModelIdValue('idKeyedObjectRenamesOnly', { 'MiniMax-M3.1-Flash-Preview': { topK: 5 } }),
		{ [FLASH]: { topK: 5 } },
	);
});

test('migration: Copilot utility models follow the retired ids', () => {
	assert.equal(migrateVendorPrefixedModelId('minimax/MiniMax-M2.7'), `minimax/${FLASH}`);
	assert.equal(migrateVendorPrefixedModelId('minimax/MiniMax-M2.7-highspeed'), `minimax/${FLASH}`);
	assert.equal(migrateVendorPrefixedModelId('minimax/MiniMax-M3'), undefined);
	assert.equal(migrateVendorPrefixedModelId('github-copilot/gpt-4'), undefined);
	assert.equal(migrateVendorPrefixedModelId(undefined), undefined);
});

test('migration: folder-scoped settings are rewritten through a resource-bound configuration', async () => {
	// Folder values are invisible to `getConfiguration(section)` without a
	// resource, and `update(..., WorkspaceFolder)` is rejected without one.
	workspace.workspaceFolders = [
		{ uri: { scheme: 'file', path: '/folder-a', fsPath: '/folder-a' }, name: 'folder-a', index: 0 },
	] as unknown[];
	mockFolderConfig['minimax.sampling'] = { 'MiniMax-M2.7': { topK: 5 } };
	mockFolderConfig['minimax.visibleModels'] = ['MiniMax-M2.7'];
	mockFolderConfig['chat.utilitySmallModel'] = 'minimax/MiniMax-M2.7-highspeed';
	try {
		await migrateLegacyModelIds();
		assert.deepEqual(mockFolderConfig['minimax.sampling'], { [FLASH]: { topK: 5 } });
		assert.deepEqual(mockFolderConfig['minimax.visibleModels'], [FLASH]);
		assert.equal(mockFolderConfig['chat.utilitySmallModel'], `minimax/${FLASH}`);
		// The folder store must not leak into the global store.
		assert.equal(mockConfig['minimax.sampling'], undefined);
		assert.equal(mockConfig['chat.utilitySmallModel'], undefined);
	} finally {
		workspace.workspaceFolders = undefined;
	}
});

test('migration: rewrites user settings and is idempotent', async () => {
	mockConfig['minimax.visibleModels'] = ['MiniMax-M3', 'MiniMax-M2.7'];
	mockConfig['minimax.claudeCode.routing.haikuModel'] = 'MiniMax-M2.7-highspeed';
	mockConfig['minimax.modelIdOverrides'] = { 'MiniMax-M2.7': 'proxy-m27' };
	mockConfig['chat.utilitySmallModel'] = 'minimax/MiniMax-M2.7';
	mockConfig['chat.utilityModel'] = 'github-copilot/gpt-4';
	await migrateLegacyModelIds();
	assert.deepEqual(mockConfig['minimax.visibleModels'], ['MiniMax-M3', FLASH]);
	assert.equal(mockConfig['minimax.claudeCode.routing.haikuModel'], FLASH);
	// Not rebound — the value was written for M2.7.
	assert.deepEqual(mockConfig['minimax.modelIdOverrides'], { 'MiniMax-M2.7': 'proxy-m27' });
	assert.equal(mockConfig['chat.utilitySmallModel'], `minimax/${FLASH}`);
	assert.equal(mockConfig['chat.utilityModel'], 'github-copilot/gpt-4');
	const snapshot = JSON.stringify(mockConfig);
	await migrateLegacyModelIds();
	assert.equal(JSON.stringify(mockConfig), snapshot);
});
