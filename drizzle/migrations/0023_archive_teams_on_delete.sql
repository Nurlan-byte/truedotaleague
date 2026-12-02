ALTER TABLE public.teams ADD COLUMN IF NOT EXISTS archived_at timestamptz, ADD COLUMN IF NOT EXISTS archived_owner_id uuid;

CREATE OR REPLACE FUNCTION public.archive_team_internal(p_team_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE has_history boolean;
BEGIN
  has_history := EXISTS(SELECT 1 FROM public.applications WHERE team_id=p_team_id AND status IN ('accepted'))
    OR EXISTS(SELECT 1 FROM public.tournament_participants WHERE team_id=p_team_id)
    OR EXISTS(SELECT 1 FROM public.placements WHERE team_id=p_team_id)
    OR EXISTS(SELECT 1 FROM public.points_ledger WHERE team_id=p_team_id)
    OR EXISTS(SELECT 1 FROM public.matches WHERE team_a_id=p_team_id OR team_b_id=p_team_id OR winner_id=p_team_id)
    OR EXISTS(SELECT 1 FROM public.tournaments WHERE winner_team_id=p_team_id);
  IF NOT has_history THEN RETURN false; END IF;
  UPDATE public.applications SET status='withdrawn' WHERE team_id=p_team_id AND status='pending';
  DELETE FROM public.team_invites WHERE team_id=p_team_id;
  DELETE FROM public.team_invite_links WHERE team_id=p_team_id;
  DELETE FROM public.team_captains WHERE team_id=p_team_id;
  DELETE FROM public.team_members WHERE team_id=p_team_id;
  UPDATE public.teams SET archived_at=now(), archived_owner_id=COALESCE(archived_owner_id, owner_id),
    owner_id='00000000-0000-0000-0000-000000000000' WHERE id=p_team_id AND archived_at IS NULL;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.archive_team_internal(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_team(p_team_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_before jsonb;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'admin_required'; END IF;
  SELECT to_jsonb(t) INTO v_before FROM public.teams t WHERE id = p_team_id;
  IF v_before IS NULL THEN RAISE EXCEPTION 'team_not_found'; END IF;
  IF public.archive_team_internal(p_team_id) THEN
    PERFORM public.write_audit('archive_team', 'team', p_team_id::text, NULL, NULL, v_before, NULL);
    RETURN;
  END IF;
  DELETE FROM public.applications WHERE team_id = p_team_id;
  DELETE FROM public.team_invites WHERE team_id = p_team_id;
  DELETE FROM public.team_invite_links WHERE team_id = p_team_id;
  DELETE FROM public.team_captains WHERE team_id = p_team_id;
  DELETE FROM public.team_members WHERE team_id = p_team_id;
  DELETE FROM public.teams WHERE id = p_team_id;
  PERFORM public.write_audit('delete_team', 'team', p_team_id::text, NULL, NULL, v_before, NULL);
END $function$;

CREATE OR REPLACE FUNCTION public.manage_team(p_team_id uuid, p_action text, p_user_id uuid DEFAULT NULL::uuid, p_value text DEFAULT NULL::text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE u uuid:=public.team_actor(); owner uuid; lock_user uuid;
BEGIN
  FOR lock_user IN SELECT DISTINCT x FROM (
    SELECT owner_id x FROM public.teams WHERE id=p_team_id
    UNION SELECT profile_id FROM public.team_members WHERE team_id=p_team_id
    UNION SELECT user_id FROM public.team_captains WHERE team_id=p_team_id
    UNION SELECT invited_user_id FROM public.team_invites WHERE team_id=p_team_id
    UNION SELECT u UNION SELECT p_user_id
  ) ids WHERE x IS NOT NULL ORDER BY x LOOP PERFORM public.lock_team_user(lock_user); END LOOP;
  PERFORM public.lock_team_write(p_team_id);
  SELECT owner_id INTO owner FROM public.teams WHERE id=p_team_id AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'team_not_found'; END IF;
  IF p_action='leave' THEN
    IF u=owner THEN RAISE EXCEPTION 'owner_cannot_leave'; END IF;
    IF EXISTS(SELECT 1 FROM public.team_members WHERE team_id=p_team_id AND profile_id=u AND (nickname<>'' OR role<>'' OR mmr IS NOT NULL)) THEN RAISE EXCEPTION 'legacy_data_requires_review'; END IF;
      DELETE FROM public.team_members WHERE team_id=p_team_id AND profile_id=u;
    IF NOT FOUND THEN RAISE EXCEPTION 'not_in_team'; END IF;
  ELSE
    IF u<>owner THEN RAISE EXCEPTION 'owner_required'; END IF;
    IF p_action='logo' THEN UPDATE public.teams SET logo_url=p_value WHERE id=p_team_id;
    ELSIF p_action='delete' THEN
      IF NOT public.archive_team_internal(p_team_id) THEN
        DELETE FROM public.applications WHERE team_id=p_team_id;
        DELETE FROM public.team_invites WHERE team_id=p_team_id;
        DELETE FROM public.team_invite_links WHERE team_id=p_team_id;
        DELETE FROM public.team_captains WHERE team_id=p_team_id;
        DELETE FROM public.team_members WHERE team_id=p_team_id;
        DELETE FROM public.teams WHERE id=p_team_id;
      END IF;
    ELSIF p_action='remove' THEN
      IF p_user_id=owner THEN RAISE EXCEPTION 'cannot_remove_owner'; END IF;
      IF EXISTS(SELECT 1 FROM public.team_members WHERE team_id=p_team_id AND profile_id=p_user_id AND (nickname<>'' OR role<>'' OR mmr IS NOT NULL)) THEN RAISE EXCEPTION 'legacy_data_requires_review'; END IF;
      DELETE FROM public.team_members WHERE team_id=p_team_id AND profile_id=p_user_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'member_required'; END IF;
    ELSE RAISE EXCEPTION 'invalid_action'; END IF;
  END IF;
  PERFORM public.write_audit('manage_team','teams',p_team_id::text,NULL,p_action,NULL,jsonb_build_object('user_id',p_user_id));
END $function$;