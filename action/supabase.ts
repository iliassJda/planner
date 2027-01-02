"use server";

import { after } from "next/server";
import {
  Availability,
  AvailabilityTemplate,
  DayAvailability,
  RoleName,
  User,
  Week,
  Store,
  ShiftAssignment,
  Shift,
} from "@/types";
import { supabaseAdmin } from "@/utils/supabase/admin";
import { formatInTimeZone } from "date-fns-tz";
import { getCurrentUser, requireUser, requireAdmin } from "@/lib/auth-guards";
import { QUOTA_TIME_ZONE, startOfQuotaDay, nextQuotaReset, weeksFromNow } from "@/help_functions";
import {
  groupNotifications,
  isCurrent,
  type NotificationGroup,
  type NotificationRow,
} from "@/lib/notification-groups";
import { notifyTemplateApplied, notifyWeekOpened } from "@/lib/notify";
import { hideAbsenceReasons } from "@/lib/planning-view";
import { notifyPeople, reachableFor } from "@/lib/push";
import { datesOfWeek, listWeeks, peopleWithChanges } from "@/lib/schedule-changes";
import {
  DEFAULT_SHIFT_SLOTS,
  SHIFT_SLOTS,
  shiftSlotsProblem,
  type ShiftSlot,
  type ShiftSlots,
} from "@/lib/shift-slots";

// Role validation moved to lib/auth-guards.ts alongside session resolution.

// async function getRoleId(role: RoleName) {
//   const { data: roleData, error: roleError } = await supabaseAdmin
//     .from("roles")
//     .select("id")
//     .eq("name", role)
//     .maybeSingle(); // <-- IMPORTANT
//   return { roleData, roleError };
// }

/**
 * Reads every row of a table that keeps growing. A single request is silently cut
 * off at 1000 rows, which would make replies and shifts vanish from the planner.
 * `page` must order by a unique key so the pages line up.
 */
async function fetchAllRows<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const pageSize = 1000;
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + pageSize - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < pageSize) return rows;
  }
}

async function deactivateWeek(weekId: string) {
  await requireAdmin();

  // First set is_active to false for the week
  const { data: updatedWeek, error: weekError } = await supabaseAdmin
    .from("Week")
    .update({ is_active: false })
    .eq("id", weekId)
    .select();

  if (weekError) {
    console.error("Error deactivating week:", weekError);
    return null;
  }

  return updatedWeek as Week[];
}

/**
 * Approval + role for the *current* caller, or null if not signed in / not approved.
 *
 * Takes no email argument on purpose: it used to accept one, which let any
 * caller probe whether an arbitrary address was approved and what role it held.
 * Identity now comes from the session only.
 */
async function getAllowData() {
  return getCurrentUser();
}

// async function getAllUsers() {
// 	const { data, error } = await supabaseAdmin.from("User").select("*");

// 	if (error) {
// 		console.error("Error fetching users:", error);
// 		return [];
// 	}

// 	// console.log("Fetched users:", data);

// 	return data as User[];
// }

async function getAllUsers() {
  await requireAdmin();

  const { data, error } = await supabaseAdmin
    .from("User")
    .select("email, first_name, nickname, image, allowed, role_name, store_id, contract_hours");

  if (error) {
    console.error("Error fetching users:", error);
    return [];
  }
  // console.log("Fetched users:", data);

  return data.map((user) => ({
    email: user.email,
    first_name: user.first_name,
    nickname: user.nickname,
    image: user.image,
    allowed: user.allowed,
    role: user.role_name,
    store_id: user.store_id ?? null,
    contract_hours: user.contract_hours ?? null,
  })) as User[];
}

async function getTotalStudents() {
  await requireAdmin();

  // const { roleData, roleError } = await getRoleId("user");

  // if (roleError) {
  //   console.error("Error fetching role id:", roleError);
  //   return 0;
  // }

  const { count, error } = await supabaseAdmin
    .from("User")
    .select("email", { count: "exact", head: true })
    .eq("allowed", true)
    .eq("role_name", "student");

  if (error) {
    console.error("Error fetching total students:", error);
    return 0;
  }

  return count || 0;
}

async function getAllWeeks() {
  const { data, error } = await supabaseAdmin
    .from("Week")
    .select("*")
    .order("year", { ascending: false })
    .order("week_number", { ascending: false });

  if (error) {
    console.error("Error fetching weeks:", error);
    return [];
  }

  return data as Week[];
}

async function insertWeeks(weeks: Omit<Week, "is_active">[]) {
  await requireAdmin();

  const weeksToInsert = weeks.map((week) => ({
    id: week.id,
    week_number: week.week_number,
    year: week.year,
    week_label: week.week_label,
    is_active: true,
  }));

  const { data, error } = await supabaseAdmin.from("Week").insert(weeksToInsert).select();

  if (error) {
    console.error("Error inserting weeks:", error);
    return null;
  }

  return data as Week[];
}

/** Opens weeks for students: creates them, or reopens the ones that exist. */
async function upsertWeeks(weeks: Omit<Week, "is_active">[]) {
  await requireAdmin();

  const weeksToUpsert = weeks.map((week) => ({
    id: week.id,
    week_number: week.week_number,
    year: week.year,
    week_label: week.week_label,
    is_active: true,
  }));

  const { data, error } = await supabaseAdmin
    .from("Week")
    .upsert(weeksToUpsert, { onConflict: "id" })
    .select();

  if (error) {
    console.error("Error upserting weeks:", error);
    return null;
  }

  const createdWeeks = data as Week[];

  // Skips everyone who already sent availability, so reopening is safe too.
  const applied = await applyTemplatesToNewWeeks(createdWeeks);

  after(async () => {
    await tellTemplateApplied(applied);
    await tellWeeksOpen(createdWeeks);
  });

  return createdWeeks;
}

