import { loadStudentDashboard } from "@/action/page-data";
import { getCurrentUser } from "@/lib/auth-guards";
import Dashboard from "./dashboard";

export default async function Page() {
	// The layout sends admins to /admin and tells unapproved accounts to wait.
	const user = await getCurrentUser();
	if (!user || user.role === "admin") return null;

	// Not awaited: the page shows at once and the data follows in the same response.
	return <Dashboard initial={loadStudentDashboard()} />;
}
