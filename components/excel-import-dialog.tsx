"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { toast } from "sonner";
import {
	getExcelMemory,
	prepareExcelImport,
	readExcelLink,
	type ExcelMemory,
} from "@/action/excel-import";
import { saveWeekSchedule } from "@/action/supabase";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { ABSENCES, ABSENCE_TYPES } from "@/lib/absences";
import { SHIFT_TIME_OPTIONS } from "@/lib/shift-times";
import {
	buildWeek,
	findUnclear,
	MAX_EXCEL_BYTES,
	niceName,
	storeForPlace,
	peopleNamed,
	readExcelFile,
	type DayChoice,
	type ExcelCell,
	type ExcelRow,
	type ExcelWeek,
	type ImportChoices,
} from "@/lib/excel-import";
import { hasAccount, isOtherStore } from "@/help_functions";
import { cn } from "@/lib/utils";
import type { AbsenceType, Shift, Store, User, Week } from "@/types";

type Step = "excel" | "names" | "unclear" | "check";
const STEP_LABELS: Record<Step, string> = {
	excel: "Excel",
	names: "Names",
	unclear: "Unclear shifts",
	check: "Check",
};
const STEPS = Object.keys(STEP_LABELS) as Step[];

const nameOf = (u: User) => u.nickname || u.first_name;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const weekName = (week: ExcelWeek) => `Week ${Number(week.id.split("-")[1])}`;
const list = (items: string[]) => new Intl.ListFormat("en-GB").format(items);
const datesOf = (week: ExcelWeek) => {
	const monday = parseISO(week.monday);
	return `${format(monday, "d MMM")} – ${format(addDays(monday, 6), "d MMM yyyy")}`;
};
const hours = (h: number) => {
	const minutes = Math.round((h % 1) * 60);
	return `${Math.floor(h)}h${minutes ? String(minutes).padStart(2, "0") : ""}`;
};
const describe = (cell: ExcelCell, stores: Store[]) =>
	cell.kind === "shift"
		? [`${cell.start}–${cell.end}`, storeForPlace(cell.place, stores)?.name].filter(Boolean).join(", ")
		: cell.kind === "absence"
			? ABSENCES[cell.type].label
			: cell.kind === "note"
				? cell.text
				: "";

/**
 * Who each row probably is: what the manager chose before, or the one person
 * with that name. Unknown permanent staff are proposed as new; an unknown
 * student is asked about, because they may have an account under another name.
 */
function suggestPeople(rows: ExcelRow[], users: User[], memory: ExcelMemory) {
	const emails = new Set(users.map((u) => u.email));
	const choice: Record<string, string> = {};
	const known = new Set<string>();
	const hint: Record<string, string> = {};
	const taken = new Set<string>();

	for (const { key } of rows) {
		const before = memory.people[key];
		if (!before || (before !== "skip" && (!emails.has(before) || taken.has(before)))) continue;
		choice[key] = before;
		known.add(key);
		taken.add(before);
	}
	for (const row of rows) {
		if (known.has(row.key)) continue;
		const found = peopleNamed(row, users);
		if (found.length === 1 && !taken.has(found[0].email)) {
			choice[row.key] = found[0].email;
			known.add(row.key);
			taken.add(found[0].email);
		} else {
			choice[row.key] = found.length === 0 && !row.isStudent ? "new" : "";
			hint[row.key] =
				found.length > 1
					? `${found.length} people have this name`
					: found.length === 1
						? "Another name already uses this person"
						: "Not found in the planner";
		}
	}
	return { choice, known, hint };
}