const DAY_KEYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

type TemplateFillResult = { email: string; week_id: string; week_label: string };

/**
 * Core of the auto-fill: inserts an Availability row from `template` into
 * `week` for every (week, template) pair that doesn't already have one.
 * Shared by the "new week was opened" and "template was just enabled" entry
 * points below so both stay in sync on the skip-if-already-submitted rule.
 */
async function fillMissingAvailabilityFromTemplates(
  weeks: Week[],
  templates: AvailabilityTemplate[],
): Promise<TemplateFillResult[]> {
  if (weeks.length === 0 || templates.length === 0) return [];

  const weekIds = weeks.map((w) => w.id);
  const emails = templates.map((t) => t.email);
  const { data: existingRows, error: existingError } = await supabaseAdmin
    .from("Availability")
    .select("email, week_id")
    .in("week_id", weekIds)
    .in("email", emails);

  if (existingError) {
    console.error("Error checking existing availability before template fill:", existingError);
    return [];
  }

  const existingKeys = new Set((existingRows ?? []).map((r) => `${r.week_id}|${r.email}`));

  const rowsToInsert: Availability[] = [];
  const applied: TemplateFillResult[] = [];

  for (const week of weeks) {
    for (const template of templates) {
      if (existingKeys.has(`${week.id}|${template.email}`)) continue;

      rowsToInsert.push({
        email: template.email,
        week_id: week.id,
        week_number: week.week_number,
        year: week.year,
        monday: template.monday,
        tuesday: template.tuesday,
        wednesday: template.wednesday,
        thursday: template.thursday,
        friday: template.friday,
        saturday: template.saturday,
        sunday: template.sunday,
        hours: template.hours,
        comment: template.comment,
        from_template: true,
      });
      applied.push({ email: template.email, week_id: week.id, week_label: week.week_label });
    }
  }

  if (rowsToInsert.length === 0) return [];

  const { error: insertError } = await supabaseAdmin.from("Availability").insert(rowsToInsert);

  if (insertError) {
    console.error("Error auto-filling availability from templates:", insertError);
    return [];
  }

  return applied;
}

/**
 * Auto-fills the given (newly created or newly activated) weeks from every
 * enabled template. Called whenever a week becomes open for submissions.
 */
async function applyTemplatesToNewWeeks(weeks: Week[]): Promise<TemplateFillResult[]> {
  if (weeks.length === 0) return [];

  const { data: templates, error: templatesError } = await supabaseAdmin
    .from("AvailabilityTemplate")
    .select("*")
    .eq("is_enabled", true);

  if (templatesError) {
    console.error("Error fetching availability templates:", templatesError);
    return [];
  }
  if (!templates || templates.length === 0) return [];

  return fillMissingAvailabilityFromTemplates(weeks, templates as AvailabilityTemplate[]);
}

/**
 * Catches up a single template against every currently open week — the
 * mirror image of applyTemplatesToNewWeeks. Called whenever a student enables
 * (or re-saves while enabled) their template, so pending weeks that predate
 * the template don't require a new week to be created before they benefit.
 */
async function applyTemplateToOpenWeeks(
  template: AvailabilityTemplate,
): Promise<TemplateFillResult[]> {
  const { data: activeWeeks, error: weeksError } = await supabaseAdmin
    .from("Week")
    .select("*")
    .eq("is_active", true);

  if (weeksError) {
    console.error("Error fetching active weeks for template catch-up fill:", weeksError);
    return [];
  }
  if (!activeWeeks || activeWeeks.length === 0) return [];

  return fillMissingAvailabilityFromTemplates(activeWeeks as Week[], [template]);
}

/** One message per person, also when several weeks were filled in at once. */
async function tellTemplateApplied(applied: TemplateFillResult[]) {
  const weeksOf = new Map<string, string[]>();
  for (const { email, week_label } of applied) {
    weeksOf.set(email, [...(weeksOf.get(email) ?? []), week_label]);
  }
  await Promise.all(
    [...weeksOf].map(async ([email, labels]) => {
      try {
        const weekLabel = listWeeks(labels);
        const { unreached } = await notifyPeople([email], "template", {
          title: `${weekLabel} filled in for you`,
          body: "Your template was used. Check it and change it if needed.",
          url: "/dashboard",
          tag: "template",
        });
        if (unreached.length > 0) await notifyTemplateApplied({ email, weekLabel });
      } catch (e) {
        console.error("Template-applied notification failed:", e);
      }
    }),
  );
}

/** Tells students which of the weeks that just opened still need their reply. */
async function tellWeeksOpen(weeks: Week[]) {
  const upcoming = weeks
    .filter((week) => weeksFromNow(week) >= 0)
    .sort((a, b) => weeksFromNow(a) - weeksFromNow(b));
  if (upcoming.length === 0) return;
  try {
    const missing = await studentsWithoutReply(upcoming.map((week) => week.id));
    // Everyone missing the same weeks gets the same message.
    const groups = new Map<string, string[]>();
    for (const [email, weekIds] of missing) {
      const labels = upcoming.filter((w) => weekIds.includes(w.id)).map((w) => w.week_label);
      if (labels.length > 0) {
        groups.set(listWeeks(labels), [...(groups.get(listWeeks(labels)) ?? []), email]);
      }
    }
    await Promise.all(
      [...groups].map(([weekLabels, emails]) =>
        notifyPeople(emails, "weeks", {
          title: `${weekLabels} ${weekLabels.includes(" and ") ? "are" : "is"} open`,
          body: "Send in when you can work.",
          url: "/dashboard",
          tag: "weeks",
        }),
      ),
    );
  } catch (e) {
    console.error("Weeks-open notification failed:", e);
  }
}

