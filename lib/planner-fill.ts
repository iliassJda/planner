import type { DayAvailability, Shift, Store, TimetableEntry, User } from "@/types";
import { netShiftHours } from "@/help_functions";
import { shiftFitsAvailability, type ShiftSlots, type ShiftWindow } from "@/lib/shift-slots";

/**
 * Pure logic behind the planner's quick-fill actions and its save bookkeeping.
 *
 * Quick fill only ever *adds* shifts to empty days. It never replaces something
 * the manager already entered, and nothing reaches the database until they save.
 */

/** The times a new shift should start from, given what the person said they can do. */
export function suggestedWindow(
	availability: DayAvailability | undefined,
	slots: ShiftSlots,
): ShiftWindow {
	return availability && availability !== "not_available" ? slots[availability] : slots.regular;
}

/** The parts of a planner row that quick fill needs. */
type FillRow = {
	user: User;
	days: Record<string, { availability: DayAvailability }>;
};

type FillInput = {
	rows: FillRow[];
	stores: Store[];
	/** Every shift the planner holds, including unsaved ones. */
	shifts: Shift[];
	/** The week being filled, Monday first, as "yyyy-MM-dd". */
	weekDayKeys: string[];
};

const slot = (email: string, dayKey: string) => `${email}|${dayKey}`;

function occupiedSlots(shifts: Shift[]) {
	return new Set(shifts.map((s) => slot(s.email, s.shift_date)));
}

function newShift(
	id: number,
	fields: Pick<Shift, "email" | "shift_date" | "store_id" | "start_time" | "end_time" | "hours"> &
		Partial<Shift>,
): Shift {
	return { custom_store_name: null, absence_type: null, absence_hours: null, source: "manual", ...fields, id };
}

/** Unsaved shifts carry negative ids; this is the first one still free. */
function nextTempId(shifts: Shift[]) {
	return shifts.reduce((min, s) => Math.min(min, s.id), 0) - 1;
}

const displayName = (u: User) => u.nickname || u.first_name;

/**
 * Permanent staff, from the timetables set in User Management. Days whose hours
 * are "not decided yet" are left for the manager rather than guessed.
 */
export function fillFromTimetables({
	rows,
	stores,
	shifts,
	weekDayKeys,
	timetables,
}: FillInput & { timetables: Record<string, TimetableEntry[]> }) {
	const occupied = occupiedSlots(shifts);
	const storeIds = new Set(stores.map((s) => s.id));
	let id = nextTempId(shifts);

	const added: Shift[] = [];
	const noTimetable: string[] = [];
	const needsAttention: string[] = [];

	for (const { user } of rows) {
		if (user.role !== "fix") continue;
		const entries = timetables[user.email] ?? [];
		if (entries.length === 0) {
			noTimetable.push(displayName(user));
			continue;
		}

		let incomplete = false;
		for (const entry of entries) {
			const dayKey = weekDayKeys[entry.day_of_week];
			if (!dayKey || occupied.has(slot(user.email, dayKey))) continue;

			const storeId = entry.store_id ?? user.store_id ?? null;
			// Postgres `time` columns come back as "09:30:00"; the planner uses "09:30".
			const start = (entry.start_time || "").slice(0, 5);
			const end = (entry.end_time || "").slice(0, 5);
			if (!start || !end || end <= start || storeId == null || !storeIds.has(storeId)) {
				incomplete = true;
				continue;
			}

			occupied.add(slot(user.email, dayKey));
			added.push(
				newShift(id--, {
					email: user.email,
					shift_date: dayKey,
					store_id: storeId,
					start_time: start,
					end_time: end,
					hours: netShiftHours(start, end),
				}),
			);
		}
		if (incomplete) needsAttention.push(displayName(user));
	}

	return { added, noTimetable, needsAttention };
}

/**
 * Last week's worked shifts, moved forward seven days. Absences aren't copied,
 * and students are only placed where this week's availability allows it.
 */
export function copyPreviousWeek({
	rows,
	stores,
	shifts,
	weekDayKeys,
	previousDayKeys,
	slots,
}: FillInput & { previousDayKeys: string[]; slots: ShiftSlots }) {
	const occupied = occupiedSlots(shifts);
	const storeIds = new Set(stores.map((s) => s.id));
	const rowByEmail = new Map(rows.map((r) => [r.user.email, r]));
	let id = nextTempId(shifts);

	const added: Shift[] = [];
	let unavailable = 0;
	let found = 0;

	for (const shift of shifts) {
		const dayIndex = previousDayKeys.indexOf(shift.shift_date);
		if (dayIndex === -1 || shift.store_id == null || !storeIds.has(shift.store_id)) continue;
		const row = rowByEmail.get(shift.email);
		if (!row) continue;
		found++;

		const dayKey = weekDayKeys[dayIndex];
		if (occupied.has(slot(shift.email, dayKey))) continue;
		if (
			row.user.role !== "fix" &&
			!shiftFitsAvailability(
				row.days[dayKey]?.availability,
				shift.start_time,
				shift.end_time,
				slots,
			)
		) {
			unavailable++;
			continue;
		}

		occupied.add(slot(shift.email, dayKey));
		added.push(
			newShift(id--, {
				email: shift.email,
				shift_date: dayKey,
				store_id: shift.store_id,
				start_time: shift.start_time,
				end_time: shift.end_time,
				hours: shift.hours,
				custom_store_name: shift.custom_store_name ?? null,
			}),
		);
	}

	return { added, unavailable, found };
}

/**
 * The planner's shifts after one week was saved: fresh rows from the database,
 * except on the days of weeks that still hold unsaved edits.
 */
export function mergeAfterSave(local: Shift[], fromDb: Shift[], unsavedDayKeys: Set<string>) {
	return [
		...fromDb.filter((s) => !unsavedDayKeys.has(s.shift_date)),
		...local.filter((s) => unsavedDayKeys.has(s.shift_date)),
	];
}
