# Compras: importar lista (design curto)

Aprovado em 2026-12-17.

- **Por quê:** quem já tem a lista pronta (Notas, WhatsApp, papel) não quer digitar item por item.
- **Objetivo:** botão "Importar lista" em Compras com três entradas (colar texto, tirar foto, escolher print). Devolve nome, quantidade, unidade e categoria da casa numa tela de conferência editável; só grava depois do "Adicionar".
- **Regras:** sem quantidade = 1 un. Repetido soma (função `add_shopping_item` já existente); unidade diferente avisa e não mexe. Leitura duvidosa vem desmarcada com "confere esse". A foto não é armazenada.
- **Não-objetivos:** ler o app Notas diretamente, PDF, preço/nota fiscal, importar para listas nomeadas.
- **Anti-objetivo:** gastar mais do que o teto ou gravar item que a pessoa não conferiu.
- **Abordagens:** (1) IA para texto e foto, Haiku, chave já usada pelo assistente: **escolhida**, entende linguagem solta e letra à mão. (2) IA só na foto: erra muito no texto real. (3) OCR grátis no aparelho: ruim com letra à mão.
- **Travas (decididas com a pessoa dona do app):** 10 importações por pessoa por mês; 100 itens por importação; **teto geral de R$ 2,00 por mês** para o app todo; com limite ou teto atingido (ou IA fora do ar), texto colado cai num leitor simples sem IA e a foto fica indisponível com aviso. O limite de gasto no console da Anthropic é configurado manualmente.
- **Privacidade:** política passa a dizer que texto colado e fotos da importação vão para a Anthropic.
- **A cargo de quem constrói:** contabilidade do teto (reserva atômica no servidor antes da chamada paga, acerto pelo uso real depois), câmbio fixo conservador, compressão da foto, UI.
