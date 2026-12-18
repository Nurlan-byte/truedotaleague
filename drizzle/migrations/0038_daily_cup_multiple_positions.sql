ALTER TABLE public.daily_players
  ADD COLUMN positions smallint[] NOT NULL DEFAULT '{}'::smallint[];
ALTER TABLE public.daily_draft_entries
  ADD COLUMN positions smallint[] NOT NULL DEFAULT '{}'::smallint[];

UPDATE public.daily_players
SET positions = CASE WHEN pos IS NULL THEN '{}'::smallint[] ELSE ARRAY[pos] END;
UPDATE public.daily_draft_entries
SET positions = CASE WHEN pos IS NULL THEN '{}'::smallint[] ELSE ARRAY[pos] END;

ALTER TABLE public.daily_players
  ADD CONSTRAINT daily_players_positions_check
  CHECK (positions <@ ARRAY[1,2,3,4,5]::smallint[] AND cardinality(positions) <= 5);
ALTER TABLE public.daily_draft_entries
  ADD CONSTRAINT daily_draft_entries_positions_check
  CHECK (positions <@ ARRAY[1,2,3,4,5]::smallint[] AND cardinality(positions) <= 5);

COMMENT ON COLUMN public.daily_players.positions IS 'All positions the player can play, sorted and unique; empty means any position.';
COMMENT ON COLUMN public.daily_draft_entries.positions IS 'Snapshot of all player positions for this draft; empty means any position.';
COMMENT ON COLUMN public.daily_players.pos IS 'DEPRECATED: first-position mirror for older clients; use positions.';
COMMENT ON COLUMN public.daily_draft_entries.pos IS 'DEPRECATED: first-position mirror for older clients; use positions.';

CREATE FUNCTION public.daily_save_player_positions(
  p_id uuid, p_nickname text, p_discord text, p_mmr integer,
  p_dotabuff text, p_positions integer[], p_notes text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE _id uuid; _draft uuid; _positions smallint[];
BEGIN
  PERFORM public.daily_require_staff();
  IF length(btrim(COALESCE(p_nickname, ''))) = 0 THEN RAISE EXCEPTION 'nickname_required'; END IF;
  IF p_mmr IS NULL OR p_mmr < 0 OR p_mmr > 20000 THEN RAISE EXCEPTION 'bad_mmr'; END IF;
  IF p_positions IS NULL THEN p_positions := '{}'::integer[]; END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_positions) AS v WHERE v IS NULL OR v < 1 OR v > 5)
     OR (SELECT count(DISTINCT v) FROM unnest(p_positions) AS v) <> cardinality(p_positions) THEN
    RAISE EXCEPTION 'bad_position';
  END IF;
  SELECT COALESCE(array_agg(v::smallint ORDER BY v), '{}'::smallint[])
  INTO _positions FROM unnest(p_positions) AS v;
  IF COALESCE(p_dotabuff, '') <> '' AND p_dotabuff !~* '^https?://' THEN RAISE EXCEPTION 'bad_link'; END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.daily_players (nickname, discord_username, mmr, dotabuff_url, pos, positions, notes)
    VALUES (btrim(p_nickname), btrim(COALESCE(p_discord, '')), p_mmr, btrim(COALESCE(p_dotabuff, '')), _positions[1], _positions, btrim(COALESCE(p_notes, '')))
    RETURNING id INTO _id;
    SELECT id INTO _draft FROM public.daily_drafts WHERE status IN ('live','paused');
    IF _draft IS NOT NULL THEN
      INSERT INTO public.daily_draft_entries (draft_id, player_id, nickname, mmr, pos, positions)
      VALUES (_draft, _id, btrim(p_nickname), p_mmr, _positions[1], _positions);
    END IF;
  ELSE
    UPDATE public.daily_players SET nickname = btrim(p_nickname), discord_username = btrim(COALESCE(p_discord, '')), mmr = p_mmr,
      dotabuff_url = btrim(COALESCE(p_dotabuff, '')), pos = _positions[1], positions = _positions,
      notes = btrim(COALESCE(p_notes, '')), updated_at = now()
    WHERE id = p_id RETURNING id INTO _id;
    IF _id IS NULL THEN RAISE EXCEPTION 'player_not_found'; END IF;
    UPDATE public.daily_draft_entries e SET nickname = btrim(p_nickname), mmr = p_mmr, pos = _positions[1], positions = _positions
    FROM public.daily_drafts d WHERE e.player_id = p_id AND d.id = e.draft_id AND d.status IN ('live','paused');
  END IF;
  PERFORM public.daily_bump();
  RETURN _id;
END $function$;

