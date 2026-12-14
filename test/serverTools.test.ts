// Tests for MiniMax server tools (`web_search`):
//   - the declaration is appended after the client tools and never takes
//     the `cache_control` breakpoint
//   - admission guards: opt-in setting, official endpoint, model
//     capability, user-facing request kind
//   - the stream consumer surfaces `server_tool_use`, keeps
//     `web_search_tool_result` verbatim, and reports `pause_turn`
//   - the `pause_turn` continuation loop: per-turn finalisation, no
//     chars-per-token drift, and a visible notice when a turn is truncated

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as vscode from 'vscode';

import { SERVER_WEB_SEARCH_TOOL, isOfficialMiniMaxEndpoint } from '../src/consts.js';
import { getServerWebSearchEnabled } from '../src/config.js';
import {
	consumeAnthropicStream,
	isServerToolEntry,
	MiniMaxClient,
} from '../src/client/core.js';
import { classifyMiniMaxRequest } from '../src/provider/debug/classifier.js';
import { findModelById } from '../src/models/registry.js';
import { resolveServerTools } from '../src/provider/request.js';
import { streamChatCompletion } from '../src/provider/stream.js';
import type { PreparedChatRequest } from '../src/provider/request.js';
import {
	REPLAY_MARKER_MIME,
	parseReplayMarkerData,
} from '../src/provider/replay/index.js';
import { prepareRequestTools } from '../src/provider/tools/request.js';
import type {
	MiniMaxContentBlock,
	MiniMaxRequestTool,
	MiniMaxStreamEvent,
	MiniMaxUsage,
	StreamCallbacks,
} from '../src/types.js';
import { mockConfig, resetMockConfig } from './helpers/vscodeMock.js';

const CLIENT_SCHEMA = {
	type: 'object',
	properties: { city: { type: 'string' } },
	required: ['city'],
};

function clientTool(): MiniMaxRequestTool {
	return {
		name: 'get_weather',
		description: 'get weather for a city',
		input_schema: { ...CLIENT_SCHEMA },
	};
}

function hostTools(...tools: unknown[]) {
	return { tools } as unknown as Parameters<typeof prepareRequestTools>[1];
}

function recordedCallbacks() {
	const calls = {
		content: [] as string[],
		toolCalls: [] as Array<{ id: string; name: string; inputJson: string }>,
		serverToolCalls: [] as Array<{ id: string; name: string; input: Record<string, unknown> }>,
		stops: [] as Array<{ stopReason?: string; content: unknown[] }>,
		done: 0,
	};
	const callbacks: StreamCallbacks = {
		onContent: (text) => calls.content.push(text),
		onThinking: () => {},
		onToolCall: (toolCall) => calls.toolCalls.push(toolCall),
		onServerToolUse: (call) => calls.serverToolCalls.push(call),
		onError: (error) => {
			throw error;
		},
		onDone: () => {
			calls.done += 1;
		},
		onMessageStop: (info) => calls.stops.push(info as { stopReason?: string; content: unknown[] }),
	};
	return { calls, callbacks };
}

async function* events(list: unknown[]): AsyncIterable<MiniMaxStreamEvent> {
	for (const event of list) {
		yield event as MiniMaxStreamEvent;
	}
}

test.beforeEach(() => {
	resetMockConfig();
});

test('config: server web search is off unless explicitly enabled', () => {
	assert.equal(getServerWebSearchEnabled(), false);
	mockConfig['minimax.serverTools.webSearch'] = true;
	assert.equal(getServerWebSearchEnabled(), true);
});

test('isServerToolEntry: only entries with a versioned type are server tools', () => {
	assert.equal(isServerToolEntry(SERVER_WEB_SEARCH_TOOL), true);
	assert.equal(isServerToolEntry(clientTool()), false);
	assert.equal(isServerToolEntry(undefined), false);
});

test('prepareRequestTools: appends the server tool after the client tools', () => {
	const tools = prepareRequestTools(
		true,
		hostTools({
			name: 'get_weather',
			description: 'get weather for a city',
			inputSchema: CLIENT_SCHEMA,
		}),
		undefined,
		[SERVER_WEB_SEARCH_TOOL],
	);
	assert.deepEqual(tools, [
		{ name: 'get_weather', description: 'get weather for a city', input_schema: CLIENT_SCHEMA },
		SERVER_WEB_SEARCH_TOOL,
	]);
});

test('prepareRequestTools: server tools alone still produce a tools array', () => {
	const tools = prepareRequestTools(true, hostTools(), undefined, [SERVER_WEB_SEARCH_TOOL]);
	assert.deepEqual(tools, [SERVER_WEB_SEARCH_TOOL]);
});

