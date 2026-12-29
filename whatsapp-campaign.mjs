import {createHash, timingSafeEqual} from 'node:crypto';
import {botReady, createStore, normalizePhone} from './whatsapp-bot.mjs';

const digest = value => createHash('sha256').update(value).digest();
export function validateCampaign(body, now = Date.now()) {
  if (!body || !/^[a-zA-Z0-9_-]{1,64}$/.test(body.campaignId || '') || !Array.isArray(body.leads) || !body.leads.length || body.leads.length > 20) {
    return {error:'Informe campaignId e de 1 a 20 contatos.'};
  }
  const seen = new Set(); const leads = [];
  for (const lead of body.leads) {
    if (!lead || typeof lead.phone !== 'string' || !/^[+\d\s().-]+$/.test(lead.phone)) return {error:'Telefone inválido.'};
    const phone = normalizePhone(lead.phone);
    if (!/^55[1-9]\d{9,11}$/.test(phone) || seen.has(phone)) return {error:'Telefone brasileiro inválido ou repetido.'};
    if (lead.consent !== true || typeof lead.optInSource !== 'string' || !lead.optInSource.trim() || lead.optInSource.length > 120 ||
        typeof lead.optInAt !== 'string' || !Number.isFinite(Date.parse(lead.optInAt)) || Date.parse(lead.optInAt) > now) {
      return {error:'Cada contato precisa de consentimento e registro de origem e data.'};
    }
    seen.add(phone); leads.push({phone, optInAt:lead.optInAt, optInSource:lead.optInSource.trim()});
  }
  return {campaignId:body.campaignId, leads, send:body.send === true};
}

export function createCampaignHandler({env = process.env, fetchImpl = fetch, store = createStore(env, fetchImpl), maxBatch = 20} = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control','no-store'); res.setHeader('Content-Type','application/json; charset=utf-8');
    const respond = (status, data) => { res.statusCode = status; res.end(JSON.stringify(data)); };
    const secret = env.WHATSAPP_CAMPAIGN_TOKEN;
    if (!secret || !timingSafeEqual(digest(String(req.headers.authorization || '')), digest('Bearer ' + secret))) return respond(401, {error:'Não autorizado.'});
    if (req.method !== 'POST') return respond(405, {error:'Método não permitido.'});
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return respond(415, {error:'Use JSON.'});
    if (Number(req.headers['content-length'] || 0) > 32768) return respond(413, {error:'Solicitação muito grande.'});
    let body;
    try {
      body = req.body;
      if (body === undefined) {
        const chunks = []; let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 32768) return respond(413, {error:'Solicitação muito grande.'});
          chunks.push(chunk);
        }
        body = Buffer.concat(chunks).toString('utf8');
      }
      if (typeof body === 'string') body = JSON.parse(body);
      if (Buffer.byteLength(JSON.stringify(body)) > 32768) return respond(413, {error:'Solicitação muito grande.'});
    } catch { return respond(400, {error:'JSON inválido.'}); }
    const campaign = validateCampaign(body);
    if (campaign.error) return respond(400, campaign);
    if (campaign.leads.length > maxBatch) return respond(400, {error:'Divida o lote em até ' + maxBatch + ' contatos.'});
    if (!campaign.send) return respond(200, {mode:'preview', count:campaign.leads.length, campaignId:campaign.campaignId, phones:campaign.leads.map(l => l.phone)});
    if (!botReady(env) || !store.ready || !/^[a-z0-9_]+$/.test(env.WHATSAPP_TEMPLATE_NAME || '')) return respond(503, {error:'Integração ou modelo aprovado não configurado.'});
    const results = new Array(campaign.leads.length); let index = 0;
    async function worker() {
      while (index < campaign.leads.length) {
        const i = index++; const lead = campaign.leads[i]; const phone = lead.phone;
        const key = 'wa:campaign:' + campaign.campaignId + ':' + phone;
        try {
          const session = await store.command('GET', 'wa:session:' + phone);
          if (session && ['stopped','human'].includes(JSON.parse(session).mode)) { results[i] = {phone, status:'paused'}; continue; }
          if (!(await store.command('SET', key, 'processing', 'NX', 'EX', 7776000))) { results[i] = {phone, status:'duplicate'}; continue; }
          if (!(await store.command('SET', 'wa:campaign-cooldown:' + phone, '1', 'NX', 'EX', 86400))) { results[i] = {phone, status:'cooldown'}; continue; }
          await store.command('SET', key, JSON.stringify({status:'processing', optInAt:lead.optInAt, optInSource:lead.optInSource}), 'EX', 7776000);
          const response = await fetchImpl('https://graph.facebook.com/' + env.META_GRAPH_VERSION + '/' + env.WHATSAPP_PHONE_NUMBER_ID + '/messages', {
            method:'POST', signal:AbortSignal.timeout(8000), headers:{Authorization:'Bearer ' + env.WHATSAPP_ACCESS_TOKEN, 'Content-Type':'application/json'},
            body:JSON.stringify({messaging_product:'whatsapp', to:phone, type:'template', template:{name:env.WHATSAPP_TEMPLATE_NAME, language:{code:env.WHATSAPP_TEMPLATE_LANGUAGE || 'pt_BR'}}})
          });
          const status = response.ok ? 'accepted' : 'rejected';
          if (response.ok) await store.command('SET', 'wa:campaign-contact:' + phone, '1', 'EX', 2592000);
          await store.command('SET', key, JSON.stringify({status, optInAt:lead.optInAt, optInSource:lead.optInSource}), 'EX', 7776000);
          results[i] = {phone, status};
        } catch {
          // A timeout may occur after Meta accepted a message. Keep the lock for manual review.
          results[i] = {phone, status:'review_required'};
        }
      }
    }
    await Promise.all(Array.from({length:Math.min(4, campaign.leads.length)}, worker));
    return respond(200, {mode:'send', campaignId:campaign.campaignId, results});
  };
}
export default createCampaignHandler();
