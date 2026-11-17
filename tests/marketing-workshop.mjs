import assert from 'node:assert/strict';
import {
  abstractGraphicHTML,
  presentationArtworkHTML,
  presentationImage,
} from '../js/presentation-design.js';
import {
  initMarketing,
  generateContentDrafts,
  valueStatement,
  marketingSectionHTML,
  contentSignals,
} from '../js/marketing-workshop.js';
import {
  ensureMarketingDeck,
  syncContentSlides,
  inheritWorkshopContext,
} from '../js/onboarding-deck.js';
import { calculateTraffic, trafficScenarios, trafficSectionHTML } from '../js/traffic-scenarios.js';
import { initLeadJourney, leadJourneySlideHTML } from '../js/lead-journey.js';
import { parseLegacyMetric, initAlignment, alignmentMetrics } from '../js/alignment-visuals.js';
import { workshopSlideHTML } from '../js/workshop-views.js';
import { calcProjecao } from '../js/calc.js';

const fakePhoto = 'data:image/png;base64,AAAA';
assert.equal(presentationImage({ capaImagem: fakePhoto }), '');
assert(!presentationArtworkHTML({ capaImagem: fakePhoto }).includes('<img'));
assert(presentationArtworkHTML({}).includes('<svg'));
assert.equal(presentationImage({ capaImagem: fakePhoto, estiloCapa: 'personalizada' }), fakePhoto);
assert.equal(presentationArtworkHTML({ semImagemCapa: true }), '');
for (const style of ['pulsar', 'orbita', 'fluxo'])
  assert(abstractGraphicHTML(style).includes('aria-label='));

const s = {
  id: 'teste',
  tipo: 'onboarding',
  estrategia: { nicho: 'endocrinologia' },
  persona: { objecoes: 'Está caro\nNão conheço o acompanhamento' },
  perguntas: [],
  slides: [
    { id: 'capa', tipo: 'capa' },
    { id: 'autoral', tipo: 'livre', titulo: 'Preservar' },
  ],
};
initMarketing(s);
ensureMarketingDeck(s);
initLeadJourney(s);
Object.assign(s.marketing.propostaValor, {
  publico: 'adultos que buscam cuidado metabólico',
  destino: 'compreender e cuidar da saúde',
  solucao: 'acompanhamento individual',
  diferencial: 'orientações claras e seguimento',
});
assert(valueStatement(s).includes('adultos'));
assert.equal(generateContentDrafts(s), 2);
assert.equal(generateContentDrafts(s), 0);
assert(s.marketing.pautas.every((p) => p.status === 'Rascunho'));
assert(s.marketing.pautas.every((p) => p.cta.includes('avaliação individual')));
s.marketing.pautas[0].titulo = 'Título revisado pela agência';
generateContentDrafts(s);
assert.equal(s.marketing.pautas[0].titulo, 'Título revisado pela agência');
for (let i = 0; i < 5; i++) s.marketing.pautas.push({ ...s.marketing.pautas[0], id: 'extra' + i });
syncContentSlides(s);
assert.equal(s.slides.filter((sl) => sl.tipo === 'pautas_conteudo').length, 4);
const length = s.slides.length;
ensureMarketingDeck(s);
assert.equal(s.slides.length, length);
assert.equal(s.slides.at(-1).id, 'autoral');
assert(s.slides.some((slide) => slide.tipo === 'voz_cliente' && slide.parte === 2));
assert(s.atendimento.etapas[1].objetivo.includes('equipe assistencial'));
assert(leadJourneySlideHTML(s).includes('Receber e registrar'));
assert(!marketingSectionHTML(s, true).includes('data-content-generate'));
assert(
  !workshopSlideHTML(s, { tipo: 'voz_cliente', titulo: '<script>alert(1)</script>' }).includes(
    '<script>',
  ),
);

