import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {createVercelHandler} from '../vercel-handler.mjs';

const valid = {nome:'Teste', oficina:'Oficina teste', whatsapp:'11999991234', email:'teste@example.com', cidade:'São Paulo', mensagem:'', consentimento:true};
test('API Vercel valida e encaminha solicitações ao destino configurado', async () => {
  let forwarded;
  const handler = createVercelHandler({
    configPath:path.resolve('commercial.json'),
    webhook:'https://example.com/hook',
    fetchImpl:async (url, options) => { forwarded = {url:String(url), body:JSON.parse(options.body)}; return {ok:true}; }
  });
  const server = http.createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    assert.equal((await fetch(base + '/api/index?route=config')).status, 200);
    const post = body => fetch(base + '/api/index?route=leads', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
    });
    assert.equal((await post({...valid, consentimento:false})).status, 400);
    assert.equal((await post(valid)).status, 201);
    assert.equal(forwarded.url, 'https://example.com/hook');
    assert.equal(forwarded.body.email, valid.email);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
