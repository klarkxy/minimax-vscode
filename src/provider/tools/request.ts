import * as vscode from 'vscode';
import { t } from '../../i18n';
import type { MiniMaxMessage, MiniMaxRequestTool, MiniMaxServerTool } from '../../types';
import { convertTools } from '../convert';
import { DEEPSEEK_TOOLS_LIMIT } from './consts';

export function prepareRequestTools(
	toolCallingCapability: boolean | number | undefined,
	options: vscode.ProvideLanguageModelChatResponseOptions,
	terminalGuidance?: string,
	serverTools?: readonly MiniMaxServerTool[],
): MiniMaxRequestTool[] | undefined {
	if (!toolCallingCapability) {
		// No tool calling at all (model without the capability, or an id
		// that is not in the registry because of a `modelIdOverrides`
		// remap): drop the client tools *and* the server tools rather
		// than shipping a request the upstream will reject.
		return undefined;
	}
	const tools = convertTools(options.tools, terminalGuidance);
	const toolLimit = getToolCallingLimit(toolCallingCapability);
	const toolsCount = tools?.length ?? 0;
	if (toolsCount > toolLimit) {
		throw new Error(t('request.toolsLimitExceeded', toolLimit, toolsCount));
	}
	// Server tools are appended after the client tools: they are executed
	// upstream, so they neither count against the client-tool limit nor
	// take the `cache_control` breakpoint (see `isServerToolEntry` in
	// `types.ts`).
	const combined: MiniMaxRequestTool[] = [...(tools ?? []), ...(serverTools ?? [])];
	return combined.length > 0 ? combined : undefined;
}

export function collectTrailingToolResultIds(
	messages: readonly MiniMaxMessage[],
): string[] {
	// Anthropic's protocol embeds tool_result blocks inside user messages,
	// not as standalone `role: 'tool'` messages. We walk from the tail to
	// find contiguous trailing tool_result blocks.
	const trailingToolResultIds: string[] = [];
	let done = false;
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		const message = messages[index];
		const content = message.content;
		if (typeof content === 'string') {
			if (content.length === 0 && trailingToolResultIds.length === 0) {
				continue;
			}
			break;
		}
		for (let blockIndex = content.length - 1; blockIndex >= 0; blockIndex -= 1) {
			const block = content[blockIndex];
			if (block.type === 'tool_result' && block.tool_use_id) {
				trailingToolResultIds.push(block.tool_use_id);
			} else {
				done = true;
				break;
			}
		}
		if (done) {
			break;
		}
	}
	return trailingToolResultIds.reverse();
}

function getToolCallingLimit(toolCallingCapability: boolean | number | undefined): number {
	return typeof toolCallingCapability === 'number' ? toolCallingCapability : DEEPSEEK_TOOLS_LIMIT;
}
