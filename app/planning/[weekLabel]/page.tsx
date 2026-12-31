import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getMyAccessibleWeekIds, getPlanningPageData } from "@/action/supabase";
import { getCurrentUser } from "@/lib/auth-guards";
import { format, addDays, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import {
  getWeekDateRangeWithYear,
  getWeekStartDate,
  getShiftWorkedHours,
  getShiftAbsenceHours,
  isOtherStore,
  relativeWeekLabel,
  weeksFromNow,
} from "@/help_functions";
import { shiftsAlongside } from "@/lib/planning-view";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Home } from "lucide-react";
import type { Shift, Store, User, Week } from "@/types";
import { cn } from "@/lib/utils";
import IcalSubscribeButton from "@/components/ical-subscribe-button";
import DeveloperShortcut from "@/components/developer-shortcut";
import ClosedWeekNote from "@/components/closed-week-note";

// ── Store colours ─────────────────────────────────────────────────────────────
const STORE_COLOURS = [
  { keywords: ["galerie"], bg: "#fecdd3", text: "#881337" },
  { keywords: ["beurre"], bg: "#ddd6fe", text: "#3b0764" },
  { keywords: ["grand", "place"], bg: "#bbf7d0", text: "#14532d" },
  { keywords: ["atelier"], bg: "#fed7aa", text: "#7c2d12" },
  { keywords: ["mad", "madeleine"], bg: "#bfdbfe", text: "#1e3a8a" },
  { keywords: ["louise"], bg: "#bae6fd", text: "#0c4a6e" },
];

function storeColour(store: Store | undefined) {
  if (!store) return null;
  const name = store.name.toLowerCase();
  return STORE_COLOURS.find((c) => c.keywords.some((kw) => name.includes(kw))) ?? null;
}

function fmt(h: number) {
  if (h <= 0) return "";
  const whole = Math.floor(h);
  const mins = Math.round((h - whole) * 60);
  return mins > 0 ? `${whole}h${mins.toString().padStart(2, "0")}` : `${whole}h`;
}

const ABSENCE_LABEL: Record<string, string> = {
  sick: "Sick",
  vacation: "Vacation",
  recup: "Recup",
};

const ABSENCE_STYLE: Record<string, string> = {
  sick: "bg-rose-100 text-rose-700",
  vacation: "bg-blue-100 text-blue-700",
  recup: "bg-amber-100 text-amber-700",
};

const STORE_GROUP_ORDER = ["beurre", "grand", "mad", "atelier", "galerie"];

/** The reason is only there for the person themself and for managers. */
function AbsenceBadge({ shift }: { shift: Shift }) {
  if (!shift.absence_type) {
    return shift.store_id == null ? <span className="text-muted-foreground">Absent</span> : null;
  }
  const hours = getShiftAbsenceHours(shift);
  return (
    <span
      className={cn(
        "inline-block rounded px-1.5 py-0.5 text-xs font-semibold",
        ABSENCE_STYLE[shift.absence_type],
      )}
    >
      {ABSENCE_LABEL[shift.absence_type]}
      {hours > 0 && ` ${fmt(hours)}`}
    </span>
  );
}

