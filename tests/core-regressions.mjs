import assert from 'node:assert/strict';
import {
  num,
  addMonths,
  addDays,
  dataExtenso,
  fmtDate,
  diffDays,
  setPath,
  safeHttpUrl,
} from '../js/util.js';
import { ICON } from '../js/icons.js';
import { onboardingBlocks } from '../js/render-onboarding.js';
import { testarConexao, enviarContrato } from '../js/autentique.js';
import { store, freshState } from '../js/store.js';
import { calcOpcao, calcProjecao } from '../js/calc.js';
import {
  novaProposta,
  gerarContrato,
  novoOnboarding,
  gerarPropostaDaAncoragem,
} from '../js/flow.js';
import { visibleQuestions } from '../js/onboarding-schema.js';
import { answerError, fieldError, intakeProgress } from '../js/intake-data.js';
import { applyRemoteEntry } from '../js/intake-service.js';
import { applyBrandingProfile, parseBrandingProfile } from '../js/branding.js';

assert.equal(num('1e3'), 1000);
assert.equal(num('-2.5e2'), -250);
assert.equal(num('R$ 1.234,50'), 1234.5);
assert.equal(num('1e999'), 0);
assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
assert.equal(addMonths('2024-01-31', 1), '2024-02-29');
assert.equal(addMonths('2024-02-29', 12), '2025-02-28');
assert.equal(addMonths('2026-03-31', -1), '2026-02-28');
assert.equal(fmtDate('2026-02-30'), '—');
assert.equal(addDays('2026-02-30', 10), '');
assert.equal(addMonths('2026-02-30', 1), '');
assert.equal(dataExtenso('2026-02-30'), '—');
assert(Number.isNaN(diffDays('', '2026-01-01')));
assert.throws(() => setPath({}, '__proto__.polluted', true), /inválido/);
assert.equal({}.polluted, undefined);
assert.equal(safeHttpUrl('javascript:alert(1)'), '');
assert.equal(safeHttpUrl('https://user:password@example.test'), '');
assert.equal(safeHttpUrl('https://example.test/video'), 'https://example.test/video');
for (const key of ['message', 'user', 'building', 'briefcase', 'link'])
  assert(ICON[key].includes('<path') || ICON[key].includes('<rect'));
assert.equal(ICON.not_an_icon, '');

const q = {
  id: 'extra',
  label: 'Dados extras',
  type: 'group',
  required: false,
  fields: [{ id: 'nome', label: 'Nome', type: 'text', required: true }],
};
assert.equal(answerError(q, ''), '');
assert.equal(answerError(q, {}), '');
assert(
  answerError({ ...q, required: true, fields: [{ id: 'nome', label: 'Nome', type: 'text' }] }, {}),
);
assert(fieldError({ type: 'email', label: 'Contato' }, 'a@example.test,b@example.test'));
const questions = [
  { id: 'parent', type: 'select', enabled: false, options: ['Sim'] },
  { id: 'child', type: 'select', when: { id: 'parent', equals: 'Sim' }, options: ['Sim'] },
  { id: 'grandchild', type: 'textarea', when: { id: 'child', equals: 'Sim' }, required: true },
];
const staleAnswers = { parent: 'Sim', child: 'Sim', grandchild: 'Não deve aparecer' };
assert.deepEqual(visibleQuestions(questions, staleAnswers), []);
assert.equal(intakeProgress({ perguntas: questions, respostas: staleAnswers }).total, 0);
const session = {
  entrada: {
    perguntas: [{ id: 'visible' }, { id: 'hidden' }, { id: 'reserved', enabled: false }],
    respostas: { visible: 'antigo', hidden: 'privado antigo', reserved: 'Rascunho interno' },
  },
};
applyRemoteEntry(session, {
  questions: [{ id: 'visible' }, { id: 'hidden' }],
  answers: { visible: 'Novo' },
  updated: 10,
});
assert.deepEqual(session.entrada.respostas, { visible: 'Novo', reserved: 'Rascunho interno' });

