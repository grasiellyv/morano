# Manutenção Completa — Prioridade, Tipo, Responsável, Histórico e Vínculo com Compras (Frente 2)

## Intent and Why

O módulo `/manutencao` existe desde a Etapa 5 (2026-11-19) com o essencial: título,
descrição, cômodo, notas e status linear (`pendente → em_andamento → concluido/cancelado`).
O documento de produto (Frente 2) pede uma evolução: classificar a ocorrência por
prioridade e tipo, atribuir um responsável, manter um histórico estruturado do que
aconteceu, e vincular necessidades de compra (peças/materiais) à lista de compras da
casa — sem duplicar o item se ele já existir, mesma regra já aplicada a Eventos.

## Goals

- `prioridade` (baixa/média/alta) e `tipo` (Hidráulica, Elétrica, Climatização,
  Estrutura, Eletrodomésticos, Outros cuidados) na criação e edição da ocorrência.
- `responsável` — um morador atribuído (opcional), igual ao padrão de
  `task_occurrences.assigned_to`.
- Histórico estruturado: cada mudança relevante (criação, responsável definido,
  mudança de status, nota adicionada) vira uma linha automática numa timeline,
  visível na tela de detalhe da ocorrência.
- Vínculo com compras: ao criar ou editar uma ocorrência, permitir adicionar 1+
  "necessidades" (peça/material) que viram itens de compras vinculados — mesma
  regra de não-duplicação já usada em Eventos (soma se já existe, nunca duplica).
- Tela "Precisa de atenção" na página principal: ocorrências de prioridade alta
  ainda pendentes, em destaque.
- Grid "Áreas da casa": contagem de ocorrências por tipo.

## Non-goals

- Recorrência/periodicidade automática (manutenção preventiva agendada) — fica
  para uma evolução futura; reaproveitaria o motor de rotina que já existe para
  tarefas, mas é escopo comparável a um projeto à parte. Confirmado com o usuário.
- Custo estimado/orçamento como campo estruturado — fora do escopo original
  também (herdado do design anterior do módulo).
- Permissão granular por tipo de manutenção ou por cômodo — mantém o padrão atual
  (qualquer morador da casa pode criar/editar/atribuir), igual ao resto do módulo.
- Grid "Áreas da casa" com navegação própria por tipo (filtro dedicado) — a
  Goals pede a contagem; filtro interativo fica a critério do builder, não é
  obrigatório para esta frente.

## Anti-goals

- Histórico não pode ser editável/apagável por quem não seja o autor do evento —
  é um log, não uma nota livre.
- Vínculo com compras nunca duplica um item já pendente (mesma regra de Eventos:
  soma se já existe na mesma unidade, avisa se a unidade diverge).
- Excluir a ocorrência de manutenção não pode apagar silenciosamente peças já
  compradas — só os itens de compra AINDA PENDENTES vinculados a ela (mesma regra
  de Eventos).

## Constraints

- `home_id` sempre derivado de `profiles.current_home_id` no servidor.
- RLS protege toda leitura/escrita; sem lógica de permissão só no client.
- Zod 4 + `textField`/`useActionState` nos formulários.
- Vitest: lógica pura (schemas, formatação de timeline) testável; nenhum teste
  bate em Supabase real — comportamento de banco/RLS vai para Playwright, como
  todo o resto do projeto.
- Reutilizar padrões já existentes: `task_occurrences.assigned_to` (responsável),
  `events.id` ↔ `shopping_items.event_id` (vínculo com compras, incluindo a RPC
  `add_shopping_item` e o trigger de limpeza na exclusão), `task_priority` como
  modelo para o enum de prioridade de manutenção.
- O canal de notificação `maintenance_registered` já existe (Frente 1); novos
  marcos do histórico (responsável definido, status mudou) devem emitir pelo
  mesmo helper `createNotification`, não reinventar.

## Approaches

**A — Histórico em texto livre no campo `notes` existente** (descartada): zero
schema novo, mas perde a estrutura (não dá pra saber quem fez o quê e quando de
forma confiável, nem reconstruir a timeline do wireframe). Rejeitada pelo
usuário na fase de brainstorming.

**B — Log estruturado em tabela nova `maintenance_events`** (escolhida): uma
linha por evento relevante (`type`, `actor_id`, `created_at`, payload mínimo
por tipo). Cada ação do usuário (criar, atribuir, mudar status, anotar) insere
uma linha; a timeline da tela de detalhe é só um `select ... order by
created_at`. Consistente com o padrão já estabelecido pela tabela
`notifications` desta mesma sessão — mesmo estilo de log append-only.

