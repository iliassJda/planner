import type { Store } from "@/types";

/**
 * How many people usually work in each store, Monday to Sunday.
 *
 * Counted in the manager's own Excel plannings of 2025 and 2026 (87 weeks). The
 * numbers come from the 25 weeks of 2026 in which the store of at least 90% of the
 * shifts could be read from the cell colour; in the other weeks too many colours
 * are not explained. Update them here if the manager corrects them.
 */
const USUAL_STAFF: Record<string, number[]> = {
	"Galerie de la Reine": [6, 7, 6, 6, 8, 7, 7],
	"Rue au Beurre": [3, 3, 3, 3, 3, 3, 3],
	"Grand-Place": [3, 3, 3, 3, 3, 3, 3],
	Madeleine: [2, 2, 2, 2, 2, 2, 2],
	Atelier: [1, 1, 1, 2, 2, 2, 1],
};
const DEFAULT_STAFF = [2, 2, 2, 2, 2, 2, 2];

/** Usual number of people per day in this store, Monday first. */
export const usualStaff = (store: Pick<Store, "name">): number[] =>
	USUAL_STAFF[store.name] ?? DEFAULT_STAFF;

type Placed = { shift_date: string; store_id: number | null; start_time: string };

const isLate = (s: Placed) => s.start_time.padStart(5, "0") >= "14:00";

/**
 * Moves shifts from days with many people to days with few, compared with what is usual.
 * Only to a day on which that person can work the same hours and has nothing yet.
 */
export function balanceDays<T extends Placed & { email: string }>(
	shifts: T[],
	{
		stores,
		weekDayKeys,
		planned,
		canWork,
	}: {
		stores: Pick<Store, "id" | "name">[];
		weekDayKeys: string[];
		/** What the week already holds, absences included. It counts, but never moves. */
		planned: (Placed & { email: string })[];
		/** Whether this shift may move to that day; always false for employees. */
		canWork: (shift: T, day: string) => boolean;
	},
): T[] {
	if (stores.length === 0) return shifts;
	const result = [...shifts];
	const usual = weekDayKeys.map((_, i) => stores.reduce((sum, s) => sum + usualStaff(s)[i], 0));
	const people = weekDayKeys.map(
		(day) => [...planned, ...shifts].filter((s) => s.shift_date === day && s.store_id != null).length,
	);
	const taken = new Set([...planned, ...shifts].map((s) => `${s.email}|${s.shift_date}`));

	// Every move makes the week more even, so this always ends.
	for (;;) {
		let best: { index: number; from: number; to: number; gain: number } | null = null;
		result.forEach((s, index) => {
			const from = weekDayKeys.indexOf(s.shift_date);
			if (from === -1) return;
			weekDayKeys.forEach((day, to) => {
				// Still worth it once this person has moved?
				const gain = (people[from] - 1) / usual[from] - (people[to] + 1) / usual[to];
				if (gain <= 0 || gain <= (best?.gain ?? 0)) return;
				if (taken.has(`${s.email}|${day}`) || !canWork(s, day)) return;
				best = { index, from, to, gain };
			});
		});
		if (!best) return result;
		const { index, from, to } = best as { index: number; from: number; to: number };
		const shift = result[index];
		taken.delete(`${shift.email}|${shift.shift_date}`);
		taken.add(`${shift.email}|${weekDayKeys[to]}`);
		result[index] = { ...shift, shift_date: weekDayKeys[to] };
		people[from]--;
		people[to]++;
	}
}

/**
 * Chooses the store of every movable shift, so that each day the stores are staffed
 * in their usual proportions: first someone in every store, then the store that is
 * furthest below its usual number. Who works, when and how long stays the same.
 */
export function balanceStores<T extends Placed>(
	shifts: T[],
	{
		stores,
		weekDayKeys,
		planned,
		canMove,
	}: {
		/** The stores that can be planned. */
		stores: Pick<Store, "id" | "name">[];
		/** Monday first. */
		weekDayKeys: string[];
		/** What the week already holds. It counts, but never moves. */
		planned: Placed[];
		canMove: (shift: T) => boolean;
	},
): T[] {
	if (stores.length === 0) return shifts;
	const newStore = new Map<T, number>();

	weekDayKeys.forEach((day, dayIndex) => {
		const today = shifts.filter((s) => s.shift_date === day);
		const waiting = today.filter(canMove);
		const staying: Placed[] = [
			...planned.filter((s) => s.shift_date === day),
			...today.filter((s) => !canMove(s)),
		];
		const staff = stores.map((store) => {
			const here = staying.filter((s) => s.store_id === store.id);
			const late = here.filter(isLate).length;
			return { id: store.id, usual: usualStaff(store)[dayIndex], late, early: here.length - late };
		});

		while (waiting.length > 0) {
			const filled = (s: (typeof staff)[number]) => {
				const people = s.early + s.late;
				return people === 0 ? 0 : (people + 0.5) / s.usual;
			};
			const store = staff.reduce((best, s) => {
				const difference = filled(s) - filled(best);
				return difference < 0 || (difference === 0 && s.usual > best.usual) ? s : best;
			});
			// Someone for the part of the day this store misses most, and if possible
			// someone who was already going to work there.
			const needsLate = store.late < store.early;
			const score = (s: T) =>
				(store.late !== store.early && isLate(s) === needsLate ? 2 : 0) +
				(s.store_id === store.id ? 1 : 0);
			const next = waiting.reduce((best, s) => (score(s) > score(best) ? s : best));
			waiting.splice(waiting.indexOf(next), 1);
			newStore.set(next, store.id);
			if (isLate(next)) store.late++;
			else store.early++;
		}
	});

	return shifts.map((s) => {
		const store_id = newStore.get(s);
		return store_id === undefined ? s : { ...s, store_id };
	});
}

const words = (text: string) =>
	text
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter(Boolean);

/** Monday first, in the languages the manager may write in. */
const DAY_WORDS = [
	["monday", "mondays", "mon", "lundi", "lundis", "maandag"],
	["tuesday", "tuesdays", "tue", "mardi", "mardis", "dinsdag"],
	["wednesday", "wednesdays", "wed", "mercredi", "mercredis", "woensdag"],
	["thursday", "thursdays", "thu", "jeudi", "jeudis", "donderdag"],
	["friday", "fridays", "fri", "vendredi", "vendredis", "vrijdag"],
	["saturday", "saturdays", "sat", "samedi", "samedis", "zaterdag", "weekend", "weekends"],
	["sunday", "sundays", "sun", "dimanche", "dimanches", "zondag", "weekend", "weekends"],
];

/**
 * What the manager's sentence already decides, so the rules above leave it alone.
 * A wish about a store holds for the days it names, and for the whole week when it
 * names none. A wish about a day or a person means nobody is moved to another day.
 */
export function wishesIn(
	text: string,
	stores: Pick<Store, "name">[],
	people: string[],
): { keepDays: boolean; keepStoresOn: (dayIndex: number) => boolean } {
	const said = new Set(words(text));
	const aboutStore = stores.some((s) => words(s.name).some((w) => w.length >= 4 && said.has(w)));
	const aboutPerson = people.some((name) => words(name).some((w) => said.has(w)));
	const days = DAY_WORDS.flatMap((names, i) => (names.some((w) => said.has(w)) ? [i] : []));
	return {
		keepDays: aboutStore || aboutPerson || days.length > 0,
		// From the first to the last day named, so "Monday to Wednesday" includes Tuesday.
		keepStoresOn: (day) =>
			aboutStore &&
			(days.length === 0 || (day >= days[0] && day <= days[days.length - 1])),
	};
}