const t = {
  investimentoMensal: 3000,
  honorarios: 1500,
  outrosCustos: 500,
  cplEstimado: 30,
  taxaConversao: 10,
  ticketMedio: 1000,
  margemPct: 60,
  faturamentoAtual: 10000,
  expectativaFaturamento: 15000,
};
const r = calculateTraffic(t);
assert.equal(r.investment, 5000);
assert.equal(r.leads, 100);
assert.equal(r.conversions, 10);
assert.equal(r.revenue, 10000);
assert.equal(r.contribution, 6000);
assert.equal(r.net, 1000);
assert.equal(r.roi, 20);
assert.equal(r.breakEven, 9);
assert.equal(r.cac, 500);
assert.equal(r.targetConversions, 5);
assert.equal(r.targetLeads, 50);
const commercial = calcProjecao(
  {
    verba: t.investimentoMensal,
    cpl: t.cplEstimado,
    conversao: t.taxaConversao,
    ticket: t.ticketMedio,
  },
  t.honorarios + t.outrosCustos,
);
assert.equal(commercial.receita, r.revenue);
assert.equal(commercial.investimento, r.investment);
assert.equal(commercial.receitaSobreInvestimento, 2);
assert.equal(
  calcProjecao({ verba: 3000, cpl: 0, conversao: 10, ticket: 1000 }, 1500).dadosValidos,
  false,
);
assert.equal(calcProjecao({ verba: 3000, cpl: 30, conversao: 0, ticket: 1000 }, 1500).clientes, 0);
assert.equal(calculateTraffic({ ...t, margemPct: null }).roi, null);
assert.equal(calculateTraffic({ ...t, margemPct: '' }).roi, null);
assert.equal(calculateTraffic({ ...t, honorarios: undefined }).roi, null);
assert.equal(calculateTraffic({ ...t, outrosCustos: undefined }).net, null);
assert.equal(calculateTraffic({ ...t, margemPct: 0 }).roi, -100);
assert.equal(calculateTraffic({ ...t, taxaConversao: 0 }).conversions, 0);
assert.equal(calculateTraffic({ ...t, cplEstimado: 0 }).revenue, null);
assert.equal(calculateTraffic({ ...t, expectativaFaturamento: 9000 }).targetConversions, 0);
const scenarios = trafficScenarios({
  ...t,
  cenarios: { conservador: { cplEstimado: 60, taxaConversao: 5 } },
});
assert.equal(scenarios[0].revenue, 2500);
assert.equal(scenarios[1].revenue, 10000);
assert(!trafficSectionHTML({ trafego: t }, true).includes('data-sim-snapshot'));
assert(trafficSectionHTML({ trafego: t }).includes('RESULTADO NÃO PROMETIDO'));
const research = {
  estrategia: { nicho: 'medico' },
  perguntas: [],
  persona: { objecoes: 'Está caro\nNão conheço o acompanhamento' },
};
initMarketing(research);
research.marketing.falas.push({
  id: 'fala-detalhada',
  tipo: 'Objeção',
  frase: 'Está caro',
  resposta: 'Esclarecer o que inclui a consulta',
});
assert.equal(contentSignals(research).length, 2);
assert.equal(generateContentDrafts(research), 2);
research.marketing.falas.push({ id: 'fala-nova', tipo: 'Dúvida', frase: 'Como agendar?' });
assert.equal(generateContentDrafts(research), 1);

assert.equal(parseLegacyMetric('214 leads (R$ 14,95/lead)'), null);
assert.equal(parseLegacyMetric('R$ 3.200,50'), 3200.5);
const cycle = {
  tipo: 'alinhamento',
  satisfacao: { nota: 8 },
  slides: [{ id: 'sat', tipo: 'satisfacao', titulo: 'Título antigo' }],
  alinhamento45: {
    investidoPeriodo: 'R$ 3.000',
    leadsPeriodo: '100',
    vendasPeriodo: '10',
    faturamentoPeriodo: 'R$ 10.000',
  },
};
ensureMarketingDeck(cycle);
initAlignment(cycle);
assert(cycle.slides.every((sl) => sl.tipo !== 'satisfacao'));
assert.equal(cycle.slides.find((sl) => sl.id === 'sat').layoutAnterior.titulo, 'Título antigo');
assert.equal(cycle.satisfacao.nota, 8);
assert.equal(alignmentMetrics(cycle).conversao, 10);
assert.equal(alignmentMetrics(cycle).cpl, 30);
assert(!workshopSlideHTML(cycle, { tipo: 'resultados_ciclo' }).includes('data-csat'));
const next = { tipo: 'alinhamento', perguntas: [], alinhamento45: {} };
cycle.marketing = {
  propostaValor: { publico: 'Negócios locais' },
  falas: [],
  pautas: [{ titulo: 'Pauta do ciclo anterior' }],
};
cycle.trafego = t;
cycle.estrategia = { nicho: 'medico', validador: 'Pessoa', focoValidadoEm: 'ontem' };
inheritWorkshopContext(next, cycle);
assert.equal(next.estrategia.nicho, 'medico');
assert.equal(next.estrategia.validador, undefined);
assert.equal(next.marketing.pautas.length, 0);
assert.equal(next.alinhamento45.indicadores.anterior.leads, 100);
assert.deepEqual(next.alinhamento45.indicadores.atual, {});
assert.notEqual(next.trafego, cycle.trafego);
console.log(
  'Artes abstratas, diagnóstico → pautas, cenários com custos/margem, zero conversão, atendimento e alinhamento visual: OK',
);
