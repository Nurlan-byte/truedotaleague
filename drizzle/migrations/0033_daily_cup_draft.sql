CREATE TABLE public.daily_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nickname text NOT NULL CHECK (length(btrim(nickname)) BETWEEN 1 AND 40),
  discord_username text NOT NULL DEFAULT '' CHECK (length(discord_username) <= 40),
  mmr int NOT NULL DEFAULT 0 CHECK (mmr BETWEEN 0 AND 20000),
  dotabuff_url text NOT NULL DEFAULT '' CHECK (length(dotabuff_url) <= 300),
  pos smallint CHECK (pos BETWEEN 1 AND 5),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 500),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.daily_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 80),
  status text NOT NULL DEFAULT 'setup' CHECK (status IN ('setup','live','paused','completed')),
  pick_order text NOT NULL DEFAULT 'snake' CHECK (pick_order IN ('snake','alternate')),
  team_size int NOT NULL DEFAULT 5 CHECK (team_size BETWEEN 2 AND 10),
  pick_seconds int NOT NULL DEFAULT 60 CHECK (pick_seconds BETWEEN 10 AND 600),
  first_team text NOT NULL DEFAULT 'A' CHECK (first_team IN ('A','B')),
  captain_a_player uuid REFERENCES public.daily_players(id) ON DELETE SET NULL,
  captain_b_player uuid REFERENCES public.daily_players(id) ON DELETE SET NULL,
  captain_a_user uuid,
  captain_b_user uuid,
  turn_override text CHECK (turn_override IN ('A','B')),
  turn_started_at timestamptz,
  paused_remaining int,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz
);
CREATE UNIQUE INDEX daily_drafts_one_open ON public.daily_drafts ((true)) WHERE status <> 'completed';
CREATE INDEX daily_drafts_captain_a_idx ON public.daily_drafts (captain_a_player);
CREATE INDEX daily_drafts_captain_b_idx ON public.daily_drafts (captain_b_player);
CREATE INDEX daily_drafts_created_idx ON public.daily_drafts (created_at DESC);

CREATE TABLE public.daily_draft_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES public.daily_drafts(id) ON DELETE CASCADE,
  player_id uuid REFERENCES public.daily_players(id) ON DELETE SET NULL,
  nickname text NOT NULL,
  mmr int NOT NULL DEFAULT 0,
  pos smallint,
  team text CHECK (team IN ('A','B')),
  is_captain boolean NOT NULL DEFAULT false,
  pick_no int,
  picked_at timestamptz,
  UNIQUE (draft_id, player_id),
  UNIQUE (draft_id, pick_no)
);
CREATE INDEX daily_draft_entries_draft_idx ON public.daily_draft_entries (draft_id);
CREATE INDEX daily_draft_entries_player_idx ON public.daily_draft_entries (player_id);

CREATE TABLE public.daily_sync (
  id int PRIMARY KEY CHECK (id = 1),
  revision bigint NOT NULL DEFAULT 0
);
INSERT INTO public.daily_sync (id, revision) VALUES (1, 0);

GRANT SELECT (id, nickname, mmr, dotabuff_url, pos, active, created_at) ON public.daily_players TO anon, authenticated;
GRANT SELECT ON public.daily_drafts, public.daily_draft_entries, public.daily_sync TO anon, authenticated;
GRANT ALL ON public.daily_players, public.daily_drafts, public.daily_draft_entries, public.daily_sync TO service_role;

ALTER TABLE public.daily_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_draft_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_sync ENABLE ROW LEVEL SECURITY;

