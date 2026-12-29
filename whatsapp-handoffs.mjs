import {createHash, timingSafeEqual} from 'node:crypto';
import {createStore} from './whatsapp-bot.mjs';

export function createHandoffHandler({env = process.env, fetchImpl = fetch, store = createStore(env, fetchImpl)} = {}) {
  const digest = value => createHash('sha256').update(value).digest();
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const send = (status, body) => { res.statusCode = status; res.end(JSON.stringify(body)); };
    const secret = env.WHATSAPP_HANDOFF_TOKEN;
    if (!secret || !timingSafeEqual(digest(String(req.headers.authorization || '')), digest('Bearer ' + secret))) return send(401, {error:'Não autorizado.'});
    if (!store.ready) return send(503, {error:'Armazenamento não configurado.'});
    try {
      if (req.method === 'GET') {
        const phones = await store.command('ZREVRANGE', 'wa:handoffs', 0, 99);
        const requests = [];
        for (const phone of phones || []) {
          const [handoff, lead, session] = await Promise.all([store.command('GET', 'wa:handoff:' + phone), store.command('GET', 'wa:lead:' + phone), store.command('GET', 'wa:session:' + phone)]);
          if (handoff && session && JSON.parse(session).mode === 'human') requests.push({...JSON.parse(handoff), lead:lead ? JSON.parse(lead) : null});
        }
        return send(200, {requests});
      }
      if (req.method === 'POST') {
        const phone = new URL(req.url, 'http://localhost').searchParams.get('phone');
        if (!/^\d{10,15}$/.test(phone || '')) return send(400, {error:'Telefone inválido.'});
        await store.command('DEL', 'wa:handoff:' + phone);
        await store.command('ZREM', 'wa:handoffs', phone);
        await store.command('SET', 'wa:session:' + phone, JSON.stringify({mode:'active', started:true}), 'EX', 2592000);
        return send(200, {ok:true});
      }
      return send(405, {error:'Método não permitido.'});
    } catch { return send(503, {error:'Falha temporária.'}); }
  };
}
