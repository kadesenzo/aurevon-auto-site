import {readFile} from 'node:fs/promises';
import {createInterface} from 'node:readline/promises';
import {stdin, stdout} from 'node:process';
import {validateCampaign} from './whatsapp-campaign.mjs';

const file = process.argv[2];
const send = process.argv.includes('--send');
if (!file || file.startsWith('--')) {
  console.error('Uso: node campaign.mjs leads.json [--send]');
  process.exit(1);
}
try {
  const body = JSON.parse(await readFile(file, 'utf8'));
  const campaign = validateCampaign(body);
  if (campaign.error) throw new Error(campaign.error);
  console.log('Campanha:', campaign.campaignId, '| Contatos:', campaign.leads.length);
  if (!send) {
    console.log('Prévia local concluída. Nenhuma mensagem enviada.');
    process.exit(0);
  }
  const token = process.env.WHATSAPP_CAMPAIGN_TOKEN;
  const origin = process.env.AUREVON_SITE_ORIGIN || 'https://aurevon-auto-site.vercel.app';
  const url = new URL('/api/whatsapp-campaign', origin);
  if (url.protocol !== 'https:' || !token) throw new Error('Configure a origem HTTPS e WHATSAPP_CAMPAIGN_TOKEN.');
  if (!stdin.isTTY) throw new Error('O envio exige confirmação no terminal interativo.');
  const prompt = createInterface({input:stdin, output:stdout});
  let answer;
  try { answer = await prompt.question('Para enviar o modelo aprovado, digite o ID da campanha: '); }
  finally { prompt.close(); }
  if (answer.trim() !== campaign.campaignId) throw new Error('Envio cancelado.');
  const response = await fetch(url, {method:'POST', signal:AbortSignal.timeout(60000), headers:{
    'Content-Type':'application/json', Authorization:'Bearer ' + token
  }, body:JSON.stringify({...body, send:true})});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Falha na solicitação.');
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
