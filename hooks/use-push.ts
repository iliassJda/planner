"use client";

import { useEffect, useState } from "react";
import { isMyDevice, removeDevice, replaceDevice, saveDevice } from "@/action/push";

export function isIos() {
	return (
		/iPhone|iPad|iPod/.test(navigator.userAgent) ||
		// iPads say they are a Mac.
		(navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
	);
}

export function isInstalled() {
	return (
		window.matchMedia("(display-mode: standalone)").matches ||
		(navigator as Navigator & { standalone?: boolean }).standalone === true
	);
}

export function pushSupported() {
	return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function base64ToBytes(base64: string) {
	const padded = base64.replace(/-/g, "+").replace(/_/g, "/");
	return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

async function currentSubscription() {
	const registration = await navigator.serviceWorker.getRegistration("/");
	return (await registration?.pushManager.getSubscription()) ?? null;
}

/** The address this device was saved under; set for as long as notifications are on here. */
const SAVED_KEY = "push-endpoint";

function toDevice(subscription: PushSubscription) {
	const { keys } = subscription.toJSON();
	return {
		endpoint: subscription.endpoint,
		p256dh: keys?.p256dh ?? "",
		auth: keys?.auth ?? "",
	};
}

/**
 * Whether this device gets the person's notifications. Browsers can change a device's
 * address at any time, so this also saves the new one when that happened.
 */
export async function syncThisDevice(): Promise<boolean> {
	if (!pushSupported()) return false;
	const subscription = await currentSubscription();
	if (!subscription) return false;
	const saved = localStorage.getItem(SAVED_KEY);
	const mine =
		(await isMyDevice(subscription.endpoint)) ||
		(saved !== null &&
			saved !== subscription.endpoint &&
			(await replaceDevice(saved, toDevice(subscription))));
	if (mine) localStorage.setItem(SAVED_KEY, subscription.endpoint);
	return mine;
}

/** Stops notifications on this device. Used when turning them off and on log out. */
export async function forgetThisDevice() {
	if (!pushSupported()) return;
	localStorage.removeItem(SAVED_KEY);
	const subscription = await currentSubscription();
	if (!subscription) return;
	await removeDevice(subscription.endpoint);
	await subscription.unsubscribe();
}

export type PushState = "loading" | "unsupported" | "needs-install" | "blocked" | "off" | "on";

/** Whether this device gets notifications, and turning that on or off. */
export function usePush(publicKey: string | null) {
	const [state, setState] = useState<PushState>("loading");

	useEffect(() => {
		let cancelled = false;
		const check = async (): Promise<PushState> => {
			if (!pushSupported()) return isIos() && !isInstalled() ? "needs-install" : "unsupported";
			if (Notification.permission === "denied") return "blocked";
			return (await syncThisDevice()) ? "on" : "off";
		};
		check()
			.catch((error): PushState => {
				console.error("Error checking notifications:", error);
				return "off";
			})
			.then((next) => {
				if (!cancelled) setState(next);
			});
		return () => {
			cancelled = true;
		};
	}, []);

	/** Returns false when it didn't work, other than by the person saying no. */
	const turnOn = async (): Promise<boolean> => {
		if (!publicKey) return false;
		const permission = await Notification.requestPermission();
		if (permission !== "granted") {
			setState(permission === "denied" ? "blocked" : "off");
			return true;
		}
		await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
		const registration = await navigator.serviceWorker.ready;
		// An old subscription can belong to someone else or to an earlier key.
		await (await registration.pushManager.getSubscription())?.unsubscribe();
		// Some browsers never answer when their push service can't be reached.
		const subscription = await Promise.race([
			registration.pushManager.subscribe({
				userVisibleOnly: true,
				applicationServerKey: base64ToBytes(publicKey),
			}),
			new Promise<never>((_, reject) =>
				setTimeout(() => reject(new Error("Push service did not answer")), 20_000),
			),
		]);
		if (!(await saveDevice(toDevice(subscription)))) {
			await subscription.unsubscribe();
			return false;
		}
		localStorage.setItem(SAVED_KEY, subscription.endpoint);
		setState("on");
		return true;
	};

	const turnOff = async () => {
		await forgetThisDevice();
		setState("off");
	};

	return { state, turnOn, turnOff };
}
