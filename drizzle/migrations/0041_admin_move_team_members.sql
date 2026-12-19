CREATE OR REPLACE FUNCTION public.set_member_slot(p_team_id uuid,p_user_id uuid,p_position integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE u uuid:=public.team_actor(); cur int; other uuid;
BEGIN
 IF p_position IS NULL OR p_position NOT BETWEEN 0 AND 6 THEN RAISE EXCEPTION 'invalid_position'; END IF;
 PERFORM public.lock_team_write(p_team_id);
 IF NOT public.is_team_owner(u,p_team_id) AND NOT public.is_admin(u) THEN RAISE EXCEPTION 'owner_required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.teams WHERE id=p_team_id AND archived_at IS NULL) THEN RAISE EXCEPTION 'team_not_found'; END IF;
 SELECT position INTO cur FROM public.team_members WHERE team_id=p_team_id AND profile_id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not_in_team'; END IF;
 IF cur=p_position THEN RETURN; END IF;
 SELECT id INTO other FROM public.team_members WHERE team_id=p_team_id AND position=p_position AND profile_id IS DISTINCT FROM p_user_id LIMIT 1 FOR UPDATE;
 UPDATE public.team_members SET position=-1 WHERE team_id=p_team_id AND profile_id=p_user_id;
 IF other IS NOT NULL THEN UPDATE public.team_members SET position=cur WHERE id=other; END IF;
 UPDATE public.team_members SET position=p_position WHERE team_id=p_team_id AND profile_id=p_user_id;
 IF (SELECT count(*) FROM public.team_members WHERE team_id=p_team_id AND position BETWEEN 0 AND 4)>5 OR (SELECT count(*) FROM public.team_members WHERE team_id=p_team_id AND position BETWEEN 5 AND 6)>2 THEN RAISE EXCEPTION 'roster_slots_full'; END IF;
 PERFORM public.write_audit('set_member_slot','team_members',p_team_id::text,NULL,NULL,jsonb_build_object('user',p_user_id,'from',cur),jsonb_build_object('to',p_position));
END $$;
REVOKE ALL ON FUNCTION public.set_member_slot(uuid,uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_member_slot(uuid,uuid,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_available_teams(p_tournament_id uuid,p_search text DEFAULT '',p_offset integer DEFAULT 0) RETURNS TABLE(id uuid,name text,tag text,members jsonb) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
 RETURN QUERY SELECT t.id,t.name,t.tag,coalesce((SELECT jsonb_agg(jsonb_build_object('nickname',coalesce(p.nickname,m.nickname),'profile_id',m.profile_id,'position',m.position,'competitive_rating',p.competitive_rating) ORDER BY m.position) FROM public.team_members m LEFT JOIN public.profiles p ON p.id=m.profile_id WHERE m.team_id=t.id),'[]'::jsonb)
 FROM public.teams t WHERE t.archived_at IS NULL AND (coalesce(p_search,'')='' OR t.name ILIKE '%'||p_search||'%' OR t.tag ILIKE '%'||p_search||'%')
 AND NOT EXISTS(SELECT 1 FROM public.applications a WHERE a.tournament_id=p_tournament_id AND a.team_id=t.id AND a.status IN ('pending','accepted'))
 AND NOT EXISTS(SELECT 1 FROM public.tournament_participants tp WHERE tp.tournament_id=p_tournament_id AND tp.team_id=t.id)
 ORDER BY t.name,t.id LIMIT 31 OFFSET greatest(coalesce(p_offset,0),0);
END $$;