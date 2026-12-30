const EVENT = "planner:open-week";

/** Ask the planner that is already on screen to show a week, keeping unsaved edits. */
export function openPlannerWeek(weekId: string) {
	window.dispatchEvent(new CustomEvent(EVENT, { detail: weekId }));
}

export function onOpenPlannerWeek(listener: (weekId: string) => void) {
	const handle = (event: Event) => listener((event as CustomEvent<string>).detail);
	window.addEventListener(EVENT, handle);
	return () => window.removeEventListener(EVENT, handle);
}
