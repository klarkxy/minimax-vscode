/**
 * Shared types for the MiniMax Copilot extension.
 *
 * The extension talks to the MiniMax Anthropic-compatible endpoint
 * (`https://api.minimaxi.com/anthropic` or `https://api.minimax.io/anthropic`).
 * We deliberately mirror the Anthropic Messages API shape here so that
 * `request`/`stream` modules can be written against a stable contract without
 * leaking the SDK types into every consumer.
 */

// ---- Content blocks (Anthropic Messages API style) ----

export type MiniMaxTextBlock = {
	type: 'text';
	text: string;
};

export type MiniMaxImageBlock = {
	type: 'image';
	source:
		| { type: 'base64'; media_type: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp'; data: string }
		| { type: 'url'; url: string };
};

/**
 * Video block. M4 / M3 / M3.1-Flash only (text-only models silently
 * drop the part with a warning).
 * The `source` mirrors `MiniMaxImageBlock` plus a third form
 * (`mm_file`) for Files-API references, per the MiniMax docs:
 *   - `base64` for inline uploads ≤ 50 MB
 *   - `url` for hosted videos (must be ≤ 50 MB by default)
 *   - `mm_file` for files uploaded via the Files API (≤ 512 MB)
 *     — the request body stays small, the API streams the file by id.
 */
export type MiniMaxVideoBlock = {
	type: 'video';
	source:
		| { type: 'base64'; media_type: 'video/mp4' | 'video/avi' | 'video/quicktime' | 'video/x-matroska'; data: string }
		| { type: 'url'; url: string }
		| { type: 'mm_file'; file_id: string };
};

export type MiniMaxToolUseBlock = {
	type: 'tool_use';
	id: string;
	name: string;
	input: Record<string, unknown>;
};

export type MiniMaxToolResultBlock = {
	type: 'tool_result';
	tool_use_id: string;
	content: string | MiniMaxContentBlock[];
	is_error?: boolean;
};

export type MiniMaxThinkingBlock = {
	type: 'thinking';
	thinking: string;
	signature?: string;
};

export type MiniMaxContentBlock =
	| MiniMaxTextBlock
	| MiniMaxImageBlock
	| MiniMaxVideoBlock
	| MiniMaxToolUseBlock
	| MiniMaxToolResultBlock
	| MiniMaxThinkingBlock;

// ---- Messages ----

export interface MiniMaxUserMessage {
	role: 'user';
	content: string | MiniMaxContentBlock[];
}

export interface MiniMaxAssistantMessage {
	role: 'assistant';
	content: MiniMaxContentBlock[];
}

export type MiniMaxMessage = MiniMaxUserMessage | MiniMaxAssistantMessage;

/**
 * Result of `convertMessages`: an Anthropic-style `messages` array
 * plus the extracted `system` prompt. Lives in `types.ts` so
 * downstream callers (request layer, debug dumper) can import it
 * without dragging in the converter's `vscode` dependencies.
 */
export interface ConvertedConversation {
	messages: MiniMaxMessage[];
	systemPrompt?: string;
}

// ---- Tools ----

export interface MiniMaxTool {
	name: string;
	description?: string;
	input_schema: Record<string, unknown>;
}

/**
 * Server tool declaration (MiniMax "Server Tools", currently Beta).
 * Unlike a client tool it carries a versioned `type` instead of an
 * `input_schema`, and MiniMax executes it on the server inside the
 * same request — no `tool_use` / `tool_result` round-trip.
 *
 * Docs: https://platform.minimax.io/docs/guides/server-tools
 */
export interface MiniMaxServerTool {
	type: 'web_search_20250305';
	name: 'web_search';
}

export type MiniMaxRequestTool = MiniMaxTool | MiniMaxServerTool;

/**
 * Server tools are declared by a versioned `type` and carry no
 * `input_schema`; client tools never carry a `type`. The string `type`
 * is therefore the discriminator.
 */
export function isServerToolEntry(tool: unknown): tool is MiniMaxServerTool {
	return (
		!!tool &&
		typeof tool === 'object' &&
		typeof (tool as { type?: unknown }).type === 'string'
	);
}

/** Content block we do not model explicitly (e.g. `server_tool_use`,
 *  `web_search_tool_result`). Kept verbatim so a `pause_turn`
 *  continuation can append the assistant content exactly as the
 *  upstream returned it. */
export type MiniMaxRawBlock = { type: string } & Record<string, unknown>;

// ---- Request params ----

export type MiniMaxRequest = {
	model: string;
	messages: MiniMaxMessage[];
	max_tokens: number;
	system?: string;
	stream: boolean;
	temperature?: number;
	top_p?: number;
	tools?: MiniMaxRequestTool[];
	tool_choice?: { type: 'auto' | 'any' | 'tool'; name?: string };
	thinking?: {
		type: 'adaptive' | 'disabled';
	};
};

// ---- Usage ----

export interface MiniMaxUsage {
	input_tokens: number;
	output_tokens: number;
	cache_creation_input_tokens?: number;
	cache_read_input_tokens?: number;
}

// ---- Stream events (subset of Anthropic MessageStreamEvent we consume) ----

export type MiniMaxStreamEvent =
	| { type: 'message_start'; message?: { usage?: MiniMaxUsage; id?: string; model?: string } }
	| {
			type: 'content_block_start';
			index: number;
			content_block:
				| MiniMaxTextBlock
				| MiniMaxToolUseBlock
				| MiniMaxThinkingBlock
				| MiniMaxRawBlock;
	  }
	| {
			type: 'content_block_delta';
			index: number;
			delta:
				| { type: 'text_delta'; text: string }
				| { type: 'input_json_delta'; partial_json: string }
				| { type: 'thinking_delta'; thinking: string }
				| { type: 'signature_delta'; signature: string };
	  }
	| { type: 'content_block_stop'; index: number }
	| { type: 'message_delta'; delta: { stop_reason?: string; stop_sequence?: string }; usage?: { output_tokens?: number } }
	| { type: 'message_stop' }
	| { type: 'ping' };

// ---- Stream callbacks ----

export interface StreamCallbacks {
	onContent: (content: string) => void;
	onThinking: (text: string, signature?: string) => void;
	onToolCall: (toolCall: { id: string; name: string; inputJson: string }) => void;
	onError: (error: Error) => void;
	onDone: () => void;
	onUsage?: (usage: MiniMaxUsage) => void;
	/**
	 * A server tool (`web_search`) the model invoked on MiniMax's side.
	 * Purely informational — the result block that follows is already
	 * part of the same response and needs no client round-trip.
	 */
	onServerToolUse?: (call: { id: string; name: string; input: Record<string, unknown> }) => void;
	/**
	 * Fired once per response, just before `onDone`, with the stop
	 * reason and the full assistant content. `pause_turn` means the
	 * model hit the server-tool round limit without a final answer;
	 * the caller must append `content` as an assistant message and
	 * request again to let the turn finish.
	 */
	onMessageStop?: (info: { stopReason?: string; content: MiniMaxContentBlock[] }) => void;
}

// ---- Model definitions ----

/**
 * Cost per million tokens, in the API account's billing currency.
 *
 * - `CNY` for `platform.minimaxi.com` (China) — scraped from
 *   https://platform.minimaxi.com/docs/pricing/overview
 * - `USD` for `platform.minimax.io` (global) — scraped from
 *   https://platform.minimax.io/docs/pricing/overview
 *
 * The UI picks the table based on the user's `minimax.apiBaseUrl` and
 * `vscode.env.language`; `null` means the price was not published in
 * the source we scraped and renders as "see official".
 */
export interface ModelPricing {
	input: number | null;
	output: number | null;
	cacheRead: number | null;
	cacheWrite: number | null;
	currency: 'CNY' | 'USD';
	note?: string;
}

export type PriceCategory = 'low' | 'medium' | 'high' | 'very_high';

/** `output_config.effort` levels accepted by MiniMax-M4 and MiniMax-M3.1-Flash. */
export const REASONING_EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type ReasoningEffort = (typeof REASONING_EFFORT_LEVELS)[number];
/** Upstream default when `output_config.effort` is omitted. */
export const DEFAULT_REASONING_EFFORT: ReasoningEffort = 'max';

/**
 * How the `thinking` on/off switch behaves for a model.
 *
 * - `none` — the gateway has no typed `thinking` field for this model
 *   family, so no `thinking` block is sent at all.
 * - `always-on` — thinking cannot be turned off; sending
 *   `{ type: "disabled" }` returns HTTP 400 (M4 / M3.1-Flash).
 * - `switchable` — the picker offers the on/off dropdown and the
 *   request honours `disabled` (M3, DeepSeek V4.1 Flash).
 */
export type ThinkingToggleMode = 'none' | 'always-on' | 'switchable';

/** How thinking depth is tuned: `effort` sends `output_config.effort`. */
export type ThinkingDepthMode = 'none' | 'effort';

/**
 * Thinking capability of a model, as two independent modes. They are
 * deliberately NOT booleans: a model can be switchable *and* expose an
 * effort scale (DeepSeek V4.1 Flash), so the picker schema, the request
 * body and the sampling guard are all driven by these two fields rather
 * than by the order of `if` branches over boolean combinations.
 */
export interface ModelThinking {
	toggleMode: ThinkingToggleMode;
	depthMode: ThinkingDepthMode;
}

export interface ModelDefinition {
	id: string;
	/**
	 * The model ID sent in the request body. When `apiModelId` is set,
	 * the API receives this value instead of `id` (which is the VS Code
	 * picker ID). Used for model variants like `MiniMax-M3-Priority`
	 * that share the same upstream model with a modified request body
	 * (e.g. `service_tier: "priority"`). When absent, `id` is used as
	 * the API model ID (the default for all current models).
	 */
	apiModelId?: string;
	name: string;
	family: string;
	version: string;
	detail: string;
	/**
	 * Advertised context length. This is the only number MiniMax
	 * publishes on its model overview page; we don't try to split it
	 * into separate "input" / "output" caps because the docs don't
	 * publish those splits either.
	 */
	contextLength: number;
	/**
	 * Display hint for VS Code's model picker, copied from
	 * `contextLength`. Kept as a separate field because
	 * `vscode.LanguageModelChatInformation` requires both
	 * `maxInputTokens` and `maxOutputTokens` on the chat info object.
	 *
	 * We deliberately do NOT treat this as a provider-enforced cap.
	 * `provider/request.ts` passes the user-configured value (or 0 for
	 * "let the model decide") straight to the API, and any 400 from the
	 * upstream is surfaced as-is. The official Anthropic-compatible
	 * surface does not publish per-model `max_tokens` ceilings — we
	 * previously hardcoded 512K for M3 and 128K for M2.7, but those
	 * numbers came from us, not MiniMax, and ended up contradicting the
	 * docs.
	 */
	maxInputTokens: number;
	/** Display hint for VS Code's model picker. Same caveat as above. */
	maxOutputTokens: number;
	capabilities: {
		toolCalling: boolean | number;
		imageInput?: boolean;
		videoInput?: boolean;
		thinking: boolean;
		/**
		 * Whether MiniMax's server tools (`web_search`) may be declared
		 * on requests for this model. Verified per model against the live
		 * endpoint; a model without this flag never receives a server
		 * tool, even when `minimax.serverTools.webSearch` is on.
		 */
		serverTools?: boolean;
	};
	thinking: ModelThinking;
	/**
	 * Claude Code routing: the id does not start with `MiniMax-`, so the
	 * proxy must not claim it by default — the request may be aimed at
	 * someone else's Anthropic-compatible API (DeepSeek's own id is
	 * `deepseek-flash`). It is routed to MiniMax only when the user
	 * explicitly picked it as a routed tier model.
	 */
	routedWhenConfigured?: boolean;
	pricing: ModelPricing;
	/**
	 * Rough price tier for the VS Code model picker's cost column.
	 * Copilot Chat uses this to categorise models (e.g. 'low', 'medium').
	 */
	priceCategory?: PriceCategory;
	/**
	 * Optional per-model sampling overrides. When set, the values are
	 * passed to the API as-is. The Anthropic `thinking: { type:
	 * "adaptive" }` constraint still wins over these: when thinking is
	 * `adaptive` we force `temperature: 1` and drop `top_p` regardless
	 * of what's configured here. With `thinking: { type: "disabled" }`
	 * (or no thinking field at all) the configured values are sent.
	 */
	sampling?: {
		temperature?: number;
		topP?: number;
		topK?: number;
		frequencyPenalty?: number;
	};
	/**
	 * Escape hatch for MiniMax-specific or Anthropic-specific request
	 * body fields that don't have a first-class config knob. Keys are
	 * merged into the request body verbatim (after the standard fields).
	 * Known safe keys: `stop_sequences`, `service_tier`, `metadata`.
	 * Unknown keys are forwarded unchanged.
	 */
	extra?: Record<string, unknown>;
	/**
	 * Optional list of `extra` keys the registry manages and that must
	 * not be overridden by `minimax.experimental.modelDefPresets`. The
	 * request layer shallow-merges user presets on top of registry
	 * defaults, so without this hint a user who set any preset entry
	 * for the picker ID would silently lose registry-managed keys
	 * (notably `service_tier: "priority"` for the M3-Priority
	 * variant). Keys listed here always come from the registry's own
	 * `extra` regardless of what the user presets say.
	 */
	extraReserved?: readonly string[];
}
