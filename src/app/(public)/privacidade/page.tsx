import type { Metadata } from "next";
import { LegalSection, PreliminaryNotice } from "../legal-notice";

export const metadata: Metadata = { title: "Política de Privacidade" };

export default function Page() {
  return (
    <article>
      <h1 className="font-heading mb-4 text-3xl font-semibold tracking-tight">
        Política de Privacidade
      </h1>
      <PreliminaryNotice />
      <p className="text-muted-foreground text-sm leading-6">
        Este é um resumo honesto de como o MORANO trata seus dados hoje, durante o beta. Ele não
        substitui o texto jurídico final, que ainda será revisado.
      </p>

      <LegalSection title="O que coletamos">
        <ul>
          <li>
            <strong>Conta:</strong> nome, e-mail, senha (guardada apenas de forma cifrada pelo nosso
            provedor de autenticação) e a data em que você aceitou os termos.
          </li>
          <li>
            <strong>Sua casa:</strong> o que você cadastra — cômodos, tarefas e rotinas, eventos,
            animais, equipamentos, manutenções, problemas, listas de compras, receitas, estoque,
            lembretes e anexos (fotos e PDFs).
          </li>
          <li>
            <strong>Colabore:</strong> as sugestões e os relatos de problema que você envia pelo
            app, com a sua conta e a casa em que estava.
          </li>
          <li>
            <strong>Uso do produto:</strong> registramos eventos-chave sem conteúdo pessoal (por
            exemplo, &ldquo;tarefa concluída&rdquo; ou &ldquo;equipamento cadastrado&rdquo;, com a
            data e os identificadores da conta e da casa), a data do seu último acesso e, se você
            pedir, seu interesse no plano PRO. Usamos isso só para entender se o produto está
            ajudando.
          </li>
          <li>
            <strong>Notificações:</strong> se você ativar lembretes no aparelho, guardamos o
            endereço técnico de entrega fornecido pelo navegador.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Serviços de terceiros que usamos">
        <ul>
          <li>
            <strong>Vercel:</strong> hospeda o app e recebe as requisições do seu navegador.
          </li>
          <li>
            <strong>PostHog:</strong> só é ligado se você aceitar a medição de uso. Com o seu
            aceite, mede o uso do app depois do login: telas visitadas, interações e o
            identificador da sua conta, e pode gravar a sessão de uso com o conteúdo dos campos de
            formulário mascarado. Para isso ele guarda cookies ou dados no seu navegador. Você muda
            a escolha quando quiser em Minha conta, na seção Preferências.
          </li>
          <li>
            <strong>Sentry:</strong> recebe relatórios técnicos quando algo dá erro, que podem
            incluir o endereço da página e informações do navegador.
          </li>
          <li>
            <strong>Anthropic:</strong> processa o assistente por inteligência artificial. Quando
            você envia uma frase ao assistente, essa frase vai para a Anthropic junto com os nomes
            de tarefas, itens de compras e manutenções pendentes da sua casa, para que o pedido seja
            entendido. Se você usar a importação de lista em Compras, o texto que você colar ou a
            foto que você enviar também vai para a Anthropic, junto com os nomes das categorias de
            compras da sua casa, para que os itens sejam lidos. O MORANO não guarda essa foto. Se
            você não usar o assistente nem a importação, nada é enviado.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="O que não fazemos">
        <ul>
          <li>Não vendemos nem compartilhamos seus dados para publicidade.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Onde os dados ficam">
        <p>
          Os dados ficam no Supabase, nosso provedor de banco de dados, autenticação e
          armazenamento. Cada casa só é visível para os seus moradores. Os anexos ficam em um espaço
          privado e são abertos por links temporários.
        </p>
      </LegalSection>

      <LegalSection title="Seus direitos (LGPD)">
        <p>
          Em Perfil você pode corrigir o seu nome, exportar os seus dados (em JSON) e excluir a sua
          conta. O que você criou em uma casa que continua com outros moradores permanece na casa,
          sem vínculo com você.
        </p>
      </LegalSection>
    </article>
  );
}
