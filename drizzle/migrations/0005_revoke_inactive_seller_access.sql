CREATE OR REPLACE FUNCTION public.is_crm_member(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT _user_id IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.responsaveis WHERE user_id = _user_id AND ativo IS TRUE)
  );
$$;

CREATE OR REPLACE FUNCTION public.current_responsavel_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT id FROM public.responsaveis WHERE user_id = auth.uid() AND ativo IS TRUE;
$$;