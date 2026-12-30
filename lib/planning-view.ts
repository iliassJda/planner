import type { RoleName, Shift } from "@/types";

/**
 * Why someone is absent (sick, vacation, recup) is between them and the manager.
 * Colleagues only learn that the person is not there: a row without a store.
 * A partly absent day keeps its working hours and loses the absence.
 */
export function hideAbsenceReasons(
	shifts: Shift[],
	viewer: { email: string; role: RoleName },
): Shift[] {
	if (viewer.role === "admin") return shifts;
	return shifts.map((shift) =>
		shift.email === viewer.email
			? shift
			: {
					...shift,
					absence_type: null,
					absence_hours: null,
					// Older absence rows keep the absent hours here.
					hours: shift.store_id == null ? 0 : shift.hours,
				},
	);
}

/** Shifts of colleagues in the same place, at least partly at the same time. */
export function shiftsAlongside(own: Shift, shifts: Shift[]): Shift[] {
	if (own.store_id == null) return [];
	return shifts.filter(
		(other) =>
			other.email !== own.email &&
			other.shift_date === own.shift_date &&
			other.store_id === own.store_id &&
			// "Other" is one store row for many places, told apart by this name.
			(other.custom_store_name || "") === (own.custom_store_name || "") &&
			other.start_time < own.end_time &&
			own.start_time < other.end_time,
	);
}
