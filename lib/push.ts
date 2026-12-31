import { sendNotification, setVapidDetails } from "web-push";
import { supabaseAdmin } from "@/utils/supabase/admin";
import type { NotificationKind } from "@/lib/notification-kinds";

/**
 * Notifications on phones and browsers (Web Push). Server-only: it reads
 * VAPID_PRIVATE_KEY. Like lib/notify.ts it fails soft, because a notification is
 * never worth losing the change it is about.
 */
if (typeof window !== "undefined") {
	throw new Error("lib/push.ts is server-only and was imported into client code.");
}

export type PushPayload = {
	title: string;
	body: string;
	/** A path inside the app, opened when the notification is tapped. */
	url: string;
	/** The same tag replaces an earlier notification instead of adding one. */
	tag: string;
};

type Device = { endpoint: string; email: string; p256dh: string; auth: string };

/** Browsers' own push services. Anything else could make this server call any address. */
const PUSH_HOSTS = [
	"fcm.googleapis.com",
	"push.services.mozilla.com",
	"push.apple.com",
	"notify.windows.com",
];

export function isPushEndpoint(endpoint: unknown): endpoint is string {
	if (typeof endpoint !== "string" || endpoint.length > 2000) return false;
	try {
		const { protocol, hostname, port } = new URL(endpoint);
		return (
			protocol === "https:" &&
			port === "" &&
			PUSH_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
		);
	} catch {
		return false;
	}
}

export function pushConfigured(): boolean {
	const publicKey = process.env.VAPID_PUBLIC_KEY;
	const privateKey = process.env.VAPID_PRIVATE_KEY;
	if (!publicKey || !privateKey) return false;
	try {
		// Push services want to know which site is sending.
		const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
		const subject = process.env.APP_URL?.startsWith("https://")
			? process.env.APP_URL
			: `https://${host ?? "localhost"}`;
		setVapidDetails(subject, publicKey, privateKey);
		return true;
	} catch (e) {
		console.error("[push] The VAPID keys are not valid:", e);
		return false;
	}
}

/** Sends to each device and returns the emails with at least one that took it. */
async function sendToDevices(devices: Device[], payload: PushPayload): Promise<Set<string>> {
	const reached = new Set<string>();
	await Promise.all(
		devices.map(async ({ endpoint, email, p256dh, auth }) => {
			try {
				await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(payload), {
					TTL: 3 * 24 * 60 * 60,
					timeout: 10_000,
				});
				reached.add(email);
			} catch (e) {
				const status = (e as { statusCode?: number }).statusCode;
				if (status === 404 || status === 410) {
					// The app was removed or notifications were blocked on that device.
					await supabaseAdmin.from("push_subscription").delete().eq("endpoint", endpoint);
				} else {
					console.error("[push] Could not send:", status ?? e);
				}
			}
		}),
	);
	return reached;
}

async function devicesOf(emails: string[]): Promise<Device[]> {
	const { data, error } = await supabaseAdmin
		.from("push_subscription")
		.select("endpoint, email, p256dh, auth")
		.in("email", emails);
	if (error) {
		console.error("[push] Could not load devices:", error.message);
		return [];
	}
	return data as Device[];
}

/** Which of these people turned this kind of notification off. */
async function mutedBy(emails: string[], kind: NotificationKind): Promise<Set<string>> {
	const { data, error } = await supabaseAdmin
		.from("notification_setting")
		.select("email")
		.in("email", emails)
		.contains("muted", [kind]);
	if (error) {
		console.error("[push] Could not load notification settings:", error.message);
		return new Set();
	}
	return new Set(data.map((row) => row.email as string));
}

/** People with a device who want this kind of notification. */
export async function reachableFor(emails: string[], kind: NotificationKind): Promise<string[]> {
	if (emails.length === 0 || !pushConfigured()) return [];
	const [devices, muted] = await Promise.all([devicesOf(emails), mutedBy(emails, kind)]);
	return [...new Set(devices.map((d) => d.email))].filter((email) => !muted.has(email));
}

/**
 * Notifies people who want to hear about this. `unreached` are the ones who do
 * but got nothing on any device, so an email can be sent instead.
 */
export async function notifyPeople(
	emails: string[],
	kind: NotificationKind,
	payload: PushPayload,
): Promise<{ reached: string[]; unreached: string[] }> {
	if (emails.length === 0) return { reached: [], unreached: [] };
	const muted = await mutedBy(emails, kind);
	const wanted = emails.filter((email) => !muted.has(email));
	if (wanted.length === 0 || !pushConfigured()) return { reached: [], unreached: wanted };

	const reached = await sendToDevices(await devicesOf(wanted), payload);
	return {
		reached: [...reached],
		unreached: wanted.filter((email) => !reached.has(email)),
	};
}

/** A test for one person's own devices, whatever they turned off. */
export async function sendTestTo(email: string): Promise<boolean> {
	if (!pushConfigured()) return false;
	const reached = await sendToDevices(await devicesOf([email]), {
		title: "Notifications are on",
		body: "This is how messages from the planner will look.",
		url: "/settings",
		tag: "test",
	});
	return reached.has(email);
}
