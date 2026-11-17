import assert from 'node:assert/strict';
import {
  BUILTIN_NICHES,
  NICHOS,
  configureNiches,
  saveCustomNiche,
  nicheOptions,
} from '../js/niche-catalog.js';
import { perguntasNicho, perguntasEstrategicas } from '../js/onboarding-schema.js';
import {
  initStrategy,
  applyNicheQuestions,
  syncStrategySlides,
} from '../js/onboarding-strategy.js';
import {
  setResearchDecision,
  researchSummary,
  invalidateResearchDecision,
  researchSlideHTML,
} from '../js/onboarding-research.js';
import { applyEntryContext } from '../js/onboarding-brief.js';
import { IMAGE_CLAUSE, applyContractPack } from '../js/contract-clauses.js';
import { authorizationTerm, authorizationStatus } from '../js/contract-authorization.js';
import { DEFAULT_MODELOS, DEFAULT_SETTINGS } from '../js/defaults.js';
import { csatAverage, csatLabel } from '../js/customer-health.js';
import { store, freshState } from '../js/store.js';
import { novaProposta, gerarContrato } from '../js/flow.js';
import { selectContractModel } from '../js/contract-selection.js';

const settings = {};
const custom = saveCustomNiche(settings, {
  nome: 'Endócrino · saúde do homem',
  medico: true,
  focos: 'Metabólica\nMetabólica\nPrevenção',
  perguntas: 'Qual jornada será priorizada?\nQue expectativas precisam ser esclarecidas?',
});
assert.equal(custom.focos.length, 2);
configureNiches(structuredClone(settings));
assert.equal(NICHOS[custom.id].nome, custom.nome);
assert(
  perguntasNicho(custom.id)
    .find((q) => q.stage === 'operacao')
    .fields.some((f) => f.id === 'crm')
);
assert(perguntasEstrategicas(custom.id).some((q) => q.id.startsWith('especialidade_')));
saveCustomNiche(settings, { ...custom, arquivado: true });
assert(!nicheOptions().some(([id]) => id === custom.id));
assert(nicheOptions(custom.id).some(([id]) => id === custom.id));
assert.throws(() => saveCustomNiche(settings, { id: 'medico', nome: 'Sobrescrever' }));
assert(BUILTIN_NICHES.endocrinologia.perguntas.length);

store.state = { settings };
const session = {
  estrategia: { nicho: 'endocrinologia' },
  perguntas: [{ id: 'manual', pergunta: 'Pergunta própria', resposta: 'Decisão manual' }],
  slides: [
    { id: 'capa', tipo: 'capa' },
    { id: 'manual-slide', tipo: 'livre' },
  ],
};
initStrategy(session);
applyNicheQuestions(session);
const clinical = session.perguntas.find((q) => q.id.startsWith('refinar_especialidade_'));
clinical.resposta = 'Priorizar saúde metabólica.';
const length = session.perguntas.length;
applyNicheQuestions(session);
assert.equal(session.perguntas.length, length);
session.estrategia.nicho = 'dermatologia';
applyNicheQuestions(session);
assert(session.perguntas.some((q) => q.id === clinical.id && q.resposta));
assert(session.perguntas.some((q) => q.id === 'manual'));
assert(session.perguntas.some((q) => q.id.includes('dermatologia')));
const standard = structuredClone(DEFAULT_SETTINGS.onboarding.perguntasOnboarding[0]);
const customQuestion = { ...standard, id: 'po_3', pergunta: 'Pergunta personalizada da agência' };
const dedup = {
  tipo: 'onboarding',
  estrategia: { nicho: 'medico' },
  perguntas: [{ ...standard, resposta: '' }, customQuestion],
};
applyNicheQuestions(dedup);
assert(!dedup.perguntas.some((q) => q.id === standard.id));
assert(dedup.perguntas.some((q) => q.pergunta === customQuestion.pergunta));

const st = session.estrategia;
st.pesquisa.local = { texto: 'Achado local', status: 'Evidência' };
assert.throws(() => setResearchDecision(st, 'local', 'aprovado', 'Cliente'), /fonte e data/);
Object.assign(st.pesquisa.local, { fonte: 'https://example.test/pesquisa', data: '2026-11-12' });
assert.throws(() => setResearchDecision(st, 'local', 'aprovado', ''), /quem/);
setResearchDecision(st, 'local', 'aprovado', 'Dra. Exemplo');
assert.equal(researchSummary(st).validados, 1);
assert.throws(() => setResearchDecision(st, 'local', 'ajustar', 'Dra. Exemplo'), /motivo/);
st.pesquisa.local.observacao = 'Separar intenção de busca e volume.';
setResearchDecision(st, 'local', 'ajustar', 'Dra. Exemplo');
assert.equal(st.pesquisa.local.historicoValidacoes.length, 2);
invalidateResearchDecision(st.pesquisa.local);
assert.equal(st.pesquisa.local.decisao, 'pendente');
assert.equal(st.pesquisa.local.historicoValidacoes.length, 2);
syncStrategySlides(session);
assert.equal(session.slides[0].id, 'capa');
assert.equal(session.slides.at(-1).id, 'manual-slide');
assert(session.slides.some((sl) => sl.tipo === 'pesquisa_estrategica'));
assert(
  !researchSlideHTML(session, {
    campoPesquisa: 'local',
    titulo: '<script>',
    conteudo: '<script>',
  }).includes('<script>')
);

