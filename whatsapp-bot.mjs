import {createHmac, timingSafeEqual} from 'node:crypto';
import {createD1Store} from './whatsapp-d1.mjs';

export const normalizePhone = value => {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length === 10 || digits.length === 11 ? '55' + digits : digits;
};

export function validSignature(raw, signature, secret) {
  if (!secret || !/^sha256=[a-f0-9]{64}$/i.test(signature || '')) return false;
  const expected = createHmac('sha256', secret).update(raw).digest();
  const actual = Buffer.from(signature.slice(7), 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function replyFor(text, state = {}) {
  const input = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (/\b(parar|sair|cancelar|remover|stop|pare)\b|\b(nao tenho interesse|sem interesse|nao quero|nao me mande|nao me envie)\b/.test(input)) return {text:'Tudo certo. O atendimento automático foi encerrado. Se quiser voltar, envie INICIAR.', mode:'stopped'};
  if (/^(iniciar|recomecar)$/.test(input)) return {text:'Olá! Sou o assistente virtual da AUREVON Auto. Posso apresentar a plataforma ou encaminhar você à equipe. O que prefere?', mode:'active'};
  if (state.mode === 'human' || state.mode === 'stopped') return null;
  if (/\b(humano|atendente|pessoa|equipe|vendedor|contratar|comprar|agendar)\b/.test(input)) return {text:'Vou encaminhar seu interesse à equipe comercial da AUREVON. Uma pessoa poderá continuar o atendimento por aqui.', mode:'human'};
  if (/\b(preco|valor|mensalidade|custo|pagamento)\b/.test(input)) return {text:'As condições comerciais são confirmadas pela equipe na demonstração. Quer falar com um atendente? Escreva HUMANO para encaminhar.', mode:'active'};
  if (/\b(implantacao|personalizacao|configuracao)\b/.test(input)) return {text:'A equipe conhece a operação, configura o ambiente individual e personaliza os documentos com os dados da oficina. A implantação é acompanhada pela AUREVON. Quer conversar com a equipe? Escreva HUMANO.', mode:'active'};
  const modules = [
    [/\bclientes?\b/, 'O cadastro de clientes reúne os dados para consulta pela equipe.'],
    [/\bveiculos?\b/, 'O módulo de veículos organiza os dados dos veículos atendidos.'],
    [/\bordens?\b/, 'As ordens de serviço ajudam a acompanhar os atendimentos da oficina.'],
    [/\borcamentos?\b/, 'O módulo de orçamentos permite preparar e organizar os orçamentos dos serviços.'],
    [/\bchecklists?\b/, 'Os checklists ajudam a organizar as conferências durante o atendimento.'],
    [/\bestoque\b/, 'O estoque reúne a organização dos itens usados na rotina da oficina.'],
    [/\bfinanceiro\b/, 'A área financeira centraliza a organização financeira da oficina.'],
    [/\bfuncionarios?\b/, 'O módulo de funcionários organiza os cadastros da equipe.'],
    [/\bagenda\b/, 'A agenda ajuda a organizar os compromissos e atendimentos.'],
    [/\brelatorios?\b/, 'Os relatórios ajudam a acompanhar as informações da operação.']
  ];
  const module = modules.find(([pattern]) => pattern.test(input));
  if (module) return {text:module[1] + ' Podemos mostrar essa área na demonstração. Quer agendar com a equipe? Escreva AGENDAR.', mode:'active'};
  if (/\brecursos\b/.test(input)) return {text:'O AUREVON Auto reúne clientes, veículos, ordens de serviço, orçamentos, checklists, estoque, financeiro, funcionários, agenda e relatórios. Qual área gostaria de conhecer melhor?', mode:'active'};
  if (/\b(sim|gostei|interesse|demonstracao|demo|conhecer)\b/.test(input)) return {text:'A demonstração apresenta a gestão da oficina e a personalização do ambiente. Qual é a principal necessidade da sua oficina? Para agendar com a equipe, escreva AGENDAR.', mode:'active', stage:'needs'};
  if (state.stage === 'needs') return {text:'Obrigado por contar. Podemos considerar essa necessidade na demonstração. Se quiser falar com a equipe para agendar, escreva AGENDAR.', mode:'active'};
  if (!state.started || /\b(oi|ola|bom dia|boa tarde|boa noite)\b/.test(input)) return {text:'Olá! Sou o assistente virtual da AUREVON Auto. A plataforma ajuda oficinas mecânicas a organizar seus atendimentos e a gestão. Você quer conhecer os recursos, saber sobre implantação ou falar com a equipe?', mode:'active'};
  return {text:'Entendi. Posso explicar os recursos e a implantação do AUREVON Auto. Para conhecer os módulos, escreva RECURSOS. Para conversar com a equipe comercial, escreva HUMANO.', mode:'active'};
}

export function createStore(env = process.env, fetchImpl = fetch) {
  if (env.WA_DB) return createD1Store(env.WA_DB);
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  const ready = Boolean(url && token && /^https:\/\//.test(url));
  return {ready, async command(...args) {
    if (!ready) throw new Error('Storage not configured');
    const response = await fetchImpl(url, {method:'POST', redirect:'error', signal:AbortSignal.timeout(7000), headers:{Authorization:'Bearer ' + token, 'Content-Type':'application/json'}, body:JSON.stringify(args)});
    if (!response.ok) throw new Error('Storage unavailable');
    const data = await response.json();
    if (data.error) throw new Error('Storage command failed');
    return data.result;
  }};
}

export function botReady(env = process.env) {
  return /^\d{10,15}$/.test(env.WHATSAPP_BUSINESS_NUMBER || '') && /^\d+$/.test(env.WHATSAPP_PHONE_NUMBER_ID || '') &&
    /^v\d+\.\d+$/.test(env.META_GRAPH_VERSION || '') && Boolean(env.WHATSAPP_ACCESS_TOKEN && env.META_APP_SECRET && env.WHATSAPP_VERIFY_TOKEN && createStore(env).ready);
}

export function createWhatsAppHandler({env = process.env, fetchImpl = fetch, store = createStore(env, fetchImpl)} = {}) {
  return async (req, res) => {
    const send = (status, body) => { res.statusCode = status; res.setHeader('Cache-Control','no-store'); res.end(body); };
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET') {
      if (env.WHATSAPP_VERIFY_TOKEN && url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === env.WHATSAPP_VERIFY_TOKEN && url.searchParams.has('hub.challenge')) return send(200, url.searchParams.get('hub.challenge'));
      return send(403, 'Forbidden');
    }
    if (req.method !== 'POST') return send(405, 'Method not allowed');
    if (!botReady(env) || !store.ready) return send(503, 'Not configured');
    try {
      const chunks = []; let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1048576) return send(413, 'Too large');
        chunks.push(chunk);
      }
      const raw = Buffer.concat(chunks);
      if (!validSignature(raw, req.headers['x-hub-signature-256'], env.META_APP_SECRET)) return send(403, 'Forbidden');
      let event;
      try { event = JSON.parse(raw.toString('utf8')); } catch { return send(400, 'Invalid JSON'); }
      if (event.object !== 'whatsapp_business_account') return send(200, 'OK');
      for (const entry of event.entry || []) for (const change of entry.changes || []) {
        const value = change.value;
        if (String(value?.metadata?.phone_number_id) !== env.WHATSAPP_PHONE_NUMBER_ID) continue;
        for (const message of value.messages || []) {
          if (!message.id || !/^\d{10,15}$/.test(message.from || '')) continue;
          const text = message.text?.body || message.button?.text || message.interactive?.button_reply?.title || message.interactive?.list_reply?.title;
          if (!text) continue;
          const key = 'wa:session:' + message.from;
          const [saved, campaignContact] = await Promise.all([
            store.command('GET', key), store.command('GET', 'wa:campaign-contact:' + message.from)
          ]);
          // A personal number may receive unrelated chats. Only engage known leads
          // or people who explicitly mention the business in their first message.
          if (!saved && !campaignContact && !/\baurevon\b/i.test(text)) continue;
          const lock = 'wa:message:' + message.id;
          if (!(await store.command('SET', lock, 'processing', 'NX', 'EX', 120))) continue;
          try {
            const state = saved ? JSON.parse(saved) : {};
            const reply = replyFor(text, state);
            if (reply) {
              const response = await fetchImpl('https://graph.facebook.com/' + env.META_GRAPH_VERSION + '/' + env.WHATSAPP_PHONE_NUMBER_ID + '/messages', {
                method:'POST', signal:AbortSignal.timeout(8000), headers:{Authorization:'Bearer ' + env.WHATSAPP_ACCESS_TOKEN, 'Content-Type':'application/json'},
                body:JSON.stringify({messaging_product:'whatsapp', to:message.from, type:'text', text:{body:reply.text}})
              });
              if (!response.ok) throw new Error('WhatsApp unavailable');
              const stateValue = JSON.stringify({mode:reply.mode, stage:reply.stage, started:true, updatedAt:new Date().toISOString()});
              if (reply.mode === 'human' || reply.mode === 'stopped') await store.command('SET', key, stateValue);
              else await store.command('SET', key, stateValue, 'EX', 86400);
              if (reply.mode === 'human') {
                await store.command('SET', 'wa:handoff:' + message.from, JSON.stringify({phone:message.from, requestedAt:new Date().toISOString()}), 'EX', 2592000);
                await store.command('ZADD', 'wa:handoffs', Date.now(), message.from);
              }
            }
            await store.command('SET', lock, 'done', 'EX', 604800);
          } catch (error) { await store.command('DEL', lock); throw error; }
        }
      }
      return send(200, 'OK');
    } catch { return send(503, 'Temporary failure'); }
  };
}

export default createWhatsAppHandler();
