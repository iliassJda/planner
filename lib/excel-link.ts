import { MAX_EXCEL_BYTES } from "@/lib/excel-import";

/**
 * Downloads the manager's planning from Google Sheets. Server only.
 *
 * The address comes from a form field, so it is never fetched as typed: only the
 * sheet's id is taken from it, and redirects may not leave Google.
 */

/** Where Google serves a shared sheet as an Excel file, or null for any other link. */
export function downloadUrl(link: string): string | null {
	let url: URL;
	try {
		url = new URL(link.trim());
	} catch {
		return null;
	}
	if (url.protocol !== "https:" || url.hostname !== "docs.google.com") return null;
	const id = /^\/spreadsheets\/(?:u\/\d+\/)?d\/(e\/)?([\w-]{20,})(?:\/|$)/.exec(url.pathname);
	if (!id) return null;
	const base = "https://docs.google.com/spreadsheets/d";
	// "Publish to web" links have their own kind of id.
	return id[1] ? `${base}/e/${id[2]}/pub?output=xlsx` : `${base}/${id[2]}/export?format=xlsx`;
}

const isGoogle = (url: URL) =>
	url.protocol === "https:" &&
	(url.hostname === "docs.google.com" || url.hostname.endsWith(".googleusercontent.com"));

/** The file, or what the manager can do about it. */
export async function downloadExcel(
	link: string,
): Promise<{ data: ArrayBuffer } | { problem: string }> {
	const start = downloadUrl(link);
	if (!start) return { problem: "This is not a link to a Google Sheet. You can upload a file instead." };

	const notShared = {
		problem: "The app can't open this sheet. In Google Sheets, share it with anyone who has the link.",
	};
	const signal = AbortSignal.timeout(30_000);
	let url = new URL(start);
	for (let hops = 0; hops < 5; hops++) {
		const response = await fetch(url, { redirect: "manual", signal, cache: "no-store" });
		const next = response.headers.get("location");
		if (response.status >= 300 && response.status < 400 && next) {
			url = new URL(next, url);
			if (!isGoogle(url)) return notShared;
			continue;
		}
		// A sheet that isn't shared answers with a sign-in page.
		if (!response.ok || !response.headers.get("content-type")?.includes("spreadsheetml")) {
			return notShared;
		}
		const tooBig = { problem: "This Excel is too big to open." };
		if (Number(response.headers.get("content-length")) > MAX_EXCEL_BYTES) return tooBig;
		const data = await response.arrayBuffer();
		return data.byteLength > MAX_EXCEL_BYTES ? tooBig : { data };
	}
	return notShared;
}
