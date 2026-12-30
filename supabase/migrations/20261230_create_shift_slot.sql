-- Applied to the live "Planner" project on 2026-12-30 (via Supabase MCP).
-- The hours behind each time slot (morning, afternoon, whole day, regular staff),
-- editable by managers in the planner under Quick fill > Shift times.
-- A slot without a row uses the default in lib/shift-slots.ts, so the app also
-- works before this has been applied; only saving needs the table.
CREATE TABLE IF NOT EXISTS public.shift_slot (
	slot text PRIMARY KEY CHECK (slot IN ('regular', 'morning', 'afternoon', 'whole_day')),
	start_time time NOT NULL,
	end_time time NOT NULL,
	updated_at timestamptz NOT NULL DEFAULT now(),
	CHECK (end_time > start_time)
);

-- Only the service-role key (server side) may read or change it.
ALTER TABLE public.shift_slot ENABLE ROW LEVEL SECURITY;
