import { Availability, DayAvailability, Shift, User, Week } from "./types";
import { Sun, Sunset, Clock, X } from "lucide-react";
import { addDays, differenceInCalendarWeeks, getISOWeek, getISOWeekYear } from "date-fns";

const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase();
};

function convertToCSV(data: Availability[]) {
  const headers = Object.keys(data[0]).join(",");
  const rows = data.map((obj) => Object.values(obj).join(","));
  return [headers, ...rows].join("\n");
}

function getShiftWorkedHours(shift: Shift): number {
  return shift.store_id != null ? shift.hours : 0;
}

function getShiftAbsenceHours(shift: Shift): number {
  if (!shift.absence_type) return 0;
  if (shift.absence_hours != null) return shift.absence_hours;
  // Legacy rows (pre-migration) stored the absence amount directly in `hours`.
  return shift.store_id == null ? shift.hours : 0;
}

function getWeekDateRange(weekNumber: number, year: number) {
  // Derive the range from the ISO week start (Monday) so the label always
  // matches the Monday–Sunday span the planner and availability grid use.
  const startDate = getWeekStartDate(weekNumber, year);
  const endDate = addDays(startDate, 6);

  const format = (date: Date) =>
    date.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return `${format(startDate)} - ${format(endDate)}`;
}

/** "Jan 4 - Jan 10, 2027", with both years when a week runs over New Year. */
function getWeekDateRangeWithYear(weekNumber: number, year: number) {
  const startYear = getWeekStartDate(weekNumber, year).getFullYear();
  const endYear = addDays(getWeekStartDate(weekNumber, year), 6).getFullYear();
  const [start, end] = getWeekDateRange(weekNumber, year).split(" - ");
  return `${start}${startYear !== endYear ? `, ${startYear}` : ""} - ${end}, ${endYear}`;
}

const AVAILABILITY_STYLES: Record<
  DayAvailability,
  { label: string; short: string; icon: typeof Sun; color: string; dot: string }
> = {
  morning: {
    label: "Morning",
    short: "AM",
    icon: Sun,
    color: "text-amber-600 dark:text-amber-400",
    dot: "bg-amber-500",
  },
  afternoon: {
    label: "Afternoon",
    short: "PM",
    icon: Sunset,
    color: "text-blue-600 dark:text-blue-400",
    dot: "bg-blue-500",
  },
  whole_day: {
    label: "Full Day",
    short: "All",
    icon: Clock,
    color: "text-green-600 dark:text-green-400",
    dot: "bg-green-500",
  },
  not_available: {
    label: "Not Available",
    short: "N/A",
    icon: X,
    color: "text-muted-foreground",
    dot: "bg-muted-foreground",
  },
};

// const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const DAY_KEYS: (keyof Availability)[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

/**
 * Shifts starting from this hour never get a break: staff start leaving between
 * 18:00 and 20:00, so pulling someone off the floor for 30min would leave the
 * store short. Confirmed against two years of the manager's plannings — of the
 * 11 historical shifts starting at 16:00 that run past 5h, none took a break,
 * while 82% of those starting in the 15:00 hour did.
 */
const NO_BREAK_FROM_HOUR = 16;

/** A shift longer than this many gross hours earns a break, if it starts early enough. */
const BREAK_AFTER_GROSS_HOURS = 5;

function toMinutes(hhmm: string): number {
  const [h, m] = (hhmm || "").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function grossShiftHours(start: string, end: string): number {
  const gross = (toMinutes(end) - toMinutes(start)) / 60;
  return gross > 0 ? gross : 0;
}

/**
 * Whether 30min comes off this shift: only when it starts before 16:00 *and*
 * runs longer than 5h gross.
 */
function shiftHasBreak(start: string, end: string): boolean {
  if (toMinutes(start) >= NO_BREAK_FROM_HOUR * 60) return false;
  return grossShiftHours(start, end) > BREAK_AFTER_GROSS_HOURS;
}

/** Net (paid) hours for a shift window, after any break deduction. */
function netShiftHours(start: string, end: string): number {
  const gross = grossShiftHours(start, end);
  return shiftHasBreak(start, end) ? gross - 0.5 : gross;
}

/**
 * Gemini's daily request quota resets at midnight Pacific, not local time. A
 * counter bucketed on the Brussels date would reset nine hours early and report
 * the wrong number all evening.
 */
const QUOTA_TIME_ZONE = "America/Los_Angeles";

/** An instant's wall-clock reading in `timeZone`, encoded as a UTC epoch. */
function wallClockAsUtc(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24, // some ICU builds render midnight as hour 24
    get("minute"),
    get("second"),
  );
}

