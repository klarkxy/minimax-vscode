// MiniMax "off-peak" window helpers.
//
// MiniMax's M Plan / Token Plan promotion deducts subscription quota at
// 0.5× for text-model usage during off-peak hours: daily 23:00 → 09:00
// the next day, in UTC+8. See
// https://platform.minimax.io/docs/m-plan/off-peak-offer and
// https://platform.minimaxi.com/docs/m-plan/off-peak-offer.
//
// The discount is applied server-side — there is no request field to
// send — and the official rule restricts it to usage inside MiniMax
// Code. This module therefore only answers "is the window open right
// now?" so the status bar and the dashboard can show a badge. It makes
// no claim about whether requests sent by this extension get the
// discount; the UI copy says the same.
//
// Pure module: no `vscode` import, so both the extension host and the
// webview bundle can use it.

/** Off-peak window start, in UTC+8 wall-clock hours (23:00). */
export const OFF_PEAK_START_HOUR = 23;
/** Off-peak window end, in UTC+8 wall-clock hours (09:00, next day). */
export const OFF_PEAK_END_HOUR = 9;

/** The window is defined in UTC+8, not in the viewer's timezone, so we
 *  shift by a fixed offset instead of reading the machine's. */
const UTC8_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Wall-clock hour (0-23) of `now` in UTC+8. */
export function offPeakHourUtc8(now: Date = new Date()): number {
	return new Date(now.getTime() + UTC8_OFFSET_MS).getUTCHours();
}

/** `true` while the off-peak window is open (23:00–09:00 UTC+8). */
export function isOffPeak(now: Date = new Date()): boolean {
	const hour = offPeakHourUtc8(now);
	return hour >= OFF_PEAK_START_HOUR || hour < OFF_PEAK_END_HOUR;
}

/** Milliseconds until the window opens or closes, whichever comes
 *  first. Always positive; callers use it to schedule a re-render. */
export function msUntilOffPeakChange(now: Date = new Date()): number {
	const shifted = new Date(now.getTime() + UTC8_OFFSET_MS);
	const boundaryHour = isOffPeak(now) ? OFF_PEAK_END_HOUR : OFF_PEAK_START_HOUR;
	const boundary = Date.UTC(
		shifted.getUTCFullYear(),
		shifted.getUTCMonth(),
		shifted.getUTCDate(),
		boundaryHour,
		0,
		0,
		0,
	);
	// `boundary` lives on the shifted (UTC+8) timeline, so the delta
	// from `now` is `boundary - shifted`.
	const delta = boundary - shifted.getTime();
	return delta > 0 ? delta : delta + DAY_MS;
}

/** Human-readable window, e.g. `23:00–09:00 (UTC+8)`. */
export function offPeakWindowText(): string {
	const pad = (hour: number) => String(hour).padStart(2, '0');
	return `${pad(OFF_PEAK_START_HOUR)}:00–${pad(OFF_PEAK_END_HOUR)}:00 (UTC+8)`;
}
