"use client";

import { useEffect, useState } from "react";
import { addWeeks, startOfWeek } from "date-fns";
import { Button } from "@/components/ui/button";
import { Download, Printer, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { loadAvailabilityOverview } from "@/action/page-data";
import { initialOrFresh } from "@/lib/initial-data";
import type { Availability, User, Week } from "@/types";
import UserSkeleton from "@/components/user-skeleton";
import WeeklyAvailabilityCard, { type StudentReply } from "@/components/weekly-availability-card";
import { getWeekDateRangeWithYear, hasAccount, isoWeekId } from "@/help_functions";
import { availabilityTable, toCsv, toPrintHtml } from "@/lib/availability-report";

const nameOf = (user: User) => user.nickname || user.first_name;

// Planning is always for the weeks ahead, so start on next week.
const nextWeekStart = () => addWeeks(startOfWeek(new Date(), { weekStartsOn: 1 }), 1);

type OverviewData = Awaited<ReturnType<typeof loadAvailabilityOverview>>;

export default function AvailabilityOverview({ initial }: { initial: Promise<OverviewData> }) {
  const [weekStart, setWeekStart] = useState<Date>(nextWeekStart);
  const [sortBy, setSortBy] = useState<"name" | "hours">("name");
  const [availabilityData, setAvailabilityData] = useState<Availability[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [refreshing, setRefreshing] = useState(false);

  const loadInto = async (load: () => Promise<OverviewData>) => {
    setRefreshing(true);
    try {
      const { availability, users, weeks } = await load();
      setAvailabilityData(availability);
      setStudents(users.filter((u) => u.allowed && u.role === "student" && hasAccount(u)));
      setWeeks(weeks);
      setStatus("ready");
      return true;
    } catch (error) {
      console.error("Error fetching availability:", error);
      toast.error("Couldn't load the availability");
      setStatus((prev) => (prev === "ready" ? prev : "failed"));
      return false;
    } finally {
      setRefreshing(false);
    }
  };

  const fetchData = () => loadInto(loadAvailabilityOverview);

  useEffect(() => {
    const load = async () => {
      await loadInto(() => initialOrFresh(initial, loadAvailabilityOverview));
    };
    load();
  }, [initial]);

  if (status === "loading") return <UserSkeleton />;

  if (status === "failed") {
    return (
      <div className="flex flex-col items-start gap-3 p-6">
        <p>The availability couldn&apos;t be loaded.</p>
        <Button variant="outline" onClick={fetchData} disabled={refreshing}>
          Try again
        </Button>
      </div>
    );
  }

  const weekId = isoWeekId(weekStart);
  const week = weeks.find((w) => w.id === weekId);
  const replyByEmail = new Map(
    availabilityData.filter((a) => a.week_id === weekId).map((a) => [a.email, a]),
  );
  const replies: StudentReply[] = [];
  const missing: User[] = [];
  for (const user of students) {
    const reply = replyByEmail.get(user.email);
    if (reply) replies.push({ user, name: nameOf(user), reply });
    else missing.push(user);
  }
  const byName = (a: StudentReply, b: StudentReply) => a.name.localeCompare(b.name);
  replies.sort((a, b) =>
    sortBy === "hours" ? b.reply.hours - a.reply.hours || byName(a, b) : byName(a, b),
  );
  missing.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

  const buildTable = () =>
    availabilityTable(replies.map(({ user, name, reply }) => ({ name, email: user.email, reply })));

  const handleDownload = () => {
    const url = URL.createObjectURL(
      new Blob([toCsv(buildTable())], { type: "text/csv;charset=utf-8;" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `availability-${weekId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Allow pop-ups for this site to print.");
      return;
    }
    const [year, number] = weekId.split("-").map(Number);
    const title = `Availability week ${number} (${getWeekDateRangeWithYear(number, year)})`;
    printWindow.document.write(toPrintHtml(title, buildTable()));
    printWindow.document.close();
    printWindow.onafterprint = () => printWindow.close();
    printWindow.focus();
    printWindow.print();
  };

  const handleRefresh = async () => {
    if (await fetchData()) toast.success("Up to date");
  };

  const handleDayOverwritten = (updated: Availability) => {
    setAvailabilityData((prev) =>
      prev.map((a) => (a.email === updated.email && a.week_id === updated.week_id ? updated : a)),
    );
  };

  return (
    <div className="flex flex-col gap-6 p-2 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">Availability Overview</h1>
          <p className="text-muted-foreground">When students can work, week by week</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownload}
            disabled={replies.length === 0}
          >
            <Download className="h-4 w-4" />
            Download
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint} disabled={replies.length === 0}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </div>

      <WeeklyAvailabilityCard
        weekStart={weekStart}
        onWeekChange={setWeekStart}
        onNextWeek={() => setWeekStart(nextWeekStart())}
        week={week}
        replies={replies}
        missing={missing.map((user) => ({ email: user.email, name: nameOf(user) }))}
        sortBy={sortBy}
        onSortByChange={setSortBy}
        onDayOverwritten={handleDayOverwritten}
      />
    </div>
  );
}
