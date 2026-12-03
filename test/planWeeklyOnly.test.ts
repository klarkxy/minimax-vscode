// Tests for weekly-only `model_remains` entries.
//
// On the Go / Explore / Build tiers, M4 (and image / video) consume the
// weekly quota only and carry no `current_interval_*` fields. Reading
// `model_remains[0]` blindly as the account-level 5-hour quota would
// show "5h 0%", which reads as "quota exhausted".

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { fetchPlanUsage } from '../src/dashboard/api.js';
import { renderQuota } from '../src/dashboard/planStatusBar.js';
import { t } from '../src/i18n.js';
import type { PlanUsage } from '../src/dashboard/types.js';
import {
	tokenPlanSection,
	type I18nBundle,
	type PlanSection,
} from '../src/dashboard/webview/main.js';

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' },
	});
}

const m4WeeklyOnly = {
	model_name: 'MiniMax-M4',
	// No `current_interval_*` fields at all.
	current_weekly_total_count: 5000,
	current_weekly_usage_count: 500,
	current_weekly_remaining_percent: 90,
	weekly_remains_time: 1000 * 60 * 60 * 24 * 3,
};

const flashBothWindows = {
	model_name: 'MiniMax-M3.1-Flash',
	current_interval_total_count: 1000,
	current_interval_usage_count: 250,
	current_interval_remaining_percent: 75,
	remains_time: 1000 * 60 * 60 * 2,
	current_weekly_total_count: 5000,
	current_weekly_usage_count: 500,
	current_weekly_remaining_percent: 90,
	weekly_remains_time: 1000 * 60 * 60 * 24 * 3,
};

test('fetchPlanUsage: prefers the entry that reports a 5-hour window', async () => {
	const result = await fetchPlanUsage({
		apiKey: 'k',
		fetchImpl: () => Promise.resolve(jsonResponse({ model_remains: [m4WeeklyOnly, flashBothWindows] })),
	});
	assert.equal(result.ok, true);
	if (!result.ok) return;
	const u = result.usage;
	assert.equal(u.hasFiveHourWindow, true);
	assert.equal(u.modelName, 'MiniMax-M3.1-Flash');
	assert.equal(u.currentPercentage, 25);
	assert.equal(u.weeklyPercentage, 10);
	assert.equal(u.allModels[0]!.weeklyOnly, true);
	assert.equal(u.allModels[1]!.weeklyOnly, false);
});

test('fetchPlanUsage: a weekly-only account reports no 5-hour window', async () => {
	const result = await fetchPlanUsage({
		apiKey: 'k',
		fetchImpl: () => Promise.resolve(jsonResponse({ model_remains: [m4WeeklyOnly] })),
	});
	assert.equal(result.ok, true);
	if (!result.ok) return;
	const u = result.usage;
	assert.equal(u.hasFiveHourWindow, false);
	assert.equal(u.currentPercentage, 0);
	assert.equal(u.currentTotal, 0);
	assert.equal(u.currentResetText, '—');
	assert.equal(u.weeklyPercentage, 10);
});

test('renderQuota: the 5h item shows a placeholder, not 0%', () => {
	const usage: PlanUsage = {
		modelName: 'MiniMax-M4',
		currentUsed: 0,
		currentTotal: 0,
		currentPercentage: 0,
		currentResetText: '—',
		hasFiveHourWindow: false,
		weeklyUsed: 500,
		weeklyTotal: 5000,
		weeklyPercentage: 10,
		weeklyUnlimited: false,
		weeklyResetText: '3d',
		allModels: [],
	};
	const out = renderQuota(
		{ key: 'set', usage },
		'current',
		t('statusBar.plan.fiveHour'),
		undefined,
		'',
	);
	assert.match(out.text, /—/);
	assert.doesNotMatch(out.text, /0%/);
	assert.equal(out.tooltip, t('statusBar.plan.noFiveHourWindow'));
});

test('tokenPlanSection: weekly-only plans render the note instead of a 5h bar', () => {
	const i18n = {
		planSectionTitle: 'Token Plan',
		fieldWeekly: 'Week',
		fieldFiveHourNone: '5-hour window',
		fieldFiveHourNoneNote: 'weekly only',
		offPeakBadge: 'Off-peak 0.5×',
		offPeakTitle: 'note',
	} as unknown as I18nBundle;
	const plan: PlanSection = {
		modelName: 'MiniMax-M4',
		currentPercentage: 0,
		currentResetText: '—',
		currentTotal: 0,
		currentUsed: 0,
		hasFiveHourWindow: false,
		weeklyPercentage: 10,
		weeklyUnlimited: false,
		weeklyResetText: '3d',
		weeklyTotal: 5000,
		weeklyUsed: 500,
	};
	const html = tokenPlanSection(i18n, plan, undefined, undefined, new Date('2026-12-03T04:00:00Z'));
	assert.match(html, /weekly only/);
	assert.doesNotMatch(html, /· 5h/);
	// Peak hour in the pinned clock → no off-peak badge.
	assert.doesNotMatch(html, /Off-peak 0\.5×/);
});
