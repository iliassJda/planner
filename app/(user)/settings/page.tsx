import type { Metadata } from "next";
import { getMutedKinds } from "@/action/push";
import { getCurrentUser } from "@/lib/auth-guards";
import { pushConfigured } from "@/lib/push";
import IcalSubscribeButton from "@/components/ical-subscribe-button";
import InstallApp from "@/components/install-app";
import LogoutButton from "@/components/logout-button";
import NotificationSettings from "@/components/notification-settings";
import ThemeChoice from "@/components/theme-choice";

export const metadata: Metadata = { title: "Settings · Neuhaus Planner" };

export default async function SettingsPage() {
	// The layout shows people without access the restricted screen.
	const user = await getCurrentUser();
	if (!user) return null;
	const muted = await getMutedKinds();

	return (
		<div className="mx-auto w-full max-w-2xl space-y-8 pb-12 sm:p-6">
			<h1 className="text-2xl font-bold sm:text-3xl">Settings</h1>

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">Notifications</h2>
				<NotificationSettings
					publicKey={pushConfigured() ? (process.env.VAPID_PUBLIC_KEY ?? null) : null}
					initialMuted={muted}
					isStudent={user.role === "student"}
				/>
			</section>

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">Install the app</h2>
				<InstallApp />
			</section>

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">Calendar</h2>
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
					<p className="text-sm">See your shifts in your own calendar.</p>
					<IcalSubscribeButton email={user.email} />
				</div>
			</section>

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">Appearance</h2>
				<ThemeChoice />
			</section>

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">Account</h2>
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
					<p className="min-w-0 break-words text-sm">
						Signed in as <span className="font-medium">{user.email}</span>
					</p>
					<LogoutButton />
				</div>
			</section>
		</div>
	);
}
