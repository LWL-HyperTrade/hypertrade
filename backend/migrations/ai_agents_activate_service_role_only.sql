-- Only the backend (service role) may activate agents. The function runs as its
-- owner and trusts the caps it is given, so anyone holding the public anon key
-- could skip the server's checks.
--
-- The earlier ai_agents_activate_* files revoke from PUBLIC only, but Supabase
-- also grants new functions to anon and authenticated directly. Run this after
-- any of them.

REVOKE EXECUTE ON FUNCTION public.activate_ai_agent_under_cap(uuid, text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_ai_agent_under_cap(uuid, text, integer, integer)
  TO service_role;
