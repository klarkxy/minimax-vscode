// Tests for the DeepSeek V4.1 Flash entry MiniMax added to M Plan:
// registry row, DeepSeek list pricing (peak rate, off-peak is half),
// and the combined thinking on/off + effort dropdowns.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { findModelById } from '../src/models/registry.js';
import {
	REASONING_EFFORT_KEY,
	THINKING_ENABLED_KEY,
	getConfiguredReasoningEffort,
	getConfiguredThinkingEffort,
	toChatInfo,
	type ModelConfigurationOptions,
} from '../src/provider/models.js';
import { buildThinkingPayload, enforceRequestBodySizeLimit } from '../src/provider/request.js';
import { MiniMaxClient } from '../src/client/index.js';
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
	assert.equal(model.capabilities.serverTools, true);
	assert.equal(model.thinking.toggleMode, 'switchable');
	assert.equal(model.thinking.depthMode, 'effort');
	assert.equal(model.routedWhenConfigured, true);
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

test('Claude Code ingester: the package.json default carries DeepSeek-Flash too', () => {
	// `config.get('claudeCode.allowedModels')` returns the package.json
	// schema default when the user never touched the setting, so the
	// in-code fallback list is NOT what the ingester sees in production.
	// `npm run test:unit` runs from the repository root.
	const pkg = JSON.parse(
		readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'),
	) as {
		contributes: {
			configuration: {
				properties: Record<string, { default?: string[] }>;
			};
		};
	};
	const schemaDefault =
		pkg.contributes.configuration.properties['minimax.claudeCode.allowedModels']?.default ?? [];
	assert.ok(schemaDefault.includes(DEEPSEEK), 'schema default must include DeepSeek-Flash');
	// The two lists are documented as mirrors of each other.
	assert.deepEqual([...schemaDefault].sort(), [...DEFAULT_CLAUDE_CODE_ALLOWED_MODELS].sort());
});

test('sampling: temperature / top_p are sent when thinking is switched off', () => {
	const model = findModelById(DEEPSEEK)!;
	const body = new MiniMaxClient().buildRequest(
		DEEPSEEK,
		[{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
		undefined,
		1024,
		undefined,
		buildThinkingPayload(model, 'disabled'),
		undefined,
		undefined,
		{ ...model, sampling: { temperature: 0.3, topP: 0.8 } },
	) as unknown as Record<string, unknown>;

	assert.deepEqual(body.thinking, { type: 'disabled' });
	assert.equal(body.temperature, 0.3);
	assert.equal(body.top_p, 0.8);
});

test('sampling: adaptive thinking drops temperature / top_p', () => {
	const model = findModelById(DEEPSEEK)!;
	const body = new MiniMaxClient().buildRequest(
		DEEPSEEK,
		[{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
		undefined,
		1024,
		undefined,
		buildThinkingPayload(model, 'adaptive'),
		1,
		undefined,
		{ ...model, sampling: { temperature: 0.3, topP: 0.8, topK: 20 } },
	) as unknown as Record<string, unknown>;

	assert.deepEqual(body.thinking, { type: 'adaptive' });
	// Anthropic requires temperature 1 and no top_p while thinking is
	// adaptive, so neither is sent (the upstream default is 1).
	assert.equal(body.temperature, undefined);
	assert.equal(body.top_p, undefined);
	assert.equal(body.top_k, 20);
});

test('request body cap: DeepSeek-Flash gets the 64 MB multimodal ceiling', () => {
	// ~40 MB of inline base64 text stands in for an image-heavy body:
	// it must pass for a multimodal model and fail for the 32 MB fallback.
	const converted = {
		messages: [
			{
				role: 'user' as const,
				content: [{ type: 'text' as const, text: 'x'.repeat(40 * 1024 * 1024) }],
			},
		],
	};
	assert.doesNotThrow(() => enforceRequestBodySizeLimit(converted, DEEPSEEK));
	assert.throws(
		() => enforceRequestBodySizeLimit(converted, 'some-third-party-model'),
		/over the 32 MB limit/,
	);
});
