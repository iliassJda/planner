import type { AbsenceType } from "@/types";

/** How each kind of absence is called and coloured, wherever it is shown. */
export const ABSENCES: Record<
	AbsenceType,
	{
		label: string;
		/** Short name for a planner cell and the Excel export. */
		short: string;
		/** Small label in the planner and on the schedule. */
		badge: string;
		/** The chosen button in the shift dialog. */
		button: string;
		excel: { bg: string; text: string };
	}
> = {
	sick: {
		label: "Sick",
		short: "Sick",
		badge: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
		button: "bg-rose-500 text-white",
		excel: { bg: "#ffe4e6", text: "#be123c" },
	},
	vacation: {
		label: "Vacation",
		short: "Vacances",
		badge: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
		button: "bg-blue-500 text-white",
		excel: { bg: "#dbeafe", text: "#1d4ed8" },
	},
	recup: {
		label: "Recup",
		short: "Récup",
		badge: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
		button: "bg-amber-500 text-white",
		excel: { bg: "#fef3c7", text: "#b45309" },
	},
	holiday: {
		label: "Public holiday",
		short: "Férié",
		badge: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
		button: "bg-teal-700 text-white",
		excel: { bg: "#ccfbf1", text: "#115e59" },
	},
};

export const ABSENCE_TYPES = Object.keys(ABSENCES) as AbsenceType[];
