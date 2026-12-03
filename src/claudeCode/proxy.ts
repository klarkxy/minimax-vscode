import * as http from 'node:http';
import * as https from 'node:https';

/**
 * Local Anthropic-compatible router for Claude Code.
 *
 * Claude Code is pointed at this server via `ANTHROPIC_BASE_URL`. Every
 * request whose JSON body names a MiniMax model (e.g. the
 * `ANTHROPIC_DEFAULT_HAIKU_MODEL=MiniMax-M3` override) is forwarded to
 * the MiniMax Anthropic-compatible endpoint with the extension's API
 * key; everything else is passed through byte-for-byte to the real
 * Anthropic API with the caller's own credentials (API key or
 * subscription OAuth token), so the non-overridden models keep working
 * exactly as before.
 *
 * The port is reachable by every process on the machine, including other
 * people's sessions on a shared server. With `secret` set, only requests
 * under `/<secret>/…` are served (Claude Code is given the secret as part
 * of `ANTHROPIC_BASE_URL`); anything else is refused, so nobody else can
 * spend the MiniMax key or have their traffic routed by accident.
 *
 * Pure Node — no `vscode` import — so it can be unit-tested and run
 * standalone.
 */

/** Path answered by the proxy itself; used to detect an instance owned
 *  by another VS Code window before trying to bind the same port. */
export const PROXY_HEALTH_PATH = '/__minimax/health';
export const PROXY_ID = 'minimax-claude-code-proxy';

/** What the health endpoint reports about the process serving the port. */
export interface ProxyHealth {
	pid: number;
	/** Identifies the key pool / settings store the proxy serves from;
	 *  absent on proxies from builds that predate it. */
	scope?: string;
}

export interface MiniMaxTarget {
	apiKey: string;
	/** Anthropic-compatible base, e.g. `https://api.minimax.io/anthropic`. */
	baseUrl: string;
}

export interface ProxyLogger {
	info(message: string): void;
	warn(message: string, error?: unknown): void;
}

export interface ClaudeCodeProxyOptions {
	port: number;
	host?: string;
	/** Where non-MiniMax traffic goes, e.g. `https://api.anthropic.com`.
	 *  Resolved per request, like the MiniMax target. */
	resolvePassthrough: () => string;
	/** Resolved per request so key / region switches apply immediately. */
	resolveMiniMax: () => Promise<MiniMaxTarget | undefined>;
	/** Reported by the health endpoint; see `ProxyHealth.scope`. Must not
	 *  reveal `secret`. */
	scope?: () => string;
	/** Path prefix every proxied request must carry; see the module doc. */
	secret?: string;
	/** Message returned for a request without the secret. */
	forbiddenMessage?: string;
	/** Message returned to Claude Code when no MiniMax key is configured. */
	missingKeyMessage?: string;
	isMiniMaxModel?: (model: string) => boolean;
	/** Whether an upstream MiniMax model id always thinks — i.e. rejects
	 *  `thinking: { type: "disabled" }` with HTTP 400 (M4 / M3.1-Flash).
	 *  Supplied by the bridge so this module stays free of a `vscode`
	 *  import; when omitted the body is forwarded unchanged. */
	resolveForcedThinking?: (apiModelId: string) => boolean;
	logger?: ProxyLogger;
}

export interface RunningProxy {
	readonly port: number;
	readonly url: string;
	close(): Promise<void>;
}

export function isMiniMaxModelId(model: string): boolean {
	return /^minimax/i.test(model.trim());
}

/**
 * MiniMax picker aliases that share an upstream `apiModelId` and need
 * an extra request field (currently only `service_tier`) to be sent
 * to the gateway. Used to keep Claude Code's
 * `ANTHROPIC_DEFAULT_HAIKU_MODEL=MiniMax-M3-Priority` actually landing
 * on the priority tier: the proxy rewrites the picker alias back to
 * the shared upstream ID and injects the missing field.
 */
