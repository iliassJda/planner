-- "Copy from Excel" in the planner. Applied to the live database on 2 January 2027.

-- Who a name in the manager's Excel stands for. Without an email the name is not copied.
CREATE TABLE IF NOT EXISTS public.excel_name (
	name text PRIMARY KEY,
	email text REFERENCES public."User" (email) ON DELETE CASCADE
);

-- One row: the link to the Excel and the store behind each cell colour.
CREATE TABLE IF NOT EXISTS public.excel_import (
	id boolean PRIMARY KEY DEFAULT true CHECK (id),
	link text,
	places jsonb NOT NULL DEFAULT '{}'
);

-- Only the service-role key (server side) may read or change these.
ALTER TABLE public.excel_name ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.excel_import ENABLE ROW LEVEL SECURITY;

-- Someone added by name signs in later with their own account: everything planned
-- for the name moves to the account, all or nothing.
CREATE OR REPLACE FUNCTION public.move_to_account(from_email text, to_email text)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
	person public."User"%ROWTYPE;
BEGIN
	SELECT * INTO person FROM public."User" WHERE email = from_email FOR UPDATE;
	IF NOT FOUND OR from_email NOT LIKE '%@employee.local' THEN
		RAISE EXCEPTION 'This person already has an account.';
	END IF;
	IF to_email LIKE '%@employee.local' THEN
		RAISE EXCEPTION 'This is not an account.';
	END IF;
	IF EXISTS (
		SELECT 1 FROM public.shifts a JOIN public.shifts b USING (shift_date)
		WHERE a.email = from_email AND b.email = to_email
	) THEN
		RAISE EXCEPTION 'Both have a shift on the same day.';
	END IF;

	UPDATE public."User"
	SET allowed = true,
		role_name = person.role_name,
		nickname = coalesce(nullif(person.nickname, ''), person.first_name),
		store_id = person.store_id,
		contract_hours = person.contract_hours
	WHERE email = to_email;
	IF NOT FOUND THEN
		RAISE EXCEPTION 'Unknown account.';
	END IF;

	UPDATE public.shifts SET email = to_email WHERE email = from_email;
	UPDATE public.excel_name SET email = to_email WHERE email = from_email;
	DELETE FROM public.timetable WHERE user_email = to_email;
	UPDATE public.timetable SET user_email = to_email WHERE user_email = from_email;
	DELETE FROM public."User" WHERE email = from_email;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.move_to_account(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.move_to_account(text, text) TO service_role;
