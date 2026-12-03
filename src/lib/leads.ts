/** Aplica máscara de telefone brasileiro no formato (XX) XXXXX-XXXX ou (XX) XXXX-XXXX. */
export function maskPhone(value: string): string {
  const digits = (value ?? "").replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export const ESQUADRIA_LABELS: Record<string, string> = {
  porta_aluminio: "Porta em Alumínio",
  janela_aluminio: "Janela em Alumínio",
  box_banheiro: "Box para Banheiro",
  guarda_corpo: "Guarda-corpo",
  fachada_vidro: "Fachada de Vidro",
  vidro_temperado: "Vidro temperado",
  aluminio: "Alumínio",
  pvc: "PVC",
  madeira: "Madeira",
  misto: "Misto",
  outro: "Outro",
};

export const TIPO_OPTIONS = [
  "porta_aluminio",
  "janela_aluminio",
  "box_banheiro",
  "guarda_corpo",
  "fachada_vidro",
  "vidro_temperado",
  "outro",
];

export function formatTipos(tipos: string[] | string | null | undefined): string {
  if (!tipos) return "—";
  const arr = Array.isArray(tipos) ? tipos : [tipos];
  if (arr.length === 0) return "—";
  return arr.map((t) => ESQUADRIA_LABELS[t] ?? t).join(", ");
}

export const INVESTIMENTO_LABELS: Record<string, string> = {
  ate_5k: "Até R$ 5 mil",
  "5k_15k": "R$ 5 mil – R$ 15 mil",
  "15k_30k": "R$ 15 mil – R$ 30 mil",
  "30k_50k": "R$ 30 mil – R$ 50 mil",
  acima_50k: "Acima de R$ 50 mil",
};

export const INVESTIMENTO_VALOR_MEDIO: Record<string, number> = {
  ate_5k: 3500,
  "5k_15k": 10000,
  "15k_30k": 22500,
  "30k_50k": 40000,
  acima_50k: 70000,
};

export const STAGES = [
  { key: "novos", label: "Novos leads" },
  { key: "primeiro_contato", label: "Primeiro contato" },
  { key: "atendimento", label: "Em atendimento" },
  { key: "orcamento", label: "Em orçamento" },
  { key: "vendas", label: "Vendas" },
  { key: "arquivo", label: "Arquivo" },
] as const;


export const STATUS_LABELS: Record<string, string> = {
  aberto: "Aberto",
  ganho: "Ganho",
  abandonado: "Perdido",
};

export const ESTAGIO_OBRA_OPTIONS = [
  { key: "planejamento", label: "Estamos no planejamento da obra" },
  { key: "execucao", label: "Em execução" },
  { key: "finalizacao", label: "Finalizando a obra" },
] as const;

export const ESTAGIO_OBRA_LABELS: Record<string, string> =
  Object.fromEntries(ESTAGIO_OBRA_OPTIONS.map((o) => [o.key, o.label]));

export type Stage = (typeof STAGES)[number]["key"];

export const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
] as const;

export function readUtmsFromUrl(): Record<string, string | null> {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.search);
  const out: Record<string, string | null> = {};
  for (const k of UTM_KEYS) out[k] = params.get(k);
  return out;
}

export function channelLabel(utmSource: string | null | undefined): string {
  if (!utmSource) return "Direto / Orgânico";
  const s = utmSource.toLowerCase();
  if (s.includes("manual")) return "Cadastro manual";
  if (s.includes("google")) return "Google";
  if (s.includes("meta") || s.includes("facebook") || s.includes("instagram")) return "Meta";
  if (s.includes("tiktok")) return "TikTok";
  if (s.includes("linkedin")) return "LinkedIn";
  if (s.includes("youtube")) return "YouTube";
  if (s.includes("bing")) return "Bing";
  if (s.includes("whatsapp") || s === "wa") return "WhatsApp";
  return utmSource;
}

export type LeadTracking = {
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  gclid?: string | null;
  wbraid?: string | null;
  gbraid?: string | null;
  referrer?: string | null;
  meta_platform?: string | null;
  meta_campaign_name?: string | null;
  meta_adset_name?: string | null;
  meta_ad_name?: string | null;
  meta_form_name?: string | null;
  meta_respostas_formulario?: unknown;
};

