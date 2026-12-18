ALTER TABLE public.daily_players ADD COLUMN paid boolean NOT NULL DEFAULT false;

DROP FUNCTION public.daily_players_private();
CREATE FUNCTION public.daily_players_private()
RETURNS TABLE (id uuid, discord_username text, notes text, paid boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.daily_require_staff();
  RETURN QUERY SELECT p.id, p.discord_username, p.notes, p.paid FROM public.daily_players p;
END $$;

CREATE FUNCTION public.daily_set_player_paid(p_id uuid, p_paid boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.daily_require_staff();
  IF p_paid IS NULL THEN RAISE EXCEPTION 'bad_paid'; END IF;
  UPDATE public.daily_players SET paid = p_paid, updated_at = now() WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'player_not_found'; END IF;
  PERFORM public.daily_bump();
END $$;

REVOKE EXECUTE ON FUNCTION public.daily_players_private(), public.daily_set_player_paid(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.daily_players_private(), public.daily_set_player_paid(uuid, boolean) TO authenticated;

CREATE TABLE public.daily_roster_post (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  message_ids text[] NOT NULL DEFAULT '{}',
  lock_token uuid,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.daily_roster_post TO service_role;
ALTER TABLE public.daily_roster_post ENABLE ROW LEVEL SECURITY;
INSERT INTO public.daily_roster_post (id) VALUES (true);