"use client";

import { useState } from "react";
import { addDays, format, getISOWeek, getISOWeekYear } from "date-fns";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, ChevronLeft, ChevronRight, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
	AVAILABILITY_STYLES,
	getInitials,
	getWeekDateRange,
	relativeWeekLabel,
} from "@/help_functions";
import { adminOverwriteDayAvailability } from "@/action/supabase";
import type { Availability, DayAvailability, User, Week } from "@/types";

export type StudentReply = { user: User; name: string; reply: Availability };

const DAY_KEYS = [
	"monday",
	"tuesday",
	"wednesday",
	"thursday",
	"friday",
	"saturday",
	"sunday",
] as const;

const AVAILABILITY_OPTIONS: DayAvailability[] = [
	"whole_day",
	"morning",
	"afternoon",
	"not_available",
];

const CELL_LABELS: Record<DayAvailability, string> = {
	whole_day: "Full day",
	morning: "Morning",
	afternoon: "Afternoon",
	not_available: "–",
};

const CELL_COLORS: Record<DayAvailability, string> = {
	whole_day: "bg-green-100 dark:bg-green-900/20",
	morning: "bg-amber-100 dark:bg-amber-900/20",
	afternoon: "bg-blue-100 dark:bg-blue-900/20",
	not_available: "",
};

interface WeeklyAvailabilityCardProps {
	weekStart: Date;
	onWeekChange: (weekStart: Date) => void;
	onNextWeek: () => void;
	/** The saved week; undefined when it was never opened to students. */
	week: Week | undefined;
	replies: StudentReply[];
	missing: { email: string; name: string }[];
	sortBy: "name" | "hours";
	onSortByChange: (sortBy: "name" | "hours") => void;
	onDayOverwritten: (updated: Availability) => void;
}

