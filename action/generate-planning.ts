"use server";

import type { DayAvailability, Store, Shift } from "@/types";
import { getShiftAbsenceHours, isOtherStore, netShiftHours } from "@/help_functions";
import { aiLimitProblem, getShiftSlots, logAiGeneration } from "@/action/supabase";
import { aiIsSetUp, askAi, explainAiError, firstAiModel } from "@/lib/ai";
import {
  DEFAULT_SHIFT_SLOTS,
  SHIFT_SLOTS,
  SHIFT_SLOT_LABELS,
  sameWindow,
  shiftFitsAvailability,
  startFitsAvailability,
  type ShiftSlots,
} from "@/lib/shift-slots";
import { requireAdmin } from "@/lib/auth-guards";
import { balanceDays, balanceStores, usualStaff, wishesIn } from "@/lib/store-staffing";

type TimetableEntry = {
  day_of_week: number; // 0 = Mon, 6 = Sun
  start_time: string;
  end_time: string;
  store_id: number | null; // null = use the employee's default store
};

type FixUser = {
  email: string;
  name: string;
  store_id: number | null;
  contract_hours: number | null;
  timetable: TimetableEntry[];
};

type StudentAvailability = {
  email: string;
  name: string;
  days: Record<string, string>;
  desiredHours: number;
};

type GeneratedShift = {
  email: string;
  shift_date: string;
  store_id: number;
  start_time: string;
  end_time: string;
  hours: number;
};

/** A shift as the model returns it, before its person number is turned into an email. */
type AiShift = Omit<GeneratedShift, "email"> & { person: number };

/** The model knows people by number, so email addresses never leave the app. */
type PersonNumber = (email: string) => number;

const SYSTEM_PROMPT = `You are a staff scheduling assistant for Neuhaus chocolate shops in Brussels.

Your job is to generate a weekly shift schedule. You will receive:
- A list of stores with their IDs and the usual number of people per weekday
- A list of fix (permanent) employees, each with a personal timetable (days, times, store)
- A list of student employees with their availability for each day and desired hours
- The 7 date keys (Mon–Sun) for the week
- An optional note from the manager with extra constraints

The times and staffing levels in these rules are measured from two years of this
manager's own plannings (87 weeks, ~10,400 shifts). Prefer them over generic
assumptions about retail hours.

Rules:
1. Fix employees must follow their personal timetable:
   - Only schedule them on the days listed in their timetable.
   - Days marked FIXED have settled hours — use those start/end times exactly.
   - Days marked FLEXIBLE are days the employee works, but whose hours are not
     settled. Size those shifts so the employee's week totals exactly their
     contract hours, after subtracting what the FIXED days already account for.
     The per-employee line states the remaining hours. Shifts on flexible days may
     be different lengths, and you need not use every flexible day — reaching the
     contract total matters more than filling every day.
   - Never exceed a fix employee's contract hours, and do not leave them short.
   - If a timetable entry has a store_id, use that store for that day; otherwise use their default store.
2. If a fix employee has NO timetable, do not invent a full week for them. Each such
   employee is annotated with a target number of days — schedule exactly that many
   days at their default store, spread sensibly across the week, using the fix
   windows in rule 5. Never schedule anyone 7 days a week: real fix staff here work
   between 3.5 and 5 days.
3. Students should ONLY be scheduled on days they are available (morning, afternoon,
   or whole_day). Never schedule a student on a day marked "not_available".
4. Respect each student's desired hours as closely as possible — don't go over.
5. Use the shift windows that actually occur in this business. Pick the closest
   listed window rather than inventing times:
   - Student morning: 09:30–13:30, 10:30–16:00, 10:00–16:30
   - Student afternoon: 16:00–21:00 (by far the most common), 16:00–20:00, 17:00–21:00
   - Student whole day: 13:45–20:15, 10:45–19:15, 12:15–20:15
   - Fix staff: 09:30–17:30 (most common), 12:15–20:15, 13:15–21:15, 12:00–20:00, 09:30–18:00
6. Coverage: STORES lists the usual number of people per store for each weekday, counted
   in the manager's own plannings. Aim for those numbers. They differ a lot per store:
   the biggest store needs about three times as many people as the others.
   Usually there are not enough people to reach all of them. Then first give every store
   someone on every day, and after that fill the stores in proportion: a store that
   usually has 6 people gets twice as many as a store that usually has 3.
   Spread people over the days in the same way, following the totals per day. Student
   shifts peak at the WEEKEND: across two years they were Sun 703, Sat 659, Wed 407,
   Fri 405, Mon 380, Thu 361, Tue 335.
   Roughly right is enough: do not count or correct per store and day. The app evens that
   out afterwards. What matters most is that everyone gets their hours.
7. Breaks — two conditions, both must hold for 30min to be deducted:
   (a) the shift starts BEFORE 16:00, and (b) it is longer than 5h gross.
   A shift starting at 16:00 or later NEVER has a break, however long it runs,
   because staff start leaving between 18:00 and 20:00 and the store would be left
   short. So: 09:30–17:30 = 7h30 net, 09:30–18:00 = 8h net, 16:00–22:00 = 6h net
   (no break), 16:00–21:00 = 5h net, 10:00–15:00 = 5h net.
   The "hours" field you return must be NET hours.
8. Use ONLY the store ids listed under STORES. Never invent an id, and never fall back
   to some other store: if a store is not listed, it is not available this week.
9. The manager's note takes priority over general rules when there's a conflict.

Return a JSON array of shift objects. Each object must have exactly these fields:
- person (number — the person number given with each name below)
- shift_date (string, format "YYYY-MM-DD")
- store_id (number)
- start_time (string, format "HH:MM")
- end_time (string, format "HH:MM")
- hours (number — net hours after break deduction)

Return ONLY the JSON array, no markdown, no explanation.`;

