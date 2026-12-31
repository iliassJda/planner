import { addDays, format, getISOWeek, getISOWeekYear, parseISO } from "date-fns";
import { getWeekStartDate } from "@/help_functions";
import type { Shift, Week } from "@/types";

/** Monday to Sunday of a week as "yyyy-MM-dd". */
export function datesOfWeek(week: Pick<Week, "week_number" | "year">): string[] {
	const monday = getWeekStartDate(week.week_number, week.year);
	return [0, 1, 2, 3, 4, 5, 6].map((i) => format(addDays(monday, i), "yyyy-MM-dd"));
}

/** The `Week` id a "yyyy-MM-dd" date falls in. */
export function weekIdOfDate(date: string): string {
	const day = parseISO(date);
	return `${getISOWeekYear(day)}-${getISOWeek(day)}`;
}

/**
 * Everyone whose working times differ between two versions of a week, from
 * `today` on. Absences alone don't count: the person told the manager themself.
 */
export function peopleWithChanges(before: Shift[], after: Shift[], today: string): string[] {
	const workOf = (shifts: Shift[]) => {
		const work = new Map<string, string[]>();
		for (const s of shifts) {
			if (s.store_id == null || s.shift_date < today) continue;
			const key = [s.shift_date, s.store_id, s.custom_store_name ?? "", s.start_time, s.end_time];
			work.set(s.email, [...(work.get(s.email) ?? []), key.join("|")]);
		}
		return work;
	};
	const old = workOf(before);
	const now = workOf(after);
	const textOf = (keys: string[] | undefined) => (keys ?? []).sort().join("\n");
	return [...new Set([...old.keys(), ...now.keys()])].filter(
		(email) => textOf(old.get(email)) !== textOf(now.get(email)),
	);
}

/** "Week 5", "Week 5 and Week 6", "Week 5, Week 6 and Week 7" */
export function listWeeks(labels: string[]): string {
	return new Intl.ListFormat("en-GB").format(labels);
}
