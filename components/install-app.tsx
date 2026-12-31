"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { isInstalled, isIos } from "@/hooks/use-push";

type InstallPromptEvent = Event & {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export default function InstallApp() {
	const [device, setDevice] = useState<"loading" | "installed" | "ios" | "other">("loading");
	const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);

	useEffect(() => {
		const timer = setTimeout(
			() => setDevice(isInstalled() ? "installed" : isIos() ? "ios" : "other"),
			0,
		);
		const onPrompt = (event: Event) => {
			event.preventDefault();
			setPrompt(event as InstallPromptEvent);
		};
		const onInstalled = () => setDevice("installed");
		window.addEventListener("beforeinstallprompt", onPrompt);
		window.addEventListener("appinstalled", onInstalled);
		return () => {
			clearTimeout(timer);
			window.removeEventListener("beforeinstallprompt", onPrompt);
			window.removeEventListener("appinstalled", onInstalled);
		};
	}, []);

	return (
		<div className="min-h-20 rounded-xl border bg-card p-4 text-sm">
			{device === "installed" && <p>The app is installed on this device.</p>}
			{device === "ios" && (
				<ol className="list-decimal space-y-1.5 pl-5">
					<li>Open this page in Safari.</li>
					<li>
						Tap <strong>Share</strong>, the square with an arrow.
					</li>
					<li>
						Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
					</li>
					<li>Open the app from your home screen and turn on notifications here.</li>
				</ol>
			)}
			{device === "other" &&
				(prompt ? (
					<div className="flex flex-wrap items-center justify-between gap-3">
						<p>Open the planner from your home screen, like any other app.</p>
						<Button
							variant="outline"
							className="min-h-11 sm:min-h-9"
							onClick={async () => {
								await prompt.prompt();
								const { outcome } = await prompt.userChoice;
								// The browser only lets each prompt be used once.
								setPrompt(null);
								if (outcome === "accepted") setDevice("installed");
							}}
						>
							Install
						</Button>
					</div>
				) : (
					<p>
						On your phone, open the browser menu and choose <strong>Install app</strong> or{" "}
						<strong>Add to Home screen</strong>.
					</p>
				))}
		</div>
	);
}
