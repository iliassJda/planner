"use server";

import {
  getAiUsageToday,
  getAllAvailability,
  getAllShifts,
  getAllUsers,
  getAllWeekAccess,
  getAllWeeks,
  getMyAccessibleWeekIds,
  getMyAvailability,
  getMyAvailabilityTemplate,
  getRepliesByWeek,
  getShiftSlots,
  getStoresForApp,
} from "@/action/supabase";
import { weeksFromNow } from "@/help_functions";
import { requireAdmin, requireUser } from "@/lib/auth-guards";

/**
 * Everything a page needs to open, in one request. Server actions called from
 * the browser run one after another, even inside Promise.all, so a page that
 * calls six of them waits six times. Here the queries really run together.
 */

export async function loadAdminDashboard() {
  await requireAdmin();
  const [{ weeks, replies }, users, accessMap] = await Promise.all([
    getAllWeeks().then(async (weeks) => {
      const recentIds = weeks.filter((w) => weeksFromNow(w) >= 0).map((w) => w.id);
      // null: the page says the replies couldn't be loaded, and shows the rest.
      const replies = await getRepliesByWeek(recentIds).catch((error) => {
        console.error("Error loading replies:", error);
        return null;
      });
      return { weeks, replies };
    }),
    getAllUsers(),
    getAllWeekAccess(),
  ]);
  return { weeks, replies, users, accessMap };
}

export async function loadPlanner() {
  await requireAdmin();
  const [weeks, availability, stores, users, shifts, slots, aiUsage] = await Promise.all([
    getAllWeeks(),
    getAllAvailability(),
    getStoresForApp(),
    getAllUsers(),
    getAllShifts(),
    getShiftSlots(),
    getAiUsageToday(),
  ]);
  return { weeks, availability, stores, users, shifts, slots, aiUsage };
}

export async function loadAvailabilityOverview() {
  await requireAdmin();
  const [availability, users, weeks] = await Promise.all([
    getAllAvailability(),
    getAllUsers(),
    getAllWeeks(),
  ]);
  return { availability, users, weeks };
}

export async function loadUserManagement() {
  await requireAdmin();
  const [users, stores] = await Promise.all([getAllUsers(), getStoresForApp()]);
  return { users, stores };
}

export async function loadStudentDashboard() {
  await requireUser();
  const [availability, weeks, accessibleWeekIds, template] = await Promise.all([
    getMyAvailability(),
    getAllWeeks(),
    getMyAccessibleWeekIds(),
    getMyAvailabilityTemplate(),
  ]);
  return { availability, weeks, accessibleWeekIds, template };
}
