-- Run with psql "$SUPABASE_DB_URL" -X -v ON_ERROR_STOP=1 -f tests/database/lead-tags.sql
-- Transactional catalog/association regression tests; fixtures never persist.
BEGIN;
DO $$ BEGIN
  ASSERT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.tags'::regclass), 'Catalog requires RLS';
  ASSERT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.lead_tags'::regclass), 'Lead associations require RLS';
END $$;
DO $$ BEGIN
  ASSERT NOT has_table_privilege('anon', 'public.tags', 'SELECT'), 'Anonymous visitors cannot read the catalog';
  ASSERT NOT has_table_privilege('anon', 'public.lead_tags', 'INSERT'), 'Public lead submissions cannot assign tags';
END $$;
DO $$ BEGIN
  ASSERT (SELECT count(*) = 3 AND bool_and(concat(qual, with_check) LIKE '%has_role%' AND concat(qual, with_check) NOT LIKE '%current_responsavel_ids%')
          FROM pg_policies WHERE schemaname = 'public' AND tablename = 'tags' AND cmd IN ('INSERT','UPDATE','DELETE')),
    'Only administrators can create, rename, recolor or delete catalog tags';
END $$;
DO $$ BEGIN
  ASSERT (SELECT count(*) = 2 AND bool_and(concat(qual, with_check) LIKE '%current_responsavel_ids%' AND concat(qual, with_check) LIKE '%responsavel_id%' AND concat(qual, with_check) LIKE '%has_role%')
          FROM pg_policies WHERE schemaname = 'public' AND tablename = 'lead_tags' AND cmd IN ('INSERT','DELETE')),
    'Association writes require administrator or active assigned seller, never open-queue visibility alone';
END $$;
DO $$ BEGIN
  ASSERT (SELECT count(*) = 1 AND bool_and(qual LIKE '%is_crm_member%' AND qual LIKE '%leads%')
          FROM pg_policies WHERE schemaname = 'public' AND tablename = 'lead_tags' AND cmd = 'SELECT'),
    'Association reads require active CRM membership and visible leads';
END $$;
DO $$ DECLARE tag uuid; lead uuid; BEGIN
  INSERT INTO public.tags(nome, cor) VALUES ('Tags regression fixture', 'verde') RETURNING id INTO tag;
  BEGIN
    INSERT INTO public.tags(nome) VALUES (' TAGS REGRESSION FIXTURE ');
    RAISE EXCEPTION 'Case-insensitive duplicate tag was accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  INSERT INTO public.leads(nome, telefone) VALUES ('Tag regression lead', '11999999999') RETURNING id INTO lead;
  INSERT INTO public.lead_tags(lead_id, tag_id) VALUES (lead, tag);
  BEGIN
    INSERT INTO public.lead_tags(lead_id, tag_id) VALUES (lead, tag);
    RAISE EXCEPTION 'Duplicate association was accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  ASSERT (SELECT count(*) = 1 FROM public.lead_tags WHERE lead_id = lead AND tag_id = tag), 'A lead retains its catalog association';
  ASSERT (SELECT count(*) = 2 AND bool_and(confdeltype = 'c') FROM pg_constraint
          WHERE conrelid = 'public.lead_tags'::regclass AND contype = 'f'), 'Deleting a tag or lead cascades only to associations';
END $$;
ROLLBACK;