/** Approved students, each with the given weeks they haven't replied to. */
async function studentsWithoutReply(weekIds: string[]): Promise<Map<string, string[]>> {
  const [students, replies] = await Promise.all([
    supabaseAdmin.from("User").select("email").eq("allowed", true).eq("role_name", "student"),
    supabaseAdmin.from("Availability").select("email, week_id").in("week_id", weekIds),
  ]);
  if (students.error) throw new Error(students.error.message);
  if (replies.error) throw new Error(replies.error.message);
  const replied = new Set(replies.data.map((r) => `${r.week_id}|${r.email}`));
  return new Map(
    students.data.map(({ email }) => [
      email as string,
      weekIds.filter((id) => !replied.has(`${id}|${email}`)),
    ]),
  );
}

/** Students who get a notification when the manager reminds them. */
async function getRemindableStudents(): Promise<string[]> {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from("User")
    .select("email")
    .eq("allowed", true)
    .eq("role_name", "student");
  if (error) throw new Error(error.message);
  return reachableFor(
    data.map((u) => u.email as string),
    "reminder",
  );
}

/** Reminds students who haven't replied for an open week. Returns how many it reached. */
async function remindStudents(weekId: string): Promise<{ reached: number; remindedAt: string }> {
  await requireAdmin();

  const { data: week, error } = await supabaseAdmin
    .from("Week")
    .select("*")
    .eq("id", weekId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!week || !week.is_active) throw new Error("This week is not open for students.");

  const missing = await studentsWithoutReply([weekId]);
  const { reached } = await notifyPeople(
    [...missing].filter(([, weeks]) => weeks.length > 0).map(([email]) => email),
    "reminder",
    {
      title: `Reminder: ${week.week_label}`,
      body: "Your manager is waiting for your availability.",
      url: "/dashboard",
      tag: `reminder-${weekId}`,
    },
  );

  const remindedAt = new Date().toISOString();
  if (reached.length > 0) {
    const { error: saveError } = await supabaseAdmin
      .from("Week")
      .update({ reminded_at: remindedAt })
      .eq("id", weekId);
    // The reminder is out; not remembering when must not look like a failure.
    if (saveError) console.error("Error saving reminder time:", saveError.message);
  }
  return { reached: reached.length, remindedAt };
}

async function getMyAvailabilityTemplate() {
  const { email } = await requireUser();

  const { data, error } = await supabaseAdmin
    .from("AvailabilityTemplate")
    .select("*")
    .eq("email", email)
    .maybeSingle();

  if (error) {
    console.error("Error fetching availability template:", error);
    return null;
  }

  return data as AvailabilityTemplate | null;
}

async function saveAvailabilityTemplate(template: AvailabilityTemplate) {
  const { email } = await requireUser();
  // Bind the row to the caller rather than to the client-supplied email.
  const record: AvailabilityTemplate = { ...template, email };

  const { data, error } = await supabaseAdmin
    .from("AvailabilityTemplate")
    .upsert(record, { onConflict: "email" })
    .select();

  if (error) {
    console.error("Error saving availability template:", error);
    return null;
  }

  // Enabling (or re-saving while enabled) catches up every currently open
  // week that hasn't been submitted yet, not just weeks created afterwards.
  if (record.is_enabled) {
    const applied = await applyTemplateToOpenWeeks(record);

    after(() => tellTemplateApplied(applied));
  }

  return data as AvailabilityTemplate[];
}

async function isWeekActive(weekId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("Week")
    .select("is_active")
    .eq("id", weekId)
    .maybeSingle();

  if (error || !data) return false;
  return data.is_active === true;
}

/** Whether `email` has been individually granted access to an otherwise-closed week. */
async function hasWeekAccess(weekId: string, email: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("WeekAccess")
    .select("email")
    .eq("week_id", weekId)
    .eq("email", email)
    .maybeSingle();

  if (error || !data) return false;
  return true;
}

/**
 * Whether a week accepts submissions *from this specific user*: either it is
 * globally active, or the user has been individually granted access. This is
 * the gate every availability write must pass, replacing the global-only
 * `isWeekActive` so a manager can reopen a closed week for a few people.
 */
async function isWeekOpenForUser(weekId: string, email: string): Promise<boolean> {
  if (await isWeekActive(weekId)) return true;
  return hasWeekAccess(weekId, email);
}

async function insertAvailability(availability: Availability) {
  const { email } = await requireUser();
  // Bind the row to the caller rather than to the client-supplied email.
  const record: Availability = { ...availability, email };

  if (!(await isWeekOpenForUser(record.week_id, email))) {
    throw new Error("This week is no longer accepting availability submissions.");
  }

  const { data, error } = await supabaseAdmin.from("Availability").insert(record).select();

  if (error) {
    console.error("Error inserting availability:", error);
    return null;
  }

  // console.log("Inserted availability:", data);
  return data as Availability[];
}

function fromRecordToShifts(shifts: Record<string, Record<string, ShiftAssignment>>) {
  const result = [];

  for (const [email, dates] of Object.entries(shifts)) {
    for (const [date, shift] of Object.entries(dates)) {
      result.push({
        email: email,
        shift_date: date,
        store_id: shift.storeId,
        start_time: shift.start,
        end_time: shift.end,
        hours: shift.hours,
        custom_store_name: shift.customStoreName ?? null,
        absence_type: shift.absenceType ?? null,
        absence_hours: shift.absenceHours ?? null,
        source: shift.source ?? "manual",
      } as Shift);
    }
  }

  return result;
}

/** The week and its saved shifts, by the dates the week covers. */
async function getWeekWithShifts(weekId: string): Promise<{ week: Week; shifts: Shift[] }> {
  const { data: week, error } = await supabaseAdmin
    .from("Week")
    .select("*")
    .eq("id", weekId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!week) throw new Error("Unknown week.");

  const { data: shifts, error: shiftsError } = await supabaseAdmin
    .from("shifts")
    .select("*")
    .in("shift_date", datesOfWeek(week as Week));
  if (shiftsError) throw new Error(shiftsError.message);
  return { week: week as Week, shifts: shifts as Shift[] };
}