function WeekLink({ week, direction }: { week: Week | null; direction: "previous" | "next" }) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  const style = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border";
  // Keeps the title centred when there is no week on this side.
  if (!week) return <span aria-hidden className={cn(style, "invisible")} />;
  return (
    <Link
      href={`/planning/${week.id}`}
      aria-label={`Week ${week.week_number}, ${direction} week`}
      className={cn(style, "bg-background transition-colors hover:bg-muted")}
    >
      <Icon className="h-5 w-5" />
    </Link>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function PlanningPage({ params }: { params: Promise<{ weekLabel: string }> }) {
  const [{ weekLabel }, session] = await Promise.all([params, auth()]);

  if (!session?.user) redirect("/login");

  // Signing in with any Google account creates an unapproved user, so a
  // session alone is not enough: only approved staff may see the team's week.
  // The dashboard shows unapproved users the access-restricted screen.
  const viewer = await getCurrentUser();
  if (!viewer) redirect("/dashboard");

  // The segment is a week id ("2026-26"); older shared links use the label.
  const data = await getPlanningPageData(decodeURIComponent(weekLabel));

  if (!data) notFound();

  const { week, weekDates, shifts, users, stores, prevWeek, nextWeek } = data;

  const weekStart = getWeekStartDate(week.week_number, week.year);
  const days = weekDates.map((dateKey, i) => ({ dateKey, date: addDays(weekStart, i) }));
  const today = formatInTimeZone(new Date(), "Europe/Brussels", "yyyy-MM-dd");
  const relativeLabel = relativeWeekLabel(week);

  const storeOf = (shift: Shift) => stores.find((s) => s.id === shift.store_id);
  const storeNameOf = (shift: Shift) => {
    const store = storeOf(shift);
    return (store && isOtherStore(store) && shift.custom_store_name) || store?.name;
  };
  const nameOf = (user: User) => user.nickname || user.first_name;

  const storeGroupPriority = (storeId: number | null | undefined): number => {
    const name = stores.find((s) => s.id === storeId)?.name.toLowerCase();
    const idx = name ? STORE_GROUP_ORDER.findIndex((kw) => name.includes(kw)) : -1;
    return idx === -1 ? STORE_GROUP_ORDER.length : idx;
  };

  // The signed-in person has their own block at the top, so not here again.
  const team = users
    .filter((u) => u.email !== viewer.email)
    .sort((a, b) => {
      if ((a.role === "fix") !== (b.role === "fix")) return a.role === "fix" ? -1 : 1;
      const byStore =
        a.role === "fix" ? storeGroupPriority(a.store_id) - storeGroupPriority(b.store_id) : 0;
      return byStore || nameOf(a).localeCompare(nameOf(b));
    });

  const ownShifts = shifts
    .filter((s) => s.email === viewer.email)
    .sort((a, b) => a.shift_date.localeCompare(b.shift_date));
  const ownHours = ownShifts.reduce((sum, s) => sum + getShiftWorkedHours(s), 0);
  // Managers look something up here; "you have no shifts" would only be noise.
  const showOwnBlock = ownShifts.length > 0 || (shifts.length > 0 && viewer.role !== "admin");

  // Only for people who still have to work this week and can't change it in the
  // app: it may have been reopened for them alone.
  const showClosedNote =
    !week.is_active &&
    weeksFromNow(week) >= 0 &&
    ownShifts.some((s) => s.store_id != null) &&
    !(await getMyAccessibleWeekIds()).includes(week.id);

  return (
    <div className="min-h-screen bg-background">
      <DeveloperShortcut />
      {/* Header */}
      <header className="border-b bg-card px-4 pb-4 pt-2 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-2">
          <div className="flex items-center justify-between gap-4">
            <Link
              href="/dashboard"
              className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <Home className="h-4 w-4" />
              Dashboard
            </Link>
            <IcalSubscribeButton email={viewer.email} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <WeekLink week={prevWeek} direction="previous" />
            <div className="min-w-0 text-center">
              <h1 className="text-xl font-bold tracking-tight">Week {week.week_number}</h1>
              <p className="text-sm text-muted-foreground">
                {relativeLabel && `${relativeLabel} · `}
                {getWeekDateRangeWithYear(week.week_number, week.year)}
              </p>
            </div>
            <WeekLink week={nextWeek} direction="next" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6">
        {!week.published_at && viewer.role === "admin" && shifts.length > 0 && (
          <p className="rounded-xl border bg-muted px-4 py-3 text-sm">
            This is a draft. Only managers can see it until it is published.
          </p>
        )}

        {shifts.length === 0 && (
          <p className="py-16 text-center text-sm text-muted-foreground">
            No schedule for this week{weeksFromNow(week) >= 0 && " yet"}.
          </p>
        )}

        {showOwnBlock && (
          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold">Your shifts</h2>
              {ownHours > 0 && (
                <span className="text-sm text-muted-foreground">{fmt(ownHours)} this week</span>
              )}
            </div>
            {ownShifts.length === 0 ? (
              <p className="rounded-xl border bg-card px-4 py-4 text-sm">
                {weeksFromNow(week) > 0
                  ? "You have no shifts planned for this week yet."
                  : "You have no shifts this week."}
              </p>
            ) : (
              <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                {ownShifts.map((shift) => {
                  const colour = storeColour(storeOf(shift));
                  const alongside = shiftsAlongside(shift, shifts).flatMap(
                    (s) => users.find((u) => u.email === s.email) ?? [],
                  );
                  const date = parseISO(shift.shift_date);
                  return (
                    <li key={shift.id} className="flex">
                      <div
                        aria-hidden
                        className="w-1.5 shrink-0 bg-muted"
                        style={
                          colour && shift.store_id != null
                            ? { backgroundColor: colour.bg }
                            : undefined
                        }
                      />
                      <div className="flex min-w-0 flex-1 gap-3 px-3 py-3 sm:px-4">
                        <div className="w-16 shrink-0">
                          <p className="font-semibold">{format(date, "EEE")}</p>
                          <p className="text-sm text-muted-foreground">{format(date, "d MMM")}</p>
                          {shift.shift_date === today && (
                            <span className="mt-1 inline-block rounded bg-primary px-1.5 py-0.5 text-xs font-semibold text-primary-foreground">
                              Today
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          {shift.store_id != null && (
                            <>
                              <p className="text-lg font-bold leading-6 tabular-nums">
                                {shift.start_time} – {shift.end_time}
                              </p>
                              <p className="font-medium">{storeNameOf(shift)}</p>
                              <p className="text-sm text-muted-foreground">
                                {alongside.length > 0
                                  ? `With ${alongside.map(nameOf).sort().join(", ")}`
                                  : "Nobody else planned at the same time"}
                              </p>
                            </>
                          )}
                          <AbsenceBadge shift={shift} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {showClosedNote && <ClosedWeekNote week={week} />}
          </section>
        )}

        {team.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Team</h2>
            {team.map((user) => {
              const userShifts = shifts.filter((s) => s.email === user.email);
              const totalHours = userShifts.reduce((sum, s) => sum + getShiftWorkedHours(s), 0);
              const shiftOn = (dateKey: string) =>
                userShifts.find((s) => s.shift_date === dateKey);

              return (
                <div
                  key={user.email}
                  className={cn(
                    "overflow-hidden rounded-xl border bg-card shadow-sm",
                    user.role === "fix" && "border-l-4 border-l-purple-400",
                  )}
                >
                  <div className="flex items-center justify-between border-b bg-muted/20 px-3 py-2 sm:px-4">
                    <div className="flex min-w-0 items-center gap-2">
                      {user.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={user.image}
                          alt=""
                          className="h-7 w-7 rounded-full border object-cover"
                        />
                      ) : (
                        <div
                          aria-hidden
                          className="flex h-7 w-7 items-center justify-center rounded-full border bg-primary/10 text-[10px] font-bold text-primary"
                        >
                          {nameOf(user).slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <h3 className="truncate text-sm font-semibold">{nameOf(user)}</h3>
                    </div>
                    {totalHours > 0 && (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {fmt(totalHours)}
                      </span>
                    )}
                  </div>

                  {/* Phones: one line per day that has something. The grid below
                      would leave ~43px per day, too narrow for a store name. */}
                  <div className="divide-y sm:hidden">
                    {days.map(({ dateKey, date }) => {
                      const shift = shiftOn(dateKey);
                      if (!shift) return null;
                      const colour = shift.store_id != null ? storeColour(storeOf(shift)) : null;
                      return (
                        <div
                          key={dateKey}
                          className="flex flex-wrap items-center gap-x-3 px-3 py-2 text-[13px]"
                          style={
                            colour ? { backgroundColor: colour.bg, color: colour.text } : undefined
                          }
                        >
                          <span className="w-12 shrink-0 font-medium">{format(date, "EEE d")}</span>
                          {shift.store_id != null && (
                            <>
                              <span className="shrink-0 font-bold tabular-nums">
                                {shift.start_time} – {shift.end_time}
                              </span>
                              <span className="min-w-0 truncate">{storeNameOf(shift)}</span>
                            </>
                          )}
                          <AbsenceBadge shift={shift} />
                        </div>
                      );
                    })}
                  </div>

                  <div className="hidden grid-cols-7 divide-x text-center sm:grid">
                    {days.map(({ dateKey, date }) => {
                      const shift = shiftOn(dateKey);
                      const colour =
                        shift?.store_id != null ? storeColour(storeOf(shift)) : null;
                      return (
                        <div key={dateKey} className="flex min-h-[76px] min-w-0 flex-col">
                          <p className="border-b bg-muted/10 py-1 text-xs font-medium text-muted-foreground">
                            {format(date, "EEE d")}
                          </p>
                          <div
                            className="flex flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs"
                            style={
                              colour
                                ? { backgroundColor: colour.bg, color: colour.text }
                                : undefined
                            }
                          >
                            {!shift && <span className="text-muted-foreground/40">—</span>}
                            {shift?.store_id != null && (
                              <>
                                <span className="font-bold tabular-nums">
                                  {shift.start_time} – {shift.end_time}
                                </span>
                                <span className="text-[11px] leading-tight">
                                  {storeNameOf(shift)}
                                </span>
                              </>
                            )}
                            {shift && <AbsenceBadge shift={shift} />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </main>

      <footer className="mt-8 border-t py-4 text-center text-xs text-muted-foreground">
        Neuhaus Planner · Read-only view
      </footer>
    </div>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ weekLabel: string }> }) {
  const { weekLabel } = await params;
  const key = decodeURIComponent(weekLabel);
  // "2026-26" → "Week 26 · 2026"; older label links keep their label.
  const id = /^(\d{4})-(\d{1,2})$/.exec(key);
  const label = id ? `Week ${Number(id[2])} · ${id[1]}` : key;
  return { title: `Planning ${label} · Neuhaus` };
}
