// Tests for MiniMax server tools (`web_search`):
//   - the declaration is appended after the client tools and never takes
//     the `cache_control` breakpoint
//   - the stream consumer surfaces `server_tool_use`, keeps
//     `web_search_tool_result` verbatim, and reports `pause_turn`
//   - the feature is opt-in through `minimax.serverTools.webSearch`

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { SERVER_WEB_SEARCH_TOOL } from '../src/consts.js';
import { getServerWebSearchEnabled } from '../src/config.js';
import {
	consumeAnthropicStream,
	isServerToolEntry,
	MiniMaxClient,
} from '../src/client/core.js';
import { prepareRequestTools } from '../src/provider/tools/request.js';
import type {
	MiniMaxRequestTool,
	MiniMaxStreamEvent,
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
