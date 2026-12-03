-- Run with psql "$SUPABASE_DB_URL" -X -v ON_ERROR_STOP=1 -f tests/database/seller-access.sql
-- Fixtures roll back; no permanent customer data changes.
BEGIN;
INSERT INTO public.responsaveis (nome, user_id, ativo)
VALUES ('Active access regression test', '00000000-0000-4000-8000-000000000092', true),
       ('Inactive access regression test', '00000000-0000-4000-8000-000000000093', false);
DO $$ BEGIN
  ASSERT public.is_crm_member('00000000-0000-4000-8000-000000000092'), 'Active seller must be a member';
END $$;
DO $$ BEGIN
  ASSERT NOT public.is_crm_member('00000000-0000-4000-8000-000000000093'), 'Inactive seller must not be a member';
END $$;
DO $$ BEGIN
  ASSERT NOT public.is_crm_member('00000000-0000-4000-8000-000000000094'), 'Seller without a linked record must not be a member';
END $$;
DO $$ BEGIN
  ASSERT NOT public.is_crm_member(NULL), 'Anonymous callers must not be members';
END $$;
DO $$ DECLARE admin_id uuid; BEGIN
  SELECT user_id INTO admin_id FROM public.user_roles WHERE role = 'admin' LIMIT 1;
  ASSERT admin_id IS NOT NULL, 'Admin fixture is required';
  ASSERT public.is_crm_member(admin_id), 'Administrator retains membership';
END $$;
ROLLBACK;