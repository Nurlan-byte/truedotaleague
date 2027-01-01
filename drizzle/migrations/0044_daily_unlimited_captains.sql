CREATE FUNCTION public.daily_team_label(p_index integer) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=public AS $$
DECLARE n integer:=p_index; label text:='';
BEGIN
 IF n<1 THEN RETURN NULL; END IF;
 WHILE n>0 LOOP label:=chr(65+(n-1)%26)||label; n:=(n-1)/26; END LOOP;
 RETURN label;
END $$;
REVOKE ALL ON FUNCTION public.daily_team_label(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.daily_team_label(integer) TO service_role;
ALTER TABLE public.daily_drafts DROP CONSTRAINT daily_captain_count, DROP CONSTRAINT daily_drafts_first_team_key_check, DROP CONSTRAINT daily_drafts_turn_override_key_check;
ALTER TABLE public.daily_drafts ADD CONSTRAINT daily_captain_count CHECK (captain_players IS NULL OR (cardinality(captain_players)>=2 AND array_ndims(captain_players)=1)), ADD CONSTRAINT daily_drafts_first_team_key_check CHECK(first_team_key ~ '^[A-Z]+$'), ADD CONSTRAINT daily_drafts_turn_override_key_check CHECK(turn_override_key ~ '^[A-Z]+$');
ALTER TABLE public.daily_draft_entries DROP CONSTRAINT daily_draft_entries_team_key_check;
ALTER TABLE public.daily_draft_entries ADD CONSTRAINT daily_draft_entries_team_key_check CHECK(team_key ~ '^[A-Z]+$');
CREATE OR REPLACE FUNCTION public.daily_team_keys(_d public.daily_drafts) RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT array_agg(public.daily_team_label(i) ORDER BY i) FROM generate_series(1,COALESCE(cardinality(_d.captain_players),2)) i $$;
CREATE OR REPLACE FUNCTION public.daily_set_captains_multi(p_draft uuid,p_captains uuid[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.daily_drafts; first_key text;
BEGIN
 PERFORM public.daily_require_staff();
 SELECT * INTO _d FROM public.daily_drafts WHERE id=p_draft FOR UPDATE;
 IF NOT FOUND OR _d.status<>'setup' THEN RAISE EXCEPTION 'not_in_setup'; END IF;
 IF p_captains IS NULL OR cardinality(p_captains)<2 OR array_ndims(p_captains)<>1 OR array_lower(p_captains,1)<>1 THEN RAISE EXCEPTION 'bad_captain_count'; END IF;
 IF (SELECT count(v) FROM unnest(p_captains) v)<>(SELECT count(DISTINCT v) FROM unnest(p_captains) v) THEN RAISE EXCEPTION 'same_captain'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(p_captains) v WHERE v IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.daily_players p WHERE p.id=v AND p.active)) THEN RAISE EXCEPTION 'captain_not_in_pool'; END IF;
 _d.captain_players:=p_captains;
 first_key:=COALESCE(_d.first_team_key,_d.first_team);
 IF NOT(first_key=ANY(public.daily_team_keys(_d))) THEN first_key:='A'; END IF;
 UPDATE public.daily_drafts SET captain_players=p_captains,captain_a_player=p_captains[1],captain_b_player=p_captains[2],captain_a_user=NULL,captain_b_user=NULL,first_team_key=first_key,first_team=CASE WHEN first_key='B' THEN 'B' ELSE 'A' END WHERE id=p_draft;
 PERFORM public.write_audit('daily_set_captains','daily_drafts',p_draft::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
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
 SELECT p_draft,p.id,p.nickname,p.mmr,p.pos,p.positions,CASE WHEN array_position(caps,p.id)=1 THEN 'A' WHEN array_position(caps,p.id)=2 THEN 'B' END,CASE WHEN p.id=ANY(caps) THEN public.daily_team_label(array_position(caps,p.id)) END,p.id=ANY(caps) FROM public.daily_players p WHERE p.active;
 IF NOT EXISTS(SELECT 1 FROM public.daily_draft_entries WHERE draft_id=p_draft AND team_key IS NULL) THEN RAISE EXCEPTION 'pool_empty'; END IF;
 UPDATE public.daily_drafts SET status='live',started_at=now(),turn_started_at=now(),turn_override=NULL,turn_override_key=NULL,paused_remaining=NULL,completed_at=NULL WHERE id=p_draft;
 PERFORM public.write_audit('daily_start_draft','daily_drafts',p_draft::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
END $$;
COMMENT ON COLUMN public.daily_drafts.captain_players IS 'Ordered captain slots with no fixed upper limit; each selected captain must be a different active player. NULL uses legacy A/B.';
COMMENT ON COLUMN public.daily_draft_entries.team_key IS 'Canonical team label A-Z, AA and onwards; legacy A/B assignments remain mirrored.';