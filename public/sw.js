// Shows notifications and opens the right page when one is tapped.
// It caches nothing on purpose, so the app is always the current version.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
	let data = {};
	try {
		data = event.data ? event.data.json() : {};
	} catch {
		// Browsers require a notification for every push, so show the default one.
	}
	event.waitUntil(
		self.registration.showNotification(data.title || "Neuhaus Planner", {
			body: data.body || "",
			icon: "/icon-192.png",
			tag: data.tag,
			// Ring again when it replaces an earlier one with the same tag.
			renotify: Boolean(data.tag),
			data: { url: data.url || "/dashboard" },
		}),
	);
});

// The browser gave this device a new address: tell the server, or messages stop arriving.
self.addEventListener("pushsubscriptionchange", (event) => {
	const old = event.oldSubscription;
	// Without the old address the app fixes it the next time it is opened.
	if (!old) return;
	event.waitUntil(
		(async () => {
			const next =
				event.newSubscription ||
				(await self.registration.pushManager.subscribe({
					userVisibleOnly: true,
					applicationServerKey: old.options.applicationServerKey,
				}));
			const { endpoint, keys } = next.toJSON();
			await fetch("/api/push/renew", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ oldEndpoint: old.endpoint, endpoint, ...keys }),
			});
		})(),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	const target = new URL(event.notification.data?.url || "/dashboard", self.location.origin);
	if (target.origin !== self.location.origin) return;
	// Always a new window or tab: reusing one could throw away unsaved changes.
	event.waitUntil(self.clients.openWindow(target.href));
});
