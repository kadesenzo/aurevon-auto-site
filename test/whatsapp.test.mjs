import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import http from 'node:http';
import {normalizePhone, validSignature, replyFor, createWhatsAppHandler, botReady} from '../whatsapp-bot.mjs';

const env = {WHATSAPP_BUSINESS_NUMBER:'5511999999999', WHATSAPP_PHONE_NUMBER_ID:'123',
  META_GRAPH_VERSION:'v23.0', WHATSAPP_ACCESS_TOKEN:'test', META_APP_SECRET:'secret',
  WHATSAPP_VERIFY_TOKEN:'verify', UPSTASH_REDIS_REST_URL:'https://example.com', UPSTASH_REDIS_REST_TOKEN:'test'};
test('assinatura, telefone e respostas respeitam encerramento e atendimento humano', () => {
  const raw = Buffer.from('hello');
  const sig = 'sha256=' + createHmac('sha256','secret').update(raw).digest('hex');
  assert.equal(validSignature(raw,sig,'secret'),true);
  assert.equal(validSignature(Buffer.from('alterado'),sig,'secret'),false);
  assert.equal(normalizePhone('(11) 99999-1234'),'5511999991234');
  assert.equal(replyFor('quero agendar').mode,'human');
  assert.equal(replyFor('parar').mode,'stopped');
  assert.equal(replyFor('oi',{mode:'human'}),null);
  assert.equal(replyFor('oi',{mode:'stopped'}),null);
  assert.equal(replyFor('iniciar',{mode:'stopped'}).mode,'active');
  assert.equal(botReady({}),false);
});
test('webhook verifica desafio, assinatura e evita responder duas vezes', async () => {
  const values = new Map(); const sent = [];
  const store = {ready:true, async command(op,key,value,...args) {
    if (op === 'GET') return values.get(key) ?? null;
    if (op === 'SET') {
      if (args.includes('NX') && values.has(key)) return null;
      values.set(key,value); return 'OK';
    }
    if (op === 'DEL') return values.delete(key);
    if (op === 'ZADD') return 1;
    throw new Error(op);
  }};
  const server = http.createServer(createWhatsAppHandler({env,store,fetchImpl:async (_,options) => {
    sent.push(JSON.parse(options.body)); return {ok:true};
  }}));
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    assert.equal(await (await fetch(base + '/?hub.mode=subscribe&hub.verify_token=verify&hub.challenge=1234')).text(),'1234');
    const body = JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{value:{metadata:{phone_number_id:'123'},messages:[{id:'msg1',from:'5511999991234',text:{body:'Olá, solicitei uma demonstração do AUREVON Auto'}}]}}]}]});
    const signature = 'sha256=' + createHmac('sha256','secret').update(body).digest('hex');
    const post = sig => fetch(base,{method:'POST',headers:{'x-hub-signature-256':sig},body});
    assert.equal((await post('sha256=bad')).status,403);
    assert.equal((await post(signature)).status,200);
    assert.equal((await post(signature)).status,200);
    assert.equal(sent.length,1);
    assert.equal(sent[0].to,'5511999991234');
    const personal = body.replace('msg1','msg2').replace('5511999991234','5511988881234').replace('Olá, solicitei uma demonstração do AUREVON Auto','Oi, tudo bem?');
    const personalSig = 'sha256=' + createHmac('sha256','secret').update(personal).digest('hex');
    assert.equal((await fetch(base,{method:'POST',headers:{'x-hub-signature-256':personalSig},body:personal})).status,200);
    assert.equal(sent.length,1);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
