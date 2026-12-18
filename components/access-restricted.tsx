import {
	Card,
	CardHeader,
	CardTitle,
	CardDescription,
	CardContent,
	CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { User } from "@/types";

/**
 * "pending": signed in, but no manager has approved the account yet. This is
 * what every new user sees after their first sign-in, so it must not read as
 * an error.
 * "forbidden": an approved account on a page its role can't open (a student
 * on an admin page).
 */
type Reason = "pending" | "forbidden";

export default function Restricted({ user, reason = "pending" }: { user: User; reason?: Reason }) {
	const pending = reason === "pending";

	return (
		<div className="flex flex-1 items-center justify-center p-6">
			<Card className="w-full max-w-xl">
				<CardHeader>
					<CardTitle>
						{pending ? "Waiting for approval" : "This page is for managers"}
					</CardTitle>
					<CardDescription>
						{pending
							? "Your account is created. A manager needs to approve it before you can see the planning."
							: "Your account doesn't have access to this page."}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<p className="text-sm text-muted-foreground">
						{pending ? (
							<>
								If it&rsquo;s taking a while, ask your manager to approve{" "}
								<strong>{user.email}</strong> in User Management, then reload this page.
							</>
						) : (
							<>
								You are signed in as <strong>{user.email}</strong>. If you should have manager
								access, ask an admin to change your role.
							</>
						)}
					</p>
				</CardContent>
				<CardFooter className="gap-2">
					<Button asChild variant="default">
						<Link href={pending ? "/" : "/dashboard"}>
							{pending ? "Back to home" : "Go to your dashboard"}
						</Link>
					</Button>
				</CardFooter>
			</Card>
		</div>
	);
}
