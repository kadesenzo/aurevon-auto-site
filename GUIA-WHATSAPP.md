# Guia do WhatsApp da AUREVON

Site comercial: https://aurevon-auto-site.vercel.app

## O que está preparado

- O visitante solicita uma demonstração no site e abre o WhatsApp para enviar a primeira mensagem.
- O assistente identifica dúvidas sobre módulos, implantação e condições comerciais. As respostas são programadas com base na apresentação pública.
- O visitante pode pedir AGENDAR ou HUMANO. O bot pausa e registra uma solicitação na fila privada da equipe.
- PARAR encerra o atendimento automático até a pessoa enviar INICIAR.
- Para preservar conversas pessoais, o bot só inicia quando a mensagem menciona AUREVON ou vem de um contato de campanha autorizada. Uma conversa ativa expira após 24 horas sem mensagens.
- A campanha opcional envia um modelo aprovado pela Meta a até 20 contatos autorizados por lote. O modelo deve incluir o endereço do site.

O bot não acessa o painel interno do AUREVON Auto. Também não existe uma tela de gestão de campanhas ou caixa de atendimento neste projeto. A equipe precisa conectar uma caixa de atendimento compatível e acompanhar a fila privada.

## 1. Preparar o número

### Manter o WhatsApp Business no celular

Para usar o mesmo número no aplicativo e na API, procure um parceiro habilitado pela Meta que ofereça **Coexistência**. O cadastro comum de número no painel de desenvolvedores pode informar que o número já está em uso. Não exclua a conta nem desregistre o número para contornar esse aviso.

1. Faça backup no celular e mantenha o WhatsApp Business atualizado.
2. Confira a elegibilidade, as tarifas e as condições do parceiro antes de contratar ou conectar.
3. No fluxo de conexão do parceiro, escolha a conta existente do WhatsApp Business. Confirme a conexão no próprio celular quando a Meta solicitar.
4. Revise com cuidado qualquer opção de compartilhar histórico ou contatos. Como o número é pessoal, evite compartilhar histórico particular. Não habilite sincronização sem entender quais dados serão enviados.
5. Após a conexão, configure as credenciais autorizadas e o webhook conforme a seção 2. Teste com um contato que concordou em participar.

A Meta documenta requisitos e limitações em https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users . O parceiro pode cobrar pelo serviço e a API pode ter tarifas. A coexistência também altera alguns recursos do aplicativo, incluindo mensagens temporárias e listas de transmissão. O código do bot não implementa sincronização de histórico ou eventos de mensagens enviadas pelo aplicativo. Antes de atender manualmente, pause o bot pelo encaminhamento humano para evitar respostas concorrentes.

O filtro de conversas pessoais reduz respostas indevidas, mas a API ainda pode receber eventos de mensagens do número. Revise a privacidade antes de ativar o webhook.

1. Acesse https://developers.facebook.com/ e crie ou selecione o aplicativo empresarial com o produto WhatsApp.
2. No Gerenciador do WhatsApp da Meta, adicione o número da empresa e conclua a verificação solicitada. Confira as opções de coexistência se o número já estiver no aplicativo WhatsApp Business. Não desregistre o número atual sem avaliar a migração e o impacto no atendimento.
3. Em Configuração da API, obtenha o ID do número, o token de acesso autorizado e o segredo do aplicativo. Use um token de produção com permissões adequadas e acompanhe sua validade.
4. Prepare um banco Redis com API REST, como Upstash, para guardar solicitações e estados da conversa.

## 2. Configurar a Vercel

Em Project → Settings → Environment Variables, no ambiente Production, crie as variáveis abaixo. Guarde segredos apenas na Vercel.

