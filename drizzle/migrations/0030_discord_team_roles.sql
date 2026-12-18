CREATE TABLE public.discord_team_roles (
  team_id uuid PRIMARY KEY,
  role_id text,
  role_name text,
  created_by_bot boolean NOT NULL DEFAULT false,
  lock_token uuid,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.discord_team_roles TO service_role;
ALTER TABLE public.discord_team_roles ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.discord_team_role_grants (
  team_id uuid NOT NULL REFERENCES public.discord_team_roles(team_id) ON DELETE CASCADE,
  discord_id text NOT NULL,
  role_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, discord_id)
);
CREATE INDEX discord_team_role_grants_role_idx ON public.discord_team_role_grants(role_id, discord_id);
GRANT ALL ON public.discord_team_role_grants TO service_role;
ALTER TABLE public.discord_team_role_grants ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.claim_discord_team_role(p_team_id uuid, p_token uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.discord_team_roles(team_id) VALUES(p_team_id) ON CONFLICT(team_id) DO NOTHING;
  UPDATE public.discord_team_roles SET lock_token=p_token,locked_until=now()+interval '5 minutes'
    WHERE team_id=p_team_id AND (locked_until IS NULL OR locked_until<now());
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_discord_team_role(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_discord_team_role(uuid,uuid) TO service_role;
COMMENT ON TABLE public.discord_team_roles IS 'Server-only Discord team-role mapping and per-team lease; no client access. Not official league roles.';
COMMENT ON TABLE public.discord_team_role_grants IS 'Server-only Discord role assignments to current team members after tournament application acceptance.';