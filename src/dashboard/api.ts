// Platform coding-plan API client.
//
// Endpoints are reverse-engineered from the official platform UI
// (mirrors the behaviour of `minimax-status`). The chat API key works
// as a Bearer token for these admin endpoints — same key, separate
// scope. The client intentionally does NOT throw on transport
// failures: callers expect a discriminated result so the dashboard
// can degrade gracefully when the user is offline / the key is
// unconfigured / the platform is rate-limiting us.

import type { PlanModelInfo, PlanUsage } from './types';

export type PlanApiResult =
	| { ok: true; usage: PlanUsage }
	| { ok: false; reason: 'unconfigured' | 'unsupported' | 'error'; error?: string };

const HOSTS = {
	china: 'https://www.minimaxi.com',
	global: 'https://www.minimax.io',
} as const;

/** The Referer header value sent to the platform's `coding_plan/remains`
 *  endpoint for each region. The previous implementation hard-coded
 *  the China Referer unconditionally, which leaked the default region
 *  into the request even when the user was on the global endpoint.
 *  The header is not documented as required by either platform, but
 *  it mirrors what the platform UI sends and keeps the request
 *  pattern stable for users with a corporate proxy that filters
 *  Referer mismatches. */
const REFERER_BY_HOST: Record<'china' | 'global', string> = {
	china: 'https://platform.minimaxi.com/',
	global: 'https://platform.minimax.io/',
};

/** `current_weekly_status` values returned by the platform's
 *  `coding_plan/remains` endpoint. The platform surfaces this field
 *  as an integer status code; we only act on the "weekly quota is
 *  explicitly unlimited" bit. Other statuses (`Active`,
 *  `Exhausted`, `Expired`, …) are inferred from the absence of the
 *  unlimited bit AND the absence of weekly count fields, so we don't
 *  enumerate them here — see `parsePlanUsage`. */
const WeeklyStatus = {
	/** The platform tells us the weekly quota is unlimited. */
	Unlimited: 3,
} as const;

export interface PlanApiOptions {
	apiKey: string;
	/** `china` resolves to `minimaxi.com`, `global` to `minimax.io`.
	 *  `null` means "the user is on a third-party proxy" — we have
	 *  no MiniMax endpoint to call, so `fetchPlanUsage` short-circuits
	 *  to `{ ok: false, reason: 'unsupported' }` WITHOUT sending the
	 *  API key anywhere. This is the credential-leak guard. */
	host?: 'china' | 'global' | null;
	/** 8s in-process cache; callers can pre-warm by passing a fresh value. */
	cache?: Map<string, { value: PlanUsage; expiresAt: number }>;
	cacheTtlMs?: number;
	/** Fetch implementation, injectable for tests. */
	fetchImpl?: typeof fetch;
	/** Aborts the request. */
	signal?: AbortSignal;
}

const DEFAULT_TTL_MS = 5 * 60_000;

