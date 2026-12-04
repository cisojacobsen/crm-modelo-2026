CREATE UNIQUE INDEX IF NOT EXISTS motivos_perda_motivo_norm_idx ON public.motivos_perda (lower(btrim(motivo)));
DROP POLICY IF EXISTS "Admins insert motivos_perda" ON public.motivos_perda;
DROP POLICY IF EXISTS "Members insert motivos_perda" ON public.motivos_perda;
CREATE POLICY "Members insert motivos_perda" ON public.motivos_perda FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_crm_member((SELECT auth.uid()))) AND ativo = true AND char_length(btrim(motivo)) BETWEEN 3 AND 120);
INSERT INTO public.motivos_perda (motivo) VALUES
('Sem retorno'),('Perfil muito baixo'),('Fechou com outra empresa'),('Demora no follow'),('Preço'),('Cliente optou por não realizar o projeto')
ON CONFLICT DO NOTHING;