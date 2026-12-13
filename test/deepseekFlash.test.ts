// Tests for the DeepSeek V4.1 Flash entry MiniMax added to M Plan:
// registry row, DeepSeek list pricing (peak rate, off-peak is half),
// and the combined thinking on/off + effort dropdowns.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { findModelById } from '../src/models/registry.js';
import {
	REASONING_EFFORT_KEY,
	THINKING_ENABLED_KEY,
	getConfiguredReasoningEffort,
	getConfiguredThinkingEffort,
	toChatInfo,
	type ModelConfigurationOptions,
} from '../src/provider/models.js';
import { buildThinkingPayload } from '../src/provider/request.js';
import { DEFAULT_CLAUDE_CODE_ALLOWED_MODELS } from '../src/config.js';
import { env, mockConfig, resetMockConfig } from './helpers/vscodeMock.js';

const DEEPSEEK = 'DeepSeek-Flash';
const CNY_BASE_URL = 'https://api.minimaxi.com/anthropic';
const USD_BASE_URL = 'https://api.minimax.io/anthropic';

function opts(config: Record<string, unknown>): ModelConfigurationOptions {
	return { modelConfiguration: config } as unknown as ModelConfigurationOptions;
}

test.beforeEach(() => {
	resetMockConfig();
});

test('registry: DeepSeek-Flash is registered with the verified capabilities', () => {
	const model = findModelById(DEEPSEEK);
	assert.ok(model, 'DeepSeek-Flash should be registered');
	assert.equal(model.contextLength, 1_000_000);
	assert.equal(model.maxInputTokens, 1_000_000);
	// Display-only 0 so the picker context column renders "1M".
	assert.equal(model.maxOutputTokens, 0);
	assert.equal(model.capabilities.toolCalling, 128);
	assert.equal(model.capabilities.imageInput, true);
	assert.equal(model.capabilities.videoInput, false);
	assert.equal(model.capabilities.thinking, true);
	assert.equal(model.thinking.supportsAdaptive, true);
	assert.equal(model.thinking.supportsEffort, true);
});

test('registry: DeepSeek list price, peak rate, in CNY and USD', () => {
	const saved = env.language;
	try {
		env.language = 'en';
		const usd = findModelById(DEEPSEEK, USD_BASE_URL)!.pricing;
		assert.deepEqual([usd.input, usd.output, usd.cacheRead, usd.currency], [0.3, 1.2, 0.006, 'USD']);
		const cny = findModelById(DEEPSEEK, CNY_BASE_URL)!.pricing;
		assert.deepEqual([cny.input, cny.output, cny.cacheRead, cny.currency], [2, 8, 0.04, 'CNY']);
		assert.match(cny.note ?? '', /闲时五折/);
	} finally {
		env.language = saved;
	}
});

test('registry: the M3 1M toggle does not touch DeepSeek-Flash', () => {
	for (const enabled of [false, true]) {
		mockConfig['minimax.enableM31MContext'] = enabled;
		assert.equal(findModelById(DEEPSEEK)!.maxInputTokens, 1_000_000);
	}
});

test('picker: DeepSeek gets both the on/off switch and the effort dropdown', () => {
	type Schema = { configurationSchema?: { properties: Record<string, { enum: string[]; default: string }> } };
	const deepseek = toChatInfo(findModelById(DEEPSEEK)!, true) as unknown as Schema;
	const props = deepseek.configurationSchema!.properties;
	assert.deepEqual(Object.keys(props).sort(), [REASONING_EFFORT_KEY, THINKING_ENABLED_KEY].sort());
	assert.equal(props[THINKING_ENABLED_KEY].default, 'true');
	assert.equal(props[REASONING_EFFORT_KEY].default, 'max');

	// The always-on models keep the depth-only dropdown.
	const m4 = toChatInfo(findModelById('MiniMax-M4')!, true) as unknown as Schema;
	assert.deepEqual(Object.keys(m4.configurationSchema!.properties), [REASONING_EFFORT_KEY]);
});

test('thinking: DeepSeek honours the off switch and still sends effort', () => {
	const model = findModelById(DEEPSEEK)!;
	assert.equal(getConfiguredThinkingEffort(DEEPSEEK, opts({ [THINKING_ENABLED_KEY]: 'false' })), 'disabled');
	assert.deepEqual(buildThinkingPayload(model, 'disabled'), { type: 'disabled' });
	assert.deepEqual(buildThinkingPayload(model, 'adaptive'), { type: 'adaptive' });
	assert.equal(getConfiguredReasoningEffort(DEEPSEEK, opts({ [REASONING_EFFORT_KEY]: 'low' })), 'low');
	assert.equal(getConfiguredReasoningEffort(DEEPSEEK, opts({})), 'max');

	// M4 / M3.1-Flash still reject `disabled`, so they stay adaptive.
	assert.deepEqual(buildThinkingPayload(findModelById('MiniMax-M4')!, 'disabled'), {
		type: 'adaptive',
	});
});

test('Claude Code ingester: DeepSeek-Flash counts towards the dashboard', () => {
	assert.ok(DEFAULT_CLAUDE_CODE_ALLOWED_MODELS.includes(DEEPSEEK));
});
