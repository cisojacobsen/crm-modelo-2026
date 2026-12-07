DROP POLICY IF EXISTS "Only admins delete lead_notes" ON public.lead_notes;
DROP POLICY IF EXISTS "Admins or owner delete lead_notes" ON public.lead_notes;
CREATE POLICY "Admins or owner delete lead_notes" ON public.lead_notes FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')) OR lead_id IN (SELECT id FROM public.leads WHERE responsavel_id IN (SELECT public.current_responsavel_ids())));
DROP POLICY IF EXISTS "Only admins delete lead_attachments" ON public.lead_attachments;
DROP POLICY IF EXISTS "Admins or owner delete lead_attachments" ON public.lead_attachments;
CREATE POLICY "Admins or owner delete lead_attachments" ON public.lead_attachments FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')) OR lead_id IN (SELECT id FROM public.leads WHERE responsavel_id IN (SELECT public.current_responsavel_ids())));