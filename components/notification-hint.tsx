"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isInstalled, isIos, pushSupported, syncThisDevice } from "@/hooks/use-push";

const DISMISSED_KEY = "notification-hint-dismissed";

/** Points to the settings page until notifications are allowed or this is closed. */
export default function NotificationHint() {
	const [show, setShow] = useState(false);

	useEffect(() => {
		syncThisDevice().catch((error) => console.error("Error checking notifications:", error));
		const timer = setTimeout(() => {
			const possible = pushSupported()
				? Notification.permission === "default"
				: isIos() && !isInstalled();
			setShow(possible && localStorage.getItem(DISMISSED_KEY) === null);
		}, 0);
		return () => clearTimeout(timer);
	}, []);

	if (!show) return null;
	return (
		<div className="flex items-center gap-3 rounded-xl border bg-card py-2 pl-4 pr-2">
			<Bell className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
			<p className="flex-1 text-sm">
				Know when your shifts are ready.{" "}
				<Link href="/settings" className="font-medium underline underline-offset-4">
					Turn on notifications
				</Link>
			</p>
			<Button
				variant="ghost"
				size="icon"
				className="size-11 shrink-0"
				aria-label="Hide this message"
				onClick={() => {
					localStorage.setItem(DISMISSED_KEY, "1");
					setShow(false);
				}}
			>
				<X className="h-4 w-4" />
			</Button>
		</div>
	);
}