| Variável | Valor |
| --- | --- |
| WHATSAPP_BUSINESS_NUMBER | Número da empresa com 55, DDD e número, apenas dígitos |
| WHATSAPP_PHONE_NUMBER_ID | ID informado pela Meta |
| WHATSAPP_ACCESS_TOKEN | Token autorizado da Cloud API |
| META_APP_SECRET | Segredo do aplicativo Meta |
| WHATSAPP_VERIFY_TOKEN | Segredo aleatório escolhido para o webhook |
| META_GRAPH_VERSION | Versão suportada pela Meta, no formato vNN.N |
| UPSTASH_REDIS_REST_URL | URL HTTPS REST do Redis |
| UPSTASH_REDIS_REST_TOKEN | Token de escrita do Redis |
| WHATSAPP_HANDOFF_TOKEN | Segredo aleatório exclusivo da fila humana |
| WHATSAPP_CAMPAIGN_TOKEN | Segredo aleatório exclusivo das campanhas |
| WHATSAPP_TEMPLATE_NAME | Nome exato do modelo aprovado pela Meta |
| WHATSAPP_TEMPLATE_LANGUAGE | Idioma do modelo, por exemplo pt_BR |

Faça um novo deployment depois de salvar. Configure na Meta o callback https://aurevon-auto-site.vercel.app/api/whatsapp, informe o mesmo WHATSAPP_VERIFY_TOKEN e assine o campo messages da conta WhatsApp Business. Teste primeiro com um contato autorizado.

## 3. Criar o modelo de convite

No Gerenciador do WhatsApp, crie um modelo da categoria Marketing, em português, e envie para aprovação. Exemplo de texto para revisão

> Olá! Aqui é a AUREVON. Você autorizou receber informações sobre nossa plataforma para oficinas mecânicas. Conheça o AUREVON Auto e solicite uma demonstração em https://aurevon-auto-site.vercel.app. Se quiser conversar, responda a esta mensagem. Para deixar de receber mensagens, responda PARAR.

Use somente com pessoas que autorizaram receber mensagens comerciais da AUREVON pelo WhatsApp. Guarde a origem e a data da autorização. O modelo deste projeto usa texto estático, sem parâmetros. Configure o nome e o idioma exatamente como aprovados.

## 4. Preparar um lote

Em uma cópia privada de leads.example.json, chamada leads.json, preencha de 1 a 20 contatos autorizados. Cada item precisa de phone, consent verdadeiro, optInAt em data ISO e optInSource com a referência ao registro da autorização. O arquivo de exemplo contém um campo inválido e consent falso de propósito. Não publique listas no GitHub.

No terminal, dentro da pasta do projeto, execute a prévia

    node campaign.mjs leads.json

Essa prévia valida o arquivo localmente e não envia mensagens. Para enviar, configure WHATSAPP_CAMPAIGN_TOKEN no ambiente privado do terminal e execute

    node campaign.mjs leads.json --send

Digite o ID da campanha quando solicitado. A API verifica contatos pausados, duplicidade por campanha e uma espera de 24 horas por contato entre campanhas. A espera é uma proteção escolhida para este projeto. O envio usa o modelo aprovado configurado na Vercel.

O retorno accepted significa que a API aceitou a solicitação. A entrega pode falhar posteriormente. Confira os status no provedor. Em caso de review_required ou rejected, investigue antes de tentar novamente. O sistema conserva a trava para evitar reenvio acidental.

## 5. Limites e atendimento

A referência de 80 costuma se referir à capacidade de mensagens por segundo do número empresarial, conforme a configuração da API. Não significa 80 mensagens por cliente. A Meta aplica limites adicionais, qualidade, regras de marketing e possíveis cobranças. Consulte o painel da conta para os limites e preços vigentes.

Depois de uma resposta do cliente, a janela de atendimento permite respostas livres por até 24 horas desde a última mensagem dele. Fora dela, use modelos aprovados. Respeite pedidos de cancelamento.

Para consultar a fila humana, faça GET em /api/whatsapp-handoffs com Authorization Bearer e o WHATSAPP_HANDOFF_TOKEN. Para concluir um encaminhamento e reativar o bot, faça POST na mesma rota com ?phone=NUMERO. Restrinja esses acessos à equipe. Defina a política de retenção e revise a privacidade antes de operar.

## Referências

- [Política do WhatsApp Business](https://whatsappbusiness.com/policy/)
- [Plataforma oficial da Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/)
- [Modelos de mensagens](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/)
- [Webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/)
