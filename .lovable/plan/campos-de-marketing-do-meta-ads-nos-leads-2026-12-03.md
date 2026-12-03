# Campos de marketing do Meta Ads nos leads

Adicionar à tabela de leads seis campos novos, todos opcionais, para guardar a origem detalhada de leads vindos do Meta Ads. Leads atuais e formulários das páginas continuam funcionando sem mudança.

## Campos


| Campo                     | Conteúdo                                             |
| ------------------------- | ---------------------------------------------------- |
| meta_platform             | Plataforma de origem (ex.: facebook, instagram)      |
| meta_campaign_name        | Nome da campanha                                     |
| meta_adset_name           | Nome do conjunto de anúncios                         |
| meta_ad_name              | Nome do anúncio                                      |
| meta_form_name            | Nome do formulário instantâneo                       |
| meta_respostas_formulario | Respostas das perguntas personalizadas do formulário |


Nomes padronizados: `meta_plataform` vira `meta_platform` (grafia correta) e `meta_adsetName` vira `meta_adset_name`, seguindo o mesmo padrão dos demais campos. As integrações externas devem enviar com esses nomes.

## Detalhes técnicos

- Nova migration após `0004_schema_base_crm_modelo.sql`, com `ADD COLUMN IF NOT EXISTS` (aditiva, idempotente, forks recebem automaticamente).
- Cinco colunas `text` nulas; `meta_respostas_formulario` como `jsonb` nulo, aceitando lista de pares pergunta/resposta, ex.: `[{"pergunta":"Qual o prazo?","resposta":"30 dias"}]`.
- Atualizar a política pública de INSERT de leads para limitar tamanho: cada campo de texto até 500 caracteres e as respostas até 20.000 caracteres, mantendo as demais regras atuais.
- Tipos do app regenerados pela migration.

## Optional ideas

- Mostrar esses dados no modal do lead, na seção de origem/UTMs. Sim
- Incluir os campos na exportação CSV. Sim
- Reconhecer o canal "Meta Ads" automaticamente quando `meta_campaign_name` estiver preenchido. Sim