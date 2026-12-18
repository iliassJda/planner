-- Applied to the live "Planner" project on 2026-12-18 (via Supabase MCP).
-- ai_generation_log was the only public table without Row Level Security,
-- so anyone with the public anon key could read or change it.
-- The app only uses this table with the service-role key, which bypasses RLS,
-- so app behaviour is unchanged. No rows were modified (26 before and after).
ALTER TABLE public.ai_generation_log ENABLE ROW LEVEL SECURITY;