export async function fetchPlanUsage(
	options: PlanApiOptions,
): Promise<PlanApiResult> {
	if (!options.apiKey) {
		return { ok: false, reason: 'unconfigured' };
	}
	// Third-party proxy: never send the API key to MiniMax's official
	// endpoints, regardless of which proxy URL the user configured.
	// This is the close point for the credential-leak finding from
	// Codex's adversarial review (see LRN-20260611-005).
	if (options.host === null) {
		return { ok: false, reason: 'unsupported' };
	}
	const host = options.host ?? 'china';
	const cacheKey = `plan:${host}`;
	const cache = options.cache;
	const ttl = options.cacheTtlMs ?? DEFAULT_TTL_MS;
	if (cache) {
		const hit = cache.get(cacheKey);
		if (hit && hit.expiresAt > Date.now()) {
			return { ok: true, usage: hit.value };
		}
	}

	const url = `${HOSTS[host]}/v1/api/openplatform/coding_plan/remains`;
	const fetchImpl = options.fetchImpl ?? globalThis.fetch;
	if (!fetchImpl) {
		return { ok: false, reason: 'error', error: 'fetch is not available' };
	}

	let response: Response;
	try {
		response = await fetchImpl(url, {
			method: 'GET',
			headers: {
				Authorization: `Bearer ${options.apiKey}`,
				Referer: REFERER_BY_HOST[host],
				Accept: 'application/json',
			},
			signal: options.signal,
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		return { ok: false, reason: 'error', error: message };
	}

	if (response.status === 401 || response.status === 403) {
		return { ok: false, reason: 'error', error: 'invalid token' };
	}
	if (!response.ok) {
		return {
			ok: false,
			reason: 'error',
			error: `HTTP ${response.status}`,
		};
	}

	let payload: unknown;
	try {
		payload = await response.json();
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		return { ok: false, reason: 'error', error: `malformed response: ${message}` };
	}

	const usage = parsePlanUsage(payload);
	if (!usage) {
		return { ok: false, reason: 'unsupported' };
	}
	if (cache) {
		cache.set(cacheKey, { value: usage, expiresAt: Date.now() + ttl });
	}
	return { ok: true, usage };
}

/** `true` when a `model_remains` entry reports a 5-hour window.
 *  Weekly-only entries (M4, image and video on the Go / Explore / Build
 *  tiers) omit every `current_interval_*` field. */
function hasFiveHourWindow(entry: Record<string, unknown>): boolean {
	// The platform writes "not set" as `0` or an empty string for some
	// numeric fields (the same convention `hasExpiry` handles), so a
	// remaining percentage only proves a window when it is above zero.
	// A genuinely exhausted window still reports a total / usage count.
	return (
		numberOr(entry.current_interval_total_count, 0) > 0 ||
		numberOr(entry.current_interval_usage_count, 0) > 0 ||
		(optionalNumber(entry.current_interval_remaining_percent) ?? 0) > 0
	);
}

/** `true` when a `model_remains` entry reports weekly numbers. */
function hasWeeklyWindow(entry: Record<string, unknown>): boolean {
	return (
		numberOr(entry.current_weekly_total_count, 0) > 0 ||
		optionalNumber(entry.current_weekly_remaining_percent) !== undefined ||
		numberOr(entry.current_weekly_usage_count, 0) > 0 ||
		numberOr(entry.current_weekly_status, 0) !== 0
	);
}

/** `true` when an entry carries a usable expiry timestamp. A `0` — or
 *  an empty string that parses to `0` — means "not set" on the platform,
 *  so it must not stop the fallback to another entry. */
function hasExpiry(entry: Record<string, unknown>): boolean {
	return (optionalNumber(entry.expiry_time) ?? 0) > 0;
}

/** Parse the platform's `coding_plan/remains` payload into our flat shape. */
function parsePlanUsage(payload: unknown): PlanUsage | null {
	if (!payload || typeof payload !== 'object') {
		return null;
	}
	const root = payload as Record<string, unknown>;
	const modelRemains = root.model_remains;
	if (!Array.isArray(modelRemains) || modelRemains.length === 0) {
		return null;
	}
	const entries = modelRemains.filter(
		(m): m is Record<string, unknown> => !!m && typeof m === 'object',
	);
	if (entries.length === 0) {
		return null;
	}
	// `entries[0]` is not necessarily the entry that reports the 5-hour
	// window: weekly-only entries (M4 / image / video) carry no
	// `current_interval_*` fields, so reading them as the account-level
	// 5h quota would show "5h 0%". Prefer an entry that has one.
	const fiveHourEntry = entries.find(hasFiveHourWindow);
	const first = fiveHourEntry ?? entries[0];
	// Keep the account-level reading internally consistent: take the
	// weekly numbers and the expiry from the same entry as the 5-hour
	// numbers whenever it reports them, and fall back to another entry
	// only when it does not. Mixing one entry's weekly percentage with
	// another's 5-hour percentage would render a quota that does not
	// exist, and an expiry that lives on another entry would vanish.
	const weeklySource = hasWeeklyWindow(first)
		? first
		: (entries.find(hasWeeklyWindow) ?? first);
	const expirySource = hasExpiry(first)
		? first
		: (entries.find(hasExpiry) ?? first);

	const totalCount = numberOr(first.current_interval_total_count, 0);
	const remainingPct = optionalNumber(first.current_interval_remaining_percent);
	const usedPercentage = remainingPct !== undefined
		? Math.round(100 - remainingPct)
		: totalCount > 0
			? Math.round((numberOr(first.current_interval_usage_count, 0) / totalCount) * 100)
			: 0;
	const currentUsed = totalCount > 0
		? Math.round((totalCount * usedPercentage) / 100)
		: 0;
	const currentResetText = formatRemainingMs(numberOr(first.remains_time, 0));

	const weeklyTotal = numberOr(weeklySource.current_weekly_total_count, 0);
	const weeklyRemainingPct = optionalNumber(weeklySource.current_weekly_remaining_percent);
	const weeklyPercentage = weeklyRemainingPct !== undefined
		? Math.round(100 - weeklyRemainingPct)
		: weeklyTotal > 0
			? Math.floor((numberOr(weeklySource.current_weekly_usage_count, 0) / weeklyTotal) * 100)
			: 0;
	const weeklyUsed = numberOr(weeklySource.current_weekly_usage_count, 0);
	const weeklyStatus = numberOr(weeklySource.current_weekly_status, 0);
	// A weekly quota is treated as unlimited when EITHER:
	//   - the platform explicitly reports `current_weekly_status === 3`
	//     (see `WeeklyStatus.Unlimited`), OR
	//   - the payload omits every weekly field — the legacy fallback for
	//     older API responses / non-weekly plans that never had a quota
	//     in the first place. Removing this fallback would silently
	//     flip those users from "∞" to "0% / no reset" overnight.
	const weeklyUnlimited =
		weeklyStatus === WeeklyStatus.Unlimited ||
		(weeklyTotal === 0 && weeklyRemainingPct === undefined);
	const weeklyResetText = weeklyUnlimited
		? 'unlimited'
		: formatRemainingMs(numberOr(weeklySource.weekly_remains_time, 0));

	const expiryTimestamp = optionalNumber(expirySource.expiry_time);
	const expiry = expiryTimestamp
		? formatExpiry(new Date(expiryTimestamp))
		: undefined;

	const allModels: PlanModelInfo[] = modelRemains
		.filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
		.map((m) => {
			const total = numberOr(m.current_interval_total_count, 0);
			const remPct = optionalNumber(m.current_interval_remaining_percent);
			const pct = remPct !== undefined
				? Math.round(100 - remPct)
				: total > 0
					? Math.round((numberOr(m.current_interval_usage_count, 0) / total) * 100)
					: 0;
			const used = total > 0 ? Math.round((total * pct) / 100) : 0;
			const wTotal = numberOr(m.current_weekly_total_count, 0);
			const wRemPct = optionalNumber(m.current_weekly_remaining_percent);
			const wStatus = numberOr(m.current_weekly_status, 0);
			return {
				name: stringOr(m.model_name, 'unknown'),
				used,
				total,
				percentage: pct,
				weeklyUsed: numberOr(m.current_weekly_usage_count, 0),
				weeklyTotal: wTotal,
				weeklyPercentage: wRemPct !== undefined
					? Math.round(100 - wRemPct)
					: wTotal > 0
						? Math.floor((numberOr(m.current_weekly_usage_count, 0) / wTotal) * 100)
						: 0,
				weeklyUnlimited:
					wStatus === WeeklyStatus.Unlimited ||
					(wTotal === 0 && wRemPct === undefined),
				weeklyOnly: !hasFiveHourWindow(m),
			};
		});

	const hasFiveHour = fiveHourEntry !== undefined;
	return {
		modelName: stringOr(first.model_name, 'MiniMax'),
		currentUsed: hasFiveHour ? currentUsed : 0,
		currentTotal: hasFiveHour ? totalCount : 0,
		currentPercentage: hasFiveHour ? usedPercentage : 0,
		currentResetText: hasFiveHour ? currentResetText : '—',
		hasFiveHourWindow: hasFiveHour,
		weeklyUsed,
		weeklyTotal,
		weeklyPercentage,
		weeklyResetText,
		weeklyUnlimited,
		expiryDate: expiry?.date,
		expiryDays: expiry?.days,
		allModels,
	};
}

function numberOr(value: unknown, fallback: number): number {
	const parsed = parseNumber(value);
	return parsed === undefined ? fallback : parsed;
}

function optionalNumber(value: unknown): number | undefined {
	return parseNumber(value);
}

function parseNumber(value: unknown): number | undefined {
	if (typeof value === 'number' && Number.isFinite(value)) {
		return value;
	}
	if (typeof value === 'string') {
		const parsed = Number(value);
		if (Number.isFinite(parsed)) {
			return parsed;
		}
	}
	return undefined;
}

function stringOr(value: unknown, fallback: string): string {
	return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function formatRemainingMs(ms: number): string {
	if (!ms || ms <= 0) {
		return '—';
	}
	const totalMinutes = Math.floor(ms / 60_000);
	const days = Math.floor(totalMinutes / (60 * 24));
	const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
	const minutes = totalMinutes % 60;
	if (days > 0) {
		return `${days}d ${hours}h`;
	}
	if (hours > 0) {
		return `${hours}h ${minutes}m`;
	}
	return `${minutes}m`;
}

function formatExpiry(date: Date): { date: string; days: number } {
	const iso = date.toISOString().slice(0, 10);
	const diff = date.getTime() - Date.now();
	const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
	return { date: iso, days };
}
