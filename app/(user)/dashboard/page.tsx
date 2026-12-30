"use client";
import { Fragment, useEffect, useState } from "react";
import { useUser } from "@/context/user-context";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Send,
  CalendarDays,
  Sun,
  Sunset,
  Calendar as CalendarIcon,
  X,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Lock,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  getAllWeeks,
  insertAvailability,
  updateAvailability,
  getMyAvailability,
  getMyAccessibleWeekIds,
  getMyAvailabilityTemplate,
  saveAvailabilityTemplate,
} from "@/action/supabase";
// import { useRouter } from "next/navigation";
import {
  getWeekDateRange,
  getWeekDateRangeWithYear,
  getWeekStartDate,
  hasAnyAvailability,
  weeksFromNow,
} from "@/help_functions";
import ClosedWeekNote from "@/components/closed-week-note";
import { format, addDays } from "date-fns";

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

export default function Dashboard() {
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
  // Week waiting for the student to confirm hours without any available day.
  const [confirmNoDaysWeek, setConfirmNoDaysWeek] = useState<string | null>(null);
  const [expandedWeeks, setExpandedWeeks] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const [template, setTemplate] = useState<AvailabilityTemplate | null>(null);
  const [templateDays, setTemplateDays] = useState<Record<string, DayAvailability>>({});
  const [templateHours, setTemplateHours] = useState(0);
  const [templateComment, setTemplateComment] = useState("");
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);

  const fetchData = async () => {
    const availabilityData = await getMyAvailability();
    const weeksData = await getAllWeeks();
    const accessIds = new Set(await getMyAccessibleWeekIds());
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

  const fetchTemplate = async () => {
    const templateData = await getMyAvailabilityTemplate();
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

  useEffect(() => {
    fetchData();
    fetchTemplate();
  }, [user?.email]);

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
      await Promise.all([fetchTemplate(), fetchData()]);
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
  const formattedDate = currentDate.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const getWeekNumber = (date: Date) => {
    const startOfYear = new Date(date.getFullYear(), 0, 1);
    const days = Math.floor((date.getTime() - startOfYear.getTime()) / (24 * 60 * 60 * 1000));
    return Math.ceil((days + startOfYear.getDay() + 1) / 7);
  };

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

  // Asking for hours with every day unavailable is usually a forgotten day, so
  // ask first. Sending stays possible: some students explain it in a comment.
  const hasHoursWithoutDays = (weekId: string) =>
    (weekHours[weekId] || 0) > 0 && !hasAnyAvailability(availabilities[weekId]);

  const handleSubmitAvailability = async (weekId: string, confirmed = false) => {
    if (!canSubmitWeek(weekId)) {
      toast.error("Please enter how many hours you'd like to work this week.");
      return;
    }
    if (!confirmed && hasHoursWithoutDays(weekId)) {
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

    if (!confirmed && hasHoursWithoutDays(editingSubmittedWeek.week_id)) {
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

  const getAvailabilitySummary = (weekId: string) => {
    const weekAvailability = availabilities[weekId] || {};
    const summary: Record<DayAvailability, number> = {
      not_available: 0,
      morning: 0,
      afternoon: 0,
      whole_day: 0,
    };

    DAYS.forEach((day) => {
      const availability = weekAvailability[day] || "not_available";
      summary[availability]++;
    });

    return summary;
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

  if (loading) {
    return <UserSkeleton />;
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Welcome Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <Avatar className="h-16 w-16">
            <AvatarImage src={user?.image} alt={user?.first_name} referrerPolicy="no-referrer" />
            <AvatarFallback className="text-lg">
              {user?.first_name ? getInitials(user.first_name) : "U"}
            </AvatarFallback>
          </Avatar>
          <div>
            <h1 className="text-2xl font-bold md:text-3xl">Welcome back, {user?.first_name}!</h1>
            <p className="text-muted-foreground">{formattedDate}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-4 py-2">
          <Calendar className="h-5 w-5" />
          <span className="font-medium">Week {getWeekNumber(currentDate)}</span>
        </div>
      </div>

      {/* Weekly Template */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-muted/50 p-2 text-primary">
              <Repeat className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-base">Weekly Template</CardTitle>
              <CardDescription>Auto-fill new weeks from a recurring pattern</CardDescription>
            </div>
          </div>
          <span
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-xs font-medium",
              template?.is_enabled
                ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400"
                : "bg-muted text-muted-foreground",
            )}
          >
            {template?.is_enabled ? "Auto-fill on" : template ? "Auto-fill off" : "Not set up"}
          </span>
        </CardHeader>
        <CardContent className="space-y-4">
          {template ? (
            (() => {
              const savedTemplate = template;
              return (
                <div className="flex flex-wrap items-center gap-1.5">
                  {DAYS.map((day, index) => {
                    const value = savedTemplate[day];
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
                  {savedTemplate.hours > 0 && (
                    <span className="ml-1 text-sm text-muted-foreground">
                      {savedTemplate.hours}h / week
                    </span>
                  )}
                  {savedTemplate.comment && (
                    <span className="w-full truncate text-sm text-muted-foreground">
                      {savedTemplate.comment}
                    </span>
                  )}
                </div>
              );
            })()
          ) : (
            <p className="text-sm text-muted-foreground">
              If your availability repeats every week, set it up once and new weeks will be filled
              in for you automatically. You can always review and edit a filled-in week afterwards.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <div className="flex items-center gap-2">
              <Switch
                checked={template?.is_enabled ?? false}
                disabled={savingTemplate}
                onCheckedChange={(checked) => handleSaveTemplate(checked)}
                aria-label="Toggle weekly auto-fill"
              />
              <span className="text-sm text-muted-foreground">Auto-fill new weeks</span>
            </div>
            <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  {template ? "Edit Template" : "Set Up Template"}
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Weekly Availability Template</DialogTitle>
                  <DialogDescription>
                    This pattern will be copied into every new week that gets created, as long as
                    auto-fill is enabled. You can always review and edit a filled-in week
                    afterwards.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  {DAYS.map((day, index) => {
                    const currentAvailability = templateDays[day] || "not_available";
                    return (
                      <div key={day} className="border rounded-lg p-4 bg-card">
                        <h4 className="font-semibold text-lg mb-3 flex items-center gap-2">
                          <span className="text-primary">{DAY_LABELS[index]}</span>
                          <span className="text-muted-foreground text-base font-normal">
                            ({day.charAt(0).toUpperCase() + day.slice(1)})
                          </span>
                        </h4>
                        <div className="grid gap-2">
                          {AVAILABILITY_OPTIONS.map((option) => {
                            const isSelected = currentAvailability === option.value;
                            const Icon = option.icon;
                            return (
                              <button
                                key={option.value}
                                type="button"
                                onClick={() => handleTemplateDayToggle(day, option.value)}
                                className={cn(
                                  "flex items-center gap-3 p-3 rounded-md border-2 transition-all duration-200 hover:shadow-md w-full text-left",
                                  isSelected
                                    ? `${option.bg} ${option.border} ring-2 ring-offset-2 ring-current ${option.color} shadow-md`
                                    : "bg-muted/50 border-muted hover:border-muted-foreground/30",
                                )}
                              >
                                <Icon
                                  className={cn(
                                    "h-5 w-5 flex-shrink-0",
                                    isSelected ? option.color : "text-muted-foreground",
                                  )}
                                />
                                <span
                                  className={cn(
                                    "font-medium",
                                    isSelected ? option.color : "text-muted-foreground",
                                  )}
                                >
                                  {option.label}
                                </span>
                                {isSelected && (
                                  <CheckCircle2 className={cn("h-5 w-5 ml-auto", option.color)} />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  <div className="border rounded-lg p-4 bg-card">
                    <h4 className="font-semibold text-lg mb-3 flex items-center gap-2 text-primary">
                      <Clock className="h-5 w-5" />
                      Desired Hours
                    </h4>
                    <div className="space-y-3">
                      <label className="block text-sm font-medium text-muted-foreground">
                        How many hours would you like to work in a typical week?
                        {templateHasAnyAvailability() && (
                          <span className="text-destructive"> *</span>
                        )}
                      </label>
                      <div className="flex items-center gap-3">
                        <input
                          type="number"
                          min="0"
                          max="60"
                          value={templateHours || ""}
                          onChange={(e) => {
                            const value = Math.max(0, Math.min(60, parseInt(e.target.value) || 0));
                            setTemplateHours(value);
                          }}
                          placeholder="0"
                          className="w-24 px-3 py-2 border rounded-md text-center font-medium focus:ring-2 focus:ring-primary focus:border-transparent"
                        />
                        <span className="text-sm text-muted-foreground">hours</span>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {[10, 20, 30, 40].map((hours) => (
                          <button
                            key={hours}
                            type="button"
                            onClick={() => setTemplateHours(hours)}
                            className={cn(
                              // min-h/min-w keep this a reachable touch
                              // target on phones; it rendered 24px tall,
                              // under the 44px platform minimum.
                              "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-4 text-sm font-medium transition-colors sm:min-h-0 sm:min-w-0 sm:px-3 sm:py-1 sm:text-xs",
                              templateHours === hours
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {hours}h
                          </button>
                        ))}
                      </div>
                      {templateHasAnyAvailability() && !(templateHours > 0) && (
                        <p className="text-xs text-destructive">
                          Required - If you don&apos;t want to work, mark every day as unavailable
                          instead.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="border rounded-lg p-4 bg-card">
                    <h4 className="font-semibold text-lg mb-3 flex items-center gap-2 text-primary">
                      <MessageSquare className="h-5 w-5" />
                      Additional Comments
                    </h4>
                    <div className="space-y-3">
                      <label className="block text-sm font-medium text-muted-foreground">
                        Add any notes or comments about your availability
                      </label>
                      <textarea
                        value={templateComment}
                        onChange={(e) => setTemplateComment(e.target.value)}
                        placeholder="e.g., I'm available mornings only, prefer Tuesday..."
                        className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-primary focus:border-transparent resize-none"
                        rows={3}
                      />
                    </div>
                  </div>
                  <div className="grid gap-1.5">
                    <Button
                      size="sm"
                      className="min-h-11 sm:min-h-0"
                      onClick={async () => {
                        await handleSaveTemplate(template?.is_enabled ?? false);
                        setTemplateDialogOpen(false);
                      }}
                      disabled={savingTemplate || !canSaveTemplate()}
                    >
                      {savingTemplate ? (
                        "Saving..."
                      ) : (
                        <>
                          <Repeat className="mr-2 h-4 w-4" />
                          Save Template
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-11 sm:min-h-0"
                      onClick={() => setTemplateDialogOpen(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardContent>
      </Card>

      {/* Quick Stats.
          Three across on phones rather than stacked full-width: as separate
          rows these ran ~240px each and pushed "Submit Your Availability" —
          the reason students open the app — off the first screen. The icon and
          the longer labels are desktop-only for the same reason. */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Card className="py-3 sm:py-6">
          <CardContent className="flex flex-col items-center gap-0 px-2 text-center sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:pt-6 sm:text-left">
            <div className="hidden rounded-lg p-3 text-orange-600 sm:block dark:bg-orange-900/30 dark:text-orange-400">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xl font-bold sm:text-2xl">{pendingWeeks.length}</p>
              <p className="text-xs text-muted-foreground sm:text-sm">
                <span className="sm:hidden">Pending</span>
                <span className="hidden sm:inline">Weeks pending</span>
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="py-3 sm:py-6">
          <CardContent className="flex flex-col items-center gap-0 px-2 text-center sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:pt-6 sm:text-left">
            <div className="hidden rounded-lg p-3 text-green-600 sm:block dark:bg-green-900/30 dark:text-green-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xl font-bold sm:text-2xl">{completedWeeks.length}</p>
              <p className="text-xs text-muted-foreground sm:text-sm">
                <span className="sm:hidden">Submitted</span>
                <span className="hidden sm:inline">Weeks submitted</span>
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="py-3 sm:py-6">
          <CardContent className="flex flex-col items-center gap-0 px-2 text-center sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:pt-6 sm:text-left">
            <div className="hidden rounded-lg p-3 text-blue-600 sm:block dark:bg-blue-900/30 dark:text-blue-400">
              <CalendarDays className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xl font-bold sm:text-2xl">
                {activeWeeks.length + completedWeeks.length}
              </p>
              <p className="text-xs text-muted-foreground sm:text-sm">
                <span className="sm:hidden">Total</span>
                <span className="hidden sm:inline">Total requests</span>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Availability Cards */}

      <div>
        <h2 className="mb-4 text-xl font-semibold">Submit Your Availability</h2>
        {pendingWeeks.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <CheckCircle2 className="mb-4 h-12 w-12 text-green-500" />
              <p className="text-lg font-medium">All caught up!</p>
              <p className="text-muted-foreground">
                You have submitted your availability for all requested weeks.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {pendingWeeks.map((week) => (
              <Card key={week.id} className="overflow-hidden">
                <CardHeader className="">
                  <CardTitle className="flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-primary" />
                    Week {week.week_number}
                  </CardTitle>
                  <CardDescription>{getWeekDateRange(week.week_number, week.year)}</CardDescription>
                </CardHeader>
                <CardContent className="pt-4">
                  <p className="mb-6 text-sm text-muted-foreground">
                    Select your availability for each day of the week:
                  </p>
                  <div className="space-y-4">
                    {/* Availability Summary */}
                    <div className="rounded-lg border bg-muted/30 p-4">
                      {/* Label and hours are grouped so the row can wrap as a
                          unit on narrow screens; without this the hours text
                          wraps mid-phrase and collides with the button. */}
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-medium">Current Availability</h4>
                          <p className="text-sm text-muted-foreground">
                            {weekHours[week.id]
                              ? `${weekHours[week.id]} hours desired`
                              : "No hours set"}
                          </p>
                        </div>
                        <Dialog
                          open={editingWeek === week.id}
                          onOpenChange={(open) => setEditingWeek(open ? week.id : null)}
                        >
                          <DialogTrigger asChild>
                            <Button variant="outline" size="sm" className="min-h-11 sm:min-h-0">
                              Edit Schedule
                            </Button>
                          </DialogTrigger>
                          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                            <DialogHeader>
                              <DialogTitle>Set Availability - Week {week.week_number}</DialogTitle>
                              <DialogDescription>
                                Select your availability for each day of the week.
                              </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4 mt-4">
                              {DAYS.map((day, index) => {
                                const currentAvailability =
                                  availabilities[week.id]?.[day] || "not_available";
                                return (
                                  <div key={day} className="border rounded-lg p-4 bg-card">
                                    <h4 className="font-semibold text-lg mb-3 flex items-center gap-2">
                                      <span className="text-primary">{DAY_LABELS[index]}</span>
                                      <span className="text-muted-foreground text-base font-normal">
                                        ({day.charAt(0).toUpperCase() + day.slice(1)} ·{" "}
                                        {getDayDate(week.week_number, week.year, index)})
                                      </span>
                                    </h4>
                                    <div className="grid gap-2">
                                      {AVAILABILITY_OPTIONS.map((option) => {
                                        const isSelected = currentAvailability === option.value;
                                        const Icon = option.icon;
                                        return (
                                          <button
                                            key={option.value}
                                            type="button"
                                            onClick={() =>
                                              handleDayToggle(week.id, day, option.value)
                                            }
                                            className={cn(
                                              "flex items-center gap-3 p-3 rounded-md border-2 transition-all duration-200 hover:shadow-md w-full text-left",
                                              isSelected
                                                ? `${option.bg} ${option.border} ring-2 ring-offset-2 ring-current ${option.color} shadow-md`
                                                : "bg-muted/50 border-muted hover:border-muted-foreground/30",
                                            )}
                                          >
                                            <Icon
                                              className={cn(
                                                "h-5 w-5 flex-shrink-0",
                                                isSelected ? option.color : "text-muted-foreground",
                                              )}
                                            />
                                            <span
                                              className={cn(
                                                "font-medium",
                                                isSelected ? option.color : "text-muted-foreground",
                                              )}
                                            >
                                              {option.label}
                                            </span>
                                            {isSelected && (
                                              <CheckCircle2
                                                className={cn("h-5 w-5 ml-auto", option.color)}
                                              />
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })}

                              <div className="border rounded-lg p-4 bg-card">
                                <h4 className="font-semibold text-lg mb-3 flex items-center gap-2 text-primary">
                                  <Clock className="h-5 w-5" />
                                  Desired Hours
                                </h4>
                                <div className="space-y-3">
                                  <label className="block text-sm font-medium text-muted-foreground">
                                    How many hours would you like to work this week?
                                    {needsDesiredHours(week.id) && (
                                      <span className="text-destructive"> *</span>
                                    )}
                                  </label>
                                  <div className="flex items-center gap-3">
                                    <input
                                      type="number"
                                      min="0"
                                      max="60"
                                      value={weekHours[week.id] || ""}
                                      onChange={(e) => {
                                        const value = Math.max(
                                          0,
                                          Math.min(60, parseInt(e.target.value) || 0),
                                        );
                                        setWeekHours((prev) => ({ ...prev, [week.id]: value }));
                                      }}
                                      placeholder="0"
                                      className="w-24 px-3 py-2 border rounded-md text-center font-medium focus:ring-2 focus:ring-primary focus:border-transparent"
                                    />
                                    <span className="text-sm text-muted-foreground">hours</span>
                                  </div>
                                  <div className="flex flex-wrap gap-2 mt-2">
                                    {[10, 20, 30, 40].map((hours) => (
                                      <button
                                        key={hours}
                                        type="button"
                                        onClick={() =>
                                          setWeekHours((prev) => ({ ...prev, [week.id]: hours }))
                                        }
                                        className={cn(
                                          // min-h/min-w keep this a reachable touch
                                          // target on phones; it rendered 24px tall,
                                          // under the 44px platform minimum.
                                          "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-4 text-sm font-medium transition-colors sm:min-h-0 sm:min-w-0 sm:px-3 sm:py-1 sm:text-xs",
                                          weekHours[week.id] === hours
                                            ? "bg-primary text-primary-foreground"
                                            : "bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground",
                                        )}
                                      >
                                        {hours}h
                                      </button>
                                    ))}
                                  </div>
                                  {needsDesiredHours(week.id) &&
                                    !((weekHours[week.id] || 0) > 0) && (
                                      <p className="text-xs text-destructive">
                                        Required - If you don&apos;t want to work this week, mark
                                        every day as unavailable instead.
                                      </p>
                                    )}
                                </div>
                              </div>
                              <div className="border rounded-lg p-4 bg-card">
                                <h4 className="font-semibold text-lg mb-3 flex items-center gap-2 text-primary">
                                  <MessageSquare className="h-5 w-5" />
                                  Additional Comments
                                </h4>
                                <div className="space-y-3">
                                  <label className="block text-sm font-medium text-muted-foreground">
                                    Add any notes or comments about your availability
                                  </label>
                                  <textarea
                                    value={weekComments[week.id] || ""}
                                    onChange={(e) =>
                                      setWeekComments((prev) => ({
                                        ...prev,
                                        [week.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="e.g., I'm available mornings only, prefer Tuesday..."
                                    className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-primary focus:border-transparent resize-none"
                                    rows={3}
                                  />
                                </div>
                              </div>
                              <div className="grid gap-1.5">
                                <Button
                                  size="sm"
                                  className="min-h-11 sm:min-h-0"
                                  onClick={() => handleSubmitAvailability(week.id)}
                                  disabled={submitting === week.id || !canSubmitWeek(week.id)}
                                >
                                  {submitting === week.id ? (
                                    "Submitting..."
                                  ) : (
                                    <>
                                      <Send className="mr-2 h-4 w-4" />
                                      Submit
                                    </>
                                  )}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="min-h-11 sm:min-h-0"
                                  onClick={() => setEditingWeek(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          </DialogContent>
                        </Dialog>
                      </div>
                      {(() => {
                        const summary = getAvailabilitySummary(week.id);
                        return (
                          <div className="grid grid-cols-1 gap-2 text-sm">
                            {summary.morning > 0 && (
                              <div className="flex items-center gap-2">
                                <Sun className="h-4 w-4 text-amber-600" />
                                <span>
                                  {summary.morning} morning{summary.morning > 1 ? "s" : ""}
                                </span>
                              </div>
                            )}
                            {summary.afternoon > 0 && (
                              <div className="flex items-center gap-2">
                                <Sunset className="h-4 w-4 text-orange-600" />
                                <span>
                                  {summary.afternoon} afternoon{summary.afternoon > 1 ? "s" : ""}
                                </span>
                              </div>
                            )}
                            {summary.whole_day > 0 && (
                              <div className="flex items-center gap-2">
                                <CalendarIcon className="h-4 w-4 text-green-600" />
                                <span>
                                  {summary.whole_day} full day{summary.whole_day > 1 ? "s" : ""}
                                </span>
                              </div>
                            )}
                            {getSelectedDaysCount(week.id) === 0 && (
                              <div className="flex items-center gap-2 col-span-3">
                                <X className="h-4 w-4 text-muted-foreground" />
                                <span className="text-muted-foreground">No availability set</span>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">
                      {getSelectedDaysCount(week.id)} days with availability
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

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
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Availability - Week {editingSubmittedWeek?.week_number}</DialogTitle>
            <DialogDescription>
              Update your availability for each day of the week.
            </DialogDescription>
          </DialogHeader>
          {editingSubmittedWeek && (
            <div className="space-y-4 mt-4">
              {DAYS.map((day, index) => {
                const currentAvailability =
                  availabilities[editingSubmittedWeek.week_id]?.[day] || "not_available";
                return (
                  <div key={day} className="border rounded-lg p-4 bg-card">
                    <h4 className="font-semibold text-lg mb-3 flex items-center gap-2">
                      <span className="text-primary">{DAY_LABELS[index]}</span>
                      <span className="text-muted-foreground text-base font-normal">
                        ({day.charAt(0).toUpperCase() + day.slice(1)} ·{" "}
                        {getDayDate(
                          editingSubmittedWeek.week_number,
                          editingSubmittedWeek.year,
                          index,
                        )}
                        )
                      </span>
                    </h4>
                    <div className="grid gap-2">
                      {AVAILABILITY_OPTIONS.map((option) => {
                        const isSelected = currentAvailability === option.value;
                        const Icon = option.icon;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() =>
                              handleDayToggle(editingSubmittedWeek.week_id, day, option.value)
                            }
                            className={cn(
                              "flex items-center gap-3 p-3 rounded-md border-2 transition-all duration-200 hover:shadow-md w-full text-left",
                              isSelected
                                ? `${option.bg} ${option.border} ring-2 ring-offset-2 ring-current ${option.color} shadow-md`
                                : "bg-muted/50 border-muted hover:border-muted-foreground/30",
                            )}
                          >
                            <Icon
                              className={cn(
                                "h-5 w-5 flex-shrink-0",
                                isSelected ? option.color : "text-muted-foreground",
                              )}
                            />
                            <span
                              className={cn(
                                "font-medium",
                                isSelected ? option.color : "text-muted-foreground",
                              )}
                            >
                              {option.label}
                            </span>
                            {isSelected && (
                              <CheckCircle2 className={cn("h-5 w-5 ml-auto", option.color)} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div className="border rounded-lg p-4 bg-card">
                <h4 className="font-semibold text-lg mb-3 flex items-center gap-2 text-primary">
                  <Clock className="h-5 w-5" />
                  Desired Hours
                </h4>
                <div className="space-y-3">
                  <label className="block text-sm font-medium text-muted-foreground">
                    How many hours would you like to work this week?
                    {needsDesiredHours(editingSubmittedWeek.week_id) && (
                      <span className="text-destructive"> *</span>
                    )}
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min="0"
                      max="60"
                      value={weekHours[editingSubmittedWeek.week_id] || ""}
                      onChange={(e) => {
                        const value = Math.max(0, Math.min(60, parseInt(e.target.value) || 0));
                        setWeekHours((prev) => ({
                          ...prev,
                          [editingSubmittedWeek.week_id]: value,
                        }));
                      }}
                      placeholder="0"
                      className="w-24 px-3 py-2 border rounded-md text-center font-medium focus:ring-2 focus:ring-primary focus:border-transparent"
                    />
                    <span className="text-sm text-muted-foreground">hours</span>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {[10, 20, 30, 40].map((hours) => (
                      <button
                        key={hours}
                        type="button"
                        onClick={() =>
                          setWeekHours((prev) => ({
                            ...prev,
                            [editingSubmittedWeek.week_id]: hours,
                          }))
                        }
                        className={cn(
                          // min-h/min-w keep this a reachable touch target on
                          // phones; it rendered 24px tall, well under the 44px
                          // platform minimum.
                          "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-4 text-sm font-medium transition-colors sm:min-h-0 sm:min-w-0 sm:px-3 sm:py-1 sm:text-xs",
                          weekHours[editingSubmittedWeek.week_id] === hours
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {hours}h
                      </button>
                    ))}
                  </div>
                  {needsDesiredHours(editingSubmittedWeek.week_id) &&
                    !((weekHours[editingSubmittedWeek.week_id] || 0) > 0) && (
                      <p className="text-xs text-destructive">
                        Required — enter at least 1 hour. If you don&apos;t want to work this week,
                        mark every day as unavailable instead.
                      </p>
                    )}
                </div>
              </div>
              <div className="border rounded-lg p-4 bg-card">
                <h4 className="font-semibold text-lg mb-3 flex items-center gap-2 text-primary">
                  <MessageSquare className="h-5 w-5" />
                  Additional Comments
                </h4>
                <div className="space-y-3">
                  <label className="block text-sm font-medium text-muted-foreground">
                    Add any notes or comments about your availability
                  </label>
                  <textarea
                    value={weekComments[editingSubmittedWeek.week_id] || ""}
                    onChange={(e) =>
                      setWeekComments((prev) => ({
                        ...prev,
                        [editingSubmittedWeek.week_id]: e.target.value,
                      }))
                    }
                    placeholder="e.g., I'm available mornings only, prefer Tuesday..."
                    className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-primary focus:border-transparent resize-none"
                    rows={3}
                  />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Button
                  size="sm"
                  onClick={() => handleUpdateAvailability()}
                  disabled={
                    submitting === editingSubmittedWeek.week_id ||
                    !canSubmitWeek(editingSubmittedWeek.week_id)
                  }
                >
                  {submitting === editingSubmittedWeek.week_id ? (
                    "Updating..."
                  ) : (
                    <>
                      <Send className="mr-2 h-4 w-4" />
                      Update
                    </>
                  )}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setEditingSubmittedWeek(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Hours without any available day: ask before sending */}
      <Dialog
        open={!!confirmNoDaysWeek}
        onOpenChange={(open) => !open && !submitting && setConfirmNoDaysWeek(null)}
      >
        <DialogContent>
          {confirmNoDaysWeek && (
            <>
              <DialogHeader>
                <DialogTitle>Send without any available days?</DialogTitle>
                <DialogDescription>
                  You asked for {weekHours[confirmNoDaysWeek]} hours, but every day is marked as not
                  available. Explain in the comment if this is what you meant.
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
                  {submitting ? "Sending..." : "Send anyway"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
