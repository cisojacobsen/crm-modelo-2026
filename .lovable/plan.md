# Origem do lead: Meta ou UTMs no modal

## O que muda para o usuário
Na seção "Origem / UTMs" do modal do lead, o conteúdo passa a depender de onde o lead veio:

- **Lead com dados da Meta** (algum dos campos da Meta preenchido): título "Origem / Meta Ads" e só os dados da Meta, nesta ordem:
  - Plataforma
  - Campanha
  - Conjunto de anúncios
  - Anúncio
  - Formulário
  - Respostas do formulário (continua aparecendo logo abaixo, quando houver)
- **Lead sem dados da Meta** (Google ou outros): título "Origem / UTMs" com as UTMs, o Google Click ID e o referrer, como hoje.
- **Sem nenhum dado**: mensagem "Nenhuma origem registrada para este lead."

O selo do canal (ex.: "Meta Ads", "Google Ads") continua ao lado do título.

## Detalhes técnicos
- `src/lib/leads.ts`: criar `hasMetaData(lead)` (true se qualquer `meta_*` estiver preenchido) e separar `utmSummary` em `metaSummary(lead)` (5 campos Meta + respostas) e `utmSummary(lead)` (só UTMs, click id e referrer).
- `src/routes/_authenticated/crm.tsx` (seção em ~linha 1428): escolher `metaSummary` ou `utmSummary` via `hasMetaData`, ajustando título e mensagem vazia.
- Sem mudança no banco, na exportação CSV ou na regra de canal.
