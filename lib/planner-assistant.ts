import type { AbsenceType, DayAvailability, Shift, User } from "@/types";
import { netShiftHours } from "@/help_functions";
import { ABSENCES } from "@/lib/absences";
import { suggestedWindow } from "@/lib/planner-fill";
import { shiftFitsAvailability, type ShiftSlots, type ShiftWindow } from "@/lib/shift-slots";

/**
 * The rules behind the planner's assistant box.
 *
 * The AI only turns the manager's sentence into requests (action/planner-assistant.ts).
 * Who can take a shift is decided here, and nothing changes until the manager applies it.
 */

export type DaySlot = Exclude<DayAvailability, "not_available">;

export type AssistantRequest =
	/** Someone can't work: take their shifts away and, if asked, find someone else. */
	| {
			type: "absent";
			email: string;
			days: string[];
			reason: AbsenceType | "off";
			replace: boolean;
			prefer: string | null;
	  }
	/** More people in a store. Without times, each person gets the hours that suit them. */
	| {
			type: "add";
			storeId: number;
			days: string[];
			count: number;
			window: ShiftWindow | null;
			slot: DaySlot | null;
			prefer: string[];
	  }
	/** Who is still free? */
	| { type: "free"; days: string[] };

export type AssistantAnswer =
	| { kind: "requests"; requests: AssistantRequest[] }
	| { kind: "plan"; startOver: boolean }
	| { kind: "unclear"; message: string };

export type AssistantRow = {
	user: User;
	days: Record<string, { availability: DayAvailability }>;
	targetHours: number | null;
};

export type Candidate = {
	email: string;
	group: "student" | "employee";
	/** The shift this person would get. */
	window: ShiftWindow;
	hours: number;
	/** Hours a student still wants after this shift; negative when it is more than they asked. */
	hoursLeft: number | null;
	/** The shift this person would leave to take this one. */
	leaves: Shift | null;
};

export type ProposalLine =
	| { kind: "info"; text: string }
	| {
			kind: "fill";
			key: string;
			dayKey: string;
			storeId: number;
			customStoreName: string | null;
			/** Set when the hours are the same for everyone. */
			window: ShiftWindow | null;
			candidates: Candidate[];
			chosen: Candidate | null;
	  }
	| { kind: "free"; dayKey: string; students: FreePerson[]; employees: string[] };

export type FreePerson = { email: string; availability: DaySlot; hoursLeft: number };

export type Proposal = {
	lines: ProposalLine[];
	/** The week as it would become. */
	shifts: Shift[];
	/** "email|day" of everything that changes. */
	changed: Set<string>;
};

export const slotKey = (email: string, dayKey: string) => `${email}|${dayKey}`;

type Input = {
	requests: AssistantRequest[];
	/** The manager's own choices per line; "" means nobody. */
	picks: Record<string, string>;
	/** Only the shifts of the week on screen. */
	weekShifts: Shift[];
	rows: AssistantRow[];
	slots: ShiftSlots;
	nameOf: (email: string) => string;
	dayName: (dayKey: string) => string;
};

/** Students who aren't approved yet are never suggested. */
const isPending = (u: User) => u.role === "student" && !u.allowed;

const isAvailable = (a: DayAvailability | undefined): a is DaySlot => !!a && a !== "not_available";

const workedHours = (shifts: Shift[], email: string) =>
	shifts
		.filter((s) => s.email === email && s.store_id != null)
		.reduce((sum, s) => sum + s.hours, 0);

