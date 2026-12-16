# Redesign do Início (opção A "Flor") e da Rotina (opção 1 "Pílulas")

Aprovado em 2026-12-14.

## Intenção

Deixar as telas `/inicio` e `/rotina` com a cara das opções escolhidas no pacote de design, com os dados reais da casa e **sem perder função** que existe hoje.

Referência visual: `design.versao final/` (pasta local, fora do git) — `home-options.jsx` (`HomeA`), `rotina-options.jsx` (`Rotina1`), `task-sheet.jsx` (`TaskCard`, `DoneGroup`), `brand.jsx` (`useBatch`, `BatchBar`, `ViewToggle`), `obj-v2.jsx` (ilustrações gouache), `app.css`/`round.css`/`ajustes.css`/`screens.css`/`repeat.css`. Imagens: `opcoes-inicio.png` e `opcoes-rotina.png`.

## Abordagens

1. **Visual do desenho, sem perder função (escolhida):** o que o desenho não mostra ganha lugar discreto no mesmo estilo.
2. **Igual ao desenho (descartada):** telas mais limpas, mas esconderia tarefa atrasada ou item urgente.

## Ordem

Rotina primeiro, Início depois.

## Rotina

- Cabeçalho: nome da casa, "Rotina", botões de ausência (leva à tela atual de ausência), filtros, selecionar várias e criar (tarefa ou compromisso).
- Alternador Dia / Semana / Mês. Mês abre o calendário atual (`/rotina/calendario`). Semana mantém o conteúdo atual.
- Visão Dia: tira da semana em pílulas (toca no dia; continua possível ir a outras semanas).
- Aviso recolhível das tarefas atrasadas (todas as de dias anteriores), com concluir, pular e "pular todas".
- Blocos Manhã, Tarde, Noite e **A qualquer hora** (tarefas sem horário), recolhíveis, com ilustração, "ver só este período" e "nova tarefa" no bloco.
- Compromissos aparecem dentro do bloco do horário.
- Seções "Puladas hoje" (com retomar) e "Concluídas" (com desfazer).
- **Novo:** selecionar várias tarefas e concluir de uma vez.
- Filtros atuais (quem, cômodo, essenciais), links de Histórico, Todas as tarefas e Rodízios, aviso de ausência, celebração e estados vazios continuam.

## Início

- Saudação com nome e casa, sininho e avatar (leva ao perfil).
- Cartão verde com a planta: frase do dia, quantas tarefas são suas e avatares dos moradores.
- **Avisos:** primeiro o que pede atenção (tarefas atrasadas, compras urgentes, reposições vencendo, manutenção pendente), depois as notificações. Atraso e urgência nunca ficam escondidos; o restante fica acessível por "ver todos" ou expandindo.
- Atalhos: Manutenção, Moradores e Compras.
- "Hoje": as duas próximas tarefas em cartões grandes, com "ver rotina".
- Campo "O que está faltando em casa hoje?" ligado ao assistente atual (mesma função do comando rápido, incluindo voz e confirmação).

## Fora do escopo

"Visitar outra casa" / várias casas, sugestão de receita, repetição várias vezes ao dia, assistente em conversa. A troca de casa (Onda 2) entra depois, sobre o Início já redesenhado.

## Restrições

- Uma única migration: a função de conclusão em lote (`complete_task_occurrences_bulk`), trazida da Onda 1 (`plans/2026-12-14-onda1-fechamento-lacunas.md`, Task 1) e feita aqui, não lá. Produção só com aprovação, e antes do deploy do código.
- Permissões continuam valendo (ex.: quem não pode gerenciar tarefas).
- Acessibilidade atual preservada (nomes dos botões, estados recolhido/expandido, progresso).
- Seguir os componentes e tokens já existentes (`design-system.css`, `components/ui`).
- Conferir no navegador antes de dar cada tela como pronta.

## Deixado para quem constrói (decisões minhas, podem ser revistas)

- Tocar num cartão de tarefa abre a folha de tarefa atual; o cartão mostra o progresso do checklist, sem editar subtarefas dentro dele.
- As ilustrações são portadas de `obj-v2.jsx` para componentes SVG.
- A barra de progresso do dia, se não couber no desenho, vira a contagem "N de M feitas".
- Como o "nova tarefa" de um bloco pré-preenche o horário.
