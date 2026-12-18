CREATE OR REPLACE FUNCTION public.claim_discord_team_role(p_team_id uuid, p_token uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.discord_team_roles(team_id) VALUES(p_team_id) ON CONFLICT(team_id) DO NOTHING;
  UPDATE public.discord_team_roles SET lock_token=p_token, locked_until=now()+interval '45 seconds'
    WHERE team_id=p_team_id AND (locked_until IS NULL OR locked_until<now());
  RETURN FOUND;
END;
$function$;