"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { saveMutedKinds, sendTestNotification } from "@/action/push";
import { syncThisDevice, usePush } from "@/hooks/use-push";
import type { NotificationKind } from "@/lib/notification-kinds";

const KINDS: { kind: NotificationKind; title: string; detail: string; studentsOnly?: boolean }[] = [
	{
		kind: "shifts",
		title: "Your shifts",
		detail: "When they're ready, and when they change",
	},
	{
		kind: "weeks",
		title: "Weeks to fill in",
		detail: "When new weeks open, or a closed week opens again for you",
		studentsOnly: true,
	},
	{
		kind: "template",
		title: "Your template",
		detail: "When it filled in a week for you",
		studentsOnly: true,
	},
	{
		kind: "reminder",
		title: "Reminders",
		detail: "When your manager is still waiting for your availability",
		studentsOnly: true,
	},
];

export default function NotificationSettings({
	publicKey,
	initialMuted,
	isStudent,
}: {
	publicKey: string | null;
	initialMuted: NotificationKind[];
	isStudent: boolean;
}) {
	const { state, turnOn, turnOff } = usePush(publicKey);
	const [busy, setBusy] = useState(false);
	const [muted, setMuted] = useState(initialMuted);

	const run = async (action: () => Promise<unknown>, failed: string) => {
		setBusy(true);
		try {
			if ((await action()) === false) toast.error(failed);
		} catch (error) {
			console.error(failed, error);
			toast.error(failed);
		} finally {
			setBusy(false);
		}
	};

	const toggleKind = (kind: NotificationKind, on: boolean) => {
		const before = muted;
		const next = on ? muted.filter((k) => k !== kind) : [...muted, kind];
		setMuted(next);
		run(async () => {
			const saved = await saveMutedKinds(next).catch(() => false);
			if (!saved) setMuted(before);
			return saved;
		}, "Couldn't save your choice. Please try again.");
	};

	const canSwitch = state === "on" || (state === "off" && publicKey !== null);

	return (
		<div className="divide-y rounded-xl border bg-card">
			<div className="space-y-3 p-4">
				<label className="flex min-h-11 items-center justify-between gap-4">
					<span>
						<span className="block font-medium">On this device</span>
						<span className="block text-sm text-muted-foreground">
							{state === "loading" && "Checking…"}
							{state === "on" && "Notifications are on"}
							{state === "off" &&
								(publicKey ? "Notifications are off" : "Notifications aren't available yet")}
							{state === "needs-install" &&
								"On iPhone, first add the app to your home screen. See the steps below."}
							{state === "blocked" &&
								"Blocked. Allow notifications for this app in your phone or browser settings, then come back."}
							{state === "unsupported" &&
								"This browser can't show notifications. Try Chrome or Safari on your phone."}
						</span>
					</span>
					<Switch
						checked={state === "on"}
						disabled={busy || !canSwitch}
						onCheckedChange={(on) =>
							run(
								on ? turnOn : turnOff,
								on
									? "Couldn't turn on notifications. Please try again."
									: "Couldn't turn off notifications. Please try again.",
							)
						}
					/>
				</label>
				{state === "on" && (
					<Button
						variant="outline"
						className="min-h-11 sm:min-h-9"
						disabled={busy}
						onClick={() =>
							run(async () => {
								await syncThisDevice();
								const sent = await sendTestNotification();
								if (sent) toast.success("Test sent. It should arrive in a few seconds.");
								return sent;
							}, "The test didn't arrive. Turn notifications off and on, then try again.")
						}
					>
						Send a test
					</Button>
				)}
			</div>
			<fieldset className="p-4">
				<legend className="sr-only">What you want to hear about</legend>
				<p aria-hidden className="mb-1 text-sm font-medium text-muted-foreground">
					What you want to hear about
				</p>
				{KINDS.filter((k) => isStudent || !k.studentsOnly).map(({ kind, title, detail }) => (
					<label key={kind} className="flex min-h-14 items-center justify-between gap-4 py-2">
						<span>
							<span className="block font-medium">{title}</span>
							<span className="block text-sm text-muted-foreground">{detail}</span>
						</span>
						<Switch
							checked={!muted.includes(kind)}
							disabled={busy}
							onCheckedChange={(on) => toggleKind(kind, on)}
						/>
					</label>
				))}
				{isStudent && (
					<p className="mt-2 text-sm text-muted-foreground">
						Without notifications you get an email when your template fills in a week, or when a
						closed week opens again for you.
					</p>
				)}
			</fieldset>
		</div>
	);
}
