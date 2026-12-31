CREATE OR REPLACE FUNCTION public.daily_turn(_d public.daily_drafts) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE keys text[]; n int; c int; idx int; start_idx int; t text;
BEGIN
 IF _d.status NOT IN ('live','paused') THEN RETURN NULL; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.daily_draft_entries WHERE draft_id=_d.id AND COALESCE(team_key,team) IS NULL) THEN RETURN NULL; END IF;
 keys:=public.daily_team_keys(_d); c:=cardinality(keys); start_idx:=COALESCE(array_position(keys,COALESCE(_d.first_team_key,_d.first_team)),1)-1;
 SELECT count(*) INTO n FROM public.daily_draft_entries WHERE draft_id=_d.id AND pick_no IS NOT NULL;
 idx:=CASE WHEN _d.pick_order='snake' AND (n/c)%2=1 THEN c-1-n%c ELSE n%c END;
 t:=COALESCE(_d.turn_override_key,_d.turn_override,keys[1+(start_idx+idx)%c]);
 IF t=ANY(keys) THEN RETURN t; END IF;
 RETURN keys[1];
END $$;

CREATE OR REPLACE FUNCTION public.daily_pass_turn(p_draft uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _d public.daily_drafts; keys text[]; t text; idx int;
BEGIN
 PERFORM public.daily_require_staff(); SELECT * INTO _d FROM public.daily_drafts WHERE id=p_draft FOR UPDATE;
 t:=public.daily_turn(_d); IF t IS NULL THEN RAISE EXCEPTION 'draft_not_live'; END IF;
 keys:=public.daily_team_keys(_d); idx:=COALESCE(array_position(keys,t),1)-1;
 t:=keys[1+(idx+1)%cardinality(keys)];
 UPDATE public.daily_drafts SET turn_override_key=t,turn_override=CASE WHEN t IN ('A','B') THEN t END,turn_started_at=now(),paused_remaining=CASE WHEN status='paused' THEN pick_seconds ELSE NULL END WHERE id=p_draft;
 PERFORM public.write_audit('daily_pass_turn','daily_drafts',p_draft::text,NULL,NULL,NULL,NULL); PERFORM public.daily_bump();
END $$;

COMMENT ON COLUMN public.daily_drafts.team_size IS 'DEPRECATED: retained for old clients; team rosters are unlimited and the draft ends when the common pool is empty.';