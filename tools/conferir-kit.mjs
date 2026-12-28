// Verifica os insumos do projeto. Não instala, transmite nem modifica arquivos.
import {existsSync, readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const fileUrl = path => new URL('../' + path, import.meta.url);
const read = path => readFileSync(fileUrl(path), 'utf8');
const json = path => JSON.parse(read(path));
const cfg = json('config/padrao.json');
const perfis = json('config/perfis.json');
const canais = json('config/canais.json');
const filme = json('exemplos/loja-001.json');
// PROMPT_ANTIGRAVITY.md e .agents/ são locais (no .gitignore) e podem não existir em clones CI.
const prompt = existsSync(fileUrl('PROMPT_ANTIGRAVITY.md')) ? read('PROMPT_ANTIGRAVITY.md') : null;
const ids = new Set(canais.map(c => c.id));
const urls = new Set(canais.map(c => c.url));
const perfisIds = new Set(perfis.map(p => p.id));

assert.equal(perfis.length, 8);
assert.equal(perfisIds.size, 8);
assert.equal(canais.length, 16);
assert.equal(ids.size, 16);
assert.equal(urls.size, 16);
assert.deepEqual(new Set(cfg.enabled_profiles), perfisIds);
assert(perfisIds.has(cfg.first_profile) && perfisIds.has(cfg.main_profile));
assert.equal(cfg.mode, 'dry_run', 'Execute o verificador sobre a configuração inicial de demonstração.');
assert.equal(cfg.privacy, 'private');
assert.equal(cfg.paid_budget_brl, 0);
assert.equal(cfg.network_media_import, false);
assert.equal(cfg.allow_external_ai, false);
assert.equal(cfg.auto_publish, false);
assert.equal(Object.keys(cfg.routes).length, 0);
for (const c of canais) {
  assert.match(c.url, /^https:\/\/www\.youtube\.com\/channel\/UC[A-Za-z0-9_-]{22}$/);
  if (prompt !== null) assert(prompt.includes(c.url));
  assert(c.canal_destino === false && c.download === false);
}
for (const p of perfis) {
  assert.equal(new Set(p.pautas).size, 3);
  assert(p.referencias.every(id => ids.has(id)));
  assert(p.estrutura && p.direcao && p.regra && (prompt === null || prompt.includes(p.nome)));
}
assert.equal(new Set(perfis.flatMap(p => p.pautas)).size,24);
assert.deepEqual(new Set(perfis.flatMap(p => p.referencias)),ids);
assert.equal(filme.publicavel,false);
assert.equal(filme.perfil,cfg.first_profile);
assert.equal(filme.cenas.length,7);
let pos = 0;
for (const cena of filme.cenas) {
  const [ini,fim] = cena.janela.split('–').map(Number);
  assert(ini === pos && fim > ini && cena.locucao && cena.visual);
  pos = fim;
}
assert.equal(pos,filme.duracao_alvo_segundos);
const custos = filme.custos_centavos;
const total = Object.values(custos).reduce((a,b)=>a+b,0);
const receita = filme.unidades * filme.preco_centavos;
const antesAds = receita-total+custos.anuncios;
const saldo = receita-total;
assert.deepEqual(filme.checagem,{receita_centavos:receita,antes_anuncios_centavos:antesAds,resultado_centavos:saldo,limite_anuncios_pedido_centavos:antesAds/filme.unidades});
assert.equal(saldo,-11000);
for (const s of ['LEIA-ME.md','AGENTS.md','.agents/skills/estudio-video/SKILL.md']) {
  if (existsSync(fileUrl(s))) assert(read(s).includes('PROMPT_ANTIGRAVITY.md'));
}
console.log(`Kit validado${prompt === null ? ' (modo CI sem arquivos locais)' : ''}. 8 perfis, 24 pautas, 16 referências, piloto de 7 cenas. Saldo da simulação de −R$ 110. Sem uploads ou custos externos.`);
