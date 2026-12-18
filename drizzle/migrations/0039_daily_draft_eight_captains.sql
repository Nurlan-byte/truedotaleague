ALTER TABLE public.daily_drafts ADD COLUMN captain_players uuid[], ADD COLUMN first_team_key text CHECK (first_team_key IN ('A','B','C','D','E','F','G','H')), ADD COLUMN turn_override_key text CHECK (turn_override_key IN ('A','B','C','D','E','F','G','H'));
ALTER TABLE public.daily_drafts ADD CONSTRAINT daily_captain_count CHECK (captain_players IS NULL OR cardinality(captain_players) BETWEEN 2 AND 8);
ALTER TABLE public.daily_draft_entries ADD COLUMN team_key text CHECK (team_key IN ('A','B','C','D','E','F','G','H'));
COMMENT ON COLUMN public.daily_drafts.captain_players IS 'Ordered captain player IDs, including empty setup slots; NULL uses legacy A/B captains.';
COMMENT ON COLUMN public.daily_draft_entries.team_key IS 'Multi-team assignment; NULL falls back to legacy team. A/B are mirrored for compatibility.';
CREATE FUNCTION public.daily_team_keys(_d public.daily_drafts) RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT array_agg(chr(64+i) ORDER BY i) FROM generate_series(1,COALESCE(cardinality(_d.captain_players),2)) i $$;
REVOKE ALL ON FUNCTION public.daily_team_keys(public.daily_drafts) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.daily_turn(_d public.daily_drafts) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE keys text[]; n int; c int; idx int; start_idx int; t text; k int;
BEGIN
 IF _d.status NOT IN ('live','paused') THEN RETURN NULL; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.daily_draft_entries WHERE draft_id=_d.id AND COALESCE(team_key,team) IS NULL) THEN RETURN NULL; END IF;
 keys:=public.daily_team_keys(_d); c:=cardinality(keys); start_idx:=COALESCE(array_position(keys,COALESCE(_d.first_team_key,_d.first_team)),1)-1;
 SELECT count(*) INTO n FROM public.daily_draft_entries WHERE draft_id=_d.id AND pick_no IS NOT NULL;
 idx:=CASE WHEN _d.pick_order='snake' AND (n/c)%2=1 THEN c-1-n%c ELSE n%c END;
 t:=COALESCE(_d.turn_override_key,_d.turn_override,keys[1+(start_idx+idx)%c]);
 idx:=COALESCE(array_position(keys,t),1)-1;
 FOR k IN 0..c-1 LOOP
  t:=keys[1+(idx+k)%c];
  IF (SELECT count(*) FROM public.daily_draft_entries WHERE draft_id=_d.id AND COALESCE(team_key,team)=t)<_d.team_size THEN RETURN t; END IF;
 END LOOP;
 RETURN NULL;
