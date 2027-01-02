"use client";

import { useState, useEffect, type Dispatch, type SetStateAction } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
	DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	UserCheck,
	UserX,
	Shield,
	Crown,
	CheckCircle,
	XCircle,
	MoreHorizontal,
	Pencil,
	UserPlus,
	Store,
	Clock3,
	RefreshCw,
	Search,
} from "lucide-react";
import { toast } from "sonner";
import { RoleName, Store as StoreType, User } from "@/types";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	getAllUsers,
	updateUserPermissions,
	updateUserStatus,
	changeNickname,
	createEmployee,
	assignUserStore,
	getTimetable,
	saveTimetable,
} from "@/action/supabase";
import { loadUserManagement } from "@/action/page-data";
import { initialOrFresh } from "@/lib/initial-data";
import { TimetableEntry } from "@/types";
import UserSkeleton from "@/components/user-skeleton";
import { useUser } from "@/context/user-context";

import { giveAccessAs } from "@/action/excel-import";
import { plain } from "@/lib/excel-import";
import { displayEmail, getInitials, hasAccount } from "@/help_functions";

type MenuAction = "admin" | "fix" | "student";

type UserAction = "accept" | "reject" | "makeAdmin" | "removeAdmin" | "makeFix" | "removeFix";

const nameOf = (user: User) => user.nickname || user.first_name;

/** What the confirmation says, so the manager knows the effect before clicking. */
function describeAction({ user, action }: { user: User; action: UserAction }) {
	const name = nameOf(user);
	switch (action) {
		case "accept":
			return {
				title: `Give ${name} access?`,
				text: "They join as a student and can send in their availability.",
				button: "Give access",
				done: `${name} has access`,
			};
		case "reject":
			return user.allowed
				? {
						title: `Remove ${name}'s access?`,
						text: "They can no longer use the app and leave the planner. You can give access back later.",
						button: "Remove access",
						done: `${name} no longer has access`,
						destructive: true,
					}
				: {
						title: `Delete ${name}'s account?`,
						text: "This removes the account and can't be undone. They can ask for access again by signing in.",
						button: "Delete account",
						done: `${name}'s account is deleted`,
						destructive: true,
					};
		case "makeAdmin":
			return {
				title: `Make ${name} an admin?`,
				text: "Admins can plan shifts, manage users and see everyone's availability.",
				button: "Make admin",
				done: `${name} is now an admin`,
			};
		case "removeAdmin":
			return {
				title: `Remove ${name} as admin?`,
				text: "They become a student and can no longer plan shifts or manage users.",
				button: "Remove admin",
				done: `${name} is now a student`,
				destructive: true,
			};
		case "makeFix":
			return {
				title: `Make ${name} an employee?`,
				text: "Employees have fixed days at a store and no longer send in availability. You choose the store next.",
				button: "Make employee",
				done: `${name} is now an employee`,
			};
		case "removeFix":
			return {
				title: `Make ${name} a student?`,
				text: "They send in their availability every week and are no longer scheduled on fixed days.",
				button: "Make student",
				done: `${name} is now a student`,
			};
	}
}

