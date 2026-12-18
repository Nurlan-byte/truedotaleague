REVOKE SELECT ON public.daily_drafts FROM anon, authenticated;
GRANT SELECT (id, title, status, pick_order, team_size, pick_seconds, first_team, captain_a_player, captain_b_player,
  turn_override, turn_started_at, paused_remaining, created_at, started_at, completed_at)
  ON public.daily_drafts TO anon, authenticated;