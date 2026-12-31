"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logout } from "@/action/authentication";
import { forgetThisDevice } from "@/hooks/use-push";

/** Logs out, and stops this person's notifications on the device they leave. */
export async function logoutHere() {
	try {
		await forgetThisDevice();
	} catch (error) {
		console.error("Error turning off notifications:", error);
	}
	await logout();
}

export default function LogoutButton() {
	const [busy, setBusy] = useState(false);
	return (
		<Button
			variant="outline"
			className="min-h-11 sm:min-h-9"
			disabled={busy}
			onClick={async () => {
				setBusy(true);
				try {
					await logoutHere();
				} finally {
					setBusy(false);
				}
			}}
		>
			<LogOut className="h-4 w-4" />
			Log out
		</Button>
	);
}
