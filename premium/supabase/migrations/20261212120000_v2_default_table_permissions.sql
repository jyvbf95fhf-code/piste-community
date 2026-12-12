-- Future tables only. Keep explicit grants, existing policies and service_role intact.
-- A client-facing table must opt in with explicit grants and appropriate RLS.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated;