/** Takes over weeks the manager planned in their own Excel. Mount it only while open. */
export default function ExcelImportDialog({
	stores,
	users,
	weeks,
	shifts,
	currentWeekId,
	onSaved,
	onClose,
}: {
	stores: Store[];
	users: User[];
	weeks: Week[];
	/** Every shift the planner holds, including unsaved ones. */
	shifts: Shift[];
	currentWeekId: string;
	/** Reloads the planner. The ids are the weeks that were saved. */
	onSaved: (weekIds: string[]) => Promise<void>;
	onClose: () => void;
}) {
	const [step, setStep] = useState<Step>("excel");
	const [memory, setMemory] = useState<ExcelMemory | null>(null);
	const [link, setLink] = useState("");
	const [source, setSource] = useState("");
	const [excelWeeks, setExcelWeeks] = useState<ExcelWeek[] | null>(null);
	const [problem, setProblem] = useState("");
	const [busy, setBusy] = useState<"opening" | "saving" | null>("opening");

	const [selectedIds, setSelectedIds] = useState<string[]>([]);
	const [peopleChosen, setPeopleChosen] = useState<Record<string, string>>({});
	const [places, setPlaces] = useState<Record<string, number>>({});
	const [days, setDays] = useState<Record<string, DayChoice>>({});

	const fileInput = useRef<HTMLInputElement>(null);
	const title = useRef<HTMLHeadingElement>(null);

	const showWeeks = (found: ExcelWeek[], from: string) => {
		if (found.length === 0) {
			setProblem("No weeks found. The app looks for a row with the seven dates of a week.");
			return;
		}
		setExcelWeeks(found);
		setSource(from);
		setSelectedIds(
			found.filter((w) => w.id === currentWeekId && w.rows.length > 0).map((w) => w.id),
		);
	};

	const openLink = async (address: string) => {
		setBusy("opening");
		setProblem("");
		try {
			const result = await readExcelLink(address);
			if ("problem" in result) setProblem(result.problem);
			else showWeeks(result.weeks, address);
		} catch {
			setProblem("The sheet couldn't be opened. Please try again.");
		} finally {
			setBusy(null);
		}
	};

	const openFile = async (file: File) => {
		setBusy("opening");
		setProblem("");
		try {
			if (file.size > MAX_EXCEL_BYTES) setProblem("This Excel is too big to open.");
			else showWeeks(await readExcelFile(await file.arrayBuffer()), file.name);
		} catch (error) {
			console.error("Error reading the Excel:", error);
			setProblem("This file couldn't be read. Save it as an Excel file (.xlsx) and try again.");
		} finally {
			setBusy(null);
		}
	};

	useEffect(() => {
		let cancelled = false;
		getExcelMemory()
			.then((remembered) => {
				if (cancelled) return;
				setMemory(remembered);
				setPlaces(remembered.places);
				setLink(remembered.link);
				if (remembered.link) openLink(remembered.link);
				else setBusy(null);
			})
			.catch((error) => {
				if (cancelled) return;
				console.error("Error loading the Excel settings:", error);
				setProblem("Copy from Excel couldn't start. Close this window and try again.");
				setBusy(null);
			});
		return () => {
			cancelled = true;
		};
		// Once, when the dialog opens.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// ── What the choices so far add up to ──────────────────────────────────────

	const selected = (excelWeeks ?? []).filter((w) => selectedIds.includes(w.id));
	const rows = [...new Map(selected.flatMap((w) => w.rows).map((r) => [r.key, r])).values()];
	const suggestion = suggestPeople(
		rows,
		users,
		memory ?? { link: "", people: {}, places: {} },
	);
	const people: Record<string, string> = Object.fromEntries(
		rows.map((r) => [r.key, peopleChosen[r.key] ?? suggestion.choice[r.key]]),
	);
	const choices: ImportChoices = { people, places, days };
	const unclear = findUnclear(selected, choices, stores);

	const shiftsIn = (week: ExcelWeek) => {
		const sunday = format(addDays(parseISO(week.monday), 6), "yyyy-MM-dd");
		return shifts.filter((s) => s.shift_date >= week.monday && s.shift_date <= sunday).length;
	};
	const isPublished = (week: ExcelWeek) => !!weeks.find((w) => w.id === week.id)?.published_at;

	const namesLeft = rows.filter((r) => !people[r.key]).length;
	const storesLeft = unclear.places.filter(
		(p) => !stores.some((s) => s.id === places[p.place]),
	).length;
	const daysLeft = unclear.days.filter(({ id, cell }) => {
		const choice = days[id];
		if (cell.kind === "double") return choice?.do !== "pick";
		return choice?.do === "shift" && !(choice.start && choice.end && choice.start < choice.end);
	}).length;

	const isNeeded = (s: Step) => {
		if (s === "names") return rows.some((r) => !suggestion.known.has(r.key));
		if (s === "unclear") return unclear.places.length > 0 || unclear.days.length > 0;
		return true;
	};
	// Opened on purpose from the last step, so it also counts when nothing is unknown.
	const shownSteps = STEPS.filter((s) => s === step || isNeeded(s));

	const goTo = (next: Step) => {
		setStep(next);
		// The button that was pressed is gone or changed: start reading at the top.
		requestAnimationFrame(() => title.current?.focus());
	};
	const move = (by: 1 | -1) => goTo(shownSteps[shownSteps.indexOf(step) + by]);

	const canContinue =
		busy === null &&
		{
			excel: selected.length > 0,
			names: namesLeft === 0,
			unclear: storesLeft === 0 && daysLeft === 0,
			check: true,
		}[step];

	const save = async () => {
		setBusy("saving");
		const savedIds: string[] = [];
		try {
			const emails = await prepareExcelImport({
				people: rows.map((r) => ({
					key: r.key,
					choice: people[r.key],
					name: niceName(r.name),
					isStudent: r.isStudent,
				})),
				places,
				weeks: selected.map((w) => ({ id: w.id })),
			});
			// From here on new people exist: trying again must not add them twice.
			setPeopleChosen(emails);
			for (const week of selected) {
				const { assignments } = buildWeek(week, { ...choices, people: emails }, stores);
				await saveWeekSchedule(week.id, assignments, false);
				savedIds.push(week.id);
			}
		} catch (error) {
			console.error("Error saving the Excel import:", error);
		}

		try {
			await onSaved(savedIds);
		} catch (error) {
			console.error("Error reloading the planner:", error);
			if (savedIds.length === selected.length) {
				toast.error("The weeks are saved, but couldn't be shown. Reload the page.");
				onClose();
				return;
			}
		}

		if (savedIds.length === selected.length) {
			const published = selected.some(isPublished);
			toast.success(
				`${list(selected.map(weekName))} ${published ? "saved" : "saved as draft"}`,
				published ? undefined : { description: "Students can't see it until you publish." },
			);
			onClose();
			return;
		}
		const done = selected.filter((w) => savedIds.includes(w.id));
		const left = selected.filter((w) => !savedIds.includes(w.id));
		setSelectedIds(left.map((w) => w.id));
		setBusy(null);
		toast.error(`${list(left.map(weekName))} couldn't be saved. Please try again.`, {
			description: done.length > 0 ? `${list(done.map(weekName))} did get saved.` : undefined,
		});
	};

	// ── Steps ──────────────────────────────────────────────────────────────────

	const renderExcel = () => (
		<>
			{excelWeeks ? (
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
					<p className="min-w-0 flex-1 truncate text-sm" title={source}>
						{source}
					</p>
					<Button
						variant="outline"
						size="sm"
						onClick={() => {
							setExcelWeeks(null);
							setSelectedIds([]);
						}}
					>
						Use another Excel
					</Button>
				</div>
			) : (
				<form
					className="space-y-2"
					onSubmit={(e) => {
						e.preventDefault();
						if (link.trim()) openLink(link);
					}}
				>
					<Label htmlFor="excel-link">Link to your Google Sheet</Label>
					<div className="flex flex-col gap-2 sm:flex-row">
						<Input
							id="excel-link"
							type="url"
							value={link}
							onChange={(e) => setLink(e.target.value)}
							placeholder="https://docs.google.com/spreadsheets/…"
							disabled={busy !== null || !memory}
						/>
						<Button type="submit" disabled={busy !== null || !memory || !link.trim()}>
							{busy === "opening" ? "Opening…" : "Open"}
						</Button>
						<Button
							type="button"
							variant="outline"
							disabled={busy !== null || !memory}
							onClick={() => fileInput.current?.click()}
						>
							Upload a file
						</Button>
					</div>
					<input
						ref={fileInput}
						type="file"
						accept=".xlsx"
						className="hidden"
						aria-label="Excel file"
						onChange={(e) => {
							const file = e.target.files?.[0];
							e.target.value = "";
							if (file) openFile(file);
						}}
					/>
					{!problem && (
						<p className="text-sm text-muted-foreground">
							The app remembers the link, so you only do this once.
						</p>
					)}
				</form>
			)}

			{problem && (
				<p role="alert" className="text-sm text-destructive">
					{problem}
				</p>
			)}

			{excelWeeks && (
				<fieldset className="space-y-2">
					<legend className="mb-2 text-sm font-semibold">Which weeks do you want to copy?</legend>
					<div className="divide-y rounded-lg border">
						{excelWeeks.map((week) => {
							const filled = week.rows.length > 0;
							const has = shiftsIn(week);
							return (
								<label
									key={week.id}
									className={cn(
										"flex items-center gap-3 px-3 py-3",
										filled ? "cursor-pointer" : "text-muted-foreground",
									)}
								>
									<Checkbox
										checked={selectedIds.includes(week.id)}
										disabled={!filled}
										onCheckedChange={(checked) =>
											setSelectedIds((prev) =>
												checked === true
													? [...prev, week.id]
													: prev.filter((id) => id !== week.id),
											)
										}
									/>
									<span className="min-w-0 flex-1">
										<span className="block text-sm">
											<span className="font-semibold">{weekName(week)}</span>{" "}
											<span className="text-muted-foreground">{datesOf(week)}</span>
										</span>
										<span className="block truncate text-sm text-muted-foreground">
											{week.title}
										</span>
									</span>
									<span className="shrink-0 text-right text-sm">
										{filled ? plural(week.rows.length, "person", "people") : "Empty"}
										{filled && has > 0 && (
											<span className="block text-amber-700 dark:text-amber-400">
												Has {plural(has, "shift")} already
											</span>
										)}
									</span>
								</label>
							);
						})}
					</div>
				</fieldset>
			)}
		</>
	);

	const sharedNames = new Map<string, number>();
	for (const u of users) sharedNames.set(nameOf(u), (sharedNames.get(nameOf(u)) ?? 0) + 1);
	const personLabel = (u: User) =>
		(sharedNames.get(nameOf(u)) ?? 0) > 1
			? `${nameOf(u)} (${hasAccount(u) ? u.email : "no account"})`
			: nameOf(u);
	const taken = new Set(Object.values(people));
	const activeUsers = users
		.filter((u) => u.allowed)
		.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

	const renderPerson = (row: ExcelRow) => {
		const name = niceName(row.name);
		const value = people[row.key];
		const inList = (u: User) => u.email === value || !taken.has(u.email);
		const group = (label: string, members: User[]) =>
			members.length > 0 && (
				<SelectGroup>
					<SelectLabel>{label}</SelectLabel>
					{members.map((u) => (
						<SelectItem key={u.email} value={u.email}>
							{personLabel(u)}
						</SelectItem>
					))}
				</SelectGroup>
			);
		const staff = group("Staff", activeUsers.filter((u) => u.role !== "student" && inList(u)));
		const students = group(
			"Students",
			activeUsers.filter((u) => u.role === "student" && inList(u)),
		);
		const filled = selected.reduce(
			(sum, w) =>
				sum + (w.rows.find((r) => r.key === row.key)?.days.filter(Boolean).length ?? 0),
			0,
		);
		return (
			<div
				key={row.key}
				className="grid items-center gap-x-4 gap-y-2 px-3 py-3 sm:grid-cols-[1fr_17rem]"
			>
				<div className="min-w-0">
					<p className="text-sm">
						<span className="font-semibold">{row.name}</span>{" "}
						<span className="text-muted-foreground">{plural(filled, "day")}</span>
					</p>
					{suggestion.hint[row.key] && (
						<p
							className={cn(
								"text-sm",
								value ? "text-muted-foreground" : "text-amber-700 dark:text-amber-400",
							)}
						>
							{suggestion.hint[row.key]}
						</p>
					)}
				</div>
				<Select
					value={value}
					onValueChange={(v) => setPeopleChosen((prev) => ({ ...prev, [row.key]: v }))}
				>
					<SelectTrigger
						className={cn("w-full", !value && "border-amber-500")}
						aria-label={`Who is ${row.name}?`}
					>
						<SelectValue placeholder="Choose…" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="new">
							Add {name} as new {row.isStudent ? "student" : "employee"}
						</SelectItem>
						<SelectItem value="skip">Don&apos;t copy this person</SelectItem>
						{row.isStudent && students}
						{staff}
						{!row.isStudent && students}
					</SelectContent>
				</Select>
			</div>
		);
	};

	const renderNames = () => {
		const unknown = rows.filter((r) => !suggestion.known.has(r.key));
		const matched = rows.filter((r) => suggestion.known.has(r.key));
		return (
			<>
				<p className="text-sm">
					{unknown.length > 0
						? `${matched.length} of the ${rows.length} names are known. Choose what to do with the others. The app remembers it for next time.`
						: "All names are known. You can still change who someone is."}
				</p>
				{unknown.length > 0 && (
					<div className="divide-y rounded-lg border">{unknown.map(renderPerson)}</div>
				)}
				{matched.length > 0 && (
					<details open={unknown.length === 0}>
						<summary className="cursor-pointer py-1 text-sm font-medium">
							{plural(matched.length, "known name")}
						</summary>
						<div className="mt-2 divide-y rounded-lg border">{matched.map(renderPerson)}</div>
					</details>
				)}
			</>
		);
	};

	const storeSelect = (
		value: number | undefined,
		onChange: (id: number) => void,
		label: string,
	) => (
		<Select
			value={stores.some((s) => s.id === value) ? String(value) : ""}
			onValueChange={(v) => onChange(Number(v))}
		>
			<SelectTrigger
				className={cn("w-full", !stores.some((s) => s.id === value) && "border-amber-500")}
				aria-label={label}
			>
				<SelectValue placeholder="Choose a store…" />
			</SelectTrigger>
			<SelectContent>
				{stores.map((s) => (
					<SelectItem key={s.id} value={String(s.id)}>
						{isOtherStore(s) ? "Another place" : s.name}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);

	const setDay = (id: string, choice: DayChoice) => setDays((prev) => ({ ...prev, [id]: choice }));

	const renderUnclear = () => (
		<>
			{unclear.places.length > 0 && (
				<section className="space-y-2">
					<h3 className="text-sm font-semibold">Which store is this?</h3>
					<p className="text-sm text-muted-foreground">
						These colours aren&apos;t in the list of stores at the top of your Excel.
					</p>
					<div className="divide-y rounded-lg border">
						{unclear.places.map(({ place, colour, count, names }) => (
							<div
								key={place}
								className="grid items-center gap-x-4 gap-y-2 px-3 py-3 sm:grid-cols-[1fr_17rem]"
							>
								<div className="flex min-w-0 items-center gap-3">
									<span
										aria-hidden
										className="h-7 w-7 shrink-0 rounded-md border"
										style={colour ? { backgroundColor: colour } : undefined}
									/>
									<div className="min-w-0">
										<p className="text-sm font-semibold">
											{colour ? "This colour" : place === "no colour" ? "No colour" : place}{" "}
											<span className="font-normal text-muted-foreground">
												{plural(count, "shift")}
											</span>
										</p>
										<p className="text-sm text-muted-foreground">{list(names)}</p>
									</div>
								</div>
								{storeSelect(
									places[place],
									(id) => setPlaces((prev) => ({ ...prev, [place]: id })),
									`Store for ${list(names)}`,
								)}
							</div>
						))}
					</div>
				</section>
			)}

			{unclear.days.length > 0 && (
				<section className="space-y-2">
					<h3 className="text-sm font-semibold">What happens on these days?</h3>
					<div className="divide-y rounded-lg border">
						{unclear.days.map(({ id, name, date, cell }) => {
							const choice = days[id];
							const where = `${name}, ${format(parseISO(date), "EEEE d MMMM")}`;
							const value = !choice
								? cell.kind === "note"
									? "empty"
									: ""
								: choice.do === "pick"
									? `pick:${choice.index}`
									: choice.do === "absence"
										? `absence:${choice.type}`
										: choice.do;
							const choose = (v: string) => {
								const [what, detail] = v.split(":");
								setDay(
									id,
									what === "pick"
										? { do: "pick", index: Number(detail) }
										: what === "absence"
											? { do: "absence", type: detail as AbsenceType }
											: what === "shift"
												? { do: "shift", start: "", end: "", storeId: stores[0].id }
												: { do: "empty" },
								);
							};
							return (
								<div
									key={id}
									className="grid items-center gap-x-4 gap-y-2 px-3 py-3 sm:grid-cols-[1fr_17rem]"
								>
									<div className="min-w-0">
										<p className="text-sm font-semibold">{where}</p>
										<p className="text-sm text-muted-foreground">
											{cell.kind === "note"
												? `Only says “${cell.text}”`
												: "In your Excel twice on this day"}
										</p>
									</div>
									<Select value={value} onValueChange={choose}>
										<SelectTrigger
											className={cn("w-full", !value && "border-amber-500")}
											aria-label={where}
										>
											<SelectValue placeholder="Choose…" />
										</SelectTrigger>
										<SelectContent>
											{cell.kind === "double" ? (
												cell.options.map((option, i) => (
													<SelectItem key={i} value={`pick:${i}`}>
														{describe(option, stores)}
													</SelectItem>
												))
											) : (
												<>
													<SelectItem value="empty">Leave this day empty</SelectItem>
													<SelectItem value="shift">Make it a shift</SelectItem>
													{ABSENCE_TYPES.map((type) => (
														<SelectItem key={type} value={`absence:${type}`}>
															{ABSENCES[type].label}
														</SelectItem>
													))}
												</>
											)}
										</SelectContent>
									</Select>
									{choice?.do === "shift" && (
										<div className="grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-[1fr_1fr_17rem]">
											{(["start", "end"] as const).map((edge) => (
												<Select
													key={edge}
													value={choice[edge]}
													onValueChange={(time) => setDay(id, { ...choice, [edge]: time })}
												>
													<SelectTrigger
														className={cn("w-full", !choice[edge] && "border-amber-500")}
														aria-label={`${edge === "start" ? "Start" : "End"} time, ${where}`}
													>
														<SelectValue placeholder={edge === "start" ? "Start" : "End"} />
													</SelectTrigger>
													<SelectContent>
														{SHIFT_TIME_OPTIONS.filter(
															(t) => edge === "start" || t > choice.start,
														).map((t) => (
															<SelectItem key={t} value={t}>
																{t}
															</SelectItem>
														))}
													</SelectContent>
												</Select>
											))}
											<div className="col-span-2 sm:col-span-1">
												{storeSelect(
													choice.storeId,
													(storeId) => setDay(id, { ...choice, storeId }),
													`Store, ${where}`,
												)}
											</div>
										</div>
									)}
								</div>
							);
						})}
					</div>
				</section>
			)}
		</>
	);

	const renderCheck = () => {
		const built = selected.map((week) => ({ week, ...buildWeek(week, choices, stores) }));
		const added = rows.filter((r) => people[r.key] === "new").map((r) => niceName(r.name));
		const skipped = rows.filter((r) => people[r.key] === "skip").map((r) => niceName(r.name));
		const hoursDiffer = built.flatMap((b) => b.hoursDiffer);
		const lostNotes = built.flatMap((b) => b.lostNotes);
		const replaced = selected.filter((w) => shiftsIn(w) > 0);
		const published = selected.filter(isPublished);
		const facts = [
			{ label: "New people", text: added.length > 0 && list(added) },
			{ label: "Not copied", text: skipped.length > 0 && list(skipped) },
			{
				label: "Hours that don't fit the times",
				text: hoursDiffer.length > 0 && `${hoursDiffer.join("; ")}. The app uses the times.`,
			},
			{
				label: "Notes the planner can't keep",
				text: lostNotes.length > 0 && lostNotes.join("; "),
			},
		].filter((f) => f.text);
		return (
			<>
				<div className="overflow-x-auto rounded-lg border">
					<table className="w-full text-sm tabular-nums">
						<thead>
							<tr className="border-b bg-muted/30 text-right text-muted-foreground [&>th]:px-2 [&>th]:py-2 [&>th]:font-medium sm:[&>th]:px-3">
								<th className="text-left">Week</th>
								<th>People</th>
								<th>Shifts</th>
								<th>Absences</th>
								<th>Hours</th>
							</tr>
						</thead>
						<tbody className="divide-y">
							{built.map((b) => (
								<tr key={b.week.id} className="text-right [&>td]:px-2 [&>td]:py-2.5 sm:[&>td]:px-3">
									<th className="whitespace-nowrap px-2 text-left font-semibold sm:px-3">
										{weekName(b.week)}
									</th>
									<td>{b.people}</td>
									<td>{b.shifts}</td>
									<td>{b.absences}</td>
									<td>{hours(b.hours)}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>

				{(replaced.length > 0 || published.length > 0) && (
					<div className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
						{replaced.map((w) => (
							<p key={w.id}>
								{weekName(w)} already has {plural(shiftsIn(w), "shift")} in the planner. This
								replaces the whole week.
							</p>
						))}
						{published.length > 0 && (
							<p>
								{list(published.map(weekName))} {published.length === 1 ? "is" : "are"} already
								published. The team sees the changes right away, and people whose shifts change get
								a notification.
							</p>
						)}
					</div>
				)}

				{facts.length > 0 && (
					<dl className="space-y-3 text-sm">
						{facts.map(({ label, text }) => (
							<div key={label}>
								<dt className="font-semibold">{label}</dt>
								<dd className="text-muted-foreground">{text}</dd>
							</div>
						))}
					</dl>
				)}

				{!isNeeded("names") && (
					<Button variant="outline" size="sm" onClick={() => goTo("names")}>
						Check the names
					</Button>
				)}
				{published.length < selected.length && (
					<p className="text-sm text-muted-foreground">
						Only managers see a draft. The team sees the week after you publish it.
					</p>
				)}
			</>
		);
	};

	const titles: Record<Step, string> = {
		excel: "Copy from Excel",
		names: "Who are these people?",
		unclear: "A few shifts need your help",
		check: "Check and save",
	};
	const saveLabel = selected.some(isPublished) ? "Save and publish changes" : "Save as draft";

	return (
		<Dialog open onOpenChange={(open) => !open && busy !== "saving" && onClose()}>
			<DialogContent
				className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-2xl"
				onInteractOutside={(e) => e.preventDefault()}
			>
				<DialogHeader className="border-b px-5 py-4 text-left">
					<DialogTitle ref={title} tabIndex={-1} className="outline-none">
						{titles[step]}
					</DialogTitle>
					<DialogDescription className="sr-only">
						Take over weeks you already planned in Excel.
					</DialogDescription>
					{excelWeeks && (
						<ol className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
							{shownSteps.map((s, i) => (
								<li
									key={s}
									aria-current={s === step ? "step" : undefined}
									className={cn(s === step && "font-semibold text-foreground")}
								>
									{i + 1}. {STEP_LABELS[s]}
								</li>
							))}
						</ol>
					)}
				</DialogHeader>

				<div key={step} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
					{step === "excel" && renderExcel()}
					{step === "names" && renderNames()}
					{step === "unclear" && renderUnclear()}
					{step === "check" && renderCheck()}
				</div>

				{excelWeeks && (
					<div className="flex items-center justify-between gap-3 border-t px-5 py-3">
						{step === "excel" ? (
							<span />
						) : (
							<Button variant="ghost" onClick={() => move(-1)} disabled={busy !== null}>
								Back
							</Button>
						)}
						<div className="flex items-center gap-3">
							{step === "names" && namesLeft > 0 && (
								<span className="text-sm text-muted-foreground">{namesLeft} left to choose</span>
							)}
							{step === "check" ? (
								<Button onClick={save} disabled={!canContinue}>
									{busy === "saving" ? "Saving…" : saveLabel}
								</Button>
							) : (
								<Button onClick={() => move(1)} disabled={!canContinue}>
									Next
								</Button>
							)}
						</div>
					</div>
				)}
			</DialogContent>
		</Dialog>
	);
}
