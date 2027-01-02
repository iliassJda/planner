import type ExcelJS from "exceljs";
import { parseISO, addDays, format, getISODay } from "date-fns";
import type { AbsenceType, ShiftAssignment, Store, User } from "@/types";
import { grossShiftHours, isOtherStore, netShiftHours } from "@/help_functions";
import { weekIdOfDate } from "@/lib/schedule-changes";

/**
 * Reads the manager's own Excel planning. Works in the browser (uploaded file)
 * and on the server (link), and never touches the database.
 *
 * The layout it expects, one sheet per week: a header row with seven dates and
 * then one coloured column per store, and below it one row per person. A cell
 * says "9:15 - 17:15 / 7h30"; its colour says which store.
 */

export type ExcelShift = {
	kind: "shift";
	start: string;
	end: string;
	hours: number;
	/** The Excel says other hours than these times give. */
	hoursDiffer: boolean;
	/** What the cell colour stands for: a store name from the header, or the colour itself. */
	place: string;
	/** Background of a colour the header doesn't explain, "#rrggbb"; null when there is none. */
	colour: string | null;
	absence: { type: AbsenceType; hours: number } | null;
	/** Words that are not times, hours or an absence, like "SABLON". */
	text: string;
};
export type ExcelAbsence = { kind: "absence"; type: AbsenceType; hours: number | null };
export type ExcelNote = { kind: "note"; text: string };
/** The same person has two rows, and both say something for this day. */
export type ExcelDouble = { kind: "double"; options: ExcelCell[] };
export type ExcelCell = ExcelShift | ExcelAbsence | ExcelNote | ExcelDouble;

export type ExcelRow = {
	/** The name without differences in accents, capitals and spaces. */
	key: string;
	name: string;
	isStudent: boolean;
	/** Monday to Sunday. */
	days: (ExcelCell | null)[];
};

export type ExcelWeek = {
	/** Same form as a `Week` id: "2027-1". */
	id: string;
	title: string;
	/** Monday as "yyyy-MM-dd". */
	monday: string;
	rows: ExcelRow[];
};

/** What the manager decided about a day the app could not read. */
export type DayChoice =
	| { do: "empty" }
	| { do: "shift"; start: string; end: string; storeId: number }
	| { do: "absence"; type: AbsenceType }
	| { do: "pick"; index: number };

export type ImportChoices = {
	/** Per row key: an email, "new" or "skip". */
	people: Record<string, string>;
	/** Per `ExcelShift.place`. */
	places: Record<string, number>;
	/** Per `dayId`. */
	days: Record<string, DayChoice>;
};

const NO_COLOUR = "no colour";

// ── Names ───────────────────────────────────────────────────────────────────

export const plain = (text: string) =>
	text
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.replace(/ı/g, "i")
		.toLowerCase()
		.replace(/\s+/g, " ")
		.trim();

const STUDENT_MARK = /\(\s*s\s*\)\s*$/i;

/** "JIA JIA (S)" becomes "Jia Jia". */
export function niceName(name: string): string {
	return name
		.replace(STUDENT_MARK, "")
		.trim()
		.replace(/İ/g, "i")
		.toLocaleLowerCase("fr")
		.replace(/(^|[\s-])(\p{L})/gu, (_, before, letter) => before + letter.toLocaleUpperCase("fr"));
}

/** Everyone in the planner whose name is the one in the Excel. */
export function peopleNamed(row: Pick<ExcelRow, "name" | "isStudent">, users: User[]): User[] {
	const wanted = plain(row.name.replace(STUDENT_MARK, ""));
	const active = users.filter((u) => u.allowed);
	const shown = active.filter((u) => plain(u.nickname || u.first_name || "") === wanted);
	const found = shown.length
		? shown
		: active.filter((u) => plain(u.first_name || "") === wanted);
	const sameKind = found.filter((u) => (u.role === "student") === row.isStudent);
	return sameKind.length ? sameKind : found;
}