/**
 * The UTC instant of the most recent midnight in `timeZone`.
 *
 * Converges on the answer instead of applying the offset that happens to be in
 * force right now: on a DST changeover the offset at midnight differs from the
 * offset later that day, and using the latter lands an hour into the previous
 * day. Each pass re-reads the offset at the candidate instant, so two are enough.
 */
function startOfQuotaDay(now: Date = new Date(), timeZone: string = QUOTA_TIME_ZONE): Date {
  const dayMs = 24 * 60 * 60 * 1000;
  const targetMidnight = Math.floor(wallClockAsUtc(now, timeZone) / dayMs) * dayMs;

  let instant = targetMidnight;
  for (let i = 0; i < 3; i++) {
    const drift = wallClockAsUtc(new Date(instant), timeZone) - targetMidnight;
    if (drift === 0) break;
    instant -= drift;
  }
  return new Date(instant);
}

/**
 * When the quota next resets — the next midnight in `timeZone`.
 *
 * Not simply "+24h": a DST changeover makes the day 23 or 25 hours long, so we
 * step well into the following day and floor back to its midnight.
 */
function nextQuotaReset(now: Date = new Date(), timeZone: string = QUOTA_TIME_ZONE): Date {
  const start = startOfQuotaDay(now, timeZone);
  const wellIntoNextDay = new Date(start.getTime() + 36 * 60 * 60 * 1000);
  return startOfQuotaDay(wellIntoNextDay, timeZone);
}

/**
 * True when a student marked at least one day of the week as available.
 *
 * Desired hours are only meaningful — and only required — in that case: a week
 * marked fully unavailable has nothing to request hours for.
 */
function hasAnyAvailability(week: Record<string, DayAvailability> | undefined): boolean {
  if (!week) return false;
  return DAY_KEYS.some((key) => {
    const value = week[key as string];
    return !!value && value !== "not_available";
  });
}

function getWeekStartDate(weekNumber: number, year: number): Date {
  // ISO week: Jan 4 is always in week 1
  const jan4 = new Date(year, 0, 4);
  const jan4Day = jan4.getDay() || 7; // Convert Sunday=0 to 7
  const mondayOfWeek1 = addDays(jan4, 1 - jan4Day);
  return addDays(mondayOfWeek1, (weekNumber - 1) * 7);
}

// ── Week identity ────────────────────────────────────────────────────────────
// A Week's id ("2026-26") is unique; its label ("Week 26") repeats every year.
// Anything that has to point at one specific week (URLs, the planner's
// selection) uses the id. Labels are for display only.

/** The id of the ISO week containing `date`, in the Week table's format ("2026-51"). */
function isoWeekId(date: Date = new Date()): string {
  return `${getISOWeekYear(date)}-${getISOWeek(date)}`;
}

/** "Week 26 · 2026": a label that stays unambiguous across years. */
function weekLabelWithYear(week: Pick<Week, "week_label" | "year">): string {
  return `${week.week_label} · ${week.year}`;
}

/** People added by name only get a made-up address (see createEmployee): they can't sign in. */
function hasAccount(user: Pick<User, "email">): boolean {
  return !user.email.endsWith("@employee.local");
}

/** Don't show that made-up address. */
function displayEmail(email: string): string {
  return hasAccount({ email }) ? email : "No email";
}

/** How many weeks ahead of today a week is: 0 is this week, 1 next week, -1 last week. */
function weeksFromNow(week: Pick<Week, "week_number" | "year">, today: Date = new Date()): number {
  return differenceInCalendarWeeks(getWeekStartDate(week.week_number, week.year), today, {
    weekStartsOn: 1,
  });
}

/** "This week", "Next week" or "In 2 weeks"; null for weeks where the date says enough. */
function relativeWeekLabel(
  week: Pick<Week, "week_number" | "year">,
  today: Date = new Date(),
): string | null {
  return ["This week", "Next week", "In 2 weeks"][weeksFromNow(week, today)] ?? null;
}

/**
 * The week the planner should open on. Managers plan ahead, never the running
 * week, so take the first week after this one; without one, fall back to the
 * most relevant week there is.
 */
function pickPlanningWeek<W extends Pick<Week, "id" | "week_number" | "year">>(
  weeks: W[],
  today: Date = new Date(),
): W | null {
  const ahead = weeks.filter((w) => weeksFromNow(w, today) > 0);
  if (ahead.length === 0) return pickDefaultWeek(weeks, today);
  return ahead.reduce((a, b) => (weeksFromNow(b, today) < weeksFromNow(a, today) ? b : a));
}

