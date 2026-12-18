CREATE FUNCTION public.daily_public_players()
RETURNS TABLE(id uuid, nickname text, mmr integer, dotabuff_url text, pos smallint, active boolean, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.nickname, p.mmr, p.dotabuff_url, p.pos, p.active, p.created_at FROM public.daily_players p;
$$;

CREATE FUNCTION public.daily_public_drafts()
RETURNS TABLE(id uuid, title text, status text, pick_order text, team_size integer, pick_seconds integer, first_team text,
  captain_a_player uuid, captain_b_player uuid, turn_override text, turn_started_at timestamptz, paused_remaining integer,
  created_at timestamptz, started_at timestamptz, completed_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT d.id, d.title, d.status, d.pick_order, d.team_size, d.pick_seconds, d.first_team,
    d.captain_a_player, d.captain_b_player, d.turn_override, d.turn_started_at, d.paused_remaining,
    d.created_at, d.started_at, d.completed_at FROM public.daily_drafts d;
$$;

CREATE FUNCTION public.daily_public_entries(p_draft uuid)
RETURNS TABLE(id uuid, draft_id uuid, player_id uuid, nickname text, mmr integer, pos smallint, team text,
  is_captain boolean, pick_no integer, picked_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.id, e.draft_id, e.player_id, e.nickname, e.mmr, e.pos, e.team, e.is_captain, e.pick_no, e.picked_at
  FROM public.daily_draft_entries e WHERE e.draft_id = p_draft;
$$;

REVOKE ALL ON FUNCTION public.daily_public_players(), public.daily_public_drafts(), public.daily_public_entries(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.daily_public_players(), public.daily_public_drafts(), public.daily_public_entries(uuid) TO anon, authenticated, service_role;

DROP POLICY "daily players public read" ON public.daily_players;
DROP POLICY "daily drafts public read" ON public.daily_drafts;
DROP POLICY "daily entries public read" ON public.daily_draft_entries;
REVOKE ALL ON public.daily_players, public.daily_drafts, public.daily_draft_entries FROM anon, authenticated;