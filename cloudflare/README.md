# WhatsApp na Cloudflare

O Worker publicado pode receber o webhook da API oficial e usa D1 para sessões, deduplicação e fila de atendimento. A rota `GET /health` verifica o banco sem retornar registros. O funcionamento com mensagens reais depende da configuração na Meta e das credenciais abaixo.

## Configuração

1. Crie um banco D1 e execute `schema.sql`. Em Settings → Bindings do Worker, conecte o banco como `WA_DB`.
2. Em Settings → Variables and secrets, configure `WHATSAPP_BUSINESS_NUMBER` com o número da API em dígitos, `WHATSAPP_PHONE_NUMBER_ID` com o ID informado pela Meta e `META_GRAPH_VERSION` com uma versão suportada da Graph API.
3. Guarde `WHATSAPP_ACCESS_TOKEN`, `META_APP_SECRET` e `WHATSAPP_VERIFY_TOKEN` como secrets. O último é um valor aleatório escolhido por você, igual ao informado na configuração do webhook da Meta. Nunca coloque esses valores no GitHub.
4. Na Meta, configure a URL HTTPS do Worker com `/api/whatsapp`, valide o token e assine o campo `messages` da conta WhatsApp Business correspondente.
5. Teste primeiro com o número de teste da Meta e um destinatário autorizado. A conta pessoal pode continuar no aplicativo. Para usar o mesmo número na API oficial e no aplicativo, confirme a elegibilidade para coexistência no fluxo oficial disponível para sua conta. Não exclua nem migre o número sem decidir isso explicitamente.

Campanhas exigem consentimento registrado, modelo aprovado pela Meta e `WHATSAPP_CAMPAIGN_TOKEN` como secret. O Worker aceita até quatro contatos por requisição. Consulte `../GUIA-WHATSAPP.md` para o fluxo de prévia e envio. Tarifas da Meta podem se aplicar mesmo com hospedagem gratuita.

Para consultar a fila humana, configure `WHATSAPP_HANDOFF_TOKEN` como secret e use `GET /api/whatsapp-handoffs` com o cabeçalho `Authorization: Bearer TOKEN`. Para concluir o atendimento, use `POST /api/whatsapp-handoffs?phone=NUMERO` com o mesmo cabeçalho.

## Publicação por Wrangler

Em `wrangler.toml`, substitua `REPLACE_WITH_D1_DATABASE_ID` pelo ID do banco. Na pasta `cloudflare`, execute `npx wrangler d1 execute aurevon-whatsapp-data --remote --file=schema.sql` e `npx wrangler deploy`. Use `npx wrangler secret put NOME` para cadastrar cada segredo interativamente. Confira os vínculos após publicar.