**Nota de arquitetura (revisão de builder):** o banco já tem um schema de
manutenção mais rico e nunca conectado à UI — `appliances`, `home_issues`,
`maintenance_records`, `issue_events` (migration `20261118053904_maintenance.sql`).
`issue_events` é, conceitualmente, a mesma ideia de `maintenance_events` desta
frente. Confirmado com o usuário: **manter `maintenance_items`** (dado real em
produção desde 2026-11-19) como base desta frente, **não migrar** para o
schema alternativo. `appliances`/`home_issues`/`maintenance_records`/
`issue_events` ficam intocados — são uma frente separada (registro de
equipamentos, já ligado a `tasks.appliance_id` e ao limite de 5 por plano em
`src/constants/plans.ts`) que pode se conectar ao tipo "Eletrodomésticos"
desta frente numa evolução futura, não agora.

## Schema

```sql
-- supabase/migrations/<ts>_manutencao_completa.sql

create type public.maintenance_priority as enum ('baixa', 'media', 'alta');

create type public.maintenance_type as enum (
  'hidraulica', 'eletrica', 'climatizacao', 'estrutura',
  'eletrodomesticos', 'outros'
);

alter table public.maintenance_items
  add column priority    public.maintenance_priority not null default 'media',
  add column type        public.maintenance_type      not null default 'outros',
  add column assigned_to uuid references public.profiles(id) on delete set null;

-- Histórico estruturado — append-only, uma linha por marco relevante.
create type public.maintenance_event_type as enum (
  'created', 'assigned', 'unassigned', 'status_changed', 'note_added'
);

create table public.maintenance_events (
  id          uuid        primary key default gen_random_uuid(),
  home_id     uuid        not null references public.homes(id) on delete cascade,
  item_id     uuid        not null references public.maintenance_items(id) on delete cascade,
  actor_id    uuid        references public.profiles(id) on delete set null,
  type        public.maintenance_event_type not null,
  -- payload mínimo e genérico: o status novo, o nome de quem foi atribuído, o
  -- texto da nota — cada tipo de evento só preenche o que faz sentido.
  detail      text,
  created_at  timestamptz not null default now()
);

create index maintenance_events_item_idx on public.maintenance_events (item_id, created_at);

alter table public.maintenance_events enable row level security;

create policy maintenance_events_select on public.maintenance_events
  for select to authenticated
  using (public.is_home_member(home_id));

create policy maintenance_events_insert on public.maintenance_events
  for insert to authenticated
  with check (
    public.is_home_member(home_id)
    and (actor_id = auth.uid() or actor_id is null)
  );

grant select, insert on public.maintenance_events to authenticated;

-- Vínculo com compras — mesmo padrão de shopping_items.event_id.
alter table public.shopping_items
  add column maintenance_item_id uuid references public.maintenance_items(id) on delete set null;

create index shopping_items_maintenance_item_id_idx
  on public.shopping_items (maintenance_item_id);

-- add_shopping_item ganha p_maintenance_item_id (11º parâmetro, default null),
-- mesma lógica de soma/desvínculo/idempotência já implementada para p_event_id
-- em 20261124000001 — réplica direta, não uma regra nova.
--
-- Decisão (revisão de builder): um item nunca fica vinculado a evento E
-- manutenção ao mesmo tempo — mesmo item só tem UM vínculo "ativo" por vez,
-- generalizando a regra que já existe entre dois eventos diferentes. Somar
-- quantidade de uma origem diferente da que já está vinculada (evento→manutenção,
-- manutenção→evento, ou entre duas manutenções) limpa os DOIS vínculos antigos,
-- igual ao "soma de outra origem desvincula" já implementado para event_id.
-- Isso evita que os dois triggers de limpeza por exclusão (do evento e da
-- manutenção) precisem verificar o vínculo um do outro antes de apagar.

-- Limpeza ao excluir a ocorrência: apaga só os itens AINDA PENDENTES vinculados.
create function public.delete_maintenance_pending_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.shopping_items
  where maintenance_item_id = old.id and home_id = old.home_id and not is_purchased;
  return old;
end;
$$;

create trigger on_maintenance_item_deleted
  before delete on public.maintenance_items
  for each row execute function public.delete_maintenance_pending_items();
```

Decisão: `maintenance_events.detail` é `text` genérico, não colunas por tipo —
evita N colunas nullable para N tipos de evento; cada tipo sabe como formatar
seu próprio `detail` na hora de gravar (ex.: `status_changed` grava o novo
status; `assigned` grava o nome do responsável no momento, não um FK — se a
pessoa for removida da casa depois, a linha do histórico continua legível).

## Server Actions — pontos que emitem evento no histórico

Toda mudança que já existe (`updateMaintenanceStatus`, e a nova
`assignMaintenanceItem`) grava, na mesma transação lógica da action, uma linha
em `maintenance_events` com o tipo correspondente — nunca em um trigger de
banco (mesmo motivo da Frente 1: lógica de "o que vale a pena logar" em TS
testável, não em PL/pgSQL). `createMaintenanceItem` grava o evento `created`
automaticamente.