function getOptions(
	user: User,
	updatingUser: string | null,
	setConfirmAction: Dispatch<
		SetStateAction<{
			user: User;
			action: UserAction;
		} | null>
	>,
	menuType: MenuAction,
	setAssigningStore: Dispatch<SetStateAction<{ user: User; storeId: string } | null>>,
	openTimetable: (user: User) => void,
) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="sm"
					className="h-8 w-8 p-0"
					disabled={updatingUser === user.email}
				>
					<span className="sr-only">Open menu</span>
					<MoreHorizontal className="h-4 w-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-[180px]">
				{menuType === "admin" ? (
					<DropdownMenuItem onClick={() => setConfirmAction({ user, action: "removeAdmin" })}>
						<UserX className="mr-2 h-4 w-4 text-red-600 dark:text-red-400" />
						<span>Remove admin</span>
					</DropdownMenuItem>
				) : menuType === "fix" ? (
					<>
						<DropdownMenuItem onClick={() => setAssigningStore({ user, storeId: String(user.store_id ?? "none") })}>
							<Store className="mr-2 h-4 w-4 text-green-600 dark:text-green-400" />
							<span>Change store</span>
						</DropdownMenuItem>
						<DropdownMenuItem onClick={() => openTimetable(user)}>
							<Clock3 className="mr-2 h-4 w-4 text-yellow-600 dark:text-yellow-400" />
							<span>Change timetable</span>
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem onClick={() => setConfirmAction({ user, action: "makeAdmin" })}>
							<Crown className="mr-2 h-4 w-4 text-blue-600 dark:text-blue-400" />
							<span>Make admin</span>
						</DropdownMenuItem>
						<DropdownMenuItem onClick={() => setConfirmAction({ user, action: "removeFix" })}>
							<UserX className="mr-2 h-4 w-4 text-orange-600 dark:text-orange-400" />
							<span>Make student</span>
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem onClick={() => setConfirmAction({ user, action: "reject" })}>
							<XCircle className="mr-2 h-4 w-4 text-red-600 dark:text-red-400" />
							<span>Remove access</span>
						</DropdownMenuItem>
					</>
				) : (
					<>
						<DropdownMenuItem onClick={() => setConfirmAction({ user, action: "makeFix" })}>
							<Shield className="mr-2 h-4 w-4 text-purple-600 dark:text-purple-400" />
							<span>Make employee</span>
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem onClick={() => setConfirmAction({ user, action: "reject" })}>
							<UserX className="mr-2 h-4 w-4 text-red-600 dark:text-red-400" />
							<span>Remove access</span>
						</DropdownMenuItem>
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function makeUser(
	user: User,
	updatingUser: string | null,
	menuType: MenuAction,
	setConfirmAction: Dispatch<
		SetStateAction<{
			user: User;
			action: UserAction;
		} | null>
	>,
	setEditingUser: Dispatch<SetStateAction<{ user: User; nickname: string } | null>>,
	setAssigningStore: Dispatch<SetStateAction<{ user: User; storeId: string } | null>>,
	openTimetable: (user: User) => void,
	stores: StoreType[],
	isSelf: boolean,
) {
	const assignedStore =
		menuType === "fix" && user.store_id != null
			? stores.find((s) => s.id === user.store_id)
			: undefined;

	return (
		<div
			key={user.email}
			className="flex items-center justify-between gap-3 sm:gap-4 rounded-lg border p-3 sm:p-4"
		>
			<div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
				<Avatar className="h-8 w-8 sm:h-10 sm:w-10 shrink-0">
					<AvatarImage src={user.image} alt={user.first_name} referrerPolicy="no-referrer" />
					<AvatarFallback className="text-xs sm:text-sm">
						{getInitials(user.first_name)}
					</AvatarFallback>
				</Avatar>
				<div className="min-w-0 flex-1">
					<button
						type="button"
						onClick={() => setEditingUser({ user, nickname: user.nickname || user.first_name })}
						aria-label={`Change the name of ${nameOf(user)}`}
						className="group flex max-w-full items-center gap-1.5 text-left"
					>
						<p className="font-medium text-sm sm:text-base truncate transition-colors">
							{nameOf(user)}
							{isSelf && <span className="font-normal text-muted-foreground"> (you)</span>}
						</p>
						<Pencil className="h-3 w-3 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
					</button>
					<p className="text-xs sm:text-sm text-muted-foreground truncate">{displayEmail(user.email)}</p>
					{menuType === "fix" && (
						<p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs">
							<Store className="h-3 w-3 shrink-0" />
							{assignedStore ? (
								<span className="font-medium">{assignedStore.name}</span>
							) : (
								<span className="font-medium text-amber-700 dark:text-amber-400">No store yet</span>
							)}
							{user.contract_hours != null && (
								<span className="text-muted-foreground">· {user.contract_hours}h per week</span>
							)}
						</p>
					)}
				</div>
			</div>
			<div className="flex items-center gap-2 shrink-0">
				{!isSelf &&
					getOptions(
						user,
						updatingUser,
						setConfirmAction,
						menuType,
						setAssigningStore,
						openTimetable,
					)}
			</div>
		</div>
	);
}

type UserData = Awaited<ReturnType<typeof loadUserManagement>>;

export default function UserManagement({ initial }: { initial: Promise<UserData> }) {
	const me = useUser();
	const [search, setSearch] = useState("");
	const [users, setUsers] = useState<User[]>([]);
	const [loading, setLoading] = useState(true);
	const [updatingUser, setUpdatingUser] = useState<string | null>(null);
	const [editingUser, setEditingUser] = useState<{ user: User; nickname: string } | null>(null);
	const [addingEmployee, setAddingEmployee] = useState(false);
	const [newEmployeeNames, setNewEmployeeNames] = useState<string[]>([""]);

	const handleNameChange = (i: number, value: string) => {
		setNewEmployeeNames((prev) => {
			const next = [...prev];
			next[i] = value;
			const firstEmpty = next.findIndex((n) => !n.trim());
			if (firstEmpty === -1) return [...next, ""];
			return next.slice(0, firstEmpty + 1);
		});
	};

	const [confirmAction, setConfirmAction] = useState<{
		user: User;
		action: UserAction;
	} | null>(null);

	// Someone the manager already plans by name, when giving their account access.
	const [sameAs, setSameAs] = useState("nobody");
	const nameOnlyUsers = users.filter((u) => u.allowed && !hasAccount(u));
	const askToGiveAccess = (user: User) => {
		const sameName = nameOnlyUsers.filter((u) => plain(nameOf(u)) === plain(nameOf(user)));
		setSameAs(sameName.length === 1 ? sameName[0].email : "nobody");
		setConfirmAction({ user, action: "accept" });
	};

	const [assigningStore, setAssigningStore] = useState<{ user: User; storeId: string } | null>(
		null,
	);
	const [stores, setStores] = useState<StoreType[]>([]);

	const [assigningTimetable, setAssigningTimetable] = useState<User | null>(null);
	const [timetableEntries, setTimetableEntries] = useState<TimetableEntry[]>([]);
	const [timetableContractHours, setTimetableContractHours] = useState<string>("");
	const [timetableLoading, setTimetableLoading] = useState(false);

	const showUsers = (loaded: User[]) =>
		setUsers(loaded.toSorted((a, b) => nameOf(a).localeCompare(nameOf(b))));

	const fetchUsers = async () => showUsers(await getAllUsers());

	useEffect(() => {
		const load = async () => {
			const { users, stores } = await initialOrFresh(initial, loadUserManagement);
			showUsers(users);
			setStores(stores);
			setLoading(false);
		};
		load();
	}, [initial]);

	const handleConfirmAction = async () => {
		if (!confirmAction) return;
		const { user, action } = confirmAction;
		const { done } = describeAction(confirmAction);
		const roles: Partial<Record<UserAction, RoleName>> = {
			makeAdmin: "admin",
			removeAdmin: "student",
			makeFix: "fix",
			removeFix: "student",
		};
		const role = roles[action];
		setConfirmAction(null);
		setUpdatingUser(user.email);
		try {
			const result =
				action === "accept" && sameAs !== "nobody"
					? await giveAccessAs(user.email, sameAs)
					: role
				? await updateUserPermissions(user.email, role)
				: await updateUserStatus(user.email, action === "accept");
			if (!result) throw new Error("No user was updated");
			toast.success(done);
			await fetchUsers();
			if (action === "makeFix") {
				setAssigningStore({ user, storeId: String(user.store_id ?? "none") });
			}
		} catch (error) {
			console.error("Error updating user:", error);
			toast.error(`Couldn't update ${nameOf(user)}`);
		} finally {
			setUpdatingUser(null);
		}
	};

	const handleSaveNickname = async () => {
		if (!editingUser) return;
		const { user, nickname } = editingUser;
		setEditingUser(null);
		setUpdatingUser(user.email);
		try {
			const result = await changeNickname(user.email, nickname.trim());
			if (result) {
				toast.success("Name updated");
				await fetchUsers();
			} else {
				toast.error("Failed to update the name");
			}
		} catch (error) {
			console.error("Error updating nickname:", error);
			toast.error("Failed to update the name");
		} finally {
			setUpdatingUser(null);
		}
	};

	const handleCreateEmployee = async () => {
		const names = newEmployeeNames.map((n) => n.trim()).filter(Boolean);
		if (!names.length) return;
		setAddingEmployee(false);
		setNewEmployeeNames([""]);
		setUpdatingUser("__creating__");
		try {
			const results = await Promise.all(names.map((name) => createEmployee(name)));
			const succeeded = results.filter(Boolean).length;
			if (succeeded === names.length) {
				toast.success(
					names.length === 1 ? `Employee "${names[0]}" added` : `${names.length} employees added`,
				);
			} else {
				toast.error("Some employees could not be added");
			}
			await fetchUsers();
		} catch (error) {
			console.error("Error creating employees:", error);
			toast.error("Failed to add employees");
		} finally {
			setUpdatingUser(null);
		}
	};

	const openTimetable = (user: User) => {
		setAssigningTimetable(user);
		setTimetableEntries([]);
		setTimetableContractHours(user.contract_hours != null ? String(user.contract_hours) : "");
		setTimetableLoading(true);
	};

	useEffect(() => {
		if (!assigningTimetable) return;
		// Ignore an answer that arrives after another person's timetable was opened:
		// it would be saved under the wrong name.
		let cancelled = false;
		getTimetable(assigningTimetable.email)
			.then((rows) => {
				if (cancelled) return;
				setTimetableEntries(
					rows.map((r) => ({
						day_of_week: r.day_of_week,
						start_time: r.start_time,
						end_time: r.end_time,
						store_id: r.store_id ?? null,
					})),
				);
				setTimetableLoading(false);
			})
			.catch((error) => {
				if (cancelled) return;
				console.error("Error loading timetable:", error);
				toast.error("Couldn't load the timetable");
				setAssigningTimetable(null);
			});
		return () => {
			cancelled = true;
		};
	}, [assigningTimetable]);

	// Both times empty means "hours not decided yet", which is allowed.
	const timetableProblem = timetableEntries.some(
		(e) => (e.start_time || e.end_time) && !(e.start_time && e.end_time && e.start_time < e.end_time),
	)
		? "Each day needs an end time after its start time."
		: null;

	const handleSaveTimetable = async () => {
		if (!assigningTimetable) return;
		const contractHours = timetableContractHours ? Number(timetableContractHours) : null;
		setAssigningTimetable(null);
		setUpdatingUser(assigningTimetable.email);
		try {
			const ok = await saveTimetable(
				assigningTimetable.email,
				contractHours,
				timetableEntries.map((e) => ({
					day_of_week: e.day_of_week,
					start_time: e.start_time,
					end_time: e.end_time,
					store_id: e.store_id ?? null,
				})),
			);
			if (ok) {
				toast.success("Timetable saved");
				await fetchUsers();
			} else {
				toast.error("Failed to save timetable");
			}
		} catch {
			toast.error("Failed to save timetable");
		} finally {
			setUpdatingUser(null);
		}
	};

	const handleAssignStore = async () => {
		if (!assigningStore) return;
		const { user, storeId } = assigningStore;
		setAssigningStore(null);
		setUpdatingUser(user.email);
		try {
			const result = await assignUserStore(user.email, storeId === "none" ? null : Number(storeId));
			if (result) {
				toast.success(`Store saved for ${nameOf(user)}`);
				await fetchUsers();
			} else {
				toast.error("Failed to assign store");
			}
		} catch (error) {
			console.error("Error assigning store:", error);
			toast.error("Failed to assign store");
		} finally {
			setUpdatingUser(null);
		}
	};

	const query = search.trim().toLowerCase();
	const shownUsers = users.filter((user) =>
		[user.first_name, user.nickname, displayEmail(user.email)].some((text) =>
			text?.toLowerCase().includes(query),
		),
	);
	const pendingUsers = shownUsers.filter((user) => !user.allowed);
	const activeUsers = shownUsers.filter((user) => user.allowed);
	const nobodyFound = query ? "Nobody found" : null;

	const adminUsers = activeUsers.filter((user) => user.role === "admin");
	const fixUsers = activeUsers.filter((user) => user.role === "fix");
	const regularUsers = activeUsers.filter((user) => user.role === "student");

	const confirmDetails = confirmAction && describeAction(confirmAction);

	if (loading) {
		return <UserSkeleton />;
	}

	return (
		<div className="flex flex-col gap-6 p-2 sm:p-6">
			{/* Header */}
			<div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
				<div>
					<h1 className="text-2xl font-bold md:text-3xl">User Management</h1>
					<p className="text-muted-foreground">Give access, change roles and assign stores</p>
				</div>
				<div className="relative w-full sm:w-72">
					<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						type="search"
						aria-label="Search by name or email"
						placeholder="Search by name or email"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						className="pl-9"
					/>
				</div>
			</div>

			{/* Pending Users */}
			{pendingUsers.length > 0 && (
				<Card>
					<CardHeader>
						<CardTitle className="flex items-center gap-2">
							<UserX className="h-5 w-5 text-orange-600 dark:text-orange-400" />
							Waiting for access ({pendingUsers.length})
						</CardTitle>
						<CardDescription>They signed in, or their access was removed</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						{pendingUsers.map((user) => (
							<div
								key={user.email}
								className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 rounded-lg border p-3 sm:p-4"
							>
								<div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
									<Avatar className="h-8 w-8 sm:h-10 sm:w-10 shrink-0">
										<AvatarImage
											src={user.image}
											alt={user.first_name}
											referrerPolicy="no-referrer"
										/>
										<AvatarFallback className="text-xs sm:text-sm">
											{getInitials(user.first_name)}
										</AvatarFallback>
									</Avatar>
									<div className="min-w-0 flex-1">
										<p className="font-medium text-sm sm:text-base truncate">{nameOf(user)}</p>
										<p className="text-xs sm:text-sm text-muted-foreground truncate">
											{displayEmail(user.email)}
										</p>
									</div>
								</div>
								<div className="flex items-center gap-2 shrink-0">
									<Button
										variant="outline"
										size="sm"
										onClick={() => askToGiveAccess(user)}
										disabled={updatingUser === user.email}
									>
										{updatingUser === user.email ? (
											"Processing..."
										) : (
											<>
												<CheckCircle className="mr-1 sm:mr-2 h-3 w-3 sm:h-4 sm:w-4" />
												Give access
											</>
										)}
									</Button>
									<Button
										variant="outline"
										size="sm"
										onClick={() => setConfirmAction({ user, action: "reject" })}
										disabled={updatingUser === user.email}
									>
										<XCircle className="mr-1 sm:mr-2 h-3 w-3 sm:h-4 sm:w-4" />
										Delete
									</Button>
								</div>
							</div>
						))}
					</CardContent>
				</Card>
			)}

			{/* Active Users */}
			<div className="grid gap-6 xl:grid-cols-3">
				{/* Administrators */}
				<Card>
					<CardHeader>
						<CardTitle className="flex items-center gap-2">
							<Crown className="h-5 w-5 text-blue-600 dark:text-blue-400" />
							Administrators ({adminUsers.length})
						</CardTitle>
						<CardDescription>Plan shifts and manage users</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						{adminUsers.length === 0 ? (
							<p className="text-sm text-muted-foreground">{nobodyFound ?? "No administrators yet"}</p>
						) : (
							adminUsers.map((user) =>
								makeUser(
									user,
									updatingUser,
									"admin",
									setConfirmAction,
									setEditingUser,
									setAssigningStore,
									openTimetable,
									stores,
									user.email === me?.email,
								),
							)
						)}
					</CardContent>
				</Card>

				{/* Fix Users */}
				<Card>
					<CardHeader>
						<div className="flex items-center justify-between">
							<CardTitle className="flex items-center gap-2">
								<Shield className="h-5 w-5 text-purple-600 dark:text-purple-400" />
								Employees ({fixUsers.length})
							</CardTitle>
							<Button
								variant="outline"
								size="sm"
								onClick={() => setAddingEmployee(true)}
								disabled={updatingUser === "__creating__"}
							>
								<UserPlus className="h-4 w-4" />
								Add
							</Button>
						</div>
						<CardDescription>Fixed days at their own store</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						{fixUsers.length === 0 ? (
							<p className="text-sm text-muted-foreground">{nobodyFound ?? "No employees yet"}</p>
						) : (
							fixUsers.map((user) =>
								makeUser(
									user,
									updatingUser,
									"fix",
									setConfirmAction,
									setEditingUser,
									setAssigningStore,
									openTimetable,
									stores,
									user.email === me?.email,
								),
							)
						)}
					</CardContent>
				</Card>

				{/* Regular Users */}
				<Card>
					<CardHeader>
						<CardTitle className="flex items-center gap-2">
							<UserCheck className="h-5 w-5 text-green-600 dark:text-green-400" />
							Students ({regularUsers.length})
						</CardTitle>
						<CardDescription>Send in their availability every week</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						{regularUsers.length === 0 ? (
							<p className="text-sm text-muted-foreground">{nobodyFound ?? "No students yet"}</p>
						) : (
							regularUsers.map((user) =>
								makeUser(
									user,
									updatingUser,
									"student",
									setConfirmAction,
									setEditingUser,
									setAssigningStore,
									openTimetable,
									stores,
									user.email === me?.email,
								),
							)
						)}
					</CardContent>
				</Card>
			</div>

			{/* Add Employee Dialog */}
			<Dialog
				open={addingEmployee}
				onOpenChange={(open) => {
					setAddingEmployee(open);
					if (!open) setNewEmployeeNames([""]);
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Add Employees</DialogTitle>
						<DialogDescription>
							For planning people who don&apos;t sign in to the app themselves.
						</DialogDescription>
					</DialogHeader>
					<div className="flex flex-col gap-2">
						{newEmployeeNames.map((name, i) => (
							<Input
								key={i}
								value={name}
								onChange={(e) => handleNameChange(i, e.target.value)}
								onKeyDown={(e) => e.key === "Enter" && handleCreateEmployee()}
								placeholder="Employee name"
								autoFocus={i === 0}
								className="animate-in fade-in-0 slide-in-from-top-2 duration-200"
							/>
						))}
					</div>
					<DialogFooter>
						<Button variant="outline" onClick={() => setAddingEmployee(false)}>
							Cancel
						</Button>
						<Button
							onClick={handleCreateEmployee}
							disabled={!newEmployeeNames.some((n) => n.trim())}
						>
							Add
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{/* Edit Username Dialog */}
			<Dialog open={!!editingUser} onOpenChange={() => setEditingUser(null)}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Change name</DialogTitle>
						<DialogDescription>
							The name shown in the planner for <strong>{editingUser?.user.first_name}</strong>.
						</DialogDescription>
					</DialogHeader>
					<Input
						value={editingUser?.nickname ?? ""}
						onChange={(e) =>
							setEditingUser((prev) => prev && { ...prev, nickname: e.target.value })
						}
						onKeyDown={(e) => e.key === "Enter" && handleSaveNickname()}
						placeholder="Name"
					/>
					<DialogFooter>
						<Button variant="outline" onClick={() => setEditingUser(null)}>
							Cancel
						</Button>
						<Button onClick={handleSaveNickname} disabled={!editingUser?.nickname.trim()}>
							Save
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{/* Confirmation Dialog */}
			<Dialog open={!!confirmAction} onOpenChange={() => setConfirmAction(null)}>
				<DialogContent>
					{confirmDetails && (
						<>
							<DialogHeader>
								<DialogTitle>{confirmDetails.title}</DialogTitle>
								<DialogDescription>{confirmDetails.text}</DialogDescription>
							</DialogHeader>
							{confirmAction.action === "accept" && nameOnlyUsers.length > 0 && (
								<div className="space-y-2">
									<Label htmlFor="same-as">Already in the planner by name?</Label>
									<Select value={sameAs} onValueChange={setSameAs}>
										<SelectTrigger id="same-as" className="w-full">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="nobody">No, this is someone new</SelectItem>
											{nameOnlyUsers.map((u) => (
												<SelectItem key={u.email} value={u.email}>
													Yes, this is {nameOf(u)}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
									{sameAs !== "nobody" && (
										<p className="text-sm text-muted-foreground">
											Shifts, role and timetable move to this account.
										</p>
									)}
								</div>
							)}
							<DialogFooter className="gap-2 sm:gap-2">
								<Button variant="outline" onClick={() => setConfirmAction(null)}>
									Cancel
								</Button>
								<Button
									variant={confirmDetails.destructive ? "destructive" : "default"}
									onClick={handleConfirmAction}
									disabled={!!updatingUser}
								>
									{confirmDetails.button}
								</Button>
							</DialogFooter>
						</>
					)}
				</DialogContent>
			</Dialog>

			{/* Assign Store Dialog */}
			<Dialog open={!!assigningStore} onOpenChange={() => setAssigningStore(null)}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Change store</DialogTitle>
						<DialogDescription>
							Select the store for{" "}
							<strong>{assigningStore?.user.nickname || assigningStore?.user.first_name}</strong>.
						</DialogDescription>
					</DialogHeader>
					<Select
						value={assigningStore?.storeId ?? ""}
						onValueChange={(value) =>
							setAssigningStore((prev) => prev && { ...prev, storeId: value })
						}
					>
						<SelectTrigger>
							<SelectValue placeholder="Select a store" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="none">No store</SelectItem>
							{stores.map((store) => (
								<SelectItem key={store.id} value={String(store.id)}>
									{store.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<DialogFooter>
						<Button variant="outline" onClick={() => setAssigningStore(null)}>
							Cancel
						</Button>
						<Button
							onClick={handleAssignStore}
							disabled={!assigningStore?.storeId || !!updatingUser}
						>
							{updatingUser ? "Saving..." : "Save"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{/* Timetable Dialog */}
			<Dialog
				open={!!assigningTimetable}
				onOpenChange={(open) => {
					if (!open) setAssigningTimetable(null);
				}}
			>
				<DialogContent className="max-w-lg flex flex-col max-h-[90vh]">
					<DialogHeader>
						<DialogTitle>Change timetable</DialogTitle>
						<DialogDescription>
							Set the weekly schedule for{" "}
							<strong>
								{assigningTimetable?.nickname || assigningTimetable?.first_name}
							</strong>
							.
						</DialogDescription>
					</DialogHeader>

					<div className="overflow-y-auto flex-1 space-y-4 pr-1">
						{timetableLoading ? (
							<div className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground">
								<RefreshCw className="h-6 w-6 animate-spin text-primary" />
								<p className="text-sm">Loading timetable…</p>
							</div>
						) : (
							<>
								{/* Contract hours */}
								<div className="space-y-1.5">
									<Label className="text-sm font-medium">Contract hours / week</Label>
									<Input
										type="number"
										min={0}
										max={60}
										step={0.5}
										placeholder="e.g. 38"
										value={timetableContractHours}
										onChange={(e) => setTimetableContractHours(e.target.value)}
									/>
								</div>

								{/* Day rows */}
								<div className="space-y-2">
									<Label className="text-sm font-medium">Working days</Label>
							{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(
								(dayName, idx) => {
									const entry = timetableEntries.find((e) => e.day_of_week === idx);
									const checked = !!entry;
									const hoursUndecided = checked && !entry.start_time && !entry.end_time;
									return (
										<div key={idx} className="rounded-lg border p-3 space-y-2">
											<div className="flex items-center gap-2">
												<Checkbox
													id={`day-${idx}`}
													checked={checked}
													onCheckedChange={(val) => {
														if (val) {
															setTimetableEntries((prev) => [
																...prev,
																{
																	day_of_week: idx,
																	start_time: "09:00",
																	end_time: "17:00",
																	store_id: assigningTimetable?.store_id ?? null,
																},
															]);
														} else {
															setTimetableEntries((prev) =>
																prev.filter((e) => e.day_of_week !== idx),
															);
														}
													}}
												/>
												<label
													htmlFor={`day-${idx}`}
													className="text-sm font-medium cursor-pointer"
												>
													{dayName}
												</label>
											</div>
											{checked && entry && (
												<div className="grid grid-cols-2 gap-2 pl-6">
													<div className="col-span-2 flex items-center gap-2">
														<Checkbox
															id={`day-${idx}-hours-undecided`}
															checked={hoursUndecided}
															onCheckedChange={(val) =>
																setTimetableEntries((prev) =>
																	prev.map((en) =>
																		en.day_of_week === idx
																			? {
																					...en,
																					start_time: val ? "" : "09:00",
																					end_time: val ? "" : "17:00",
																				}
																			: en,
																	),
																)
															}
														/>
														<label
															htmlFor={`day-${idx}-hours-undecided`}
															className="text-xs text-muted-foreground cursor-pointer"
														>
															Hours not decided yet
														</label>
													</div>
													{hoursUndecided ? (
														<p className="col-span-2 text-xs text-muted-foreground">
															Marked as a working day — hours can be set later.
														</p>
													) : (
														<>
															<div className="space-y-1">
																<Label className="text-xs text-muted-foreground">Start</Label>
																<Input
																	type="time"
																	value={entry.start_time}
																	onChange={(e) =>
																		setTimetableEntries((prev) =>
																			prev.map((en) =>
																				en.day_of_week === idx
																					? { ...en, start_time: e.target.value }
																					: en,
																			),
																		)
																	}
																/>
															</div>
															<div className="space-y-1">
																<Label className="text-xs text-muted-foreground">End</Label>
																<Input
																	type="time"
																	value={entry.end_time}
																	onChange={(e) =>
																		setTimetableEntries((prev) =>
																			prev.map((en) =>
																				en.day_of_week === idx
																					? { ...en, end_time: e.target.value }
																					: en,
																			),
																		)
																	}
																/>
															</div>
														</>
													)}
													<div className="col-span-2 space-y-1">
														<Label className="text-xs text-muted-foreground">
															Store override (optional)
														</Label>
														<Select
															value={entry.store_id != null ? String(entry.store_id) : "__default__"}
															onValueChange={(val) =>
																setTimetableEntries((prev) =>
																	prev.map((en) =>
																		en.day_of_week === idx
																			? {
																					...en,
																					store_id:
																						val === "__default__" ? null : Number(val),
																				}
																			: en,
																	),
																)
															}
														>
															<SelectTrigger>
																<SelectValue placeholder="Default store" />
															</SelectTrigger>
															<SelectContent>
																<SelectItem value="__default__">Default store</SelectItem>
																{stores.map((s) => (
																	<SelectItem key={s.id} value={String(s.id)}>
																		{s.name}
																	</SelectItem>
																))}
															</SelectContent>
														</Select>
													</div>
												</div>
											)}
										</div>
									);
								},
							)}
						</div>
							</>
						)}
					</div>

					{timetableProblem && (
						<p role="alert" className="text-sm text-destructive">
							{timetableProblem}
						</p>
					)}
					<DialogFooter>
						<Button variant="outline" onClick={() => setAssigningTimetable(null)}>
							Cancel
						</Button>
						<Button onClick={handleSaveTimetable} disabled={!!updatingUser || timetableLoading || !!timetableProblem}>
							{updatingUser ? "Saving..." : "Save"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