const oneOff = {
  mensalAtivo: false,
  unicoAtivo: true,
  valorUnicoManual: 1000,
  itens: [],
  parcelamento: { modo: 'avista' },
};
assert.equal(calcOpcao(oneOff, { entradaMaterialPct: 50 }).investimentoInicial, 1000);
const noEntry = calcOpcao(
  { ...oneOff, parcelamento: { modo: 'entrada_saldo' } },
  { entradaMaterialPct: 0 },
);
assert.equal(noEntry.unicoEntrada, 0);
assert.equal(noEntry.unicoSaldo, 1000);
const disabledOneOff = calcOpcao({
  ...oneOff,
  unicoAtivo: false,
  parcelamento: { modo: 'parcelado_mensal', entradaValor: 500, valorParcela: 50 },
});
assert.equal(disabledOneOff.investimentoInicial, 0);
assert.equal(disabledOneOff.valorParcelaUnico, 0);
const divided = { ...oneOff, parcelamento: { modo: 'parcelado_mensal', parcelas: 3 } };
const rounded = calcOpcao(divided);
assert.equal(rounded.ultimaParcelaUnico, 333.34);
assert.equal(
  Math.round((rounded.valorParcelaUnico * 2 + rounded.ultimaParcelaUnico) * 100),
  100000,
);
assert(rounded.notaParcelamento.includes('333,34'));
const invalidPayment = {
  ...oneOff,
  parcelamento: { modo: 'parcelado_mensal', parcelas: 3, valorParcela: 200 },
};
assert(calcOpcao(invalidPayment).erroParcelamento);
await assert.rejects(enviarContrato({ opcao: invalidPayment, params: {} }), /parcelamento/);

store.state = freshState();
store.save = () => {};
store.state.clientes.push({ id: 'client', nome: 'Cliente QA', nomeFantasia: 'Marca QA' });
const proposal = novaProposta('client');
const presentation = novoOnboarding({ tipo: 'apresentacao', propostaId: proposal.id });
assert.equal(presentation.clienteId, 'client');
assert.equal(presentation.nomeCliente, 'Marca QA');
const clearedGoals = {
  ...presentation,
  metas: { meta30d: 'LEGACY_SHOULD_NOT_RETURN', dias30: '' },
};
assert(
  !onboardingBlocks(clearedGoals, store.state).some((block) =>
    block.html.includes('LEGACY_SHOULD_NOT_RETURN'),
  ),
);
const contract = gerarContrato(proposal.id, proposal.opcoes[0].id);
assert.equal(gerarContrato(proposal.id, proposal.opcoes[0].id).id, contract.id);
assert.equal(store.state.contratos.length, 1);
assert.throws(() => gerarContrato('missing', 'option'), /não encontrada/);
store.state.contratos.push({ id: 'orphan', clienteId: '' });
assert.equal(novoOnboarding().contratoId, '');
const fromMeeting = gerarPropostaDaAncoragem({
  id: 'meeting',
  clienteId: 'client',
  ancoragem: { valorAncorado: 1000, cobranca: 'mensal' },
  trafego: { investimentoMensal: 0, taxaConversao: 0, cplEstimado: 20, ticketMedio: 100 },
});
assert.equal(fromMeeting.projecao.verba, 0);
assert.equal(fromMeeting.projecao.conversao, 0);
assert.equal(calcProjecao(fromMeeting.projecao, 1000).receita, 0);
const fromUnknown = gerarPropostaDaAncoragem({
  id: 'unknown',
  ancoragem: { valorAncorado: 1000 },
  trafego: { investimentoMensal: 1000, cplEstimado: '', taxaConversao: '', ticketMedio: 100 },
});
assert.equal(calcProjecao(fromUnknown.projecao, 1000).dadosValidos, false);
const profile = parseBrandingProfile(
  JSON.stringify({
    formato: 'personalizacao-comercial',
    versao: 1,
    settings: { empresa: {}, portfolio: {} },
  }),
);
applyBrandingProfile(store.state, profile);
assert(Array.isArray(store.state.settings.portfolio.cases));
assert(Array.isArray(store.state.settings.portfolio.numeros));
const oldFetch = globalThis.fetch;
try {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ erro: 'Acesso local necessário.' }), { status: 403 });
  await assert.rejects(testarConexao(), /Acesso local necessário/);
  globalThis.fetch = async () => new Response('{}');
  await assert.rejects(testarConexao(), /incompleta/);
} finally {
  globalThis.fetch = oldFetch;
}
console.log(
  'Regressões: datas de contrato, valores, entrada/à vista, projeção zero, associação ao cliente, contrato sem duplicata, condições e sincronização de respostas: OK',
);
