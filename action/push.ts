"use server";

import { supabaseAdmin } from "@/utils/supabase/admin";
import { requireUser } from "@/lib/auth-guards";
import { isPushEndpoint, sendTestTo } from "@/lib/push";
import { NOTIFICATION_KINDS, type NotificationKind } from "@/lib/notification-kinds";

type DeviceInput = { endpoint: string; p256dh: string; auth: string };

const isKey = (value: unknown) =>
	typeof value === "string" && /^[A-Za-z0-9_=-]{1,200}$/.test(value);

/** Remembers this phone or browser as a place to send the caller's notifications. */
export async function saveDevice(device: DeviceInput): Promise<boolean> {
	const { email } = await requireUser();
	if (!isPushEndpoint(device?.endpoint) || !isKey(device.p256dh) || !isKey(device.auth)) {
		return false;
	}
	// Whoever signs in on a shared device takes it over from the previous person.
	const { error } = await supabaseAdmin.from("push_subscription").upsert(
		{ endpoint: device.endpoint, email, p256dh: device.p256dh, auth: device.auth },
		{ onConflict: "endpoint" },
	);
	if (error) console.error("Error saving device:", error.message);
	return !error;
}

/**
 * Follows a device whose push address was changed by its browser. Only for someone who
 * had turned notifications on there, so never when the old address is another person's.
 */
export async function replaceDevice(oldEndpoint: string, device: DeviceInput): Promise<boolean> {
	const { email } = await requireUser();
	const { data: old, error } = await supabaseAdmin
		.from("push_subscription")
		.select("email")
		.eq("endpoint", oldEndpoint)
		.maybeSingle();
	if (error) {
		console.error("Error loading device:", error.message);
		return false;
	}
	if (old && old.email !== email) return false;
	if (!(await saveDevice(device))) return false;
	if (old && oldEndpoint !== device.endpoint) await removeDevice(oldEndpoint);
	return true;
}

export async function removeDevice(endpoint: string): Promise<boolean> {
	const { email } = await requireUser();
	const { error } = await supabaseAdmin
		.from("push_subscription")
		.delete()
		.eq("endpoint", endpoint)
		.eq("email", email);
	if (error) console.error("Error removing device:", error.message);
	return !error;
}

/** Whether this device really gets the caller's notifications, not someone else's. */
export async function isMyDevice(endpoint: string): Promise<boolean> {
	const { email } = await requireUser();
	const { data, error } = await supabaseAdmin
		.from("push_subscription")
		.select("endpoint")
		.eq("endpoint", endpoint)
		.eq("email", email)
		.maybeSingle();
	if (error) throw new Error(error.message);
	return data !== null;
}

export async function sendTestNotification(): Promise<boolean> {
	const { email } = await requireUser();
	return sendTestTo(email);
}

/** Throws when it can't be loaded: "everything on" would be saved back over the choices. */
export async function getMutedKinds(): Promise<NotificationKind[]> {
	const { email } = await requireUser();
	const { data, error } = await supabaseAdmin
		.from("notification_setting")
		.select("muted")
		.eq("email", email)
		.maybeSingle();
	if (error) throw new Error(error.message);
	return (data?.muted ?? []) as NotificationKind[];
}

export async function saveMutedKinds(kinds: NotificationKind[]): Promise<boolean> {
	const { email } = await requireUser();
	const muted = NOTIFICATION_KINDS.filter((kind) => kinds.includes(kind));
	const { error } = await supabaseAdmin
		.from("notification_setting")
		.upsert({ email, muted }, { onConflict: "email" });
	if (error) console.error("Error saving notification settings:", error.message);
	return !error;
}
