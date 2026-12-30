import type { DayAvailability } from "@/types";

/** The time slots whose hours a manager can choose. */
export const SHIFT_SLOTS = ["regular", "morning", "afternoon", "whole_day"] as const;
export type ShiftSlot = (typeof SHIFT_SLOTS)[number];

export type ShiftWindow = { start: string; end: string };
export type ShiftSlots = Record<ShiftSlot, ShiftWindow>;

export const SHIFT_SLOT_LABELS: Record<ShiftSlot, string> = {
	regular: "Regular staff",
	morning: "Morning",
	afternoon: "Afternoon",
	whole_day: "Whole day",
};

/**
 * Used until a manager chooses other hours. Taken from past plannings
 * (see action/generate-planning.ts).
 */
export const DEFAULT_SHIFT_SLOTS: ShiftSlots = {
	regular: { start: "09:30", end: "17:30" },
	morning: { start: "09:30", end: "13:30" },
	afternoon: { start: "16:00", end: "21:00" },
	whole_day: { start: "10:45", end: "19:15" },
};

/** Shifts starting from here count as afternoon, unless the afternoon slot starts earlier. */
const AFTERNOON_FROM = "14:00";
/** Latest end seen on the manager's own morning shifts, unless the morning slot ends later. */
const MORNING_UNTIL = "16:30";

// Times are zero-padded "HH:MM" throughout, so comparing them as strings is safe.
const earliest = (a: string, b: string) => (a < b ? a : b);
const latest = (a: string, b: string) => (a > b ? a : b);

/** Whether a shift starting then suits what the student said they can do. */
export function startFitsAvailability(
	availability: DayAvailability | undefined,
	start: string,
	slots: ShiftSlots,
) {
	switch (availability) {
		case "whole_day":
			return true;
		case "morning":
			return start < AFTERNOON_FROM || start <= slots.morning.start;
		case "afternoon":
			return start >= earliest(AFTERNOON_FROM, slots.afternoon.start);
		default:
			return false;
	}
}

export function shiftFitsAvailability(
	availability: DayAvailability | undefined,
	start: string,
	end: string,
	slots: ShiftSlots,
) {
	if (!startFitsAvailability(availability, start, slots)) return false;
	return availability !== "morning" || end <= latest(MORNING_UNTIL, slots.morning.end);
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** What is wrong with these hours, in words for the manager, or null when they are fine. */
export function shiftSlotsProblem(slots: ShiftSlots): string | null {
	for (const slot of SHIFT_SLOTS) {
		const { start, end } = slots[slot] ?? {};
		if (!TIME.test(start ?? "") || !TIME.test(end ?? "")) {
			return `${SHIFT_SLOT_LABELS[slot]}: choose a start and an end time.`;
		}
		if (end <= start) return `${SHIFT_SLOT_LABELS[slot]}: the end must be after the start.`;
	}
	if (slots.morning.start >= slots.afternoon.start) {
		return "Morning must start before afternoon.";
	}
	return null;
}

export function sameWindow(a: ShiftWindow, b: ShiftWindow) {
	return a.start === b.start && a.end === b.end;
}
