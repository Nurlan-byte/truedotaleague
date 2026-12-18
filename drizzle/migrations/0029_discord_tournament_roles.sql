CREATE TABLE public.discord_tournament_roles (
  tournament_id uuid PRIMARY KEY,
  role_id text NOT NULL,
  role_name text NOT NULL,
  created_by_bot boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.discord_tournament_roles TO service_role;
ALTER TABLE public.discord_tournament_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.discord_role_grants (
  tournament_id uuid NOT NULL,
  discord_id text NOT NULL,
  role_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tournament_id, discord_id)
);
GRANT ALL ON public.discord_role_grants TO service_role;
ALTER TABLE public.discord_role_grants ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.discord_tournament_roles IS 'Discord role of a tournament; server-only (service role), no client policies by design.';
COMMENT ON TABLE public.discord_role_grants IS 'Players the bot gave a tournament role to; server-only (service role), no client policies by design.';