export const MINIMAX_ALIAS_OVERRIDES: Readonly<Record<string, { apiModelId: string; extra: Record<string, unknown> }>> = {
	'MiniMax-M3-Priority': { apiModelId: 'MiniMax-M3', extra: { service_tier: 'priority' } },
	// Retired preview id, kept working for hand-set Claude Code envs.
	'MiniMax-M3.1-Flash-Preview': { apiModelId: 'MiniMax-M3.1-Flash', extra: {} },
	// Retired upstream on 2026-11-18. The settings migration cannot reach
	// hand-set env vars, `claudeCode.environmentVariables` entries or
	// sessions that were already running, so the proxy routes them where
	// M Plan routes them server-side.
	'MiniMax-M2.7': { apiModelId: 'MiniMax-M3.1-Flash', extra: {} },
	'MiniMax-M2.7-highspeed': { apiModelId: 'MiniMax-M3.1-Flash', extra: {} },
};

/** Rewrite a Claude Code model id back to the upstream id + merge the
 *  required `extra` fields. Returns the body unchanged if no override
 *  matches. Mutates `body` in place. */
export function applyAliasOverride(body: Record<string, unknown>, model: string): void {
	const override = MINIMAX_ALIAS_OVERRIDES[model];
	if (!override) {
		return;
	}
	body.model = override.apiModelId;
	for (const [key, value] of Object.entries(override.extra)) {
		if (body[key] === undefined) {
			body[key] = value;
		}
	}
}

/**
 * Normalise a routed request body for a model that always thinks.
 *
 * M4 and M3.1-Flash answer `thinking: { type: "disabled" }` (and any
 * `budget_tokens` shape) with HTTP 400, and the Anthropic contract
 * requires `temperature: 1` with no `top_p` while thinking is on.
 * Claude Code sends its own thinking / sampling fields, so we apply the
 * same normalisation `provider/request.ts` applies to Copilot Chat
 * requests. Mutates `body` in place.
 */
export function normalizeForcedThinkingBody(body: Record<string, unknown>): void {
	const thinking = body.thinking;
	if (thinking !== undefined) {
		const type = typeof thinking === 'object' && thinking !== null
			? (thinking as { type?: unknown }).type
			: undefined;
		if (type !== 'adaptive') {
			body.thinking = { type: 'adaptive' };
		}
	}
	if (body.temperature !== undefined && body.temperature !== 1) {
		body.temperature = 1;
	}
	if (body.top_p !== undefined) {
		delete body.top_p;
	}
}

/** RFC 7230 hop-by-hop headers plus the ones we recompute. */
const HOP_BY_HOP = new Set([
	'connection',
	'keep-alive',
	'proxy-authenticate',
	'proxy-authorization',
	'proxy-connection',
	'te',
	'trailer',
	'transfer-encoding',
	'upgrade',
	'host',
	'content-length',
]);

/** Caller credentials / Anthropic-only headers that must never reach MiniMax. */
const STRIP_FOR_MINIMAX = new Set(['authorization', 'x-api-key', 'cookie', 'anthropic-beta']);

export function joinUrl(base: string, pathAndQuery: string): URL {
	return new URL(base.replace(/\/+$/, '') + pathAndQuery);
}

function filterHeaders(
	headers: http.IncomingHttpHeaders,
	extraStrip?: Set<string>,
): http.OutgoingHttpHeaders {
	const out: http.OutgoingHttpHeaders = {};
	for (const [name, value] of Object.entries(headers)) {
		const lower = name.toLowerCase();
		if (value === undefined || HOP_BY_HOP.has(lower) || extraStrip?.has(lower)) {
			continue;
		}
		out[lower] = value;
	}
	return out;
}

function readBody(req: http.IncomingMessage): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		req.on('data', (chunk: Buffer) => chunks.push(chunk));
		req.on('end', () => resolve(Buffer.concat(chunks)));
		req.on('error', reject);
	});
}