test('prepareRequestTools: no client tools and no server tools stays undefined', () => {
	assert.equal(prepareRequestTools(true, hostTools()), undefined);
});

test('prepareRequestTools: a model without tool calling gets no server tools either', () => {
	// Unregistered / remapped model ids resolve to `undefined` capability;
	// shipping a server tool there would be a request the upstream rejects.
	assert.equal(
		prepareRequestTools(undefined, hostTools(), undefined, [SERVER_WEB_SEARCH_TOOL]),
		undefined,
	);
	assert.equal(
		prepareRequestTools(false, hostTools(), undefined, [SERVER_WEB_SEARCH_TOOL]),
		undefined,
	);
});

test('prepareRequestTools: server tools do not count against the client-tool limit', () => {
	// Capability of 1 means "at most one client tool"; the server tool
	// must not push the request over the limit.
	const tools = prepareRequestTools(1, hostTools({ name: 'a', inputSchema: CLIENT_SCHEMA }), undefined, [
		SERVER_WEB_SEARCH_TOOL,
	]);
	assert.equal(tools?.length, 2);
	assert.throws(
		() =>
			prepareRequestTools(1, hostTools(
				{ name: 'a', inputSchema: CLIENT_SCHEMA },
				{ name: 'b', inputSchema: CLIENT_SCHEMA },
			)),
		/at most/,
	);
});

