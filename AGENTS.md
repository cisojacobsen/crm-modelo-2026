<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

# Contexto do Projeto

Este repositório contém o "CRM Modelo", um template base gerado via Lovable. Ele é utilizado para criar CRMs personalizados (forks) para diferentes clientes. A IA deve atuar priorizando a estabilidade do template e aplicando regras de negócio apenas no escopo do cliente atual.

## Stack Tecnológico

- **Gerenciador de Pacotes:** Bun (NUNCA utilize npm, yarn ou pnpm).
- **Framework:** React + TypeScript + Vite.
- **Roteamento:** TanStack Router (rotas baseadas em arquivos na pasta `src/routes/`).
- **Estilização:** Tailwind CSS + Componentes UI em `src/components/ui/`.
- **Backend/BaaS:** Supabase.
- **Database ORM:** Drizzle ORM.

## Padrões de Desenvolvimento

1. **Instalação de Dependências:** Sempre utilize `bun add <pacote>`.
2. **Criação de Componentes:** Antes de criar um componente do zero ou instalar uma lib externa, verifique se já existe um equivalente em `src/components/ui/`.
3. **Banco de Dados:** Qualquer modificação de dados deve ocorrer em `drizzle/schema.ts`. Após alterar o schema, oriente o desenvolvedor a rodar a geração da migration Drizzle.
4. **Autenticação e Permissões:** Use os hooks existentes (como `use-is-admin.ts`) e siga o padrão estabelecido no `auth-middleware.ts` para proteger rotas.
5. **Manipulação de Dados:** Ao trabalhar com listagens, exportações ou CSVs, utilize e expanda os utilitários já existentes (como `src/lib/export-csv.ts` e `src/lib/crm-data.ts`).

## Diretrizes para Novos Clientes (Setup)

Quando iniciar a customização para um novo cliente, a IA deve focar nos seguintes passos:

1. Requisitar e atualizar as variáveis no arquivo `.env` com as credenciais do Supabase do novo cliente.
2. Substituir o `public/favicon.ico`, logomarca do cliente e atualizar títulos/metadados no arquivo de indexação.
3. Ajustar as variáveis de cor primária e tipografia em `src/styles.css` para bater com o branding do cliente.
4. Expandir campos customizados de Leads de forma incremental no Drizzle sem quebrar as views padrões existentes.

- Access model: admins see everything; sellers require an active linked responsaveis row for membership and assigned lead/task access (via `is_crm_member()` and `current_responsavel_ids()` in RLS). Why: removing or deactivating a seller revokes access even with an existing session.
- Creating a seller always goes through `createUser` (users.functions.ts), which creates the login and the linked responsaveis row together. Why: no responsável without an account.
- Open queue: sellers see/claim unassigned leads in stage "novos"; a seller may only set responsavel_id to self or NULL (RLS WITH CHECK). Why: first-come lead pickup without seller-to-seller transfers.
- Database base schema: `drizzle/migrations/0004_schema_base_crm_modelo.sql` is an idempotent full schema; 0000–0003 are commented out (consolidated into it). New migrations go after it. Why: forks with an empty database get the full CRM schema automatically. The private storage bucket `lead-attachments` must still be created with the storage tool in each new fork.
- Meta Ads lead fields: `meta_*` columns on leads (text, plus `meta_respostas_formulario` jsonb as `[{pergunta, resposta}]`); a filled `meta_campaign_name` makes the channel "Meta Ads". Why: integrations send Meta campaign/form data with stable snake_case names.

- Lead tags use a normalized catalog and join table; RLS permits catalog writes only to admins and assignments only to admins or active assigned sellers. Why: consistent classification without exposing other sellers’ leads.
- Tag colors store palette keys resolved by global theme tokens. Why: readable badges in both themes without arbitrary inline colors.
- Loss reasons (`motivos_perda`): any CRM member may add a reason (from the lost-lead modal), only admins edit/deactivate; names are unique case-insensitively; default reasons are seeded idempotently in a migration. Why: shared reusable list, and forks start with the defaults.
