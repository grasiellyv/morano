# Higiene técnica — remoção do schema morto de manutenção (Versão Final) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remover o schema de uma tentativa anterior de Manutenção
(`home_issues`, `issue_events`, `maintenance_records`, `appliances`,
`attachments`) que nunca foi usado por nenhum código em `src/features/*` e
que o design novo não vai ressuscitar (decisão do usuário: a Manutenção
atual — prioridade/tipo/responsável — é a que vale). Pode rodar em
paralelo a qualquer uma das outras três ondas; não depende delas.

**Architecture:** As cinco tabelas e as funções/triggers específicas delas
(`plan_limit_appliances`, `plan_limit_attachments`,
`home_allows_attachments`) são removidas por completo.
`public.plan_limits()` perde as colunas `max_appliances`/
`attachments_allowed` (drop+create, porque Postgres não permite `alter
function` mudar o tipo de retorno; os chamadores atuais selecionam
colunas por nome e continuam funcionando com menos colunas). O bucket de
Storage `home-files` e a função `storage_home_id` **não são removidos** —
são infraestrutura genérica (parsing de `home_id` a partir do nome do
arquivo), não específica do schema morto, e podem servir domínios futuros
(ex.: foto de receita). A policy de insert do bucket perde só a checagem
`home_allows_attachments` (fica igual às de select/update/delete: só
`is_home_member`).

**Tech Stack:** Supabase (Postgres + RLS + Storage policies).

**Spec:** `docs/superpowers/specs/2026-12-14-versao-final-design.md`

## Global Constraints

- Migrations nunca editam migrations antigas; nome
  `YYYYMMDDHHMMSS_descricao.sql`.
- Confirmado por grep antes deste plano: zero referência a
  `home_issues`/`issue_events`/`maintenance_records`/`appliances`/
  `attachments`/`max_appliances`/`attachments_allowed`/
  `home_allows_attachments` em qualquer arquivo de `src/` fora de
  `src/types/database.ts` e `src/constants/plans.ts`
  (+`plans.test.ts`). Se o builder achar alguma referência nova que esta
  auditoria não viu, **parar e não dropar** até entender por quê.
- `issue_id` em `shopping_items` já foi removido antes
  (`20261123000000_remove_issue_id.sql`) — não há FK viva apontando para
  o schema morto a partir de tabelas ativas.
- O bucket `home-files` e `storage_home_id` ficam — não fazem parte da
  limpeza.

## Review Focus

1. **`plan_limits()` com assinatura trocada quebrando algum chamador que
   dependia de posição de coluna, não de nome** — conferir cada
   `select l.max_homes`/`l.max_active_tasks` dos triggers que chamam
   `plan_limits()` (ver `grep -n "plan_limits(" supabase/migrations/*.sql`)
   continua funcionando depois do drop+create. → teste pgTAP.
2. **Policy de insert do bucket `home-files` sem o gate de attachments**
   não pode abrir pra quem não é membro da casa — só remove o gate de
   "pro", mantém `is_home_member`. → teste pgTAP.
3. **`drop table` sem `cascade` falhando por alguma FK que a auditoria não
   viu** — rodar a migration localmente até o fim é o teste real; se
   falhar por dependência, documentar o que apareceu antes de adicionar
   `cascade` às cegas.

---

## Task 1: Migration de remoção

**Files:**
- Create: `supabase/migrations/<ts>_drop_dead_maintenance_schema.sql`
- Modify: `src/types/database.ts` (regenerar)
- Modify: `src/constants/plans.ts` — remover `maxAppliances`/
  `attachmentsAllowed` de `PlanLimits` e dos dois planos
- Modify: `src/constants/plans.test.ts` — remover as asserções desses
  dois campos
- Test: `supabase/tests/<n>_drop_dead_maintenance_schema.test.sql` (pgTAP)

**Interfaces:**
- Produces: `public.plan_limits(p_plan)` passa a retornar só `(max_homes
  int, max_active_tasks int)`. Tabelas `home_issues`, `issue_events`,
  `maintenance_records`, `appliances`, `attachments` deixam de existir.

- [ ] **Step 1: Escrever a migration**

```sql
-- Dropa primeiro as tabelas (cascade limpa triggers/policies delas).
drop table if exists public.issue_events cascade;
drop table if exists public.home_issues cascade;
drop table if exists public.maintenance_records cascade;
drop table if exists public.attachments cascade;
drop table if exists public.appliances cascade;

-- Funções específicas do gate de plano para essas tabelas.
drop function if exists public.plan_limit_appliances() cascade;
drop function if exists public.plan_limit_attachments() cascade;
drop function if exists public.home_allows_attachments(uuid) cascade;

-- plan_limits(): remove max_appliances/attachments_allowed do retorno.
-- Precisa recriar porque Postgres não deixa `alter function` mudar
-- RETURNS TABLE. Os chamadores atuais (`plan_limit_homes`,
-- `plan_limit_tasks`, etc.) selecionam por nome de coluna
-- (`l.max_homes`, `l.max_active_tasks`) e continuam funcionando.
drop function public.plan_limits(public.subscription_plan);

create function public.plan_limits(p_plan public.subscription_plan)
returns table (max_homes int, max_active_tasks int)
language sql
stable
set search_path = ''
as $$
  select
    case p_plan when 'free' then 1 else null end,
    case p_plan when 'free' then 10 else null end
  -- valores exatos: copiar das linhas correspondentes da definição atual
  -- de plan_limits em 20261118074011_billing_telemetry.sql antes de
  -- aplicar — não inventar números novos aqui, só remover as duas
  -- colunas mortas mantendo os valores de max_homes/max_active_tasks
  -- idênticos aos de hoje.
$$;

revoke execute on function public.plan_limits(public.subscription_plan) from public, anon;
grant execute on function public.plan_limits(public.subscription_plan) to authenticated, service_role;

-- Policy de insert do bucket home-files perde o gate de attachments,
-- mantém só pertencimento à casa (igual às outras 3 policies do bucket).
drop policy if exists home_files_insert on storage.objects;
create policy home_files_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'home-files'
    and public.is_home_member(public.storage_home_id(name))
  );
```

  **Atenção:** o corpo de `plan_limits()` acima é um placeholder — o
  builder **tem que copiar os valores reais** de `max_homes`/
  `max_active_tasks` por plano da definição atual
  (`supabase/migrations/20261118074011_billing_telemetry.sql`, função
  `plan_limits`) antes de aplicar, não os valores de exemplo escritos
  aqui.
- [ ] **Step 2: Rodar a migration local**
- [ ] **Step 3: Regenerar `src/types/database.ts`**
- [ ] **Step 4: pgTAP — `plan_limits('free')` continua retornando os mesmos `max_homes`/`max_active_tasks` de antes da migration; criar/atualizar `appliances` ou `attachments` agora falha com tabela inexistente (confirma que sumiram); upload em `home-files` por um membro da casa funciona sem erro de "pro plan" (confirma que o gate morto não bloqueia mais ninguém).**
- [ ] **Step 5: Remover `maxAppliances`/`attachmentsAllowed` de `src/constants/plans.ts` e das asserções em `plans.test.ts`**
- [ ] **Step 6: Rodar `npx vitest run src/constants/plans.test.ts`**
- [ ] **Step 7: `npx tsc --noEmit`** (confirma que nenhum outro arquivo TS ainda referenciava os tipos/colunas removidos)
- [ ] **Step 8: Commit**
