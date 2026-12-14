# Versão final do design — próximas frentes (desenho)

## Intenção e por quê
`design.versao final/` (pasta adicionada pelo usuário) é um pacote de handoff de
design com protótipos JSX + CSS de uma versão mais completa do app. Uma
auditoria em duas frentes (catálogo de telas vs. código atual; schema do
banco vs. dados que os protótipos implicam) já foi feita. Resultado: a maior
parte do pacote documenta coisa que **já está em produção** (Compras com
missões + tab bar), parte é **lacuna pequena** em feature existente, e parte
é **domínio genuinamente novo**. Um ponto achou **conflito real de
arquitetura**: o protótipo modela Manutenção como pipeline de 5 estágios
(reportado→orçamento→profissional→agendado→concluído), incompatível com o
modelo (prioridade/tipo/responsável/status binário/timeline) que acabou de
ser implementado e mergeado nesta mesma sessão. **Decisão do usuário:** a
Manutenção atual é a que vale — o pipeline de 5 estágios do protótipo não é
adotado.

Este desenho cobre a organização em ondas que o usuário definiu, com os
detalhes técnicos (tabelas, colunas, limites) que a auditoria e o desenho
exigem antes da quebra em tasks.

## Não-objetivos / fora de escopo
- **Pipeline de Manutenção em 5 estágios** — rejeitado; fica fora para
  sempre, não "para depois".
- **Alarme nativo que fura o modo silencioso** — fora desta rodada por
  decisão do usuário; Lembretes usa só notificação/push padrão (PWA) nesta
  fase. Alarme crítico nativo, se vier a acontecer, é uma frente própria.
- **Ritmo por pessoa** (o protótipo sugere `ritmo` em `MPEOPLE`, hoje é
  `homes.routine_level` por casa) — nenhuma das ondas pede essa mudança;
  não entra. Ver "Chamadas do builder" abaixo.
- **Categoria de tarefa / múltiplos horários por dia / banda manhã-tarde-
  noite** (telas de Rotina do protótipo) — não mencionado nas ondas; fica
  de fora deste plano. Se quiser incluir, é uma onda própria depois.
- **Detalhe de tarefa com subtarefas** — não confirmado pela auditoria e
  não mencionado nas ondas; fora de escopo aqui.
- Qualquer restilo visual além do que cada item abaixo pede explicitamente.

## Decisões de arquitetura já tomadas (não é um "approach" a escolher)
- Todo vínculo opcional entre um domínio novo e Compras segue o padrão já
  estabelecido duas vezes em produção (evento↔compras, manutenção↔compras):
  coluna nullable em `shopping_items`, **soma nunca vincula, vínculo de
  origem diferente sempre desvincula** (`else null`, nunca troca a origem),
  trigger de limpeza ao excluir a origem quando os itens ainda não foram
  comprados.
- Nenhuma tabela nova reaproveita o schema morto (`home_issues`,
  `issue_events`, `maintenance_records`, `appliances`, `attachments`) — ele
  é removido (Higiene técnica), não ressuscitado.
- Multi-casa não precisa de tabela nova: `home_members` já é muitos-para-
  muitos e `profiles.current_home_id`/`max_homes` (limite de plano) já
  existem. O trabalho é de UI + consistência da camada de queries.
- Dados de catálogo fixo (sugestão de itens de evento por pessoa, por
  exemplo) ficam como config em TypeScript, não tabela — mesmo padrão já
  usado para `MISSIONS` (enumeração fixa, não editável pelo usuário).

## Ondas

### Onda 1 — Fechamento de lacunas (baixo risco, sem tabela nova na maioria)
1. **Seleção em lote na Rotina** — UI de multi-seleção + uma RPC nova
   `complete_task_occurrences_bulk(ids uuid[])` (atômica, evita N round-trips
   e mantém a mesma regra de permissão do `complete_task_occurrence` atual).
2. **Preferências** — colunas novas em `profiles`: `theme` (text, default
   `'claro'`), `large_text` (bool, default false), `high_contrast` (bool,
   default false). "Exportar dados" é uma action que gera um JSON para
   download, sem tabela.
3. **Sugestão de itens por evento por pessoa** — config fixa em TS
   (categoria × quantidade por convidado), consumida pelo formulário de
   evento já existente. Sem tabela.
