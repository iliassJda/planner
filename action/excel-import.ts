"use server";

import { randomUUID } from "crypto";
import { supabaseAdmin } from "@/utils/supabase/admin";
import { requireAdmin } from "@/lib/auth-guards";
import { readExcelFile, type ExcelWeek } from "@/lib/excel-import";
import { downloadExcel } from "@/lib/excel-link";

/** What the app remembers from earlier times the Excel was copied. */
export type ExcelMemory = {
	link: string;
	/** Row key to email, or "skip". */
	people: Record<string, string>;
	/** Cell colour to store. */
	places: Record<string, number>;
};

async function getExcelMemory(): Promise<ExcelMemory> {
	await requireAdmin();

	const [names, settings] = await Promise.all([
		supabaseAdmin.from("excel_name").select("name, email"),
		supabaseAdmin.from("excel_import").select("link, places").maybeSingle(),
	]);
	if (names.error) throw new Error(names.error.message);
	if (settings.error) throw new Error(settings.error.message);
	return {
		link: settings.data?.link ?? "",
		people: Object.fromEntries(names.data.map((n) => [n.name, n.email ?? "skip"])),
		places: settings.data?.places ?? {},
	};
}

/** The weeks in a shared Google Sheet. Remembers the link once it works. */
async function readExcelLink(
	link: string,
): Promise<{ weeks: ExcelWeek[] } | { problem: string }> {
	await requireAdmin();

	try {
		const file = await downloadExcel(link);
		if ("problem" in file) return file;
		const weeks = await readExcelFile(file.data);
		const { error } = await supabaseAdmin
			.from("excel_import")
			.upsert({ id: true, link: link.trim() });
		if (error) console.error("Error remembering the Excel link:", error.message);
		return { weeks };
	} catch (error) {
		console.error("Error reading the Excel link:", error);
		return { problem: "The sheet couldn't be opened. Please try again, or upload a file." };
	}
}

/**
 * Everything that must exist before the shifts can be saved: new people, missing
 * weeks and the remembered choices. Returns each row key's email, or "skip".
 * Saving the shifts themselves goes through `saveWeekSchedule`.
 */
async function prepareExcelImport(input: {
	people: { key: string; choice: string; name: string; isStudent: boolean }[];
	places: Record<string, number>;
	weeks: { id: string }[];
}): Promise<Record<string, string>> {
	await requireAdmin();

	const weeks = input.weeks.map(({ id }) => {
		const match = /^(\d{4})-(\d{1,2})$/.exec(id);
		if (!match) throw new Error("Unknown week.");
		const number = Number(match[2]);
		// Closed: copying a planning must not ask students for their availability.
		return {
			id,
			year: Number(match[1]),
			week_number: number,
			week_label: `Week ${number}`,
			is_active: false,
		};
	});

	const added = input.people
		.filter((p) => p.choice === "new")
		.map((p) => ({
			key: p.key,
			user: {
				first_name: p.name.trim(),
				email: `${randomUUID()}@employee.local`,
				image: "",
				allowed: true,
				role_name: p.isStudent ? "student" : "fix",
			},
		}));
	const emails: Record<string, string> = Object.fromEntries(
		input.people.map((p) => [
			p.key,
			added.find((a) => a.key === p.key)?.user.email ?? p.choice,
		]),
	);

	if (weeks.length > 0) {
		const { error } = await supabaseAdmin
			.from("Week")
			.upsert(weeks, { onConflict: "id", ignoreDuplicates: true });
		if (error) throw new Error(error.message);
	}
	if (added.length > 0) {
		const { error } = await supabaseAdmin.from("User").insert(added.map((a) => a.user));
		if (error) throw new Error(error.message);
	}

	const { error: namesError } = await supabaseAdmin.from("excel_name").upsert(
		Object.entries(emails).map(([name, email]) => ({
			name,
			email: email === "skip" ? null : email,
		})),
	);
	if (namesError) {
		// Without the names, trying again would add the same people a second time.
		if (added.length > 0) {
			await supabaseAdmin
				.from("User")
				.delete()
				.in(
					"email",
					added.map((a) => a.user.email),
				);
		}
		throw new Error(namesError.message);
	}

	const { error: placesError } = await supabaseAdmin
		.from("excel_import")
		.upsert({ id: true, places: input.places });
	// Only saves the manager a click next time, so no reason to stop here.
	if (placesError) console.error("Error remembering the colours:", placesError.message);

	return emails;
}

/**
 * Gives an account access as someone who is already in the planner by name only.
 * Their shifts, role, store and timetable move along.
 */
async function giveAccessAs(accountEmail: string, nameOnlyEmail: string): Promise<boolean> {
	await requireAdmin();

	const { error } = await supabaseAdmin.rpc("move_to_account", {
		from_email: nameOnlyEmail,
		to_email: accountEmail,
	});
	if (error) console.error("Error linking an account:", error.message);
	return !error;
}

export { getExcelMemory, readExcelLink, prepareExcelImport, giveAccessAs };
