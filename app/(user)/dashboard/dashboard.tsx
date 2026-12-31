"use client";
import { Fragment, useEffect, useState } from "react";
import { useUser } from "@/context/user-context";
import {
  CheckCircle2,
  Send,
  Sun,
  Sunset,
  Calendar as CalendarIcon,
  X,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Lock,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Repeat } from "lucide-react";
import { Week, Availability, AvailabilityTemplate, DayAvailability } from "@/types";
// import AdminSkeleton from "@/components/admin-skeleton";
import UserSkeleton from "@/components/user-skeleton";
import {
  insertAvailability,
  updateAvailability,
  saveAvailabilityTemplate,
} from "@/action/supabase";
import { loadStudentDashboard } from "@/action/page-data";
import { initialOrFresh } from "@/lib/initial-data";
// import { useRouter } from "next/navigation";
import {
  getWeekDateRange,
  getWeekDateRangeWithYear,
  getWeekStartDate,
  hasAnyAvailability,
  weeksFromNow,
} from "@/help_functions";
import ClosedWeekNote from "@/components/closed-week-note";
import AvailabilityForm from "@/components/availability-form";
import NotificationHint from "@/components/notification-hint";
import { format, addDays, getISOWeek } from "date-fns";

import { getInitials } from "@/help_functions";

const DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;
const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const getDayDate = (weekNumber: number, year: number, index: number) =>
  format(addDays(getWeekStartDate(weekNumber, year), index), "d MMM");

const AVAILABILITY_OPTIONS = [
  {
    value: "not_available" as const,
    label: "Not Available",
    icon: X,
    color: "text-red-600",
    bg: "bg-red-50 dark:bg-red-950/30",
    border: "border-red-200 dark:border-red-800",
  },
  {
    value: "morning" as const,
    label: "Morning",
    icon: Sun,
    color: "text-amber-600",
    bg: "bg-amber-50 dark:bg-amber-950/30",
    border: "border-amber-200 dark:border-amber-800",
  },
  {
    value: "afternoon" as const,
    label: "Afternoon",
    icon: Sunset,
    color: "text-orange-600",
    bg: "bg-orange-50 dark:bg-orange-950/30",
    border: "border-orange-200 dark:border-orange-800",
  },
  {
    value: "whole_day" as const,
    label: "Whole Day",
    icon: CalendarIcon,
    color: "text-green-600",
    bg: "bg-green-50 dark:bg-green-950/30",
    border: "border-green-200 dark:border-green-800",
  },
];

function TemplateSummary({ template }: { template: AvailabilityTemplate }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {DAYS.map((day, index) => {
        const value = template[day];
        const option =
          AVAILABILITY_OPTIONS.find((opt) => opt.value === value) ??
          AVAILABILITY_OPTIONS[0];
        return (
          <div
            key={day}
            title={`${DAY_LABELS[index]}: ${option.label}`}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold",
              value === "not_available"
                ? "border-muted text-muted-foreground"
                : `${option.bg} ${option.border} ${option.color}`,
            )}
          >
            {DAY_LABELS[index][0]}
          </div>
        );
      })}
      {template.hours > 0 && (
        <span className="ml-1 text-sm text-muted-foreground">{template.hours}h / week</span>
      )}
      {template.comment && (
        <span className="w-full truncate text-sm text-muted-foreground">{template.comment}</span>
      )}
    </div>
  );
}

type DashboardData = Awaited<ReturnType<typeof loadStudentDashboard>>;

