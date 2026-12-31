import { useEffect } from "react";

const MESSAGE = "You have unsaved changes in the planner. Leave without saving?";
const ATTRIBUTE = "data-unsaved-changes";

export function hasUnsavedChanges() {
	return document.documentElement.hasAttribute(ATTRIBUTE);
}

/** True when nothing is unsaved, or the user agrees to lose it. */
export function confirmLeave() {
	if (!hasUnsavedChanges()) return true;
	if (!window.confirm(MESSAGE)) return false;
	// Already answered: don't let the browser ask a second time.
	document.documentElement.removeAttribute(ATTRIBUTE);
	return true;
}

/**
 * Warns before unsaved work is lost.
 *
 * `beforeunload` covers closing, reloading and plain links. Next's <Link> swaps
 * pages without unloading, so link clicks are also caught here, ahead of React,
 * and so are the browser's back and forward buttons.
 */
export function useUnsavedChanges(unsaved: boolean) {
	useEffect(() => {
		if (!unsaved) return;
		document.documentElement.setAttribute(ATTRIBUTE, "");

		const onBeforeUnload = (event: BeforeUnloadEvent) => {
			if (hasUnsavedChanges()) event.preventDefault();
		};
		const onClick = (event: MouseEvent) => {
			if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
			const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
			// The Excel export clicks a download link; new tabs leave this page alone.
			if (!link || link.hasAttribute("download") || link.target === "_blank") return;
			if (!confirmLeave()) {
				event.preventDefault();
				event.stopPropagation();
			}
		};

		// Not in every browser yet; without it, back leaves without asking.
		const { navigation } = window as { navigation?: EventTarget };
		const onNavigate = (event: Event) => {
			const { navigationType, destination } = event as Event & {
				navigationType: string;
				destination: { sameDocument: boolean };
			};
			// Leaving for another document is beforeunload's job.
			if (navigationType !== "traverse" || !destination.sameDocument) return;
			if (event.cancelable && !confirmLeave()) event.preventDefault();
		};

		window.addEventListener("beforeunload", onBeforeUnload);
		navigation?.addEventListener("navigate", onNavigate);
		document.addEventListener("click", onClick, true);
		return () => {
			document.documentElement.removeAttribute(ATTRIBUTE);
			window.removeEventListener("beforeunload", onBeforeUnload);
			navigation?.removeEventListener("navigate", onNavigate);
			document.removeEventListener("click", onClick, true);
		};
	}, [unsaved]);
}
