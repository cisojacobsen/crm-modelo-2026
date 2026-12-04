import { supabase } from '@/integrations/supabase/client';

export type LeadTag = { id: string; nome: string; cor: string };
export const TAG_COLORS = [
  { value: 'azul', label: 'Azul' }, { value: 'verde', label: 'Verde' },
  { value: 'vermelho', label: 'Vermelho' }, { value: 'ambar', label: 'Âmbar' },
  { value: 'violeta', label: 'Violeta' }, { value: 'cinza', label: 'Cinza' },
] as const;

export const tagsQuery = {
  queryKey: ['tags'] as const,
  queryFn: async (): Promise<LeadTag[]> => {
    const { data, error } = await supabase.from('tags').select('id,nome,cor').order('nome');
    if (error) throw error;
    return data ?? [];
  },
};
export const leadTagsQuery = {
  queryKey: ['lead-tags'] as const,
  queryFn: async () => {
    const { data, error } = await supabase.from('lead_tags').select('lead_id,tag_id');
    if (error) throw error;
    return data ?? [];
  },
};

/** Multiple filters match at least one selected tag. */
export function matchesTags(assigned: string[], selected: string[]): boolean {
  return selected.length === 0 || selected.some(id => assigned.includes(id));
}