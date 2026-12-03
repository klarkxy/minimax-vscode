// Tests for the off-peak window helper and the dashboard badge.
//
// The window is daily 23:00 → 09:00 in UTC+8, evaluated with a fixed
// offset so the viewer's own timezone can never change the answer.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	isOffPeak,
	msUntilOffPeakChange,
	offPeakHourUtc8,
	offPeakWindowText,
} from '../src/dashboard/offPeak.js';
import { offPeakBadgeHtml, type I18nBundle } from '../src/dashboard/webview/main.js';

const at = (iso: string) => new Date(iso);

test('offPeakHourUtc8: shifts by a fixed +8 offset', () => {
	assert.equal(offPeakHourUtc8(at('2026-12-03T15:00:00Z')), 23);
	assert.equal(offPeakHourUtc8(at('2026-12-03T16:00:00Z')), 0);
	assert.equal(offPeakHourUtc8(at('2026-12-03T01:00:00Z')), 9);
});

test('isOffPeak: open 23:00–09:00 UTC+8, closed otherwise', () => {
	assert.equal(isOffPeak(at('2026-12-03T15:00:00Z')), true, '23:00 UTC+8');
	assert.equal(isOffPeak(at('2026-12-03T16:30:00Z')), true, '00:30 UTC+8');
	assert.equal(isOffPeak(at('2026-12-03T00:59:00Z')), true, '08:59 UTC+8');
	assert.equal(isOffPeak(at('2026-12-03T01:00:00Z')), false, '09:00 UTC+8');
	assert.equal(isOffPeak(at('2026-12-03T04:00:00Z')), false, '12:00 UTC+8');
	assert.equal(isOffPeak(at('2026-12-03T14:59:00Z')), false, '22:59 UTC+8');
});

test('msUntilOffPeakChange: counts down to the next boundary', () => {
	// 23:00 UTC+8 (open) → closes at 09:00 UTC+8, 10h later.
	assert.equal(msUntilOffPeakChange(at('2026-12-03T15:00:00Z')), 10 * 3600_000);
	// 12:00 UTC+8 (closed) → opens at 23:00 UTC+8, 11h later.
	assert.equal(msUntilOffPeakChange(at('2026-12-03T04:00:00Z')), 11 * 3600_000);
	assert.ok(msUntilOffPeakChange(at('2026-12-03T01:00:00Z')) > 0);
});

test('offPeakWindowText', () => {
	assert.equal(offPeakWindowText(), '23:00–09:00 (UTC+8)');
});

test('offPeakBadgeHtml: renders only inside the window', () => {
	const i18n = { offPeakBadge: '闲时 0.5×', offPeakTitle: 'note' } as unknown as I18nBundle;
	const open = offPeakBadgeHtml(i18n, at('2026-12-03T15:00:00Z'));
	assert.match(open, /闲时 0\.5×/);
	assert.match(open, /title="note"/);
	assert.equal(offPeakBadgeHtml(i18n, at('2026-12-03T04:00:00Z')), '');
});
