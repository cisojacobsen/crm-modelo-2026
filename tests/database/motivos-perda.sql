-- Run: psql -v ON_ERROR_STOP=1 -f tests/database/motivos-perda.sql
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='motivos_perda' AND cmd='INSERT' AND qual IS NULL AND with_check LIKE '%is_crm_member%') THEN
    RAISE EXCEPTION 'CRM members must be able to add loss reasons'; END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename='motivos_perda' AND cmd IN ('UPDATE','DELETE') AND coalesce(qual,'') NOT LIKE '%has_role%') THEN
    RAISE EXCEPTION 'only admins may edit or deactivate loss reasons'; END IF;
  IF has_table_privilege('anon','public.motivos_perda','INSERT') THEN
    RAISE EXCEPTION 'anon must not insert loss reasons'; END IF;
  IF (SELECT count(*) FROM public.motivos_perda WHERE motivo IN ('Sem retorno','Perfil muito baixo','Fechou com outra empresa','Demora no follow','Preço','Cliente optou por não realizar o projeto')) <> 6 THEN
    RAISE EXCEPTION 'default loss reasons missing'; END IF;
END $$;
DO $$ BEGIN
  INSERT INTO public.motivos_perda (motivo) VALUES ('  sem RETORNO ');
  RAISE EXCEPTION 'duplicate (case-insensitive) reason was accepted';
EXCEPTION WHEN unique_violation THEN NULL; END $$;
ROLLBACK;
