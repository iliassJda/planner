-- Applied to production on 2026-12-31, before deploying the code that uses it: without
-- "Week".published_at the app treats every week as a draft.

-- Draft and publish: students only see a week's shifts once this is set.
ALTER TABLE public."Week" ADD COLUMN IF NOT EXISTS published_at timestamptz;
-- When the manager last reminded students who hadn't replied.
ALTER TABLE public."Week" ADD COLUMN IF NOT EXISTS reminded_at timestamptz;

-- Weeks that already have shifts were visible on save, so they stay visible.
UPDATE public."Week" w
SET published_at = now()
WHERE published_at IS NULL
	AND EXISTS (
		SELECT 1 FROM public.shifts s
		WHERE to_char(to_date(s.shift_date, 'YYYY-MM-DD'), 'IYYY-') ||
			to_char(to_date(s.shift_date, 'YYYY-MM-DD'), 'IW')::int = w.year || '-' || w.week_number
	);

-- One row per phone or browser that turned notifications on.
CREATE TABLE IF NOT EXISTS public.push_subscription (
	endpoint text PRIMARY KEY CHECK (endpoint LIKE 'https://%'),
	email text NOT NULL REFERENCES public."User" (email) ON DELETE CASCADE,
	p256dh text NOT NULL,
	auth text NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscription_email_idx ON public.push_subscription (email);

-- What someone does not want to hear about. No row means everything is on.
CREATE TABLE IF NOT EXISTS public.notification_setting (
	email text PRIMARY KEY REFERENCES public."User" (email) ON DELETE CASCADE,
	muted text[] NOT NULL DEFAULT '{}'
		CHECK (muted <@ ARRAY['shifts', 'weeks', 'template', 'reminder'])
);

-- Only the service-role key (server side) may read or change these.
ALTER TABLE public.push_subscription ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_setting ENABLE ROW LEVEL SECURITY;
