import { addDays, format } from "date-fns";
import { getWeekStartDate, weeksFromNow } from "@/help_functions";
import { shiftFitsAvailability, type ShiftSlots } from "@/lib/shift-slots";
import type { Availability, DayAvailability, Shift } from "@/types";

export type AvailabilityChange = { field: string; from: string; to: string };

/** A row of the notifications table: one save by a student. */
export type NotificationRow = {
	id: number;
	email: string;
	week_id: string;
	week_number: number;
	changes: AvailabilityChange[];
	is_read: boolean;
	created_at: string;
};

/** Everything one student changed for one week, as the manager sees it. */
export type NotificationGroup = {
	/** The saved rows behind this entry, to mark them read together. */
	ids: number[];
	name: string;
	email: string;
	week: { id: string; week_number: number; year: number };
	changes: AvailabilityChange[];
	/** Planned shifts on a changed day that the student can no longer do. */
	conflicts: { date: string; start: string; end: string }[];
	is_read: boolean;
	created_at: string;
};

const DAYS = [
	"monday",
	"tuesday",
	"wednesday",
	"thursday",
	"friday",
	"saturday",
	"sunday",
] as const;

const parseWeek = (row: NotificationRow) => ({
	id: row.week_id,
	week_number: row.week_number,
	year: Number(row.week_id.split("-")[0]),
});

/** Changes only matter while the week can still be planned or is running. */
export const isCurrent = (row: NotificationRow, today?: Date) =>
	weeksFromNow(parseWeek(row), today) >= 0;

/**
 * Students often save several times in a row, so their saves for one week are
 * shown as a single entry with the end result. New and already read saves stay
 * apart. Changes that were undone again are left out, with the whole entry when
 * nothing remains.
 */
export function groupNotifications(
	rows: NotificationRow[],
	context: {
		names: Map<string, string>;
		availability: Availability[];
		shifts: Shift[];
		slots: ShiftSlots;
		today?: Date;
	},
): NotificationGroup[] {
	const groups = new Map<string, NotificationGroup>();
	const oldestFirst = [...rows].sort(
		(a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id,
	);

	for (const row of oldestFirst) {
		const key = `${row.is_read} ${row.week_id} ${row.email}`;
		let group = groups.get(key);
		if (!group) {
			group = {
				ids: [],
				name: context.names.get(row.email) || row.email.split("@")[0],
				email: row.email,
				week: parseWeek(row),
				changes: [],
				conflicts: [],
				is_read: row.is_read,
				created_at: row.created_at,
			};
			groups.set(key, group);
		}
		group.ids.push(row.id);
		group.created_at = row.created_at;
		for (const change of row.changes) {
			const earlier = group.changes.find((c) => c.field === change.field);
			if (earlier) earlier.to = change.to;
			else group.changes.push({ ...change });
		}
	}

	const order = [...DAYS, "hours", "comment"] as string[];
	const todayKey = format(context.today ?? new Date(), "yyyy-MM-dd");
	const result: NotificationGroup[] = [];

	for (const group of groups.values()) {
		group.changes = group.changes
			.filter((c) => c.from !== c.to)
			.sort((a, b) => order.indexOf(a.field) - order.indexOf(b.field));
		if (group.changes.length === 0) continue;

		// Checked against today's reply and planning, so it disappears once solved.
		const reply = context.availability.find(
			(a) => a.email === group.email && a.week_id === group.week.id,
		);
		const monday = getWeekStartDate(group.week.week_number, group.week.year);
		for (const { field } of group.changes) {
			const index = DAYS.findIndex((day) => day === field);
			if (index < 0 || !reply) continue;
			const date = format(addDays(monday, index), "yyyy-MM-dd");
			if (date < todayKey) continue;
			const shift = context.shifts.find(
				(s) =>
					s.email === group.email && s.shift_date === date && !s.absence_type && !!s.start_time,
			);
			const available = reply[DAYS[index]] as DayAvailability;
			if (
				shift &&
				!shiftFitsAvailability(available, shift.start_time, shift.end_time, context.slots)
			) {
				group.conflicts.push({ date, start: shift.start_time, end: shift.end_time });
			}
		}
		result.push(group);
	}

	return result.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}
