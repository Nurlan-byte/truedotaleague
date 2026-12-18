CREATE FUNCTION public.amateur_player_rating_exceeded(p_title text, p_ratings integer[]) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public AS $fn$
SELECT (lower(coalesce(p_title,'')) LIKE '%amateur%' OR lower(coalesce(p_title,'')) LIKE '%амат%') AND EXISTS (SELECT 1 FROM unnest(p_ratings) r WHERE r > 3500);
$fn$;
REVOKE ALL ON FUNCTION public.amateur_player_rating_exceeded(text,integer[]) FROM PUBLIC, anon, authenticated;
DO $migration$
DECLARE old_definition text; new_definition text;
BEGIN
SELECT pg_get_functiondef('public.submit_application(uuid,uuid,uuid,text)'::regprocedure) INTO old_definition;
new_definition := replace(old_definition, '  SELECT count(*) INTO _accepted FROM public.applications', E'  IF public.amateur_player_rating_exceeded(_t.title, ARRAY(SELECT p.competitive_rating FROM public.team_members m JOIN public.profiles p ON p.id=m.profile_id WHERE m.team_id=p_team_id AND m.position BETWEEN 0 AND 4)) THEN\n    RAISE EXCEPTION ''amateur_player_rating_limit'';\n  END IF;\n\n  SELECT count(*) INTO _accepted FROM public.applications');
IF new_definition = old_definition THEN RAISE EXCEPTION 'submit_application insertion point not found'; END IF;
EXECUTE new_definition;
END $migration$;
DO $tests$
BEGIN
IF public.amateur_player_rating_exceeded('Amateur Cup #3', ARRAY[3500,3500,3500,3500,2500]) THEN RAISE EXCEPTION '3500 must be allowed'; END IF;
IF NOT public.amateur_player_rating_exceeded('TDL Amateur #3', ARRAY[3501,1000,1000,1000,1000]) THEN RAISE EXCEPTION '3501 must be rejected'; END IF;
IF NOT public.amateur_player_rating_exceeded('Аматорский кубок', ARRAY[4500]) THEN RAISE EXCEPTION 'legacy amateur title must be recognised'; END IF;
IF public.amateur_player_rating_exceeded('Rising Cup #1', ARRAY[4500]) THEN RAISE EXCEPTION 'Rising must remain unchanged'; END IF;
IF public.amateur_player_rating_exceeded('Challenger Cup', ARRAY[4500]) THEN RAISE EXCEPTION 'Challenger must remain unchanged'; END IF;
END $tests$;