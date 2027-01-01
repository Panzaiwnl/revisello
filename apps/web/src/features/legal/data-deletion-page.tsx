import { Link } from 'react-router-dom';
import {
  LEGAL_LINK_CLASSES,
  LegalLayout,
  LegalList,
  LegalSection,
  PrivacyContact,
} from './legal-layout';

export function DataDeletionPage() {
  return (
    <LegalLayout
      title="Exclusão de dados"
      intro="Como desconectar o Instagram, o Facebook e o LinkedIn e como pedir a exclusão dos seus dados do Revisello."
    >
      <LegalSection title="1. Desconecte a rede social">
        <ol className="list-decimal space-y-2 pl-5 marker:text-muted-foreground">
          <li>Entre no Revisello e abra Clientes.</li>
          <li>Escolha o cliente e abra a aba Redes sociais.</li>
          <li>Na conta conectada, clique em Desconectar.</li>
        </ol>
        <p>
          Os tokens de acesso são apagados na hora e o Revisello deixa de publicar nessa conta. É
          preciso ter função de gerente ou superior na organização. O nome do perfil e o histórico
          de publicações continuam guardados até você pedir a exclusão, no passo 3.
        </p>
      </LegalSection>

      <LegalSection title="2. Remova o acesso na própria rede">
        <p>
          Você também pode retirar a autorização diretamente na rede, mesmo sem entrar no Revisello.
          No Facebook, abra Configurações e privacidade → Configurações → Integrações comerciais,
          escolha Revisello e clique em Remover. No LinkedIn, procure os serviços autorizados nas
          configurações de privacidade. Os nomes dos menus podem mudar.
        </p>
        <p>
          Isso impede novos acessos, mas não apaga o que já está guardado no Revisello. Para isso,
          faça o pedido abaixo.
        </p>
      </LegalSection>

      <LegalSection title="3. Peça a exclusão dos dados">
        <p>
          Envie um e-mail para <PrivacyContact /> com o assunto “Exclusão de dados” e informe:
        </p>
        <LegalList>
          <li>o e-mail da sua conta no Revisello ou o que você usou para aprovar um material;</li>
          <li>o nome da organização e, se for o caso, o @ do Instagram ou o nome da Página;</li>
          <li>
            o que deseja excluir: uma rede conectada, um cliente, a sua conta ou a organização
            inteira.
          </li>
        </LegalList>
        <p>
          Não envie senhas. Podemos pedir uma confirmação de que você é o titular. Concluímos o
          pedido em até 30 dias e avisamos por e-mail.
        </p>
      </LegalSection>

      <LegalSection title="O que é excluído">
        <LegalList>
          <li>
            <strong>Rede conectada:</strong> dados do perfil, tokens e histórico de publicações no
            Revisello.
          </li>
          <li>
            <strong>Cliente:</strong> cadastro, conteúdos, arquivos, aprovações e redes conectadas.
          </li>
          <li>
            <strong>Sua conta:</strong> acesso, nome e e-mail. O conteúdo que você criou para uma
            organização pertence a ela e pode permanecer, sem identificar você.
          </li>
          <li>
            <strong>Organização:</strong> todos os dados e arquivos dela. O pedido precisa vir do
            proprietário.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="O que pode permanecer">
        <p>
          Posts já publicados continuam no Instagram, no Facebook ou no LinkedIn e devem ser
          apagados por lá. Podemos manter dados que a lei nos obrigue a guardar, e cópias de
          segurança podem existir por tempo limitado.
        </p>
        <p>
          Saiba mais na{' '}
          <Link to="/privacy" className={LEGAL_LINK_CLASSES}>
            Política de Privacidade
          </Link>
          .
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