async function deleteShifts(shifts: Pick<Shift, "id">[]) {
  if (shifts.length === 0) return;
  const { error } = await supabaseAdmin
    .from("shifts")
    .delete()
    .in(
      "id",
      shifts.map((s) => s.id),
    );
  if (error) throw new Error(error.message);
}

const todayInBrussels = () => formatInTimeZone(new Date(), "Europe/Brussels", "yyyy-MM-dd");

/**
 * Replaces a week's shifts. Students see them once the week is published; from
 * then on every save is visible at once. Returns when the week was published and
 * how many people got new or changed shifts because of this.
 */
async function saveWeekSchedule(
  weekId: string,
  assignments: Record<string, Record<string, ShiftAssignment>>,
  publish: boolean,
): Promise<{ publishedAt: string | null; changedPeople: number }> {
  await requireAdmin();

  const { week, shifts: before } = await getWeekWithShifts(weekId);
  const next = fromRecordToShifts(assignments);
  const dates = datesOfWeek(week);
  if (next.some((s) => !dates.includes(s.shift_date))) {
    throw new Error("A shift falls outside this week.");
  }

  // New rows go in before the old ones go out, so a failure never loses the week.
  if (next.length > 0) {
    const { data: added, error } = await supabaseAdmin.from("shifts").insert(next).select("id");
    if (error) throw new Error(error.message);
    try {
      await deleteShifts(before);
    } catch (e) {
      await deleteShifts(added as Pick<Shift, "id">[]);
      throw e;
    }
  } else {
    await deleteShifts(before);
  }

  const wasPublished = !!week.published_at;
  if (!wasPublished && !publish) return { publishedAt: null, changedPeople: 0 };

  const publishedAt = week.published_at ?? new Date().toISOString();
  if (!wasPublished) {
    const { error } = await supabaseAdmin
      .from("Week")
      .update({ published_at: publishedAt })
      .eq("id", weekId);
    if (error) throw new Error(error.message);
  }

  // Nobody saw the draft, so on the first publish every shift is new.
  const people = peopleWithChanges(wasPublished ? before : [], next, todayInBrussels());
  after(async () => {
    try {
      await notifyPeople(people, "shifts", {
        title: wasPublished
          ? `Your shifts for ${week.week_label} have changed`
          : `Your shifts for ${week.week_label} are ready`,
        body: "Tap to see your planning.",
        url: `/planning/${weekId}`,
        tag: `shifts-${weekId}`,
      });
    } catch (e) {
      console.error("Shift notification failed:", e);
    }
  });
  return { publishedAt, changedPeople: people.length };
}

/** Deletes a week's shifts and makes it a draft again. */
async function clearWeekSchedule(weekId: string) {
  await requireAdmin();

  const { week, shifts } = await getWeekWithShifts(weekId);
  await deleteShifts(shifts);
  if (!week.published_at) return;

  const { error } = await supabaseAdmin
    .from("Week")
    .update({ published_at: null })
    .eq("id", weekId);
  if (error) throw new Error(error.message);

  const people = peopleWithChanges(shifts, [], todayInBrussels());
  after(async () => {
    try {
      await notifyPeople(people, "shifts", {
        title: `Your shifts for ${week.week_label} were removed`,
        body: "Your manager is planning this week again.",
        url: `/planning/${weekId}`,
        tag: `shifts-${weekId}`,
      });
    } catch (e) {
      console.error("Shift notification failed:", e);
    }
  });
}

async function getAllShifts() {
  await requireAdmin();

  return fetchAllRows<Shift>((from, to) =>
    supabaseAdmin.from("shifts").select("*").order("id").range(from, to),
  );
}

async function updateAvailability(availability: Availability) {
  const { email } = await requireUser();
  // Bind the row to the caller. The email carried in the payload comes from the
  // client and must never be trusted to address someone else's availability.
  const record: Availability = { ...availability, email };

  if (!(await isWeekOpenForUser(record.week_id, email))) {
    throw new Error("This week has been closed and can no longer be edited.");
  }

  // Fetch old availability to compute diff
  const { data: oldRows } = await supabaseAdmin
    .from("Availability")
    .select("*")
    .eq("week_id", record.week_id)
    .eq("email", email)
    .maybeSingle();

  const { data, error } = await supabaseAdmin
    .from("Availability")
    .update(record)
    .eq("week_id", record.week_id)
    .eq("email", email)
    .select();

  if (error) {
    console.error("Error updating availability:", error);
    return null;
  }

  // Build change list and insert notification
  if (oldRows) {
    const old = oldRows as Availability;
    const changes: { field: string; from: string; to: string }[] = [];

    for (const day of DAY_KEYS) {
      if (old[day] !== availability[day]) {
        changes.push({ field: day, from: old[day], to: availability[day] });
      }
    }
    if (old.hours !== availability.hours) {
      changes.push({ field: "hours", from: String(old.hours), to: String(availability.hours) });
    }
    if ((old.comment || "") !== (availability.comment || "")) {
      changes.push({ field: "comment", from: old.comment || "", to: availability.comment || "" });
    }

    if (changes.length > 0) {
      await supabaseAdmin.from("notifications").insert({
        email,
        week_id: record.week_id,
        week_number: record.week_number,
        changes,
      });
    }
  }

  return data as Availability[];
}

/**
 * Admin override of a single day in a student's submitted availability. Unlike
 * `updateAvailability` (which binds the row to the caller), this addresses
 * another user's row by email — so it is admin-only. Only the one day column is
 * touched; `day` is validated against the known columns so an arbitrary field
 * can never be written. No notification is made: those only reach managers, and
 * would read as if the student had changed it.
 */