/** Converte as respostas do formulário Meta (lista pergunta/resposta, objeto ou texto) em texto legível. */
export function formatMetaRespostas(value: unknown): string {
  if (value == null || value === "") return "";
  if (typeof value === "string") return value;
  const pair = (q: unknown, a: unknown) =>
    `${String(q)}: ${Array.isArray(a) ? a.join(", ") : String(a ?? "")}`;
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (item && typeof item === "object") {
          const o = item as Record<string, unknown>;
          const q = o["pergunta"] ?? o["question"] ?? o["name"] ?? o["label"];
          const a = o["resposta"] ?? o["answer"] ?? o["values"] ?? o["value"];
          if (q != null) return pair(q, a);
          return JSON.stringify(item);
        }
        return String(item);
      })
      .join(" | ");
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([q, a]) => pair(q, a))
      .join(" | ");
  }
  return String(value);
}

/** Reconhece o canal do lead a partir de UTMs, click ids e referrer. */
export function resolveChannel(lead: LeadTracking): string {
  if (lead.gclid || lead.wbraid || lead.gbraid) return "Google Ads";
  if (lead.meta_campaign_name) return "Meta Ads";
  if (lead.utm_source) {
    const label = channelLabel(lead.utm_source);
    const medium = (lead.utm_medium ?? "").toLowerCase();
    if (label === "Google" && (medium.includes("cpc") || medium.includes("paid"))) {
      return "Google Ads";
    }
    if (label === "Meta" && (medium.includes("cpc") || medium.includes("paid"))) {
      return "Meta Ads";
    }
    return label;
  }
  const ref = (lead.referrer ?? "").toLowerCase();
  if (ref) {
    if (ref.includes("google")) return "Google";
    if (ref.includes("facebook") || ref.includes("instagram")) return "Meta";
    if (ref.includes("tiktok")) return "TikTok";
    if (ref.includes("bing")) return "Bing";
    if (ref.includes("linkedin")) return "LinkedIn";
    if (ref.includes("youtube")) return "YouTube";
    if (ref.includes("whatsapp") || ref.includes("wa.me")) return "WhatsApp";
    return "Referência";
  }
  return "Direto / Orgânico";
}

/** Texto completo das UTMs para exibição no detalhe do lead. */
export function utmSummary(lead: LeadTracking & { utm_term?: string | null; utm_content?: string | null }) {
  const rows: Array<{ label: string; value: string }> = [];
  const push = (label: string, value: string | null | undefined) => {
    if (value) rows.push({ label, value });
  };
  push("Origem (utm_source)", lead.utm_source);
  push("Mídia (utm_medium)", lead.utm_medium);
  push("Campanha (utm_campaign)", lead.utm_campaign);
  push("Termo (utm_term)", lead.utm_term);
  push("Conteúdo (utm_content)", lead.utm_content);
  push("Google Click ID", lead.gclid ?? lead.wbraid ?? lead.gbraid);
  push("Referrer", lead.referrer);
  return rows;
}


/** True quando o lead tem algum dado de marketing da Meta. */
export function hasMetaData(lead: LeadTracking): boolean {
  return Boolean(
    lead.meta_platform ||
      lead.meta_campaign_name ||
      lead.meta_adset_name ||
      lead.meta_ad_name ||
      lead.meta_form_name ||
      formatMetaRespostas(lead.meta_respostas_formulario),
  );
}

/** Converte o código de plataforma da Meta (fb, ig, an, msg) em nome legível. */
export function metaPlatformLabel(value: string | null | undefined): string {
  const v = (value ?? "").trim();
  const map: Record<string, string> = {
    fb: "Facebook", facebook: "Facebook", ig: "Instagram", instagram: "Instagram",
    an: "Audience Network", audience_network: "Audience Network", msg: "Messenger", messenger: "Messenger",
  };
  return map[v.toLowerCase()] ?? v;
}

/** Dados de marketing da Meta para exibição no detalhe do lead. */
export function metaSummary(lead: LeadTracking) {
  const rows: Array<{ label: string; value: string }> = [];
  const push = (label: string, value: string | null | undefined) => {
    if (value) rows.push({ label, value });
  };
  push("Plataforma", metaPlatformLabel(lead.meta_platform));
  push("Campanha", lead.meta_campaign_name);
  push("Conjunto de anúncios", lead.meta_adset_name);
  push("Anúncio", lead.meta_ad_name);
  push("Formulário", lead.meta_form_name);
  push("Respostas do formulário", formatMetaRespostas(lead.meta_respostas_formulario));
  return rows;
}
