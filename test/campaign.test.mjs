import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCampaign, createCampaignHandler} from '../whatsapp-campaign.mjs';
import {replyFor} from '../whatsapp-bot.mjs';

const lead = {phone:'11999991234', consent:true, optInAt:'2025-01-01T12:00:00Z', optInSource:'registro_teste'};
test('campanha exige autorização, limita lote e remove duplicidade', () => {
  assert.equal(validateCampaign({campaignId:'demo', leads:[lead]}).leads[0].phone,'5511999991234');
  assert.ok(validateCampaign({campaignId:'demo', leads:[{...lead,consent:false}]}).error);
  assert.ok(validateCampaign({campaignId:'demo', leads:[lead,lead]}).error);
  assert.ok(validateCampaign({campaignId:'demo', leads:Array(21).fill(lead)}).error);
  assert.ok(validateCampaign({campaignId:'../demo', leads:[lead]}).error);
  assert.equal(replyFor('não tenho interesse').mode,'stopped');
});
test('prévia autenticada não dispara mensagens', async () => {
  let result; let sent = 0;
  const handler = createCampaignHandler({env:{WHATSAPP_CAMPAIGN_TOKEN:'secret'}, fetchImpl:async () => {sent++;}});
  const res = {setHeader(){}, end(body){result = JSON.parse(body);}};
  await handler({method:'POST', headers:{authorization:'Bearer secret','content-type':'application/json'}, body:{campaignId:'demo',leads:[lead]}},res);
  assert.equal(res.statusCode,200);
  assert.equal(result.mode,'preview');
  assert.equal(sent,0);
});