async function adminOverwriteDayAvailability(
  email: string,
  weekId: string,
  day: (typeof DAY_KEYS)[number],
  value: DayAvailability,
) {
  await requireAdmin();

  if (!DAY_KEYS.includes(day)) {
    throw new Error("Invalid day.");
  }
  const validValues: DayAvailability[] = ["not_available", "morning", "afternoon", "whole_day"];
  if (!validValues.includes(value)) {
    throw new Error("Invalid availability value.");
  }

  const { data: oldRow } = await supabaseAdmin
    .from("Availability")
    .select("*")
    .eq("week_id", weekId)
    .eq("email", email)
    .maybeSingle();

  if (!oldRow) {
    console.error("No availability row to overwrite for", email, weekId);
    return null;
  }

  const { data, error } = await supabaseAdmin
    .from("Availability")
    .update({ [day]: value })
    .eq("week_id", weekId)
    .eq("email", email)
    .select()
    .maybeSingle();

  if (error) {
    console.error("Error overwriting day availability:", error);
    return null;
  }

  return data as Availability;
}

/**
 * All individual week grants, as a map of week_id -> emails. Backs the admin
 * indicator showing which closed weeks are reopened for specific people.
 * Admin-only.
 */
async function getAllWeekAccess(): Promise<Record<string, string[]>> {
  await requireAdmin();

  const { data, error } = await supabaseAdmin.from("WeekAccess").select("week_id, email");

  if (error) {
    console.error("Error fetching all week access:", error);
    return {};
  }

  const map: Record<string, string[]> = {};
  for (const row of data ?? []) {
    (map[row.week_id as string] ??= []).push(row.email as string);
  }
  return map;
}

/** Emails individually granted access to a (typically closed) week. Admin-only. */
async function getWeekAccess(weekId: string): Promise<string[]> {
  await requireAdmin();

  const { data, error } = await supabaseAdmin
    .from("WeekAccess")
    .select("email")
    .eq("week_id", weekId);

  if (error) {
    console.error("Error fetching week access:", error);
    return [];
  }
  return (data ?? []).map((r) => r.email as string);
}

/**
 * Replace the set of people a closed week is individually open for. Diffs
 * against what's stored: newly-added people are inserted and emailed, removed
 * people are deleted. Returns the resulting list of emails, or null on error.
 */
async function setWeekAccess(weekId: string, emails: string[]): Promise<string[] | null> {
  await requireAdmin();

  const week = (await getAllWeeks()).find((w) => w.id === weekId);
  if (!week) {
    throw new Error("Unknown week.");
  }

  const desired = new Set(emails);
  const current = new Set(await getWeekAccess(weekId));

  const toAdd = [...desired].filter((e) => !current.has(e));
  const toRemove = [...current].filter((e) => !desired.has(e));

  if (toRemove.length > 0) {
    const { error } = await supabaseAdmin
      .from("WeekAccess")
      .delete()
      .eq("week_id", weekId)
      .in("email", toRemove);
    if (error) {
      console.error("Error removing week access:", error);
      return null;
    }
  }

  if (toAdd.length > 0) {
    const { error } = await supabaseAdmin
      .from("WeekAccess")
      .insert(toAdd.map((email) => ({ week_id: weekId, email })));
    if (error) {
      console.error("Error granting week access:", error);
      return null;
    }

    // Tell the newly-added people their week was reopened. Fails soft — a
    // broken mail pipeline must never cost us the grant itself.
    after(async () => {
      const { unreached } = await notifyPeople(toAdd, "weeks", {
        title: `${week.week_label} is open for you`,
        body: "You can send or change your availability again.",
        url: "/dashboard",
        tag: "weeks",
      });
      for (const email of unreached) {
        try {
          await notifyWeekOpened({ email, weekId, weekLabel: week.week_label });
        } catch (e) {
          console.error("Week-opened notification failed:", e);
        }
      }
    });
  }

  return [...desired];
}

/**
 * Week IDs the *current* user has been individually granted access to. The
 * student dashboard folds these into its "is this week open for me" logic so a
 * reopened week shows up even though its global `is_active` is false.
 */
async function getMyAccessibleWeekIds(): Promise<string[]> {
  const { email } = await requireUser();

  const { data, error } = await supabaseAdmin
    .from("WeekAccess")
    .select("week_id")
    .eq("email", email);

  if (error) {
    console.error("Error fetching accessible weeks:", error);
    return [];
  }
  return (data ?? []).map((r) => r.week_id as string);
}

async function getMyAvailability() {
  const { email } = await requireUser();

  const { data, error } = await supabaseAdmin.from("Availability").select("*").eq("email", email);

  if (error) {
    console.error("Error fetching availability by email:", error);
    return [];
  }
  // console.log("Fetched availability for email:", email, data);
  return data as Availability[];
}

async function deleteWeek(weekId: string) {
  await requireAdmin();

  // First delete all availability records for this week
  const { error: availabilityError } = await supabaseAdmin
    .from("Availability")
    .delete()
    .eq("week_id", weekId);

  if (availabilityError) {
    console.error("Error deleting availability records:", availabilityError);
    return null;
  }

  // Then delete the week itself
  const { data, error } = await supabaseAdmin.from("Week").delete().eq("id", weekId).select();

  if (error) {
    console.error("Error deleting week:", error);
    return null;
  }

  return data as Week[];
}

async function updateUserPermissions(email: string, role: RoleName) {
  const admin = await requireAdmin();
  if (role !== "admin" && email === admin.email) {
    throw new Error("You can't remove your own admin role.");
  }

  // console.log("This is the current role: ", role);

  // const { roleData, roleError } = await getRoleId(role);

  // if (roleError || !roleData) {
  //   console.error("Error fetching role:", roleError);
  //   return null;
  // }

  const { data, error } = await supabaseAdmin
    .from("User")
    .update({ role_name: role })
    .eq("email", email)
    .select();

  if (error) {
    console.error("Error updating user permissions:", error);
    return null;
  }

  return data as User[];
}

