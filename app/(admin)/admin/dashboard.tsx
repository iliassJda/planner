"use client";

import { useState, useEffect } from "react";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Week, User } from "@/types";
import { displayEmail, hasAccount, getWeekStartDate, getInitials, weeksFromNow } from "@/help_functions";
import { getISOWeek, getISOWeekYear, addWeeks, format } from "date-fns";

import {
	upsertWeeks,
	deleteWeek,
	deactivateWeek,
	getRemindableStudents,
	remindStudents,
	getWeekAccess,
	setWeekAccess,
} from "@/action/supabase";
import { loadAdminDashboard } from "@/action/page-data";
import { initialOrFresh } from "@/lib/initial-data";
import AdminSkeleton from "@/components/admin-skeleton";
import { WeekCard, WeekRow, type WeekInfo } from "./week-overview";

// Weeks shown ahead of this one, and how many each "Show more weeks" adds.
const WEEKS_AHEAD = 4;

// Generate a list of consecutive ISO weeks starting from the given week.
// Walks forward one week at a time off the week's Monday so the numbering and
// year-rollover follow ISO exactly (52- vs 53-week years are handled for free),
// instead of a hand-rolled `> 53` wrap that invents a phantom week.
function generateWeeksList(startWeek: number, startYear: number, count: number = 12) {
	const weeks: Week[] = [];
	const startMonday = getWeekStartDate(startWeek, startYear);

	for (let i = 0; i < count; i++) {
		const monday = addWeeks(startMonday, i);
		const weekNumber = getISOWeek(monday);
		const year = getISOWeekYear(monday);
		weeks.push({
			week_number: weekNumber,
			year,
			week_label: `Week ${weekNumber}`,
			id: `${year}-${weekNumber}`,
		} as Week);
	}
	return weeks;
}

type DashboardData = Awaited<ReturnType<typeof loadAdminDashboard>>;

