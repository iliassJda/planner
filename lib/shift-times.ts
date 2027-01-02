/** The times a manager can pick for a shift: 7:00 → 22:00 in 15-min steps. */
export const SHIFT_TIME_OPTIONS = Array.from({ length: 61 }, (_, i) => {
	const mins = 7 * 60 + i * 15;
	const h = Math.floor(mins / 60);
	const m = mins % 60;
	return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
});
