REVOKE ALL ON public.tags, public.lead_tags FROM anon, PUBLIC;
REVOKE UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.lead_tags FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.tags FROM authenticated;