export default function AdminDashboard({ initial }: { initial: Promise<DashboardData> }) {
	const [loading, setLoading] = useState(true);
	const [weeks, setWeeks] = useState<Week[]>([]);
	const [students, setStudents] = useState<User[]>([]);
	// week_id -> emails that sent in availability; null when it could not be loaded.
	const [replies, setReplies] = useState<Record<string, string[]> | null>({});
	const [weeksAhead, setWeeksAhead] = useState(WEEKS_AHEAD);
	const [showPast, setShowPast] = useState(false);

	const [confirmOpen, setConfirmOpen] = useState<Week[] | null>(null);
	const [confirmClose, setConfirmClose] = useState<Week | null>(null);
	const [confirmDelete, setConfirmDelete] = useState<Week | null>(null);
	const [busy, setBusy] = useState(false);
	const [missingWeek, setMissingWeek] = useState<WeekInfo | null>(null);
	// Students a reminder can reach; null while loading or when that failed.
	const [remindable, setRemindable] = useState<string[] | null>(null);
	const [reminding, setReminding] = useState(false);

	// week_id -> emails individually granted access.
	const [weekAccessMap, setWeekAccessMap] = useState<Record<string, string[]>>({});
	// Per-week "open for specific people" dialog state.
	const [accessWeek, setAccessWeek] = useState<Week | null>(null);
	const [accessSelected, setAccessSelected] = useState<Set<string>>(new Set());
	const [accessLoading, setAccessLoading] = useState(false);
	const [savingAccess, setSavingAccess] = useState(false);

	const showData = ({ weeks, replies, users, accessMap }: DashboardData) => {
		if (!replies) toast.error("Couldn't load who has replied");
		setWeeks(weeks);
		setStudents(
			users
				// People added by name only can't reply.
				.filter((u) => u.allowed && u.role === "student" && hasAccount(u))
				.sort((a, b) => a.first_name.localeCompare(b.first_name)),
		);
		setWeekAccessMap(accessMap);
		setReplies(replies);
		setLoading(false);
	};

	const fetchData = async () => showData(await loadAdminDashboard());

	function showMissing(info: WeekInfo) {
		setMissingWeek(info);
		setRemindable(null);
		if (info.status !== "open") return;
		getRemindableStudents()
			.then(setRemindable)
			.catch((error) => {
				console.error("Error loading who gets reminders:", error);
				toast.error("Couldn't load who has notifications on");
			});
	}

	async function handleRemind(week: Week) {
		setReminding(true);
		try {
			const { reached, remindedAt } = await remindStudents(week.id);
			if (reached === 0) {
				toast.error("The reminder didn't reach anyone. Please try again later.");
				return;
			}
			toast.success(`Reminder sent to ${reached} ${reached === 1 ? "student" : "students"}`);
			setWeeks((prev) =>
				prev.map((w) => (w.id === week.id ? { ...w, reminded_at: remindedAt } : w)),
			);
			setMissingWeek(null);
		} catch (error) {
			console.error("Error sending reminder:", error);
			toast.error("Couldn't send the reminder");
		} finally {
			setReminding(false);
		}
	}

	// Display name for an email, falling back to the email itself.
	const displayName = (email: string) => {
		const student = students.find((s) => s.email === email);
		return student ? student.nickname || student.first_name : email;
	};

	async function openAccessDialog(week: Week) {
		setAccessWeek(week);
		setAccessLoading(true);
		try {
			const emails = await getWeekAccess(week.id);
			setAccessSelected(new Set(emails));
		} catch (error) {
			console.error("Error loading week access:", error);
			toast.error("Failed to load who this week is open for");
			setAccessSelected(new Set());
		} finally {
			setAccessLoading(false);
		}
	}

	function toggleAccessStudent(email: string, checked: boolean) {
		setAccessSelected((prev) => {
			const next = new Set(prev);
			if (checked) next.add(email);
			else next.delete(email);
			return next;
		});
	}

	async function handleSaveAccess() {
		if (!accessWeek) return;
		setSavingAccess(true);
		try {
			const result = await setWeekAccess(accessWeek.id, Array.from(accessSelected));
			if (result) {
				setWeekAccessMap((prev) => {
					const next = { ...prev };
					if (result.length > 0) next[accessWeek.id] = result;
					else delete next[accessWeek.id];
					return next;
				});
				toast.success(
					result.length > 0
						? `Week ${accessWeek.week_number} opened for ${result.length} ${
								result.length === 1 ? "person" : "people"
							}`
						: `Week ${accessWeek.week_number} is no longer open for anyone individually`,
				);
				setAccessWeek(null);
			} else {
				toast.error("Failed to update access");
			}
		} catch (error) {
			console.error("Error saving week access:", error);
			toast.error("Failed to update access");
		} finally {
			setSavingAccess(false);
		}
	}

	useEffect(() => {
		const load = async () => {
			showData(await initialOrFresh(initial, loadAdminDashboard));
		};
		load();
	}, [initial]);

	const today = new Date();
	const nextMonday = addWeeks(getWeekStartDate(getISOWeek(today), getISOWeekYear(today)), 1);
	const byDate = (a: Week, b: Week) => weeksFromNow(a) - weeksFromNow(b);

	const toInfo = (week: Week): WeekInfo => {
		const saved = weeks.find((w) => w.id === week.id);
		const replied = new Set(replies?.[week.id] ?? []);
		return {
			week: saved ?? week,
			status: !saved ? "new" : saved.is_active === false ? "closed" : "open",
			studentCount: students.length,
			missing: replies ? students.filter((s) => !replied.has(s.email)) : null,
			openFor: (weekAccessMap[week.id] ?? []).map(displayName),
		};
	};

	// Every saved week ahead is listed, however far; the gaps are filled with
	// weeks that can still be opened.
	const candidates = generateWeeksList(
		getISOWeek(nextMonday),
		getISOWeekYear(nextMonday),
		weeksAhead,
	);
	const savedAhead = weeks.filter((w) => weeksFromNow(w) > 0);
	const ahead = [
		...savedAhead,
		...candidates.filter((c) => !savedAhead.some((w) => w.id === c.id)),
	]
		.sort(byDate)
		.map(toInfo);
	const planningWeeks = ahead.filter(({ week }) => weeksFromNow(week) <= 2);
	const laterWeeks = ahead.filter(({ week }) => weeksFromNow(week) > 2);
	const unopenedLater = laterWeeks.filter((w) => w.status === "new").map((w) => w.week);
	const lastShown = ahead.length > 0 ? weeksFromNow(ahead[ahead.length - 1].week) : 0;

	const thisWeek = weeks.find((w) => weeksFromNow(w) === 0);
	const pastWeeks = weeks
		.filter((w) => weeksFromNow(w) < 0)
		.sort((a, b) => byDate(b, a))
		.map(toInfo);

	const weekNames = (list: Week[]) =>
		list.length === 1 ? `Week ${list[0].week_number}` : `${list.length} weeks`;

	// Runs one confirmed change, then reloads so every count on the page is right.
	async function run(action: () => Promise<unknown>, done: string, failed: string) {
		setBusy(true);
		try {
			if (!(await action())) throw new Error(failed);
			toast.success(done);
		} catch (error) {
			console.error(failed, error);
			toast.error(failed);
		}
		try {
			await fetchData();
		} catch (error) {
			console.error("Error refreshing weeks:", error);
			toast.error("Couldn't refresh the page. Reload to see the latest.");
		} finally {
			setBusy(false);
			setConfirmOpen(null);
			setConfirmClose(null);
			setConfirmDelete(null);
		}
	}

	const openWeeks = (list: Week[]) =>
		run(
			// All at once, so students get one message about every week that opened.
			() => upsertWeeks(list),
			`${weekNames(list)} opened for students`,
			`Couldn't open ${weekNames(list)}`,
		);

	if (loading) {
		return <AdminSkeleton />;
	}

	const canRemind = (missingWeek?.missing ?? []).filter((s) => remindable?.includes(s.email));

	const actions = {
		onOpen: (week: Week) => setConfirmOpen([week]),
		onClose: setConfirmClose,
		onDelete: setConfirmDelete,
		onAccess: openAccessDialog,
		onShowMissing: showMissing,
	};

	return (
		<div className="mx-auto flex w-full max-w-5xl flex-col gap-8 p-2 pb-12 sm:p-6">
			<div>
				<h1 className="text-2xl font-bold md:text-3xl">Dashboard</h1>
				<p className="text-muted-foreground">
					See who has replied and plan the weeks ahead
				</p>
			</div>

			<section aria-labelledby="planning-title">
				<h2 id="planning-title" className="mb-3 text-lg font-semibold">
					Weeks to plan
				</h2>
				<div className="grid gap-4 md:grid-cols-2">
					{planningWeeks.map((info) => (
						<WeekCard key={info.week.id} info={info} {...actions} />
					))}
				</div>
			</section>

			<section aria-labelledby="later-title">
				<div className="mb-3 flex min-h-8 items-center justify-between gap-3">
					<h2 id="later-title" className="text-lg font-semibold">
						Later weeks
					</h2>
					{unopenedLater.length > 1 && (
						<Button variant="outline" size="sm" onClick={() => setConfirmOpen(unopenedLater)}>
							Open {unopenedLater.length} new weeks
						</Button>
					)}
				</div>
				<div className="divide-y rounded-xl border bg-card">
					{laterWeeks.map((info) => (
						<WeekRow key={info.week.id} info={info} {...actions} />
					))}
				</div>
				<Button
					variant="ghost"
					size="sm"
					className="mt-2"
					onClick={() => setWeeksAhead(lastShown + WEEKS_AHEAD)}
				>
					Show more weeks
				</Button>
			</section>

			{thisWeek && (
				<section aria-labelledby="current-title">
					<h2 id="current-title" className="mb-3 text-lg font-semibold">
						This week
					</h2>
					<div className="rounded-xl border bg-card">
						<WeekRow info={toInfo(thisWeek)} past {...actions} />
					</div>
				</section>
			)}

			{pastWeeks.length > 0 && (
				<section>
					<h2>
						<button
							type="button"
							aria-expanded={showPast}
							onClick={() => setShowPast((v) => !v)}
							className="flex w-full items-center justify-between rounded-md py-1 text-left text-lg font-semibold"
						>
							<span>
								Past weeks{" "}
								<span className="font-normal text-muted-foreground">({pastWeeks.length})</span>
							</span>
							<ChevronDown
								className={`h-5 w-5 text-muted-foreground transition-transform ${showPast ? "rotate-180" : ""}`}
							/>
						</button>
					</h2>
					{showPast && (
						<div className="mt-2 divide-y rounded-xl border bg-card">
							{pastWeeks.map((info) => (
								<WeekRow key={info.week.id} info={info} past {...actions} />
							))}
						</div>
					)}
				</section>
			)}

			{/* Who hasn't replied */}
			<Dialog open={!!missingWeek} onOpenChange={(open) => !open && setMissingWeek(null)}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							{`Week ${missingWeek?.week.week_number}: ${missingWeek?.missing?.length} missing`}
						</DialogTitle>
						<DialogDescription>
							Students who haven&apos;t sent their availability for this week.
							{missingWeek?.week.reminded_at &&
								` Last reminded ${format(new Date(missingWeek.week.reminded_at), "EEEE d MMMM, HH:mm")}.`}
						</DialogDescription>
					</DialogHeader>
					<ul className="max-h-80 space-y-1 overflow-y-auto">
						{missingWeek?.missing?.map((student) => (
							<li key={student.email} className="flex items-center gap-3 py-1.5">
								<Avatar className="h-7 w-7">
									<AvatarImage src={student.image} alt="" referrerPolicy="no-referrer" />
									<AvatarFallback className="text-xs">
										{getInitials(student.first_name)}
									</AvatarFallback>
								</Avatar>
								<div className="min-w-0">
									<p className="truncate text-sm font-medium">
										{student.nickname || student.first_name}
									</p>
									<p className="truncate text-xs text-muted-foreground">{displayEmail(student.email)}</p>
								</div>
								{remindable && !remindable.includes(student.email) && (
									<span className="ml-auto shrink-0 text-xs text-muted-foreground">
										No notifications
									</span>
								)}
							</li>
						))}
					</ul>
					{missingWeek?.status === "open" && remindable && (
						<DialogFooter className="items-center gap-3 sm:justify-between">
							<p className="text-sm text-muted-foreground">
								{canRemind.length === 0
									? "None of them have notifications on, so a reminder can't reach them."
									: canRemind.length < (missingWeek.missing?.length ?? 0)
										? "Only reaches students with notifications on."
										: "Everyone here gets the notification."}
							</p>
							<Button
								disabled={reminding || canRemind.length === 0}
								onClick={() => handleRemind(missingWeek.week)}
							>
								{reminding
									? "Sending…"
									: `Remind ${canRemind.length} ${canRemind.length === 1 ? "student" : "students"}`}
							</Button>
						</DialogFooter>
					)}
				</DialogContent>
			</Dialog>

			{/* Confirmation dialogs */}
			<Dialog open={!!confirmOpen} onOpenChange={(open) => !open && !busy && setConfirmOpen(null)}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Open {confirmOpen && weekNames(confirmOpen)} for students?</DialogTitle>
						<DialogDescription>
							{confirmOpen && confirmOpen.length > 1 && (
								<>Weeks {confirmOpen.map((w) => w.week_number).join(", ")}. </>
							)}
							All students can send their availability, and get a notification if they turned that
							on. Those with a saved template are filled in automatically.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setConfirmOpen(null)} disabled={busy}>
							Cancel
						</Button>
						<Button onClick={() => confirmOpen && openWeeks(confirmOpen)} disabled={busy}>
							{busy ? "Opening…" : "Open for students"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={!!confirmClose} onOpenChange={(open) => !open && !busy && setConfirmClose(null)}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Close Week {confirmClose?.week_number} for students?</DialogTitle>
						<DialogDescription>
							Students can no longer send or change their availability for this week. Everything
							already sent is kept.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setConfirmClose(null)} disabled={busy}>
							Cancel
						</Button>
						<Button
							disabled={busy}
							onClick={() =>
								confirmClose &&
								run(
									() => deactivateWeek(confirmClose.id),
									`Week ${confirmClose.week_number} closed for students`,
									`Couldn't close Week ${confirmClose.week_number}`,
								)
							}
						>
							{busy ? "Closing…" : "Close week"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog
				open={!!confirmDelete}
				onOpenChange={(open) => !open && !busy && setConfirmDelete(null)}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							Delete Week {confirmDelete?.week_number} of {confirmDelete?.year}?
						</DialogTitle>
						<DialogDescription>
							This permanently removes the week and all availability students sent for it. This
							can&apos;t be undone.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setConfirmDelete(null)} disabled={busy}>
							Cancel
						</Button>
						<Button
							variant="destructive"
							disabled={busy}
							onClick={() =>
								confirmDelete &&
								run(
									() => deleteWeek(confirmDelete.id),
									`Week ${confirmDelete.week_number} deleted`,
									`Couldn't delete Week ${confirmDelete.week_number}`,
								)
							}
						>
							{busy ? "Deleting…" : "Delete week"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={!!accessWeek} onOpenChange={(open) => !open && setAccessWeek(null)}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							Open Week {accessWeek?.week_number} for specific people
						</DialogTitle>
						<DialogDescription>
							These students can submit and edit their availability for this week even though
							it is closed for everyone else. They get a notification or an email.
						</DialogDescription>
					</DialogHeader>

					{accessLoading ? (
						<p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
					) : students.length === 0 ? (
						<p className="py-6 text-center text-sm text-muted-foreground">No students found.</p>
					) : (
						<div className="max-h-80 space-y-1 overflow-y-auto pr-1">
							{students.map((student) => {
								const checked = accessSelected.has(student.email);
								return (
									<label
										key={student.email}
										className="flex cursor-pointer items-center gap-3 rounded-md p-2 transition-colors hover:bg-muted/50"
									>
										<Checkbox
											checked={checked}
											onCheckedChange={(c) => toggleAccessStudent(student.email, c as boolean)}
										/>
										<Avatar className="h-7 w-7">
											<AvatarImage
												src={student.image}
												alt={student.first_name}
												referrerPolicy="no-referrer"
											/>
											<AvatarFallback className="text-xs">
												{getInitials(student.first_name)}
											</AvatarFallback>
										</Avatar>
										<div className="min-w-0 flex-1">
											<p className="truncate text-sm font-medium">{student.first_name}</p>
											<p className="truncate text-xs text-muted-foreground">{displayEmail(student.email)}</p>
										</div>
									</label>
								);
							})}
						</div>
					)}

					<DialogFooter className="items-center justify-between sm:justify-between">
						<span className="text-sm text-muted-foreground">
							{accessSelected.size} selected
						</span>
						<div className="flex gap-2">
							<Button variant="outline" onClick={() => setAccessWeek(null)}>
								Cancel
							</Button>
							<Button onClick={handleSaveAccess} disabled={savingAccess || accessLoading}>
								{savingAccess ? "Saving..." : "Save"}
							</Button>
						</div>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
