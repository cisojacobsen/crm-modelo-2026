import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { tagsQuery, leadTagsQuery, TAG_COLORS, type LeadTag } from '@/lib/tags';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';

function tagError(error: Error) {
  const code = (error as Error & { code?: string }).code;
  return code === '23505' ? 'Já existe uma tag com esse nome.' : 'Não foi possível salvar as tags. Verifique sua permissão e tente novamente.';
}

export function TagBadge({ tag }: { tag: LeadTag }) {
  return <Badge variant="outline" data-tag-color={tag.cor} className="lead-tag max-w-full font-normal"><span className="truncate">{tag.nome}</span></Badge>;
}

export function TagsManager({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const tags = useQuery(tagsQuery);
  const [editing, setEditing] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [cor, setCor] = useState('azul');
  const [search, setSearch] = useState('');
  function reset() { setEditing(null); setNome(''); setCor('azul'); }
  const save = useMutation({
    mutationFn: async () => {
      if (!nome.trim()) throw new Error('Informe o nome da tag.');
      const values = { nome: nome.trim(), cor };
      const result = editing
        ? await supabase.from('tags').update(values).eq('id', editing).select('id').single()
        : await supabase.from('tags').insert(values).select('id').single();
      if (result.error) throw result.error;
    },
    onSuccess: () => { reset(); void queryClient.invalidateQueries({ queryKey: ['tags'] }); toast.success('Tag salva.'); },
    onError: (e: Error) => toast.error(tagError(e)),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('tags').delete().eq('id', id).select('id').single();
      if (error) throw error;
    },
    onSuccess: () => { reset(); void queryClient.invalidateQueries({ queryKey: ['tags'] }); void queryClient.invalidateQueries({ queryKey: ['lead-tags'] }); toast.success('Tag excluída.'); },
    onError: (e: Error) => toast.error(tagError(e)),
  });
  return <Dialog open={open} onOpenChange={value => { onOpenChange(value); if (!value) reset(); }}>
    <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
      <DialogHeader><DialogTitle>Gerenciar tags</DialogTitle><DialogDescription>Catálogo de categorias e classificações.</DialogDescription></DialogHeader>
      <form className="space-y-3 border-b pb-4" onSubmit={e => { e.preventDefault(); save.mutate(); }}>
        <Label htmlFor="tag-name">Nome da tag</Label>
        <Input id="tag-name" value={nome} maxLength={60} required onChange={e => setNome(e.target.value)} />
        <fieldset><legend className="mb-2 text-sm font-medium">Cor</legend><div className="flex flex-wrap gap-2">
          {TAG_COLORS.map(color => <Button key={color.value} type="button" variant="outline" size="icon" title={color.label} aria-label={`Cor ${color.label}`} aria-pressed={cor === color.value} onClick={() => setCor(color.value)} className={cor === color.value ? 'ring-2 ring-ring' : ''}><span data-tag-color={color.value} className="tag-swatch h-5 w-5 rounded-full" /></Button>)}
        </div></fieldset>
        <div className="flex gap-2"><Button type="submit" disabled={save.isPending || !nome.trim()}><Plus className="mr-1 h-4 w-4" />{editing ? 'Salvar tag' : 'Criar tag'}</Button>{editing && <Button type="button" variant="ghost" onClick={reset}>Cancelar</Button>}</div>
      </form>
      <Input aria-label="Buscar no catálogo de tags" placeholder="Buscar tags" value={search} onChange={e => setSearch(e.target.value)} />
      <div className="space-y-2">
        {tags.isLoading && <p className="text-sm text-muted-foreground">Carregando tags...</p>}
        {tags.isError && <p className="text-sm text-destructive">Não foi possível carregar as tags.</p>}
        {(tags.data ?? []).filter(t => t.nome.toLocaleLowerCase().includes(search.toLocaleLowerCase())).map(tag => <div key={tag.id} className="flex min-w-0 items-center justify-between gap-2 border-b py-2">
          <TagBadge tag={tag} /><div className="flex shrink-0 gap-1">
            <Button variant="ghost" size="icon" aria-label={`Editar tag ${tag.nome}`} title="Editar tag" onClick={() => { setEditing(tag.id); setNome(tag.nome); setCor(tag.cor); }}><Pencil className="h-4 w-4" /></Button>
            <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="icon" disabled={remove.isPending} aria-label={`Excluir tag ${tag.nome}`} title="Excluir tag"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Excluir {tag.nome}?</AlertDialogTitle><AlertDialogDescription>A tag será removida de todos os leads. Os leads não serão excluídos.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => remove.mutate(tag.id)}>Excluir tag</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
          </div>
        </div>)}
        {tags.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma tag cadastrada.</p>}
      </div>
    </DialogContent>
  </Dialog>;
}

