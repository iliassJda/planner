import { NextResponse } from "next/server";
import { replaceDevice } from "@/action/push";
import { getCurrentUser } from "@/lib/auth-guards";

/** Called by the service worker when the browser gives this device a new push address. */
export async function POST(request: Request) {
	if (!(await getCurrentUser())) return new NextResponse("Unauthorized", { status: 401 });

	const body = await request.json().catch(() => null);
	const saved =
		typeof body?.oldEndpoint === "string" &&
		(await replaceDevice(body.oldEndpoint, {
			endpoint: body.endpoint,
			p256dh: body.p256dh,
			auth: body.auth,
		}));
	return new NextResponse(null, { status: saved ? 204 : 400 });
}
