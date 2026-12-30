"use client";

import { useState } from "react";
import { toast } from "sonner";
import { saveShiftSlots } from "@/action/supabase";
import { Button } from "@/components/ui/button";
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
	DEFAULT_SHIFT_SLOTS,
	SHIFT_SLOTS,
	SHIFT_SLOT_LABELS,
	sameWindow,
	shiftSlotsProblem,
	type ShiftSlot,
	type ShiftSlots,
	type ShiftWindow,
} from "@/lib/shift-slots";

/** Lets a manager choose the hours behind each time slot. Mount it only while open. */
export default function ShiftSlotsDialog({
	slots,
	timeOptions,
	onSaved,
	onClose,
}: {
	slots: ShiftSlots;
	timeOptions: string[];
	onSaved: (slots: ShiftSlots) => void;
	onClose: () => void;
}) {
	const [draft, setDraft] = useState(slots);
	const [isSaving, setIsSaving] = useState(false);

	const problem = shiftSlotsProblem(draft);
	const isDefault = SHIFT_SLOTS.every((s) => sameWindow(draft[s], DEFAULT_SHIFT_SLOTS[s]));

	const update = (slot: ShiftSlot, change: Partial<ShiftWindow>) =>
		setDraft((prev) => ({ ...prev, [slot]: { ...prev[slot], ...change } }));

	const handleSave = async () => {
		setIsSaving(true);
		try {
			if (!(await saveShiftSlots(draft))) throw new Error("not saved");
			onSaved(draft);
			toast.success("Shift times saved");
			onClose();
		} catch {
			toast.error("Could not save the shift times. Please try again.");
			setIsSaving(false);
		}
	};

	const timeSelect = (slot: ShiftSlot, edge: keyof ShiftWindow) => (
		<Select
			value={draft[slot][edge]}
			onValueChange={(value) => update(slot, { [edge]: value })}
			disabled={isSaving}
		>
			<SelectTrigger className="w-full" aria-label={`${SHIFT_SLOT_LABELS[slot]} ${edge}`}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{timeOptions.map((t) => (
					<SelectItem key={t} value={t}>
						{t}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);

	return (
		<Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
			<DialogContent className="max-w-md">
				<DialogHeader>
					<DialogTitle>Shift times</DialogTitle>
					<DialogDescription>
						The hours a new shift starts with. AI Generate uses them too. Shifts already planned
						and staff timetables don&apos;t change.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-3">
					{SHIFT_SLOTS.map((slot) => (
						<div key={slot} className="grid grid-cols-[6.5rem_1fr_auto_1fr] items-center gap-2">
							<span className="text-sm font-medium">{SHIFT_SLOT_LABELS[slot]}</span>
							{timeSelect(slot, "start")}
							<span className="text-sm text-muted-foreground">to</span>
							{timeSelect(slot, "end")}
						</div>
					))}
				</div>

				{problem && (
					<p role="alert" className="text-sm text-destructive">
						{problem}
					</p>
				)}

				<DialogFooter className="gap-2">
					<Button
						variant="ghost"
						size="sm"
						className="sm:mr-auto"
						onClick={() => setDraft(DEFAULT_SHIFT_SLOTS)}
						disabled={isSaving || isDefault}
					>
						Reset to default
					</Button>
					<Button variant="outline" size="sm" onClick={onClose} disabled={isSaving}>
						Cancel
					</Button>
					<Button size="sm" onClick={handleSave} disabled={isSaving || problem !== null}>
						{isSaving ? "Saving…" : "Save"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