/**
 * Hours the manager chose themselves outrank the measured windows in rule 5.
 * Empty while everything is on its default, so the benchmarked prompt is unchanged.
 */
function chosenHours(slots: ShiftSlots): string {
  const changed = SHIFT_SLOTS.filter((s) => !sameWindow(slots[s], DEFAULT_SHIFT_SLOTS[s]));
  if (changed.length === 0) return "";
  const lines = changed.map(
    (s) =>
      `- ${s === "regular" ? "Fix staff" : `Student ${SHIFT_SLOT_LABELS[s].toLowerCase()}`}: ${slots[s].start}–${slots[s].end}`,
  );
  return `

The manager has set these standard hours. For these groups they REPLACE the windows
listed in rule 5, so use them instead. FIXED timetable days still keep their own times,
and FLEXIBLE days are still sized to reach the contract hours.
${lines.join("\n")}`;
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * How many days to schedule a fix employee who has no timetable yet.
 * Measured range is 3.5–4.9 days/week; contract hours divided by a typical ~8h
 * shift reproduces that well (38h → 5, 30h → 4, 19–20h → 2–3).
 */
function fallbackDayCount(contractHours: number | null): number {
  if (contractHours == null) return 4;
  return Math.min(5, Math.max(2, Math.round(contractHours / 8)));
}

function formatFixUser(
  u: FixUser,
  weekDayKeys: string[],
  slots: ShiftSlots,
  numberOf: PersonNumber,
): string {
  const contractStr = u.contract_hours != null ? ` — contract: ${u.contract_hours}h/week` : "";
  const header = `- ${u.name} (person ${numberOf(u.email)}), default store_id: ${u.store_id ?? "none"}${contractStr}`;

  if (u.timetable.length === 0) {
    const days = fallbackDayCount(u.contract_hours);
    return `${header}\n  No timetable set — schedule exactly ${days} day(s) this week at their default store, using the fix windows from rule 5. Do NOT schedule all 7 days.`;
  }

  const label = (t: TimetableEntry) => {
    const storeStr = t.store_id != null ? `store_id ${t.store_id}` : "default store";
    return `${weekDayKeys[t.day_of_week]} (${DAY_NAMES[t.day_of_week]}) at ${storeStr}`;
  };

  // A timetable entry with no times is a day the employee works, but whose hours
  // are not fixed — those days absorb whatever is left of the contract.
  const fixed = u.timetable.filter((t) => t.start_time && t.end_time);
  const flexible = u.timetable.filter((t) => !t.start_time || !t.end_time);

  const lines = fixed.map((t) => `  FIXED  ${label(t)}: ${t.start_time}–${t.end_time}`);

  if (flexible.length > 0) {
    const days = flexible.map((t) => `  FLEXIBLE  ${label(t)}`).join("\n");
    if (u.contract_hours != null) {
      const committed = fixed.reduce((sum, t) => sum + netShiftHours(t.start_time, t.end_time), 0);
      const remaining = Math.max(0, u.contract_hours - committed);
      lines.push(days);
      lines.push(
        `  → The FIXED days above account for ${committed}h of this employee's ${u.contract_hours}h contract.` +
          ` Distribute the remaining ${remaining}h (net) across the FLEXIBLE days so the week totals exactly ${u.contract_hours}h.` +
          ` You do not have to use every flexible day, and the shifts may be different lengths.`,
      );
    } else {
      lines.push(days);
      lines.push(
        `  → No contract hours on record, so use a fix window from rule 5 (default ${slots.regular.start}–${slots.regular.end}) on the FLEXIBLE days.`,
      );
    }
  }

  return `${header}\n${lines.join("\n")}`;
}

/** What everyone already has this week, absences included: those count towards a contract. */
function plannedHours(planned: Shift[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const s of planned) {
    const hours = (s.store_id != null ? s.hours : 0) + getShiftAbsenceHours(s);
    totals.set(s.email, (totals.get(s.email) ?? 0) + hours);
  }
  return totals;
}

/** Empty for an empty week, so the benchmarked prompt is unchanged there. */
function formatPlanned(
  planned: Shift[],
  stores: Store[],
  fixUsers: FixUser[],
  students: StudentAvailability[],
  weekDayKeys: string[],
  numberOf: PersonNumber,
): string {
  if (planned.length === 0) return "";
  const lines = planned.map((s) => {
    const store = stores.find((x) => x.id === s.store_id);
    const work = store ? `store_id ${store.id}, ${s.start_time}–${s.end_time}, ${s.hours}h` : "";
    const away = s.absence_type ? `absent (${s.absence_type}), ${getShiftAbsenceHours(s)}h` : "";
    return `- person ${numberOf(s.email)}, ${s.shift_date}: ${[work, away].filter(Boolean).join(" + ")}`;
  });
  const totals = plannedHours(planned);
  const left = [
    ...fixUsers.map((u) => ({ email: u.email, limit: u.contract_hours })),
    ...students.map((s) => ({ email: s.email, limit: s.desiredHours })),
  ].flatMap(({ email, limit }) => {
    if (limit == null) return [];
    const hours = Math.max(0, limit - (totals.get(email) ?? 0));
    return `- person ${numberOf(email)}: ${hours > 0 ? `${hours}h` : "0h, give no more shifts"}`;
  });
  // Without this the model can't tell which stores and days still miss people.
  const headcount = stores.map((store) => {
    const days = weekDayKeys.map((day, i) => {
      const people = planned.filter((s) => s.store_id === store.id && s.shift_date === day);
      return `${DAY_NAMES[i]} ${people.length}`;
    });
    return `- ${store.name} (id: ${store.id}): ${days.join(", ")}`;
  });
  return `ALREADY PLANNED (these stay as they are):
${lines.join("\n")}

Only add what is still missing. Do NOT return the shifts above, and never give someone a
second shift on a day listed above. Return [] if nothing is missing.

PEOPLE PER STORE SO FAR:
${headcount.join("\n")}
First give every store that has 0 people on a day someone for that day, in all stores.
Then keep adding people on the days and in the stores that are, in proportion, furthest
below their usual number of people, until
everyone's hours below are used up as far as their days allow. One person per store is
the minimum, not the goal: a week where someone still has 4 hours or more left and a
free day they can work is not finished.
Never make a shift shorter than 4 hours: leave the hours unused instead.

HOURS EACH PERSON HAS LEFT THIS WEEK (never go over):
${left.join("\n")}

`;
}

const perDay = (numbers: number[]) => DAY_NAMES.map((day, i) => `${day} ${numbers[i]}`).join(", ");

function formatStores(stores: Store[]): string {
  const lines = stores.map((s) => `- ${s.name} (id: ${s.id}), usual people: ${perDay(usualStaff(s))}`);
  const totals = DAY_NAMES.map((_, i) => stores.reduce((sum, s) => sum + usualStaff(s)[i], 0));
  return `${lines.join("\n")}\nAll stores together: ${perDay(totals)}`;
}

/**
 * Drop shifts that contradict the inputs, and collect warnings for the ones that
 * are merely questionable. Hard violations are removed because a schedule
 * containing them is not usable; soft ones are kept so the manager decides.
 */
function validateShifts(
  generated: GeneratedShift[],
  stores: Store[],
  fixUsers: FixUser[],
  studentAvailabilities: StudentAvailability[],
  slots: ShiftSlots,
  /** What the week already holds; it counts for everyone's hours. */
  planned: Shift[],
): { kept: GeneratedShift[]; warnings: string[] } {
  const validStoreIds = new Set(stores.map((s) => s.id));
  const studentByEmail = new Map(studentAvailabilities.map((s) => [s.email, s]));
  const fixByEmail = new Map(fixUsers.map((u) => [u.email, u]));

  const warnings: string[] = [];
  const seen = new Set(planned.map((s) => `${s.email}|${s.shift_date}`));
  const kept: GeneratedShift[] = [];
  const running = plannedHours(planned);
  let overHours = 0;

  for (const g of generated) {
    const student = studentByEmail.get(g.email);
    const fix = fixByEmail.get(g.email);

    if (!student && !fix) continue; // a person the model invented
    if (!validStoreIds.has(g.store_id)) continue;

    const dayKey = `${g.email}|${g.shift_date}`;
    if (seen.has(dayKey)) continue; // two shifts for one person on one day

    if (student) {
      const avail = student.days[g.shift_date];
      if (!avail || avail === "not_available") continue;
      // The model sometimes writes "9:30"; the comparison needs "09:30".
      const start = g.start_time.padStart(5, "0");
      if (!startFitsAvailability(avail as DayAvailability, start, slots)) continue;
    }

    // Recompute hours rather than trusting the model's arithmetic: it reliably
    // deducts breaks the manager would not take (from 5h shifts, and from late
    // shifts of any length).
    // These numbers drive the contract/desired-hours checks below, so a wrong
    // one produces a wrong warning.
    const hours = netShiftHours(g.start_time, g.end_time) || g.hours;

    // Filling up a week must not push people over their hours. In an empty week going
    // over is only a warning, so the manager sees the whole proposal.
    if (planned.length > 0) {
      const limit = student ? student.desiredHours : fix?.contract_hours;
      const total = (running.get(g.email) ?? 0) + hours;
      // Half an hour of slack for how breaks are rounded.
      if (limit != null && total > limit + 0.5) {
        overHours++;
        continue;
      }
      running.set(g.email, total);
    }

    seen.add(dayKey);
    kept.push({ ...g, hours });
  }

  const dropped = generated.length - kept.length - overHours;
  if (dropped > 0) {
    warnings.push(
      `${dropped} suggested shift${dropped === 1 ? "" : "s"} left out: not available, or already working that day`,
    );
  }

  const totals = plannedHours(planned);
  for (const g of kept) {
    totals.set(g.email, (totals.get(g.email) ?? 0) + (g.hours || 0));
  }

  for (const [email, total] of totals) {
    const student = studentByEmail.get(email);
    if (student && total > student.desiredHours) {
      warnings.push(`${student.name}: ${total}h scheduled but ${student.desiredHours}h requested`);
      continue;
    }
    // Fix employees should land ON their contract, not merely under it — flexible
    // timetable days exist precisely to make up the difference. Half an hour of
    // slack absorbs break-rule rounding without warning about it.
    const fix = fixByEmail.get(email);
    if (fix?.contract_hours != null && Math.abs(total - fix.contract_hours) > 0.5) {
      const dir = total > fix.contract_hours ? "over" : "under";
      warnings.push(`${fix.name}: ${total}h scheduled, ${dir} the ${fix.contract_hours}h contract`);
    }
  }

  return { kept, warnings };
}

export async function generatePlanning({
  stores,
  fixUsers,
  studentAvailabilities,
  weekDayKeys,
  managerNote,
  weekId,
  planned = [],
}: {
  stores: Store[];
  fixUsers: FixUser[];
  studentAvailabilities: StudentAvailability[];
  weekDayKeys: string[];
  managerNote: string;
  weekId?: string;
  /** Shifts and absences to keep: only the rest of the week is planned. */
  planned?: Shift[];
}): Promise<{ shifts: Shift[]; error?: string; warnings?: string[] }> {
  await requireAdmin();
  if (!aiIsSetUp()) {
    return { shifts: [], error: "Planning with AI isn't set up yet: its AI key is missing." };
  }
  const limitProblem = await aiLimitProblem();
  if (limitProblem) return { shifts: [], error: limitProblem };

  const slots = await getShiftSlots();

  // The "Other" store only means anything next to a free-text custom_store_name that an
  // admin types by hand, so the model must never pick it. Dropping it from the input
  // here — rather than filtering its shifts out afterwards — leaves it no id to choose
  // and nothing to discard.
  const schedulableStores = stores.filter((s) => !isOtherStore(s));

  const emails = [
    ...new Set([...fixUsers, ...studentAvailabilities, ...planned].map((p) => p.email)),
  ];
  const numberOf: PersonNumber = (email) => emails.indexOf(email) + 1;

  const userMessage = `
STORES:
${formatStores(schedulableStores)}

FIX EMPLOYEES (permanent staff — follow timetable exactly):
${fixUsers.map((u) => formatFixUser(u, weekDayKeys, slots, numberOf)).join("\n")}

STUDENTS WITH AVAILABILITY:
${studentAvailabilities
  .map((s) => {
    const daysList = Object.entries(s.days)
      .map(([date, avail]) => `  ${date}: ${avail}`)
      .join("\n");
    return `- ${s.name} (person ${numberOf(s.email)}), wants ${s.desiredHours}h:\n${daysList}`;
  })
  .join("\n")}

WEEK DATES (Mon→Sun): ${weekDayKeys.join(", ")}

${formatPlanned(planned, schedulableStores, fixUsers, studentAvailabilities, weekDayKeys, numberOf)}${managerNote ? `MANAGER NOTE:\n${managerNote}` : "No additional notes from manager."}

Generate the schedule now.`;

  const startedAt = Date.now();
  let model = firstAiModel();
  try {
    const { text, backupReason, ...reply } = await askAi({
      system: SYSTEM_PROMPT + chosenHours(slots),
      message: userMessage,
      timeoutMs: 110_000,
    });
    model = reply.model;

    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      // The request still reached the provider and still cost a unit of quota,
      // so it has to be logged even though nothing usable came back.
      await logAiGeneration({
        weekId,
        model,
        outcome: "error",
        durationMs: Date.now() - startedAt,
        error: "Response contained no JSON array",
      });
      return { shifts: [], error: "Could not parse response from AI" };
    }

    const answer: AiShift[] = JSON.parse(jsonMatch[0]);
    // An unknown number gets no email, and validateShifts leaves that shift out.
    const generated: GeneratedShift[] = answer.map(({ person, ...shift }) => ({
      ...shift,
      email: emails[person - 1] ?? "",
    }));

    const { kept, warnings } = validateShifts(
      generated,
      schedulableStores,
      fixUsers,
      studentAvailabilities,
      slots,
      planned,
    );

    await logAiGeneration({
      weekId,
      model,
      outcome: "success",
      shiftsKept: kept.length,
      durationMs: Date.now() - startedAt,
      error: backupReason,
    });

    // The model is good at who can work when, but not at counting people per day and per
    // store. Fixed rules do that, except where the manager's sentence already decides it.
    const studentByEmail = new Map(studentAvailabilities.map((s) => [s.email, s]));
    const wishes = wishesIn(
      managerNote,
      schedulableStores,
      [...fixUsers, ...studentAvailabilities].map((p) => p.name),
    );
    const week = { stores: schedulableStores, weekDayKeys, planned };
    const spread = wishes.keepDays
      ? kept
      : balanceDays(kept, {
          ...week,
          canWork: (s, day) => {
            const availability = studentByEmail.get(s.email)?.days[day];
            return shiftFitsAvailability(
              availability as DayAvailability | undefined,
              s.start_time.padStart(5, "0"),
              s.end_time.padStart(5, "0"),
              slots,
            );
          },
        });
    const placed = balanceStores(spread, {
      ...week,
      canMove: (s) =>
        studentByEmail.has(s.email) && !wishes.keepStoresOn(weekDayKeys.indexOf(s.shift_date)),
    });

    const shifts: Shift[] = placed.map((g, i) => ({
      id: -(i + 1),
      email: g.email,
      shift_date: g.shift_date,
      store_id: g.store_id,
      start_time: g.start_time,
      end_time: g.end_time,
      hours: g.hours,
      custom_store_name: null,
      absence_type: null,
      source: "ai",
    }));

    return { shifts, warnings: warnings.length > 0 ? warnings : undefined };
  } catch (e) {
    const { outcome, reason, message } = explainAiError(e);
    console.error("Planning with AI failed:", reason);
    await logAiGeneration({
      weekId,
      model,
      outcome,
      durationMs: Date.now() - startedAt,
      error: reason,
    });
    return { shifts: [], error: message };
  }
}