export default function Dashboard({ initial }: { initial: Promise<DashboardData> }) {
  const user = useUser();
  // console.log("User in Dashboard:", user);
  const [availabilities, setAvailabilities] = useState<
    Record<string, Record<string, DayAvailability>>
  >({});
  const [weekHours, setWeekHours] = useState<Record<string, number>>({});
  const [activeWeeks, setActiveWeeks] = useState<Week[]>([]);
  const [allWeeks, setAllWeeks] = useState<Week[]>([]);
  // Weeks individually reopened for this student (globally closed, but open to them).
  const [accessibleWeekIds, setAccessibleWeekIds] = useState<Set<string>>(new Set());
  const [weekComments, setWeekComments] = useState<Record<string, string>>({});
  const [submittedWeeks, setSubmittedWeeks] = useState<Set<string>>(new Set());
  const [currentAvailability, setCurrentAvailability] = useState<Availability[]>([]);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [editingWeek, setEditingWeek] = useState<string | null>(null);
  const [editingSubmittedWeek, setEditingSubmittedWeek] = useState<Availability | null>(null);
  // Week waiting for the student to confirm it has no available day.
  const [confirmNoDaysWeek, setConfirmNoDaysWeek] = useState<string | null>(null);
  const [expandedWeeks, setExpandedWeeks] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const [template, setTemplate] = useState<AvailabilityTemplate | null>(null);
  const [templateDays, setTemplateDays] = useState<Record<string, DayAvailability>>({});
  const [templateHours, setTemplateHours] = useState(0);
  const [templateComment, setTemplateComment] = useState("");
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);

  const showWeeks = ({ availability, weeks, accessibleWeekIds }: DashboardData) => {
    const availabilityData = availability;
    const weeksData = weeks;
    const accessIds = new Set(accessibleWeekIds);
    const activeWeeksData: Week[] = weeksData
      .filter((week) => !availabilityData.some((a) => a.week_id === week.id))
      .filter((week) => week.is_active === true || accessIds.has(week.id))
      .sort((a, b) => (a.year !== b.year ? a.year - b.year : a.week_number - b.week_number));

    setCurrentAvailability(availabilityData);
    setActiveWeeks(activeWeeksData);
    setAllWeeks(weeksData);
    setAccessibleWeekIds(accessIds);
    setLoading(false);
  };

  const showTemplate = ({ template: templateData }: DashboardData) => {
    setTemplate(templateData);
    if (templateData) {
      setTemplateDays({
        monday: templateData.monday,
        tuesday: templateData.tuesday,
        wednesday: templateData.wednesday,
        thursday: templateData.thursday,
        friday: templateData.friday,
        saturday: templateData.saturday,
        sunday: templateData.sunday,
      });
      setTemplateHours(templateData.hours);
      setTemplateComment(templateData.comment);
    }
  };

  const isWeekActive = (weekId: string) =>
    allWeeks.find((w) => w.id === weekId)?.is_active !== false || accessibleWeekIds.has(weekId);

  // Leaves the template alone, so edits to it that aren't saved yet stay.
  const fetchData = async () => showWeeks(await loadStudentDashboard());

  useEffect(() => {
    const load = async () => {
      const data = await initialOrFresh(initial, loadStudentDashboard);
      showWeeks(data);
      showTemplate(data);
    };
    load();
  }, [initial]);

  const handleTemplateDayToggle = (day: string, availability: DayAvailability) => {
    setTemplateDays((prev) => ({ ...prev, [day]: availability }));
  };

  const templateHasAnyAvailability = () => hasAnyAvailability(templateDays);

  const canSaveTemplate = () => !templateHasAnyAvailability() || templateHours > 0;

  const handleSaveTemplate = async (enabled: boolean, options?: { silent?: boolean }) => {
    if (enabled && !canSaveTemplate()) {
      toast.error("Please set your availability and desired hours before enabling auto-fill.");
      return;
    }
    setSavingTemplate(true);
    try {
      const record: AvailabilityTemplate = {
        email: user?.email || "",
        is_enabled: enabled,
        monday: templateDays.monday || "not_available",
        tuesday: templateDays.tuesday || "not_available",
        wednesday: templateDays.wednesday || "not_available",
        thursday: templateDays.thursday || "not_available",
        friday: templateDays.friday || "not_available",
        saturday: templateDays.saturday || "not_available",
        sunday: templateDays.sunday || "not_available",
        hours: templateHours,
        comment: templateComment,
      };
      // The server returns null when the database rejects the write; without
      // this check the success toast below would show for a failed save.
      const templateResult = await saveAvailabilityTemplate(record);
      if (!templateResult || templateResult.length === 0) {
        throw new Error("Your template was not saved. Please try again.");
      }
      // Enabling can retroactively fill already-open weeks (see
      // applyTemplateToOpenWeeks), so the pending/submitted week lists need
      // refreshing too, not just the template card itself.
      const data = await loadStudentDashboard();
      showWeeks(data);
      showTemplate(data);
      if (!options?.silent) {
        toast.success(enabled ? "Weekly template saved and enabled" : "Weekly template saved");
      }
    } catch (error) {
      console.error("Error saving availability template:", error);
      toast.error(error instanceof Error ? error.message : "Failed to save template");
    } finally {
      setSavingTemplate(false);
    }
  };

  const currentDate = new Date();

  const handleDayToggle = (weekId: string, day: string, availability: DayAvailability) => {
    setAvailabilities((prev) => ({
      ...prev,
      [weekId]: {
        ...(prev[weekId] || {}),
        [day]: availability,
      },
    }));
  };

  // Desired hours are required only when the student is actually available for at
  // least one day: a 0 on an otherwise-available week reaches the planner as
  // "wants zero hours" and quietly drops them from the schedule. A fully
  // unavailable week has nothing to request hours for, so it submits as-is.
  const needsDesiredHours = (weekId: string) => hasAnyAvailability(availabilities[weekId]);
  const canSubmitWeek = (weekId: string) =>
    !needsDesiredHours(weekId) || (weekHours[weekId] || 0) > 0;

  // A week without any available day can be a forgotten day or a form sent by
  // accident, so ask first. Sending stays possible: some weeks are really off.
  const hasNoDays = (weekId: string) => !hasAnyAvailability(availabilities[weekId]);

  const handleSubmitAvailability = async (weekId: string, confirmed = false) => {
    if (!canSubmitWeek(weekId)) {
      toast.error("Please enter how many hours you'd like to work this week.");
      return;
    }
    if (!confirmed && hasNoDays(weekId)) {
      setConfirmNoDaysWeek(weekId);
      return;
    }
    setSubmitting(weekId);
    try {
      const weekAvailability = availabilities[weekId] || {};
      // console.log(
      // 	"This is the week ",
      // 	availabilities[weekId],
      // 	" and this is the result",
      // 	weekAvailability,
      // );
      const availability: Availability = {
        email: user?.email || "",
        week_id: weekId,
        week_number: parseInt(weekId.split("-")[1], 10),
        monday: weekAvailability.monday || "not_available",
        tuesday: weekAvailability.tuesday || "not_available",
        wednesday: weekAvailability.wednesday || "not_available",
        thursday: weekAvailability.thursday || "not_available",
        friday: weekAvailability.friday || "not_available",
        saturday: weekAvailability.saturday || "not_available",
        sunday: weekAvailability.sunday || "not_available",
        hours: weekHours[weekId] || 0,
        year: parseInt(weekId.split("-")[0], 10),
        comment: weekComments[weekId] || "",
      };

      // console.log("Submitting availability:", availability);
      const saved = await insertAvailability(availability);
      if (!saved || saved.length === 0) {
        throw new Error("Your availability was not saved. Please try again.");
      }

      // Refetch data to update both completed and active weeks
      await fetchData();

      setEditingWeek(null);
      setSubmittedWeeks((prev) => new Set([...prev, weekId]));
      toast.success(`Availability submitted for Week ${weekId.split("-")[1]}`);
    } catch (error) {
      console.error("Error submitting availability:", error);
      toast.error(error instanceof Error ? error.message : "Failed to submit availability");
    } finally {
      setSubmitting(null);
    }
  };

  const handleEditSubmittedWeek = (week: Availability) => {
    // Pre-populate the availabilities and hours for editing
    setAvailabilities((prev) => ({
      ...prev,
      [week.week_id]: {
        monday: week.monday,
        tuesday: week.tuesday,
        wednesday: week.wednesday,
        thursday: week.thursday,
        friday: week.friday,
        saturday: week.saturday,
        sunday: week.sunday,
      },
    }));
    setWeekHours((prev) => ({ ...prev, [week.week_id]: week.hours }));
    setWeekComments((prev) => ({ ...prev, [week.week_id]: week.comment }));
    setEditingSubmittedWeek(week);
  };

  const handleUpdateAvailability = async (confirmed = false) => {
    if (!editingSubmittedWeek) return;

    if (!isWeekActive(editingSubmittedWeek.week_id)) {
      toast.error("This week has been closed and can no longer be edited.");
      setEditingSubmittedWeek(null);
      return;
    }

    if (!canSubmitWeek(editingSubmittedWeek.week_id)) {
      toast.error("Please enter how many hours you'd like to work this week.");
      return;
    }

    if (!confirmed && hasNoDays(editingSubmittedWeek.week_id)) {
      setConfirmNoDaysWeek(editingSubmittedWeek.week_id);
      return;
    }

    setSubmitting(editingSubmittedWeek.week_id);
    try {
      const weekAvailability = availabilities[editingSubmittedWeek.week_id] || {};
      const updatedAvailability: Availability = {
        ...editingSubmittedWeek,
        monday: weekAvailability.monday || "not_available",
        tuesday: weekAvailability.tuesday || "not_available",
        wednesday: weekAvailability.wednesday || "not_available",
        thursday: weekAvailability.thursday || "not_available",
        friday: weekAvailability.friday || "not_available",
        saturday: weekAvailability.saturday || "not_available",
        sunday: weekAvailability.sunday || "not_available",
        hours: weekHours[editingSubmittedWeek.week_id] || 0,
        comment: weekComments[editingSubmittedWeek.week_id] || "",
      };

      const updated = await updateAvailability(updatedAvailability);
      if (!updated || updated.length === 0) {
        throw new Error("Your changes were not saved. Please try again.");
      }

      // Refetch data to update the display
      await fetchData();

      setEditingSubmittedWeek(null);
      toast.success(`Availability updated for Week ${editingSubmittedWeek.week_number}`);
    } catch (error) {
      console.error("Error updating availability:", error);
      toast.error(error instanceof Error ? error.message : "Failed to update availability");
    } finally {
      setSubmitting(null);
    }
  };

  const getSelectedDaysCount = (weekId: string) => {
    const weekAvailability = availabilities[weekId] || {};
    return Object.values(weekAvailability).filter(
      (availability) => availability !== "not_available",
    ).length;
  };

  const toggleWeekExpansion = (weekId: string) => {
    setExpandedWeeks((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(weekId)) {
        newSet.delete(weekId);
      } else {
        newSet.add(weekId);
      }
      return newSet;
    });
  };

  const getSubmittedWeekAvailabilityCount = (week: Availability) => {
    return DAYS.filter((day) => week[day] !== "not_available").length;
  };

  const pendingWeeks = activeWeeks.filter((w) => !submittedWeeks.has(w.id));
  // const completedWeeks = activeWeeks.filter((w) => submittedWeeks.has(w.id));
  const completedWeeks = currentAvailability;

  // Sent weeks: what can still be changed first, then what is coming up, and past
  // weeks last. The next one to matter is always at the top of its group.
  const submittedGroup = (week: Availability): "open" | "locked" | "past" => {
    if (weeksFromNow(week) < 0) return "past";
    return isWeekActive(week.week_id) ? "open" : "locked";
  };
  const GROUP_ORDER = ["open", "locked", "past"];
  // const completedWeeks =
  // console.log("Completed Weeks:", completedWeeks);

  // The latest week sent before this one in which the student could work.
  const getWeekToCopy = (week: Pick<Week, "week_number" | "year">) =>
    currentAvailability
      .filter(
        (sent) =>
          weeksFromNow(sent) < weeksFromNow(week) && getSubmittedWeekAvailabilityCount(sent) > 0,
      )
      .sort((a, b) => weeksFromNow(b) - weeksFromNow(a))[0];

  const renderWeekForm = (week: Pick<Week, "id" | "week_number" | "year">) => {
    const source = getWeekToCopy(week);
    const sourceDays = source ? getSubmittedWeekAvailabilityCount(source) : 0;
    return (
      <AvailabilityForm
        days={availabilities[week.id]}
        hours={weekHours[week.id] || 0}
        comment={weekComments[week.id] || ""}
        hoursLabel="Hours you'd like this week"
        dates={DAYS.map((_, index) => getDayDate(week.week_number, week.year, index))}
        copyFrom={
          source && {
            label: `Same as week ${source.week_number} (${sourceDays} day${sourceDays !== 1 ? "s" : ""}, ${source.hours}h)`,
            // The comment stays out: it is usually about that one week.
            onCopy: () => {
              setAvailabilities((prev) => ({
                ...prev,
                [week.id]: Object.fromEntries(DAYS.map((day) => [day, source[day]])),
              }));
              setWeekHours((prev) => ({ ...prev, [week.id]: source.hours }));
            },
          }
        }
        onDayChange={(day, availability) => handleDayToggle(week.id, day, availability)}
        onHoursChange={(hours) => setWeekHours((prev) => ({ ...prev, [week.id]: hours }))}
        onCommentChange={(comment) =>
          setWeekComments((prev) => ({ ...prev, [week.id]: comment }))
        }
      />
    );
  };

  if (loading) {
    return <UserSkeleton />;
  }

  return (
    <div className="flex flex-col gap-6 sm:p-6">
      {/* Welcome Header */}
      <div className="flex items-center gap-3 sm:gap-4">
        <Avatar className="h-11 w-11 sm:h-16 sm:w-16">
          <AvatarImage src={user?.image} alt={user?.first_name} referrerPolicy="no-referrer" />
          <AvatarFallback className="text-lg">
            {user?.first_name ? getInitials(user.first_name) : "U"}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <h1 className="text-xl font-bold sm:text-3xl">Welcome back, {user?.first_name}!</h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            {format(currentDate, "EEEE, MMMM d")} · Week {getISOWeek(currentDate)}
          </p>
        </div>
      </div>

      <NotificationHint />

      {/* Weeks still to fill in: the reason students open the app, so always first */}
      <div>
        <h2 className="mb-3 text-xl font-semibold">
          Weeks to fill in{pendingWeeks.length > 0 && ` (${pendingWeeks.length})`}
        </h2>
        {pendingWeeks.length === 0 ? (
          <Card className="py-4">
            <CardContent className="flex items-center gap-3 px-4">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-green-500" />
              <p className="text-sm">All caught up! You have sent every open week.</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="gap-0 divide-y overflow-hidden py-0">
            {pendingWeeks.map((week) => {
              const hasDraft =
                getSelectedDaysCount(week.id) > 0 || (weekHours[week.id] || 0) > 0;
              return (
                <Dialog
                  key={week.id}
                  open={editingWeek === week.id}
                  onOpenChange={(open) => setEditingWeek(open ? week.id : null)}
                >
                  {/* The whole row opens the week, so there is no small button to aim for. */}
                  <DialogTrigger asChild>
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:bg-muted"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">Week {week.week_number}</span>
                        <span className="block text-sm text-muted-foreground">
                          {getWeekDateRange(week.week_number, week.year)}
                        </span>
                      </span>
                      {hasDraft && (
                        <span className="shrink-0 text-sm font-medium text-amber-700 dark:text-amber-400">
                          Not sent yet
                        </span>
                      )}
                      <ChevronRight
                        className="h-5 w-5 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                    </button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[95dvh] overflow-y-auto p-4 sm:p-6">
                    <DialogHeader>
                      <DialogTitle>Week {week.week_number}</DialogTitle>
                      <DialogDescription>
                        {getWeekDateRangeWithYear(week.week_number, week.year)}
                      </DialogDescription>
                    </DialogHeader>
                    {renderWeekForm(week)}
                    <Button
                      className="min-h-11"
                      onClick={() => handleSubmitAvailability(week.id)}
                      disabled={submitting === week.id || !canSubmitWeek(week.id)}
                    >
                      <Send className="h-4 w-4" />
                      {submitting === week.id ? "Sending..." : "Send"}
                    </Button>
                  </DialogContent>
                </Dialog>
              );
            })}
          </Card>
        )}
      </div>

      {/* Weekly Template */}
      <Card className="py-4">
        <CardContent className="space-y-3 px-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 font-semibold">
                <Repeat className="h-4 w-4 shrink-0 text-primary" />
                Weekly template
              </h2>
              <p className="text-sm text-muted-foreground">
                {!template
                  ? "Same days every week? Set them once and new weeks are filled in for you."
                  : template.is_enabled
                    ? "New weeks are filled in for you."
                    : "Auto-fill is off."}
              </p>
            </div>
            {/* Only once there is a template: switching on an empty one would send
                "not available" for every open week. */}
            {template && (
              <Switch
                checked={template.is_enabled}
                disabled={savingTemplate}
                onCheckedChange={(checked) => handleSaveTemplate(checked)}
                aria-label="Fill in new weeks automatically"
              />
            )}
          </div>
          {template && <TemplateSummary template={template} />}
          <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="min-h-11 sm:min-h-0">
                {template ? "Edit template" : "Set up template"}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[95dvh] overflow-y-auto p-4 sm:p-6">
              <DialogHeader>
                <DialogTitle>Weekly template</DialogTitle>
                <DialogDescription>
                  Used for new weeks while auto-fill is on. You can still change each week.
                </DialogDescription>
              </DialogHeader>
              <AvailabilityForm
                days={templateDays}
                hours={templateHours}
                comment={templateComment}
                hoursLabel="Hours you'd like in a normal week"
                onDayChange={handleTemplateDayToggle}
                onHoursChange={setTemplateHours}
                onCommentChange={setTemplateComment}
              />
              <Button
                className="min-h-11"
                onClick={async () => {
                  await handleSaveTemplate(template?.is_enabled ?? false);
                  setTemplateDialogOpen(false);
                }}
                disabled={savingTemplate || !canSaveTemplate()}
              >
                {savingTemplate ? "Saving..." : "Save template"}
              </Button>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>

      {/* Submitted Weeks */}
      {completedWeeks.length > 0 && (
        <div>
          <h2 className="mb-4 text-xl font-semibold">Submitted Availability</h2>
          <div className="grid gap-4">
            {completedWeeks
              .slice()
              .sort((a, b) => {
                const group = submittedGroup(a);
                const byGroup =
                  GROUP_ORDER.indexOf(group) - GROUP_ORDER.indexOf(submittedGroup(b));
                if (byGroup !== 0) return byGroup;
                // Counted from today, so weeks of different years stay in order.
                const byDate = weeksFromNow(a) - weeksFromNow(b);
                return group === "past" ? -byDate : byDate;
              })
              .map((week, index, sortedWeeks) => {
                const isExpanded = expandedWeeks.has(week.week_id);
                const availableDaysCount = getSubmittedWeekAvailabilityCount(week);
                const weekActive = isWeekActive(week.week_id);
                const group = submittedGroup(week);
                const startsGroup =
                  group !== "open" &&
                  (index === 0 || submittedGroup(sortedWeeks[index - 1]) !== group);

                return (
                  <Fragment key={week.week_id}>
                    {startsGroup && (
                      <div className="flex items-center gap-3 py-1">
                        <div className="h-px flex-1 bg-border" />
                        <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                          {group === "locked" && <Lock className="h-3 w-3" />}
                          {group === "locked" ? "Locked" : "Past weeks"}
                        </span>
                        <div className="h-px flex-1 bg-border" />
                      </div>
                    )}
                    <Card className="border-green-200 bg-green-50/50 dark:border-green-900 dark:bg-green-900/10 hover:bg-green-100/50 dark:hover:bg-green-900/20 transition-colors">
                      <CardContent className="p-0">
                        <button
                          onClick={() => toggleWeekExpansion(week.week_id)}
                          className="w-full rounded-lg p-4 text-left sm:p-6"
                        >
                          {/* Stacks on phones: as a single justify-between row the
                              summary text could not shrink, so it collapsed into a
                              narrow column while the badges overflowed the card.
                              min-w-0 is what actually lets the text wrap normally. */}
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="shrink-0 rounded-full dark:bg-green-900 dark:text-green-400 bg-green-100 p-2 text-green-600">
                                <CheckCircle2 className="h-5 w-5" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium text-lg">Week {week.week_number}</p>
                                <p className="text-sm text-muted-foreground">
                                  {availableDaysCount} day{availableDaysCount !== 1 ? "s" : ""}{" "}
                                  available • {week.hours > 0 && `${week.hours} hours desired • `}(
                                  {getWeekDateRangeWithYear(week.week_number, week.year)})
                                  {week.comment && ` • ${week.comment}`}
                                </p>
                              </div>
                            </div>
                            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
                              <span className="rounded-full dark:bg-green-900 dark:text-green-400 bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
                                Submitted
                              </span>
                              {week.from_template && (
                                <span className="flex items-center gap-1 rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-400">
                                  <Repeat className="h-3 w-3" />
                                  Auto-filled — review it
                                </span>
                              )}
                              {!weekActive && (
                                <span className="flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                                  <Lock className="h-3 w-3" />
                                  Locked
                                </span>
                              )}
                              {isExpanded ? (
                                <ChevronUp className="ml-auto h-5 w-5 shrink-0 text-muted-foreground sm:ml-0" />
                              ) : (
                                <ChevronDown className="ml-auto h-5 w-5 shrink-0 text-muted-foreground sm:ml-0" />
                              )}
                            </div>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="px-6 pb-6 border-t border-green-200 dark:border-green-800">
                            <div className="pt-4">
                              <h4 className="font-medium mb-3 text-muted-foreground text-sm">
                                Weekly Schedule
                              </h4>
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7">
                                {DAYS.map((day, index) => {
                                  const availability = week[day];
                                  const option = AVAILABILITY_OPTIONS.find(
                                    (opt) => opt.value === availability,
                                  );
                                  const Icon = option?.icon || X;

                                  return (
                                    <div key={day} className="rounded-lg border bg-card/50 p-3">
                                      <div className="text-xs font-medium text-muted-foreground mb-1">
                                        {DAY_LABELS[index]}{" "}
                                        <span className="font-normal">
                                          {getDayDate(week.week_number, week.year, index)}
                                        </span>
                                      </div>
                                      <div
                                        className={cn(
                                          "flex items-center gap-2",
                                          option?.color || "text-muted-foreground",
                                        )}
                                      >
                                        <Icon className="h-4 w-4 flex-shrink-0" />
                                        <span className="text-sm font-medium truncate">
                                          {option?.label === "Not Available"
                                            ? "N/A"
                                            : option?.label || "N/A"}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              {!weekActive && <ClosedWeekNote week={week} className="pt-4" />}
                              <div className="pt-4 flex justify-end">
                                <Button
                                  onClick={() => handleEditSubmittedWeek(week)}
                                  variant="outline"
                                  size="sm"
                                  className="flex items-center gap-2"
                                  disabled={!weekActive}
                                >
                                  <CalendarIcon className="h-4 w-4" />
                                  Edit Availability
                                </Button>
                              </div>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </Fragment>
                );
              })}
          </div>
        </div>
      )}

      {/* Edit Submitted Week Dialog */}
      <Dialog
        open={!!editingSubmittedWeek}
        onOpenChange={(open) => {
          if (!open) {
            setEditingSubmittedWeek(null);
          }
        }}
      >
        <DialogContent className="max-h-[95dvh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Week {editingSubmittedWeek?.week_number}</DialogTitle>
            <DialogDescription>
              {editingSubmittedWeek &&
                getWeekDateRangeWithYear(
                  editingSubmittedWeek.week_number,
                  editingSubmittedWeek.year,
                )}
            </DialogDescription>
          </DialogHeader>
          {editingSubmittedWeek && (
            <>
              {renderWeekForm({
                id: editingSubmittedWeek.week_id,
                week_number: editingSubmittedWeek.week_number,
                year: editingSubmittedWeek.year,
              })}
              <Button
                className="min-h-11"
                onClick={() => handleUpdateAvailability()}
                disabled={
                  submitting === editingSubmittedWeek.week_id ||
                  !canSubmitWeek(editingSubmittedWeek.week_id)
                }
              >
                <Send className="h-4 w-4" />
                {submitting === editingSubmittedWeek.week_id ? "Saving..." : "Save changes"}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* No available day: ask before sending */}
      <Dialog
        open={!!confirmNoDaysWeek}
        onOpenChange={(open) => !open && !submitting && setConfirmNoDaysWeek(null)}
      >
        <DialogContent>
          {confirmNoDaysWeek && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {weekHours[confirmNoDaysWeek]
                    ? "Send without any available days?"
                    : "Not available all week?"}
                </DialogTitle>
                <DialogDescription>
                  {weekHours[confirmNoDaysWeek]
                    ? `You asked for ${weekHours[confirmNoDaysWeek]} hours, but every day is set to Off. Explain in the comment if this is what you meant.`
                    : `Every day of week ${confirmNoDaysWeek.split("-")[1]} is set to Off.`}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <label htmlFor="no-days-comment" className="block text-sm font-medium">
                  Comment
                </label>
                <textarea
                  id="no-days-comment"
                  value={weekComments[confirmNoDaysWeek] || ""}
                  onChange={(e) =>
                    setWeekComments((prev) => ({ ...prev, [confirmNoDaysWeek]: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-primary focus:border-transparent resize-none"
                  rows={3}
                />
              </div>
              <DialogFooter className="gap-2 sm:gap-2">
                <Button
                  variant="outline"
                  className="min-h-11 sm:min-h-0"
                  disabled={!!submitting}
                  onClick={() => setConfirmNoDaysWeek(null)}
                >
                  Go back
                </Button>
                <Button
                  className="min-h-11 sm:min-h-0"
                  disabled={!!submitting}
                  onClick={async () => {
                    if (editingSubmittedWeek) await handleUpdateAvailability(true);
                    else await handleSubmitAvailability(confirmNoDaysWeek, true);
                    setConfirmNoDaysWeek(null);
                  }}
                >
                  {submitting
                    ? "Sending..."
                    : weekHours[confirmNoDaysWeek]
                      ? "Send anyway"
                      : "Yes, send"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
