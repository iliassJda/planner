import { loadUserManagement } from "@/action/page-data";
import { getCurrentUser } from "@/lib/auth-guards";
import UserManagement from "./user-management";

export default async function Page() {
	// The layout already tells anyone else they have no access.
	if ((await getCurrentUser())?.role !== "admin") return null;

	// Not awaited: the page shows at once and the data follows in the same response.
	return <UserManagement initial={loadUserManagement()} />;
}