export function buildProposal(input: Input): Proposal {
	const { requests, picks, weekShifts, rows, slots, nameOf, dayName } = input;
	const lines: ProposalLine[] = [];
	const rowByEmail = new Map(rows.map((r) => [r.user.email, r]));
	let plan = [...weekShifts];

	const shiftOf = (email: string, day: string) =>
		plan.find((s) => s.email === email && s.shift_date === day);
	const put = (shift: Shift) => {
		plan = [
			...plan.filter((s) => s.email !== shift.email || s.shift_date !== shift.shift_date),
			shift,
		];
	};
	const tempId = () => Math.min(0, ...plan.map((s) => s.id), ...weekShifts.map((s) => s.id)) - 1;

	// Every absence first, so nobody is suggested on a day they turn out to be away.
	const away = new Set<string>();
	const open: {
		key: string;
		dayKey: string;
		storeId: number;
		customStoreName: string | null;
		window: ShiftWindow | null;
		hours: number | null;
		prefer: string | null;
	}[] = [];

	requests.forEach((request, index) => {
		if (request.type !== "absent") return;
		const name = nameOf(request.email);
		for (const day of request.days) {
			away.add(slotKey(request.email, day));
			const shift = shiftOf(request.email, day);
			const worked = shift?.store_id != null ? shift : null;

			if (request.reason !== "off") {
				// Employees keep the hours they would have worked, so their contract adds up.
				const employee = rowByEmail.get(request.email)?.user.role !== "student";
				const hours = worked && employee ? worked.hours : 0;
				put({
					id: shift?.id ?? tempId(),
					email: request.email,
					shift_date: day,
					store_id: null,
					start_time: "",
					end_time: "",
					hours: 0,
					custom_store_name: null,
					absence_type: request.reason,
					absence_hours: hours,
					source: "manual",
				});
				lines.push({
					kind: "info",
					text: `${name} on ${dayName(day)}: ${ABSENCES[request.reason].label.toLowerCase()}${worked ? "" : " (had no shift)"}`,
				});
			} else if (worked) {
				plan = plan.filter((s) => s !== worked);
				lines.push({ kind: "info", text: `${name} is off on ${dayName(day)}` });
			} else {
				lines.push({ kind: "info", text: `${name} already has no shift on ${dayName(day)}` });
			}

			if (worked && request.replace) {
				open.push({
					key: `${index}|${day}`,
					dayKey: day,
					storeId: worked.store_id!,
					customStoreName: worked.custom_store_name ?? null,
					window: { start: worked.start_time, end: worked.end_time },
					hours: worked.hours,
					prefer: request.prefer,
				});
			}
		}
	});

	requests.forEach((request, index) => {
		if (request.type !== "add") return;
		for (const day of request.days) {
			for (let n = 0; n < request.count; n++) {
				open.push({
					key: `${index}|${day}|${n}`,
					dayKey: day,
					storeId: request.storeId,
					customStoreName: null,
					window: request.window ?? (request.slot ? slots[request.slot] : null),
					hours: null,
					prefer: request.prefer[n] ?? null,
				});
			}
		}
	});

	// People the manager named or picked elsewhere on the same day are not suggested twice.
	const spokenFor = (key: string, email: string, day: string) =>
		open.some(
			(o) =>
				o.key !== key && o.dayKey === day && (picks[o.key] ?? o.prefer ?? "") === email,
		);

	for (const o of open) {
		const candidates: Candidate[] = [];
		for (const { user, days, targetHours } of rows) {
			if (user.role === "admin" || isPending(user) || away.has(slotKey(user.email, o.dayKey))) continue;
			const current = shiftOf(user.email, o.dayKey);

			if (user.role === "fix") {
				if (current && (current.store_id == null || current.store_id === o.storeId)) continue;
				const window = o.window ?? slots.regular;
				candidates.push({
					email: user.email,
					group: "employee",
					window,
					hours: o.hours ?? netShiftHours(window.start, window.end),
					hoursLeft: null,
					leaves: current ?? null,
				});
				continue;
			}

			const availability = days[o.dayKey]?.availability;
			if (current || !isAvailable(availability)) continue;
			const window = o.window ?? suggestedWindow(availability, slots);
			if (!shiftFitsAvailability(availability, window.start, window.end, slots)) continue;
			const hours = o.hours ?? netShiftHours(window.start, window.end);
			candidates.push({
				email: user.email,
				group: "student",
				window,
				hours,
				hoursLeft: (targetHours ?? 0) - workedHours(plan, user.email) - hours,
				leaves: null,
			});
		}
		// Students first, those with the most hours left on top.
		candidates.sort(
			(a, b) =>
				Number(a.group === "employee") - Number(b.group === "employee") ||
				(b.hoursLeft ?? 0) - (a.hoursLeft ?? 0) ||
				nameOf(a.email).localeCompare(nameOf(b.email)),
		);

		const find = (email: string | null | undefined) =>
			email ? candidates.find((c) => c.email === email) : undefined;
		const picked = picks[o.key];
		const chosen =
			picked === ""
				? null
				: (find(picked) ??
					find(o.prefer) ??
					// Employees, and students over their hours, are only ever the manager's choice.
					candidates.find(
						(c) =>
							c.group === "student" &&
							(c.hoursLeft ?? 0) >= 0 &&
							!spokenFor(o.key, c.email, o.dayKey),
					) ??
					null);

		if (o.prefer && !find(o.prefer)) {
			lines.push({
				kind: "info",
				text: `${nameOf(o.prefer)} can't take the shift on ${dayName(o.dayKey)}`,
			});
		}
		if (chosen) {
			put({
				id: chosen.leaves?.id ?? tempId(),
				email: chosen.email,
				shift_date: o.dayKey,
				store_id: o.storeId,
				start_time: chosen.window.start,
				end_time: chosen.window.end,
				hours: chosen.hours,
				custom_store_name: o.customStoreName,
				absence_type: null,
				absence_hours: null,
				source: "manual",
			});
		}
		lines.push({
			kind: "fill",
			key: o.key,
			dayKey: o.dayKey,
			storeId: o.storeId,
			customStoreName: o.customStoreName,
			window: o.window,
			candidates,
			chosen,
		});
	}

	for (const request of requests) {
		if (request.type !== "free") continue;
		for (const day of request.days) {
			const free = rows.filter(
				(r) => !shiftOf(r.user.email, day) && !away.has(slotKey(r.user.email, day)),
			);
			lines.push({
				kind: "free",
				dayKey: day,
				students: free
					.flatMap(({ user, days, targetHours }): FreePerson[] => {
						const availability = days[day]?.availability;
						if (user.role !== "student" || isPending(user) || !isAvailable(availability)) return [];
						const hoursLeft = (targetHours ?? 0) - workedHours(plan, user.email);
						return hoursLeft > 0 ? [{ email: user.email, availability, hoursLeft }] : [];
					})
					.sort((a, b) => b.hoursLeft - a.hoursLeft),
				employees: free.filter((r) => r.user.role === "fix").map((r) => r.user.email),
			});
		}
	}

	return { lines, shifts: plan, changed: changedSlots(weekShifts, plan) };
}

