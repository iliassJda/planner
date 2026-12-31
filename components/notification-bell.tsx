"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { Bell, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { getNotifications, markNotificationsRead } from "@/action/supabase";
import { createClient } from "@/utils/supabase/client";
import { AVAILABILITY_STYLES, relativeWeekLabel, timeAgo } from "@/help_functions";
import { initialOrFresh } from "@/lib/initial-data";
import { openPlannerWeek } from "@/lib/open-planner-week";
import type { AvailabilityChange, NotificationGroup } from "@/lib/notification-groups";
import type { DayAvailability } from "@/types";

const PLANNER = "/admin/maker";

const availabilityLabel = (value: string) =>
  AVAILABILITY_STYLES[value as DayAvailability]?.label.toLowerCase() ?? value;

function formatChange({ field, from, to }: AvailabilityChange) {
  if (field === "hours") return `Hours: ${from}h → ${to}h`;
  if (field === "comment") return to ? `Comment: “${to}”` : "Comment removed";
  const day = field.charAt(0).toUpperCase() + field.slice(1, 3);
  return `${day}: ${availabilityLabel(from)} → ${availabilityLabel(to)}`;
}

function Entry({ group, onOpen }: { group: NotificationGroup; onOpen: () => void }) {
  const relative = relativeWeekLabel(group.week);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "block w-full px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none",
          !group.is_read && "bg-blue-50 dark:bg-blue-950/30",
        )}
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-medium" title={group.email}>
            {group.name}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(group.created_at)}</span>
        </span>
        <span className="block text-xs text-muted-foreground">
          Week {group.week.week_number}
          {relative && ` · ${relative}`}
        </span>
        {group.conflicts.map(({ date, start, end }) => (
          <span
            key={date}
            className="mt-1.5 flex gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400"
          >
            <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" />
            Planned {format(parseISO(date), "EEE d MMM")}, {start}–{end}: no longer possible
          </span>
        ))}
        <span className="mt-1.5 block space-y-0.5">
          {group.changes.map((change) => (
            <span key={change.field} className="line-clamp-2 break-words text-xs">
              {formatChange(change)}
            </span>
          ))}
        </span>
      </button>
    </li>
  );
}

export default function NotificationBell({
  initial,
}: {
  initial: Promise<NotificationGroup[]>;
}) {
  const [groups, setGroups] = useState<NotificationGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [badge, setBadge] = useState(0);
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const latestLoad = useRef(0);
  const supabaseRef = useRef(createClient());
  const router = useRouter();
  const pathname = usePathname();

  const refresh = useCallback(async (fetchGroups = getNotifications) => {
    const load = ++latestLoad.current;
    try {
      const loaded = await fetchGroups();
      // A slower, older request must not replace newer results.
      if (load !== latestLoad.current) return;
      const unread = loaded.filter((g) => !g.is_read);
      setGroups(loaded);
      setFailed(false);
      setBadge(unread.length);
      // What is on screen counts as read. It keeps its highlight until the list
      // is loaded again, so the manager can still see what was new.
      if (openRef.current && unread.length > 0) {
        await markNotificationsRead(unread.flatMap((g) => g.ids));
        setBadge(0);
      }
    } catch (e) {
      console.error("Could not load notifications:", e);
      if (load === latestLoad.current) setFailed(true);
    }
  }, []);

  useEffect(() => {
    const load = async () => {
      await refresh(() => initialOrFresh(initial, getNotifications));
    };
    load();
  }, [refresh, initial]);

  useEffect(() => {
    const supabase = supabaseRef.current;

    // We subscribe to notification_events, not notifications. Realtime enforces
    // RLS against the anon key that ships to the browser, so broadcasting the
    // notifications table itself would mean making employee emails and
    // availability changes publicly readable. notification_events carries only
    // an id and a timestamp; a DB trigger emits one row per new notification.
    // The signal tells us *that* something changed, then we refetch the actual
    // rows through getNotifications(), which is admin-guarded on the server.
    const channel = supabase
      .channel("notifications-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notification_events" },
        () => refresh(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refresh]);

  const handleOpenChange = (isOpen: boolean) => {
    openRef.current = isOpen;
    setOpen(isOpen);
    if (isOpen) refresh();
  };

  const openWeek = (weekId: string) => {
    handleOpenChange(false);
    // Already planning: switch week in place, so unsaved shifts are kept.
    if (pathname === PLANNER) openPlannerWeek(weekId);
    else router.push(`${PLANNER}?week=${weekId}`);
  };

  const sections = [
    { title: "New", items: groups?.filter((g) => !g.is_read) ?? [] },
    { title: "Earlier", items: groups?.filter((g) => g.is_read) ?? [] },
  ].filter((s) => s.items.length > 0);

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={badge > 0 ? `Notifications, ${badge} new` : "Notifications"}
        >
          <Bell className="h-4 w-4" />
          {badge > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
              {badge > 9 ? "9+" : badge}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={8} className="w-96 max-w-[calc(100vw-1rem)] p-0">
        <div className="border-b px-4 py-3">
          <h3 className="text-sm font-semibold">Availability changes</h3>
          <p className="text-xs text-muted-foreground">For this week and later. Click one to plan.</p>
        </div>
        <div className="max-h-[min(28rem,70vh)] overflow-y-auto overscroll-contain">
          {failed && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              Couldn&apos;t load the changes.
              <Button variant="outline" size="sm" onClick={() => refresh()}>
                Try again
              </Button>
            </div>
          )}
          {groups === null && !failed && (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">Loading…</p>
          )}
          {groups?.length === 0 && !failed && (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              No student changed their availability after sending it.
            </p>
          )}
          {sections.map(({ title, items }) => (
            <section key={title} aria-label={title}>
              <h4 className="border-b bg-muted px-4 py-1.5 text-xs font-medium">{title}</h4>
              <ul className="divide-y border-b last:border-b-0">
                {items.map((group) => (
                  <Entry
                    key={group.ids[0]}
                    group={group}
                    onOpen={() => openWeek(group.week.id)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
