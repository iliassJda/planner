"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { getAiUsageToday } from "@/action/supabase";
import { understandRequest } from "@/action/planner-assistant";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectSeparator,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { AVAILABILITY_STYLES } from "@/help_functions";
import type { AssistantRequest, Candidate, ProposalLine } from "@/lib/planner-assistant";
import { cn } from "@/lib/utils";

const NOBODY = "nobody";
/** Asking for this doesn't need the AI to read the sentence first. */
export const PLAN_REQUESTS = ["Plan the whole week", "Plan the rest of the week"];

type Props = {
	weekId: string;
	weekDayKeys: string[];
	people: { email: string; name: string; employee: boolean }[];
	stores: { id: number; name: string }[];
	examples: string[];
	/** Something else is running (saving, filling…). */
	disabled: boolean;
	isPlanning: boolean;
	/** The suggestion for this week, or null when there is none. */
	suggestion: { lines: ProposalLine[]; changes: number } | null;
	nameOf: (email: string) => string;
	dayName: (dayKey: string) => string;
	formatHours: (hours: number) => string;
	/** Someone's hours this week if the suggestion is applied. */
	hoursThisWeek: (email: string) => number;
	onRequests: (requests: AssistantRequest[]) => void;
	onPlan: (startOver: boolean, text: string) => void;
	onPick: (key: string, email: string) => void;
	onApply: () => void;
	onClose: () => void;
};

/** The box above the planning where the manager writes what should change. */
export function PlannerAssistant(props: Props) {
	const { weekId, weekDayKeys, people, stores, examples, disabled, isPlanning, suggestion } = props;
	const [text, setText] = useState("");
	const [isAsking, setIsAsking] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const [requestsLeft, setRequestsLeft] = useState<number | null>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	const isBusy = isAsking || isPlanning;

	const ask = async () => {
		const wish = text.trim();
		if (!wish || isBusy || disabled) return;
		setMessage(null);
		props.onClose();
		if (PLAN_REQUESTS.includes(wish)) {
			props.onPlan(false, "");
			return;
		}
		setIsAsking(true);
		try {
			const result = await understandRequest({ text: wish, people, stores, weekDayKeys, weekId });
			if ("error" in result) setMessage(result.error);
			else if (result.answer.kind === "unclear") setMessage(result.answer.message);
			else if (result.answer.kind === "plan") props.onPlan(result.answer.startOver, wish);
			else props.onRequests(result.answer.requests);
			// Only worth mentioning when it runs out, and never a reason to fail.
			getAiUsageToday()
				.then((usage) => setRequestsLeft(usage.remaining))
				.catch(() => {});
		} catch {
			toast.error("The assistant didn't answer. Please try again.");
		} finally {
			setIsAsking(false);
		}
	};

	return (
		<section aria-label="Assistant" className="rounded-xl border bg-card shadow-sm">
			<form
				className="space-y-3 p-3 sm:p-4"
				onSubmit={(e) => {
					e.preventDefault();
					ask();
				}}
			>
				<label htmlFor="assistant-text" className="block text-sm font-semibold">
					What do you want to change?
				</label>
				<div className="flex flex-col gap-2 sm:flex-row">
					<Input
						id="assistant-text"
						ref={inputRef}
						value={text}
						onChange={(e) => setText(e.target.value)}
						maxLength={500}
						autoComplete="off"
						placeholder="Write it in your own words"
						disabled={isBusy}
					/>
					<Button type="submit" disabled={!text.trim() || isBusy || disabled}>
						{isAsking ? "Thinking…" : "Suggest"}
					</Button>
				</div>
				<div className="flex flex-wrap gap-2">
					{examples.map((example) => (
						<Button
							key={example}
							type="button"
							variant="outline"
							size="sm"
							className="h-auto min-h-8 max-w-full shrink whitespace-normal py-1 text-left font-normal"
							disabled={isBusy}
							onClick={() => {
								setText(example);
								inputRef.current?.focus();
							}}
						>
							{example}
						</Button>
					))}
				</div>
				{requestsLeft != null && requestsLeft <= 5 && (
					<p className="text-xs text-muted-foreground">
						{requestsLeft === 0
							? "No AI requests left today."
							: `${requestsLeft} AI ${requestsLeft === 1 ? "request" : "requests"} left today.`}
					</p>
				)}
			</form>

			<div aria-live="polite">
				{isPlanning && <Planning />}
				{message && !isBusy && !suggestion && <p className="border-t p-3 text-sm sm:p-4">{message}</p>}
				{suggestion && (
					<Suggestion
						{...props}
						suggestion={suggestion}
						onApply={() => {
							props.onApply();
							setText("");
						}}
					/>
				)}
			</div>
		</section>
	);
}

function Planning() {
	const [seconds, setSeconds] = useState(0);
	useEffect(() => {
		// From a timestamp, so it stays right when the browser slows down a hidden tab.
		const startedAt = Date.now();
		const timer = setInterval(
			() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
			250,
		);
		return () => clearInterval(timer);
	}, []);
	return (
		<div className="flex items-center gap-3 border-t p-3 text-sm sm:p-4">
			<RefreshCw className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
			<p>
				Planning the week, usually around 30 seconds{" "}
				<span aria-hidden className="tabular-nums text-muted-foreground">
					({seconds}s)
				</span>
			</p>
		</div>
	);
}

