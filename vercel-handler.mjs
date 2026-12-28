import path from 'node:path';
import {loadConfig, validateLead} from './local-server.mjs';
import {botReady, createStore, normalizePhone} from './whatsapp-bot.mjs';

export function createVercelHandler(options = {}) {
  const attempts = new Map();
  const configPath = options.configPath || path.join(process.cwd(), 'commercial.json');
  const fetchImpl = options.fetchImpl || fetch;
  return async function handler(req, res) {
    const json = (status, data) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.end(JSON.stringify(data));
    };
    try {
      const url = new URL(req.url, 'http://localhost');
      const route = url.searchParams.get('route') || url.pathname.split('/').pop();
      if (route === 'config') {
        if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, {error:'Método não permitido.'});
        return json(200, await loadConfig(configPath));
      }
      if (route !== 'leads') return json(404, {error:'Rota não encontrada.'});
      if (req.method !== 'POST') return json(405, {error:'Método não permitido.'});
      const origin = req.headers.origin;
      const allowed = [process.env.SITE_ORIGIN, 'https://' + req.headers.host].filter(Boolean).map(value => {
        try { return new URL(value).origin; } catch { return ''; }
      });
      if ((origin && !allowed.includes(origin)) || req.headers['sec-fetch-site'] === 'cross-site') {
        return json(403, {error:'Origem não permitida.'});
      }
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
        return json(415, {error:'Formato inválido.'});
      }
      if (Number(req.headers['content-length'] || 0) > 16384) return json(413, {error:'Solicitação muito grande.'});
      const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
      const now = Date.now();
      for (const [key, entry] of attempts) if (now - entry.start > 900000) attempts.delete(key);
      const entry = attempts.get(ip) || {start:now, count:0};
      if (++entry.count > 20) return json(429, {error:'Muitas tentativas. Tente novamente mais tarde.'});
      attempts.set(ip, entry);
      let body = req.body;
      if (body === undefined) {
        const chunks = []; let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 16384) return json(413, {error:'Solicitação muito grande.'});
          chunks.push(chunk);
        }
        try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch { return json(400, {error:'Dados inválidos.'}); }
      } else if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch { return json(400, {error:'Dados inválidos.'}); }
      }
      if (Buffer.byteLength(JSON.stringify(body)) > 16384) return json(413, {error:'Solicitação muito grande.'});
      const result = validateLead(body);
      if (result.error) return json(400, result);
      const env = options.env || process.env;
      if (botReady(env)) {
        const phone = normalizePhone(result.lead.whatsapp);
        const store = options.store || createStore(env, fetchImpl);
        await store.command('SET', 'wa:lead:' + phone, JSON.stringify({...result.lead, createdAt:new Date().toISOString()}), 'EX', 2592000);
        const chatUrl = 'https://wa.me/' + env.WHATSAPP_BUSINESS_NUMBER + '?text=' + encodeURIComponent('Olá! Solicitei uma demonstração do AUREVON Auto.');
        return json(201, {ok:true, chatUrl});
      }
      const webhook = options.webhook || process.env.LEADS_WEBHOOK_URL;
      let destination;
      try { destination = new URL(webhook); } catch { return json(503, {error:'O atendimento comercial ainda está sendo configurado.'}); }
      if (destination.protocol !== 'https:' || destination.username || destination.password) {
        return json(503, {error:'O atendimento comercial ainda está sendo configurado.'});
      }
      const token = process.env.LEADS_WEBHOOK_TOKEN;
      const response = await fetchImpl(destination, {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
        headers:{'Content-Type':'application/json', ...(token ? {Authorization:'Bearer ' + token} : {})},
        body:JSON.stringify({...result.lead, createdAt:new Date().toISOString()})
      });
      if (!response.ok) return json(502, {error:'Não foi possível registrar a solicitação. Tente novamente.'});
      return json(201, {ok:true});
    } catch {
      return json(500, {error:'Não foi possível concluir a solicitação. Tente novamente.'});
    }
  };
}
export default createVercelHandler();