/** The store a header like "GP" or "NH MAD" stands for. */
export function storeForPlace(place: string, stores: Store[]): Store | null {
	const words = plain(place).split(/[^a-z0-9]+/).filter(Boolean);
	if (words.some((w) => /^(autres?|others?|andere)$/.test(w))) {
		return stores.find(isOtherStore) ?? null;
	}
	const wordsOf = (store: Store) => plain(store.name).split(/[^a-z0-9]+/).filter(Boolean);
	const real = stores.filter((s) => !isOtherStore(s));
	const matches = real.filter((store) =>
		words.some((w) => w.length >= 3 && wordsOf(store).some((n) => n.startsWith(w))),
	);
	if (matches.length === 1) return matches[0];
	const initials = real.filter((s) => wordsOf(s).map((w) => w[0]).join("") === words.join(""));
	return initials.length === 1 ? initials[0] : null;
}

// ── Cells ───────────────────────────────────────────────────────────────────

const TIMES = /^(\d{1,2})\s*[:h.,/]\s*(\d{2})\s*[-–]\s*(\d{1,2})\s*[:h.,/]\s*(\d{2})(?!\d)/i;
const HOURS = /(\d+(?:[.,]\d+)?)\s*h\s*(\d{2})?(?!\w)/i;

function absenceIn(text: string): AbsenceType | null {
	// "REC JF" is time off taken back for a public holiday, so recup comes first.
	if (/\b(rec|recup|récup)\b/i.test(text)) return "recup";
	if (/\b(jf|f[ée]ri[ée])\b/i.test(text)) return "holiday";
	if (/\b(vac|vacances|cong[ée]s?|vacation)\b/i.test(text)) return "vacation";
	if (/\b(z|ziek|mal|malade|maladie|sick)\b/i.test(text)) return "sick";
	return null;
}

const toHours = (m: RegExpExecArray) => Number(m[1].replace(",", ".")) + Number(m[2] ?? 0) / 60;
const isSame = (a: number, b: number) => Math.abs(a - b) < 0.01;
const pad = (n: string) => n.padStart(2, "0");

function readCell(
	raw: string,
	place: { place: string; colour: string | null },
): ExcelCell | null {
	const text = raw.replace(/\s+/g, " ").trim();
	if (!text || /^[0\W_]+$/.test(text)) return null;

	const times = TIMES.exec(text);
	if (!times) {
		const type = absenceIn(text);
		if (!type) return { kind: "note", text };
		const hours = HOURS.exec(text);
		return { kind: "absence", type, hours: hours ? toHours(hours) : null };
	}

	const start = `${pad(times[1])}:${times[2]}`;
	const end = `${pad(times[3])}:${times[4]}`;
	if (end <= start || end > "24:00" || times[2] > "59" || times[4] > "59") {
		return { kind: "note", text };
	}

	// "10:00 - 17:00 6h30 + 1h JF": worked hours first, then the absence.
	const [worked, ...extra] = text.slice(times[0].length).split("+");
	const rest = extra.join("+");
	const type = absenceIn(rest) ?? absenceIn(worked);
	const absentFor = type ? HOURS.exec(rest) : null;

	const gross = grossShiftHours(start, end);
	const written = HOURS.exec(worked);
	const paid = written ? toHours(written) : null;
	// The planner only knows shifts with and without a 30-minute break.
	const fits = paid != null && (isSame(paid, gross) || isSame(paid, gross - 0.5));

	return {
		kind: "shift",
		start,
		end,
		hours: fits ? paid : netShiftHours(start, end),
		hoursDiffer: paid != null && !fits,
		...place,
		absence: type ? { type, hours: absentFor ? toHours(absentFor) : 0 } : null,
		text: worked
			.replace(HOURS, "")
			.replace(/\bsans pause\b|\bsp\b/gi, "")
			.replace(/[()]/g, "")
			.trim(),
	};
}

function textOf(cell: ExcelJS.Cell): string {
	const value = cell.value;
	if (value == null || value instanceof Date) return "";
	if (typeof value !== "object") return String(value);
	if ("richText" in value) return value.richText.map((part) => part.text).join("");
	if ("result" in value) return value.result == null ? "" : String(value.result);
	if ("text" in value) return String(value.text);
	return "";
}