/** Adds what the AI planned, leaving every day that already holds something alone. */
export function planProposal(
	weekShifts: Shift[],
	planned: Shift[],
	startOver: boolean,
): Pick<Proposal, "shifts" | "changed"> {
	const kept = keptShifts(weekShifts, startOver);
	const taken = new Set(kept.map((s) => slotKey(s.email, s.shift_date)));
	const shifts = [...kept, ...planned.filter((s) => !taken.has(slotKey(s.email, s.shift_date)))];
	return { shifts, changed: changedSlots(weekShifts, shifts) };
}

/** Starting over still keeps absences: someone who is sick stays sick. */
export const keptShifts = (weekShifts: Shift[], startOver: boolean) =>
	startOver ? weekShifts.filter((s) => s.absence_type) : weekShifts;

function changedSlots(before: Shift[], after: Shift[]) {
	const had = new Set(before);
	const has = new Set(after);
	return new Set(
		[...before.filter((s) => !has.has(s)), ...after.filter((s) => !had.has(s))].map((s) =>
			slotKey(s.email, s.shift_date),
		),
	);
}

/**
 * Takes an applied proposal back, except on days edited since then:
 * those are the manager's own.
 */
export function undoProposal(current: Shift[], before: Shift[], proposal: Pick<Proposal, "shifts" | "changed">) {
	const at = (list: Shift[], key: string) =>
		list.find((s) => slotKey(s.email, s.shift_date) === key);
	let next = current;
	for (const key of proposal.changed) {
		const applied = at(proposal.shifts, key);
		if (at(current, key) !== applied) continue;
		const old = at(before, key);
		next = next.filter((s) => s !== applied);
		if (old) next = [...next, old];
	}
	return next;
}
