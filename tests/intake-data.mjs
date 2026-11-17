import assert from 'node:assert/strict';
import { perguntasNicho, visibleQuestions } from '../js/onboarding-schema.js';
import {
  answerError,
  answered,
  intakeProgress,
  intakeStages,
  answerText,
  contactData,
} from '../js/intake-data.js';
import { groupedAnswerHTML, readFormAnswer } from '../js/form-grouped.js';
import { initStrategy, applyAdministrativeTemplate } from '../js/onboarding-strategy.js';
import { scheduleOnboarding, lifecycle } from '../js/intake-dashboard.js';
import { intakeCSV, intakeReportBlocks } from '../js/render-intake-report.js';
import { applyRemoteEntry } from '../js/intake-service.js';
import { onboardingVisualHTML } from '../js/onboarding-visuals.js';
import { trafficResultsHTML } from '../js/traffic-scenarios.js';
const questions = perguntasNicho('medico');
assert.equal(visibleQuestions(questions, {}).length, 6);
assert.equal(questions.filter((q) => q.reservada).length, 5);
assert(!questions.some((q) => ['meta', 'publico'].includes(q.id)));
const answers = {
  cadastro_empresa: {
    nomeFantasia: 'Clínica QA',
    cnpj: '12.345.678/0001-90',
    fundacao: '2000-01-01',
    cidade: 'Três Lagoas / MS',
  },
  cadastro_responsavel: {
    nome: 'Contato QA',
    telefone: '67999990000',
    email: 'qa@example.invalid',
  },
  cadastro_financeiro: {
    nome: 'Financeiro QA',
    telefone: '67999990001',
    email: 'financeiro@example.invalid',
  },
  cadastro_proprietarios: {
    items: [
      { nome: 'Proprietário QA A', nascimento: '1980-01-01' },
      { nome: 'Proprietário QA B', nascimento: '1990-02-01' },
    ],
  },
  cadastro_operacao: { segmento: 'Medicina' },
};
const entry = { perguntas: questions, respostas: answers };
assert.equal(intakeProgress(entry).ready, true);
assert.equal(intakeProgress(entry).complete, false);
const s = { id: 'qa', clienteNome: 'Clínica QA', tipo: 'onboarding', entrada: entry };
assert.throws(() => scheduleOnboarding(s, { data: '2026-12-01T10:00' }), /Conclua/);
entry.concluidoEm = new Date().toISOString();
assert.equal(intakeProgress(entry).percent, 100);
scheduleOnboarding(s, { data: '2026-12-01T10:00', responsavel: 'QA' });
assert.equal(lifecycle(s).scheduled, true);
assert.equal(intakeStages(entry).filter((g) => g.done).length, 5);
const owners = questions.find((q) => q.type === 'repeat');
assert(answerError(owners, { items: [{}] }));
assert(!answerError(owners, answers.cadastro_proprietarios));
assert(answerError(questions[1], { nome: 'QA', email: 'sememail', telefone: '1' }));
assert(answerError(questions[0], { nomeFantasia: 'QA', cidade: 'MS', fundacao: '2999-01-01' }));
assert(!answered(questions[0], { nomeFantasia: 'QA' }));
assert(answerText(owners, answers.cadastro_proprietarios).includes('1990-02-01'));
assert.equal(contactData(s).financeiro.email, 'financeiro@example.invalid');
assert(
  groupedAnswerHTML(owners, answers.cadastro_proprietarios, {
    id: 'a',
    title: 'q',
    hint: 'h',
  }).includes('Proprietário 2')
);
assert.deepEqual(
  readFormAnswer(owners, { value: JSON.stringify(answers.cadastro_proprietarios) }),
  answers.cadastro_proprietarios
);
assert(intakeCSV([s]).includes('Proprietário QA B'));
const formula = { ...s, clienteNome: '=CMD()' };
assert(intakeCSV([formula]).includes("'=CMD()"));
assert(
  intakeReportBlocks([s])
    .map((b) => b.html)
    .join('')
    .includes('Financeiro QA')
);
const legacy = {
  tipo: 'onboarding',
  entrada: {
    perguntas: [{ id: 'meta', label: 'Meta 90 dias?', type: 'textarea' }],
    respostas: { meta: 'Meta preservada' },
  },
};
initStrategy(legacy);
assert(legacy.entrada.perguntas.some((q) => q.type === 'group'));
assert(legacy.perguntas.some((q) => q.resposta === 'Meta preservada'));
const published = {
  entrada: {
    token: 'link',
    perguntas: [{ id: 'meta', label: 'Meta?', type: 'textarea' }],
    respostas: { meta: 'Manter' },
  },
};
initStrategy(published);
assert.equal(published.entrada.perguntas[0].id, 'meta');
applyAdministrativeTemplate(published);
assert.equal(published.entrada.perguntasAnteriores[0].id, 'meta');
assert.equal(published.entrada.respostas.meta, 'Manter');
initStrategy(s);
const inactive = s.entrada.perguntas.filter((q) => q.enabled === false);
applyRemoteEntry(s, {
  questions: questions.filter((q) => q.enabled !== false),
  answers,
  updated: 1,
  submitted: 1,
  notification: { state: 'pending' },
});
assert.equal(s.entrada.perguntas.filter((q) => q.enabled === false).length, inactive.length);
assert(!applyRemoteEntry(s, { questions: [], answers: {}, updated: 1, submitted: 1 }));
s.estrategia.pesquisa = {
  macro: { texto: 'Pesquisa', status: 'Evidência', fonte: 'https://example.invalid' },
};
s.estrategia.benchmarks = [];
s.trafego = { investimentoMensal: 1500, cplEstimado: 15, taxaConversao: 10, ticketMedio: 200 };
assert(onboardingVisualHTML(s).includes('1 bloco(s) com evidência'));
assert(trafficResultsHTML(s).includes('R$ 2.000'));
console.log(
  'Cadastro agrupado, proprietários, progresso real, relatório, migração e etapas de agendamento: OK'
);
