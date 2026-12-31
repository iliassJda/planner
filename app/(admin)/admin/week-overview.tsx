import Link from "next/link";
import { MoreHorizontal, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { getWeekDateRange, relativeWeekLabel } from "@/help_functions";
import type { User, Week } from "@/types";

export type WeekInfo = {
	week: Week;
	/** "new": not created yet, so students have never been asked for it. */
	status: "open" | "closed" | "new";
	studentCount: number;
	/** Students without a reply; null when replies could not be loaded. */
	missing: User[] | null;
	/** Names of people a closed week is still open for. */
	openFor: string[];
};

type WeekActions = {
	onOpen: (week: Week) => void;
	onClose: (week: Week) => void;
	onDelete: (week: Week) => void;
	onAccess: (week: Week) => void;
	onShowMissing: (info: WeekInfo) => void;
};

type Props = WeekActions & { info: WeekInfo };

const STATUS = {
	open: "Open to students",
	closed: "Closed to students",
	new: "Not opened yet",
};

function Status({ status }: { status: WeekInfo["status"] }) {
	return (
		<span
			className={cn(
				"whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
				status === "open"
					? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
					: "bg-muted text-muted-foreground",
			)}
		>
			{STATUS[status]}
		</span>
	);
}

function Replies({ info, onShowMissing }: Pick<Props, "info" | "onShowMissing">) {
	const { status, missing, studentCount } = info;
	if (status === "new") return null;
	if (!missing) return <span className="text-sm text-muted-foreground">Replies unavailable</span>;
	return (
		<span className="text-sm">
			<span className="font-medium tabular-nums">
				{studentCount - missing.length} of {studentCount}
			</span>{" "}
			replied
			{missing.length > 0 && (
				<>
					{" · "}
					<button
						type="button"
						onClick={() => onShowMissing(info)}
						className="underline underline-offset-4 hover:no-underline"
					>
						{missing.length} missing
					</button>
				</>
			)}
		</span>
	);
}

function Published({ week }: { week: Week }) {
	if (!week.published_at) return null;
	return <p className="text-xs text-emerald-700 dark:text-emerald-400">Schedule published</p>;
}

function OpenFor({ names }: { names: string[] }) {
	if (names.length === 0) return null;
	return (
		<p className="text-xs text-emerald-700 dark:text-emerald-400">
			Still open for {names.join(", ")}
		</p>
	);
}

function PlanLink({ week, label, quiet }: { week: Week; label: string; quiet?: boolean }) {
	return (
		<Button asChild size="sm" variant={quiet ? "outline" : "default"}>
			<Link
				href={`/admin/maker?week=${week.id}`}
				aria-label={`${label} week ${week.week_number}`}
			>
				{label}
			</Link>
		</Button>
	);
}

function OpenClose({ info, onOpen, onClose }: Pick<Props, "info" | "onOpen" | "onClose">) {
	const { week, status } = info;
	return status === "open" ? (
		<Button size="sm" variant="outline" onClick={() => onClose(week)}>
			Close<span className="sr-only"> week {week.week_number}</span>
		</Button>
	) : (
		<Button size="sm" variant="outline" onClick={() => onOpen(week)}>
			{status === "new" ? "Open" : "Reopen"}
			<span className="sr-only"> week {week.week_number}</span>
		</Button>
	);
}

// Only closed weeks have extra actions: an open one has to be closed first.
function MoreMenu({ info, onAccess, onDelete }: Pick<Props, "info" | "onAccess" | "onDelete">) {
	if (info.status !== "closed") return null;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					size="icon"
					variant="ghost"
					className="h-8 w-8"
					aria-label={`More for week ${info.week.week_number}`}
				>
					<MoreHorizontal className="h-4 w-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem onSelect={() => onAccess(info.week)}>
					<UserPlus className="h-4 w-4" />
					Open for specific people
				</DropdownMenuItem>
				<DropdownMenuItem variant="destructive" onSelect={() => onDelete(info.week)}>
					<Trash2 className="h-4 w-4" />
					Delete week
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** One of the weeks the manager is planning now. */
export function WeekCard({ info, ...actions }: Props) {
	const { week, status, studentCount, missing } = info;
	const replied = missing ? studentCount - missing.length : 0;
	return (
		<article className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm">
			<div className="flex items-start justify-between gap-3">
				<div>
					<h3 className="text-xl font-semibold">{relativeWeekLabel(week)}</h3>
					<p className="text-sm text-muted-foreground">
						Week {week.week_number} · {getWeekDateRange(week.week_number, week.year)}
					</p>
				</div>
				<Status status={status} />
			</div>
			<div className="min-h-10 space-y-2">
				{status === "new" ? (
					<p className="text-sm text-muted-foreground">
						Open this week so students can send their availability.
					</p>
				) : (
					<>
						<Replies info={info} onShowMissing={actions.onShowMissing} />
						{missing && studentCount > 0 && (
							<div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
								<div
									className="h-full rounded-full bg-primary"
									style={{ width: `${(replied / studentCount) * 100}%` }}
								/>
							</div>
						)}
					</>
				)}
				<OpenFor names={info.openFor} />
				<Published week={week} />
			</div>
			<div className="mt-auto flex items-center gap-2">
				{status !== "new" && <PlanLink week={week} label="Plan" />}
				<OpenClose info={info} {...actions} />
				<div className="ml-auto">
					<MoreMenu info={info} {...actions} />
				</div>
			</div>
		</article>
	);
}

/** A compact line for every other week. `past` covers weeks no longer planned. */
export function WeekRow({ info, past, ...actions }: Props & { past?: boolean }) {
	const { week, status } = info;
	return (
		<div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
			<div className="w-40 shrink-0">
				<p className="font-medium">
					Week {week.week_number}
					{past && <span className="font-normal text-muted-foreground"> · {week.year}</span>}
				</p>
				<p className="text-sm text-muted-foreground">
					{getWeekDateRange(week.week_number, week.year)}
				</p>
			</div>
			<div className="flex min-w-48 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
				{(!past || status === "open") && <Status status={status} />}
				{!past && <Replies info={info} onShowMissing={actions.onShowMissing} />}
				<OpenFor names={info.openFor} />
				{!past && <Published week={week} />}
			</div>
			<div className="flex items-center gap-2">
				{status !== "new" && <PlanLink week={week} label={past ? "View" : "Plan"} quiet />}
				{(!past || status === "open") && <OpenClose info={info} {...actions} />}
				<MoreMenu info={info} {...actions} />
			</div>
		</div>
	);
}
