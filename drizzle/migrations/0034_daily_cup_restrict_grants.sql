REVOKE ALL ON public.daily_players, public.daily_drafts, public.daily_draft_entries, public.daily_sync FROM anon, authenticated;
GRANT SELECT (id, nickname, mmr, dotabuff_url, pos, active, created_at) ON public.daily_players TO anon, authenticated;
GRANT SELECT ON public.daily_drafts, public.daily_draft_entries, public.daily_sync TO anon, authenticated;