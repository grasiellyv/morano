# Segurança

## Como avisar de uma falha

Não abra issue pública. Use **Security → Report a vulnerability** neste repositório do GitHub
(aviso privado), com os passos para reproduzir. Não inclua dados reais de outras pessoas.

## Prazos de correção

Contados a partir da confirmação da falha.

| Severidade | Exemplo | Prazo |
|---|---|---|
| Crítica | acesso a dados sem login | 2 dias |
| Alta | morador faz o que não tem permissão para fazer | 7 dias |
| Média | endurecimento, dependência sem vetor conhecido | 30 dias |
| Baixa | header ou processo faltando | 60 dias |

## Rotina

- O Dependabot abre atualizações de dependências toda semana.
- `npm audit` roda em cada PR e toda segunda-feira, e falha com vulnerabilidade alta ou crítica em produção.
- Migrations e policies são cobertas por pgTAP (`npm run db:test`).
