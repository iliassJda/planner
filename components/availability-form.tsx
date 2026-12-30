"use client";

import { useId } from "react";
import { Calendar, Copy, Sun, Sunset, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hasAnyAvailability } from "@/help_functions";
import { cn } from "@/lib/utils";
import type { DayAvailability } from "@/types";

const DAYS = [
  { key: "monday", label: "Mon", name: "Monday" },
  { key: "tuesday", label: "Tue", name: "Tuesday" },
  { key: "wednesday", label: "Wed", name: "Wednesday" },
  { key: "thursday", label: "Thu", name: "Thursday" },
  { key: "friday", label: "Fri", name: "Friday" },
  { key: "saturday", label: "Sat", name: "Saturday" },
  { key: "sunday", label: "Sun", name: "Sunday" },
] as const;

const OPTIONS: {
  value: DayAvailability;
  label: string;
  icon: typeof Sun;
  selected: string;
}[] = [
  {
    value: "not_available",
    label: "Off",
    icon: X,
    selected: "border-foreground/40 bg-muted text-foreground",
  },
  {
    value: "morning",
    label: "Morning",
    icon: Sun,
    selected:
      "border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  },
  {
    value: "afternoon",
    label: "Afternoon",
    icon: Sunset,
    selected:
      "border-orange-500 bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200",
  },
  {
    value: "whole_day",
    label: "All day",
    icon: Calendar,
    selected:
      "border-green-600 bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200",
  },
];

const HOUR_PRESETS = [10, 20, 30, 40];

/**
 * One row per day, so a whole week fits on about one phone screen. Shared by a
 * new week, a sent week and the weekly template.
 */
export default function AvailabilityForm({
  days,
  hours,
  comment,
  hoursLabel,
  dates,
  copyFrom,
  onDayChange,
  onHoursChange,
  onCommentChange,
}: {
  days: Record<string, DayAvailability> | undefined;
  hours: number;
  comment: string;
  hoursLabel: string;
  /** Date shown under each day, Monday first. Left out for the template. */
  dates?: string[];
  copyFrom?: { label: string; onCopy: () => void };
  onDayChange: (day: string, availability: DayAvailability) => void;
  onHoursChange: (hours: number) => void;
  onCommentChange: (comment: string) => void;
}) {
  const id = useId();
  const needsHours = hasAnyAvailability(days);

  return (
    <div className="space-y-4">
      {copyFrom && (
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full sm:min-h-9"
          onClick={copyFrom.onCopy}
        >
          <Copy className="h-4 w-4" />
          {copyFrom.label}
        </Button>
      )}

      <div className="space-y-1.5">
        {DAYS.map((day, index) => {
          const current = days?.[day.key] || "not_available";
          return (
            <div
              key={day.key}
              role="group"
              aria-label={dates ? `${day.name} ${dates[index]}` : day.name}
              className="flex items-center gap-2"
            >
              <div className="w-12 shrink-0 leading-tight">
                <p className="text-sm font-semibold">{day.label}</p>
                {dates && <p className="text-xs text-muted-foreground">{dates[index]}</p>}
              </div>
              <div className="grid flex-1 grid-cols-4 gap-1">
                {OPTIONS.map(({ value, label, icon: Icon, selected }) => {
                  const isSelected = current === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onDayChange(day.key, value)}
                      className={cn(
                        "flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md border text-[11px] font-medium transition-colors sm:text-xs",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected ? selected : "text-muted-foreground hover:bg-muted/60",
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="space-y-2">
        <label htmlFor={`${id}-hours`} className="block text-sm font-medium">
          {hoursLabel}
          {needsHours && <span className="text-destructive"> *</span>}
        </label>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <input
            id={`${id}-hours`}
            type="number"
            inputMode="numeric"
            min="0"
            max="60"
            value={hours || ""}
            onChange={(e) =>
              onHoursChange(Math.max(0, Math.min(60, parseInt(e.target.value) || 0)))
            }
            placeholder="0"
            className="h-11 w-16 rounded-md border bg-transparent text-center font-medium focus:ring-2 focus:ring-primary"
          />
          {HOUR_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={hours === preset}
              onClick={() => onHoursChange(preset)}
              className={cn(
                "inline-flex h-11 min-w-11 items-center justify-center rounded-full px-2 text-sm font-medium transition-colors",
                hours === preset
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {preset}h
            </button>
          ))}
        </div>
        {needsHours && !(hours > 0) && (
          <p className="text-xs text-destructive">
            Fill in your hours. Don&apos;t want to work? Set every day to Off.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor={`${id}-comment`} className="block text-sm font-medium">
          Comment <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        {/* 16px on phones: iOS zooms the page in on smaller inputs. */}
        <textarea
          id={`${id}-comment`}
          value={comment}
          onChange={(e) => onCommentChange(e.target.value)}
          placeholder="e.g. Tuesday only after 14:00"
          className="w-full resize-none rounded-md border bg-transparent px-3 py-2 text-base focus:ring-2 focus:ring-primary sm:text-sm"
          rows={2}
        />
      </div>
    </div>
  );
}