test('buildRequest: the cache_control breakpoint lands on the last client tool only', () => {
	const body = new MiniMaxClient().buildRequest(
		'MiniMax-M4',
		[{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
		'system prompt',
		1024,
		[clientTool(), SERVER_WEB_SEARCH_TOOL],
		undefined,
		undefined,
		undefined,
	) as unknown as { tools: Array<Record<string, unknown>> };

	const [client, server] = body.tools;
	assert.deepEqual(client.cache_control, { type: 'ephemeral' });
	assert.equal(server.cache_control, undefined);
	assert.deepEqual(server, { type: 'web_search_20250305', name: 'web_search' });
});

test('consumeAnthropicStream: surfaces server tool calls and reports pause_turn content', async () => {
	const { calls, callbacks } = recordedCallbacks();
	await consumeAnthropicStream(
		events([
			{ type: 'message_start', message: { usage: { input_tokens: 10, output_tokens: 0 } } },
			{
				type: 'content_block_start',
				index: 0,
				content_block: { type: 'thinking', thinking: '', signature: '' },
			},
			{ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'hmm' } },
			{ type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig' } },
			{ type: 'content_block_stop', index: 0 },
			{
				type: 'content_block_start',
				index: 1,
				content_block: {
					type: 'server_tool_use',
					id: 'srv_1',
					name: 'web_search',
					input: { query: 'shanghai weather' },
				},
			},
			{ type: 'content_block_stop', index: 1 },
			{
				type: 'content_block_start',
				index: 2,
				content_block: {
					type: 'web_search_tool_result',
					tool_use_id: 'srv_1',
					content: [{ type: 'web_search_result', title: 't', url: 'https://example.com' }],
				},
			},
			{ type: 'content_block_stop', index: 2 },
			{ type: 'content_block_start', index: 3, content_block: { type: 'text', text: '' } },
			{ type: 'content_block_delta', index: 3, delta: { type: 'text_delta', text: 'partial' } },
			{ type: 'content_block_stop', index: 3 },
			{ type: 'message_delta', delta: { stop_reason: 'pause_turn' }, usage: { output_tokens: 7 } },
			{ type: 'message_stop' },
		]),
		callbacks,
		new AbortController(),
	);

	assert.deepEqual(calls.serverToolCalls, [
		{ id: 'srv_1', name: 'web_search', input: { query: 'shanghai weather' } },
	]);
	// Server tools never surface as client tool calls.
	assert.deepEqual(calls.toolCalls, []);
	assert.deepEqual(calls.content, ['partial']);
	assert.equal(calls.done, 1);
	assert.equal(calls.stops.length, 1);
	assert.equal(calls.stops[0].stopReason, 'pause_turn');

	// The continuation request has to replay the response verbatim.
	const content = calls.stops[0].content as Array<Record<string, unknown>>;
	assert.deepEqual(content.map((block) => block.type), [
		'thinking',
		'server_tool_use',
		'web_search_tool_result',
		'text',
	]);
	assert.equal(content[0].thinking, 'hmm');
	assert.equal(content[0].signature, 'sig');
	assert.deepEqual(content[1].input, { query: 'shanghai weather' });
	assert.deepEqual(content[2].content, [
		{ type: 'web_search_result', title: 't', url: 'https://example.com' },
	]);
	assert.equal(content[3].text, 'partial');
});

test('consumeAnthropicStream: server tool input arriving as input_json_delta', async () => {
	const { calls, callbacks } = recordedCallbacks();
	await consumeAnthropicStream(
		events([
			{
				type: 'content_block_start',
				index: 0,
				content_block: { type: 'server_tool_use', id: 'srv_2', name: 'web_search', input: {} },
			},
			{
				type: 'content_block_delta',
				index: 0,
				delta: { type: 'input_json_delta', partial_json: '{"query":"tok' },
			},
			{
				type: 'content_block_delta',
				index: 0,
				delta: { type: 'input_json_delta', partial_json: 'yo"}' },
			},
			{ type: 'content_block_stop', index: 0 },
			{ type: 'message_delta', delta: { stop_reason: 'end_turn' } },
			{ type: 'message_stop' },
		]),
		callbacks,
		new AbortController(),
	);

	assert.deepEqual(calls.serverToolCalls, [
		{ id: 'srv_2', name: 'web_search', input: { query: 'tokyo' } },
	]);
	assert.equal(calls.stops[0].stopReason, 'end_turn');
});

test('consumeAnthropicStream: client tool calls keep working alongside server tools', async () => {
	const { calls, callbacks } = recordedCallbacks();
	await consumeAnthropicStream(
		events([
			{
				type: 'content_block_start',
				index: 0,
				content_block: { type: 'tool_use', id: 'call_1', name: 'get_weather', input: {} },
			},
			{
				type: 'content_block_delta',
				index: 0,
				delta: { type: 'input_json_delta', partial_json: '{"city":"beijing"}' },
			},
			{ type: 'content_block_stop', index: 0 },
			{ type: 'message_delta', delta: { stop_reason: 'tool_use' } },
			{ type: 'message_stop' },
		]),
		callbacks,
		new AbortController(),
	);

	assert.deepEqual(calls.toolCalls, [
		{ id: 'call_1', name: 'get_weather', inputJson: '{"city":"beijing"}' },
	]);
	assert.deepEqual(calls.serverToolCalls, []);
	assert.equal(calls.stops[0].stopReason, 'tool_use');
	const content = calls.stops[0].content as Array<Record<string, unknown>>;
	assert.deepEqual(content[0].input, { city: 'beijing' });
});

// ---- Admission guards ----------------------------------------------

test('isOfficialMiniMaxEndpoint: only MiniMax-operated hosts', () => {
	assert.equal(isOfficialMiniMaxEndpoint('https://api.minimaxi.com/anthropic'), true);
	assert.equal(isOfficialMiniMaxEndpoint('https://api.minimax.cn/anthropic'), true);
	assert.equal(isOfficialMiniMaxEndpoint('https://api.minimax.io/anthropic'), true);
	assert.equal(isOfficialMiniMaxEndpoint('https://proxy.example.com/v1'), false);
	// Spoofing vectors rejected by strict hostname equality.
	assert.equal(isOfficialMiniMaxEndpoint('https://api.minimax.io@evil.example/v1'), false);
	assert.equal(isOfficialMiniMaxEndpoint('https://api.minimax.io.evil.example/v1'), false);
	assert.equal(isOfficialMiniMaxEndpoint('https://proxy.example.com/api.minimax.io/v1'), false);
	assert.equal(isOfficialMiniMaxEndpoint('not-a-url'), false);
	assert.equal(isOfficialMiniMaxEndpoint(undefined), false);
});

test('resolveServerTools: attaches for a main-agent request to an official endpoint', () => {
	mockConfig['minimax.serverTools.webSearch'] = true;
	assert.deepEqual(
		resolveServerTools({
			hostRequestKind: 'main-agent',
			modelDef: findModelById('MiniMax-M4'),
			baseUrl: 'https://api.minimaxi.com/anthropic',
		}),
		[SERVER_WEB_SEARCH_TOOL],
	);
});

test('resolveServerTools: every guard can veto', () => {
	const model = findModelById('MiniMax-M4');
	const official = 'https://api.minimaxi.com/anthropic';

	// 1. opt-in setting
	assert.equal(
		resolveServerTools({ hostRequestKind: 'main-agent', modelDef: model, baseUrl: official }),
		undefined,
	);
	mockConfig['minimax.serverTools.webSearch'] = true;

	// 2. third-party proxy
	assert.equal(
		resolveServerTools({
			hostRequestKind: 'main-agent',
			modelDef: model,
			baseUrl: 'https://proxy.example.com/v1',
		}),
		undefined,
	);

	// 3. model without the capability (or no registry entry at all)
	const noServerTools = model
		? { ...model, capabilities: { ...model.capabilities, serverTools: false } }
		: undefined;
	assert.equal(
		resolveServerTools({ hostRequestKind: 'main-agent', modelDef: noServerTools, baseUrl: official }),
		undefined,
	);
	assert.equal(
		resolveServerTools({ hostRequestKind: 'main-agent', modelDef: undefined, baseUrl: official }),
		undefined,
	);

	// 4. background helper flows never pay for a search
	for (const kind of ['todo-tracker', 'settings-resolver', 'terminal-steering', 'background', 'unknown'] as const) {
		assert.equal(
			resolveServerTools({ hostRequestKind: kind, modelDef: model, baseUrl: official }),
			undefined,
			kind,
		);
	}
	assert.equal(
		resolveServerTools({ hostRequestKind: undefined, modelDef: model, baseUrl: official }),
		undefined,
	);
});

test('classifyMiniMaxRequest: server tools are not client tools', () => {
	const messages = [{ role: 'user' as const, content: [{ type: 'text' as const, text: 'hi' }] }];
	const clientTool = { name: 'get_weather', input_schema: { type: 'object' } };

	// A server tool alone must not turn a tool-less request into "background".
	assert.equal(
		classifyMiniMaxRequest({ request: { messages, tools: [SERVER_WEB_SEARCH_TOOL] } }),
		'unknown',
	);
	assert.equal(classifyMiniMaxRequest({ request: { messages, tools: [clientTool] } }), 'background');
	assert.equal(
		classifyMiniMaxRequest({ request: { messages, tools: [clientTool, SERVER_WEB_SEARCH_TOOL] } }),
		'background',
	);
	// `isOnlyTool` still sees exactly one client tool.
	assert.equal(
		classifyMiniMaxRequest({
			request: {
				messages,
				tools: [{ name: 'manage_todo_list', input_schema: { type: 'object' } }, SERVER_WEB_SEARCH_TOOL],
			},
		}),
		'todo-tracker',
	);
});

// ---- pause_turn continuation loop ----------------------------------

interface FakeRound {
	stopReason: string;
	content: MiniMaxContentBlock[];
	usage?: MiniMaxUsage;
	emit?: (callbacks: StreamCallbacks) => void;
}

function fakeStream(rounds: FakeRound[]) {
	const seenMessages: unknown[][] = [];
	const doneInfo: Array<Record<string, number>> = [];
	const client = {
		streamChat: async (...args: unknown[]) => {
			const messages = args[1] as unknown[];
			const callbacks = args[10] as StreamCallbacks;
			const index = seenMessages.length;
			seenMessages.push(JSON.parse(JSON.stringify(messages)));
			const round = rounds[Math.min(index, rounds.length - 1)];
			round.emit?.(callbacks);
			callbacks.onUsage?.(round.usage ?? { input_tokens: 100, output_tokens: 10 });
			callbacks.onMessageStop?.({ stopReason: round.stopReason, content: round.content });
			callbacks.onDone();
		},
	};
	const prepared = {
		client,
		apiKey: 'test-key',
		baseUrl: 'https://api.minimaxi.com/anthropic',
		request: {
			model: 'MiniMax-M4',
			messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
			max_tokens: 100,
			stream: true,
		},
		modelDef: undefined,
		isThinkingModel: false,
		thinkingEffort: 'adaptive',
		totalRequestChars: 400,
		trailingToolResultIds: [],
		cacheDiagnostics: {
			onDone: (info: Record<string, number>) => {
				doneInfo.push(info);
			},
			onUsage: () => {},
			onCancellationTokenRequested: () => {},
		},
		requestKind: 'main-agent',
		segment: {},
		replayMarkerMetadata: {},
	} as unknown as PreparedChatRequest;
	return { prepared, seenMessages, doneInfo };
}

function fakeProgress() {
	const parts: unknown[] = [];
	const progress = {
		report: (part: unknown) => {
			parts.push(part);
		},
	} as unknown as vscode.Progress<vscode.LanguageModelResponsePart>;
	return { progress, parts };
}

const token = { isCancellationRequested: false } as unknown as vscode.CancellationToken;

function textOf(part: unknown): string {
	return part instanceof vscode.LanguageModelTextPart ? part.value : '';
}

function markersOf(parts: unknown[]): vscode.LanguageModelDataPart[] {
	return parts.filter(
		(part): part is vscode.LanguageModelDataPart =>
			part instanceof vscode.LanguageModelDataPart && part.mimeType === REPLAY_MARKER_MIME,
	);
}

test('streamChatCompletion: continues a paused turn and finalises once', async () => {
	const pausedContent: MiniMaxContentBlock[] = [
		{ type: 'thinking', thinking: 'first', signature: 'sig-1' },
		{ type: 'server_tool_use', id: 'srv_1', name: 'web_search', input: { query: 'q' } },
		{ type: 'web_search_tool_result', tool_use_id: 'srv_1', content: [] },
	];
	const { prepared, seenMessages, doneInfo } = fakeStream([
		{
			stopReason: 'pause_turn',
			content: pausedContent,
			usage: { input_tokens: 100, output_tokens: 10 },
			emit: (callbacks) => {
				callbacks.onThinking('first', 'sig-1');
				callbacks.onServerToolUse?.({ id: 'srv_1', name: 'web_search', input: { query: 'q' } });
			},
		},
		{
			stopReason: 'end_turn',
			content: [
				{ type: 'thinking', thinking: 'second', signature: 'sig-2' },
				{ type: 'text', text: 'done' },
			],
			// The continuation prompt carries the search results, so the
			// reported input tokens no longer match `totalRequestChars`.
			usage: { input_tokens: 4000, output_tokens: 20 },
			emit: (callbacks) => {
				callbacks.onThinking('second', 'sig-2');
				callbacks.onContent('done');
			},
		},
	]);
	const { progress, parts } = fakeProgress();
	let charsPerToken = 4;
	const updates: number[] = [];

	await streamChatCompletion({
		prepared,
		progress,
		token,
		initialResponseNotice: 'NOTICE',
		getCharsPerToken: () => charsPerToken,
		setCharsPerToken: (value) => {
			charsPerToken = value;
			updates.push(value);
		},
	});

	// Two requests; the second replays the paused response verbatim.
	assert.equal(seenMessages.length, 2);
	const second = seenMessages[1] as Array<{ role: string; content: unknown }>;
	assert.equal(second.length, 2);
	assert.equal(second[1].role, 'assistant');
	assert.deepEqual(second[1].content, pausedContent);

	// Per-turn finalisation runs exactly once, after the loop, and it
	// sees the thinking from BOTH rounds.
	assert.equal(doneInfo.length, 1);
	assert.equal(doneInfo[0].reasoningTextChars, 'first'.length + 'second'.length);

	const markers = markersOf(parts);
	assert.equal(markers.length, 1);
	const parsed = parseReplayMarkerData(markers[0].data as Uint8Array);
	assert.equal(parsed.valid, true);
	if (parsed.valid) {
		assert.deepEqual(parsed.thinkingBlocks?.map((block) => block.thinking), ['first', 'second']);
	}

	// Only round 0 calibrates chars-per-token.
	assert.equal(updates.length, 1);

	// The initial notice stays ahead of anything we emit ourselves.
	assert.equal(textOf(parts[0]), 'NOTICE');
	assert.ok(parts.some((part) => textOf(part).includes('🔍')));
});

test('streamChatCompletion: reports a truncated turn when the continuation cap is hit', async () => {
	const { prepared, seenMessages, doneInfo } = fakeStream([
		{
			stopReason: 'pause_turn',
			content: [{ type: 'text', text: 'partial' }],
			emit: (callbacks) => callbacks.onContent('partial'),
		},
	]);
	const { progress, parts } = fakeProgress();

	await streamChatCompletion({
		prepared,
		progress,
		token,
		getCharsPerToken: () => 4,
		setCharsPerToken: () => {},
	});

	// 1 initial request + MAX_PAUSE_TURN_CONTINUATIONS continuations.
	assert.equal(seenMessages.length, 5);
	assert.ok(parts.some((part) => textOf(part).includes('⚠️')));
	assert.equal(doneInfo.length, 1);
});

test('streamChatCompletion: a pause_turn with no content is reported, not continued', async () => {
	const { prepared, seenMessages } = fakeStream([{ stopReason: 'pause_turn', content: [] }]);
	const { progress, parts } = fakeProgress();

	await streamChatCompletion({
		prepared,
		progress,
		token,
		getCharsPerToken: () => 4,
		setCharsPerToken: () => {},
	});

	assert.equal(seenMessages.length, 1);
	assert.ok(parts.some((part) => textOf(part).includes('⚠️')));
});