4. **Tarefas provisórias de evento** — tabela nova `event_tasks` (`home_id`,
   `event_id` not null, `on delete cascade` — diferente do padrão de
   compras: essas tarefas não têm vida fora do evento, cascade é correto,
   não nullable-unlink), `title`, `status` (`pendente`/`andamento`/`feito`),
   `created_by`.
5. **Vínculo remédio-de-pet ↔ compras** — tabela nova `pet_care_items`
   (`pet_id`, `home_id`, `kind`, `name`, dados de dose/estoque) +
   `shopping_items.pet_care_item_id` nullable, seguindo o padrão de vínculo
   já estabelecido (soma desvincula, trigger de limpeza).
6. **Expansão do assistente** — novos `ACTION_TYPES` (lembrete, pergunta
   sobre a casa) e tela de entrada por categoria com tour guiado. Sem
   schema novo além do que as ondas 1/3 já trazem.

### Onda 2 — Multi-casa (UI sobre base já pronta)
- Query `getUserHomes(userId)` retornando todas as casas via `home_members`.
- Seletor de casa no cabeçalho do Início; action `switchCurrentHome(homeId)`
  valida pertencimento antes de atualizar `profiles.current_home_id`.
- Auditoria de toda query que hoje assume "a" casa (ex.: `getHomeWithRooms`)
  para confirmar que filtram por `current_home_id` e não só "a primeira
  casa encontrada" — é passe de consistência, não tabela nova.
- Conferir que criação/entrada em casa respeita `max_homes` (limite de
  plano já existente) em `onboarding_create_home`/`accept_invite`.

### Onda 3 — Novos domínios
- **Caderno de receitas** — `recipes` (`home_id` nullable = "só meu" quando
  null, `author_id`, `title`, `photo_url`, `event_id` nullable),
  `recipe_steps` (`recipe_id`, `order`, `text`), `recipe_ingredients`
  (`recipe_id`, `name`, `qty`, `unit`). "Virar lista de compras" reusa
  `add_shopping_item`/`create_shopping_list` — sem RPC nova.
- **Estoque/despensa** — `pantry_items` (`home_id`, `name`, `qty`, `unit`,
  `low_threshold`). Fronteira clara com Compras: `pantry_items` é o que a
  casa já tem e acompanha; `shopping_items` é o que falta comprar. Baixo
  estoque dispara uma ação explícita ("reabastecer" → cria/soma
  `shopping_item` com `src='estoque'`, valor que o modelo de dados do
  protótipo já previa) — **sem** FK persistente entre as duas tabelas,
  porque depois de comprado o item deve voltar a repor a quantidade do
  estoque, não ficar "vinculado" a ele.
- **Lembretes** — `reminders` (`home_id`, `user_id`, `title`, `kind`
  [`tarefa`/`compromisso`/`livre`], `due_at`, `lead_time`, `repeat_rule`,
  `task_id` nullable). Entrega reusa `push_subscriptions` (já existe) — sem
  infraestrutura de notificação nova. Alarme "insistente" nativo fica de
  fora (ver Não-objetivos).
- **Colabore (feedback)** — `feedback_submissions` (`home_id` nullable,
  `user_id`, `message`, `ticket_number`, `status`). Simples, sem relação
  com o resto do domínio.

### Higiene técnica
- Migration removendo `home_issues`, `issue_events`, `maintenance_records`,
  `appliances`, `attachments` (schema morto, zero referência em
  `src/features/*`).
- Conferir e remover/renomear a chave correspondente em `plan_limits()`
  (`src/.../plans.ts`) que hoje nomeia esse domínio morto.

## Chamadas do builder (minhas, a confirmar)
- **`ritmo` por pessoa** e **categoria/múltiplos-horários de tarefa**:
  tratados como fora de escopo porque nenhuma onda os pede — se eu errei a
  leitura e você quer isso dentro da Onda 1, me avisa antes da quebra em
  plano.
- Nomes de tabela (`event_tasks`, `pet_care_items`, `recipes`,
  `pantry_items`, `reminders`, `feedback_submissions`) são meu julgamento;
  troco sem custo se quiser outro nome antes de escrever a migration.

## Próximo passo
Com este desenho aprovado, cada onda vira um plano próprio (mesmo padrão já
usado no projeto: uma frente = um plano = um branch), via
`superpowers:writing-plans` → `superpowers:subagent-driven-development`,
na ordem Onda 1 → Onda 2 → Onda 3 → Higiene (a Higiene pode andar em
paralelo a qualquer onda, não depende de nenhuma).
