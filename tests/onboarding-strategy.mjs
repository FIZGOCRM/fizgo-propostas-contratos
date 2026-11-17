import assert from 'node:assert/strict';
import {
  initStrategy,
  strategyHTML,
  syncStrategySlides,
  personaAvatarHTML,
} from '../js/onboarding-strategy.js';
import {
  perguntasNicho,
  perguntasEstrategicas,
  visibleQuestions,
} from '../js/onboarding-schema.js';
const s = {
  tipo: 'onboarding',
  persona: { nomePerfil: '<script>alert(1)</script>' },
  slides: [
    { id: 'capa', tipo: 'capa' },
    { id: 'autoral', tipo: 'livre', titulo: 'Preservar' },
  ],
};
initStrategy(s);
s.estrategia.nicho = 'endocrinologia';
s.estrategia.pesquisa.local = {
  texto: 'Demanda a validar',
  fonte: 'https://example.test',
  data: '2026-11-12',
};
s.estrategia.foco = 'Saúde metabólica';
s.estrategia.secoes.push({ id: 'custom', titulo: 'Nova seção', texto: 'Conteúdo' });
syncStrategySlides(s);
assert.equal(s.slides[0].id, 'capa');
assert.equal(s.slides.at(-1).id, 'autoral');
assert(s.slides.some((x) => x.titulo === '03 / Demanda local'));
assert(s.slides.some((x) => x.tipo === 'persona_estrategica'));
const length = s.slides.length;
syncStrategySlides(s);
assert.equal(s.slides.length, length);
const q = perguntasNicho('endocrinologia');
assert(q.some((x) => x.id === 'cadastro_operacao' && x.fields.some((f) => f.id === 'crm')));
assert.equal(q.filter((x) => x.reservada && x.enabled === false).length, 5);
const strategic = perguntasEstrategicas('endocrinologia');
assert(!visibleQuestions(strategic, { video: 'Sim' }).some((x) => x.id === 'apoioVideo'));
assert(visibleQuestions(strategic, { video: 'Com ajuda' }).some((x) => x.id === 'apoioVideo'));
assert(!visibleQuestions(q, {}).some((x) => x.reservada));
assert(!personaAvatarHTML(s, true).includes('<script>'));
assert(strategyHTML(s, true).includes('Demanda a validar'));
assert(!strategyHTML(s, true).includes('id="intake-publish"'));
console.log('Modelos, condições, lâminas, conteúdo autoral, escape e visão limpa: OK');

const intakeOnly = strategyHTML(s, false, { entradaOnly: true });
assert(intakeOnly.includes('id="lp-entrada"'));
assert(!intakeOnly.includes('id="lp-estrategia"'));
assert(intakeOnly.includes('id="intake-step-answer"'));
assert(intakeOnly.includes('Próxima pergunta'));
assert(!intakeOnly.includes('data-answer="video"'));
assert(intakeOnly.includes('id="intake-publish"'));
console.log('Acesso separado ao formulário e opções de resposta: OK');
