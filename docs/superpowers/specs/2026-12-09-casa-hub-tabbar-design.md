# Casa hub + TabBar — desenho (mudança pequena)

## Intenção e por quê
Próxima frente do rebrand MORANO. Duas coisas enxutas: (1) mover a entrada de
Manutenção para dentro do hub de Casa, deixando de ser aba direta da navegação
principal; (2) ligar a `TabBar` construída na Frente 0 (hoje existe mas não é
usada em lugar nenhum) ao app shell, trocando o pill-nav manual do `BottomNav`
e incluindo "Perfil" como aba.

## Não-objetivos / fora de escopo
- Múltiplas casas (troca de conta entre casas) — fica para uma frente futura.
- Branch `manutencao-completa` (Tasks 6-10) — continua pausada, não é retomada aqui.
- Qualquer restilo visual do hub de Casa além do novo card — a tela de Casa
  não tem handoff de design ainda; não inventamos um.

## Abordagem
Só existe um caminho sensato dado o escopo: reaproveitar os componentes e
dados que já existem (`TabBar`, `nav-items.ts`, `isNavItemActive`) em vez de
criar algo novo. Não há abordagens alternativas reais a pesar aqui.

## O desenho
1. `src/app/(app)/casa/page.tsx` — adiciona "Manutenção" como 5º item do
   array `ORGANIZATION` (mesmo padrão de card dos outros 4; ícone `Wrench`,
   linkando para `/manutencao`, que continua existindo sem mudanças).
2. `src/components/layout/nav-items.ts` — `PRIMARY_NAV` perde `/manutencao`,
   ganha `/perfil` (ícone `UserRound`, rótulo "Perfil"). Fica
   Início/Rotina/Compras/Casa/Perfil.
3. `src/components/layout/bottom-nav.tsx` — passa a renderizar `<TabBar>` em
   vez do pill-nav manual atual: mapeia `PRIMARY_NAV` para os itens da
   TabBar, `active` via `usePathname()` + `isNavItemActive()` (já existe,
   reaproveitado), `onNavigate` chama `router.push(href)` (mapeando o `id`
   abstrato da TabBar para o `href` de cada item).
4. `AccountButton` (avatar no cabeçalho, já linka para `/perfil`) fica como
   está — Perfil passa a ter dois caminhos, sem conflito.
5. Ícones: `Sofa` continua para Casa; `UserRound` reaproveitado de
   `ACCOUNT_NAV` para Perfil. Decisão de baixo risco, troco se ficar
   estranho ao testar no navegador.

## O que fica a cargo do builder
- Nenhum teste existe hoje para `BottomNav` nem para o grid de
  `casa/page.tsx` — criar cobertura nova para os 5 itens + estado ativo da
  TabBar, e para o novo card de Manutenção no hub.
- Qualquer ajuste fino de espaçamento ao inserir o 5º card no grid 2 colunas.
