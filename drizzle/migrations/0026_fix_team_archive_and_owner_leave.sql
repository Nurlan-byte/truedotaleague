CREATE OR REPLACE FUNCTION public.guard_legacy_team_membership()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE old_user uuid;new_user uuid;old_team uuid;new_team uuid;old_row uuid;lock_user uuid;
BEGIN
IF TG_TABLE_NAME='teams' THEN
IF TG_OP<>'INSERT' THEN old_user:=OLD.owner_id;old_team:=OLD.id;old_row:=OLD.id;END IF;
IF TG_OP<>'DELETE' THEN new_user:=NEW.owner_id;new_team:=NEW.id;IF NEW.archived_at IS NOT NULL THEN new_user:=NULL; END IF;END IF;
ELSIF TG_TABLE_NAME='team_members' THEN
IF TG_OP<>'INSERT' THEN old_user:=OLD.profile_id;old_team:=OLD.team_id;old_row:=OLD.id;END IF;
IF TG_OP<>'DELETE' THEN new_user:=NEW.profile_id;new_team:=NEW.team_id;END IF;
ELSIF TG_TABLE_NAME='team_captains' THEN
IF TG_OP<>'INSERT' THEN old_user:=OLD.user_id;old_team:=OLD.team_id;END IF;
IF TG_OP<>'DELETE' THEN new_user:=NEW.user_id;new_team:=NEW.team_id;END IF;
ELSE RAISE EXCEPTION 'unexpected_membership_table';END IF;
IF TG_OP='UPDATE' AND old_user IS NOT DISTINCT FROM new_user AND old_team IS NOT DISTINCT FROM new_team THEN RETURN NEW;END IF;
FOR lock_user IN SELECT DISTINCT u FROM unnest(ARRAY[old_user,new_user]) u WHERE u IS NOT NULL ORDER BY u LOOP
INSERT INTO public.team_membership_guard(user_id,revision) VALUES(lock_user,1) ON CONFLICT(user_id) DO UPDATE SET revision=team_membership_guard.revision+1;
END LOOP;
IF TG_OP='DELETE' THEN RETURN OLD;END IF;
IF new_user IS NULL THEN RETURN NEW;END IF;
IF EXISTS(SELECT 1 FROM public.teams t WHERE t.archived_at IS NULL AND t.owner_id=new_user AND t.id<>new_team AND (TG_TABLE_NAME<>'teams' OR old_row IS NULL OR t.id<>old_row))
OR EXISTS(SELECT 1 FROM public.team_members m WHERE m.profile_id=new_user AND m.team_id<>new_team AND (TG_TABLE_NAME<>'team_members' OR old_row IS NULL OR m.id<>old_row))
OR EXISTS(SELECT 1 FROM public.team_captains c WHERE c.user_id=new_user AND c.team_id<>new_team AND (TG_TABLE_NAME<>'team_captains' OR old_user IS NULL OR c.user_id<>old_user OR c.team_id<>old_team))
THEN RAISE EXCEPTION 'already_in_team';END IF;
RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.manage_team(p_team_id uuid, p_action text, p_user_id uuid DEFAULT NULL::uuid, p_value text DEFAULT NULL::text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE u uuid:=public.team_actor(); owner uuid; lock_user uuid; successor uuid;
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
    IF u=owner THEN
      SELECT profile_id INTO successor FROM public.team_members WHERE team_id=p_team_id AND profile_id IS NOT NULL AND profile_id<>u ORDER BY position,id LIMIT 1;
      IF successor IS NULL THEN
        PERFORM public.manage_team(p_team_id,'delete');
      ELSE
        UPDATE public.teams SET owner_id=successor WHERE id=p_team_id;
        DELETE FROM public.team_members WHERE team_id=p_team_id AND profile_id=u;
        DELETE FROM public.team_captains WHERE team_id=p_team_id AND user_id=u;
      END IF;
    ELSE
      DELETE FROM public.team_members WHERE team_id=p_team_id AND profile_id=u;
      IF NOT FOUND AND NOT EXISTS(SELECT 1 FROM public.team_captains WHERE team_id=p_team_id AND user_id=u) THEN RAISE EXCEPTION 'not_in_team'; END IF;
      DELETE FROM public.team_captains WHERE team_id=p_team_id AND user_id=u;
    END IF;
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
      DELETE FROM public.team_members WHERE team_id=p_team_id AND profile_id=p_user_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'member_required'; END IF;
      DELETE FROM public.team_captains WHERE team_id=p_team_id AND user_id=p_user_id;
    ELSE RAISE EXCEPTION 'invalid_action'; END IF;
  END IF;
  PERFORM public.write_audit('manage_team','teams',p_team_id::text,NULL,p_action,NULL,jsonb_build_object('user_id',p_user_id,'successor',successor));
END $$;
REVOKE ALL ON FUNCTION public.manage_team(uuid,text,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.manage_team(uuid,text,uuid,text) TO authenticated;
