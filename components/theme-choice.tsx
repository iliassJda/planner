"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const THEMES = [
	{ value: "light", label: "Light" },
	{ value: "dark", label: "Dark" },
	{ value: "system", label: "Same as device" },
];

const noChanges = () => () => {};

export default function ThemeChoice() {
	const { theme, setTheme } = useTheme();
	// The saved theme is only known in the browser, not while rendering on the server.
	const inBrowser = useSyncExternalStore(
		noChanges,
		() => true,
		() => false,
	);
	return (
		<div role="radiogroup" aria-label="Appearance" className="flex rounded-xl border bg-card p-1">
			{THEMES.map(({ value, label }) => (
				<label
					key={value}
					className={cn(
						"flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-sm font-medium has-focus-visible:ring-2 has-focus-visible:ring-ring",
						inBrowser && theme === value
							? "bg-primary text-primary-foreground"
							: "text-muted-foreground hover:text-foreground",
					)}
				>
					<input
						type="radio"
						name="theme"
						value={value}
						checked={inBrowser && theme === value}
						onChange={() => setTheme(value)}
						className="sr-only"
					/>
					{label}
				</label>
			))}
		</div>
	);
}
