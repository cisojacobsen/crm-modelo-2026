CREATE TABLE public.tags (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 1 AND 60),
 cor text NOT NULL DEFAULT 'azul' CHECK (cor IN ('azul','verde','vermelho','ambar','violeta','cinza')),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tags TO authenticated;
GRANT ALL ON public.tags TO service_role;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX tags_nome_unique ON public.tags (lower(btrim(nome)));
CREATE POLICY "Members read tags" ON public.tags FOR SELECT TO authenticated USING ((select public.is_crm_member((select auth.uid()))));
CREATE POLICY "Admins create tags" ON public.tags FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins edit tags" ON public.tags FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete tags" ON public.tags FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE TABLE public.lead_tags (
 lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
 tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (lead_id, tag_id)
);
GRANT SELECT, INSERT, DELETE ON public.lead_tags TO authenticated;
GRANT ALL ON public.lead_tags TO service_role;
ALTER TABLE public.lead_tags ENABLE ROW LEVEL SECURITY;
CREATE INDEX lead_tags_tag_id_idx ON public.lead_tags(tag_id);
CREATE POLICY "Visible leads read tags" ON public.lead_tags FOR SELECT TO authenticated USING ((select public.is_crm_member((select auth.uid()))) AND lead_id IN (SELECT id FROM public.leads));
CREATE POLICY "Lead owners assign tags" ON public.lead_tags FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')) OR lead_id IN (SELECT id FROM public.leads WHERE responsavel_id IN (SELECT public.current_responsavel_ids())));
CREATE POLICY "Lead owners remove tags" ON public.lead_tags FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')) OR lead_id IN (SELECT id FROM public.leads WHERE responsavel_id IN (SELECT public.current_responsavel_ids())));