/** Extract `model` from a JSON request body; `undefined` for anything else. */
export function extractModel(body: Buffer): string | undefined {
	if (body.length === 0) {
		return undefined;
	}
	try {
		const parsed = JSON.parse(body.toString('utf8')) as { model?: unknown };
		return typeof parsed?.model === 'string' ? parsed.model : undefined;
	} catch {
		return undefined;
	}
}

/** `pathAndQuery` with the `/<secret>` prefix removed, or `undefined`
 *  when it does not carry it. */
export function stripSecret(pathAndQuery: string, secret: string): string | undefined {
	const prefix = `/${secret}`;
	if (!pathAndQuery.startsWith(prefix)) {
		return undefined;
	}
	const rest = pathAndQuery.slice(prefix.length);
	if (rest === '' || rest.startsWith('?')) {
		return `/${rest}`;
	}
	return rest.startsWith('/') ? rest : undefined;
}

function sendError(res: http.ServerResponse, status: number, type: string, message: string): void {
	if (res.headersSent) {
		res.destroy();
		return;
	}
	const payload = JSON.stringify({ type: 'error', error: { type, message } });
	res.writeHead(status, {
		'content-type': 'application/json',
		'content-length': Buffer.byteLength(payload),
	});
	res.end(payload);
}

function forward(
	req: http.IncomingMessage,
	res: http.ServerResponse,
	target: URL,
	headers: http.OutgoingHttpHeaders,
	body: Buffer,
	logger: ProxyLogger | undefined,
): void {
	const transport = target.protocol === 'http:' ? http : https;
	if (body.length > 0) {
		headers['content-length'] = body.length;
	}
	const upstream = transport.request(
		target,
		{ method: req.method, headers },
		(upRes) => {
			res.writeHead(upRes.statusCode ?? 502, filterHeaders(upRes.headers));
			upRes.pipe(res);
		},
	);
	upstream.on('error', (error) => {
		logger?.warn(`[ClaudeCode] Upstream ${target.host} failed`, error);
		sendError(res, 502, 'api_error', `MiniMax Claude Code proxy: upstream ${target.host} unreachable (${error.message})`);
	});
	// Claude Code aborts streams on Esc / cancel — propagate so the
	// upstream generation stops instead of running to completion.
	res.on('close', () => {
		if (!res.writableFinished) {
			upstream.destroy();
		}
	});
	upstream.end(body);
}

