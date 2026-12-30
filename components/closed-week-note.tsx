import { Lock } from "lucide-react";
import { weeksFromNow } from "@/help_functions";
import { cn } from "@/lib/utils";
import type { Week } from "@/types";

/**
 * What to do when plans change after a week was closed. That is an emergency for
 * the manager, so it goes by phone or WhatsApp and not through the app.
 */
export default function ClosedWeekNote({
	week,
	className,
}: {
	week: Pick<Week, "week_number" | "year">;
	className?: string;
}) {
	return (
		<p className={cn("flex items-start gap-2 text-sm text-muted-foreground", className)}>
			<Lock className="mt-0.5 h-4 w-4 shrink-0" />
			<span>
				This week is closed.
				{weeksFromNow(week) >= 0 && " Can't work after all? Call or WhatsApp your manager."}
			</span>
		</p>
	);
}