export default function WeeklyAvailabilityCard({
	weekStart,
	onWeekChange,
	onNextWeek,
	week,
	replies,
	missing,
	sortBy,
	onSortByChange,
	onDayOverwritten,
}: WeeklyAvailabilityCardProps) {
	const [saving, setSaving] = useState<string | null>(null);
	const days = DAY_KEYS.map((key, i) => ({ key, date: addDays(weekStart, i) }));
	const shownWeek = { week_number: getISOWeek(weekStart), year: getISOWeekYear(weekStart) };
	const relative = relativeWeekLabel(shownWeek);

	const handleOverwrite = async (
		reply: Availability,
		day: (typeof DAY_KEYS)[number],
		value: DayAvailability,
	) => {
		if (reply[day] === value) return;
		setSaving(`${reply.email} ${day}`);
		try {
			const updated = await adminOverwriteDayAvailability(reply.email, reply.week_id, day, value);
			if (!updated) throw new Error("No reply was updated");
			onDayOverwritten(updated);
			toast.success("Availability updated");
		} catch (error) {
			console.error("Error overwriting availability:", error);
			toast.error("Couldn't update the availability");
		} finally {
			setSaving(null);
		}
	};

	return (
		<Card>
			<CardHeader className="gap-4">
				<div className="flex items-center justify-between gap-2">
					<Button
						variant="outline"
						size="icon"
						aria-label="Previous week"
						onClick={() => onWeekChange(addDays(weekStart, -7))}
					>
						<ChevronLeft className="h-4 w-4" />
					</Button>
					<div className="text-center">
						<h2 className="text-lg font-semibold">
							Week {shownWeek.week_number}
							{relative && (
								<span className="font-normal text-muted-foreground"> · {relative}</span>
							)}
						</h2>
						<p className="text-sm text-muted-foreground">
							{getWeekDateRange(shownWeek.week_number, shownWeek.year)}, {shownWeek.year}
						</p>
						{relative !== "Next week" && (
							<Button variant="link" size="sm" className="h-auto p-0" onClick={onNextWeek}>
								Go to next week
							</Button>
						)}
					</div>
					<Button
						variant="outline"
						size="icon"
						aria-label="Following week"
						onClick={() => onWeekChange(addDays(weekStart, 7))}
					>
						<ChevronRight className="h-4 w-4" />
					</Button>
				</div>

				{week && (
					<div className="flex flex-wrap items-center justify-between gap-3">
						<p className="text-sm">
							<span className="font-medium">
								{replies.length} of {replies.length + missing.length}
							</span>{" "}
							students replied
						</p>
						{replies.length > 1 && (
							<div className="flex items-center gap-2" role="group" aria-label="Sort by">
								<span className="text-sm text-muted-foreground">Sort by</span>
								{(["name", "hours"] as const).map((option) => (
									<Button
										key={option}
										variant={sortBy === option ? "secondary" : "ghost"}
										size="sm"
										aria-pressed={sortBy === option}
										onClick={() => onSortByChange(option)}
									>
										{option === "name" ? "Name" : "Hours"}
									</Button>
								))}
							</div>
						)}
					</div>
				)}
			</CardHeader>

			<CardContent className="space-y-6 px-0">
				{replies.length === 0 ? (
					<p className="px-6 py-8 text-center text-muted-foreground">
						{week
							? "Nobody has replied for this week yet."
							: "This week hasn't been opened yet, so students couldn't reply. You can open it on the dashboard."}
					</p>
				) : (
					<div className="overflow-x-auto border-y">
						<table className="w-full min-w-[860px] table-fixed border-collapse text-sm">
							<thead>
								<tr className="bg-muted">
									<th className="sticky left-0 z-10 w-36 border-r bg-muted p-3 text-left font-medium sm:w-56">
										Student
									</th>
									<th className="w-16 border-r p-2 font-medium">Hours</th>
									{days.map(({ key, date }) => (
										<th key={key} className="border-r p-2 font-medium last:border-r-0">
											<div>{format(date, "EEE d MMM")}</div>
											<div className="text-xs font-normal text-muted-foreground">
												{replies.filter(({ reply }) => reply[key] !== "not_available").length}{" "}
												available
											</div>
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{replies.map(({ user, name, reply }) => {
									const contradictory =
										reply.hours > 0 && DAY_KEYS.every((key) => reply[key] === "not_available");
									return (
										<tr key={user.email} className="border-t">
											<td className="sticky left-0 z-10 border-r bg-card p-3 align-top">
												<div className="flex items-start gap-2">
													<Avatar className="hidden h-8 w-8 shrink-0 sm:flex">
														<AvatarImage src={user.image} alt="" referrerPolicy="no-referrer" />
														<AvatarFallback className="text-xs">{getInitials(name)}</AvatarFallback>
													</Avatar>
													<div className="min-w-0 flex-1">
														<p className="truncate font-medium" title={user.email}>
															{name}
														</p>
														{contradictory && (
															<p className="text-xs text-amber-700 dark:text-amber-400">
																Asked for hours, but no available days
															</p>
														)}
														{reply.comment && (
															<p className="mt-0.5 flex gap-1 text-xs text-muted-foreground">
																<MessageSquare className="mt-0.5 h-3 w-3 shrink-0" />
																<span className="min-w-0 whitespace-pre-line break-words">
																	{reply.comment}
																</span>
															</p>
														)}
													</div>
												</div>
											</td>
											<td className="border-r p-2 text-center tabular-nums">
												{reply.hours > 0 ? `${reply.hours}h` : "–"}
											</td>
											{days.map(({ key, date }) => {
												const value = reply[key];
												return (
													<td
														key={key}
														className={cn("h-14 border-r p-1 last:border-r-0", CELL_COLORS[value])}
													>
														<DropdownMenu>
															<DropdownMenuTrigger asChild>
																<button
																	type="button"
																	disabled={saving === `${user.email} ${key}`}
																	aria-label={`${name}, ${format(date, "EEEE")}: ${AVAILABILITY_STYLES[value].label}. Change`}
																	className={cn(
																		"flex h-full min-h-11 w-full items-center justify-center rounded-md text-xs font-medium transition hover:ring-2 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-50",
																		value === "not_available"
																			? "text-muted-foreground"
																			: "text-foreground",
																	)}
																>
																	{CELL_LABELS[value]}
																</button>
															</DropdownMenuTrigger>
															<DropdownMenuContent align="center">
																<DropdownMenuLabel className="max-w-56 text-xs font-normal text-muted-foreground">
																	{name} isn&apos;t told about changes you make here
																</DropdownMenuLabel>
																{AVAILABILITY_OPTIONS.map((option) => {
																	const { icon: Icon, color, label } = AVAILABILITY_STYLES[option];
																	return (
																		<DropdownMenuItem
																			key={option}
																			className="gap-2"
																			onSelect={() => handleOverwrite(reply, key, option)}
																		>
																			<Icon className={cn("h-4 w-4", color)} />
																			{label}
																			{value === option && <Check className="ml-auto h-3.5 w-3.5" />}
																		</DropdownMenuItem>
																	);
																})}
															</DropdownMenuContent>
														</DropdownMenu>
													</td>
												);
											})}
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}

				{week && missing.length > 0 && (
					<div className="px-6">
						<h3 className="mb-2 text-sm font-medium">No reply yet ({missing.length})</h3>
						<ul className="flex flex-wrap gap-2">
							{missing.map(({ email, name }) => (
								<li key={email} title={email} className="rounded-full bg-muted px-3 py-1 text-sm">
									{name}
								</li>
							))}
						</ul>
					</div>
				)}
			</CardContent>
		</Card>
	);
}