CREATE POLICY "daily players public read" ON public.daily_players FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "daily drafts public read" ON public.daily_drafts FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "daily entries public read" ON public.daily_draft_entries FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "daily sync public read" ON public.daily_sync FOR SELECT TO anon, authenticated USING (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_sync;

CREATE FUNCTION public.daily_is_staff(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _uid IS NOT NULL AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role IN ('admin','moderator'))
$$;

CREATE FUNCTION public.daily_require_staff()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.daily_is_staff(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
END $$;

CREATE FUNCTION public.daily_bump()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.daily_sync SET revision = revision + 1 WHERE id = 1
$$;

CREATE FUNCTION public.daily_now()
RETURNS timestamptz LANGUAGE sql STABLE SET search_path = public AS $$ SELECT now() $$;

CREATE FUNCTION public.daily_turn(_d public.daily_drafts)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE n int; a int; b int; free int; t text; other text;
BEGIN
  IF _d.status NOT IN ('live','paused') THEN RETURN NULL; END IF;
  SELECT count(*) FILTER (WHERE pick_no IS NOT NULL), count(*) FILTER (WHERE team = 'A'),
         count(*) FILTER (WHERE team = 'B'), count(*) FILTER (WHERE team IS NULL)
    INTO n, a, b, free FROM public.daily_draft_entries WHERE draft_id = _d.id;
  IF free = 0 OR (a >= _d.team_size AND b >= _d.team_size) THEN RETURN NULL; END IF;
  other := CASE WHEN _d.first_team = 'A' THEN 'B' ELSE 'A' END;
  IF _d.turn_override IS NOT NULL THEN t := _d.turn_override;
  ELSIF _d.pick_order = 'alternate' THEN t := CASE WHEN n % 2 = 0 THEN _d.first_team ELSE other END;
  ELSE t := CASE WHEN ((n + 1) / 2) % 2 = 0 THEN _d.first_team ELSE other END;
  END IF;
  IF (t = 'A' AND a >= _d.team_size) OR (t = 'B' AND b >= _d.team_size) THEN
    t := CASE WHEN t = 'A' THEN 'B' ELSE 'A' END;
  END IF;
  RETURN t;
END $$;

CREATE FUNCTION public.daily_players_private()
RETURNS TABLE (id uuid, discord_username text, notes text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.daily_require_staff();
  RETURN QUERY SELECT p.id, p.discord_username, p.notes FROM public.daily_players p;
END $$;

CREATE FUNCTION public.daily_save_player(p_id uuid, p_nickname text, p_discord text, p_mmr int, p_dotabuff text, p_pos int, p_notes text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid; _draft uuid;
BEGIN
  PERFORM public.daily_require_staff();
  IF length(btrim(COALESCE(p_nickname, ''))) = 0 THEN RAISE EXCEPTION 'nickname_required'; END IF;
  IF p_mmr IS NULL OR p_mmr < 0 OR p_mmr > 20000 THEN RAISE EXCEPTION 'bad_mmr'; END IF;
  IF p_pos IS NOT NULL AND (p_pos < 1 OR p_pos > 5) THEN RAISE EXCEPTION 'bad_position'; END IF;
  IF COALESCE(p_dotabuff, '') <> '' AND p_dotabuff !~* '^https?://' THEN RAISE EXCEPTION 'bad_link'; END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.daily_players (nickname, discord_username, mmr, dotabuff_url, pos, notes)
    VALUES (btrim(p_nickname), btrim(COALESCE(p_discord, '')), p_mmr, btrim(COALESCE(p_dotabuff, '')), p_pos, btrim(COALESCE(p_notes, '')))
    RETURNING id INTO _id;
    SELECT id INTO _draft FROM public.daily_drafts WHERE status IN ('live','paused');
    IF _draft IS NOT NULL THEN
      INSERT INTO public.daily_draft_entries (draft_id, player_id, nickname, mmr, pos) VALUES (_draft, _id, btrim(p_nickname), p_mmr, p_pos);
    END IF;
  ELSE
    UPDATE public.daily_players SET nickname = btrim(p_nickname), discord_username = btrim(COALESCE(p_discord, '')), mmr = p_mmr,
      dotabuff_url = btrim(COALESCE(p_dotabuff, '')), pos = p_pos, notes = btrim(COALESCE(p_notes, '')), updated_at = now()
    WHERE id = p_id RETURNING id INTO _id;
    IF _id IS NULL THEN RAISE EXCEPTION 'player_not_found'; END IF;
    UPDATE public.daily_draft_entries e SET nickname = btrim(p_nickname), mmr = p_mmr, pos = p_pos
    FROM public.daily_drafts d WHERE e.player_id = p_id AND d.id = e.draft_id AND d.status IN ('live','paused');
  END IF;
  PERFORM public.daily_bump();
  RETURN _id;
END $$;

CREATE FUNCTION public.daily_import_players(p_players jsonb)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _row jsonb; _n int := 0;
BEGIN
  PERFORM public.daily_require_staff();
  IF jsonb_typeof(p_players) <> 'array' OR jsonb_array_length(p_players) > 300 THEN RAISE EXCEPTION 'bad_list'; END IF;
  FOR _row IN SELECT * FROM jsonb_array_elements(p_players) LOOP
    PERFORM public.daily_save_player(NULL, _row->>'nickname', _row->>'discord', COALESCE((_row->>'mmr')::int, 0),
      _row->>'dotabuff', (_row->>'pos')::int, _row->>'notes');
    _n := _n + 1;
  END LOOP;
  RETURN _n;
END $$;

CREATE FUNCTION public.daily_set_player_active(p_id uuid, p_active boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _d public.daily_drafts; _p public.daily_players;
BEGIN
  PERFORM public.daily_require_staff();
  SELECT * INTO _p FROM public.daily_players WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'player_not_found'; END IF;
  SELECT * INTO _d FROM public.daily_drafts WHERE status <> 'completed' FOR UPDATE;
  IF FOUND AND _d.status IN ('live','paused') THEN
    IF p_active THEN
      INSERT INTO public.daily_draft_entries (draft_id, player_id, nickname, mmr, pos)
      VALUES (_d.id, p_id, _p.nickname, _p.mmr, _p.pos) ON CONFLICT (draft_id, player_id) DO NOTHING;
    ELSE
      IF EXISTS (SELECT 1 FROM public.daily_draft_entries WHERE draft_id = _d.id AND player_id = p_id AND team IS NOT NULL) THEN
        RAISE EXCEPTION 'player_in_team';
      END IF;
      DELETE FROM public.daily_draft_entries WHERE draft_id = _d.id AND player_id = p_id;
    END IF;
  ELSIF FOUND AND NOT p_active THEN
    UPDATE public.daily_drafts SET
      captain_a_player = NULLIF(captain_a_player, p_id), captain_b_player = NULLIF(captain_b_player, p_id),
      captain_a_user = CASE WHEN captain_a_player = p_id THEN NULL ELSE captain_a_user END,
      captain_b_user = CASE WHEN captain_b_player = p_id THEN NULL ELSE captain_b_user END
    WHERE id = _d.id;
  END IF;
  UPDATE public.daily_players SET active = p_active, updated_at = now() WHERE id = p_id;
  PERFORM public.daily_bump();
END $$;

CREATE FUNCTION public.daily_delete_player(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _d public.daily_drafts;
BEGIN
  PERFORM public.daily_require_staff();
  SELECT * INTO _d FROM public.daily_drafts WHERE status IN ('live','paused') FOR UPDATE;
  IF FOUND THEN
    IF EXISTS (SELECT 1 FROM public.daily_draft_entries WHERE draft_id = _d.id AND player_id = p_id AND team IS NOT NULL) THEN
      RAISE EXCEPTION 'player_in_team';
    END IF;
    DELETE FROM public.daily_draft_entries WHERE draft_id = _d.id AND player_id = p_id;
  END IF;
  UPDATE public.daily_drafts SET captain_a_user = NULL WHERE status = 'setup' AND captain_a_player = p_id;
  UPDATE public.daily_drafts SET captain_b_user = NULL WHERE status = 'setup' AND captain_b_player = p_id;
  DELETE FROM public.daily_players WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'player_not_found'; END IF;
  PERFORM public.write_audit('daily_delete_player', 'daily_players', p_id::text, NULL, NULL, NULL, NULL);
  PERFORM public.daily_bump();
END $$;

CREATE FUNCTION public.daily_create_draft(p_title text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  PERFORM public.daily_require_staff();
  IF EXISTS (SELECT 1 FROM public.daily_drafts WHERE status <> 'completed') THEN RAISE EXCEPTION 'draft_open'; END IF;
  INSERT INTO public.daily_drafts (title, created_by) VALUES (COALESCE(NULLIF(btrim(p_title), ''), 'Daily Cup'), auth.uid()) RETURNING id INTO _id;
  PERFORM public.write_audit('daily_create_draft', 'daily_drafts', _id::text, NULL, NULL, NULL, NULL);
  PERFORM public.daily_bump();
  RETURN _id;
END $$;

CREATE FUNCTION public.daily_update_draft(p_draft uuid, p_title text, p_pick_order text, p_team_size int, p_pick_seconds int, p_first_team text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.daily_require_staff();
  IF length(btrim(COALESCE(p_title, ''))) = 0 OR p_pick_order NOT IN ('snake','alternate') OR p_team_size NOT BETWEEN 2 AND 10
     OR p_pick_seconds NOT BETWEEN 10 AND 600 OR p_first_team NOT IN ('A','B') THEN RAISE EXCEPTION 'bad_settings'; END IF;
  UPDATE public.daily_drafts SET title = btrim(p_title), pick_order = p_pick_order, team_size = p_team_size,
    pick_seconds = p_pick_seconds, first_team = p_first_team WHERE id = p_draft AND status = 'setup';
  IF NOT FOUND THEN RAISE EXCEPTION 'not_in_setup'; END IF;
  PERFORM public.daily_bump();
END $$;

CREATE FUNCTION public.daily_set_captains(p_draft uuid, p_a uuid, p_b uuid, p_a_user uuid, p_b_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.daily_require_staff();
  IF p_a IS NOT NULL AND p_a = p_b THEN RAISE EXCEPTION 'same_captain'; END IF;
  IF p_a_user IS NOT NULL AND p_a_user = p_b_user THEN RAISE EXCEPTION 'same_account'; END IF;
  IF EXISTS (SELECT 1 FROM (VALUES (p_a), (p_b)) v(id) WHERE v.id IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM public.daily_players p WHERE p.id = v.id AND p.active)) THEN
    RAISE EXCEPTION 'captain_not_in_pool';
  END IF;
  UPDATE public.daily_drafts SET captain_a_player = p_a, captain_b_player = p_b,
    captain_a_user = CASE WHEN p_a IS NULL THEN NULL ELSE p_a_user END,
    captain_b_user = CASE WHEN p_b IS NULL THEN NULL ELSE p_b_user END
  WHERE id = p_draft AND status = 'setup';
  IF NOT FOUND THEN RAISE EXCEPTION 'not_in_setup'; END IF;
  PERFORM public.daily_bump();
END $$;

CREATE FUNCTION public.daily_start_draft(p_draft uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _d public.daily_drafts;
BEGIN
  PERFORM public.daily_require_staff();
  SELECT * INTO _d FROM public.daily_drafts WHERE id = p_draft FOR UPDATE;
  IF NOT FOUND OR _d.status <> 'setup' THEN RAISE EXCEPTION 'not_in_setup'; END IF;
  IF _d.captain_a_player IS NULL OR _d.captain_b_player IS NULL THEN RAISE EXCEPTION 'captains_required'; END IF;
  DELETE FROM public.daily_draft_entries WHERE draft_id = p_draft;
  INSERT INTO public.daily_draft_entries (draft_id, player_id, nickname, mmr, pos, team, is_captain)
  SELECT p_draft, p.id, p.nickname, p.mmr, p.pos,
    CASE WHEN p.id = _d.captain_a_player THEN 'A' WHEN p.id = _d.captain_b_player THEN 'B' END,
    p.id IN (_d.captain_a_player, _d.captain_b_player)
  FROM public.daily_players p WHERE p.active;
  IF (SELECT count(*) FROM public.daily_draft_entries WHERE draft_id = p_draft AND is_captain) <> 2 THEN RAISE EXCEPTION 'captain_not_in_pool'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.daily_draft_entries WHERE draft_id = p_draft AND team IS NULL) THEN RAISE EXCEPTION 'pool_empty'; END IF;
  UPDATE public.daily_drafts SET status = 'live', started_at = now(), turn_started_at = now(), turn_override = NULL, paused_remaining = NULL WHERE id = p_draft;
  PERFORM public.write_audit('daily_start_draft', 'daily_drafts', p_draft::text, NULL, NULL, NULL, NULL);
  PERFORM public.daily_bump();
END $$;

CREATE FUNCTION public.daily_pick(p_draft uuid, p_entry uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _d public.daily_drafts; _t text; _n int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO _d FROM public.daily_drafts WHERE id = p_draft FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'draft_not_found'; END IF;
  IF _d.status = 'paused' THEN RAISE EXCEPTION 'draft_paused'; END IF;
  IF _d.status <> 'live' THEN RAISE EXCEPTION 'draft_not_live'; END IF;
  _t := public.daily_turn(_d);
  IF _t IS NULL THEN RAISE EXCEPTION 'draft_not_live'; END IF;
  IF NOT public.daily_is_staff(auth.uid())
     AND auth.uid() IS DISTINCT FROM (CASE WHEN _t = 'A' THEN _d.captain_a_user ELSE _d.captain_b_user END) THEN
    RAISE EXCEPTION 'not_your_turn';
  END IF;
  SELECT COALESCE(max(pick_no), 0) INTO _n FROM public.daily_draft_entries WHERE draft_id = p_draft;
  UPDATE public.daily_draft_entries SET team = _t, pick_no = _n + 1, picked_at = now()
  WHERE id = p_entry AND draft_id = p_draft AND team IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'player_taken'; END IF;
  UPDATE public.daily_drafts SET turn_override = NULL, turn_started_at = now() WHERE id = p_draft RETURNING * INTO _d;
  IF public.daily_turn(_d) IS NULL THEN
    UPDATE public.daily_drafts SET status = 'completed', completed_at = now() WHERE id = p_draft;
    PERFORM public.write_audit('daily_complete_draft', 'daily_drafts', p_draft::text, NULL, NULL, NULL, NULL);
  END IF;
  PERFORM public.daily_bump();
END $$;

CREATE FUNCTION public.daily_undo_pick(p_draft uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _d public.daily_drafts;
BEGIN
  PERFORM public.daily_require_staff();
  SELECT * INTO _d FROM public.daily_drafts WHERE id = p_draft FOR UPDATE;
  IF NOT FOUND OR _d.status = 'setup' THEN RAISE EXCEPTION 'draft_not_live'; END IF;
  IF _d.status = 'completed' AND EXISTS (SELECT 1 FROM public.daily_drafts WHERE status <> 'completed') THEN RAISE EXCEPTION 'draft_open'; END IF;
  UPDATE public.daily_draft_entries SET team = NULL, pick_no = NULL, picked_at = NULL
  WHERE draft_id = p_draft AND pick_no = (SELECT max(pick_no) FROM public.daily_draft_entries WHERE draft_id = p_draft);
  IF NOT FOUND THEN RAISE EXCEPTION 'nothing_to_undo'; END IF;
  UPDATE public.daily_drafts SET turn_override = NULL, turn_started_at = now(), completed_at = NULL,
    status = CASE WHEN status = 'completed' THEN 'live' ELSE status END,
    paused_remaining = CASE WHEN status = 'paused' THEN pick_seconds ELSE NULL END
  WHERE id = p_draft;
  PERFORM public.write_audit('daily_undo_pick', 'daily_drafts', p_draft::text, NULL, NULL, NULL, NULL);
  PERFORM public.daily_bump();
END $$;

CREATE FUNCTION public.daily_pass_turn(p_draft uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _d public.daily_drafts; _t text;
BEGIN
  PERFORM public.daily_require_staff();
  SELECT * INTO _d FROM public.daily_drafts WHERE id = p_draft FOR UPDATE;
  _t := public.daily_turn(_d);
  IF _t IS NULL THEN RAISE EXCEPTION 'draft_not_live'; END IF;
  UPDATE public.daily_drafts SET turn_override = CASE WHEN _t = 'A' THEN 'B' ELSE 'A' END, turn_started_at = now(),
    paused_remaining = CASE WHEN status = 'paused' THEN pick_seconds ELSE NULL END
  WHERE id = p_draft;
  PERFORM public.daily_bump();
END $$;

CREATE FUNCTION public.daily_set_paused(p_draft uuid, p_paused boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _d public.daily_drafts;
BEGIN
  PERFORM public.daily_require_staff();
  SELECT * INTO _d FROM public.daily_drafts WHERE id = p_draft FOR UPDATE;
  IF p_paused AND _d.status = 'live' THEN
    UPDATE public.daily_drafts SET status = 'paused',
      paused_remaining = GREATEST(0, pick_seconds - floor(extract(epoch FROM now() - turn_started_at))::int) WHERE id = p_draft;
  ELSIF NOT p_paused AND _d.status = 'paused' THEN
    UPDATE public.daily_drafts SET status = 'live',
      turn_started_at = now() - make_interval(secs => pick_seconds - COALESCE(paused_remaining, pick_seconds)), paused_remaining = NULL WHERE id = p_draft;
  ELSE
    RAISE EXCEPTION 'draft_not_live';
  END IF;
  PERFORM public.daily_bump();
END $$;

CREATE FUNCTION public.daily_reset_draft(p_draft uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.daily_require_staff();
  UPDATE public.daily_drafts SET status = 'setup', turn_override = NULL, turn_started_at = NULL, paused_remaining = NULL, started_at = NULL
  WHERE id = p_draft AND status IN ('live','paused');
  IF NOT FOUND THEN RAISE EXCEPTION 'draft_not_live'; END IF;
  DELETE FROM public.daily_draft_entries WHERE draft_id = p_draft;
  PERFORM public.write_audit('daily_reset_draft', 'daily_drafts', p_draft::text, NULL, NULL, NULL, NULL);
  PERFORM public.daily_bump();
END $$;

CREATE FUNCTION public.daily_finish_draft(p_draft uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.daily_require_staff();
  UPDATE public.daily_drafts SET status = 'completed', completed_at = now(), turn_override = NULL, paused_remaining = NULL
  WHERE id = p_draft AND status IN ('live','paused');
  IF NOT FOUND THEN RAISE EXCEPTION 'draft_not_live'; END IF;
  PERFORM public.write_audit('daily_finish_draft', 'daily_drafts', p_draft::text, NULL, NULL, NULL, NULL);
  PERFORM public.daily_bump();
END $$;

REVOKE EXECUTE ON FUNCTION public.daily_is_staff(uuid), public.daily_require_staff(), public.daily_bump(), public.daily_now(),
  public.daily_turn(public.daily_drafts), public.daily_players_private(),
  public.daily_save_player(uuid,text,text,int,text,int,text), public.daily_import_players(jsonb),
  public.daily_set_player_active(uuid,boolean), public.daily_delete_player(uuid), public.daily_create_draft(text),
  public.daily_update_draft(uuid,text,text,int,int,text), public.daily_set_captains(uuid,uuid,uuid,uuid,uuid),
  public.daily_start_draft(uuid), public.daily_pick(uuid,uuid), public.daily_undo_pick(uuid), public.daily_pass_turn(uuid),
  public.daily_set_paused(uuid,boolean), public.daily_reset_draft(uuid), public.daily_finish_draft(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.daily_now() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_is_staff(uuid), public.daily_players_private(),
  public.daily_save_player(uuid,text,text,int,text,int,text), public.daily_import_players(jsonb),
  public.daily_set_player_active(uuid,boolean), public.daily_delete_player(uuid), public.daily_create_draft(text),
  public.daily_update_draft(uuid,text,text,int,int,text), public.daily_set_captains(uuid,uuid,uuid,uuid,uuid),
  public.daily_start_draft(uuid), public.daily_pick(uuid,uuid), public.daily_undo_pick(uuid), public.daily_pass_turn(uuid),
  public.daily_set_paused(uuid,boolean), public.daily_reset_draft(uuid), public.daily_finish_draft(uuid) TO authenticated;