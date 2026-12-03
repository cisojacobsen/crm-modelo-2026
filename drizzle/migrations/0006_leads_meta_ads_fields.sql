ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS meta_platform text,
  ADD COLUMN IF NOT EXISTS meta_campaign_name text,
  ADD COLUMN IF NOT EXISTS meta_adset_name text,
  ADD COLUMN IF NOT EXISTS meta_ad_name text,
  ADD COLUMN IF NOT EXISTS meta_form_name text,
  ADD COLUMN IF NOT EXISTS meta_respostas_formulario jsonb;
DROP POLICY IF EXISTS "Anyone can insert valid new leads" ON public.leads;
CREATE POLICY "Anyone can insert valid new leads" ON public.leads FOR INSERT TO anon, authenticated
WITH CHECK (
  char_length(btrim(nome)) BETWEEN 1 AND 200
  AND char_length(btrim(telefone)) BETWEEN 6 AND 40
  AND (email IS NULL OR char_length(email) <= 255)
  AND (mensagem IS NULL OR char_length(mensagem) <= 5000)
  AND (cidade IS NULL OR char_length(cidade) <= 200)
  AND (meta_platform IS NULL OR char_length(meta_platform) <= 500)
  AND (meta_campaign_name IS NULL OR char_length(meta_campaign_name) <= 500)
  AND (meta_adset_name IS NULL OR char_length(meta_adset_name) <= 500)
  AND (meta_ad_name IS NULL OR char_length(meta_ad_name) <= 500)
  AND (meta_form_name IS NULL OR char_length(meta_form_name) <= 500)
  AND (meta_respostas_formulario IS NULL OR char_length(meta_respostas_formulario::text) <= 20000)
  AND stage = 'novos'::public.lead_stage
  AND status = 'aberto'::public.lead_status
  AND quality_score IS NULL
  AND motivo_perda IS NULL
  AND fechado_em IS NULL
  AND (responsavel_id IS NULL OR public.is_crm_member(auth.uid()))
);