REVOKE ALL ON FUNCTION public.daily_save_player_positions(uuid,text,text,integer,text,integer[],text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.daily_save_player_positions(uuid,text,text,integer,text,integer[],text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.daily_save_player(
  p_id uuid, p_nickname text, p_discord text, p_mmr integer,
  p_dotabuff text, p_pos integer, p_notes text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  RETURN public.daily_save_player_positions(p_id, p_nickname, p_discord, p_mmr, p_dotabuff,
    CASE WHEN p_pos IS NULL THEN '{}'::integer[] ELSE ARRAY[p_pos] END, p_notes);
END $function$;

CREATE OR REPLACE FUNCTION public.daily_import_players(p_players jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE _row jsonb; _n int := 0; _positions integer[];
BEGIN
  PERFORM public.daily_require_staff();
  IF jsonb_typeof(p_players) <> 'array' OR jsonb_array_length(p_players) > 300 THEN RAISE EXCEPTION 'bad_list'; END IF;
  FOR _row IN SELECT * FROM jsonb_array_elements(p_players) LOOP
    _positions := NULL;
    IF jsonb_typeof(_row->'positions') = 'array' THEN
      SELECT array_agg(value::int ORDER BY ord) INTO _positions
      FROM jsonb_array_elements_text(_row->'positions') WITH ORDINALITY AS j(value, ord);
    ELSIF _row ? 'pos' AND jsonb_typeof(_row->'pos') <> 'null' THEN
      _positions := ARRAY[(_row->>'pos')::int];
    END IF;
    PERFORM public.daily_save_player_positions(NULL, _row->>'nickname', _row->>'discord', COALESCE((_row->>'mmr')::int, 0),
      _row->>'dotabuff', COALESCE(_positions, '{}'::integer[]), _row->>'notes');
    _n := _n + 1;
  END LOOP;
  RETURN _n;
END $function$;

CREATE OR REPLACE FUNCTION public.daily_start_draft(p_draft uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE _d public.daily_drafts;
BEGIN
  PERFORM public.daily_require_staff();
  SELECT * INTO _d FROM public.daily_drafts WHERE id = p_draft FOR UPDATE;
  IF NOT FOUND OR _d.status <> 'setup' THEN RAISE EXCEPTION 'not_in_setup'; END IF;
  IF _d.captain_a_player IS NULL OR _d.captain_b_player IS NULL THEN RAISE EXCEPTION 'captains_required'; END IF;
  DELETE FROM public.daily_draft_entries WHERE draft_id = p_draft;
  INSERT INTO public.daily_draft_entries (draft_id, player_id, nickname, mmr, pos, positions, team, is_captain)
  SELECT p_draft, p.id, p.nickname, p.mmr, p.pos, p.positions,
    CASE WHEN p.id = _d.captain_a_player THEN 'A' WHEN p.id = _d.captain_b_player THEN 'B' END,
    p.id IN (_d.captain_a_player, _d.captain_b_player)
  FROM public.daily_players p WHERE p.active;
  IF (SELECT count(*) FROM public.daily_draft_entries WHERE draft_id = p_draft AND is_captain) <> 2 THEN RAISE EXCEPTION 'captain_not_in_pool'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.daily_draft_entries WHERE draft_id = p_draft AND team IS NULL) THEN RAISE EXCEPTION 'pool_empty'; END IF;
  UPDATE public.daily_drafts SET status = 'live', started_at = now(), turn_started_at = now(), turn_override = NULL, paused_remaining = NULL WHERE id = p_draft;
  PERFORM public.write_audit('daily_start_draft', 'daily_drafts', p_draft::text, NULL, NULL, NULL, NULL);
  PERFORM public.daily_bump();
END $function$;

CREATE FUNCTION public.daily_public_players_v2()
RETURNS TABLE(id uuid, nickname text, mmr integer, dotabuff_url text, pos smallint, positions smallint[], active boolean, created_at timestamp with time zone)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p.id, p.nickname, p.mmr, p.dotabuff_url, p.pos, p.positions, p.active, p.created_at FROM public.daily_players p;
$function$;

CREATE FUNCTION public.daily_public_entries_v2(p_draft uuid)
RETURNS TABLE(id uuid, draft_id uuid, player_id uuid, nickname text, mmr integer, pos smallint, positions smallint[], team text, is_captain boolean, pick_no integer, picked_at timestamp with time zone)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT e.id, e.draft_id, e.player_id, e.nickname, e.mmr, e.pos, e.positions, e.team, e.is_captain, e.pick_no, e.picked_at
  FROM public.daily_draft_entries e WHERE e.draft_id = p_draft;
$function$;

GRANT EXECUTE ON FUNCTION public.daily_public_players_v2() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.daily_public_entries_v2(uuid) TO anon, authenticated, service_role;