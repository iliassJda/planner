import { getCurrentUser, isDeveloperEmail } from "@/lib/auth-guards";
import SupportShortcut from "@/components/support-shortcut";

/**
 * Adds the "S" shortcut to support triage, for DEVELOPER_EMAILS only. Decided
 * while the page is built, so nobody's browser has to ask for it afterwards.
 */
export default async function DeveloperShortcut() {
	const user = await getCurrentUser();
	return user && isDeveloperEmail(user.email) ? <SupportShortcut /> : null;
}