async function updateUserStatus(email: string, allowed: boolean) {
  const admin = await requireAdmin();
  if (!allowed && email === admin.email) throw new Error("You can't remove your own access.");

  const { data: userData } = await supabaseAdmin.from("User").select("allowed").eq("email", email);

  // console.log("this is the data -> ", userData);

  if (!userData) return null;

  const value = userData[0].allowed;

  const { data, error } = allowed
    ? await supabaseAdmin.from("User").update({ allowed }).eq("email", email).select()
    : value
      ? await supabaseAdmin.from("User").update({ allowed }).eq("email", email).select()
      : await supabaseAdmin.from("User").delete().eq("email", email).select();
  // const { data, error } = allowed
  // 	? await supabaseAdmin.from("User").update({ allowed }).eq("email", email).select()
  // 	: await supabaseAdmin.from("User").delete().eq("email", email).select();

  if (error) {
    console.error("Error updating user status:", error);
    return null;
  }

  return data as User[];

  // return data as User[];
  // if (allowed) {
  // 	const { data, error } = await supabaseAdmin
  // 		.from("User")
  // 		.update({ allowed })
  // 		.eq("email", email)
  // 		.select();
  // 	if (error) {
  // 		console.error("Error updating user status:", error);
  // 		return null;
  // 	}

  // 	return data as User[];
  // } else {
  // 	const { data, error } = await supabaseAdmin.from("User").delete().eq("email", email).select();

  // }
}

async function getAllStoresFromRegion(region: string) {
  const { data, error } = await supabaseAdmin.from("store").select("*").eq("region", region);

  if (error) {
    console.error("Error fetching stores from ", region, " :", error);
  }

  return data as Store[];
}

async function getStoresForApp() {
  const region = process.env.APP_REGION;
  if (!region) {
    console.error("APP_REGION env var is not set");
    return [];
  }
  return getAllStoresFromRegion(region);
}

async function assignUserStore(email: string, storeId: number | null) {
  await requireAdmin();

  const { data, error } = await supabaseAdmin
    .from("User")
    .update({ store_id: storeId })
    .eq("email", email)
    .select();

  if (error) {
    console.error("Error assigning store to user:", error);
    return null;
  }

  return data as User[];
}

async function getAllAvailability() {
  await requireAdmin();

  return fetchAllRows<Availability>((from, to) =>
    supabaseAdmin
      .from("Availability")
      .select("*")
      .order("week_id")
      .order("email")
      .range(from, to),
  );
}

/**
 * Who has sent in availability, per week. Limited to the given weeks so the
 * result stays small however many old weeks there are. Throws rather than
 * returning nothing, which would read as "nobody replied".
 */
async function getRepliesByWeek(weekIds: string[]): Promise<Record<string, string[]>> {
  await requireAdmin();
  if (weekIds.length === 0) return {};

  const { data, error } = await supabaseAdmin
    .from("Availability")
    .select("week_id, email")
    .in("week_id", weekIds);

  if (error) throw new Error(error.message);

  const map: Record<string, string[]> = {};
  for (const row of data ?? []) {
    (map[row.week_id as string] ??= []).push(row.email as string);
  }
  return map;
}

async function createEmployee(name: string) {
  await requireAdmin();

  const slug = name.trim().toLowerCase().replace(/\s+/g, ".");
  const email = `${slug}.${Date.now()}@employee.local`;

  const { data, error } = await supabaseAdmin
    .from("User")
    .insert({ first_name: name.trim(), email, image: "", allowed: true, role_name: "fix" })
    .select();

  if (error) {
    console.error("Error creating employee:", error);
    return null;
  }

  return data as User[];
}

async function changeNickname(email: string, newNickname: string) {
  await requireAdmin();

  const { data, error } = await supabaseAdmin
    .from("User")
    .update({ nickname: newNickname })
    .eq("email", email)
    .select();

  if (error) {
    console.error("Error updating nickname:", error);
    return null;
  }

  return data as User[];
}

/**
 * What students changed after sending their availability, for this week and
 * later, grouped per student and week. Throws when it can't be loaded, so that
 * never looks like "nothing changed".
 */
async function getNotifications(): Promise<NotificationGroup[]> {
  await requireAdmin();

  const { data, error } = await supabaseAdmin
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) throw new Error(error.message);

  const rows = (data as NotificationRow[]).filter((row) => isCurrent(row));
  if (rows.length === 0) return [];

  const emails = [...new Set(rows.map((row) => row.email))];
  const weekIds = [...new Set(rows.map((row) => row.week_id))];
  // Dates are stored as "yyyy-MM-dd". A day of slack covers the time difference
  // with the server; past days are left out when grouping.
  const from = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [users, availability, shifts, slots] = await Promise.all([
    supabaseAdmin.from("User").select("email, first_name, nickname").in("email", emails),
    fetchAllRows<Availability>((start, end) =>
      supabaseAdmin
        .from("Availability")
        .select("*")
        .in("week_id", weekIds)
        .in("email", emails)
        .order("week_id")
        .order("email")
        .range(start, end),
    ),
    fetchAllRows<Shift>((start, end) =>
      supabaseAdmin
        .from("shifts")
        .select("*")
        .in("email", emails)
        .gte("shift_date", from)
        .order("id")
        .range(start, end),
    ),
    getShiftSlots(),
  ]);
  if (users.error) throw new Error(users.error.message);

  return groupNotifications(rows, {
    names: new Map(users.data.map((u) => [u.email, u.nickname || u.first_name])),
    availability,
    shifts,
    slots,
  });
}

