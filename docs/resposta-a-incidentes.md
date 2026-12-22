# Resposta a incidentes de segurança e dados pessoais

Versão 1, 2026-12-16. Texto operacional, **ainda sem revisão jurídica**. Referências: LGPD (Lei 13.709/2018), art. 48, e Resolução CD/ANPD nº 15/2024. Antes de comunicar um incidente real, confira a redação vigente em <https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis>.

## Papéis

| Papel | Quem | Faz |
|---|---|---|
| Responsável pelo incidente | Rafa | Decide conter, registrar e comunicar. Assina as comunicações |
| Substituto | **a definir** | Assume se o responsável não responder em 4 horas |
| Jurídico | **a definir** | Avalia risco ou dano relevante e revisa os textos antes do envio, sem atrasar o prazo |

## O que conta como incidente

Acesso, alteração, perda, destruição ou divulgação não autorizada de dados pessoais. Exemplos neste app: morador lendo dados de outra casa, chave secreta vazada, banco apagado, link público expondo dados, conta invadida.

## Passo a passo

1. **Anote a hora em que soube.** O prazo de comunicação conta daí.
2. **Contenha.** O que estiver ao alcance, nesta ordem:
   - chave vazada: gerar outra no painel do serviço (Supabase, Anthropic, PostHog, Sentry) e atualizar na Vercel;
   - falha no app: reverter o deploy na Vercel (Deployments > Instant Rollback);
   - falha no banco: revogar o `grant` ou a função envolvida por migration;
   - conta invadida: encerrar as sessões do usuário no painel do Supabase Auth.
3. **Preserve evidência** antes de limpar: logs da Vercel, do Supabase e do Sentry, commit em produção, horários.
4. **Avalie**: quais dados, de quantas pessoas, por quanto tempo, se há crianças envolvidas, se pode causar risco ou dano relevante.
5. **Registre** (modelo abaixo), comunicando ou não. O registro é guardado por no mínimo 5 anos.
6. **Comunique**, se o incidente puder causar risco ou dano relevante aos titulares:
   - à ANPD, pelo formulário eletrônico do link acima, em até **3 dias úteis** contados do conhecimento de que o incidente afetou dados pessoais;
   - aos titulares afetados, por e-mail, no **mesmo prazo**;
   - informações que faltarem podem ser complementadas em até 20 dias úteis, com justificativa.
   
   Pode existir prazo diferenciado para agente de tratamento de pequeno porte. Só conte com ele depois de o jurídico confirmar.
7. **Corrija a causa**, com teste que falhe sem a correção, e anote no registro.

## Modelo de registro

Guardar em local privado (não neste repositório), um arquivo por incidente.

```
Incidente nº / data do registro:
Soubemos em (data e hora):           Como soubemos:
Ocorreu entre:
O que aconteceu:
Dados afetados (categorias):         Há dados sensíveis ou de crianças?
Número de titulares afetados:
Contenção feita (o quê, quando, quem):
Avaliação de risco ou dano:
Comunicado à ANPD? (data, protocolo) / Se não, por quê:
Comunicado aos titulares? (data, meio) / Se não, por quê:
Causa e correção:
```

## Modelo de aviso aos titulares

> Olá. Em [data] identificamos um problema de segurança no Morano que afetou [dados] da sua conta. O que aconteceu: [descrição simples]. O que já fizemos: [medidas]. O que pode acontecer: [riscos]. O que recomendamos que você faça: [ações]. [Se aplicável: por que este aviso não saiu antes.] Dúvidas: [contato].

## Onde estão os dados de um titular

Para avaliar um incidente e para atender um pedido de exclusão. A exclusão feita no app (`/perfil/excluir`) apaga os dados no banco; o resto é manual.

| Serviço | O que guarda | Na exclusão da conta |
|---|---|---|
| Supabase (banco e Auth) | conta e dados da casa | apagado ou desvinculado por `delete_my_account` |
| Backups do Supabase | em 2026-12-16 o projeto de produção **não tinha nenhum backup** listado e o PITR estava desligado | a partir de 2026-12-22, dump local (`docs/backup-e-restauracao.md`), 14 cópias; sem PITR |
| PostHog | eventos e gravações de quem aceitou a medição, ligados ao id do usuário | manual: apagar a pessoa pelo id no painel do PostHog |
| Sentry | relatórios de erro (podem ter endereço da página e id) | expira pela retenção do plano; apagar antes pelo painel se houver pedido |
| Anthropic | texto enviado ao assistente | retenção conforme os termos comerciais da API; o app não tem como apagar |
| Vercel | logs de requisição | expira pela retenção do plano |