/**
 * The week a schedule view should open on: the week containing today, else the
 * most recent week that already started, else the earliest one.
 */
function pickDefaultWeek<W extends Pick<Week, "id" | "week_number" | "year">>(
  weeks: W[],
  today: Date = new Date(),
): W | null {
  if (weeks.length === 0) return null;
  const current = weeks.find((w) => w.id === isoWeekId(today));
  if (current) return current;
  const start = (w: W) => getWeekStartDate(w.week_number, w.year).getTime();
  const started = weeks.filter((w) => start(w) <= today.getTime());
  if (started.length > 0) return started.reduce((a, b) => (start(b) > start(a) ? b : a));
  return weeks.reduce((a, b) => (start(b) < start(a) ? b : a));
}

/**
 * Resolve a week from a URL segment. New links carry the id ("2026-26"); older
 * shared links carry the label ("Week 26"), which repeats each year, so for those
 * take the week with that label closest to today.
 */
function findWeekByKey<W extends Pick<Week, "id" | "week_label" | "week_number" | "year">>(
  weeks: W[],
  key: string,
  today: Date = new Date(),
): W | null {
  const byId = weeks.find((w) => w.id === key);
  if (byId) return byId;
  const sameLabel = weeks.filter((w) => w.week_label === key);
  if (sameLabel.length === 0) return null;
  const distance = (w: W) => Math.abs(getWeekStartDate(w.week_number, w.year).getTime() - today.getTime());
  return sameLabel.reduce((a, b) => (distance(b) < distance(a) ? b : a));
}

function getAvailabilityForDate(
  date: Date,
  availabilityData: Availability[],
  users: User[],
  weeks: Week[],
): Array<{ user: User; availability: DayAvailability; hours: number; week_id: string }> {
  const dayOfWeek = date.getDay(); // 0=Sun, 1=Mon, ...
  const dayIndex = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Convert to Mon=0, Sun=6
  const dayKey = DAY_KEYS[dayIndex];
  // console.log("DayKey -> ,", dayKey);

  const results: Array<{
    user: User;
    availability: DayAvailability;
    hours: number;
    week_id: string;
  }> = [];

  // Find which week this date belongs to
  const matchingWeek = weeks.find((week) => {
    const weekStart = getWeekStartDate(week.week_number, week.year);
    const weekEnd = addDays(weekStart, 6);
    return date >= weekStart && date <= weekEnd;
  });
  // console.log("Is is a matching week? -> ", matchingWeek);
  if (matchingWeek) {
    // console.log("Do we come here? -> ", availabilityData);

    // Find availability for this specific week
    availabilityData.forEach((a) => {
      // console.log("a.week_id === matchingWeek.id: ", a.week_id === matchingWeek.id);
      if (a.week_id === matchingWeek.id) {
        const dayAvailability = a[dayKey] as DayAvailability;
        // console.log("dayAvailability: ", dayAvailability);
        const user = users.find((u) => u.email === a.email);
        if (user) {
          // console.log("PUSHHH");
          results.push({
            user,
            availability: dayAvailability,
            hours: a.hours,
            week_id: a.week_id,
          });
        }
        // if (dayAvailability !== "not_available") {

        // }
      }
    });
  }

  // Sort: whole_day first, then morning, then afternoon
  const priority: Record<DayAvailability, number> = {
    whole_day: 3,
    morning: 2,
    afternoon: 1,
    not_available: 0,
  };
  results.sort((a, b) => priority[b.availability] - priority[a.availability]);
  // console.log("FROM BACKEND: ", results);
  return results;
}

/**
 * The catch-all store an admin pairs with a free-text `custom_store_name`.
 * Only a human can supply that name, so nothing automated should assign it.
 */
function isOtherStore(store: { name: string }) {
  return store.name.toLowerCase().includes("other");
}

/** Coarse "3h ago" style relative timestamp for feeds. */
function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export {
  getInitials,
  isOtherStore,
  timeAgo,
  convertToCSV,
  getWeekDateRange,
  getWeekDateRangeWithYear,
  AVAILABILITY_STYLES,
  DAY_KEYS,
  hasAnyAvailability,
  QUOTA_TIME_ZONE,
  startOfQuotaDay,
  nextQuotaReset,
  grossShiftHours,
  shiftHasBreak,
  netShiftHours,
  getWeekStartDate,
  isoWeekId,
  weekLabelWithYear,
  pickDefaultWeek,
  pickPlanningWeek,
  weeksFromNow,
  hasAccount,
  displayEmail,
  relativeWeekLabel,
  findWeekByKey,
  getAvailabilityForDate,
  getShiftWorkedHours,
  getShiftAbsenceHours,
};
