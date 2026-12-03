-- Migration base do CRM Modelo: recria todo o schema em um banco vazio.
-- Idempotente: em um banco que já tem a estrutura, não altera nada.

-- ENUMS
DO $$ BEGIN CREATE TYPE public.app_role AS ENUM ('admin','staff','user'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.estagio_obra AS ENUM ('planejamento','execucao','finalizacao'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.investimento_faixa AS ENUM ('ate_5k','5k_15k','15k_30k','30k_50k','acima_50k'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.lead_stage AS ENUM ('novos','atendimento','primeiro_contato','orcamento','vendas','arquivo'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.lead_status AS ENUM ('aberto','ganho','abandonado'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- TABLES
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.responsaveis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  email text,
  ativo boolean NOT NULL DEFAULT true,
  user_id uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.motivos_perda (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  motivo text NOT NULL UNIQUE,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  telefone text NOT NULL,
  email text,
  cidade text,
  tipo_esquadria text[] NOT NULL DEFAULT '{}'::text[],
  investimento public.investimento_faixa,
  investimento_valor numeric,
  estagio_obra public.estagio_obra DEFAULT 'planejamento'::public.estagio_obra,
  mensagem text,
  stage public.lead_stage NOT NULL DEFAULT 'novos'::public.lead_stage,
  status public.lead_status NOT NULL DEFAULT 'aberto'::public.lead_status,
  quality_score smallint,
  motivo_perda text,
  fechado_em timestamptz,
  responsavel_id uuid REFERENCES public.responsaveis(id) ON DELETE SET NULL,
  utm_source text, utm_medium text, utm_campaign text, utm_term text, utm_content text,
  referrer text, landing_page text, gclid text, wbraid text, gbraid text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lead_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lead_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  note_id uuid REFERENCES public.lead_notes(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  file_name text NOT NULL,
  mime_type text,
  size_bytes bigint,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lead_tarefas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  responsavel_id uuid REFERENCES public.responsaveis(id) ON DELETE SET NULL,
  titulo text NOT NULL,
  descricao text,
  due_at timestamptz,
  concluida boolean NOT NULL DEFAULT false,
  concluida_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- INDEXES
CREATE INDEX IF NOT EXISTS leads_created_at_idx ON public.leads (created_at DESC);
CREATE INDEX IF NOT EXISTS leads_fechado_em_idx ON public.leads (fechado_em);
CREATE INDEX IF NOT EXISTS leads_responsavel_id_idx ON public.leads (responsavel_id);
CREATE INDEX IF NOT EXISTS lead_notes_lead_id_idx ON public.lead_notes (lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS lead_attachments_lead_id_idx ON public.lead_attachments (lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS lead_attachments_note_id_idx ON public.lead_attachments (note_id);
CREATE INDEX IF NOT EXISTS idx_lead_tarefas_due ON public.lead_tarefas (due_at);
CREATE INDEX IF NOT EXISTS idx_lead_tarefas_lead ON public.lead_tarefas (lead_id);
CREATE INDEX IF NOT EXISTS lead_tarefas_responsavel_id_idx ON public.lead_tarefas (responsavel_id);

-- FUNCTIONS
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.is_crm_member(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT _user_id IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION public.current_responsavel_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT id FROM public.responsaveis WHERE user_id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE OR REPLACE FUNCTION public.auto_assign_seller_on_lead_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.responsavel_id IS NULL AND auth.uid() IS NOT NULL
     AND NOT public.has_role(auth.uid(), 'admin') THEN
    SELECT id INTO NEW.responsavel_id FROM public.responsaveis
      WHERE user_id = auth.uid() LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.auto_assign_seller_on_lead_insert() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.current_responsavel_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.current_responsavel_ids() TO authenticated, service_role;

-- TRIGGERS
DROP TRIGGER IF EXISTS trg_leads_updated_at ON public.leads;
CREATE TRIGGER trg_leads_updated_at BEFORE UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS leads_auto_assign_seller ON public.leads;
CREATE TRIGGER leads_auto_assign_seller BEFORE INSERT ON public.leads FOR EACH ROW EXECUTE FUNCTION public.auto_assign_seller_on_lead_insert();
DROP TRIGGER IF EXISTS update_responsaveis_updated_at ON public.responsaveis;
CREATE TRIGGER update_responsaveis_updated_at BEFORE UPDATE ON public.responsaveis FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS update_motivos_perda_updated_at ON public.motivos_perda;
CREATE TRIGGER update_motivos_perda_updated_at BEFORE UPDATE ON public.motivos_perda FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS update_lead_tarefas_updated_at ON public.lead_tarefas;
CREATE TRIGGER update_lead_tarefas_updated_at BEFORE UPDATE ON public.lead_tarefas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- GRANTS
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leads, public.lead_notes, public.lead_attachments, public.lead_tarefas, public.responsaveis, public.motivos_perda TO authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT INSERT ON public.leads TO anon;
GRANT ALL ON public.leads, public.lead_notes, public.lead_attachments, public.lead_tarefas, public.responsaveis, public.motivos_perda, public.user_roles TO service_role;

-- RLS
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responsaveis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.motivos_perda ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_tarefas ENABLE ROW LEVEL SECURITY;

-- user_roles
DROP POLICY IF EXISTS "Users can view own roles" ON public.user_roles;
CREATE POLICY "Users can view own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- responsaveis
DROP POLICY IF EXISTS "Members read responsaveis" ON public.responsaveis;
CREATE POLICY "Members read responsaveis" ON public.responsaveis FOR SELECT TO authenticated
  USING ((SELECT public.is_crm_member((SELECT auth.uid()))));
DROP POLICY IF EXISTS "Admins insert responsaveis" ON public.responsaveis;
CREATE POLICY "Admins insert responsaveis" ON public.responsaveis FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins update responsaveis" ON public.responsaveis;
CREATE POLICY "Admins update responsaveis" ON public.responsaveis FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins delete responsaveis" ON public.responsaveis;
CREATE POLICY "Admins delete responsaveis" ON public.responsaveis FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- motivos_perda
DROP POLICY IF EXISTS "Members read motivos_perda" ON public.motivos_perda;
CREATE POLICY "Members read motivos_perda" ON public.motivos_perda FOR SELECT TO authenticated
  USING ((SELECT public.is_crm_member((SELECT auth.uid()))));
DROP POLICY IF EXISTS "Admins insert motivos_perda" ON public.motivos_perda;
CREATE POLICY "Admins insert motivos_perda" ON public.motivos_perda FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins update motivos_perda" ON public.motivos_perda;
CREATE POLICY "Admins update motivos_perda" ON public.motivos_perda FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins delete motivos_perda" ON public.motivos_perda;
CREATE POLICY "Admins delete motivos_perda" ON public.motivos_perda FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- leads
DROP POLICY IF EXISTS "Anyone can insert valid new leads" ON public.leads;
CREATE POLICY "Anyone can insert valid new leads" ON public.leads FOR INSERT TO anon, authenticated
WITH CHECK (
  char_length(btrim(nome)) BETWEEN 1 AND 200
  AND char_length(btrim(telefone)) BETWEEN 6 AND 40
  AND (email IS NULL OR char_length(email) <= 255)
  AND (mensagem IS NULL OR char_length(mensagem) <= 5000)
  AND (cidade IS NULL OR char_length(cidade) <= 200)
  AND stage = 'novos'::public.lead_stage
  AND status = 'aberto'::public.lead_status
  AND quality_score IS NULL
  AND motivo_perda IS NULL
  AND fechado_em IS NULL
  AND (responsavel_id IS NULL OR public.is_crm_member(auth.uid()))
);
DROP POLICY IF EXISTS "Admins, assigned seller or open queue select leads" ON public.leads;
CREATE POLICY "Admins, assigned seller or open queue select leads" ON public.leads FOR SELECT TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR responsavel_id IN (SELECT public.current_responsavel_ids())
  OR (responsavel_id IS NULL AND stage = 'novos'::public.lead_stage AND (SELECT public.is_crm_member((SELECT auth.uid()))))
);
DROP POLICY IF EXISTS "Admins, assigned seller or open queue update leads" ON public.leads;
CREATE POLICY "Admins, assigned seller or open queue update leads" ON public.leads FOR UPDATE TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR responsavel_id IN (SELECT public.current_responsavel_ids())
  OR (responsavel_id IS NULL AND stage = 'novos'::public.lead_stage AND (SELECT public.is_crm_member((SELECT auth.uid()))))
)
WITH CHECK (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR responsavel_id IN (SELECT public.current_responsavel_ids())
  OR responsavel_id IS NULL
);
DROP POLICY IF EXISTS "Only admins can delete leads" ON public.leads;
CREATE POLICY "Only admins can delete leads" ON public.leads FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- lead_notes
DROP POLICY IF EXISTS "Visible lead read notes" ON public.lead_notes;
CREATE POLICY "Visible lead read notes" ON public.lead_notes FOR SELECT TO authenticated
  USING (lead_id IN (SELECT id FROM public.leads));
DROP POLICY IF EXISTS "Visible lead insert notes" ON public.lead_notes;
CREATE POLICY "Visible lead insert notes" ON public.lead_notes FOR INSERT TO authenticated
  WITH CHECK (lead_id IN (SELECT id FROM public.leads));
DROP POLICY IF EXISTS "Visible lead update notes" ON public.lead_notes;
CREATE POLICY "Visible lead update notes" ON public.lead_notes FOR UPDATE TO authenticated
  USING (lead_id IN (SELECT id FROM public.leads)) WITH CHECK (lead_id IN (SELECT id FROM public.leads));
DROP POLICY IF EXISTS "Only admins delete lead_notes" ON public.lead_notes;
CREATE POLICY "Only admins delete lead_notes" ON public.lead_notes FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- lead_attachments
DROP POLICY IF EXISTS "Visible lead read attachments" ON public.lead_attachments;
CREATE POLICY "Visible lead read attachments" ON public.lead_attachments FOR SELECT TO authenticated
  USING (lead_id IN (SELECT id FROM public.leads));
DROP POLICY IF EXISTS "Visible lead insert attachments" ON public.lead_attachments;
CREATE POLICY "Visible lead insert attachments" ON public.lead_attachments FOR INSERT TO authenticated
  WITH CHECK (lead_id IN (SELECT id FROM public.leads));
DROP POLICY IF EXISTS "Visible lead update attachments" ON public.lead_attachments;
CREATE POLICY "Visible lead update attachments" ON public.lead_attachments FOR UPDATE TO authenticated
  USING (lead_id IN (SELECT id FROM public.leads)) WITH CHECK (lead_id IN (SELECT id FROM public.leads));
DROP POLICY IF EXISTS "Only admins delete lead_attachments" ON public.lead_attachments;
CREATE POLICY "Only admins delete lead_attachments" ON public.lead_attachments FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- lead_tarefas
DROP POLICY IF EXISTS "Admins or own seller select tarefas" ON public.lead_tarefas;
CREATE POLICY "Admins or own seller select tarefas" ON public.lead_tarefas FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')) OR responsavel_id IN (SELECT public.current_responsavel_ids()));
DROP POLICY IF EXISTS "Admins or own seller insert tarefas" ON public.lead_tarefas;
CREATE POLICY "Admins or own seller insert tarefas" ON public.lead_tarefas FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')) OR responsavel_id IN (SELECT public.current_responsavel_ids()));
DROP POLICY IF EXISTS "Admins or own seller update tarefas" ON public.lead_tarefas;
CREATE POLICY "Admins or own seller update tarefas" ON public.lead_tarefas FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')) OR responsavel_id IN (SELECT public.current_responsavel_ids()))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')) OR responsavel_id IN (SELECT public.current_responsavel_ids()));
DROP POLICY IF EXISTS "Admins or own seller delete tarefas" ON public.lead_tarefas;
CREATE POLICY "Admins or own seller delete tarefas" ON public.lead_tarefas FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')) OR responsavel_id IN (SELECT public.current_responsavel_ids()));

-- STORAGE (o bucket privado 'lead-attachments' é criado pela ferramenta de storage)
DROP POLICY IF EXISTS "CRM members read lead attachments" ON storage.objects;
CREATE POLICY "CRM members read lead attachments" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'lead-attachments' AND public.is_crm_member(auth.uid()));
DROP POLICY IF EXISTS "CRM members upload lead attachments" ON storage.objects;
CREATE POLICY "CRM members upload lead attachments" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'lead-attachments' AND public.is_crm_member(auth.uid()));
DROP POLICY IF EXISTS "CRM members update lead attachments" ON storage.objects;
CREATE POLICY "CRM members update lead attachments" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'lead-attachments' AND public.is_crm_member(auth.uid()))
  WITH CHECK (bucket_id = 'lead-attachments' AND public.is_crm_member(auth.uid()));
DROP POLICY IF EXISTS "CRM members delete lead attachments" ON storage.objects;
CREATE POLICY "CRM members delete lead attachments" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'lead-attachments' AND public.is_crm_member(auth.uid()));