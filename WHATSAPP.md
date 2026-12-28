# Atendimento automático da AUREVON

## Fluxo

1. O visitante preenche o formulário e autoriza o contato comercial.
2. Com a integração configurada, o servidor registra a solicitação por até 30 dias e exibe **Continuar no WhatsApp**.
3. O visitante abre o WhatsApp e envia a mensagem. O bot responde pela API oficial da Meta.
4. O assistente explica os recursos e a implantação descritos no site, pergunta sobre a necessidade da oficina e oferece atendimento humano. Não inventa preços ou condições.
5. Ao receber HUMANO, AGENDAR ou pedido semelhante, o bot pausa e registra o encaminhamento. PARAR encerra o atendimento automático até a pessoa enviar INICIAR.

O bot usa respostas programadas em português. Ele conhece a apresentação pública do produto e não acessa o sistema administrativo. Não processa áudio, imagens ou documentos. Uma integração com dados reais do sistema e respostas por IA exigiria autorização, API e escopo próprios.

## Ativação na Vercel

É necessário ter um número habilitado na WhatsApp Business Platform Cloud API e um banco Redis com API REST compatível com Upstash. Configure as variáveis abaixo em **Settings → Environment Variables** no ambiente Production. Nunca publique os valores no GitHub.

| Variável | Uso |
| --- | --- |
| WHATSAPP_BUSINESS_NUMBER | Número público da empresa com país e DDD, só dígitos |
| WHATSAPP_PHONE_NUMBER_ID | ID do número no painel da Meta |
| WHATSAPP_ACCESS_TOKEN | Token autorizado a enviar mensagens pela Cloud API |
| META_APP_SECRET | Segredo do aplicativo Meta para validar assinaturas |
| WHATSAPP_VERIFY_TOKEN | Segredo aleatório escolhido para a verificação do webhook |
| META_GRAPH_VERSION | Versão suportada da Graph API no formato vNN.N |
| UPSTASH_REDIS_REST_URL | URL HTTPS REST do banco |
| UPSTASH_REDIS_REST_TOKEN | Token de acesso de escrita ao banco |
| WHATSAPP_HANDOFF_TOKEN | Segredo aleatório separado para a fila da equipe |

Depois de configurar, faça um novo deployment. No painel Meta, configure o callback HTTPS em `https://SEU-DOMINIO/api/whatsapp`, informe o mesmo token de verificação e assine o campo `messages` da conta WhatsApp Business. Confira se o aplicativo e o número estão habilitados para uso em produção. Faça um teste com um número autorizado.

O visitante precisa enviar a primeira mensagem no WhatsApp. Este projeto não envia mensagens comerciais automaticamente a números digitados no formulário. Mensagens iniciadas pela empresa fora da janela de atendimento exigem modelos aprovados e consentimento adequado conforme as regras da Meta.

## Atendimento humano

A fila privada está em `GET /api/whatsapp-handoffs`, com cabeçalho `Authorization: Bearer <WHATSAPP_HANDOFF_TOKEN>`. A resposta contém até 100 solicitações recentes e, quando o telefone coincide, os dados do formulário. Restrinja o token à equipe e conecte essa rota a um painel interno autorizado. O projeto ainda não inclui esse painel nem uma caixa de entrada para os atendentes. Use uma caixa de atendimento compatível com a conta WhatsApp para responder pessoalmente.

Depois de resolver um encaminhamento, um operador autorizado pode chamar `POST /api/whatsapp-handoffs?phone=NUMERO` com o mesmo cabeçalho para remover a solicitação e reativar o bot. O número deve conter país e DDD. Não coloque o token em URLs.

## Dados e operação

O formulário guarda dados por 30 dias no Redis. Estados de pausa e cancelamento permanecem até reativação. Defina com a empresa a política de retenção, exclusão, acesso e tratamento de dados antes da ativação. Atualize a política de privacidade do site. Configure monitoramento do webhook, fila e limites de abuso na infraestrutura. O código não envia avisos automáticos à equipe quando há um encaminhamento.

Referências oficiais

- [Webhooks da Meta](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/)
- [WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api/)
- [Política do WhatsApp Business](https://business.whatsapp.com/policy)
