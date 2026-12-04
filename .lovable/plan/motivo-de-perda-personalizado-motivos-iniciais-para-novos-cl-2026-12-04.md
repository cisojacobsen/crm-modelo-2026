# Motivo de perda personalizado + motivos iniciais para novos clientes

## O que muda para o usuário
- No modal do lead, ao marcar como perdido, o seletor de motivos ganha a opção "+ Adicionar novo motivo".
- Ao escolher, aparece um campo de texto. Ao confirmar a perda, o motivo novo é salvo na lista e fica disponível para todos (vendedores e admins).
- Se o motivo digitado já existir (ignorando maiúsculas/espaços), o sistema reutiliza o existente em vez de duplicar.
- Admins continuam podendo desativar motivos depois.
- Próximos clientes (projetos duplicados) já começam com os seis motivos: Sem retorno, Perfil muito baixo, Fechou com outra empresa, Demora no follow, Preço, Cliente optou por não realizar o projeto.

## Detalhes técnicos
1. Migração nova (após 0008):
   - Política INSERT em `motivos_perda` para membros do CRM (`is_crm_member`), com `ativo = true` e `motivo` de 3 a 120 caracteres. UPDATE/DELETE seguem só para admins.
   - Índice único em `lower(btrim(motivo))` (após checar se não há duplicatas).
   - Seed idempotente dos seis motivos com `INSERT ... ON CONFLICT DO NOTHING` — é o "arquivo de configuração inicial" que os forks recebem automaticamente.
2. `crm.tsx` (LeadDetailDialog, ~linhas 1505-1545): opção especial `__novo__` no Select; campo de texto; ao confirmar, busca motivo equivalente na lista, senão insere em `motivos_perda`, invalida `motivosPerdaQuery` e grava a perda. A opção legada "Outro" continua funcionando.
3. Erros passam por `friendlyError`.
4. Teste em `tests/database/`: membro ativo insere motivo; anon não insere; vendedor não desativa.
5. Registrar a regra no AGENTS.md e na memória do projeto.
