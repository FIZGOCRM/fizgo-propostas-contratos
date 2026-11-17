import assert from 'node:assert/strict';
import { freshState } from '../js/store.js';
import {
  newReceipt,
  nextReceiptNumber,
  receiptErrors,
  issueReceipt,
  cancelReceipt,
  duplicateReceipt,
} from '../js/receipts.js';
import {
  brandingProfile,
  neutralBrandingProfile,
  parseBrandingProfile,
  applyBrandingProfile,
  initBranding,
  formBranding,
  formBrandHTML,
  safeLogoSource,
  contrastInk,
} from '../js/branding.js';
import { documentLogo } from '../js/logo.js';
import { receiptBlocks } from '../js/render-recibo.js';
import { today } from '../js/util.js';

const st = freshState();
st.settings.empresa = {
  ...st.settings.empresa,
  nomeFantasia: 'Agência Exemplo',
  razaoSocial: 'AGÊNCIA EXEMPLO LTDA',
  cnpj: '12.345.678/0001-90',
  representante: 'Pessoa responsável',
};
st.clientes.push({ id: 'cli', nome: 'Pagador de teste', documento: '123.456.789-00' });
st.contratos.push({
  id: 'ct',
  numero: 'CT-QA',
  clienteId: 'cli',
  opcao: {
    nome: 'Plano',
    itens: [{ qtd: 1, preco: 1500, cobranca: 'mensal' }],
    pontualidade: false,
  },
  params: {},
});
const r = newReceipt(st, { contratoId: 'ct' });
st.recibos.push(r);
assert.equal(r.valor, 1500);
assert.equal(r.pagador.nome, 'Pagador de teste');
assert.equal(receiptErrors(r, st.settings).length, 0);
assert.throws(() => issueReceipt(r, st.settings, false), /recebido/);
assert.throws(() => issueReceipt({ ...r, valor: 0.001 }, st.settings, true), /0,01/);
assert.throws(() => issueReceipt({ ...r, valor: Infinity }, st.settings, true), /valor/);
assert.throws(() => issueReceipt({ ...r, valor: 1.005 }, st.settings, true), /casas decimais/);
assert.throws(() => issueReceipt({ ...r, dataPagamento: '2030-02-30' }, st.settings, true), /data/);
const logo = 'data:image/png;base64,AAAA';
initBranding(st.settings).logos.recibos.claro = logo;
issueReceipt(r, st.settings, true);
assert.equal(r.status, 'Emitido');
assert.equal(r.historico.length, 1);
const snapshot = structuredClone(r.emissao);
st.settings.empresa.razaoSocial = 'OUTRA EMPRESA';
st.settings.personalizacao.logos.recibos.claro = 'data:image/png;base64,BBBB';
st.settings.recibos.texto = 'Outro modelo';
assert.deepEqual(r.emissao, snapshot);
assert(receiptBlocks(r, r.emissao).some((b) => b.html.includes('AGÊNCIA EXEMPLO LTDA')));
assert(documentLogo(r.emissao, { area: 'recibos', variant: 'escuro' }).includes(logo));
assert.throws(() => issueReceipt(r, st.settings, true), /rascunhos/);
assert.throws(() => cancelReceipt(r, ''), /motivo/);
cancelReceipt(r, 'Correção do identificador');
assert.equal(r.status, 'Cancelado');
assert.equal(r.historico.length, 2);
const copy = duplicateReceipt(r, st);
assert.equal(copy.status, 'Rascunho');
assert.equal(copy.valor, 1500);
assert.notEqual(copy.numero, r.numero);
assert(!copy.emissao);
assert(!copy.emitidoEm);
assert.equal(copy.dataPagamento, today());
assert.equal(
  nextReceiptNumber(
    [{ numero: 'REC-2026-0009', status: 'Cancelado' }, { numero: 'REC-2025-0099' }],
    'REC',
    '2026-01-01',
  ),
  'REC-2026-0010',
);
assert.equal(nextReceiptNumber([], 'R[EC', '2026-01-01'), 'REC-2026-0001');

assert.equal(safeLogoSource('javascript:alert(1)'), '');
assert.equal(safeLogoSource('data:text/html;base64,AAAA'), '');
assert.equal(safeLogoSource(logo + '" onerror="bad'), '');
assert(!documentLogo(st.settings).includes('aria-label="Fizgo Digital"'));
st.settings.empresa.nomeFantasia = '<img onerror=bad>';
assert(!documentLogo(st.settings).includes('<img onerror'));
st.settings.empresa.nomeFantasia = 'Agência Exemplo';
const b = initBranding(st.settings);
b.formulario.textoConclusao = 'Recebido por {empresa}.';
b.logos.formularios.escuro = logo;
b.temas.formularios.cor = '#3366FF';
const brand = formBranding(st.settings);
assert.equal(brand.logo, logo);
assert.equal(brand.textoConclusao, 'Recebido por Agência Exemplo.');
assert(formBrandHTML(brand).includes('alt="Agência Exemplo"'));
assert.equal(contrastInk('#FFFFFF'), '#101510');
assert.equal(contrastInk('#000000'), '#FFFFFF');
st.settings.autentique.token = 'credencial-que-nao-pode-sair';
st.onboardings.push({
  id: 'privado',
  entrada: { token: 'privado', secret: 'privado', respostas: { nome: 'Pessoa real' } },
});
const profile = brandingProfile(st),
  serialized = JSON.stringify(profile);
assert(!serialized.includes('credencial-que-nao-pode-sair'));
assert(!serialized.includes('Pessoa real'));
assert(!('recibos' in profile));
assert(!('contratos' in profile));
const neutral = neutralBrandingProfile(st);
assert.equal(neutral.settings.empresa.cnpj, '');
assert.equal(neutral.settings.empresa.nomeFantasia, 'Sua empresa');
assert.deepEqual(neutral.settings.portfolio.numeros, []);
assert.deepEqual(neutral.settings.onboardingEntrada, {});
assert.equal(freshState().clientes.length, 0);
assert.equal(freshState().colaboradores.length, 0);
assert.equal(freshState().versao, 19);
const parsed = parseBrandingProfile(serialized),
  before = structuredClone(st.recibos),
  contracts = structuredClone(st.contratos);
applyBrandingProfile(st, parsed);
assert.deepEqual(st.recibos, before);
assert.deepEqual(st.contratos, contracts);
assert.equal(st.settings.autentique.token, 'credencial-que-nao-pode-sair');
assert.throws(
  () =>
    parseBrandingProfile(
      '{"formato":"personalizacao-comercial","versao":1,"settings":{"empresa":{},"personalizacao":{"__proto__":{"poluido":true}}}}',
    ),
  /não pertencem/,
);
assert.equal({}.poluido, undefined);
assert(
  !receiptBlocks(
    { ...r, pagador: { nome: '<script>', documento: 'x' }, observacoes: '<img onerror=bad>' },
    r.emissao,
  ).some((b) => b.html.includes('<script>') || b.html.includes('<img onerror')),
);
console.log(
  'Recibos: confirmação, valores, datas, snapshots, cancelamento e numeração. Marca: logos, exportação privada e importação preservada: OK',
);
