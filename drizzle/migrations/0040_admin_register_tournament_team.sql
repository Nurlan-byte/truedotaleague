CREATE OR REPLACE FUNCTION public.admin_available_teams(p_tournament_id uuid, p_search text DEFAULT '', p_offset integer DEFAULT 0)
RETURNS TABLE(id uuid, name text, tag text, members jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
 RETURN QUERY SELECT t.id, t.name, t.tag,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('nickname',coalesce(p.nickname,m.nickname),'position',m.position,'competitive_rating',p.competitive_rating) ORDER BY m.position) FROM public.team_members m LEFT JOIN public.profiles p ON p.id=m.profile_id WHERE m.team_id=t.id),'[]'::jsonb)
 FROM public.teams t WHERE t.archived_at IS NULL
 AND (coalesce(p_search,'')='' OR t.name ILIKE '%'||p_search||'%' OR t.tag ILIKE '%'||p_search||'%')
 AND NOT EXISTS(SELECT 1 FROM public.applications a WHERE a.tournament_id=p_tournament_id AND a.team_id=t.id AND a.status IN ('pending','accepted'))
 AND NOT EXISTS(SELECT 1 FROM public.tournament_participants tp WHERE tp.tournament_id=p_tournament_id AND tp.team_id=t.id)
 ORDER BY t.name,t.id LIMIT 31 OFFSET greatest(coalesce(p_offset,0),0);
END $$;
REVOKE ALL ON FUNCTION public.admin_available_teams(uuid,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_available_teams(uuid,text,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_register_team(p_tournament_id uuid, p_team_id uuid, p_regulation_version_id uuid, p_idempotency_key text)
RETURNS public.applications LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid:=auth.uid(); _t public.tournaments; _team public.teams; _app public.applications; _snap jsonb;
BEGIN
 IF _uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
 IF NOT public.is_admin(_uid) THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF p_idempotency_key IS NULL OR length(p_idempotency_key)<8 THEN RAISE EXCEPTION 'idempotency_key_required'; END IF;
 PERFORM public.lock_team_write(p_team_id);
 SELECT * INTO _t FROM public.tournaments WHERE id=p_tournament_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'tournament_not_found'; END IF;
 SELECT * INTO _app FROM public.applications WHERE submitted_by=_uid AND idempotency_key=p_idempotency_key;
 IF FOUND THEN
  IF _app.team_id<>p_team_id OR _app.tournament_id<>p_tournament_id THEN RAISE EXCEPTION 'idempotency_key_required'; END IF;
  RETURN _app;
 END IF;
 IF _t.status<>'registration_open' THEN RAISE EXCEPTION 'registration_not_open'; END IF;
 IF _t.registration_opens_at IS NOT NULL AND now()<_t.registration_opens_at THEN RAISE EXCEPTION 'registration_not_open'; END IF;
 IF _t.registration_closes_at IS NULL OR now()>=_t.registration_closes_at THEN RAISE EXCEPTION 'registration_closed'; END IF;
 SELECT * INTO _team FROM public.teams WHERE id=p_team_id AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'team_not_found'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.regulation_versions WHERE id=p_regulation_version_id AND status='published' AND effective_from<=now()) THEN RAISE EXCEPTION 'regulation_not_acknowledged'; END IF;
 IF EXISTS(SELECT 1 FROM public.applications WHERE tournament_id=p_tournament_id AND team_id=p_team_id AND status IN ('pending','accepted'))
 OR EXISTS(SELECT 1 FROM public.tournament_participants WHERE tournament_id=p_tournament_id AND team_id=p_team_id) THEN RAISE EXCEPTION 'team_already_registered'; END IF;
 IF (SELECT count(DISTINCT m.profile_id) FROM public.team_members m JOIN public.profiles p ON p.id=m.profile_id WHERE m.team_id=p_team_id AND m.position BETWEEN 0 AND 4)<5
 OR (SELECT count(DISTINCT m.position) FROM public.team_members m JOIN public.profiles p ON p.id=m.profile_id WHERE m.team_id=p_team_id AND m.position BETWEEN 0 AND 4)<5 THEN RAISE EXCEPTION 'minimum_five_main_players'; END IF;
 IF EXISTS(SELECT 1 FROM public.team_members m JOIN public.profiles p ON p.id=m.profile_id WHERE m.team_id=p_team_id AND m.position BETWEEN 0 AND 4 AND p.competitive_rating IS NULL) THEN RAISE EXCEPTION 'competitive_rating_required'; END IF;
 IF public.amateur_player_rating_exceeded(_t.title,ARRAY(SELECT p.competitive_rating FROM public.team_members m JOIN public.profiles p ON p.id=m.profile_id WHERE m.team_id=p_team_id AND m.position BETWEEN 0 AND 4)) THEN RAISE EXCEPTION 'amateur_player_rating_limit'; END IF;
 IF (SELECT count(*) FROM public.applications WHERE tournament_id=p_tournament_id AND status='accepted')>=_t.team_limit THEN RAISE EXCEPTION 'tournament_full'; END IF;
 SELECT jsonb_build_object('name',_team.name,'tag',_team.tag,'logo_url',_team.logo_url,'members',coalesce((SELECT jsonb_agg(jsonb_build_object('nickname',coalesce(p.nickname,m.nickname),'mmr',p.mmr,'profile_id',m.profile_id) ORDER BY m.position) FROM public.team_members m LEFT JOIN public.profiles p ON p.id=m.profile_id WHERE m.team_id=p_team_id),'[]'::jsonb)) INTO _snap;
 INSERT INTO public.applications(tournament_id,team_id,submitted_by,roster_snapshot,regulation_version_id,idempotency_key)
 VALUES(p_tournament_id,p_team_id,_uid,_snap,p_regulation_version_id,p_idempotency_key) RETURNING * INTO _app;
 PERFORM public.write_audit('admin_register_team','applications',_app.id::text,p_tournament_id,'Регистрация администратором вместо капитана',NULL,to_jsonb(_app));
 RETURN public.decide_application(_app.id,true,NULL);
END $$;
REVOKE ALL ON FUNCTION public.admin_register_team(uuid,uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_register_team(uuid,uuid,uuid,text) TO authenticated;