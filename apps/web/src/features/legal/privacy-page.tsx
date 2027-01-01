import { Link } from 'react-router-dom';
import { LEGAL_NAME } from './legal-info';
import {
  LEGAL_LINK_CLASSES,
  LegalLayout,
  LegalList,
  LegalSection,
  PrivacyContact,
} from './legal-layout';

export function PrivacyPage() {
  return (
    <LegalLayout
      title="Política de Privacidade"
      intro="Quais dados o Revisello coleta, para que usa, com quem compartilha e como você pode acessar ou excluir os seus."
    >
      <LegalSection title="Quem é responsável">
        <p>
          O Revisello é uma plataforma para agências, estúdios e profissionais planejarem, aprovarem
          e publicarem conteúdo. O responsável pelo serviço é <strong>{LEGAL_NAME}</strong>. Para
          qualquer assunto de privacidade, escreva para <PrivacyContact />.
        </p>
        <p>
          As organizações que usam o Revisello decidem quais dados dos próprios clientes cadastram.
          Nesses casos, a organização é a controladora dos dados e o Revisello os trata em nome
          dela, como operador.
        </p>
      </LegalSection>

      <LegalSection title="Dados que coletamos">
        <LegalList>
          <li>
            <strong>Conta:</strong> nome, e-mail e, ao entrar com o Google, os dados básicos do
            perfil informados por ele. As senhas são gerenciadas pelo serviço de autenticação.
          </li>
          <li>
            <strong>Organização e equipe:</strong> nome e logo da organização, membros, funções e
            convites enviados.
          </li>
          <li>
            <strong>Clientes cadastrados:</strong> nome, empresa, e-mail, telefone, segmento, redes
            sociais, identidade visual e observações.
          </li>
          <li>
            <strong>Conteúdo:</strong> textos, imagens, vídeos, documentos, comentários, versões e
            agendamentos.
          </li>
          <li>
            <strong>Aprovações por link:</strong> nome de quem aprova, e-mail (opcional),
            comentários, decisão, data, endereço IP e identificação do navegador.
          </li>
          <li>
            <strong>Registros de uso:</strong> ações feitas na organização, para auditoria, e
            registros técnicos necessários para operar e proteger o serviço.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Dados do Instagram, Facebook e LinkedIn">
        <p>Quando você conecta uma rede social, com a sua autorização, recebemos e guardamos:</p>
        <LegalList>
          <li>
            <strong>Instagram:</strong> identificador, nome de usuário, nome e foto do perfil
            profissional, além do identificador e do nome da Página do Facebook vinculada.
          </li>
          <li>
            <strong>Facebook:</strong> identificador, nome, nome de usuário e foto das Páginas que
            você administra e liberou.
          </li>
          <li>
            <strong>LinkedIn:</strong> identificador, nome e foto do perfil, e das páginas de
            empresa que você administra, quando liberadas.
          </li>
          <li>
            <strong>Autorização:</strong> as permissões concedidas e os tokens de acesso, guardados
            com criptografia. Não recebemos a sua senha dessas redes.
          </li>
          <li>
            <strong>Publicações feitas pelo Revisello:</strong> situação, identificador, link e
            eventuais erros retornados pela rede.
          </li>
        </LegalList>
        <p>
          Usamos esses dados somente para mostrar as contas conectadas, publicar o conteúdo que você
          escolheu e informar o resultado. Não lemos suas mensagens, não vendemos esses dados e não
          os usamos para publicidade.
        </p>
      </LegalSection>

      <LegalSection title="Para que usamos os dados">
        <LegalList>
          <li>
            Prestar o serviço contratado: criar a conta, organizar, aprovar e publicar conteúdo.
          </li>
          <li>Registrar quem aprovou cada versão e quando.</li>
          <li>Manter o serviço seguro, prevenir abusos e corrigir falhas.</li>
          <li>Cumprir obrigações legais e responder a pedidos de titulares e autoridades.</li>
        </LegalList>
        <p>
          Conforme o caso, tratamos os dados para executar o contrato, com o seu consentimento (como
          na conexão de redes sociais), por legítimo interesse em segurança e auditoria ou para
          cumprir obrigação legal, nos termos da Lei Geral de Proteção de Dados (LGPD).
        </p>
      </LegalSection>

      <LegalSection title="Com quem compartilhamos">
        <LegalList>
          <li>
            <strong>Sua organização:</strong> os membros veem os dados da organização de acordo com
            a função de cada um.
          </li>
          <li>
            <strong>Quem recebe um link de aprovação:</strong> vê o material enviado, sem os
            comentários internos da equipe.
          </li>
          <li>
            <strong>Redes sociais conectadas:</strong> Meta e LinkedIn recebem o conteúdo que você
            manda publicar.
          </li>
          <li>
            <strong>Fornecedores:</strong> Supabase (banco de dados, arquivos e autenticação),
            Vercel (hospedagem) e Google (login opcional e fontes das páginas).
          </li>
          <li>
            <strong>Autoridades:</strong> quando a lei ou uma ordem válida exigir.
          </li>
        </LegalList>
        <p>
          Não vendemos dados pessoais. Alguns fornecedores podem processar dados fora do Brasil.
        </p>
      </LegalSection>

      <LegalSection title="Armazenamento no navegador">
        <p>
          Guardamos no seu navegador apenas o necessário para o funcionamento: sessão de acesso,
          tema e organização selecionada. Na página de aprovação, o nome e o e-mail digitados ficam
          guardados até a aba ser fechada. Não usamos cookies de publicidade nem ferramentas de
          rastreamento.
        </p>
      </LegalSection>

      <LegalSection title="Por quanto tempo guardamos">
        <p>
          Mantemos os dados enquanto a conta ou a organização estiver ativa, ou até recebermos um
          pedido de exclusão. Ao desconectar uma rede social, os tokens de acesso são apagados na
          hora; o nome do perfil e o histórico de publicações permanecem até a exclusão ser pedida.
          Podemos manter o que a lei exigir, e cópias de segurança podem existir por tempo limitado.
        </p>
      </LegalSection>

      <LegalSection title="Segurança">
        <p>
          Usamos conexão criptografada, controle de acesso por organização e função, arquivos em
          área privada com links temporários e criptografia dos tokens das redes sociais. Nenhum
          sistema é totalmente imune; se houver um incidente relevante, avisaremos os afetados e as
          autoridades conforme a lei.
        </p>
      </LegalSection>

      <LegalSection title="Seus direitos">
        <p>
          Você pode pedir confirmação do tratamento, acesso, correção, portabilidade, informações
          sobre compartilhamento, exclusão dos dados e revogação do consentimento. Escreva para{' '}
          <PrivacyContact />. Para excluir dados, siga as{' '}
          <Link to="/data-deletion" className={LEGAL_LINK_CLASSES}>
            instruções de exclusão
          </Link>
          . Você também pode recorrer à Autoridade Nacional de Proteção de Dados (ANPD).
        </p>
        <p>
          Se os seus dados foram cadastrados por uma agência ou profissional que usa o Revisello,
          podemos encaminhar o pedido a essa organização.
        </p>
      </LegalSection>

      <LegalSection title="Menores de idade e mudanças">
        <p>
          O Revisello é destinado a uso profissional por maiores de 18 anos. Se esta política mudar,
          atualizaremos a data no topo da página e avisaremos sobre mudanças importantes.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