function Suggestion({
	suggestion,
	disabled,
	onApply,
	onClose,
	...props
}: Props & { suggestion: NonNullable<Props["suggestion"]> }) {
	const hasChanges = suggestion.changes > 0;
	return (
		<div className="space-y-3 border-t p-3 sm:p-4">
			<ul className="divide-y rounded-lg border text-sm">
				{suggestion.lines.map((line, i) => (
					<li key={line.kind === "fill" ? line.key : i} className="px-3 py-2.5">
						{line.kind === "info" ? (
							line.text
						) : line.kind === "free" ? (
							<Free line={line} {...props} />
						) : (
							<Fill line={line} disabled={disabled} {...props} />
						)}
					</li>
				))}
			</ul>
			<div className="flex flex-wrap items-center gap-2">
				{hasChanges && (
					<Button size="sm" onClick={onApply} disabled={disabled}>
						Apply
					</Button>
				)}
				<Button size="sm" variant="outline" onClick={onClose}>
					{hasChanges ? "Cancel" : "Close"}
				</Button>
				{hasChanges && (
					<p className="text-xs text-muted-foreground">
						The planning below shows the result. Nothing changes until you apply it.
					</p>
				)}
			</div>
		</div>
	);
}

type LineProps = Pick<
	Props,
	"nameOf" | "dayName" | "formatHours" | "stores" | "hoursThisWeek" | "onPick"
>;

const storeName = (stores: Props["stores"], id: number | null, custom?: string | null) =>
	custom || stores.find((s) => s.id === id)?.name || "another store";

function Free({
	line,
	nameOf,
	dayName,
	formatHours,
}: { line: Extract<ProposalLine, { kind: "free" }> } & LineProps) {
	return (
		<>
			<p className="font-medium">{dayName(line.dayKey)}</p>
			{line.students.length > 0 ? (
				<ul className="mt-1 space-y-0.5">
					{line.students.map((s) => (
						<li key={s.email}>
							{nameOf(s.email)}{" "}
							<span className="text-muted-foreground">
								{AVAILABILITY_STYLES[s.availability].label.toLowerCase()}, {formatHours(s.hoursLeft)} left
							</span>
						</li>
					))}
				</ul>
			) : (
				<p className="mt-1">No student is available with hours left.</p>
			)}
			{line.employees.length > 0 && (
				<p className="mt-1 text-muted-foreground">
					Employees without a shift: {line.employees.map(nameOf).join(", ")}
				</p>
			)}
		</>
	);
}

function Fill({
	line,
	disabled,
	nameOf,
	dayName,
	formatHours,
	stores,
	hoursThisWeek,
	onPick,
}: { line: Extract<ProposalLine, { kind: "fill" }>; disabled: boolean } & LineProps) {
	const { chosen, candidates } = line;
	const window = chosen?.window ?? line.window;
	const students = candidates.filter((c) => c.group === "student");
	const employees = candidates.filter((c) => c.group === "employee");

	const extra = (c: Candidate) => {
		if (c.group === "student") {
			return (c.hoursLeft ?? 0) < 0 ? ` (${formatHours(-c.hoursLeft!)} more than asked)` : "";
		}
		return c.leaves
			? ` (now at ${storeName(stores, c.leaves.store_id, c.leaves.custom_store_name)})`
			: " (day off)";
	};

	let note: string;
	let isWarning = false;
	if (!chosen) {
		note =
			candidates.length === 0
				? "Nobody is available"
				: students.some((c) => (c.hoursLeft ?? 0) >= 0)
					? "This shift stays empty"
					: students.length > 0
						? "Every available student has too few hours left. You can still choose someone."
						: "No student is available. You can choose an employee.";
	} else if (chosen.leaves) {
		const { store_id, custom_store_name, start_time, end_time } = chosen.leaves;
		note = `${storeName(stores, store_id, custom_store_name)} loses ${nameOf(chosen.email)} that day (${start_time}–${end_time})`;
		isWarning = true;
	} else if (chosen.group === "employee") {
		note = `Extra day, ${formatHours(hoursThisWeek(chosen.email))} this week`;
	} else if ((chosen.hoursLeft ?? 0) < 0) {
		note = `${formatHours(-chosen.hoursLeft!)} more than ${nameOf(chosen.email)} asked for`;
		isWarning = true;
	} else {
		note = chosen.hoursLeft
			? `Available, ${formatHours(chosen.hoursLeft)} left after this`
			: "Available, exactly the hours they want";
	}

	const label = `${dayName(line.dayKey)} ${window ? `${window.start}–${window.end}, ` : ""}${storeName(stores, line.storeId, line.customStoreName)}`;

	return (
		<div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_18rem]">
			<div>
				<p className="font-medium">{label}</p>
				<p
					className={cn(
						"text-xs",
						isWarning ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground",
					)}
				>
					{note}
				</p>
			</div>
			<Select
				value={chosen?.email ?? NOBODY}
				onValueChange={(value) => onPick(line.key, value === NOBODY ? "" : value)}
				disabled={disabled || candidates.length === 0}
			>
				<SelectTrigger className="w-full" aria-label={`Who works ${label}`}>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{[
						{ title: "Students", list: students },
						{ title: "Employees", list: employees },
					].map(
						({ title, list }) =>
							list.length > 0 && (
								<SelectGroup key={title}>
									<SelectLabel>{title}</SelectLabel>
									{list.map((c) => (
										<SelectItem key={c.email} value={c.email}>
											{nameOf(c.email)}
											{extra(c)}
										</SelectItem>
									))}
								</SelectGroup>
							),
					)}
					<SelectSeparator />
					<SelectItem value={NOBODY}>Nobody</SelectItem>
				</SelectContent>
			</Select>
		</div>
	);
}
