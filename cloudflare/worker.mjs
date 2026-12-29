import {Buffer} from 'node:buffer';
import {createWhatsAppHandler} from '../whatsapp-bot.mjs';
import {createCampaignHandler} from '../whatsapp-campaign.mjs';
import {createHandoffHandler} from '../whatsapp-handoffs.mjs';

// Adapt Fetch API requests to the existing Node-style handlers.
export async function handleWorkerRequest(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  if (url.pathname === '/health' && request.method === 'GET') {
    try {
      await env.WA_DB.prepare('SELECT 1 FROM wa_kv LIMIT 1').all();
      return Response.json({ok:true});
    } catch {
      return Response.json({ok:false}, {status:503});
    }
  }
  const factory = url.pathname === '/api/whatsapp' ? createWhatsAppHandler :
    url.pathname === '/api/whatsapp-campaign' ? createCampaignHandler :
    url.pathname === '/api/whatsapp-handoffs' ? createHandoffHandler : null;
  if (!factory) return new Response('Not found', {status:404});

  const req = {
    url:url.pathname + url.search,
    method:request.method,
    headers:Object.fromEntries(request.headers),
    async *[Symbol.asyncIterator]() {
      if (!request.body) return;
      const reader = request.body.getReader();
      try {
        while (true) {
          const {done, value} = await reader.read();
          if (done) break;
          yield Buffer.from(value);
        }
      } finally { await reader.cancel().catch(() => {}); }
    }
  };
  let status = 200, body = '';
  const headers = new Headers();
  const res = {
    get statusCode() { return status; },
    set statusCode(value) { status = value; },
    setHeader(name, value) { headers.set(name, value); },
    end(value = '') { body = value; }
  };
  await factory({env, fetchImpl, maxBatch:4})(req, res);
  return new Response(body, {status, headers});
}

export default {fetch(request, env) { return handleWorkerRequest(request, env); }};