export function createProxyHandler(
	options: ClaudeCodeProxyOptions,
): (req: http.IncomingMessage, res: http.ServerResponse) => Promise<void> {
	const isMiniMax = options.isMiniMaxModel ?? isMiniMaxModelId;
	const logger = options.logger;

	return async (req, res) => {
		const rawPath = req.url ?? '/';
		if (req.method === 'GET' && rawPath.split('?')[0] === PROXY_HEALTH_PATH) {
			const payload = JSON.stringify({ id: PROXY_ID, pid: process.pid, scope: options.scope?.() });
			res.writeHead(200, { 'content-type': 'application/json' });
			res.end(payload);
			return;
		}

		const pathAndQuery = options.secret ? stripSecret(rawPath, options.secret) : rawPath;
		if (pathAndQuery === undefined) {
			logger?.warn(`[ClaudeCode] Refused ${req.method} ${rawPath.split('?')[0]}: missing proxy secret`);
			req.resume();
			sendError(
				res,
				403,
				'permission_error',
				options.forbiddenMessage ?? 'This MiniMax routing proxy belongs to another VS Code session.',
			);
			return;
		}

		let body: Buffer;
		try {
			body = await readBody(req);
		} catch (error) {
			logger?.warn('[ClaudeCode] Failed to read request body', error);
			sendError(res, 400, 'invalid_request_error', 'Failed to read request body');
			return;
		}

		const model = extractModel(body);
		if (model && isMiniMax(model)) {
			let target: MiniMaxTarget | undefined;
			try {
				target = await options.resolveMiniMax();
			} catch (error) {
				logger?.warn('[ClaudeCode] Failed to resolve MiniMax key', error);
			}
			if (!target) {
				sendError(
					res,
					401,
					'authentication_error',
					options.missingKeyMessage ?? 'MiniMax API key is not configured.',
				);
				return;
			}
			const headers = filterHeaders(req.headers, STRIP_FOR_MINIMAX);
			headers['x-api-key'] = target.apiKey;
			// MiniMax picker aliases (e.g. `MiniMax-M3-Priority`) share an
			// upstream `apiModelId` and need `service_tier: "priority"` to
			// land on the priority tier. Rewriting the body here keeps
			// Claude Code's `ANTHROPIC_DEFAULT_HAIKU_MODEL` setting usable
			// without a second registry-aware path.
			let upstreamModel = model;
			if (body.length > 0) {
				try {
					const parsed = JSON.parse(body.toString('utf8')) as Record<string, unknown>;
					applyAliasOverride(parsed, model);
					upstreamModel = typeof parsed.model === 'string' ? parsed.model : model;
					// M4 / M3.1-Flash reject `thinking: { type: "disabled" }` and
					// require `temperature: 1` without `top_p`; Claude Code does
					// not know that, so normalise here.
					if (options.resolveForcedThinking?.(upstreamModel) === true) {
						normalizeForcedThinkingBody(parsed);
					}
					body = Buffer.from(JSON.stringify(parsed), 'utf8');
				} catch {
					// extractModel already validated JSON above; this is
					// belt-and-braces, ignore.
				}
			}
			logger?.info(`[ClaudeCode] ${req.method} ${pathAndQuery} model=${model} → MiniMax as ${upstreamModel}`);
			forward(req, res, joinUrl(target.baseUrl, pathAndQuery), headers, body, logger);
			return;
		}

		forward(
			req,
			res,
			joinUrl(options.resolvePassthrough(), pathAndQuery),
			filterHeaders(req.headers),
			body,
			logger,
		);
	};
}

/** Bind the proxy. Rejects with the raw `listen` error (e.g. `EADDRINUSE`). */
export function startProxy(options: ClaudeCodeProxyOptions): Promise<RunningProxy> {
	const host = options.host ?? '127.0.0.1';
	const handler = createProxyHandler(options);
	const server = http.createServer((req, res) => {
		void handler(req, res).catch((error) => {
			options.logger?.warn('[ClaudeCode] Proxy handler crashed', error);
			sendError(res, 500, 'api_error', 'MiniMax Claude Code proxy internal error');
		});
	});
	return new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(options.port, host, () => {
			server.off('error', reject);
			const address = server.address();
			const port = typeof address === 'object' && address ? address.port : options.port;
			resolve({
				port,
				url: `http://${host}:${port}`,
				close: () =>
					new Promise<void>((done) => {
						server.close(() => done());
						server.closeAllConnections();
					}),
			});
		});
	});
}

/** Identity of the MiniMax proxy serving `port` (possibly another window's),
 *  or `undefined` when nothing, or something else, answers there. */
export function probeExistingProxy(
	port: number,
	host = '127.0.0.1',
	timeoutMs = 1500,
): Promise<ProxyHealth | undefined> {
	return new Promise((resolve) => {
		const req = http.get({ host, port, path: PROXY_HEALTH_PATH, timeout: timeoutMs }, (res) => {
			const chunks: Buffer[] = [];
			res.on('data', (c: Buffer) => chunks.push(c));
			res.on('end', () => {
				try {
					const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
						id?: string;
						pid?: unknown;
						scope?: unknown;
					};
					if (body.id !== PROXY_ID) {
						resolve(undefined);
						return;
					}
					resolve({
						pid: typeof body.pid === 'number' ? body.pid : 0,
						scope: typeof body.scope === 'string' ? body.scope : undefined,
					});
				} catch {
					resolve(undefined);
				}
			});
		});
		req.on('timeout', () => req.destroy());
		req.on('error', () => resolve(undefined));
	});
}