async function markNotificationsRead(ids: number[]) {
  await requireAdmin();

  const { error } = await supabaseAdmin
    .from("notifications")
    .update({ is_read: true })
    .in("id", ids);

  if (error) throw new Error(error.message);
}

async function getTimetable(email: string) {
  await requireAdmin();

  const { data, error } = await supabaseAdmin
    .from("timetable")
    .select("day_of_week, start_time, end_time, store_id")
    .eq("user_email", email)
    .order("day_of_week");

  if (error) {
    // Throw: an empty timetable would be saved back over the real one.
    throw new Error(error.message);
  }
  return data;
}

async function getTimetablesForUsers(
  emails: string[],
): Promise<
  Record<
    string,
    { day_of_week: number; start_time: string; end_time: string; store_id: number | null }[]
  >
> {
  await requireAdmin();

  if (emails.length === 0) return {};
  const { data, error } = await supabaseAdmin
    .from("timetable")
    .select("user_email, day_of_week, start_time, end_time, store_id")
    .in("user_email", emails)
    .order("day_of_week");

  if (error) {
    console.error("Error fetching timetables:", error);
    return {};
  }

  const result: Record<
    string,
    { day_of_week: number; start_time: string; end_time: string; store_id: number | null }[]
  > = {};
  for (const row of data) {
    if (!result[row.user_email]) result[row.user_email] = [];
    result[row.user_email].push({
      day_of_week: row.day_of_week,
      start_time: row.start_time,
      end_time: row.end_time,
      store_id: row.store_id ?? null,
    });
  }
  return result;
}

async function saveTimetable(
  email: string,
  contractHours: number | null,
  entries: { day_of_week: number; start_time: string; end_time: string; store_id: number | null }[],
) {
  await requireAdmin();

  const { error: deleteError } = await supabaseAdmin
    .from("timetable")
    .delete()
    .eq("user_email", email);

  if (deleteError) {
    console.error("Error clearing timetable:", deleteError);
    return false;
  }

  if (entries.length > 0) {
    const { error: insertError } = await supabaseAdmin
      .from("timetable")
      .insert(entries.map((e) => ({ ...e, user_email: email })));
    if (insertError) {
      console.error("Error inserting timetable:", insertError);
      return false;
    }
  }

  const { error: userError } = await supabaseAdmin
    .from("User")
    .update({ contract_hours: contractHours })
    .eq("email", email);

  if (userError) {
    console.error("Error updating contract hours:", userError);
    return false;
  }

  return true;
}

async function getPlanningPageData(weekKey?: string) {
  // Team names, photos and every shift: approved staff only. The pages that
  // call this check too, but the function must not rely on its callers.
  const viewer = await requireUser();

  const { findWeekByKey, pickDefaultWeek } = await import("@/help_functions");

  const region = process.env.APP_REGION;
  const storeQuery = supabaseAdmin.from("store").select("*");

  // 1. Fetch all weeks for navigation, sorted chronologically, and the stores
  const [{ data: allWeeksData, error: weeksError }, { data: storesData, error: storesError }] =
    await Promise.all([
      supabaseAdmin
        .from("Week")
        .select("*")
        .order("year", { ascending: true })
        .order("week_number", { ascending: true }),
      region ? storeQuery.eq("region", region) : storeQuery,
    ]);

  if (storesError) throw new Error(storesError.message);
  const stores: Store[] = (storesData ?? []) as Store[];
  if (weeksError) throw new Error(weeksError.message);
  const allWeeks: Week[] = (allWeeksData ?? []) as Week[];

  // 2. Find the target week. A key ("2026-26", or an older "Week 26" link) that
  // matches nothing returns null so the page can 404. With no key, open the week
  // containing today: the first *active* week is the one still collecting
  // availability, which by definition has no schedule yet.
  const week: Week | null = weekKey
    ? findWeekByKey(allWeeks, weekKey)
    : pickDefaultWeek(allWeeks);
  if (!week) return null;

  // 3. Build the 7 date strings for this week
  const weekDates = datesOfWeek(week);

  // 4. Fetch shifts for those dates. A draft is for managers only.
  const { data: shiftsData, error: shiftsError } = await supabaseAdmin
    .from("shifts")
    .select("*")
    .in("shift_date", weekDates);

  if (shiftsError) throw new Error(shiftsError.message);
  const canSee = !!week.published_at || viewer.role === "admin";
  const shifts = canSee ? hideAbsenceReasons((shiftsData ?? []) as Shift[], viewer) : [];

  // 5. Fetch users that appear in those shifts
  const emails = [...new Set(shifts.map((s) => s.email))];
  const { data: usersData, error: usersError } =
    emails.length > 0
      ? await supabaseAdmin
          .from("User")
          .select("email, first_name, nickname, image, role_name, store_id")
          .in("email", emails)
      : { data: [], error: null };

  if (usersError) throw new Error(usersError.message);
  const users: User[] = (usersData ?? []).map((u) => ({
    email: u.email,
    first_name: u.first_name,
    nickname: u.nickname,
    image: u.image,
    allowed: true,
    role: u.role_name,
    store_id: u.store_id ?? null,
  })) as User[];

  // 6. Compute prev/next week labels for navigation
  const currentIdx = allWeeks.findIndex((w) => w.id === week!.id);
  const prevWeek = currentIdx > 0 ? allWeeks[currentIdx - 1] : null;
  const nextWeek = currentIdx < allWeeks.length - 1 ? allWeeks[currentIdx + 1] : null;

  return { week, weekDates, shifts, users, stores, prevWeek, nextWeek, allWeeks };
}

// getUpcomingShiftsForUser and verifyIcalToken now live in lib/ical-data.ts.
// The iCal feed authenticates by token rather than by session, so exporting
// them from this "use server" module would have published them as unauthenticated
// endpoints that leak any user's shifts by email.