| Action | Evento gravado | Notificação (`createNotification`) |
|---|---|---|
| `createMaintenanceItem` | `created` | `maintenance_registered` (já existe) |
| `assignMaintenanceItem` (nova) | `assigned`/`unassigned` | Novo tipo `maintenance_assigned` — **fora do escopo do enum `notification_type` atual; ver Builder's Calls** |
| `updateMaintenanceStatus` | `status_changed` | Nenhuma nova (não pedido pelo wireframe) |
| `addMaintenanceNote` (nova, substitui edição direta de `notes`) | `note_added` | Nenhuma |

**Decisão sobre a coluna `notes` existente (revisão de builder):** o formulário
de edição deixa de expor o textarea de `notes` — notas viram entradas de
timeline via `addMaintenanceNote`, não um campo editável. A coluna `notes` em
si **não é removida** do banco (evita um `ALTER TABLE DROP COLUMN` destrutivo
por um ganho de limpeza pequeno); a migration faz um backfill único: para
cada `maintenance_items` com `notes` não vazio, insere uma linha `note_added`
em `maintenance_events` com `detail = notes` e `created_at = maintenance_items.created_at`
(melhor aproximação disponível, já que não há timestamp próprio da nota
hoje). `created_by`/`actor_id` desse evento de backfill fica `null` — não dá
para atribuir a nota antiga a um autor específico.

## UI

### Tela principal — grid "Áreas da casa" e "Precisa de atenção"

```
Manutenção                                          [+]
Cuidados para manter sua casa funcionando.

┌─────────────────────────────────┐
│ Estado dos cuidados              │
│ 2 Pendentes · 1 Em andamento ·   │
│ 8 Resolvidos                      │
└─────────────────────────────────┘

Precisa de atenção
┌─────────────────────────────────┐
│ Vazamento na pia                 │
│ Prioridade alta · Pendente       │
│ Cozinha · 21 nov · Rafael        │
└─────────────────────────────────┘

Áreas da casa
┌───────┬───────┬───────┬───────┐
│ Hidr. │ Elét. │ Clim. │ Estr. │
│  2    │  1    │  0    │  1    │
└───────┴───────┴───────┴───────┘
```

### Tela de detalhe/nova ocorrência

Formulário de criação ganha: seletor de prioridade (segmentado, como o
wireframe), seletor de tipo (select dos 6 valores), seletor de responsável
(dropdown dos moradores da casa, opcional), e o bloco "Vincular necessidade de
compra" reaproveitando o componente já usado em Eventos para adicionar itens
(`event-items-field.tsx` como referência direta — generalizar para aceitar
`maintenance_item_id` em vez de assumir sempre `event_id`, ou duplicar o
padrão mínimo necessário; decisão de reuso exato fica para o plano).

Tela de detalhe mostra a timeline (`maintenance_events` ordenado por
`created_at`) com os textos do wireframe ("1. Ocorrência registrada — 21 de
novembro", etc.) e a seção "Necessidades relacionadas" listando os
`shopping_items` vinculados.

## Files (nível de detalhe do plano, não exaustivo aqui)

- `supabase/migrations/<ts>_manutencao_completa.sql`
- `src/types/database.ts` (regenerar)
- `src/features/manutencao/schemas.ts` (editar — priority/type/assigned_to)
- `src/features/manutencao/queries.ts` (editar — join com profiles para
  responsável; nova `getMaintenanceEvents(itemId)`)
- `src/features/manutencao/actions.ts` (editar — `createMaintenanceItem` grava
  evento `created`; novas `assignMaintenanceItem`, `addMaintenanceNote`)
- `src/features/manutencao/components/` — novos campos no form, novo
  componente de timeline, seção "Necessidades relacionadas"
- `src/app/(app)/manutencao/page.tsx` (editar — grid de áreas, seção "Precisa
  de atenção")
- `src/app/(app)/manutencao/[id]/page.tsx` (nova — tela de detalhe, hoje a
  edição é inline/dialog; o wireframe pede uma tela dedicada)

## Decisions from Builder Review

Ver notas inline acima (schema de manutenção existente vs. `maintenance_items`;
vínculo único evento/manutenção por item; transição da coluna `notes`).

**"Precisa de atenção" é só `status = 'pendente'`**, não também `em_andamento`
— um item em andamento já está sendo cuidado e aparece contado em "Estado dos
cuidados"; misturá-lo em "Precisa de atenção" seria redundante/confuso.

## Builder's Calls (What's Left to the Builder)

- Exato texto/ícone por tipo de manutenção.
- Se `assignMaintenanceItem` emite uma notificação nova (`maintenance_assigned`)
  exigiria adicionar um 5º valor ao enum `notification_type` e sua label —
  pequeno, mas é uma decisão de escopo: confirmar com o usuário antes de tocar
  na tabela `notifications` de novo, ou deixar de fora desta frente.
- Reuso exato do componente de itens de evento (`event-items-field.tsx`) vs.
  duplicação mínima para manutenção — decisão de implementação, não de produto.
- Layout exato da tela de detalhe dedicada (`/manutencao/[id]`) vs. continuar
  com dialog/expansão inline do card.
