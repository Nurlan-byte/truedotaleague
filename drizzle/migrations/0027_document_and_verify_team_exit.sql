COMMENT ON FUNCTION public.manage_team(uuid,text,uuid,text) IS 'Audited owner/member exits: transfer captainship or dissolve last-member team; preserve tournament history.';
-- Run with a privileged database test connection. Every probe rolls back.
DO $$
DECLARE tid uuid:='3f59e154-cb0b-44ac-b4eb-fe68d075b14a'; actor uuid; other uuid; history_count int; created uuid;
BEGIN
 SELECT owner_id INTO actor FROM public.teams WHERE id=tid AND name='AFK Legends' AND archived_at IS NULL;
 IF actor IS NULL THEN RAISE EXCEPTION 'Active AFK Legends test fixture required'; END IF;
 SELECT count(*) INTO history_count FROM public.tournament_participants WHERE team_id=tid;
 IF history_count=0 THEN RAISE EXCEPTION 'AFK Legends participation fixture required'; END IF;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  PERFORM set_config('request.jwt.claim.role','authenticated',true);
  PERFORM public.manage_team(tid,'delete');
  IF NOT EXISTS(SELECT 1 FROM public.teams WHERE id=tid AND archived_at IS NOT NULL) THEN RAISE EXCEPTION 'Deletion must archive AFK Legends'; END IF;
  IF EXISTS(SELECT 1 FROM public.team_members WHERE team_id=tid) THEN RAISE EXCEPTION 'Deletion must release every member'; END IF;
  IF (SELECT count(*) FROM public.tournament_participants WHERE team_id=tid)<>history_count THEN RAISE EXCEPTION 'Deletion must preserve participation'; END IF;
  RAISE EXCEPTION SQLSTATE 'ZX001' USING MESSAGE='rollback successful deletion probe';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  PERFORM set_config('request.jwt.claim.role','authenticated',true);
  PERFORM public.manage_team(tid,'leave');
  IF NOT EXISTS(SELECT 1 FROM public.teams WHERE id=tid AND archived_at IS NOT NULL) THEN RAISE EXCEPTION 'Sole owner exit must archive AFK Legends'; END IF;
  created:=public.create_team('Exit regression','XEXIT26');
  IF NOT EXISTS(SELECT 1 FROM public.teams WHERE id=created AND owner_id=actor) THEN RAISE EXCEPTION 'Former captain must be able to create another team'; END IF;
  RAISE EXCEPTION SQLSTATE 'ZX001' USING MESSAGE='rollback successful sole owner probe';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 SELECT p.id INTO other FROM public.profiles p WHERE p.id<>actor AND NOT EXISTS(SELECT 1 FROM public.team_members m WHERE m.profile_id=p.id) AND NOT EXISTS(SELECT 1 FROM public.teams t WHERE t.owner_id=p.id) AND NOT EXISTS(SELECT 1 FROM public.team_captains c WHERE c.user_id=p.id) LIMIT 1;
 IF other IS NULL THEN RAISE EXCEPTION 'Free profile fixture required'; END IF;
 BEGIN
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  PERFORM set_config('request.jwt.claim.role','authenticated',true);
  INSERT INTO public.team_members(team_id,profile_id,position,nickname,mmr) VALUES(tid,other,1,'Rated player',3750);
  PERFORM public.manage_team(tid,'leave');
  IF NOT EXISTS(SELECT 1 FROM public.teams WHERE id=tid AND owner_id=other AND archived_at IS NULL) THEN RAISE EXCEPTION 'Captainship must transfer to remaining player'; END IF;
  INSERT INTO public.team_members(team_id,profile_id,position,nickname,mmr) VALUES(tid,actor,0,'Former captain',4000);
  PERFORM public.manage_team(tid,'leave');
  IF EXISTS(SELECT 1 FROM public.team_members WHERE team_id=tid AND profile_id=actor) THEN RAISE EXCEPTION 'Nickname and rating must not prevent member exit'; END IF;
  IF (SELECT count(*) FROM public.tournament_participants WHERE team_id=tid)<>history_count THEN RAISE EXCEPTION 'Member exit must preserve participation'; END IF;
  RAISE EXCEPTION SQLSTATE 'ZX001' USING MESSAGE='rollback successful transfer and member probe';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 RAISE NOTICE 'PASS: AFK Legends deletion; sole captain exit and recreation; captain transfer and rated member exit. All probes rolled back.';
END $$;
