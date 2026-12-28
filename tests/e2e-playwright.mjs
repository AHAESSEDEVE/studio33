import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { startPanelServer } from '../src/server/index.ts';
import { DATA_DIR, findChromeExecutable, PROJECT_ROOT } from '../src/core/paths.ts';
import { closeSingletonDb } from '../src/core/db.ts';

if (resolve(DATA_DIR) === resolve(join(PROJECT_ROOT, 'dados')) && process.env.ESTUDIO_ALLOW_LIVE_E2E !== '1') {
  throw new Error('Recusado: execute o E2E via `npm run test:e2e` para isolar dados/ e não poluir o banco real.');
}

const chrome = findChromeExecutable();
const executablePath = chrome.chrome || chrome.headlessShell;
if (!executablePath) throw new Error('Chromium local não encontrado para teste Playwright.');

const port = 4329;
const srv = await startPanelServer(port, { autoRefreshVirais: false });
const pwTmp = process.platform !== 'win32' && tmpdir().length > 40 ? '/tmp' : tmpdir();
const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'], env: { ...process.env, TMPDIR: pwTmp, TEMP: pwTmp, TMP: pwTmp } });

try {
  const page = await browser.newPage({ viewport: { width: 1320, height: 900 } });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

  await page.goto(srv.url, { waitUntil: 'networkidle' });
  await page.waitForSelector('h1');
  assert.match((await page.textContent('h1')) || '', /Estúdio/);

  // 1. Verificar home Estúdio (1 Clique) + arquétipos + teste rápido de copy
  assert.match((await page.textContent('body')) || '', /Criar vídeo completo em 1 clique/);
  assert.match((await page.textContent('body')) || '', /Choque & Payoff/);
  await page.fill('input.composer-input', 'Desconto de 20% aumenta vendas ou reduz o lucro?');
  await page.getByRole('button', { name: 'Testar só Copy & Títulos' }).click();
  await page.waitForSelector('.toast');
  assert.match((await page.textContent('.toast')) || '', /\d+\/100:/);

  // 2. Episódios & Copy + filtros + aba Copy & Capas + gerar 6 opções de copy
  await page.getByRole('button', { name: /Episódios & Copy/ }).click();
  await page.waitForSelector('select[aria-label="Episódios"]');
  await page.selectOption('select[aria-label="Episódios"]', 'negocios');
  await page.waitForTimeout(150);
  await page.selectOption('select[aria-label="Episódios"]', 'todos');
  const copyTabBtn = page.getByRole('button', { name: 'Copy & Capas' });
  if (await copyTabBtn.count() > 0) {
    await copyTabBtn.click();
    await page.getByRole('button', { name: 'Gerar 6 opções de copy' }).click();
    await page.waitForSelector('.title-opt');
  } else {
    assert.match((await page.textContent('body')) || '', /Nenhum episódio|Estúdio/);
  }

  // 3. Ideias & Perfis (8 perfis + 16 referências + gerar 5 ideias)
  await page.getByRole('button', { name: 'Ideias & Perfis' }).click();
  assert.match((await page.textContent('body')) || '', /8 · 16/);
  await page.getByRole('button', { name: 'Gerar 5 ideias' }).click();
  await page.waitForSelector('.toast');

  // 4. Fluxo de publicação / autorização / revogação / agendamento simulado
  await page.getByRole('button', { name: 'Publicação & Lote' }).click();
  await page.getByRole('button', { name: 'Conectar canal simulado' }).click();
  await page.waitForSelector('.toast');

  const optsCount = await page.locator('select[aria-label="Episódios"] option').count();
  if (optsCount > 0) {
    // Sem consentimento -> deve bloquear
    await page.getByRole('button', { name: 'Autorizar lote (simulado)' }).click();
    await page.waitForSelector('.toast.err');

    // Com consentimento e agendamento futuro
    await page.fill('input[placeholder="2027-01-15T21:00:00Z"]', '2027-06-01T21:00:00Z');
    await page.locator('label.switch').last().click();
    await page.getByRole('button', { name: 'Autorizar lote (simulado)' }).click();
    await page.waitForSelector('.toast');

    const revBtn = page.getByRole('button', { name: 'Revogar' }).first();
    if (await revBtn.isVisible()) {
      await revBtn.click();
      await page.waitForTimeout(300);
    }

    await page.getByRole('button', { name: 'Autorizar lote (simulado)' }).click();
    await page.waitForTimeout(300);
    const execBtn = page.getByRole('button', { name: 'Executar fila' }).first();
    if (await execBtn.isVisible()) {
      await execBtn.click();
      await page.waitForTimeout(400);
    }
    assert.match((await page.textContent('body')) || '', /agendado|privado|Aprovação|Revogado/i);
  }

  // 5. Custos & Métricas -> RPM = 0
  await page.getByRole('button', { name: 'Custos & Métricas' }).click();
  await page.getByRole('button', { name: 'Calcular cenário' }).click();
  await page.waitForSelector('text=inalcançável');
  assert.match((await page.textContent('body')) || '', /inalcançável/i);

  // 6. Vozes & Config + Chaves & Contas (acesso direto na sidebar) + Marca d'água fixa não editável
  await page.getByRole('button', { name: 'Vozes & Config' }).click();
  await page.waitForSelector('text=Estúdio de Vozes');
  assert.match((await page.textContent('body')) || '', /Thalita Multilingual/);
  await page.getByRole('button', { name: /Chaves & Contas/ }).first().click();
  assert.match((await page.textContent('body')) || '', /1\. Open33\.tech API/);
  assert.match((await page.textContent('body')) || '', /ElevenLabs API/);
  const secHdr = await page.evaluate(async () => {
    const r = await fetch('/');
    return { xfo: r.headers.get('x-frame-options'), csp: Boolean(r.headers.get('content-security-policy')) };
  });
  assert.equal(secHdr.xfo, 'DENY');
  assert.equal(secHdr.csp, true);
  assert.match((await page.textContent('body')) || '', /Cartesia Sonic/);
  assert.match((await page.textContent('body')) || '', /OpenAI TTS/);
  assert.match((await page.textContent('body')) || '', /Fish Audio/);
  assert.match((await page.textContent('body')) || '', /Gemini API/);
  assert.match((await page.textContent('body')) || '', /Conexão Real YouTube/);
  assert.match((await page.textContent('body')) || '', /TikTok — Content Posting API/);
  assert.match((await page.textContent('body')) || '', /Instagram Reels — Graph API/);
  // Confirmar marca d'água fixa sem inputs editáveis em Marca & Sistema
  await page.getByRole('button', { name: /Marca & Sistema/ }).click();
  assert.match((await page.textContent('body')) || '', /Marca d’água oficial \(fixa\)/);
  assert.equal(await page.locator('input[value="open33.tech"]').count(), 0);
  // Zero label "SSD" na interface global + troca real de idiomas (EN, ZH-CN, PT-PT, ES, PT-BR)
  assert.equal(/\bSSD\b/i.test((await page.textContent('body')) || ''), false, 'Não deve exibir rótulo SSD na UI global');
  const langSel = page.locator('select.lang-select');
  await langSel.selectOption('en');
  await page.waitForSelector('text=Keys & Accounts');
  assert.match((await page.textContent('body')) || '', /Free space|Brand & System/);
  assert.equal(/\bSSD\b/i.test((await page.textContent('body')) || ''), false);
  await langSel.selectOption('zh-CN');
  await page.waitForSelector('text=密钥与账号');
  await langSel.selectOption('pt-PT');
  await page.waitForSelector('text=Guardar configurações');
  await langSel.selectOption('es');
  await page.waitForSelector('text=Claves & Cuentas');
  await langSel.selectOption('fr');
  await page.waitForSelector('text=Clés & Comptes');
  await langSel.selectOption('de');
  await page.waitForSelector('text=Schlüssel & Konten');
  await langSel.selectOption('ja');
  await page.waitForSelector('text=APIキー・連携');
  await langSel.selectOption('ko');
  await page.waitForSelector('text=API 키 & 계정');
  await langSel.selectOption('hi');
  await page.waitForSelector('text=API की व अकाउंट');
  await langSel.selectOption('it');
  await page.waitForSelector('text=Chiavi & Account');
  await langSel.selectOption('ar');
  await page.waitForSelector('text=المفاتيح والحسابات');
  assert.equal(await page.evaluate(() => document.documentElement.dir), 'rtl');
  await langSel.selectOption('pt-BR');
  await page.waitForSelector('text=Chaves & Contas');
  assert.equal(await page.evaluate(() => document.documentElement.dir), 'ltr');

  // 6b. Cinema & Agentes (DOP 40 presets, Storyboard Planner, Agent Code Studio sandbox, MCP & API v1, Webhooks)
  await page.getByRole('button', { name: /Cinema & Agentes/ }).click();
  await page.waitForSelector('text=40 DOP');
  assert.match((await page.textContent('body')) || '', /Higgsfield Cloud API/);
  assert.match((await page.textContent('body')) || '', /Multi-Shot Storyboard Planner/);
  await page.getByRole('button', { name: /Plan Storyboard/ }).click();
  await page.waitForSelector('text=Export .fcpxml');
  await page.getByRole('button', { name: /Agent Code Studio/ }).click();
  await page.getByRole('button', { name: /Programar nova cena/ }).click();
  await page.waitForSelector('text=PASS •');
  await page.getByRole('button', { name: /MCP & API v1/ }).click();
  assert.match((await page.textContent('body')) || '', /mcpServers/);
  assert.match((await page.textContent('body')) || '', /Outbound Webhooks/);
  const apiHealth = await page.evaluate(async () => (await fetch('/api/v1/health')).json());
  assert.equal(apiHealth.ok, true);
  assert.equal(apiHealth.counts.presets, 40);
  const whUnauth = await page.evaluate(async () => (await fetch('/api/v1/webhooks')).status);
  assert.equal(whUnauth, 403);
  const openApi = await page.evaluate(async () => (await fetch('/api/v1/openapi.json')).json());
  assert.equal(openApi.openapi, '3.1.0');
  const unauthV1 = await page.evaluate(async () => (await fetch('/api/v1/cinema/status')).status);
  assert.equal(unauthV1, 401);
  const socialSt = await page.evaluate(async () => (await fetch('/api/social/status')).json());
  assert.equal(typeof socialSt.tiktok.configured, 'boolean');
  assert.equal(typeof socialSt.instagram.configured, 'boolean');
  assert.equal('accessToken' in socialSt.tiktok, false);
  assert.equal('accessToken' in socialSt.instagram, false);
  const aiStatus = await page.evaluate(async () => (await fetch('/api/ai/status')).json());
  assert.equal(typeof aiStatus.configured, 'boolean');
  assert.equal('apiKey' in aiStatus, false);
  const ytStatus = await page.evaluate(async () => (await fetch('/api/youtube/oauth/status')).json());
  assert.equal(typeof ytStatus.ready, 'boolean');
  assert.equal('clientSecret' in ytStatus, false);
  const sysd = await page.evaluate(async () => (await fetch('/api/agendador/systemd')).json());
  assert.match(sysd.service || '', /--produzir/);
  const rangeOk = await page.evaluate(async () => {
    const r = await fetch('/media/loja-001/master.mp4', { method: 'HEAD' });
    return { status: r.status, acceptRanges: r.headers.get('accept-ranges') };
  });
  if (rangeOk.status === 200) {
    assert.equal(rangeOk.acceptRanges, 'bytes');
  }

  // 7. Bloqueio CSRF (403) no endpoint de 1 clique e de copywriting
  const csrfStatuses = await page.evaluate(async () => {
    const r1 = await fetch('/api/ideias', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const r2 = await fetch('/api/publicar/um-clique', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    return [r1.status, r2.status];
  });
  assert.deepEqual(csrfStatuses, [403, 403]);

  // 8. Bloqueio de canal de referência no 1-clique (via UI? via CSRF fetch usando token da meta tag)
  const refBlocked = await page.evaluate(async () => {
    const token = document.querySelector('meta[name="estudio-csrf"]')?.getAttribute('content') || '';
    const r = await fetch('/api/publicar/um-clique', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Estudio-Token': token },
      body: JSON.stringify({ projectId: 'loja-001', canalDestinoId: 'UCfs5Lk030SfLc4ulcSO5EKQ', consentimentoExpresso: true }),
    });
    return r.status;
  });
  assert.equal(refBlocked, 403);

  const allowExpected404 = rangeOk.status === 404;
  assert.equal(consoleErrors.filter((e) => !e.includes('400') && !e.includes('401') && !e.includes('403') && !(allowExpected404 && e.includes('404'))).length, 0, `Erros no console: ${consoleErrors.join('; ')}`);
  console.log('Playwright E2E OK: estúdio 1-clique/cinema-33/agent-studio/mcp-api-v1/i18n/CSRF/ref-block verificados.');
} finally {
  await browser.close();
  await srv.close();
  closeSingletonDb();
}