END $$;
CREATE FUNCTION public.daily_set_captains_multi(p_draft uuid,p_captains uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.daily_drafts;
BEGIN
 PERFORM public.daily_require_staff();
 SELECT * INTO _d FROM public.daily_drafts WHERE id=p_draft FOR UPDATE;
 IF NOT FOUND OR _d.status<>'setup' THEN RAISE EXCEPTION 'not_in_setup'; END IF;
 IF p_captains IS NULL OR cardinality(p_captains) NOT BETWEEN 2 AND 8 OR array_ndims(p_captains)<>1 THEN RAISE EXCEPTION 'bad_captain_count'; END IF;
 IF (SELECT count(v) FROM unnest(p_captains) v)<>(SELECT count(DISTINCT v) FROM unnest(p_captains) v) THEN RAISE EXCEPTION 'same_captain'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(p_captains) v WHERE v IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.daily_players p WHERE p.id=v AND p.active)) THEN RAISE EXCEPTION 'captain_not_in_pool'; END IF;
 UPDATE public.daily_drafts SET captain_players=p_captains,captain_a_player=p_captains[1],captain_b_player=p_captains[2],captain_a_user=NULL,captain_b_user=NULL,
 first_team_key=CASE WHEN ascii(COALESCE(first_team_key,first_team))-64<=cardinality(p_captains) THEN COALESCE(first_team_key,first_team) ELSE 'A' END,
 first_team=CASE WHEN COALESCE(first_team_key,first_team)='B' THEN 'B' ELSE 'A' END WHERE id=p_draft;
 PERFORM public.write_audit('daily_set_captains','daily_drafts',p_draft::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
END $$;
REVOKE ALL ON FUNCTION public.daily_set_captains_multi(uuid,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.daily_set_captains_multi(uuid,uuid[]) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.daily_set_captains(p_draft uuid,p_a uuid,p_b uuid,p_a_user uuid,p_b_user uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN PERFORM public.daily_set_captains_multi(p_draft,ARRAY[p_a,p_b]); END $$;
CREATE OR REPLACE FUNCTION public.daily_update_draft(p_draft uuid,p_title text,p_pick_order text,p_team_size int,p_pick_seconds int,p_first_team text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.daily_drafts;
BEGIN
 PERFORM public.daily_require_staff(); SELECT * INTO _d FROM public.daily_drafts WHERE id=p_draft FOR UPDATE;
 IF NOT FOUND OR _d.status<>'setup' THEN RAISE EXCEPTION 'not_in_setup'; END IF;
 IF length(btrim(COALESCE(p_title,''))) NOT BETWEEN 1 AND 80 OR p_pick_order IS NULL OR p_pick_order NOT IN ('snake','alternate') OR p_team_size IS NULL OR p_team_size NOT BETWEEN 2 AND 10 OR p_pick_seconds IS NULL OR p_pick_seconds NOT BETWEEN 10 AND 600 OR p_first_team IS NULL OR NOT(p_first_team=ANY(public.daily_team_keys(_d))) THEN RAISE EXCEPTION 'bad_settings'; END IF;
 UPDATE public.daily_drafts SET title=btrim(p_title),pick_order=p_pick_order,team_size=p_team_size,pick_seconds=p_pick_seconds,first_team_key=p_first_team,first_team=CASE WHEN p_first_team='B' THEN 'B' ELSE 'A' END WHERE id=p_draft;
 PERFORM public.write_audit('daily_update_draft','daily_drafts',p_draft::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
END $$;
CREATE OR REPLACE FUNCTION public.daily_start_draft(p_draft uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.daily_drafts; caps uuid[];
BEGIN
 PERFORM public.daily_require_staff(); SELECT * INTO _d FROM public.daily_drafts WHERE id=p_draft FOR UPDATE;
 IF NOT FOUND OR _d.status<>'setup' THEN RAISE EXCEPTION 'not_in_setup'; END IF;
 caps:=COALESCE(_d.captain_players,ARRAY[_d.captain_a_player,_d.captain_b_player]);
 IF array_position(caps,NULL) IS NOT NULL THEN RAISE EXCEPTION 'captains_required'; END IF;
 IF (SELECT count(DISTINCT v) FROM unnest(caps) v)<>cardinality(caps) THEN RAISE EXCEPTION 'same_captain'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(caps) v WHERE NOT EXISTS(SELECT 1 FROM public.daily_players WHERE id=v AND active)) THEN RAISE EXCEPTION 'captain_not_in_pool'; END IF;
 DELETE FROM public.daily_draft_entries WHERE draft_id=p_draft;
 INSERT INTO public.daily_draft_entries(draft_id,player_id,nickname,mmr,pos,positions,team,team_key,is_captain)
 SELECT p_draft,p.id,p.nickname,p.mmr,p.pos,p.positions,CASE WHEN array_position(caps,p.id)=1 THEN 'A' WHEN array_position(caps,p.id)=2 THEN 'B' END,
 CASE WHEN p.id=ANY(caps) THEN chr(64+array_position(caps,p.id)) END,p.id=ANY(caps) FROM public.daily_players p WHERE p.active;
 IF NOT EXISTS(SELECT 1 FROM public.daily_draft_entries WHERE draft_id=p_draft AND team_key IS NULL) THEN RAISE EXCEPTION 'pool_empty'; END IF;
 UPDATE public.daily_drafts SET status='live',started_at=now(),turn_started_at=now(),turn_override=NULL,turn_override_key=NULL,paused_remaining=NULL,completed_at=NULL WHERE id=p_draft;
 PERFORM public.write_audit('daily_start_draft','daily_drafts',p_draft::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
END $$;
CREATE OR REPLACE FUNCTION public.daily_pick(p_draft uuid,p_entry uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.daily_drafts; t text; n int;
BEGIN
 PERFORM public.daily_require_staff(); SELECT * INTO _d FROM public.daily_drafts WHERE id=p_draft FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'draft_not_found'; END IF;
 IF _d.status='paused' THEN RAISE EXCEPTION 'draft_paused'; END IF;
 IF _d.status<>'live' THEN RAISE EXCEPTION 'draft_not_live'; END IF;
 t:=public.daily_turn(_d); IF t IS NULL THEN RAISE EXCEPTION 'draft_not_live'; END IF;
 SELECT COALESCE(max(pick_no),0) INTO n FROM public.daily_draft_entries WHERE draft_id=p_draft;
 UPDATE public.daily_draft_entries SET team_key=t,team=CASE WHEN t IN ('A','B') THEN t END,pick_no=n+1,picked_at=now() WHERE id=p_entry AND draft_id=p_draft AND COALESCE(team_key,team) IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'player_taken'; END IF;
 UPDATE public.daily_drafts SET turn_override=NULL,turn_override_key=NULL,turn_started_at=now() WHERE id=p_draft RETURNING * INTO _d;
 IF public.daily_turn(_d) IS NULL THEN UPDATE public.daily_drafts SET status='completed',completed_at=now() WHERE id=p_draft; END IF;
 PERFORM public.write_audit('daily_pick','daily_drafts',p_draft::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
END $$;
CREATE OR REPLACE FUNCTION public.daily_pass_turn(p_draft uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.daily_drafts; keys text[]; t text; idx int; k int;
BEGIN
 PERFORM public.daily_require_staff(); SELECT * INTO _d FROM public.daily_drafts WHERE id=p_draft FOR UPDATE;
 t:=public.daily_turn(_d); IF t IS NULL THEN RAISE EXCEPTION 'draft_not_live'; END IF;
 keys:=public.daily_team_keys(_d); idx:=array_position(keys,t)-1;
 FOR k IN 1..cardinality(keys) LOOP
  t:=keys[1+(idx+k)%cardinality(keys)];
  EXIT WHEN (SELECT count(*) FROM public.daily_draft_entries WHERE draft_id=p_draft AND COALESCE(team_key,team)=t)<_d.team_size;
 END LOOP;
 UPDATE public.daily_drafts SET turn_override_key=t,turn_override=CASE WHEN t IN ('A','B') THEN t END,turn_started_at=now(),paused_remaining=CASE WHEN status='paused' THEN pick_seconds ELSE NULL END WHERE id=p_draft;
 PERFORM public.write_audit('daily_pass_turn','daily_drafts',p_draft::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
END $$;
CREATE OR REPLACE FUNCTION public.daily_undo_pick(p_draft uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.daily_drafts;
BEGIN
 PERFORM public.daily_require_staff(); SELECT * INTO _d FROM public.daily_drafts WHERE id=p_draft FOR UPDATE;
 IF NOT FOUND OR _d.status='setup' THEN RAISE EXCEPTION 'draft_not_live'; END IF;
 IF _d.status='completed' AND EXISTS(SELECT 1 FROM public.daily_drafts WHERE status<>'completed') THEN RAISE EXCEPTION 'draft_open'; END IF;
 UPDATE public.daily_draft_entries SET team=NULL,team_key=NULL,pick_no=NULL,picked_at=NULL WHERE draft_id=p_draft AND pick_no=(SELECT max(pick_no) FROM public.daily_draft_entries WHERE draft_id=p_draft);
 IF NOT FOUND THEN RAISE EXCEPTION 'nothing_to_undo'; END IF;
 UPDATE public.daily_drafts SET turn_override=NULL,turn_override_key=NULL,turn_started_at=now(),completed_at=NULL,status=CASE WHEN status='completed' THEN 'live' ELSE status END,paused_remaining=CASE WHEN status='paused' THEN pick_seconds ELSE NULL END WHERE id=p_draft;
 PERFORM public.write_audit('daily_undo_pick','daily_drafts',p_draft::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
END $$;
CREATE OR REPLACE FUNCTION public.daily_reset_draft(p_draft uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM public.daily_require_staff();
 UPDATE public.daily_drafts SET status='setup',turn_override=NULL,turn_override_key=NULL,turn_started_at=NULL,paused_remaining=NULL,started_at=NULL,completed_at=NULL WHERE id=p_draft AND status IN ('live','paused');
 IF NOT FOUND THEN RAISE EXCEPTION 'draft_not_live'; END IF;
 DELETE FROM public.daily_draft_entries WHERE draft_id=p_draft;
 PERFORM public.write_audit('daily_reset_draft','daily_drafts',p_draft::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
END $$;
CREATE OR REPLACE FUNCTION public.daily_set_player_active(p_id uuid,p_active boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.daily_drafts; _p public.daily_players;
BEGIN
 PERFORM public.daily_require_staff(); SELECT * INTO _p FROM public.daily_players WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'player_not_found'; END IF;
 SELECT * INTO _d FROM public.daily_drafts WHERE status<>'completed' FOR UPDATE;
 IF FOUND AND _d.status IN ('live','paused') THEN
  IF p_active THEN INSERT INTO public.daily_draft_entries(draft_id,player_id,nickname,mmr,pos,positions) VALUES(_d.id,p_id,_p.nickname,_p.mmr,_p.pos,_p.positions) ON CONFLICT(draft_id,player_id) DO NOTHING;
  ELSE
   IF EXISTS(SELECT 1 FROM public.daily_draft_entries WHERE draft_id=_d.id AND player_id=p_id AND COALESCE(team_key,team) IS NOT NULL) THEN RAISE EXCEPTION 'player_in_team'; END IF;
   DELETE FROM public.daily_draft_entries WHERE draft_id=_d.id AND player_id=p_id;
  END IF;
 ELSIF FOUND AND NOT p_active THEN
  UPDATE public.daily_drafts SET captain_players=array_replace(captain_players,p_id,NULL),captain_a_player=NULLIF(captain_a_player,p_id),captain_b_player=NULLIF(captain_b_player,p_id),captain_a_user=CASE WHEN captain_a_player=p_id THEN NULL ELSE captain_a_user END,captain_b_user=CASE WHEN captain_b_player=p_id THEN NULL ELSE captain_b_user END WHERE id=_d.id;
 END IF;
 UPDATE public.daily_players SET active=p_active,updated_at=now() WHERE id=p_id;
 PERFORM public.write_audit('daily_set_player_active','daily_players',p_id::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
END $$;
CREATE OR REPLACE FUNCTION public.daily_delete_player(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.daily_drafts;
BEGIN
 PERFORM public.daily_require_staff(); SELECT * INTO _d FROM public.daily_drafts WHERE status IN ('live','paused') FOR UPDATE;
 IF FOUND THEN
  IF EXISTS(SELECT 1 FROM public.daily_draft_entries WHERE draft_id=_d.id AND player_id=p_id AND COALESCE(team_key,team) IS NOT NULL) THEN RAISE EXCEPTION 'player_in_team'; END IF;
  DELETE FROM public.daily_draft_entries WHERE draft_id=_d.id AND player_id=p_id;
 END IF;
 UPDATE public.daily_drafts SET captain_players=array_replace(captain_players,p_id,NULL),captain_a_user=CASE WHEN captain_a_player=p_id THEN NULL ELSE captain_a_user END,captain_b_user=CASE WHEN captain_b_player=p_id THEN NULL ELSE captain_b_user END WHERE status='setup';
 DELETE FROM public.daily_players WHERE id=p_id; IF NOT FOUND THEN RAISE EXCEPTION 'player_not_found'; END IF;
 PERFORM public.write_audit('daily_delete_player','daily_players',p_id::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
END $$;
CREATE FUNCTION public.daily_public_drafts_v2() RETURNS TABLE(id uuid,title text,status text,pick_order text,team_size int,pick_seconds int,first_team text,captain_a_player uuid,captain_b_player uuid,turn_override text,turn_started_at timestamptz,paused_remaining int,created_at timestamptz,started_at timestamptz,completed_at timestamptz,captain_players uuid[],team_count int) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT d.id,d.title,d.status,d.pick_order,d.team_size,d.pick_seconds,COALESCE(d.first_team_key,d.first_team),d.captain_a_player,d.captain_b_player,COALESCE(d.turn_override_key,d.turn_override),d.turn_started_at,d.paused_remaining,d.created_at,d.started_at,d.completed_at,COALESCE(d.captain_players,ARRAY[d.captain_a_player,d.captain_b_player]),COALESCE(cardinality(d.captain_players),2) FROM public.daily_drafts d;
$$;
CREATE FUNCTION public.daily_public_entries_v3(p_draft uuid) RETURNS TABLE(id uuid,draft_id uuid,player_id uuid,nickname text,mmr int,pos smallint,positions smallint[],team text,is_captain boolean,pick_no int,picked_at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT e.id,e.draft_id,e.player_id,e.nickname,e.mmr,e.pos,e.positions,COALESCE(e.team_key,e.team),e.is_captain,e.pick_no,e.picked_at FROM public.daily_draft_entries e WHERE e.draft_id=p_draft;
$$;
REVOKE ALL ON FUNCTION public.daily_public_drafts_v2(),public.daily_public_entries_v3(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.daily_public_drafts_v2(),public.daily_public_entries_v3(uuid) TO anon,authenticated,service_role;