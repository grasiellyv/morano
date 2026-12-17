# Importar lista em Compras — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkboxes.

**Goal:** colar texto, fotografar ou enviar print de uma lista e adicioná-la à lista de compras, organizada, após conferência.

**Architecture:** route handler `POST /api/compras/importar` só *lê* (IA com teto, ou leitor local); server action `importItems` só *grava*, via `addShoppingItem` existente. O teto vive no Postgres, acessível só pelo service role.

**Tech Stack:** Next 16, Supabase, Anthropic Messages API por fetch, zod 4, vitest, pgTAP.

**Spec:** docs/superpowers/specs/2026-12-17-compras-importar-lista-design.md

## Global Constraints
- 10 importações por IA por pessoa por mês (mês em America/Sao_Paulo); 100 itens por importação.
- Teto global R$ 2,00/mês = 333_333 microdólares (câmbio fixo conservador R$ 6/US$). Reserva de 30_000 por chamada.
- Modelo fixo `claude-haiku-4-5` (US$ 1/MTok entrada, US$ 5/MTok saída). Não herda `ANTHROPIC_MODEL`: o teto depende do preço.
- Sem dependências novas. Foto nunca persistida. Texto da UI em pt-BR.
- Falha na contabilidade = não chama a IA (fail closed).

## Review Focus
- Pedidos simultâneos perto do teto: nenhum passa acima dele (lock na função; pgTAP).
- Excluir a conta não zera o gasto do mês (`on delete set null`; pgTAP).
- IA devolve JSON inválido/truncado/unidade inventada: nada quebra (parse tests).
- Falha ao gravar no meio: resposta diz o que entrou e o que não (action tests).
- Morador sem permissão de compras: não gasta IA nem grava (route + action tests).

### Task 1: teto no banco
**Files:** `supabase/migrations/20261219000012_shopping_import_usage.sql`, `supabase/tests/33_shopping_import_usage.test.sql`, `src/types/database.ts`
**Produces:** `shopping_import_begin(p_user uuid, p_reserve int, p_budget int, p_user_limit int) -> jsonb` (`{ok:true,id}` | `{ok:false,reason:'user_limit'|'budget'}`), `shopping_import_settle(p_id bigint, p_cost int) -> void`; service_role apenas.
- [ ] pgTAP falhando: grants; 10 passam e a 11ª dá `user_limit`; reservas além do orçamento dão `budget`; settle libera a diferença; apagar o perfil mantém o gasto
- [ ] migration (advisory xact lock em begin), rodar pgTAP, commit

### Task 2: interpretação
**Files:** `src/features/shopping/import/parse.ts` + `parse.test.ts`
**Produces:** `type ImportItem = {name:string; quantity:number; unit:ShoppingUnit; categoryId:string|null; unsure:boolean}`; `parseLocal(text: string, categories: {id:string; default_slug:string|null}[]): ImportItem[]`; `parseModel(raw: string, categories: {id:string}[]): ImportItem[] | null` (modelo responde `[{"n","q","u","c","d"}]`, `c` = índice da categoria, `d` = duvidoso).
- [ ] testes falhando: `"2kg arroz"`→Arroz 2 kg; `"leite 6"`→6 un; `"- [ ] detergente"`→1 un; `"500 g queijo"`→500 g; `"1,5 l suco"`→1.5 l; linha vazia ignorada; 150 linhas→100; JSON inválido→null; unidade inventada→un; q<=0→1; índice fora→null
- [ ] implementar, verde, commit

### Task 3: rota de leitura
**Files:** `src/features/shopping/import/llm.ts`, `src/app/api/compras/importar/route.ts` + `route.test.ts`
**Produces:** POST JSON `{text}` (≤6000 chars) ou `{image:{data, mediaType:'image/jpeg'}}` (≤3 MB base64) → `{ok:true, items, source:'ia'|'simples', notice?}` | `{ok:false, message}`.
- [ ] testes falhando: sem sessão 401; sem permissão 403 e nenhuma reserva; `budget`/`user_limit`/sem chave/erro da IA + texto → `source:'simples'` com aviso; mesmos casos + foto → `ok:false`; sucesso → settle com `in*1 + out*5`; timeout → sem settle (reserva fica); HTTP não-2xx → settle 0
- [ ] implementar (max_tokens 4500, timeout 45 s, `maxDuration = 60`), verde, commit

### Task 4: gravação
**Files:** `src/features/shopping/import/actions.ts` + `actions.test.ts`
**Produces:** `importItems(input: unknown): Promise<{ok:true; added:number; merged:number; conflicts:string[]; failed:string[]} | {ok:false; message:string}>`
- [ ] testes falhando: sem permissão; >100 itens rejeita; contagem inserted/merged/conflict/error; revalida `/compras` e `/inicio`
- [ ] implementar, verde, commit

### Task 5: interface + privacidade
**Files:** `src/features/shopping/components/import-list-sheet.tsx` + `.test.tsx`, `src/features/shopping/components/shopping-list.tsx`, `src/app/(public)/privacidade/page.tsx`
**Produces:** `<ImportListSheet categories onImported />`; botão "Importar lista" no cabeçalho só com `canShare` (= gerencia compras); após importar, segmento vai para "Mercado".
- [ ] testes falhando: colar→conferência agrupada por categoria; `unsure` vem desmarcado com "confere esse"; só os marcados vão para `importItems`; aviso do modo simples aparece
- [ ] implementar (foto reduzida a 1600 px JPEG no cliente), parágrafo da Anthropic na política, verde, commit

### Task 6: verificação
- [ ] vitest completo, typecheck, lint, pgTAP
- [ ] app real no navegador: colar lista e enviar foto de ponta a ponta