async function getIcalToken() {
  const { email } = await requireUser();

  const { data, error } = await supabaseAdmin
    .from("User")
    .select("ical_token")
    .eq("email", email)
    .maybeSingle();

  if (error) {
    console.error("Error fetching ical token:", error);
    return null;
  }

  return data?.ical_token ?? null;
}

/**
 * How many AI requests the manager gets per day, so nobody can run up the bill.
 * With Claude that is our own choice and the day is Brussels'; on Google's free
 * plan it is Google's limit, which counts Pacific days.
 */
function aiDailyLimit(): { limit: number; timeZone: string } {
  const claude = !!process.env.ANTHROPIC_API_KEY;
  const parsed = Number(claude ? process.env.AI_DAILY_LIMIT : process.env.GEMINI_DAILY_LIMIT);
  return {
    limit: Number.isFinite(parsed) && parsed > 0 ? parsed : claude ? 30 : 20,
    timeZone: claude ? "Europe/Brussels" : QUOTA_TIME_ZONE,
  };
}

/** The hours behind each time slot; slots nobody has changed keep their default. */
async function getShiftSlots(): Promise<ShiftSlots> {
  await requireAdmin();

  const slots: ShiftSlots = { ...DEFAULT_SHIFT_SLOTS };
  const { data, error } = await supabaseAdmin
    .from("shift_slot")
    .select("slot, start_time, end_time");

  if (error) {
    console.error("Error fetching shift slots:", error.message);
    return slots;
  }

  for (const row of data) {
    // Postgres `time` columns come back as "09:30:00"; the planner uses "09:30".
    slots[row.slot as ShiftSlot] = {
      start: row.start_time.slice(0, 5),
      end: row.end_time.slice(0, 5),
    };
  }
  return slots;
}

async function saveShiftSlots(slots: ShiftSlots): Promise<boolean> {
  await requireAdmin();
  if (shiftSlotsProblem(slots)) return false;

  const updatedAt = new Date().toISOString();
  const { error } = await supabaseAdmin.from("shift_slot").upsert(
    SHIFT_SLOTS.map((slot) => ({
      slot,
      start_time: slots[slot].start,
      end_time: slots[slot].end,
      updated_at: updatedAt,
    })),
  );

  if (error) {
    console.error("Error saving shift slots:", error.message);
    return false;
  }
  return true;
}

/**
 * Record one generation attempt that reached the provider.
 *
 * Never throws: a failure to write the audit row must not turn a working
 * generation into an error for the admin. Logging failures go to the server log.
 */
async function logAiGeneration(entry: {
  weekId?: string | null;
  model: string;
  outcome: "success" | "error" | "rate_limited";
  shiftsKept?: number | null;
  durationMs?: number | null;
  error?: string | null;
}) {
  try {
    const user = await getCurrentUser();
    const { error } = await supabaseAdmin.from("ai_generation_log").insert({
      email: user?.email ?? null,
      week_id: entry.weekId ?? null,
      model: entry.model,
      outcome: entry.outcome,
      shifts_kept: entry.shiftsKept ?? null,
      duration_ms: entry.durationMs ?? null,
      // Keep the log row small; the full message is already in the server log.
      error: entry.error ? entry.error.slice(0, 500) : null,
    });
    if (error) console.error("Could not log AI generation:", error.message);
  } catch (e) {
    console.error("Could not log AI generation:", e);
  }
}

/**
 * How many generation requests have been spent in the current quota day.
 *
 * Counts every attempt that reached the provider, including failures — a failed
 * call may still have consumed quota, so over-counting is the safe direction.
 */
async function getAiUsageToday(): Promise<{
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
}> {
  await requireAdmin();
  const { limit, timeZone } = aiDailyLimit();
  const since = startOfQuotaDay(new Date(), timeZone).toISOString();
  const resetsAt = nextQuotaReset(new Date(), timeZone).toISOString();

  const { count, error } = await supabaseAdmin
    .from("ai_generation_log")
    .select("*", { count: "exact", head: true })
    .gte("created_at", since);

  if (error) {
    console.error("Could not read AI usage:", error.message);
    return { used: 0, limit, remaining: limit, resetsAt };
  }

  const used = count ?? 0;
  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    resetsAt,
  };
}

/** What to tell the manager once today's AI requests are used up, or null. */
async function aiLimitProblem(): Promise<string | null> {
  const { remaining, limit } = await getAiUsageToday();
  return remaining > 0
    ? null
    : `Today's ${limit} AI requests are used up. You can still plan by hand or use Quick fill.`;
}

export {
  getAllowData,
  getTotalStudents,
  getAllWeeks,
  insertWeeks,
  upsertWeeks,
  insertAvailability,
  updateAvailability,
  adminOverwriteDayAvailability,
  getWeekAccess,
  getAllWeekAccess,
  setWeekAccess,
  getMyAccessibleWeekIds,
  getMyAvailability,
  deleteWeek,
  getAllUsers,
  updateUserPermissions,
  updateUserStatus,
  getAllAvailability,
  getRepliesByWeek,
  deactivateWeek,
  getAllStoresFromRegion,
  saveWeekSchedule,
  clearWeekSchedule,
  getRemindableStudents,
  remindStudents,
  getAllShifts,
  changeNickname,
  createEmployee,
  getStoresForApp,
  getNotifications,
  markNotificationsRead,
  assignUserStore,
  getPlanningPageData,
  getTimetable,
  saveTimetable,
  getTimetablesForUsers,
  getIcalToken,
  getShiftSlots,
  saveShiftSlots,
  logAiGeneration,
  getAiUsageToday,
  aiLimitProblem,
  getMyAvailabilityTemplate,
  saveAvailabilityTemplate,
};