/** A date cell as "yyyy-MM-dd". Excel dates have no time zone; ExcelJS gives them as UTC. */
function dateOf(cell: ExcelJS.Cell): string | null {
	const value = cell.value;
	const date =
		value instanceof Date
			? value
			: value && typeof value === "object" && "result" in value && value.result instanceof Date
				? value.result
				: null;
	return date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

/** The background as "#rrggbb"; null for none, white or a colour Excel keeps in its theme. */
function colourOf(cell: ExcelJS.Cell): string | null {
	const fill = cell.fill;
	if (!fill || fill.type !== "pattern" || fill.pattern === "none") return null;
	const argb = fill.fgColor?.argb;
	if (!argb || argb.length !== 8) return null;
	const hex = `#${argb.slice(2).toLowerCase()}`;
	return hex === "#ffffff" ? null : hex;
}

function colourDistance(a: string, b: string): number {
	const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
	return Math.hypot(...[0, 1, 2].map((i) => part(a, i) - part(b, i)));
}

// ── Sheets ──────────────────────────────────────────────────────────────────

const MAX_PEOPLE = 300;

function readSheet(sheet: ExcelJS.Worksheet): ExcelWeek | null {
	// The header is the row with seven days in a row, somewhere near the top.
	let header: { row: number; col: number; monday: string } | null = null;
	for (let r = 1; r <= 10 && !header; r++) {
		for (let c = 2; c <= 5 && !header; c++) {
			const monday = dateOf(sheet.getCell(r, c));
			if (!monday || getISODay(parseISO(monday)) !== 1) continue;
			const isWeek = [1, 2, 3, 4, 5, 6].every(
				(i) =>
					dateOf(sheet.getCell(r, c + i)) === format(addDays(parseISO(monday), i), "yyyy-MM-dd"),
			);
			if (isWeek) header = { row: r, col: c, monday };
		}
	}
	if (!header) return null;

	const places: { name: string; colour: string; col: number }[] = [];
	let absentCol = 0;
	for (let c = header.col + 7; c < header.col + 30; c++) {
		const cell = sheet.getCell(header.row, c);
		const name = textOf(cell).trim();
		if (!name || /^total/i.test(name)) break;
		if (/^(absent|absence)/i.test(name)) absentCol = c;
		else {
			const colour = colourOf(cell);
			if (colour) places.push({ name, colour, col: c });
		}
	}
	// Headers can be all black, as in the oldest sheets: then the colours say nothing.
	const legend = new Set(places.map((p) => p.colour)).size === places.length ? places : [];
	const placeOf = (cell: ExcelJS.Cell) => {
		const colour = colourOf(cell);
		if (!colour) return { place: NO_COLOUR, colour: null };
		const near = legend
			.map((p) => ({ name: p.name, distance: colourDistance(p.colour, colour) }))
			.sort((a, b) => a.distance - b.distance)[0];
		return near && near.distance < 40
			? { place: near.name, colour: null }
			: { place: colour, colour };
	};
	const isKnown = (shift: ExcelShift) => places.some((p) => p.name === shift.place);

	const rows = new Map<string, ExcelRow>();
	for (let r = header.row + 1; r <= header.row + MAX_PEOPLE; r++) {
		const name = textOf(sheet.getCell(r, header.col - 1)).replace(/\s+/g, " ").trim();
		if (/^(staff per|hours per|total)/i.test(name)) break;
		if (!/\p{L}/u.test(name)) continue;
		const days = [0, 1, 2, 3, 4, 5, 6].map((i) => {
			const cell = sheet.getCell(r, header.col + i);
			return readCell(textOf(cell), placeOf(cell));
		});
		if (days.every((d) => d === null)) continue;

		// The Excel also counts hours per store. When all of someone's unexplained
		// hours are counted under one store, that is where they work.
		const shifts = days.filter((d): d is ExcelShift => d?.kind === "shift");
		const unexplained = shifts.filter((s) => !isKnown(s));
		if (unexplained.length > 0) {
			const left = places
				.map((p) => ({
					name: p.name,
					hours:
						(Number(textOf(sheet.getCell(r, p.col))) || 0) -
						shifts.filter((s) => s.place === p.name).reduce((sum, s) => sum + s.hours, 0),
				}))
				.filter((p) => !isSame(p.hours, 0));
			const missing = unexplained.reduce((sum, s) => sum + s.hours, 0);
			if (left.length === 1 && isSame(left[0].hours, missing)) {
				for (const s of unexplained) Object.assign(s, { place: left[0].name, colour: null });
			}
		}

		// Absence hours only exist as a week total: spread them in quarters of an hour.
		const open = days.filter((d): d is ExcelAbsence => d?.kind === "absence" && d.hours == null);
		if (open.length > 0 && absentCol) {
			const known = days.reduce(
				(sum, d) =>
					sum +
					(d?.kind === "shift" ? (d.absence?.hours ?? 0) : d?.kind === "absence" ? (d.hours ?? 0) : 0),
				0,
			);
			const quarters = Math.round(
				((Number(textOf(sheet.getCell(r, absentCol))) || 0) - known) * 4,
			);
			if (quarters > 0) {
				open.forEach((d, i) => {
					d.hours =
						(Math.floor(quarters / open.length) + (i < quarters % open.length ? 1 : 0)) / 4;
				});
			}
		}

		const key = plain(name).replace(/\s*\(\s*s\s*\)$/, " (s)");
		const earlier = rows.get(key);
		if (!earlier) {
			rows.set(key, { key, name, isStudent: STUDENT_MARK.test(name), days });
			continue;
		}
		earlier.days = earlier.days.map((day, i) => {
			const other = days[i];
			if (!day || !other) return day ?? other;
			return {
				kind: "double",
				options: [...(day.kind === "double" ? day.options : [day]), other],
			};
		});
	}

	const title = textOf(sheet.getCell(1, 1)).trim() || sheet.name.trim();
	return {
		id: weekIdOfDate(header.monday),
		title,
		monday: header.monday,
		rows: [...rows.values()],
	};
}

/** The weeks in a workbook, oldest first. Hidden sheets stay unread: they are the archive. */
export function readWorkbook(workbook: ExcelJS.Workbook): ExcelWeek[] {
	const weeks = new Map<string, ExcelWeek>();
	for (const sheet of workbook.worksheets) {
		if (sheet.state !== "visible") continue;
		const week = readSheet(sheet);
		if (week && !weeks.get(week.id)?.rows.length) weeks.set(week.id, week);
	}
	return [...weeks.values()].sort((a, b) => a.monday.localeCompare(b.monday));
}

/** Largest Excel the app opens. The manager's own, with a year of weeks, is under 4 MB. */
export const MAX_EXCEL_BYTES = 15 * 1024 * 1024;

export async function readExcelFile(data: ArrayBuffer): Promise<ExcelWeek[]> {
	const ExcelJS = (await import("exceljs")).default;
	const workbook = new ExcelJS.Workbook();
	await workbook.xlsx.load(data);
	return readWorkbook(workbook);
}

// ── From Excel to planner ───────────────────────────────────────────────────

export const dayId = (weekId: string, rowKey: string, day: number) => `${weekId}|${rowKey}|${day}`;

const dateOn = (week: ExcelWeek, day: number) =>
	format(addDays(parseISO(week.monday), day), "yyyy-MM-dd");

export type UnclearDay = {
	id: string;
	name: string;
	date: string;
	cell: ExcelNote | ExcelDouble;
};
export type UnclearPlace = {
	place: string;
	colour: string | null;
	count: number;
	names: string[];
};

/** The cell to use for a day, after the manager chose between two rows. */
function chosenCell(cell: ExcelCell | null, choice: DayChoice | undefined): ExcelCell | null {
	if (cell?.kind !== "double") return cell;
	return choice?.do === "pick" ? cell.options[choice.index] : null;
}

/** Everything the app needs the manager for, in the rows that will be copied. */
export function findUnclear(weeks: ExcelWeek[], choices: ImportChoices, stores: Store[]) {
	const days: UnclearDay[] = [];
	const places = new Map<string, UnclearPlace>();
	for (const week of weeks) {
		for (const row of week.rows) {
			if (choices.people[row.key] === "skip") continue;
			row.days.forEach((original, i) => {
				const id = dayId(week.id, row.key, i);
				if (original?.kind === "note" || original?.kind === "double") {
					days.push({ id, name: niceName(row.name), date: dateOn(week, i), cell: original });
				}
				const cell = chosenCell(original, choices.days[id]);
				if (cell?.kind !== "shift" || storeForPlace(cell.place, stores)) return;
				const found = places.get(cell.place);
				const name = niceName(row.name);
				if (!found) {
					places.set(cell.place, {
						place: cell.place,
						colour: cell.colour,
						count: 1,
						names: [name],
					});
				} else {
					found.count++;
					if (!found.names.includes(name)) found.names.push(name);
				}
			});
		}
	}
	return { days, places: [...places.values()] };
}

export type BuiltWeek = {
	/** What `saveWeekSchedule` takes. */
	assignments: Record<string, Record<string, ShiftAssignment>>;
	people: number;
	shifts: number;
	absences: number;
	hours: number;
	/** Shifts whose hours in the Excel don't fit their times. */
	hoursDiffer: string[];
	/** Words the planner has no place for. */
	lostNotes: string[];
};

/**
 * One week as planner shifts, with every choice applied. Rows for people who
 * are still to be added sit under "new:" and their row key.
 */
export function buildWeek(week: ExcelWeek, choices: ImportChoices, stores: Store[]): BuiltWeek {
	const built: BuiltWeek = {
		assignments: {},
		people: 0,
		shifts: 0,
		absences: 0,
		hours: 0,
		hoursDiffer: [],
		lostNotes: [],
	};
	const other = stores.find(isOtherStore);

	for (const row of week.rows) {
		const person = choices.people[row.key];
		if (!person || person === "skip") continue;
		const email = person === "new" ? `new:${row.key}` : person;
		const days: Record<string, ShiftAssignment> = {};

		row.days.forEach((original, i) => {
			const choice = choices.days[dayId(week.id, row.key, i)];
			const cell = chosenCell(original, choice);
			if (!cell) return;
			const date = dateOn(week, i);
			const where = `${niceName(row.name)}, ${format(parseISO(date), "EEE d MMM")}`;
			const absent = (type: AbsenceType, hours: number): ShiftAssignment => ({
				storeId: null,
				start: "",
				end: "",
				hours: 0,
				absenceType: type,
				absenceHours: hours,
			});

			if (cell.kind === "absence") {
				days[date] = absent(cell.type, cell.hours ?? 0);
			} else if (cell.kind === "shift") {
				const storeId = storeForPlace(cell.place, stores)?.id ?? choices.places[cell.place];
				if (storeId == null) return;
				const isOther = storeId === other?.id;
				days[date] = {
					storeId,
					start: cell.start,
					end: cell.end,
					hours: cell.hours,
					customStoreName: isOther && cell.text ? niceName(cell.text) : undefined,
					absenceType: cell.absence?.type,
					absenceHours: cell.absence?.hours,
				};
				if (cell.hoursDiffer) built.hoursDiffer.push(where);
				if (cell.text && !isOther) built.lostNotes.push(`${cell.text} (${where})`);
			} else if (choice?.do === "shift") {
				days[date] = {
					storeId: choice.storeId,
					start: choice.start,
					end: choice.end,
					hours: netShiftHours(choice.start, choice.end),
				};
			} else if (choice?.do === "absence") {
				days[date] = absent(choice.type, 0);
			}
		});

		const filled = Object.values(days);
		if (filled.length === 0) continue;
		built.assignments[email] = days;
		built.people++;
		built.shifts += filled.filter((d) => d.storeId != null).length;
		built.absences += filled.filter((d) => d.absenceType).length;
		built.hours += filled.reduce((sum, d) => sum + d.hours, 0);
	}
	return built;
}