session.entrada.respostas = {
  cadastro_empresa: { nomeFantasia: 'Clínica Exemplo', cidade: 'Três Lagoas / MS' },
  cadastro_operacao: { segmento: 'Dermatologia', servicos: 'Consulta' },
  cadastro_responsavel: { nome: 'Responsável' },
};
applyEntryContext(session);
assert.equal(st.cidade, 'Três Lagoas / MS');
st.cidade = 'Região ajustada na reunião';
applyEntryContext(session);
assert.equal(st.cidade, 'Região ajustada na reunião');

const draft = {
  status: 'Rascunho',
  clausulas: [
    { id: 'imagem', texto: 'Texto anterior editado', ativo: true },
    { id: 'foro', texto: 'Foro' },
  ],
};
applyContractPack(draft, { medical: true });
assert(draft.clausulas.some((c) => c.id === 'publicidade_medica'));
assert(draft.historicoClausulas.some((c) => c.texto === 'Texto anterior editado'));
assert.equal(draft.clausulas.find((c) => c.id === 'imagem').texto, IMAGE_CLAUSE.texto);
const copy = structuredClone(draft);
applyContractPack(copy, { medical: true });
assert.equal(copy.clausulas.length, draft.clausulas.length);
for (const status of ['Enviado', 'Assinado', 'Encerrado']) {
  const locked = { ...structuredClone(draft), status };
  const before = JSON.stringify(locked);
  assert.throws(() => applyContractPack(locked, { medical: true }), /nova minuta/);
  assert.equal(JSON.stringify(locked), before);
}
assert.throws(
  () => applyContractPack({ status: 'Rascunho', enviadoEm: '2026-11-13', clausulas: [] }),
  /nova minuta/
);
assert.throws(
  () => applyContractPack({ status: 'Rascunho', colaboradorId: 'prestador', clausulas: [] }),
  /clientes/
);
for (const id of ['medico_recorrente', 'medico_pontual'])
  assert(
    DEFAULT_MODELOS.find((m) => m.id === id).clausulas.some((c) => c.id === 'publicidade_medica')
  );
assert(
  !DEFAULT_MODELOS.find((m) => m.id === 'audiovisual_pontual').clausulas.some((c) =>
    c.texto.includes('salvo solicitação expressa em contrário')
  )
);
const authorization = {
  nome: 'Dra. Exemplo',
  finalidade: 'Vídeos educativos da profissional',
  canais: 'Instagram da clínica, sem mídia paga',
  inicio: '2026-11-12',
  fim: '2027-11-12',
  contato: 'suporte@fizgodigital.com.br',
  canaisCliente: true,
  portfolio: false,
};
assert.throws(
  () => authorizationTerm({ ...authorization, canaisCliente: false }, draft),
  /Escolha/
);
const term = authorizationTerm(authorization, draft);
assert(term.includes('não autorizados por este termo'));
assert(term.includes('não abrange pacientes'));
assert.equal(authorizationStatus({}), 'Rascunho · autorização ainda não comprovada');
assert.equal(csatAverage([{ satisfacao: {} }, { satisfacao: { nota: null } }]), '—');
assert.equal(csatAverage([{ satisfacao: { nota: 8 } }, { satisfacao: { nota: null } }]), '8.0');
assert.equal(csatLabel(null), 'Não avaliado');
assert.equal(
  selectContractModel(
    { nicho: 'endocrinologia' },
    { nome: 'Lake' },
    { temMensal: true },
    DEFAULT_MODELOS
  ),
  'medico_recorrente'
);
assert.equal(
  selectContractModel(
    { nicho: 'endocrinologia', modeloContrato: 'medico_recorrente' },
    { nome: 'Lake' },
    { temMensal: false },
    DEFAULT_MODELOS
  ),
  'medico_pontual'
);
assert.equal(
  selectContractModel(
    { modeloContrato: 'projeto' },
    { nome: 'Gestão' },
    { temMensal: true },
    DEFAULT_MODELOS
  ),
  'recorrente'
);
assert.equal(
  selectContractModel({}, { nome: 'Gestão de tráfego' }, { temMensal: false }, DEFAULT_MODELOS),
  'projeto'
);
assert.equal(
  selectContractModel(
    { nicho: 'medico', modeloContrato: 'contrato_livre' },
    { nome: 'Lake' },
    { temMensal: true },
    DEFAULT_MODELOS
  ),
  'contrato_livre'
);
const saveBefore = store.save;
store.save = () => {};
store.state = freshState();
try {
  const proposal = novaProposta();
  proposal.nicho = 'endocrinologia';
  const option = proposal.opcoes[0];
  option.mensalAtivo = false;
  option.unicoAtivo = true;
  option.valorUnicoManual = 2500;
  const oneOff = gerarContrato(proposal.id, option.id);
  assert.equal(oneOff.modeloId, 'rev_202611_medico_pontual');
  assert(oneOff.clausulas.some((c) => c.id === 'publicidade_medica' && c.ativo));
  assert.equal(oneOff.opcao.valorUnicoManual, 2500);
} finally {
  store.save = saveBefore;
}
store.state = null;
configureNiches();
console.log(
  'Nichos persistidos, migração de roteiro, evidências, versões de contrato, autorização separada e indicadores reais: OK'
);