export function LeadTagsEditor({ leadId, canEdit, isAdmin }: { leadId: string; canEdit: boolean; isAdmin: boolean }) {
  const tags = useQuery(tagsQuery);
  const links = useQuery(leadTagsQuery);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [managerOpen, setManagerOpen] = useState(false);
  const assigned = new Set((links.data ?? []).filter(link => link.lead_id === leadId).map(link => link.tag_id));
  const mutation = useMutation({
    mutationFn: async ({ id, checked }: { id: string; checked: boolean }) => {
      const result = checked
        ? await supabase.from('lead_tags').insert({ lead_id: leadId, tag_id: id }).select('tag_id').single()
        : await supabase.from('lead_tags').delete().eq('lead_id', leadId).eq('tag_id', id).select('tag_id').single();
      if (result.error) throw result.error;
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['lead-tags'] }); toast.success('Tags atualizadas.'); },
    onError: (e: Error) => toast.error(tagError(e)),
  });
  return <section className="space-y-2 border-b pb-3" aria-label="Tags do lead">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">Tags</h3><div className="flex gap-1">
      {canEdit && <Popover><PopoverTrigger asChild><Button variant="outline" size="sm" disabled={tags.isLoading || links.isLoading || tags.isError || links.isError}><Plus className="mr-1 h-4 w-4" />Selecionar tags</Button></PopoverTrigger><PopoverContent className="w-72 space-y-3" align="end">
        <Input aria-label="Buscar tags do lead" placeholder="Buscar tags" value={search} onChange={e => setSearch(e.target.value)} />
        <div className="max-h-60 space-y-3 overflow-y-auto">{(tags.data ?? []).filter(t => t.nome.toLocaleLowerCase().includes(search.toLocaleLowerCase())).map(tag => <Label key={tag.id} className="flex cursor-pointer items-center gap-2"><Checkbox checked={assigned.has(tag.id)} disabled={mutation.isPending} onCheckedChange={checked => mutation.mutate({ id: tag.id, checked: checked === true })} aria-label={`Tag ${tag.nome}`} /><TagBadge tag={tag} /></Label>)}{tags.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma tag cadastrada.</p>}</div>
        {isAdmin && <Button size="sm" variant="ghost" onClick={() => setManagerOpen(true)}><Plus className="mr-1 h-4 w-4" />Criar nova tag</Button>}
      </PopoverContent></Popover>}
      {isAdmin && <Button variant="ghost" size="icon" aria-label="Gerenciar tags do lead" title="Gerenciar tags" onClick={() => setManagerOpen(true)}><Settings2 className="h-4 w-4" /></Button>}
    </div></div>
    <div className="flex flex-wrap gap-1.5">{(tags.data ?? []).filter(t => assigned.has(t.id)).map(tag => <TagBadge key={tag.id} tag={tag} />)}{assigned.size === 0 && <span className="text-xs text-muted-foreground">Sem tags</span>}</div>
    {(tags.isError || links.isError) && <p className="text-xs text-destructive">Não foi possível carregar as tags.</p>}
    {isAdmin && <TagsManager open={managerOpen} onOpenChange={setManagerOpen} />}
  </section>;
}