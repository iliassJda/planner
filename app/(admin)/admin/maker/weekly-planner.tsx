"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	getAllAvailability,
	saveWeekSchedule,
	getAllShifts,
	clearWeekSchedule,
	getTimetablesForUsers,
	getAiUsageToday,
} from "@/action/supabase";
import { loadPlanner } from "@/action/page-data";
import { initialOrFresh } from "@/lib/initial-data";
import { addDays, format, parseISO } from "date-fns";
import {
	RefreshCw,
	Save,
	Send,
	Trash2,
	CalendarPlus,
	X,
	ChevronDown,
	Palette,
	FileSpreadsheet,
	Check,
	Share2,
	Clock,
	CopyPlus,
	Users,
	Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

import {
	Availability,
	User,
	Week,
	DayAvailability,
	Store,
	ShiftAssignment,
	Shift,
	AbsenceType,
} from "@/types";
import {
	getInitials,
	hasAccount,
	isOtherStore,
	AVAILABILITY_STYLES,
	getWeekStartDate,
	getShiftWorkedHours,
	getShiftAbsenceHours,
	shiftHasBreak,
	pickPlanningWeek,
	relativeWeekLabel,
	weekLabelWithYear,
} from "@/help_functions";
import { ABSENCES, ABSENCE_TYPES } from "@/lib/absences";
import { SHIFT_TIME_OPTIONS } from "@/lib/shift-times";
import { exportWeekToExcel } from "@/lib/export-excel";
import { generatePlanning } from "@/action/generate-planning";
import { PlannerAssistant } from "@/components/planner-assistant";
import {
	buildProposal,
	keptShifts,
	planProposal,
	slotKey,
	undoProposal,
	type AssistantRequest,
	type ProposalLine,
} from "@/lib/planner-assistant";
import {
	copyPreviousWeek,
	fillFromTimetables,
	mergeAfterSave,
	suggestedWindow,
} from "@/lib/planner-fill";
import { DEFAULT_SHIFT_SLOTS } from "@/lib/shift-slots";
import ExcelImportDialog from "@/components/excel-import-dialog";
import ShiftSlotsDialog from "@/components/shift-slots-dialog";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { onOpenPlannerWeek } from "@/lib/open-planner-week";

const QUICK_FILL_TOAST = "quick-fill";

/** A copied shift can have a time that isn't in the list: add it, so it stays selected. */
const timeOptionsWith = (time: string) =>
	!time || SHIFT_TIME_OPTIONS.includes(time)
		? SHIFT_TIME_OPTIONS
		: [...SHIFT_TIME_OPTIONS, time].sort();

function shiftHours(start: string, end: string) {
	const [sh, sm] = start.split(":").map(Number);
	const [eh, em] = end.split(":").map(Number);
	return (eh * 60 + em - (sh * 60 + sm)) / 60;
}

function fmt(h: number) {
	if (h <= 0) return "";
	const whole = Math.floor(h);
	const mins = Math.round((h - whole) * 60);
	return mins > 0 ? `${whole}h${mins.toString().padStart(2, "0")}` : `${whole}h`;
}

// Inline CSS colors — avoids Tailwind static-scan issues with dynamic class names.
// bg matches Excel fill colors; text/sub are dark enough to be readable on top.
type StoreColor = { bg: string; text: string; sub: string };

const NAMED_STORE_COLORS: Array<StoreColor & { keywords: string[] }> = [
	{ keywords: ["galerie"], bg: "#fecdd3", text: "#881337", sub: "#be123c" }, // pink
	{ keywords: ["beurre"], bg: "#ddd6fe", text: "#3b0764", sub: "#5b21b6" }, // violet/purple
	{ keywords: ["grand", "place"], bg: "#bbf7d0", text: "#14532d", sub: "#166534" }, // green
	{ keywords: ["atelier"], bg: "#fed7aa", text: "#7c2d12", sub: "#9a3412" }, // orange
	{ keywords: ["mad", "madeleine"], bg: "#bfdbfe", text: "#1e3a8a", sub: "#1d4ed8" }, // blue
	{ keywords: ["louise"], bg: "#bae6fd", text: "#0c4a6e", sub: "#075985" }, // sky
];

const FALLBACK_STORE_COLORS: StoreColor[] = [
	{ bg: "#fef08a", text: "#713f12", sub: "#92400e" }, // yellow
	{ bg: "#fef08a", text: "#713f12", sub: "#92400e" }, // yellow
	{ bg: "#fef08a", text: "#713f12", sub: "#92400e" }, // yellow
	{ bg: "#fef08a", text: "#713f12", sub: "#92400e" }, // yellow
];

const isPendingStudent = (u: User) => u.role === "student" && !u.allowed;

const byDate = (a: Week, b: Week) => a.year - b.year || a.week_number - b.week_number;

const nameOf = (u: User) => u.nickname || u.first_name;

export type EmployeeRow = {
	user: User;
	days: Record<string, { availability: DayAvailability; hours: number; week_id: string }>;
	targetHours: number | null;
	hasAvailability?: boolean;
};

export default function WeeklyPlanner({
	initial,
	initialWeekId,
}: {
	initial: Promise<Awaited<ReturnType<typeof loadPlanner>>>;
	initialWeekId?: string;
}) {
	// The selected week's id ("2026-26"). Labels repeat every year, so selecting
	// by label would let "Week 5" edit the wrong year's week.
	const [currentWeekId, setCurrentWeekId] = useState("null");
	const [weeks, setWeeks] = useState<Week[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [availabilityData, setAvailabilityData] = useState<Availability[]>([]);
	const [stores, setStores] = useState<Store[]>([]);
	const [users, setUsers] = useState<User[]>([]);
	const [assignedShifts, setAssignedShifts] = useState<Shift[]>([]);
	// Mirrors the last known DB state (unaffected by local, unsaved edits) so a
	// save/clear can find and delete rows the user removed locally this session.
	const [dbShifts, setDbShifts] = useState<Shift[]>([]);
	const [isSaving, setIsSaving] = useState(false);
	const [isClearing, setIsClearing] = useState(false);
	const [publishDialogOpen, setPublishDialogOpen] = useState(false);

	// Shift dialog
	const [dialogOpen, setDialogOpen] = useState(false);
	const [selectedRow, setSelectedRow] = useState<EmployeeRow | null>(null);
	const [selectedDay, setSelectedDay] = useState<Date | null>(null);
	const [selectedStoreId, setSelectedStoreId] = useState(0);
	const [shiftStart, setShiftStart] = useState("09:00");
	const [shiftEnd, setShiftEnd] = useState("17:00");
	const [hasBreak, setHasBreak] = useState(false);
	const [hasWorkShift, setHasWorkShift] = useState(true);
	const [absenceType, setAbsenceType] = useState<AbsenceType | null>(null);
	const [absenceHours, setAbsenceHours] = useState(0);

	const [otherStoreName, setOtherStoreName] = useState("");
	// Ids of the weeks holding edits that aren't saved yet. Tracked per week because
	// saving only writes the week on screen; the others must keep their edits.
	const [unsavedWeekIds, setUnsavedWeekIds] = useState<string[]>([]);
	useUnsavedChanges(unsavedWeekIds.length > 0);
	const [isFilling, setIsFilling] = useState(false);
	// Hours behind morning / afternoon / whole day / regular staff, set by the manager.
	const [shiftSlots, setShiftSlots] = useState(DEFAULT_SHIFT_SLOTS);
	const [slotsDialogOpen, setSlotsDialogOpen] = useState(false);
	const [excelDialogOpen, setExcelDialogOpen] = useState(false);
	const [linkCopied, setLinkCopied] = useState(false);

	const handleCopyLink = () => {
		const url =
			weekObj
				? `${window.location.origin}/planning/${weekObj.id}`
				: `${window.location.origin}/planning`;
		navigator.clipboard.writeText(url).then(() => {
			setLinkCopied(true);
			if (weekObj && !weekObj.published_at) {
				toast.info("Students can't see this week until you publish it.");
			}
			setTimeout(() => setLinkCopied(false), 2000);
		});
	};

	// Clear dialog
	const [clearDialogOpen, setClearDialogOpen] = useState(false);

	// The assistant's suggestion. It stays separate from the shifts until it is applied,
	// and is worked out again on every change, so it always fits what is planned now.
	const [isGenerating, setIsGenerating] = useState(false);
	const [assistant, setAssistant] = useState<
		| { weekId: string; kind: "requests"; requests: AssistantRequest[]; picks: Record<string, string> }
		| { weekId: string; kind: "plan"; planned: Shift[]; startOver: boolean; warnings: string[] }
		| null
	>(null);

	const [aiUsage, setAiUsage] = useState<{ remaining: number; limit: number } | null>(null);
	const refreshAiUsage = () => {
		// Only information: when it can't be read, the old number stays.
		getAiUsageToday().then(setAiUsage).catch(() => {});
	};

	// Color mode
	const [colorMode, setColorMode] = useState(false);
	const getStoreColor = (storeId: number): StoreColor | null => {
		const store = stores.find((s) => s.id === storeId);
		if (!store) return null;
		const name = store.name.toLowerCase();
		const named = NAMED_STORE_COLORS.find((c) => c.keywords.some((kw) => name.includes(kw)));
		if (named) return named;
		const idx = stores.findIndex((s) => s.id === storeId);
		return FALLBACK_STORE_COLORS[idx % FALLBACK_STORE_COLORS.length];
	};

	const otherStore = stores.find(isOtherStore) ?? null;

	useEffect(() => {
		const fetchData = async () => {
			setIsLoading(true);
			try {
				const { weeks, availability, stores, users, shifts, slots, aiUsage } = await initialOrFresh(
					initial,
					loadPlanner,
				);
				const sortedWeeks = weeks.toSorted(byDate);
				setWeeks(sortedWeeks);
				// Open on the week the link asked for, else the next week to plan.
				const startWeek =
					sortedWeeks.find((w) => w.id === initialWeekId) ?? pickPlanningWeek(sortedWeeks);
				setCurrentWeekId((cur) => (cur !== "null" ? cur : (startWeek?.id ?? "null")));
				setAvailabilityData(availability);
				setStores(stores);
				setSelectedStoreId((cur) => cur || stores[0]?.id || 0);
				setUsers(users);
				setAssignedShifts(shifts);
				setDbShifts(shifts);
				setShiftSlots(slots);
				setAiUsage(aiUsage);
			} finally {
				setIsLoading(false);
			}
		};
		fetchData();
		// Only when another week is asked for: loading again on any other render would
		// replace shifts that are not saved yet.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [initialWeekId]);

	// A notification was clicked while planning: show its week, with the changed
	// availability, and leave the shifts on screen (saved or not) alone.
	useEffect(
		() =>
			onOpenPlannerWeek(async (weekId) => {
				if (!weeks.some((w) => w.id === weekId)) return;
				setCurrentWeekId(weekId);
				try {
					setAvailabilityData(await getAllAvailability());
				} catch (error) {
					console.error("Error refreshing availability:", error);
					toast.error("Couldn't load the changed availability. Reload the page to see it.");
				}
			}),
		[weeks],
	);

	// ── Derived week data ──────────────────────────────────────────────────────

	const weekObj = weeks.find((w) => w.id === currentWeekId) ?? null;
	// Display name of the selection, with the year ("Week 26 · 2026"); "null" when none.
	const currentWeek = weekObj ? weekLabelWithYear(weekObj) : "null";
	const weekDays = weekObj
		? [0, 1, 2, 3, 4, 5, 6].map((i) =>
				addDays(getWeekStartDate(weekObj.week_number, weekObj.year), i),
			)
		: [];
	const weekDayKeys = weekDays.map((d) => format(d, "yyyy-MM-dd"));

	const isDirty = unsavedWeekIds.includes(currentWeekId);
	const isPublished = !!weekObj?.published_at;
	const setPublishedAt = (weekId: string, publishedAt: string | null) =>
		setWeeks((prev) =>
			prev.map((w) => (w.id === weekId ? { ...w, published_at: publishedAt } : w)),
		);
	const otherUnsavedWeeks = weeks.filter(
		(w) => w.id !== currentWeekId && unsavedWeekIds.includes(w.id),
	);
	const markUnsaved = (weekId: string) =>
		setUnsavedWeekIds((prev) => (prev.includes(weekId) ? prev : [...prev, weekId]));

	/** Take in what the database now holds for these weeks, keeping other weeks' unsaved edits. */
	const applySavedWeeks = (weekIds: string[], fromDb: Shift[]) => {
		const unsavedDayKeys = new Set(
			weeks
				.filter((w) => !weekIds.includes(w.id) && unsavedWeekIds.includes(w.id))
				.flatMap((w) => {
					const monday = getWeekStartDate(w.week_number, w.year);
					return [0, 1, 2, 3, 4, 5, 6].map((i) => format(addDays(monday, i), "yyyy-MM-dd"));
				}),
		);
		setAssignedShifts((prev) => mergeAfterSave(prev, fromDb, unsavedDayKeys));
		setDbShifts(fromDb);
		setUnsavedWeekIds((prev) => prev.filter((id) => !weekIds.includes(id)));
		// Its "Undo" only makes sense while the filled shifts are unsaved.
		toast.dismiss(QUICK_FILL_TOAST);
	};

	// Edits made while one of these runs would be overwritten by its result.
	const isWorking = isSaving || isClearing || isGenerating || isFilling;

	const DAY_KEYS = [
		"monday",
		"tuesday",
		"wednesday",
		"thursday",
		"friday",
		"saturday",
		"sunday",
	] as const;

	const weekAvails = weekObj ? availabilityData.filter((a) => a.week_id === weekObj.id) : [];

	// Ordered store keywords for grouping fix employees
	const STORE_GROUP_ORDER = ["beurre", "grand", "mad", "atelier", "galerie"];
	const storeGroupPriority = (storeId: number | null | undefined): number => {
		if (!storeId) return STORE_GROUP_ORDER.length;
		const store = stores.find((s) => s.id === storeId);
		if (!store) return STORE_GROUP_ORDER.length;
		const name = store.name.toLowerCase();
		const idx = STORE_GROUP_ORDER.findIndex((kw) => name.includes(kw));
		return idx === -1 ? STORE_GROUP_ORDER.length : idx;
	};

	const emailsWithAvailability = new Set(weekAvails.map((a) => a.email));

	const plannedShifts = assignedShifts.filter((s) => weekDayKeys.includes(s.shift_date));

	// Accounts still waiting for approval stay out of the planner, except when they
	// already have a shift this week: hiding that would hide hours that count.
	const emailsWithShift = new Set(plannedShifts.map((s) => s.email));
	const isPlannable = (u: User) => !isPendingStudent(u) || emailsWithShift.has(u.email);

	const employeeRows: EmployeeRow[] = [
		// Fix employees grouped by store in defined order, then alphabetically within group
		...users
			.filter((u) => u.role === "fix")
			.sort((a, b) => {
				const pa = storeGroupPriority(a.store_id);
				const pb = storeGroupPriority(b.store_id);
				if (pa !== pb) return pa - pb;
				return (a.nickname || a.first_name).localeCompare(b.nickname || b.first_name);
			})
			.map((u) => ({
				user: u,
				days: {} as EmployeeRow["days"],
				targetHours: null,
				hasAvailability: true,
			})),

		// Managers only when they work a shift themselves this week
		...users
			.filter(
				(u) =>
					u.role === "admin" &&
					emailsWithShift.has(u.email) &&
					!emailsWithAvailability.has(u.email),
			)
			.map((u) => ({
				user: u,
				days: {} as EmployeeRow["days"],
				targetHours: null,
				hasAvailability: true,
			})),

		// Students with availability for this week
		...weekAvails
			.map((a): EmployeeRow | null => {
				const u = users.find((u) => u.email === a.email);
				if (!u || u.role === "fix" || !isPlannable(u)) return null;
				const days: EmployeeRow["days"] = {};
				weekDays.forEach((day, i) => {
					const key = format(day, "yyyy-MM-dd");
					days[key] = {
						availability: a[DAY_KEYS[i]] as DayAvailability,
						hours: a.hours,
						week_id: a.week_id,
					};
				});
				return { user: u, days, targetHours: a.hours, hasAvailability: true };
			})
			.filter((x): x is EmployeeRow => x !== null)
			.sort((a, b) =>
				(a.user.nickname || a.user.first_name).localeCompare(b.user.nickname || b.user.first_name),
			),

		// Students who did NOT submit availability
		...users
			.filter(
				(u) =>
					u.role === "student" &&
					!emailsWithAvailability.has(u.email) &&
					isPlannable(u),
			)
			.sort((a, b) => (a.nickname || a.first_name).localeCompare(b.nickname || b.first_name))
			.map((u) => ({
				user: u,
				days: {} as EmployeeRow["days"],
				targetHours: null,
				hasAvailability: false,
			})),
	];

	const fixEmails = new Set(users.filter((u) => u.role === "fix").map((u) => u.email));
	const plural = (n: number) => `${n} shift${n !== 1 ? "s" : ""}`;
	const dayName = (dayKey: string) => format(parseISO(dayKey), "EEEE");
	// People who share a name get something extra under it to tell them apart.
	const nameCounts = new Map<string, number>();
	for (const { user: u } of employeeRows) {
		const key = nameOf(u).trim().toLowerCase();
		nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
	}
	const nameHint = (u: User) => {
		if ((nameCounts.get(nameOf(u).trim().toLowerCase()) ?? 0) < 2) return null;
		// Staff added by hand have a made-up address, so their store says more.
		if (!hasAccount(u)) {
			return stores.find((s) => s.id === u.store_id)?.name ?? null;
		}
		return u.email.split("@")[0];
	};
	const userByEmail = new Map(users.map((u) => [u.email, u]));
	const nameOfEmail = (email: string) => {
		const user = userByEmail.get(email);
		if (!user) return email;
		const hint = nameHint(user);
		return hint ? `${nameOf(user)} (${hint})` : nameOf(user);
	};

	const buildSuggestion = () => {
		if (!assistant || assistant.weekId !== currentWeekId) return null;
		if (assistant.kind === "requests") {
			return buildProposal({
				requests: assistant.requests,
				picks: assistant.picks,
				weekShifts: plannedShifts,
				rows: employeeRows,
				slots: shiftSlots,
				nameOf: nameOfEmail,
				dayName,
			});
		}
		const { shifts, changed } = planProposal(plannedShifts, assistant.planned, assistant.startOver);
		const added = shifts.filter((s) => !plannedShifts.includes(s));
		const removed = plannedShifts.filter((s) => !shifts.includes(s)).length;
		const forEmployees = added.filter((s) => fixEmails.has(s.email)).length;
		const lines: ProposalLine[] = [
			{
				kind: "info",
				text:
					added.length === 0
						? "Nothing to add to this week."
						: `Adds ${plural(added.length)}: ${forEmployees} for employees, ${added.length - forEmployees} for students.`,
			},
			...(removed > 0
				? [{ kind: "info" as const, text: `Takes away ${plural(removed)} planned before.` }]
				: []),
			...assistant.warnings.map((text) => ({ kind: "info" as const, text })),
		];
		return { lines, shifts, changed };
	};
	const suggestion = buildSuggestion();
	// The table then shows the suggested result, which can't be edited or saved yet.
	const hasSuggestion = !!suggestion && suggestion.changed.size > 0;
	const isBusy = isWorking || hasSuggestion;

	// What the page shows: the planning, or how it would look with the suggestion.
	const weekShifts = suggestion?.shifts ?? plannedShifts;
	// An empty week has nothing to colour, also right after it was cleared.
	const showColours = colorMode && weekShifts.length > 0;

	// Whether the DB still holds rows for this week, independent of local (unsaved) edits.
	const weekHasDbShifts = dbShifts.some((s) => weekDayKeys.includes(s.shift_date) && s.id > 0);

	const shiftsFor = (email: string) => weekShifts.filter((s) => s.email === email);
	const assignedHours = (email: string) =>
		shiftsFor(email)
			.filter((s) => s.store_id != null)
			.reduce((sum, s) => sum + s.hours, 0);
	const absenceShiftHours = (email: string) =>
		shiftsFor(email).reduce((sum, s) => sum + getShiftAbsenceHours(s), 0);
	const storeHours = (email: string, storeId: number) =>
		shiftsFor(email)
			.filter((s) => s.store_id === storeId)
			.reduce((sum, s) => sum + s.hours, 0);
	const totalStoreHours = (storeId: number) =>
		weekShifts.filter((s) => s.store_id === storeId).reduce((sum, s) => sum + s.hours, 0);

	// Everyone on the payroll of the shop itself, managers included; the rest is interim.
	const neuhausEmails = new Set(users.filter((u) => u.role !== "student").map((u) => u.email));

	const staffAtStoreOnDay = (storeId: number, dayKey: string) =>
		new Set(
			weekShifts
				.filter((s) => s.store_id === storeId && s.shift_date === dayKey)
				.map((s) => s.email),
		).size;

	// "Other" isn't a real store, so an empty day there is no gap; show it only when used.
	const coverageRows = stores
		.map((store) => ({
			store,
			isOther: otherStore?.id === store.id,
			counts: weekDayKeys.map((dayKey) => staffAtStoreOnDay(store.id, dayKey)),
		}))
		.filter(({ isOther, counts }) => !isOther || counts.some((n) => n > 0));
	const gapCount = coverageRows
		.filter(({ isOther }) => !isOther)
		.reduce((sum, { counts }) => sum + counts.filter((n) => n === 0).length, 0);

	const neuhausHoursAtStore = (storeId: number) =>
		weekShifts
			.filter((s) => s.store_id === storeId && neuhausEmails.has(s.email))
			.reduce((sum, s) => sum + s.hours, 0);

	const interimHoursAtStore = (storeId: number) =>
		weekShifts
			.filter((s) => s.store_id === storeId && !neuhausEmails.has(s.email))
			.reduce((sum, s) => sum + s.hours, 0);

	const absentHoursAtStore = (storeId: number) => {
		let total = 0;
		for (const row of employeeRows) {
			const absenceRows = shiftsFor(row.user.email).filter((s) => !!s.absence_type);
			if (absenceRows.length === 0) continue;

			// A combined day (work + absence on the same row) already knows its
			// store — attribute directly instead of inferring.
			for (const s of absenceRows) {
				if (s.store_id === storeId) total += getShiftAbsenceHours(s);
			}

			// Pure-absence days (no work portion, store_id null) fall back to the
			// store where this employee works the most this week.
			const inferredHrs = absenceRows
				.filter((s) => s.store_id == null)
				.reduce((sum, s) => sum + getShiftAbsenceHours(s), 0);
			if (inferredHrs <= 0) continue;
			const byStore = new Map<number, number>();
			weekShifts
				.filter((s) => s.email === row.user.email && s.store_id != null)
				.forEach((s) => byStore.set(s.store_id!, (byStore.get(s.store_id!) ?? 0) + s.hours));
			const primaryStoreId =
				byStore.size > 0
					? [...byStore.entries()].sort((a, b) => b[1] - a[1])[0][0]
					: (row.user.store_id ?? null);
			if (primaryStoreId === storeId) total += inferredHrs;
		}
		return total;
	};

	// Hours per store for the side table. "Other" only shows up when it has hours.
	const hoursRows = stores
		.map((store) => {
			const isOther = otherStore?.id === store.id;
			return {
				store,
				isOther,
				neuhaus: neuhausHoursAtStore(store.id),
				interim: interimHoursAtStore(store.id),
				total: totalStoreHours(store.id),
				absent: isOther ? 0 : absentHoursAtStore(store.id),
			};
		})
		.filter(({ isOther, total }) => !isOther || total > 0);
	const workedHours = (shifts: Shift[]) =>
		shifts.reduce((sum, s) => sum + getShiftWorkedHours(s), 0);
	const weekHours = {
		neuhaus: workedHours(weekShifts.filter((s) => neuhausEmails.has(s.email))),
		interim: workedHours(weekShifts.filter((s) => !neuhausEmails.has(s.email))),
		total: workedHours(weekShifts),
		absent: weekShifts.reduce((sum, s) => sum + getShiftAbsenceHours(s), 0),
	};

	// ── Dialog helpers ─────────────────────────────────────────────────────────

	const selectedDayKey = selectedDay ? format(selectedDay, "yyyy-MM-dd") : null;
	const existingShift = selectedDayKey
		? assignedShifts.find(
				(s) => s.email === selectedRow?.user.email && s.shift_date === selectedDayKey,
			)
		: undefined;
	const selectedDayAvail = selectedDayKey
		? selectedRow?.days[selectedDayKey]?.availability
		: undefined;
	const isInvalid = shiftEnd <= shiftStart;

	const openDialog = (row: EmployeeRow, day: Date) => {
		if (isBusy) return;
		const dayKey = format(day, "yyyy-MM-dd");
		const existing = assignedShifts.find(
			(s) => s.email === row.user.email && s.shift_date === dayKey,
		);
		const suggested = suggestedWindow(row.days[dayKey]?.availability, shiftSlots);
		// An absence-only day stores empty times, so fall back on those too.
		const start = existing?.start_time || suggested.start;
		const end = existing?.end_time || suggested.end;
		setHasWorkShift(existing ? existing.store_id != null : true);
		setAbsenceType(existing?.absence_type ?? null);
		setAbsenceHours(existing ? getShiftAbsenceHours(existing) : 0);
		setSelectedStoreId(existing?.store_id ?? row.user.store_id ?? stores[0]?.id ?? 0);
		setShiftStart(start);
		setShiftEnd(end);
		// Detect break from stored net hours vs gross hours, or auto-apply rule for new shifts
		if (existing && existing.store_id != null) {
			const gross = shiftHours(existing.start_time, existing.end_time);
			setHasBreak(Math.abs(gross - existing.hours - 0.5) < 0.01);
		} else {
			setHasBreak(shiftHasBreak(start, end));
		}
		if (otherStore && existing?.store_id === otherStore.id) {
			setOtherStoreName(existing.custom_store_name ?? "");
		} else {
			setOtherStoreName("");
		}
		setSelectedRow(row);
		setSelectedDay(day);
		setDialogOpen(true);
	};

	const handleSaveShift = () => {
		if (!selectedRow || !selectedDay) return;
		if (hasWorkShift && (isInvalid || !selectedStoreId)) return;
		if (!hasWorkShift && !absenceType) return;
		const email = selectedRow.user.email;
		const dayKey = format(selectedDay, "yyyy-MM-dd");

		const newShiftData = {
			store_id: hasWorkShift ? selectedStoreId : null,
			start_time: hasWorkShift ? shiftStart : "",
			end_time: hasWorkShift ? shiftEnd : "",
			hours: hasWorkShift ? shiftHours(shiftStart, shiftEnd) - (hasBreak ? 0.5 : 0) : 0,
			custom_store_name:
				hasWorkShift && otherStore && selectedStoreId === otherStore.id
					? otherStoreName.trim()
					: null,
			absence_type: absenceType,
			absence_hours: absenceType ? absenceHours : null,
		};

		setAssignedShifts((prev) => {
			const idx = prev.findIndex((s) => s.email === email && s.shift_date === dayKey);
			if (idx !== -1) {
				const next = [...prev];
				// Editing a generated shift by hand makes it a hybrid, not the model's own.
				const prevSource = next[idx].source;
				next[idx] = {
					...next[idx],
					...newShiftData,
					source: prevSource === "ai" || prevSource === "ai_edited" ? "ai_edited" : "manual",
				};
				return next;
			}
			const tempId = Math.min(...prev.map((s) => s.id), 0) - 1;
			return [
				...prev,
				{ id: tempId, email, shift_date: dayKey, ...newShiftData, source: "manual" as const },
			];
		});
		markUnsaved(currentWeekId);
		setDialogOpen(false);
	};

	const handleRemoveShift = () => {
		if (!selectedRow || !selectedDayKey) return;
		setAssignedShifts((prev) =>
			prev.filter((s) => !(s.email === selectedRow.user.email && s.shift_date === selectedDayKey)),
		);
		markUnsaved(currentWeekId);
		setDialogOpen(false);
	};

	/** Saves the week on screen. A published week stays visible, so saving it publishes. */
	const handleSaveSchedule = async (publish: boolean) => {
		setIsSaving(true);
		try {
			const nested: Record<string, Record<string, ShiftAssignment>> = {};
			weekShifts.forEach((s) => {
				if (!nested[s.email]) nested[s.email] = {};
				nested[s.email][s.shift_date] = {
					storeId: s.store_id,
					start: s.start_time,
					end: s.end_time,
					hours: s.hours,
					customStoreName: s.custom_store_name ?? undefined,
					absenceType: s.absence_type ?? undefined,
					absenceHours: s.absence_hours ?? undefined,
					source: s.source ?? "manual",
				};
			});
			const { publishedAt, changedPeople } = await saveWeekSchedule(
				currentWeekId,
				nested,
				publish,
			);
			setPublishedAt(currentWeekId, publishedAt);
			applySavedWeeks([currentWeekId], await getAllShifts());

			const people = `${changedPeople} ${changedPeople === 1 ? "person" : "people"}`;
			if (!publishedAt) {
				toast.success("Draft saved", { description: "Students can't see it yet." });
			} else if (isPublished) {
				toast.success("Changes published", {
					description:
						changedPeople > 0
							? `${people} with changed shifts will be notified, if they turned that on.`
							: "Nobody's coming shifts changed, so nobody is notified.",
				});
			} else {
				toast.success(`${currentWeek} published`, {
					description:
						changedPeople > 0
							? `${people} with shifts will be notified, if they turned that on.`
							: undefined,
				});
			}
		} catch {
			toast.error(
				publish
					? "Could not publish. Please try again."
					: "Could not save the draft. Please try again.",
			);
		} finally {
			setIsSaving(false);
			setPublishDialogOpen(false);
		}
	};

	const handleConfirmClear = async () => {
		const existingDbShifts = dbShifts.filter((s) => weekDayKeys.includes(s.shift_date) && s.id > 0);
		if (weekShifts.length === 0 && existingDbShifts.length === 0) {
			toast.info("No shifts to clear.");
			setClearDialogOpen(false);
			return;
		}
		setIsClearing(true);
		try {
			if (existingDbShifts.length > 0 || isPublished) await clearWeekSchedule(currentWeekId);
			setPublishedAt(currentWeekId, null);
			applySavedWeeks([currentWeekId], await getAllShifts());
			toast.success(`Cleared all shifts for ${currentWeek}`);
		} catch {
			toast.error("Could not clear shifts. Please try again.");
		} finally {
			setIsClearing(false);
			setClearDialogOpen(false);
		}
	};

	// ── Quick fill ─────────────────────────────────────────────────────────────

	const addFilledShifts = (added: Shift[], title: string, notes: string[]) => {
		const description = notes.length > 0 ? notes.join(" ") : undefined;
		if (added.length === 0) {
			toast.info(title, { id: QUICK_FILL_TOAST, description, duration: 10000, action: undefined });
			return;
		}
		setAssignedShifts((prev) => [...prev, ...added]);
		markUnsaved(currentWeekId);
		toast.success(title, {
			id: QUICK_FILL_TOAST,
			description,
			duration: 15000,
			action: {
				label: "Undo",
				// By identity: a filled shift edited since then is the manager's own.
				onClick: () => {
					const filled = new Set(added);
					setAssignedShifts((prev) => prev.filter((s) => !filled.has(s)));
				},
			},
		});
	};

	const handleFillRegularStaff = async () => {
		setIsFilling(true);
		try {
			const timetables = await getTimetablesForUsers([...fixEmails]);
			const { added, noTimetable, needsAttention } = fillFromTimetables({
				rows: employeeRows,
				stores,
				shifts: assignedShifts,
				weekDayKeys,
				timetables,
			});
			const notes: string[] = [];
			if (noTimetable.length > 0) {
				notes.push(`No timetable in User Management: ${noTimetable.join(", ")}.`);
			}
			if (needsAttention.length > 0) {
				notes.push(`Some days have no hours or store yet: ${needsAttention.join(", ")}.`);
			}
			addFilledShifts(
				added,
				added.length > 0
					? `Added ${plural(added.length)} for regular staff. Save when ready.`
					: "No regular staff shifts to add",
				notes,
			);
		} catch {
			toast.error("Could not load the timetables. Please try again.");
		} finally {
			setIsFilling(false);
		}
	};

	/** The Excel import saved some weeks: show them, with the people and weeks it added. */
	const handleExcelSaved = async (weekIds: string[]) => {
		const fresh = await loadPlanner();
		setWeeks(fresh.weeks.toSorted(byDate));
		setUsers(fresh.users);
		applySavedWeeks(weekIds, fresh.shifts);
		// Nothing is saved when it failed: stay on the same week.
		if (weekIds.length > 0) setCurrentWeekId(weekIds[0]);
	};

	const handleCopyLastWeek = () => {
		const { added, unavailable, found } = copyPreviousWeek({
			rows: employeeRows,
			stores,
			shifts: assignedShifts,
			weekDayKeys,
			previousDayKeys: weekDays.map((d) => format(addDays(d, -7), "yyyy-MM-dd")),
			slots: shiftSlots,
		});
		const notes: string[] = [];
		if (unavailable > 0) {
			notes.push(`${plural(unavailable)} left out: the student isn't available this week.`);
		}
		addFilledShifts(
			added,
			added.length > 0
				? `Copied ${plural(added.length)} from last week. Save when ready.`
				: found === 0
					? "Last week has no shifts to copy"
					: "Nothing new to copy from last week",
			notes,
		);
	};

	// ── Assistant ──────────────────────────────────────────────────────────────

	const handleApplySuggestion = () => {
		if (!suggestion) return;
		const before = plannedShifts;
		const applied = suggestion;
		setAssignedShifts((prev) => [
			...prev.filter((s) => !weekDayKeys.includes(s.shift_date)),
			...applied.shifts,
		]);
		markUnsaved(currentWeekId);
		setAssistant(null);
		toast.success(isPublished ? "Done. Publish the changes when ready." : "Done. Save when ready.", {
			id: QUICK_FILL_TOAST,
			description: undefined,
			duration: 15000,
			action: {
				label: "Undo",
				onClick: () => setAssignedShifts((prev) => undoProposal(prev, before, applied)),
			},
		});
	};

	/** Plans the week, or what is missing from it. The result is a suggestion like any other. */
	const handlePlanWeek = async (startOver: boolean, note: string) => {
		if (!weekObj) return;
		setIsGenerating(true);

		try {
			const timetables = await getTimetablesForUsers([...fixEmails]);

			const fixUsersData = users
				.filter((u) => u.role === "fix")
				.map((u) => ({
					email: u.email,
					name: u.nickname || u.first_name,
					store_id: u.store_id ?? null,
					contract_hours: u.contract_hours ?? null,
					timetable: timetables[u.email] ?? [],
				}));

			const studentAvailabilities = weekAvails
				.map((a) => {
					const u = users.find((u) => u.email === a.email);
					if (!u || u.role === "fix" || isPendingStudent(u)) return null;
					const days: Record<string, string> = {};
					weekDayKeys.forEach((key, i) => {
						days[key] = a[DAY_KEYS[i]];
					});
					return {
						email: u.email,
						name: u.nickname || u.first_name,
						days,
						desiredHours: a.hours,
					};
				})
				.filter((x): x is NonNullable<typeof x> => x !== null);

			const result = await generatePlanning({
				stores,
				fixUsers: fixUsersData,
				studentAvailabilities,
				weekDayKeys,
				managerNote: note,
				weekId: weekObj.id,
				planned: keptShifts(plannedShifts, startOver),
			});

			if (result.error) {
				toast.error(result.error);
				return;
			}

			setAssistant({
				weekId: weekObj.id,
				kind: "plan",
				planned: result.shifts,
				startOver,
				warnings: result.warnings ?? [],
			});
		} catch {
			toast.error("Could not plan the week. Please try again.");
		} finally {
			setIsGenerating(false);
			refreshAiUsage();
		}
	};

	// Examples with this week's own names, so each of them works as it is.
	const assistantExamples = (() => {
		const worked = plannedShifts.filter((s) => {
			const user = userByEmail.get(s.email);
			return s.store_id != null && user && !nameHint(user);
		});
		const first = worked.find((s) => !fixEmails.has(s.email)) ?? worked[0];
		if (!first) return ["Plan the whole week", "Who can still work on Saturday?"];
		const other = worked.find((s) => s.email !== first.email && s.shift_date !== first.shift_date);
		const store = stores.find((s) => s.id === first.store_id && !isOtherStore(s));
		return [
			`${nameOfEmail(first.email)} is sick on ${dayName(first.shift_date)}, find someone`,
			...(other ? [`Give ${nameOfEmail(other.email)} ${dayName(other.shift_date)} off`] : []),
			...(store ? [`Two more people at ${store.name} on Saturday`] : []),
			"Who can still work on Friday?",
			"Plan the rest of the week",
		];
	})();

	// ── Render ─────────────────────────────────────────────────────────────────

	return (
		<div className="flex flex-col gap-6 w-full max-w-[1800px] mx-auto pb-12 px-4 sm:px-6">
			{/* Page header */}
			<div>
				<h1 className="text-2xl font-bold tracking-tight md:text-3xl">Planner</h1>
				<p className="text-muted-foreground text-sm mt-0.5">
					Build and manage weekly staff schedules
				</p>
			</div>

			{/* Toolbar */}
			<div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 sm:p-4 rounded-xl border bg-card shadow-sm">
				{isLoading ? (
					<div className="flex items-center gap-2 text-sm text-muted-foreground">
						<RefreshCw className="h-4 w-4 animate-spin" />
						Loading…
					</div>
				) : weeks.length > 0 ? (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="outline" className="min-w-40 justify-between gap-2">
								{currentWeek !== "null" ? currentWeek : "Select a week…"}
								<ChevronDown className="h-3.5 w-3.5 opacity-50 shrink-0" />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent className="w-56" align="start">
							<DropdownMenuGroup>
								<DropdownMenuLabel>Available weeks</DropdownMenuLabel>
								<DropdownMenuRadioGroup value={currentWeekId} onValueChange={setCurrentWeekId}>
									{weeks.map((w) => (
										<DropdownMenuRadioItem key={w.id} value={w.id}>
											{weekLabelWithYear(w)}
											{unsavedWeekIds.includes(w.id) ? (
												<span className="ml-auto text-xs text-amber-600 dark:text-amber-400">
													Unsaved
												</span>
											) : (
												<span className="ml-auto text-xs text-muted-foreground">
													{relativeWeekLabel(w)}
												</span>
											)}
										</DropdownMenuRadioItem>
									))}
								</DropdownMenuRadioGroup>
							</DropdownMenuGroup>
						</DropdownMenuContent>
					</DropdownMenu>
				) : (
					<p className="text-sm text-muted-foreground">No weeks configured</p>
				)}

				<div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
					{currentWeek !== "null" && !hasSuggestion && (
						<span className="text-xs text-muted-foreground hidden sm:block">
							{weekShifts.length} shift{weekShifts.length !== 1 ? "s" : ""} planned
						</span>
					)}
					{weekObj && (weekHasDbShifts || isPublished) && (
						<span
							className={cn(
								"whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
								isPublished
									? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
									: "bg-muted text-muted-foreground",
							)}
						>
							{isPublished ? "Published" : "Draft"}
						</span>
					)}
					{(isDirty || otherUnsavedWeeks.length > 0) && (
						<span className="text-xs font-medium text-amber-600 dark:text-amber-400">
							{isDirty
								? "Unsaved changes"
								: `Unsaved: ${otherUnsavedWeeks.map((w) => w.week_label).join(", ")}`}
						</span>
					)}
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="outline" size="sm" disabled={currentWeek === "null" || isBusy}>
								<Wand2 className="h-3.5 w-3.5 mr-1.5" />
								{isFilling ? "Filling…" : "Quick fill"}
								<ChevronDown className="h-3.5 w-3.5 ml-1 opacity-50" />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent className="w-72" align="end">
							<DropdownMenuItem onSelect={() => setExcelDialogOpen(true)} className="items-start gap-3">
								<FileSpreadsheet className="mt-0.5 h-4 w-4" />
								<div>
									<p className="font-medium">Copy from Excel…</p>
									<p className="text-xs text-muted-foreground">Take over weeks you already planned</p>
								</div>
							</DropdownMenuItem>
							<DropdownMenuSeparator />
							<DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
								Only fills empty days. Nothing is saved yet.
							</DropdownMenuLabel>
							<DropdownMenuItem onSelect={handleFillRegularStaff} className="items-start gap-3">
								<Users className="mt-0.5 h-4 w-4" />
								<div>
									<p className="font-medium">Regular staff</p>
									<p className="text-xs text-muted-foreground">From their weekly timetables</p>
								</div>
							</DropdownMenuItem>
							<DropdownMenuItem onSelect={handleCopyLastWeek} className="items-start gap-3">
								<CopyPlus className="mt-0.5 h-4 w-4" />
								<div>
									<p className="font-medium">Copy last week</p>
									<p className="text-xs text-muted-foreground">
										Students only where they&apos;re available
									</p>
								</div>
							</DropdownMenuItem>
							<DropdownMenuSeparator />
							<DropdownMenuItem
								onSelect={() => setSlotsDialogOpen(true)}
								className="items-start gap-3"
							>
								<Clock className="mt-0.5 h-4 w-4" />
								<div>
									<p className="font-medium">Shift times…</p>
									<p className="text-xs text-muted-foreground">
										Choose the hours for morning, afternoon and whole day
									</p>
								</div>
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
					<Button
						variant="outline"
						size="sm"
						onClick={handleCopyLink}
						disabled={currentWeek === "null"}
						title="Copy shareable link"
					>
						{linkCopied ? (
							<>
								<Check className="h-3.5 w-3.5 mr-1.5 text-emerald-500" />
								Copied!
							</>
						) : (
							<>
								<Share2 className="h-3.5 w-3.5 mr-1.5" />
								Share
							</>
						)}
					</Button>
					<Button
						variant={showColours ? "secondary" : "outline"}
						size="sm"
						onClick={() => setColorMode((v) => !v)}
						disabled={weekShifts.length === 0}
						title="Toggle store colours"
						aria-label="Colours"
					>
						<Palette className="h-3.5 w-3.5 2xl:mr-1.5" />
						<span className="hidden 2xl:inline">Colours</span>
					</Button>
					<Button
						variant="outline"
						size="sm"
						onClick={() =>
							exportWeekToExcel({
								// Sheet and file name: "Week 26 2026" (Excel sheet names can't hold every symbol).
								currentWeek: weekObj ? `${weekObj.week_label} ${weekObj.year}` : currentWeek,
								weekDays,
								employeeRows,
								stores,
								weekShifts,
							})
						}
						disabled={weekShifts.length === 0 || currentWeek === "null" || hasSuggestion}
						title="Export to Excel"
						aria-label="Export Excel"
					>
						<FileSpreadsheet className="h-3.5 w-3.5 2xl:mr-1.5" />
						<span className="hidden 2xl:inline">Export Excel</span>
					</Button>
					<Button
						variant="outline"
						size="sm"
						onClick={() => setClearDialogOpen(true)}
						title="Clear week"
						aria-label="Clear week"
						disabled={
							(weekShifts.length === 0 && !weekHasDbShifts) || currentWeek === "null" || isBusy
						}
					>
						<Trash2 className="h-3.5 w-3.5 2xl:mr-1.5" />
						<span className="hidden 2xl:inline">Clear week</span>
					</Button>
					{!isPublished && (
						<Button
							variant="outline"
							size="sm"
							onClick={() => handleSaveSchedule(false)}
							disabled={!isDirty || currentWeek === "null" || isBusy}
						>
							<Save className="h-3.5 w-3.5 mr-1.5" />
							{isSaving && !publishDialogOpen ? "Saving…" : "Save draft"}
						</Button>
					)}
					<Button
						size="sm"
						onClick={() => (isPublished ? handleSaveSchedule(true) : setPublishDialogOpen(true))}
						disabled={
							(isPublished ? !isDirty : weekShifts.length === 0) ||
							currentWeek === "null" ||
							isBusy
						}
					>
						<Send className="h-3.5 w-3.5 mr-1.5" />
						{!isPublished ? "Publish" : isSaving ? "Publishing…" : "Publish changes"}
					</Button>
				</div>
			</div>

			{currentWeek !== "null" && !isLoading && (
				<PlannerAssistant
					key={currentWeekId}
					weekId={currentWeekId}
					weekDayKeys={weekDayKeys}
					people={employeeRows.map(({ user }) => ({
						email: user.email,
						// Two people with the same name: their full name or store tells them apart.
						name: nameHint(user)
							? [nameOf(user), user.first_name, stores.find((s) => s.id === user.store_id)?.name]
									.filter(Boolean)
									.join(", ")
							: nameOf(user),
						employee: user.role !== "student",
					}))}
					stores={stores.filter((s) => !isOtherStore(s)).map(({ id, name }) => ({ id, name }))}
					examples={assistantExamples}
					disabled={isWorking}
					isPlanning={isGenerating}
					suggestion={
						suggestion && { lines: suggestion.lines, changes: suggestion.changed.size }
					}
					nameOf={nameOfEmail}
					dayName={dayName}
					formatHours={fmt}
					hoursThisWeek={assignedHours}
					onRequests={(requests) =>
						setAssistant({ weekId: currentWeekId, kind: "requests", requests, picks: {} })
					}
					usage={aiUsage}
					onAsked={refreshAiUsage}
					onPlan={handlePlanWeek}
					onPick={(key, email) =>
						setAssistant((prev) =>
							prev?.kind === "requests"
								? { ...prev, picks: { ...prev.picks, [key]: email } }
								: prev,
						)
					}
					onApply={handleApplySuggestion}
					onClose={() => setAssistant(null)}
				/>
			)}

			{/* Empty state */}
			{currentWeek === "null" && !isLoading && (
				<div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
					<div className="h-14 w-14 rounded-2xl bg-muted flex items-center justify-center">
						<CalendarPlus className="h-7 w-7 text-muted-foreground" />
					</div>
					<div>
						<p className="font-semibold text-foreground">No week selected</p>
						<p className="text-sm text-muted-foreground mt-1">
							Choose a week from the dropdown above to start building the schedule.
						</p>
					</div>
				</div>
			)}

			{/* A week without shifts may already be planned in the manager's own Excel */}
			{currentWeek !== "null" && !isLoading && weekShifts.length === 0 && (
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
					<p className="text-sm">Already planned this week in Excel? Copy it instead of typing it again.</p>
					<Button
						variant="outline"
						size="sm"
						onClick={() => setExcelDialogOpen(true)}
						disabled={isBusy}
					>
						<FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
						Copy from Excel
					</Button>
				</div>
			)}

			{/* Planning table */}
			{currentWeek !== "null" && weekDays.length > 0 && (
				<div className="@container">
				<div className="flex flex-col gap-4 @5xl:flex-row @5xl:items-start">
				{/* Week summary: beside the planner when there is room, otherwise above it */}
				<div className="grid items-start gap-4 @3xl:grid-cols-2 @5xl:sticky @5xl:top-4 @5xl:order-last @5xl:max-h-[calc(100vh-2rem)] @5xl:w-64 @5xl:shrink-0 @5xl:grid-cols-1 @5xl:overflow-y-auto [scrollbar-width:thin]">
				<section
					aria-labelledby="coverage-title"
					className="rounded-xl border bg-card shadow-sm overflow-hidden"
				>
					<div className="flex items-baseline justify-between gap-2 px-3 py-3 border-b bg-muted/30">
						<h2 id="coverage-title" className="font-semibold text-sm">
							Staff per store
						</h2>
						{gapCount > 0 && (
							<span
								className="text-xs font-medium text-rose-700 dark:text-rose-300"
								title="Store days with nobody planned"
							>
								{gapCount} {gapCount === 1 ? "gap" : "gaps"}
							</span>
						)}
					</div>
					<table className="w-full table-fixed text-xs">
						<thead>
							<tr className="text-muted-foreground">
								<th className="w-24 @md:w-40 @5xl:w-[6.5rem]">
									<span className="sr-only">Store</span>
								</th>
								{weekDays.map((day) => (
									<th
										key={day.toISOString()}
										scope="col"
										className="py-1.5 font-medium"
										title={format(day, "EEEE d MMM")}
									>
										{format(day, "EEEEE")}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{coverageRows.map(({ store, isOther, counts }) => {
								const color = showColours && !isOther ? getStoreColor(store.id) : null;
								return (
									<tr key={store.id} className="border-t">
										<th
											scope="row"
											className="truncate py-1.5 pl-3 pr-1 text-left font-medium"
											style={color ? { backgroundColor: color.bg, color: color.text } : undefined}
											title={store.name}
										>
											{store.name}
										</th>
										{counts.map((count, i) => {
											const isGap = count === 0 && !isOther;
											return (
												<td
													key={weekDayKeys[i]}
													className={cn(
														"py-1.5 text-center tabular-nums",
														isGap &&
															"bg-rose-100 font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-200",
													)}
													title={`${store.name}, ${format(weekDays[i], "EEEE d MMM")}: ${count === 0 ? "nobody" : count} planned`}
												>
													{count}
												</td>
											);
										})}
									</tr>
								);
							})}
						</tbody>
					</table>
				</section>

				<section
					aria-labelledby="hours-title"
					className="rounded-xl border bg-card shadow-sm overflow-hidden"
				>
					<h2
						id="hours-title"
						className="px-3 py-3 border-b bg-muted/30 font-semibold text-sm"
					>
						Hours per week
					</h2>
					<table className="w-full table-fixed text-xs">
						<thead>
							<tr className="text-muted-foreground">
								<th className="w-24 @md:w-40 @3xl:w-32 @5xl:w-[5.5rem]">
									<span className="sr-only">Store</span>
								</th>
								<th scope="col" className="py-1.5 text-right font-medium" title="Permanent staff">
									Neuhaus
								</th>
								<th scope="col" className="py-1.5 text-right font-medium" title="Everyone else">
									Interim
								</th>
								<th scope="col" className="py-1.5 pr-3 text-right font-medium @5xl:w-16">
									Total
								</th>
							</tr>
						</thead>
						<tbody>
							{hoursRows.map(({ store, isOther, neuhaus, interim, total, absent }) => {
								const color = showColours && !isOther ? getStoreColor(store.id) : null;
								return (
									<tr key={store.id} className="border-t">
										<th
											scope="row"
											className="py-1.5 pl-3 pr-1 text-left font-medium"
											style={color ? { backgroundColor: color.bg, color: color.text } : undefined}
											title={store.name}
										>
											<span className="block truncate">{store.name}</span>
											{absent > 0 && (
												<span
													className={cn(
														"block whitespace-nowrap font-normal",
														!color && "text-amber-700 dark:text-amber-400",
													)}
												>
													{fmt(absent)} absent
												</span>
											)}
										</th>
										{[neuhaus, interim, total].map((h, i) => (
											<td
												key={i}
												className={cn(
													"py-1.5 text-right tabular-nums",
													i === 2 && "pr-3 font-semibold",
													h === 0 && "font-normal text-muted-foreground",
												)}
											>
												{h > 0 ? fmt(h) : "–"}
											</td>
										))}
									</tr>
								);
							})}
						</tbody>
						<tfoot>
							<tr className="border-t bg-muted/30 font-semibold">
								<th scope="row" className="py-2 pl-3 pr-1 text-left font-semibold">
									All stores
									{weekHours.absent > 0 && (
										<span className="block whitespace-nowrap font-normal text-amber-700 dark:text-amber-400">
											{fmt(weekHours.absent)} absent
										</span>
									)}
								</th>
								<td className="py-2 text-right tabular-nums">{fmt(weekHours.neuhaus) || "–"}</td>
								<td className="py-2 text-right tabular-nums">{fmt(weekHours.interim) || "–"}</td>
								<td className="py-2 pr-3 text-right tabular-nums">{fmt(weekHours.total) || "–"}</td>
							</tr>
						</tfoot>
					</table>
				</section>
				</div>

				<div className="min-w-0 flex-1 rounded-xl border bg-card shadow-sm overflow-hidden">
					{/* Table caption */}
					<div className="flex items-center justify-between px-4 py-3 border-b bg-muted/30">
						<h2 className="font-semibold text-sm">{currentWeek}</h2>
						<span className="text-xs text-muted-foreground">{employeeRows.length} employees</span>
					</div>

					<div className="overflow-auto max-h-[max(20rem,calc(100vh-320px))] @5xl:max-h-[calc(100vh-140px)]">
						<table className="w-full border-collapse text-xs min-w-[900px]">
							{/* ── Column group widths ── */}
							<colgroup>
								<col className="w-44" />
								{weekDays.map((d) => (
									<col key={d.toISOString()} className="w-28" />
								))}
								{stores.map((s) => (
									<col key={s.id} className="w-16" />
								))}
								<col className="w-16" />
								<col className="w-16" />
							</colgroup>

							{/* Collapsed borders don't move with sticky cells, so these lines are shadows. */}
							<thead className="[&_th]:shadow-[inset_-1px_-1px_0_var(--border)]">
								<tr>
									{/* Employee header */}
									<th className="sticky left-0 top-0 z-40 bg-card text-left px-3 py-2.5 font-semibold text-xs uppercase tracking-widest text-muted-foreground">
										Employee
									</th>
									{/* Day headers */}
									{weekDays.map((day) => (
										<th
											key={day.toISOString()}
											className="sticky top-0 z-20 bg-card px-2 py-2.5 text-center font-semibold"
										>
											<div className="text-foreground text-xs">
												{format(day, "EEE").toUpperCase()}
											</div>
											<div className="text-muted-foreground font-normal text-xs mt-0.5">
												{format(day, "d MMM")}
											</div>
										</th>
									))}
									{/* Store headers */}
									{stores.map((store) => {
										const color = getStoreColor(store.id);
										return (
											<th
												key={store.id}
												className="sticky top-0 z-20 bg-card px-1 py-2.5 text-center font-semibold text-xs uppercase tracking-wide text-muted-foreground"
												title={store.name}
											>
												<div className="flex flex-col items-center gap-1">
													{showColours && color && (
														<span
															className="h-3.5 w-3.5 rounded-full block shrink-0"
															style={{
																backgroundColor: color.bg,
																border: `2px solid ${color.text}`,
															}}
														/>
													)}
													<span className="truncate block max-w-14 mx-auto">
														{store.name.length > 7 ? store.name.slice(0, 6) + "…" : store.name}
													</span>
												</div>
											</th>
										);
									})}
									{/* ABSENT */}
									<th className="sticky top-0 z-20 bg-card px-1 py-2.5 text-center font-semibold text-xs uppercase tracking-wide text-amber-600 dark:text-amber-400">
										Absent
									</th>
									{/* TOTAL */}
									<th className="sticky top-0 z-20 bg-card px-1 py-2.5 text-center font-semibold text-xs uppercase tracking-wide text-muted-foreground">
										Total
									</th>
								</tr>
							</thead>

							<tbody>
								{employeeRows.length === 0 ? (
									<tr>
										<td
											colSpan={1 + 7 + stores.length + 2}
											className="py-14 text-center text-muted-foreground text-sm"
										>
											No employees or availability data for this week
										</td>
									</tr>
								) : (
									<>
										{employeeRows.map((entry, idx) => {
											const assigned = assignedHours(entry.user.email);
											const absentHours = absenceShiftHours(entry.user.email);
											const target = entry.targetHours;
											const isOver = target != null && assigned > target;
											const isMatch = target != null && assigned === target && assigned > 0;
											const displayName = nameOf(entry.user);
											const hint = nameHint(entry.user);
											const rowBg = idx % 2 === 0 ? "bg-card" : "bg-muted/[0.03]";

											return (
												<tr
													key={entry.user.email}
													className={cn(
														"group border-b transition-colors hover:bg-muted/10",
														rowBg,
														entry.user.role !== "student" && "border-l-2 border-l-purple-400/50",
														entry.hasAvailability === false &&
															!emailsWithShift.has(entry.user.email) &&
															"opacity-50",
													)}
												>
													{/* Employee name */}
													<td className="sticky left-0 z-20 bg-card border-r px-3 py-2">
														<div className="flex items-center gap-2">
															<Avatar className="h-7 w-7 shrink-0 border">
																<AvatarImage
																	src={entry.user.image || undefined}
																	alt={displayName}
																/>
																<AvatarFallback className="text-xs font-bold bg-primary/5 text-primary">
																	{getInitials(displayName)}
																</AvatarFallback>
															</Avatar>
															<div className="min-w-0">
																<p className="font-semibold truncate text-xs leading-tight">
																	{displayName}
																</p>
																{hint && (
																	<p
																		className="max-w-28 truncate leading-tight text-muted-foreground"
																		title={hint}
																	>
																		{hint}
																	</p>
																)}
																<p
																	className={cn(
																		"whitespace-nowrap text-xs leading-tight font-medium mt-0.5",
																		isMatch
																			? "text-emerald-600 dark:text-emerald-400"
																			: isOver
																				? "text-amber-600 dark:text-amber-400"
																				: "text-muted-foreground",
																	)}
																>
																	{assigned > 0
																		? `${fmt(assigned)} ${target != null ? `of ${fmt(target)}` : "planned"}`
																		: target != null
																			? `0h of ${fmt(target) || "0h"}`
																			: "No target"}
																</p>
																{entry.hasAvailability === false && (
																	<span className="block whitespace-nowrap text-xs font-medium leading-tight text-rose-700 dark:text-rose-300 mt-0.5">
																		No availability
																	</span>
																)}
															</div>
														</div>
													</td>

													{/* Day cells */}
													{weekDays.map((day) => {
														const dayKey = format(day, "yyyy-MM-dd");
														const dayInfo = entry.days[dayKey];
														const avail = dayInfo?.availability;
														const availStyle = avail ? AVAILABILITY_STYLES[avail] : null;
														const isUnavailable = !avail || avail === "not_available";
														const isFix = entry.user.role !== "student";
														const shift = weekShifts.find(
															(s) => s.email === entry.user.email && s.shift_date === dayKey,
														);
														const isChanged = suggestion?.changed.has(
															slotKey(entry.user.email, dayKey),
														);
														const oldShift = isChanged
															? plannedShifts.find(
																	(s) =>
																		s.email === entry.user.email &&
																		s.shift_date === dayKey &&
																		s.store_id != null,
																)
															: undefined;
														const shiftStore = shift
															? stores.find((s) => s.id === shift.store_id)
															: undefined;
														const shiftColor =
															shift && showColours && shift.store_id
																? getStoreColor(shift.store_id)
																: null;

														return (
															<td
																key={dayKey}
																onClick={() => openDialog(entry, day)}
																className={cn(
																	"relative border-r cursor-pointer transition-colors h-[60px] text-center align-middle p-0",
																	!shiftColor &&
																		isUnavailable &&
																		!isFix &&
																		!shift &&
																		"bg-muted/20 hover:bg-muted/30",
																	!shiftColor &&
																		!shift &&
																		!(isUnavailable && !isFix) &&
																		"hover:bg-primary/5",
																	!shiftColor && shift && "hover:bg-primary/[0.07]",
																	isChanged && "outline-2 -outline-offset-2 outline-primary",
																)}
																style={shiftColor ? { backgroundColor: shiftColor.bg } : undefined}
															>
																{/* Hatch for unavailable */}
																{isUnavailable && !isFix && !shift && (
																	<div className="absolute inset-0 pointer-events-none opacity-[0.07] bg-[repeating-linear-gradient(45deg,#888_0,#888_1px,transparent_0,transparent_50%)] bg-size-[8px_8px]" />
																)}

																{oldShift && (
																	<p className="relative z-10 whitespace-nowrap pt-1 text-xs leading-none tabular-nums text-muted-foreground line-through">
																		{oldShift.start_time}–{oldShift.end_time}
																	</p>
																)}
																{shift ? (
																	<div
																		className={cn(
																			"relative z-10 flex flex-col items-center justify-center gap-0.5 px-1",
																			oldShift ? "py-1" : "h-full",
																		)}
																	>
																		{shift.store_id != null && (
																			<>
																				<span
																					className="whitespace-nowrap font-bold text-xs leading-none tabular-nums"
																					style={
																						shiftColor ? { color: shiftColor.text } : undefined
																					}
																				>
																					{shift.start_time}–{shift.end_time}
																				</span>
																				<span
																					className="text-xs leading-none text-muted-foreground"
																					style={shiftColor ? { color: shiftColor.sub } : undefined}
																				>
																					{fmt(shift.hours)}
																				</span>
																				{shiftStore && (
																					<span
																						className="truncate text-xs font-semibold leading-tight text-muted-foreground @5xl:max-w-[84px] @7xl:max-w-none"
																						title={shift.custom_store_name || shiftStore.name}
																						style={
																							shiftColor ? { color: shiftColor.sub } : undefined
																						}
																					>
																						{otherStore && shift.store_id === otherStore.id
																							? shift.custom_store_name || shiftStore.name
																							: shiftStore.name}
																					</span>
																				)}
																			</>
																		)}
																		{shift.absence_type && (
																			<span
																				className={cn(
																					"text-xs font-bold uppercase tracking-wide px-1 py-0.5 rounded",
																					shift.store_id != null && "mt-0.5",
																					ABSENCES[shift.absence_type].badge,
																				)}
																			>
																				{ABSENCES[shift.absence_type].short}
																				{getShiftAbsenceHours(shift) > 0 &&
																					` ${fmt(getShiftAbsenceHours(shift))}`}
																			</span>
																		)}
																	</div>
																) : (
																	<div
																		className={cn(
																			"relative z-10 flex flex-col items-center justify-center gap-0.5",
																			oldShift ? "py-1" : "h-full",
																		)}
																	>
																		{availStyle && !isUnavailable && (
																			<span
																				className={cn(
																					"text-xs font-semibold",
																					availStyle.color,
																				)}
																			>
																				{availStyle.short}
																			</span>
																		)}
																		<div className="opacity-0 group-hover:opacity-60 transition-opacity">
																			<CalendarPlus className="h-3 w-3 text-muted-foreground" />
																		</div>
																	</div>
																)}
															</td>
														);
													})}

													{/* Store hour columns */}
													{stores.map((store) => {
														const h = storeHours(entry.user.email, store.id);
														return (
															<td key={store.id} className="border-r px-1 py-2 text-center">
																{h > 0 ? (
																	<span className="text-xs font-semibold text-foreground">
																		{fmt(h)}
																	</span>
																) : (
																	<span className="text-muted-foreground/30 text-xs">—</span>
																)}
															</td>
														);
													})}

													{/* Absent */}
													<td className="border-r px-1 py-2 text-center">
														{absentHours > 0 ? (
															<span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
																{fmt(absentHours)}
															</span>
														) : (
															<span className="text-muted-foreground/30 text-xs">—</span>
														)}
													</td>

													{/* Total */}
													<td className="px-1 py-2 text-center">
														{assigned + absentHours > 0 ? (
															<span className="text-xs font-semibold text-foreground">
																{fmt(assigned + absentHours)}
															</span>
														) : (
															<span className="text-muted-foreground/30 text-xs">—</span>
														)}
													</td>
												</tr>
											);
										})}

									</>
								)}
							</tbody>
						</table>
					</div>
				</div>
				</div>
				</div>
			)}

			{/* ── Shift dialog ─────────────────────────────────────────────── */}
			<Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
				<DialogContent className="max-w-sm">
					<DialogHeader>
						<DialogTitle className="text-base leading-snug">
							{selectedRow?.user.nickname || selectedRow?.user.first_name}
							<span className="text-muted-foreground font-normal ml-1 text-sm">
								· {selectedDay ? format(selectedDay, "EEE d MMM") : ""}
							</span>
						</DialogTitle>
						<DialogDescription>
							{existingShift
								? "Edit or remove the assigned slot."
								: "Assign a shift or mark an absence."}
						</DialogDescription>
					</DialogHeader>

					{/* Work shift toggle */}
					<div className="flex items-center justify-between rounded-lg border px-3 py-2">
						<span className="text-sm font-medium">Work shift</span>
						<button
							type="button"
							onClick={() => setHasWorkShift((v) => !v)}
							className={cn(
								"text-xs font-semibold px-3 py-1 rounded-full transition-colors",
								hasWorkShift
									? "bg-primary text-primary-foreground"
									: "bg-muted text-muted-foreground hover:bg-muted/80",
							)}
						>
							{hasWorkShift ? "On" : "Off"}
						</button>
					</div>

					{/* Absence */}
					<div className="flex rounded-lg border overflow-hidden text-xs font-medium">
						{(
							[
								{ value: null, label: "None", activeClass: "bg-foreground text-background" },
								...ABSENCE_TYPES.map((value) => ({
									value,
									label: ABSENCES[value].label,
									activeClass: ABSENCES[value].button,
								})),
							] as Array<{ value: AbsenceType | null; label: string; activeClass: string }>
						).map(({ value, label, activeClass }) => (
							<button
								key={label}
								type="button"
								onClick={() => setAbsenceType(value)}
								className={cn(
									"flex-1 py-1.5 transition-colors border-r last:border-r-0",
									absenceType === value
										? activeClass
										: "bg-muted/40 text-muted-foreground hover:bg-muted",
								)}
							>
								{label}
							</button>
						))}
					</div>

					{/* Availability badge (students only) */}
					{selectedDayAvail && hasWorkShift && (
						<div>
							{(() => {
								const style = AVAILABILITY_STYLES[selectedDayAvail];
								return (
									<span className="inline-flex items-center gap-1.5 text-xs font-medium rounded-full px-2.5 py-1 border bg-muted">
										<span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
										{style.label}
									</span>
								);
							})()}
						</div>
					)}

					{hasWorkShift && (
						<div className="space-y-3 pt-1">
							{/* Store */}
							<div className="space-y-1.5">
								<label className="text-xs font-medium text-muted-foreground">Store</label>
								<Select
									value={selectedStoreId.toString()}
									onValueChange={(v) => setSelectedStoreId(Number(v))}
								>
									<SelectTrigger className="w-full">
										<SelectValue placeholder="Choose store" />
									</SelectTrigger>
									<SelectContent>
										{stores.map((s) => (
											<SelectItem key={s.id} value={s.id.toString()}>
												{s.name}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								{otherStore && selectedStoreId === otherStore.id && (
									<div className="animate-in fade-in-0 slide-in-from-top-2 duration-200">
										<Input
											placeholder="Which store? (optional)"
											value={otherStoreName}
											onChange={(e) => setOtherStoreName(e.target.value)}
											autoFocus
										/>
									</div>
								)}
							</div>

							{/* Times */}
							<div className="grid grid-cols-2 gap-3">
								<div className="space-y-1.5">
									<label className="text-xs font-medium text-muted-foreground">Start</label>
									<Select value={shiftStart} onValueChange={setShiftStart}>
										<SelectTrigger className="w-full">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{timeOptionsWith(shiftStart).map((t) => (
												<SelectItem key={`s-${t}`} value={t}>
													{t}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-1.5">
									<label className="text-xs font-medium text-muted-foreground">End</label>
									<Select value={shiftEnd} onValueChange={setShiftEnd}>
										<SelectTrigger className="w-full">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{timeOptionsWith(shiftEnd).map((t) => (
												<SelectItem key={`e-${t}`} value={t}>
													{t}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
							</div>

							{/* Break checkbox */}
							<label className="flex items-center gap-2.5 cursor-pointer select-none">
								<Checkbox checked={hasBreak} onCheckedChange={(v) => setHasBreak(v === true)} />
								<span className="text-sm">30 min break</span>
								{shiftHours(shiftStart, shiftEnd) >= 6 && !hasBreak && (
									<span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
										(≥ 6h — break recommended)
									</span>
								)}
							</label>

							{isInvalid ? (
								<p className="text-xs text-destructive">End time must be after start time.</p>
							) : shiftStart && shiftEnd ? (
								(() => {
									const gross = shiftHours(shiftStart, shiftEnd);
									const net = gross - (hasBreak ? 0.5 : 0);
									return (
										<p className="text-xs text-muted-foreground">
											<span className="font-semibold text-foreground">{fmt(net)}</span>
											{" worked"}
											{hasBreak && <span className="ml-1 opacity-60">({fmt(gross)} − 30 min)</span>}
										</p>
									);
								})()
							) : null}
						</div>
					)}

					{absenceType && (
						<div className="space-y-3 py-1">
							<p className="text-sm text-muted-foreground text-center">
								Also mark{" "}
								<span className="font-semibold text-foreground">
									{ABSENCES[absenceType].label}
								</span>{" "}
								for this day.
							</p>
							<div className="space-y-1.5">
								<label className="text-xs font-medium text-muted-foreground">
									Hours (optional)
								</label>
								<Input
									type="number"
									min={0}
									max={24}
									step={0.5}
									value={absenceHours || ""}
									placeholder="0"
									onChange={(e) => setAbsenceHours(parseFloat(e.target.value) || 0)}
								/>
							</div>
						</div>
					)}

					<DialogFooter className="gap-2">
						{existingShift && (
							<Button
								variant="ghost"
								size="sm"
								onClick={handleRemoveShift}
								className="text-destructive hover:text-destructive mr-auto"
							>
								<X className="h-3.5 w-3.5 mr-1" />
								Remove
							</Button>
						)}
						<Button variant="outline" size="sm" onClick={() => setDialogOpen(false)}>
							Cancel
						</Button>
						<Button
							size="sm"
							onClick={handleSaveShift}
							disabled={
								(hasWorkShift && (isInvalid || !selectedStoreId)) || (!hasWorkShift && !absenceType)
							}
						>
							{existingShift ? "Update" : "Assign"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{/* ── Shift times dialog ─────────────────────────────────────────── */}
			{slotsDialogOpen && (
				<ShiftSlotsDialog
					slots={shiftSlots}
					timeOptions={SHIFT_TIME_OPTIONS}
					onSaved={setShiftSlots}
					onClose={() => setSlotsDialogOpen(false)}
				/>
			)}

			{/* ── Copy from Excel ────────────────────────────────────────────── */}
			{excelDialogOpen && (
				<ExcelImportDialog
					stores={stores}
					users={users}
					weeks={weeks}
					shifts={assignedShifts}
					currentWeekId={currentWeekId}
					onSaved={handleExcelSaved}
					onClose={() => setExcelDialogOpen(false)}
				/>
			)}

			{/* ── Publish confirmation dialog ───────────────────────────────── */}
			<Dialog
				open={publishDialogOpen}
				onOpenChange={(open) => !isSaving && setPublishDialogOpen(open)}
			>
				<DialogContent className="max-w-sm">
					<DialogHeader>
						<DialogTitle>Publish {currentWeek}?</DialogTitle>
						<DialogDescription>
							Everyone on the team can see the week, and people with a shift get a notification
							if they turned that on. You can still change it afterwards.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button
							variant="outline"
							size="sm"
							onClick={() => setPublishDialogOpen(false)}
							disabled={isSaving}
						>
							Cancel
						</Button>
						<Button size="sm" onClick={() => handleSaveSchedule(true)} disabled={isSaving}>
							{isSaving ? "Publishing…" : "Publish"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{/* ── Clear confirmation dialog ─────────────────────────────────── */}
			<Dialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
				<DialogContent className="max-w-sm">
					<DialogHeader>
						<DialogTitle>Clear all shifts?</DialogTitle>
						<DialogDescription>
							This will permanently delete all{" "}
							<strong>
								{weekShifts.length} shift{weekShifts.length !== 1 ? "s" : ""}
							</strong>{" "}
							for <strong>{currentWeek}</strong>. This cannot be undone.
							{isPublished &&
								" Students can see this week now. It becomes a draft again, and everyone with a coming shift is notified, if they turned that on."}
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" size="sm" onClick={() => setClearDialogOpen(false)}>
							Cancel
						</Button>
						<Button
							variant="destructive"
							size="sm"
							onClick={handleConfirmClear}
							disabled={isClearing}
						>
							{isClearing ? "Clearing…" : "Clear all"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

		</div>
	);
}
