import * as React from "react";
import { Copy as CopyIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Plus,
  Paperclip,
  Trophy,
  XCircle,
  MessageSquare,
  Phone,
  Mail,
  Download,
  Trash2,
  Users,
  CheckSquare,
  Square,
  UserRound,
  Tag,
  Pencil,
  Search,
  SlidersHorizontal,
  X,
  CalendarIcon,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { useServerFn } from "@tanstack/react-start";
import { createUser } from "@/lib/users.functions";
import {
  STAGES,
  STATUS_LABELS,
  INVESTIMENTO_LABELS,
  maskPhone,
  channelLabel,
  resolveChannel,
  hasMetaData,
  metaSummary,
  utmSummary,
  type Stage,
} from "@/lib/leads";
import { responsaveisQuery, motivosPerdaQuery, toDateInput, type Tarefa, type Responsavel } from "@/lib/crm-data";
import { leadsToCsv, downloadCsv } from "@/lib/export-csv";
import { cn } from "@/lib/utils";
import { STAGE_STYLE } from "@/lib/stage-style";
import { tagsQuery, leadTagsQuery, matchesTags } from "@/lib/tags";
import { TagBadge, TagsManager, LeadTagsEditor } from "@/components/lead-tags";
import { Checkbox } from "@/components/ui/checkbox";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export const Route = createFileRoute("/_authenticated/crm")({
  head: () => ({
    meta: [
      { title: "Funil de vendas — Modelo CRM 2026" },
      { name: "description", content: "Gestão de oportunidades e leads do Modelo CRM 2026." },
      { property: "og:title", content: "Funil de vendas — Modelo CRM 2026" },
      { property: "og:description", content: "Gestão de oportunidades e leads." },
      { name: "robots", content: "noindex" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CrmPage,
});

type Lead = {
  id: string;
  nome: string;
  telefone: string;
  cidade: string | null;
  email: string | null;
  tipo_esquadria: string[];
  investimento: string | null;
  investimento_valor: number | null;
  stage: Stage;
  status: string;
  estagio_obra: string | null;
  motivo_perda: string | null;
  fechado_em: string | null;
  responsavel_id: string | null;
  mensagem: string | null;
  quality_score: number | null;
  landing_page: string | null;
  updated_at: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
  gclid: string | null;
  wbraid: string | null;
  gbraid: string | null;
  referrer: string | null;
  meta_platform: string | null;
  meta_campaign_name: string | null;
  meta_adset_name: string | null;
  meta_ad_name: string | null;
  meta_form_name: string | null;
  meta_respostas_formulario: unknown;
  created_at: string;
};

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

// Busca por nome tolerante a maiúsculas/minúsculas e acentos
function normalizarTexto(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function CrmPage() {
  const queryClient = useQueryClient();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [fechamentoFrom, setFechamentoFrom] = useState("");
  const [fechamentoTo, setFechamentoTo] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("todos");
  const [responsavelFilter, setResponsavelFilter] = useState<string>("todos");
  const [motivoFilter, setMotivoFilter] = useState<string>("todos");
  const [canalFilter, setCanalFilter] = useState<string>("todos");
  const [tagFilter, setTagFilter] = useState<string[]>([]);
  const [nomeBusca, setNomeBusca] = useState("");
  const [tagsOpen, setTagsOpen] = useState(false);
  const [selected, setSelected] = useState<Lead | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [equipeOpen, setEquipeOpen] = useState(false);
  const { isAdmin: isAdminUser } = useIsAdmin();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFrom, setExportFrom] = useState<Date | undefined>(undefined);
  const [exportTo, setExportTo] = useState<Date | undefined>(undefined);

  const leadsQuery = useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Lead[];
    },
  });

  const tags = useQuery(tagsQuery);
  const tagLinks = useQuery(leadTagsQuery);
  const tagsByLead = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const link of tagLinks.data ?? []) map.set(link.lead_id, [...(map.get(link.lead_id) ?? []), link.tag_id]);
    return map;
  }, [tagLinks.data]);
  const responsaveis = useQuery(responsaveisQuery);
  const motivos = useQuery(motivosPerdaQuery);
  const responsavelById = useMemo(() => {
    const map = new Map<string, Responsavel>();
    for (const r of responsaveis.data ?? []) map.set(r.id, r);
    return map;
  }, [responsaveis.data]);

  const motivoOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of motivos.data ?? []) set.add(m.motivo);
    for (const l of leadsQuery.data ?? []) if (l.motivo_perda) set.add(l.motivo_perda);
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [motivos.data, leadsQuery.data]);

  const canalOptions = useMemo(() => {
    const set = new Set<string>();
    for (const l of leadsQuery.data ?? []) set.add(resolveChannel(l));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [leadsQuery.data]);

  const buscaNormalizada = useMemo(() => normalizarTexto(nomeBusca), [nomeBusca]);

  const leads = useMemo(() => {
    const all = leadsQuery.data ?? [];
    return all.filter((l) => {
      if (buscaNormalizada && !normalizarTexto(l.nome).includes(buscaNormalizada)) return false;
      const created = new Date(l.created_at);
      if (from && created < new Date(`${from}T00:00:00`)) return false;
      if (to && created > new Date(`${to}T23:59:59`)) return false;
      if (statusFilter !== "todos" && l.status !== statusFilter) return false;
      if (responsavelFilter === "sem" && l.responsavel_id) return false;
      if (responsavelFilter !== "todos" && responsavelFilter !== "sem" && l.responsavel_id !== responsavelFilter)
        return false;
      if (motivoFilter !== "todos" && (l.motivo_perda ?? "") !== motivoFilter) return false;
      if (canalFilter !== "todos" && resolveChannel(l) !== canalFilter) return false;
      if (!matchesTags(tagsByLead.get(l.id) ?? [], tagFilter)) return false;
      if (fechamentoFrom || fechamentoTo) {
        if (l.status !== "ganho" && l.status !== "abandonado") return false;
        const closed = l.fechado_em ? new Date(l.fechado_em) : null;
        if (!closed) return false;
        if (fechamentoFrom && closed < new Date(`${fechamentoFrom}T00:00:00`)) return false;
        if (fechamentoTo && closed > new Date(`${fechamentoTo}T23:59:59`)) return false;
      }
      return true;
    });
  }, [
    leadsQuery.data,
    from,
    to,
    fechamentoFrom,
    fechamentoTo,
    statusFilter,
    responsavelFilter,
    motivoFilter,
    canalFilter,
    tagFilter,
    tagsByLead,
    buscaNormalizada,
  ]);

  function clearFilters() {
    setFrom("");
    setTo("");
    setFechamentoFrom("");
    setFechamentoTo("");
    setStatusFilter("todos");
    setResponsavelFilter("todos");
    setMotivoFilter("todos");
    setCanalFilter("todos");
    setTagFilter([]);
    setNomeBusca("");
  }

  const statusLabels: Record<string, string> = {
    aberto: "Aberto",
    ganho: "Ganho",
    abandonado: "Perdido",
  };

  const activeFilters: { key: string; label: string; value: string; clear: () => void }[] = [];
  if (from) activeFilters.push({ key: "from", label: "Criado de", value: from, clear: () => setFrom("") });
  if (to) activeFilters.push({ key: "to", label: "Criado até", value: to, clear: () => setTo("") });
  if (fechamentoFrom)
    activeFilters.push({
      key: "fFrom",
      label: "Fechamento de",
      value: fechamentoFrom,
      clear: () => setFechamentoFrom(""),
    });
  if (fechamentoTo)
    activeFilters.push({
      key: "fTo",
      label: "Fechamento até",
      value: fechamentoTo,
      clear: () => setFechamentoTo(""),
    });
  if (statusFilter !== "todos")
    activeFilters.push({
      key: "status",
      label: "Status",
      value: statusLabels[statusFilter] ?? statusFilter,
      clear: () => setStatusFilter("todos"),
    });
  if (responsavelFilter !== "todos")
    activeFilters.push({
      key: "resp",
      label: "Responsável",
      value: responsavelFilter === "sem" ? "Sem responsável" : (responsavelById.get(responsavelFilter)?.nome ?? "—"),
      clear: () => setResponsavelFilter("todos"),
    });
  if (motivoFilter !== "todos")
    activeFilters.push({
      key: "motivo",
      label: "Motivo",
      value: motivoFilter,
      clear: () => setMotivoFilter("todos"),
    });
  if (canalFilter !== "todos")
    activeFilters.push({
      key: "canal",
      label: "Canal",
      value: canalFilter,
      clear: () => setCanalFilter("todos"),
    });

  if (buscaNormalizada)
    activeFilters.push({
      key: "nome",
      label: "Nome",
      value: nomeBusca.trim(),
      clear: () => setNomeBusca(""),
    });

  for (const id of tagFilter) {
    activeFilters.push({ key: `tag-${id}`, label: "Tag", value: tags.data?.find(t => t.id === id)?.nome ?? "—", clear: () => setTagFilter(current => current.filter(value => value !== id)) });
  }

  // Mantém o lead aberto sincronizado com os dados mais recentes
  useEffect(() => {
    if (!selected) return;
    const fresh = (leadsQuery.data ?? []).find((l) => l.id === selected.id);
    if (fresh && fresh !== selected) setSelected(fresh);
  }, [leadsQuery.data]); // eslint-disable-line react-hooks/exhaustive-deps

  // Notificação em tempo real de novos leads
  const seenRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const channel = supabase
      .channel("crm-new-leads")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "leads" }, (payload) => {
        const lead = payload.new as { id: string; nome?: string; cidade?: string | null };
        if (seenRef.current.has(lead.id)) return;
        seenRef.current.add(lead.id);
        queryClient.invalidateQueries({ queryKey: ["leads"] });
        toast.success(`Novo lead: ${lead.nome ?? "sem nome"}`, {
          description: lead.cidade ? `Cidade: ${lead.cidade}` : "Confira no funil de vendas.",
          duration: 10000,
        });
        try {
          const ctx = new (
            window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
          )();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.value = 880;
          gain.gain.setValueAtTime(0.05, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
          osc.start();
          osc.stop(ctx.currentTime + 0.4);
        } catch {
          /* som é opcional */
        }
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const moveMutation = useMutation({
    mutationFn: async ({ id, stage }: { id: string; stage: Stage }) => {
      const { error } = await supabase.from("leads").update({ stage }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["leads"] }),
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  function onDrop(e: React.DragEvent, stage: Stage) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    if (id) moveMutation.mutate({ id, stage });
  }

  const total = leads.reduce((acc, l) => acc + (l.investimento_valor ?? 0), 0);

  function exportCsv() {
    setExportOpen(true);
  }

  function confirmExport() {
    const fromDate = exportFrom ? new Date(exportFrom) : undefined;
    const toDate = exportTo ? new Date(exportTo) : undefined;
    if (fromDate) fromDate.setHours(0, 0, 0, 0);
    if (toDate) toDate.setHours(23, 59, 59, 999);

    const filtered = leads.filter((l) => {
      const created = new Date(l.created_at);
      if (fromDate && created < fromDate) return false;
      if (toDate && created > toDate) return false;
      return true;
    });

    if (filtered.length === 0) {
      toast.error("Nenhum lead para exportar no período selecionado.");
      return;
    }

    const exportLeads = filtered.map(l => ({ ...l, tags: (tags.data ?? []).filter(t => (tagsByLead.get(l.id) ?? []).includes(t.id)).map(t => t.nome) }));
    const csv = leadsToCsv(exportLeads, (id) => (id ? (responsavelById.get(id)?.nome ?? "") : ""));
    downloadCsv(`leads-${toDateInput(new Date())}.csv`, csv);
    toast.success(`${filtered.length} lead(s) exportado(s).`);
    setExportOpen(false);
    setExportFrom(undefined);
    setExportTo(undefined);
  }

  function DatePicker({
    value,
    onChange,
    placeholder,
  }: {
    value: Date | undefined;
    onChange: (date: Date | undefined) => void;
    placeholder?: string;
  }) {
    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn("w-full justify-start text-left font-normal", !value && "text-muted-foreground")}
          >
            <CalendarIcon className="mr-2 h-4 w-4" />
            {value ? format(value, "dd/MM/yyyy") : <span>{placeholder ?? "Selecione"}</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={value}
            onSelect={onChange}
            initialFocus
            className="p-3 pointer-events-auto"
          />
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col p-4 md:h-dvh md:p-6">
      <CrmMenuEvents onExport={exportCsv} onEquipe={() => isAdminUser && setEquipeOpen(true)} />
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl">Funil de vendas</h1>
          <p className="text-sm text-muted-foreground">
            {leads.length} oportunidades · {BRL.format(total)} em pipeline
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={nomeBusca}
              onChange={(e) => setNomeBusca(e.target.value)}
              placeholder="Buscar lead por nome"
              aria-label="Buscar lead por nome"
              className="h-9 pl-8 pr-8"
            />
            {nomeBusca && (
              <button
                type="button"
                aria-label="Limpar busca por nome"
                onClick={() => setNomeBusca("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Button variant="outline" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal className="mr-1 h-4 w-4" /> Filtrar
            {activeFilters.length > 0 && (
              <Badge variant="secondary" className="ml-2 h-5 px-1.5 text-[11px]">
                {activeFilters.length}
              </Badge>
            )}
          </Button>
          <Button variant="outline" className="hidden lg:inline-flex" onClick={exportCsv}>
            <Download className="mr-1 h-4 w-4" /> Exportar CSV
          </Button>

          {isAdminUser && (
            <Button variant="outline" className="hidden md:inline-flex" onClick={() => setEquipeOpen(true)}>
              <Users className="mr-1 h-4 w-4" /> Responsáveis
            </Button>
          )}
          {isAdminUser && <Button variant="outline" onClick={() => setTagsOpen(true)}><Tag className="mr-1 h-4 w-4" />Tags</Button>}
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1 h-4 w-4" /> Nova oportunidade
          </Button>
        </div>
      </div>

      {activeFilters.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {activeFilters.map((f) => (
            <Badge key={f.key} variant="secondary" className="gap-1 py-1 pl-2.5 pr-1 font-normal">
              <span className="text-muted-foreground">{f.label}:</span> {f.value}
              <button
                type="button"
                aria-label={`Remover filtro ${f.label}`}
                onClick={f.clear}
                className="ml-0.5 rounded-full p-0.5 hover:bg-foreground/10"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Limpar tudo
          </Button>
        </div>
      )}

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-sm">
          <SheetHeader>
            <SheetTitle>Filtros</SheetTitle>
            <SheetDescription>Refine as oportunidades exibidas no funil.</SheetDescription>
          </SheetHeader>

          <div className="mt-6 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Nome do lead</p>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={nomeBusca}
                  onChange={(e) => setNomeBusca(e.target.value)}
                  placeholder="Ex.: Maria Souza"
                  aria-label="Buscar lead por nome nos filtros"
                  className="pl-8"
                />
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Criação do lead</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="from" className="text-xs">
                    De
                  </Label>
                  <Input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="to" className="text-xs">
                    Até
                  </Label>
                  <Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Data de fechamento</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="fechamentoFrom" className="text-xs">
                    De
                  </Label>
                  <Input
                    id="fechamentoFrom"
                    type="date"
                    value={fechamentoFrom}
                    onChange={(e) => setFechamentoFrom(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fechamentoTo" className="text-xs">
                    Até
                  </Label>
                  <Input
                    id="fechamentoTo"
                    type="date"
                    value={fechamentoTo}
                    onChange={(e) => setFechamentoTo(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Classificação</p>
              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="aberto">Aberto</SelectItem>
                    <SelectItem value="ganho">Ganho</SelectItem>
                    <SelectItem value="abandonado">Perdido</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Responsável</Label>
                <Select value={responsavelFilter} onValueChange={setResponsavelFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="sem">Sem responsável</SelectItem>
                    {(responsaveis.data ?? []).map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Motivo de perda</Label>
                <Select value={motivoFilter} onValueChange={setMotivoFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    {motivoOptions.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Canal</Label>
                <Select value={canalFilter} onValueChange={setCanalFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    {canalOptions.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <fieldset className="space-y-3">
              <legend className="text-xs font-medium uppercase text-muted-foreground">Tags — qualquer uma</legend>
              <div className="max-h-48 space-y-3 overflow-y-auto">
                {(tags.data ?? []).map(tag => <Label key={tag.id} className="flex cursor-pointer items-center gap-2"><Checkbox aria-label={`Filtrar tag ${tag.nome}`} checked={tagFilter.includes(tag.id)} onCheckedChange={checked => setTagFilter(current => checked === true ? [...current, tag.id] : current.filter(id => id !== tag.id))} /><TagBadge tag={tag} /></Label>)}
                {tags.data?.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma tag cadastrada.</p>}
              </div>
            </fieldset>

            <div className="flex gap-2 border-t pt-4">
              <Button variant="outline" className="flex-1" onClick={clearFilters} disabled={activeFilters.length === 0}>
                Limpar
              </Button>
              <Button className="flex-1" onClick={() => setFiltersOpen(false)}>
                Ver {leads.length} resultado{leads.length === 1 ? "" : "s"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {leadsQuery.isLoading || tags.isLoading || tagLinks.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando leads...</p>
      ) : (
        <StageBoard>
          {STAGES.map((stage, idx) => {
            const st = STAGE_STYLE[stage.key]!;
            const StIcon = st.icon;
            const items = leads.filter((l) => l.stage === stage.key);
            const stageTotal = items.reduce((acc, l) => acc + (l.investimento_valor ?? 0), 0);
            return (
              <div
                key={stage.key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onDrop(e, stage.key)}
                data-stage-col={stage.key}
                className="relative flex h-full w-72 shrink-0 snap-start flex-col overflow-hidden rounded-xl bg-surface p-3"
              >
                <div className={cn("absolute inset-x-0 top-0 h-1", st.bar)} />
                <div className="sticky top-0 z-10 mb-3 rounded-lg bg-surface px-1 py-1">
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                      <StIcon className={cn("h-4 w-4", st.text)} />
                      {stage.label}
                      <span className="text-[10px] font-normal text-muted-foreground">
                        {idx + 1}/{STAGES.length}
                      </span>
                    </h2>
                    <span className="rounded-full bg-card px-2 py-0.5 text-xs text-muted-foreground">
                      {items.length}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-muted-foreground">{BRL.format(stageTotal)}</p>
                </div>
                <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-y-contain pr-1">
                  {items.map((lead) => (
                    <button
                      key={lead.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("text/plain", lead.id)}
                      onClick={() => setSelected(lead)}
                      className={[
                        "surface-card w-full shrink-0 cursor-grab border-l-4 p-3 text-left transition-shadow hover:shadow-elegant active:cursor-grabbing",
                        lead.status === "ganho"
                          ? "border-l-green-500 bg-green-500/[0.06]"
                          : lead.status === "abandonado"
                            ? "border-l-red-500 bg-red-500/[0.06]"
                            : "border-l-transparent",
                      ].join(" ")}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold">{lead.nome}</span>
                        {lead.status !== "aberto" && (
                          <Badge variant={lead.status === "ganho" ? "default" : "destructive"}>
                            {STATUS_LABELS[lead.status]}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{lead.telefone}</p>
                      <p className="mt-2 text-base font-bold">
                        {lead.investimento_valor != null
                          ? BRL.format(lead.investimento_valor)
                          : (INVESTIMENTO_LABELS[lead.investimento ?? ""] ?? "0,00")}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs">
                        <Badge variant="outline" className="gap-1 font-normal">
                          <Tag className="h-3 w-3" />
                          {resolveChannel(lead)}
                        </Badge>
                        <Badge variant="secondary" className="gap-1">
                          <UserRound className="h-3 w-3" />
                          {lead.responsavel_id
                            ? (responsavelById.get(lead.responsavel_id)?.nome ?? "—")
                            : "Sem responsável"}
                        </Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {(tags.data ?? []).filter(t => (tagsByLead.get(lead.id) ?? []).includes(t.id)).slice(0, 3).map(tag => <TagBadge key={tag.id} tag={tag} />)}
                        {(tagsByLead.get(lead.id)?.length ?? 0) > 3 && <Badge variant="secondary">+{(tagsByLead.get(lead.id)?.length ?? 0) - 3}</Badge>}
                      </div>
                    </button>
                  ))}
                  {items.length === 0 && <p className="px-1 text-xs text-muted-foreground">Arraste cards para cá</p>}
                </div>
              </div>
            );
          })}
        </StageBoard>
      )}

      {isAdminUser && <TagsManager open={tagsOpen} onOpenChange={setTagsOpen} />}
      <CreateLeadDialog open={createOpen} onOpenChange={setCreateOpen} />
      <ResponsaveisDialog open={equipeOpen} onOpenChange={setEquipeOpen} />
      <LeadDetailDialog lead={selected} onClose={() => setSelected(null)} />

      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Exportar leads em CSV</DialogTitle>
            <DialogDescription>Escolha o período de criação dos leads que deseja exportar.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="export-from">De</Label>
                <DatePicker value={exportFrom} onChange={setExportFrom} placeholder="Data inicial" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="export-to">Até</Label>
                <DatePicker value={exportTo} onChange={setExportTo} placeholder="Data final" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Serão exportados os leads filtrados atualmente que também estiverem dentro do período.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExportOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={confirmExport}>Exportar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ResponsaveisDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const queryClient = useQueryClient();
  const responsaveis = useQuery(responsaveisQuery);
  const createUserFn = useServerFn(createUser);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [perfil, setPerfil] = useState<"vendedor" | "admin">("vendedor");

  const create = useMutation({
    mutationFn: () =>
      createUserFn({ data: { nome: nome.trim(), email: email.trim(), password: senha, isAdmin: perfil === "admin" } }),
    onSuccess: () => {
      setNome("");
      setEmail("");
      setSenha("");
      setPerfil("vendedor");
      toast.success("Responsável criado com acesso ao CRM.");
      queryClient.invalidateQueries({ queryKey: ["responsaveis"] });
      queryClient.invalidateQueries({ queryKey: ["app-users"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("responsaveis").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Responsável removido.");
      queryClient.invalidateQueries({ queryKey: ["responsaveis"] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Responsáveis</DialogTitle>
          <DialogDescription>Vendedores que podem ser atribuídos aos leads.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs">Nome do responsável</Label>
            <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Camila Silva" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">E-mail de acesso</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vendedor@empresa.com"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Senha inicial</Label>
            <Input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Mínimo 8 caracteres"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Perfil</Label>
            <Select value={perfil} onValueChange={(v) => setPerfil(v as "vendedor" | "admin")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="vendedor">Vendedor / Responsável</SelectItem>
                <SelectItem value="admin">Administrador</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            className="sm:col-span-2"
            disabled={!nome.trim() || !email.trim() || senha.length < 8 || create.isPending}
            onClick={() => create.mutate()}
          >
            {create.isPending ? "Criando..." : "Criar responsável com acesso"}
          </Button>
        </div>
        <div className="space-y-2">
          {(responsaveis.data ?? []).map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm"
            >
              <div>
                <p className="font-medium">{r.nome}</p>
                {r.email && <p className="text-xs text-muted-foreground">{r.email}</p>}
              </div>
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => remove.mutate(r.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {(responsaveis.data ?? []).length === 0 && (
            <p className="text-xs text-muted-foreground">Nenhum responsável cadastrado ainda.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CreateLeadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const queryClient = useQueryClient();
  const responsaveis = useQuery(responsaveisQuery);
  const emptyForm = {
    nome: "",
    email: "",
    telefone: "",
    valor: "",
    responsavel_id: "sem",
  };
  const [form, setForm] = useState(emptyForm);

  const mutation = useMutation({
    mutationFn: async () => {
      const email = form.email.trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error("E-mail inválido.");
      }
      const { error } = await supabase.from("leads").insert({
        nome: form.nome.trim().slice(0, 120),
        email: email.slice(0, 255) || null,
        telefone: form.telefone.trim().slice(0, 40),
        investimento_valor: form.valor ? Number(form.valor) : null,
        responsavel_id: form.responsavel_id === "sem" ? null : form.responsavel_id,
        utm_source: "manual",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Oportunidade criada.");
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      onOpenChange(false);
      setForm(emptyForm);
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova oportunidade</DialogTitle>
          <DialogDescription>Cadastro manual de um lead no funil.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="space-y-1">
            <Label>Nome completo *</Label>
            <Input
              maxLength={120}
              placeholder="Nome do cliente"
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>E-mail</Label>
              <Input
                type="email"
                maxLength={255}
                placeholder="cliente@email.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>WhatsApp / Telefone *</Label>
              <Input
                inputMode="tel"
                maxLength={15}
                placeholder="(00) 00000-0000"
                value={form.telefone}
                onChange={(e) => setForm({ ...form, telefone: maskPhone(e.target.value) })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Valor do projeto (R$)</Label>
              <Input
                type="number"
                min={0}
                step="0.01"
                placeholder="0,00"
                value={form.valor}
                onChange={(e) => setForm({ ...form, valor: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Responsável</Label>
              <Select value={form.responsavel_id} onValueChange={(v) => setForm({ ...form, responsavel_id: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sem">Sem responsável</SelectItem>
                  {(responsaveis.data ?? []).map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button disabled={!form.nome || !form.telefone || mutation.isPending} onClick={() => mutation.mutate()}>
            Criar oportunidade
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type TimelineEntry = {
  id: string;
  content: string;
  created_at: string;
  attachments: { id: string; file_name: string; file_path: string }[];
};

function LeadDetailDialog({ lead, onClose }: { lead: Lead | null; onClose: () => void }) {
  const { isAdmin } = useIsAdmin();
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [motivoId, setMotivoId] = useState("");
  const [motivoOutro, setMotivoOutro] = useState("");
  const [perdaOpen, setPerdaOpen] = useState(false);
  const [editandoContato, setEditandoContato] = useState(false);
  const [contato, setContato] = useState({
    nome: "",
    telefone: "",
    email: "",
    cidade: "",
    valor: "",
    responsavel_id: "sem",
  });

  const responsaveis = useQuery(responsaveisQuery);
  const motivos = useQuery(motivosPerdaQuery);
  const currentUser = useQuery({
    queryKey: ["current-user-id"],
    queryFn: async () => (await supabase.auth.getUser()).data.user?.id ?? null,
    staleTime: Infinity,
  });
  const meuResp = (responsaveis.data ?? []).find((r) => r.user_id && r.user_id === currentUser.data) ?? null;

  useEffect(() => {
    if (!lead) return;
    setEditandoContato(false);
    setMotivoId("");
    setMotivoOutro("");
    setContato({
      nome: lead.nome ?? "",
      telefone: lead.telefone ?? "",
      email: lead.email ?? "",
      cidade: lead.cidade ?? "",
      valor: lead.investimento_valor != null ? String(lead.investimento_valor) : "",
      responsavel_id: lead.responsavel_id ?? "sem",
    });
  }, [lead?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveContato = useMutation({
    mutationFn: async () => {
      const email = contato.email.trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("E-mail inválido.");
      if (!contato.nome.trim()) throw new Error("Informe o nome.");
      if (!contato.telefone.trim()) throw new Error("Informe o telefone.");
      const parsed = contato.valor.trim() === "" ? null : Number(contato.valor.replace(",", "."));
      if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
        throw new Error("Informe um valor válido.");
      }
      const { error } = await supabase
        .from("leads")
        .update({
          nome: contato.nome.trim().slice(0, 120),
          telefone: contato.telefone.trim().slice(0, 40),
          email: email.slice(0, 255) || null,
          cidade: contato.cidade.trim() || null,
          investimento_valor: parsed,
          responsavel_id: contato.responsavel_id === "sem" ? null : contato.responsavel_id,
        })
        .eq("id", lead!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Dados do lead atualizados.");
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  const deleteLead = useMutation({
    mutationFn: async () => {
      const leadId = lead!.id;
      const { data: atts, error: attErr } = await supabase
        .from("lead_attachments")
        .select("id, file_path")
        .eq("lead_id", leadId);
      if (attErr) throw attErr;

      if (atts && atts.length > 0) {
        const { error: storageErr } = await supabase.storage
          .from("lead-attachments")
          .remove(atts.map((a) => a.file_path));
        if (storageErr) throw storageErr;
        const { error: delAttErr } = await supabase.from("lead_attachments").delete().eq("lead_id", leadId);
        if (delAttErr) throw delAttErr;
      }

      const { error: delNotesErr } = await supabase.from("lead_notes").delete().eq("lead_id", leadId);
      if (delNotesErr) throw delNotesErr;

      const { error } = await supabase.from("leads").delete().eq("id", leadId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Lead excluído.");
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      onClose();
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  const timeline = useQuery({
    queryKey: ["lead-timeline", lead?.id],
    enabled: Boolean(lead),
    queryFn: async (): Promise<TimelineEntry[]> => {
      const { data: notes, error } = await supabase
        .from("lead_notes")
        .select("id, content, created_at")
        .eq("lead_id", lead!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const { data: atts, error: attErr } = await supabase
        .from("lead_attachments")
        .select("id, note_id, file_name, file_path")
        .eq("lead_id", lead!.id);
      if (attErr) throw attErr;
      return (notes ?? []).map((n) => ({
        ...n,
        attachments: (atts ?? [])
          .filter((a) => a.note_id === n.id)
          .map((a) => ({ id: a.id, file_name: a.file_name, file_path: a.file_path })),
      }));
    },
  });

  const addNote = useMutation({
    mutationFn: async () => {
      const { data: created, error } = await supabase
        .from("lead_notes")
        .insert({ lead_id: lead!.id, content: note })
        .select("id")
        .single();
      if (error) throw error;

      if (files && files.length > 0) {
        for (const file of Array.from(files)) {
          const safeName =
            file.name
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^a-zA-Z0-9._-]+/g, "-")
              .replace(/-+/g, "-")
              .replace(/^-|-$/g, "")
              .slice(-120) || "arquivo";
          const path = `${lead!.id}/${crypto.randomUUID()}-${safeName}`;
          const { error: upErr } = await supabase.storage.from("lead-attachments").upload(path, file);
          if (upErr) throw upErr;
          const { error: metaErr } = await supabase.from("lead_attachments").insert({
            lead_id: lead!.id,
            note_id: created.id,
            file_path: path,
            file_name: file.name,
            mime_type: file.type || null,
            size_bytes: file.size,
          });
          if (metaErr) throw metaErr;
        }
      }
    },
    onSuccess: () => {
      setNote("");
      setFiles(null);
      toast.success("Registro adicionado à timeline.");
      queryClient.invalidateQueries({ queryKey: ["lead-timeline", lead?.id] });
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  const setStatus = useMutation({
    mutationFn: async ({ status, motivoPerda }: { status: string; motivoPerda?: string }) => {
      const { error } = await supabase
        .from("leads")
        .update({
          status: status as never,
          motivo_perda: motivoPerda ?? null,
          fechado_em: status === "aberto" ? null : new Date().toISOString(),
          stage:
            status === "ganho"
              ? "vendas"
              : status === "abandonado"
                ? "arquivo"
                : lead!.stage === "arquivo"
                  ? "novos"
                  : lead!.stage,
        })
        .eq("id", lead!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast.success("Status atualizado.");
      onClose();
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  const setStage = useMutation({
    mutationFn: async (stage: Stage) => {
      const { error } = await supabase.from("leads").update({ stage }).eq("id", lead!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast.success("Etapa atualizada.");
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  const setResponsavel = useMutation({
    mutationFn: async (respId: string | null) => {
      const { error } = await supabase.from("leads").update({ responsavel_id: respId }).eq("id", lead!.id);
      if (error) throw error;
    },
    onSuccess: (_d, respId) => {
      setContato((c) => ({ ...c, responsavel_id: respId ?? "sem" }));
      if (lead) lead.responsavel_id = respId;
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      if (respId === null) toast.success("Lead devolvido para a fila aberta.");
      else if (!isAdmin) toast.success("Lead assumido. Agora ele é seu.");
      else toast.success("Responsável atualizado.");
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  const [editNoteId, setEditNoteId] = useState<string | null>(null);
  const [editNoteText, setEditNoteText] = useState("");

  const updateNote = useMutation({
    mutationFn: async ({ id, content }: { id: string; content: string }) => {
      const { error } = await supabase.from("lead_notes").update({ content }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-timeline", lead?.id] });
      setEditNoteId(null);
      toast.success("Anotação atualizada.");
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  const deleteNote = useMutation({
    mutationFn: async (entry: TimelineEntry) => {
      if (entry.attachments.length > 0) {
        const { error: stErr } = await supabase.storage
          .from("lead-attachments")
          .remove(entry.attachments.map((a) => a.file_path));
        if (stErr) throw stErr;
      }
      const { error } = await supabase.from("lead_notes").delete().eq("id", entry.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-timeline", lead?.id] });
      toast.success("Item removido do histórico.");
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  async function openAttachment(path: string, fileName: string) {
    const { data, error } = await supabase.storage.from("lead-attachments").download(path);
    if (error || !data) {
      toast.error("Não foi possível baixar o anexo.");
      return;
    }
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const motivoNovo = motivoId === "__novo__";
  const motivoSelecionado = (motivos.data ?? []).find((m) => m.id === motivoId);
  const motivoFinal = motivoNovo
    ? motivoOutro.trim().replace(/\s+/g, " ")
    : motivoSelecionado?.motivo === "Outro"
      ? motivoOutro.trim()
      : (motivoSelecionado?.motivo ?? "").trim();
  const confirmarPerda = async () => {
    try {
      let motivo = motivoFinal;
      if (motivoNovo) {
        const existente = (motivos.data ?? []).find(
          (m) => m.motivo.trim().toLowerCase() === motivo.toLowerCase(),
        );
        if (existente) motivo = existente.motivo;
        else {
          const { error } = await supabase.from("motivos_perda").insert({ motivo });
          if (error && error.code !== "23505") throw error;
          queryClient.invalidateQueries({ queryKey: motivosPerdaQuery.queryKey });
        }
      }
      setStatus.mutate({ status: "abandonado", motivoPerda: motivo });
    } catch (err) {
      toast.error(friendlyError(err as Error));
    }
  };

  return (
    <Dialog open={Boolean(lead)} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[95vh] w-[96vw] max-w-6xl overflow-y-auto p-5">
        {lead && (
          <>
            <DialogHeader>
              <DialogTitle>{lead.nome}</DialogTitle>
              <DialogDescription>
                Criado em {format(new Date(lead.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })} ·{" "}
                {resolveChannel(lead)}
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-3">
              <Label htmlFor="lead-stage" className="shrink-0 text-xs font-medium text-muted-foreground">
                Etapa do funil
              </Label>
              <Select
                value={lead.stage}
                onValueChange={(v) => {
                  if (v !== lead.stage) setStage.mutate(v as Stage);
                }}
                disabled={setStage.isPending}
              >
                <SelectTrigger id="lead-stage" className="w-auto min-w-52 gap-2">
                  {(() => {
                    const st = STAGE_STYLE[lead.stage];
                    const Icon = st?.icon ?? Tag;
                    return (
                      <span className={cn("flex items-center gap-2", st?.text)}>
                        <SelectValue />
                      </span>
                    );
                  })()}
                </SelectTrigger>
                <SelectContent>
                  {STAGES.map((s) => {
                    const st = STAGE_STYLE[s.key];
                    const Icon = st?.icon ?? Tag;
                    return (
                      <SelectItem key={s.key} value={s.key}>
                        <span className="flex items-center gap-2">
                          <Icon className={cn("h-4 w-4", st?.text)} />
                          {s.label}
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              <span className="text-xs text-muted-foreground">
                {STAGES.findIndex((s) => s.key === lead.stage) + 1}/{STAGES.length}
              </span>
              <div className="flex items-center gap-2 sm:ml-auto">
                <Label htmlFor="lead-resp" className="shrink-0 text-xs font-medium text-muted-foreground">
                  Responsável
                </Label>
                <Select
                  value={lead.responsavel_id ?? "sem"}
                  onValueChange={(v) => {
                    const next = v === "sem" ? null : v;
                    if (next !== lead.responsavel_id) setResponsavel.mutate(next);
                  }}
                  disabled={setResponsavel.isPending || (!isAdmin && !(meuResp && lead.responsavel_id === meuResp.id))}
                >
                  <SelectTrigger id="lead-resp" className="w-auto min-w-44 gap-2">
                    <UserRound className="h-4 w-4 text-muted-foreground" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sem">Sem responsável</SelectItem>
                    {(responsaveis.data ?? [])
                      .filter((r) => isAdmin || r.id === meuResp?.id || r.id === lead.responsavel_id)
                      .map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.nome}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {meuResp && !lead.responsavel_id && (
                  <Button
                    size="sm"
                    onClick={() => setResponsavel.mutate(meuResp.id)}
                    disabled={setResponsavel.isPending}
                  >
                    Assumir lead
                  </Button>
                )}
                {meuResp && lead.responsavel_id === meuResp.id && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setResponsavel.mutate(null)}
                    disabled={setResponsavel.isPending}
                  >
                    Devolver à fila
                  </Button>
                )}
              </div>
            </div>

            <LeadTagsEditor key={lead.id} leadId={lead.id} isAdmin={isAdmin} canEdit={isAdmin || Boolean(meuResp?.ativo && lead.responsavel_id === meuResp.id)} />

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="min-w-0 space-y-3">
                <div className="space-y-3 rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Dados do lead</h3>
                    {!editandoContato && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0"
                        onClick={() => setEditandoContato(true)}
                        aria-label="Editar dados do lead"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </div>

                  {editandoContato ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Nome *</Label>
                        <Input
                          value={contato.nome}
                          onChange={(e) => setContato({ ...contato, nome: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">WhatsApp / Telefone *</Label>
                        <Input
                          inputMode="tel"
                          maxLength={15}
                          value={contato.telefone}
                          onChange={(e) => setContato({ ...contato, telefone: maskPhone(e.target.value) })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">E-mail</Label>
                        <Input
                          type="email"
                          value={contato.email}
                          onChange={(e) => setContato({ ...contato, email: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Cidade</Label>
                        <Input
                          value={contato.cidade}
                          onChange={(e) => setContato({ ...contato, cidade: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Valor do projeto (R$)</Label>
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          placeholder="0,00"
                          value={contato.valor}
                          onChange={(e) => setContato({ ...contato, valor: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Responsável</Label>
                        <Select
                          value={contato.responsavel_id}
                          onValueChange={(v) => setContato({ ...contato, responsavel_id: v })}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="sem">Sem responsável</SelectItem>
                            {(responsaveis.data ?? []).map((r) => (
                              <SelectItem key={r.id} value={r.id}>
                                {r.nome}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex gap-2 sm:col-span-2">
                        <Button size="sm" disabled={saveContato.isPending} onClick={() => saveContato.mutate()}>
                          {saveContato.isPending ? "Salvando..." : "Salvar"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={saveContato.isPending}
                          onClick={() => {
                            setEditandoContato(false);
                            setContato({
                              nome: lead.nome ?? "",
                              telefone: lead.telefone ?? "",
                              email: lead.email ?? "",
                              cidade: lead.cidade ?? "",
                              valor: lead.investimento_valor != null ? String(lead.investimento_valor) : "",
                              responsavel_id: lead.responsavel_id ?? "sem",
                            });
                          }}
                        >
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-2 text-sm">
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-muted-foreground" />
                        <span>{lead.telefone}</span>
                        <CopyButton value={lead.telefone} label="Telefone" />
                        <WhatsAppButton phone={lead.telefone} />
                      </div>
                      {lead.email && (
                        <div className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-muted-foreground" />
                          <span>{lead.email}</span>
                          <CopyButton value={lead.email} label="E-mail" />
                        </div>
                      )}
                      {lead.cidade && (
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground">Cidade:</span>
                          <span>{lead.cidade}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">Valor:</span>
                        <span className="font-semibold">
                          {lead.investimento_valor != null
                            ? BRL.format(lead.investimento_valor)
                            : (INVESTIMENTO_LABELS[lead.investimento ?? ""] ?? "0,00")}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">Responsável:</span>
                        <span>
                          {lead.responsavel_id
                            ? ((responsaveis.data ?? []).find((r) => r.id === lead.responsavel_id)?.nome ?? "—")
                            : "Sem responsável"}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2 rounded-lg border border-border p-3">
                  <div className="flex items-center gap-2">
                    <Tag className="h-4 w-4 text-muted-foreground" />
                    <h3 className="text-sm font-semibold">
                      {hasMetaData(lead) ? "Origem / Meta Ads" : "Origem / UTMs"}
                    </h3>
                    <Badge variant="outline" className="font-normal">
                      {resolveChannel(lead)}
                    </Badge>
                  </div>
                  {(hasMetaData(lead) ? metaSummary(lead) : utmSummary(lead)).length > 0 ? (
                    <div className="grid gap-1 text-xs sm:grid-cols-2">
                      {(hasMetaData(lead) ? metaSummary(lead) : utmSummary(lead)).map((row) => (
                        <div key={row.label} className="flex flex-col">
                          <span className="text-muted-foreground">{row.label}</span>
                          <span className="break-all font-medium">{row.value}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">Nenhuma origem registrada para este lead.</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setStatus.mutate({ status: "ganho" })}>
                    <Trophy className="mr-1 h-4 w-4" /> Marcar como ganho
                  </Button>
                  <AlertDialog open={perdaOpen} onOpenChange={setPerdaOpen}>
                    <AlertDialogTrigger asChild>
                      <Button size="sm" variant="destructive">
                        <XCircle className="mr-1 h-4 w-4" /> Marcar como perdido
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Motivo da perda</AlertDialogTitle>
                        <AlertDialogDescription>
                          Informar o motivo da perda é obrigatório. Selecione um dos motivos cadastrados.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <Select value={motivoId} onValueChange={setMotivoId}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione o motivo *" />
                        </SelectTrigger>
                        <SelectContent>
                          {(motivos.data ?? []).map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                              {m.motivo}
                            </SelectItem>
                          ))}
                          <SelectItem value="__novo__">+ Adicionar novo motivo</SelectItem>
                        </SelectContent>
                      </Select>
                      {motivoNovo && (
                        <Input
                          value={motivoOutro}
                          onChange={(e) => setMotivoOutro(e.target.value)}
                          placeholder="Novo motivo (fica salvo na lista) *"
                          maxLength={120}
                          autoFocus
                        />
                      )}
                      {motivoSelecionado?.motivo === "Outro" && (
                        <Textarea
                          value={motivoOutro}
                          onChange={(e) => setMotivoOutro(e.target.value)}
                          placeholder="Descreva o motivo da perda *"
                          required
                        />
                      )}
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          disabled={(!motivoSelecionado && !motivoNovo) || setStatus.isPending}
                          onClick={(e) => {
                            if (motivoNovo) {
                              if (motivoFinal.length < 3) {
                                e.preventDefault();
                                toast.error("Digite o novo motivo (mínimo 3 caracteres).");
                                return;
                              }
                              void confirmarPerda();
                              return;
                            }
                            if (!motivoSelecionado) {
                              e.preventDefault();
                              toast.error("É obrigatório informar o motivo da perda.");
                              return;
                            }
                            if (motivoSelecionado.motivo === "Outro" && motivoOutro.trim().length < 3) {
                              e.preventDefault();
                              toast.error("É obrigatório descrever o motivo da perda.");
                              return;
                            }
                            setStatus.mutate({ status: "abandonado", motivoPerda: motivoFinal });
                          }}
                        >
                          Confirmar perda
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>

                  {lead.status !== "aberto" && (
                    <Button size="sm" variant="outline" onClick={() => setStatus.mutate({ status: "aberto" })}>
                      Reabrir
                    </Button>
                  )}
                  {isAdmin && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="outline" className="ml-auto text-destructive">
                          <Trash2 className="mr-1 h-4 w-4" /> Excluir lead
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Excluir esta oportunidade?</AlertDialogTitle>
                          <AlertDialogDescription>
                            O lead <strong>{lead.nome}</strong>, suas anotações e anexos serão apagados definitivamente.
                            Esta ação não pode ser desfeita.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction onClick={() => deleteLead.mutate()} disabled={deleteLead.isPending}>
                            {deleteLead.isPending ? "Excluindo..." : "Excluir"}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>

                {lead.status === "abandonado" && lead.motivo_perda && (
                  <p className="rounded-lg bg-surface p-3 text-sm text-muted-foreground">
                    <strong>Motivo da perda:</strong> {lead.motivo_perda}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-4">
                <LeadTarefas leadId={lead.id} />

                <div className="space-y-2 border-t border-border pt-4">
                  <Label className="flex items-center gap-2 text-sm">
                    <MessageSquare className="h-4 w-4" /> Nova anotação
                  </Label>
                  <Textarea
                    ref={noteRef}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Registre o contato, orçamento enviado, visita agendada..."
                  />
                  <label className="flex w-full cursor-pointer items-center gap-2 rounded-md border border-input bg-secondary px-3 py-2 text-xs font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground">
                    <Paperclip className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {files && files.length > 0
                        ? `${files.length} arquivo${files.length > 1 ? "s" : ""} selecionado${files.length > 1 ? "s" : ""}`
                        : "Escolher arquivos"}
                    </span>
                    <input
                      type="file"
                      multiple
                      onChange={(e) => setFiles(e.target.files)}
                      className="sr-only"
                    />
                  </label>
                  <Button
                    size="sm"
                    disabled={addNote.isPending}
                    onClick={() => {
                      if (!note.trim() && (!files || files.length === 0)) {
                        toast.error("Escreva uma anotação ou anexe arquivos para adicionar.");
                        noteRef.current?.focus();
                        return;
                      }
                      addNote.mutate();
                    }}
                  >
                    {addNote.isPending ? "Salvando..." : "Adicionar anotação"}
                  </Button>
                </div>

                <div className="space-y-3 border-t border-border pt-4">
                  <h3 className="text-sm font-semibold">Histórico</h3>
                  {timeline.isLoading && <p className="text-xs text-muted-foreground">Carregando...</p>}
                  {timeline.data?.length === 0 && (
                    <p className="text-xs text-muted-foreground">Nenhum registro ainda.</p>
                  )}
                  {timeline.data?.map((entry) => (
                    <div key={entry.id} className="rounded-lg border border-border p-3">
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                        <p className="min-w-0 text-xs text-muted-foreground">
                          {format(new Date(entry.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                        </p>
                        {(isAdmin || Boolean(meuResp && lead.responsavel_id === meuResp.id)) && editNoteId !== entry.id && (
                          <div className="flex shrink-0 gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label="Editar anotação"
                              onClick={() => {
                                setEditNoteId(entry.id);
                                setEditNoteText(entry.content);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" aria-label="Remover anotação">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Remover este item do histórico?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    A anotação{entry.attachments.length > 0 ? " e os arquivos anexados" : ""} serão apagados de vez.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => deleteNote.mutate(entry)}>Remover</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        )}
                      </div>
                      {editNoteId === entry.id ? (
                        <div className="mt-2 space-y-2">
                          <Textarea value={editNoteText} onChange={(e) => setEditNoteText(e.target.value)} rows={3} />
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => setEditNoteId(null)}>Cancelar</Button>
                            <Button
                              size="sm"
                              disabled={updateNote.isPending}
                              onClick={() => {
                                if (!editNoteText.trim() && entry.attachments.length === 0) {
                                  toast.error("A anotação não pode ficar vazia.");
                                  return;
                                }
                                updateNote.mutate({ id: entry.id, content: editNoteText.trim() });
                              }}
                            >
                              {updateNote.isPending ? "Salvando..." : "Salvar"}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        entry.content && <p className="mt-1 whitespace-pre-wrap text-sm">{entry.content}</p>
                      )}
                      {entry.attachments.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {entry.attachments.map((a) => (
                            <button
                              key={a.id}
                              onClick={() => openAttachment(a.file_path, a.file_name)}
                              className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-1 text-xs hover:bg-accent hover:text-accent-foreground"
                            >
                              <Paperclip className="h-3 w-3" />
                              {a.file_name}
                              <Download className="h-3 w-3" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function LeadTarefas({ leadId }: { leadId: string }) {
  const queryClient = useQueryClient();
  const responsaveis = useQuery(responsaveisQuery);
  const [titulo, setTitulo] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [respId, setRespId] = useState("sem");

  const tarefas = useQuery({
    queryKey: ["lead-tarefas", leadId],
    queryFn: async (): Promise<Tarefa[]> => {
      const { data, error } = await supabase
        .from("lead_tarefas")
        .select("*")
        .eq("lead_id", leadId)
        .order("concluida")
        .order("due_at", { nullsFirst: false });
      if (error) throw error;
      return (data ?? []) as Tarefa[];
    },
  });

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ["lead-tarefas", leadId] });
    queryClient.invalidateQueries({ queryKey: ["tarefas"] });
  }

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("lead_tarefas").insert({
        lead_id: leadId,
        titulo: titulo.trim().slice(0, 200),
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
        responsavel_id: respId === "sem" ? null : respId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setTitulo("");
      setDueAt("");
      toast.success("Tarefa criada.");
      invalidate();
    },
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  const toggle = useMutation({
    mutationFn: async (t: Tarefa) => {
      const { error } = await supabase
        .from("lead_tarefas")
        .update({
          concluida: !t.concluida,
          concluida_em: !t.concluida ? new Date().toISOString() : null,
        })
        .eq("id", t.id);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("lead_tarefas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(friendlyError(e)),
  });

  return (
    <div className="space-y-3 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">Tarefas</h3>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-40 flex-1 space-y-1">
          <Label className="text-xs">Tarefa</Label>
          <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: ligar para o cliente" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Vencimento</Label>
          <Input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="w-52" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Responsável pela Tarefa</Label>
          <Select value={respId} onValueChange={setRespId}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sem">Sem responsável</SelectItem>
              {(responsaveis.data ?? []).map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button size="sm" disabled={!titulo.trim() || create.isPending} onClick={() => create.mutate()}>
          Adicionar tarefa
        </Button>
      </div>

      <div className="space-y-2">
        {(tarefas.data ?? []).map((t) => (
          <div key={t.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
            <button onClick={() => toggle.mutate(t)} aria-label="Concluir tarefa">
              {t.concluida ? (
                <CheckSquare className="h-4 w-4 text-primary" />
              ) : (
                <Square className="h-4 w-4 text-muted-foreground" />
              )}
            </button>
            <div className="min-w-0 flex-1">
              <p className={t.concluida ? "line-through text-muted-foreground" : ""}>{t.titulo}</p>
              <p className="text-xs text-muted-foreground">
                {t.due_at ? format(new Date(t.due_at), "dd/MM/yyyy HH:mm", { locale: ptBR }) : "Sem prazo"}
              </p>
            </div>
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => remove.mutate(t.id)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        {(tarefas.data ?? []).length === 0 && (
          <p className="text-xs text-muted-foreground">Nenhuma tarefa para este lead.</p>
        )}
      </div>
    </div>
  );
}

function CopyButton({ value, label }: { value: string | null | undefined; label: string }) {
  if (!value) return null;
  return (
    <button
      type="button"
      aria-label={`Copiar ${label}`}
      title={`Copiar ${label}`}
      className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          toast.success(`${label} copiado.`);
        } catch {
          toast.error("Não foi possível copiar.");
        }
      }}
    >
      <CopyIcon className="h-3.5 w-3.5" />
    </button>
  );
}

function WhatsAppButton({ phone }: { phone: string | null | undefined }) {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length <= 11) digits = `55${digits}`;
  return (
    <a
      href={`https://wa.me/${digits}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Abrir conversa no WhatsApp"
      title="Abrir conversa no WhatsApp"
      className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
        <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.05 21.5h-.01a9.46 9.46 0 0 1-4.82-1.32l-.35-.21-3.58.94.96-3.49-.23-.36a9.43 9.43 0 0 1-1.45-5.04c0-5.22 4.25-9.47 9.48-9.47 2.53 0 4.91.99 6.7 2.78a9.41 9.41 0 0 1 2.77 6.7c0 5.22-4.25 9.47-9.47 9.47zm8.06-17.53A11.33 11.33 0 0 0 12.05.63C5.77.63.66 5.74.66 12.02c0 2.01.52 3.97 1.52 5.69L.57 23.6l6.04-1.58a11.37 11.37 0 0 0 5.44 1.39h.01c6.28 0 11.39-5.11 11.39-11.39 0-3.04-1.19-5.9-3.34-8.05z" />
      </svg>
    </a>
  );
}

function CrmMenuEvents({ onExport, onEquipe }: { onExport: () => void; onEquipe: () => void }) {
  const ref = React.useRef({ onExport, onEquipe });
  ref.current = { onExport, onEquipe };
  React.useEffect(() => {
    const e = () => ref.current.onExport();
    const q = () => ref.current.onEquipe();
    window.addEventListener("crm:export", e);
    window.addEventListener("crm:equipe", q);
    return () => {
      window.removeEventListener("crm:export", e);
      window.removeEventListener("crm:equipe", q);
    };
  }, []);
  return null;
}

function StageBoard({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  function onScroll() {
    const el = ref.current;
    if (!el) return;
    const cols = Array.from(el.querySelectorAll<HTMLElement>("[data-stage-col]"));
    const left = el.getBoundingClientRect().left;
    let best = 0;
    let dist = Infinity;
    cols.forEach((c, i) => {
      const d = Math.abs(c.getBoundingClientRect().left - left);
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    setActive(best);
  }
  function go(i: number) {
    const col = ref.current?.querySelectorAll<HTMLElement>("[data-stage-col]")[i];
    col?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-1 lg:hidden">
        {STAGES.map((s, i) => {
          const st = STAGE_STYLE[s.key]!;
          const Icon = st.icon;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => go(i)}
              className={cn(
                "flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ring-1 transition-colors",
                i === active ? st.pill : "bg-card text-muted-foreground ring-border",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {s.label}
            </button>
          );
        })}
      </div>
      <div
        ref={ref}
        onScroll={onScroll}
        className="flex min-h-0 flex-1 gap-4 overflow-x-auto pb-2 snap-x snap-proximity"
      >
        {children}
      </div>
    </div>
  );
}

function friendlyError(e: Error): string {
  const m = (e?.message ?? "").toLowerCase();
  if (m.includes("row-level security") || m.includes("permission denied") || m.includes("violates")) {
    return "Você não tem permissão para esta ação. Se o lead estiver na fila, assuma-o antes de alterá-lo.";
  }
  return e?.message || "Não foi possível concluir a ação. Tente novamente.";
}
