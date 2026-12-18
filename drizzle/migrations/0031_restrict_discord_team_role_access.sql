REVOKE ALL ON public.discord_team_roles, public.discord_team_role_grants FROM anon, authenticated, PUBLIC;
GRANT ALL ON public.discord_team_roles, public.discord_team_role_grants TO service_role;