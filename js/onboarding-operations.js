import { uid } from './util.js';
import { bulletDoItem, calcOpcao } from './calc.js';
import { contactData, intakeProgress } from './intake-data.js';
import { isMedicalNiche } from './niche-catalog.js';

export const PROCESS_SOURCE = {
  title: 'Bíblia Operacional Fizgo v5 · junho/2026',
  url: 'https://docs.google.com/document/d/1EL9AP04LpqznemPACPsL1iaiQjt8xURK/edit',
};
export const SERVICE_LABELS = { conteudo: 'Conteúdo e design', video: 'Vídeos e captação', trafego: 'Tráfego pago', site: 'Site / landing page', crm: 'CRM e atendimento' };
export const OPERATION_SLIDE_TYPES = [['operacao_abertura', 'Abertura e gravação'], ['operacao_equipe', 'Equipe do projeto'], ['operacao_sla', 'Prazos e aprovações'], ['operacao_escuta', 'Escuta e próximos movimentos']];
const check = (id, nome, servico = '', essencial = true) => ({ id, nome, servico, essencial, status: 'Pendente', responsavel: '', prazo: '', observacao: '' });
const sla = (id, entrega, prazo, unidade, inicio, responsavel, servico = '') => ({ id, entrega, prazo, unidade, inicio, responsavel, servico, ativo: true, origem: PROCESS_SOURCE.title });
export function defaultOperations() {
  return {
    versao: 1, servicos: [],
    passagem: { escopo: '', objetivo: '', promessas: '', particularidades: '', verbaMidia: '', fonte: '', revisadoEm: '' },
    equipe: ['Account / Sucesso do Cliente', 'Estratégia e tráfego', 'Copy e conteúdo', 'Design', 'Captação e edição', 'Financeiro'].map(cargo => ({ id: uid('resp'), cargo, nome: '', contato: '', foto: '' })),
    combinados: { canal: 'eKyte para demandas e aprovações; WhatsApp para alinhamentos', horario: 'Segunda a sexta, das 9h às 18h · horário de Campo Grande', aprovador: '', contatoAprovador: '', rodadas: 2, aprovacaoHoras: 48, revisaoTecnica: '', urgencias: 'Prazos e custos de urgências e demandas extras são combinados antes da execução.', regra: 'A publicação depende de aprovação expressa. Sem retorno no prazo, a equipe sinaliza a pendência e ajusta o cronograma.', validadoEm: '', validadoPor: '', contratoRef: '' },
    sla: [
      sla('atendimento', 'Primeira resposta no canal oficial', 2, 'horas úteis', 'Recebimento dentro do horário de atendimento', 'Account / CS'),
      sla('design', 'Produção das artes por lote', 48, 'horas úteis', 'Briefing completo e planejamento aprovado', 'Design', 'conteudo'),
      sla('edicao', 'Edição de cada vídeo', 72, 'horas úteis', 'Brutos organizados e roteiro aprovado', 'Editor', 'video'),
      sla('antecedencia', 'Envio dos materiais para aprovação', 48, 'horas corridas antes da postagem', 'Data de publicação prevista no cronograma', 'Account / CS', 'conteudo'),
      sla('planejamento', 'Primeiro planejamento', 72, 'horas úteis', 'Ficha revisada, acessos e materiais essenciais recebidos', 'Estratégia / Copy', 'conteudo'),
      sla('acessos', 'Configuração do ambiente de trabalho', 48, 'horas úteis', 'Onboarding realizado e permissões necessárias concedidas', 'TI / Estratégia'),
      { ...sla('trafego_inicio', 'Início das campanhas de tráfego', 10, 'dias úteis', 'Briefing aprovado, acessos e verba de mídia confirmados', 'Gestor de tráfego', 'trafego'), origem: 'Roteiro de onboarding Fizgo · V.0.0' },
    ],
    checklist: [
      check('logo', 'Logo e identidade visual recebidos', 'conteudo'),
      check('materiais', 'Fotos, vídeos e referências recebidos', 'video'),
      check('workspace', 'Cliente convidado e acesso ao ambiente confirmado'),
      check('drive', 'Pasta do cliente organizada e compartilhada'),
      check('contas', 'Permissões Meta / Google conferidas por convite', 'trafego'),
      check('mensuracao', 'Destino dos anúncios e mensuração conferidos', 'trafego'),
      check('site', 'Acessos ao site e domínio conferidos', 'site'),
      check('crm', 'Funil e responsável pelo atendimento definidos', 'crm'),
      check('tecnico', 'Responsável e registros técnicos (CRM/UF e RQE para médicos, quando cabível)', 'medico'),
    ],
    ferramentas: [
      { id: 'ekyte', nome: 'eKyte', finalidade: 'Demandas, cronograma e aprovação de conteúdos', url: '', tutorial: 'https://fizgomkt.carrd.co', responsavel: '', status: 'A configurar', ativo: true },
      { id: 'drive', nome: 'Google Drive', finalidade: 'Materiais e arquivos aprovados do projeto', url: '', tutorial: '', responsavel: '', status: 'A configurar', ativo: true },
      { id: 'whatsapp', nome: 'Canal de atendimento', finalidade: 'Contato com o responsável pelo projeto', url: '', tutorial: '', responsavel: '', status: 'A configurar', ativo: true },
    ],
    reuniao: { realizadaEm: '', formularioRevisadoEm: '', escopoConfirmadoEm: '' },
    alinhamento: { periodoInicio: '', periodoFim: '', percepcao: '', melhorias: '', planosEmpresa: '', oportunidades: '', decisao: '', proximaData: '', acoes: [] },
    gravacao: { aviso: 'Podemos gravar esta reunião para registrar as decisões e permitir consultas posteriores? O acesso ficará restrito aos participantes e à equipe autorizada.', informadoPor: '', consentidoEm: '', link: '', registros: [] },
    guia: { introducao: '', observacoes: '', geradoEm: '', entregueEm: '' },
  };
}

function fill(target, defaults) {
  for (const [key, value] of Object.entries(defaults)) {
    if (target[key] === undefined) target[key] = structuredClone(value);
    else if (value && typeof value === 'object' && !Array.isArray(value) && target[key] && typeof target[key] === 'object') fill(target[key], value);
  }
  return target;
}
export function ensureOperations(s, state) {
  const fresh = !s.operacao;
  s.operacao ||= defaultOperations();
  fill(s.operacao, defaultOperations());
  if (state && !s.operacao.combinados.validadoEm) {
    const client = state.clientes?.find(c => c.id === s.clienteId);
    const contact = contactData(s);
    const name = contact.responsavel?.nome || client?.contato || '';
    s.operacao.combinados.aprovador ||= name;
    if (s.operacao.combinados.aprovador === name) s.operacao.combinados.contatoAprovador ||= contact.responsavel?.telefone || contact.responsavel?.whatsapp || client?.whatsapp || '';
  }
  if (fresh && state) {
    const first = s.operacao.equipe[0];
    first.nome = s.responsavelFizgo || '';
    const contract = state.contratos?.find(c => c.id === s.contratoId);
    if (contract?.opcao) syncCommercialHandoff(s, state);
  }
  return s.operacao;
}

export function syncCommercialHandoff(s, state) {
  const op = s.operacao || (s.operacao = defaultOperations());
  const contract = state.contratos?.find(c => c.id === s.contratoId && (!s.clienteId || c.clienteId === s.clienteId) && !c.colaboradorId);
  const proposal = state.propostas?.find(p => (p.id === contract?.propostaId || (s.propostasIds || []).includes(p.id)) && (!s.clienteId || p.clienteId === s.clienteId));
  const plan = contract?.opcao || proposal?.opcoes?.find(o => o.id === proposal.opcaoAprovadaId);
  if (!plan) return false;
  const lines = [
    ...(plan.itens || []).filter(i => !i.oculto).map(bulletDoItem),
    ...String(plan.escopoLivre || '').split(/\r?\n/),
    ...(plan.extras || []),
  ].map(x => String(x).trim()).filter(Boolean);
  op.passagem.escopo = lines.join('\n');
  op.passagem.fonte = contract ? 'Contrato ' + contract.numero : 'Proposta aprovada ' + proposal.numero;
  if (!op.passagem.objetivo && proposal?.diagnostico?.objetivos) op.passagem.objetivo = proposal.diagnostico.objetivos;
  op.passagem.revisadoEm = '';
  op.servicos = inferServices(lines.join(' ') + ' ' + (plan.nome || ''));
  const rules = contract?.params || proposal?.regrasComerciais || {};
  if (contract) {
    op.combinados.contratoRef = contract.numero;
    if (rules.aprovacaoHoras !== undefined) op.combinados.aprovacaoHoras = rules.aprovacaoHoras;
    if (rules.rodadasAjuste !== undefined) op.combinados.rodadas = rules.rodadasAjuste;
    if (rules.antecedenciaEntregaDias !== undefined) {
      const delivery = op.sla.find(row => row.id === 'antecedencia');
      if (delivery) Object.assign(delivery, { prazo: rules.antecedenciaEntregaDias, unidade: 'dias úteis antes da postagem', origem: 'Contrato ' + contract.numero });
    }
    op.combinados.validadoEm = '';
    const commercial = calcOpcao(plan, rules);
    if (commercial.verba > 0) op.passagem.verbaMidia = String(commercial.verba);
  }
  return true;
}

export function inferServices(text) {
  const value = String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return Object.entries({ conteudo: /arte|design|conteudo|post|copy|social|carross/, video: /video|reels|captacao|audiovisual/, trafego: /trafego|anuncio|ads|midia/, site: /site|landing|dominio|pagina/, crm: /crm|funil|atendimento|kommo/ }).filter(([, re]) => re.test(value)).map(([key]) => key);
}
export function isMedicalSession(s) {
  return isMedicalNiche(s.estrategia?.nicho) || /medic|endocr|psiqu|dermat|odont|cardio|pediatr|gineco|urolog|ortoped|oftalm|saude/.test(String(s.estrategia?.nicho || s.estudoCliente?.nicho || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
}
export function activeChecklist(s) {
  const op = s.operacao || defaultOperations();
  return op.checklist.filter(item => !item.servico || (item.servico === 'medico' ? isMedicalSession(s) : op.servicos.includes(item.servico)));
}
export function activeSLAs(s) {
  const op = s.operacao || defaultOperations();
  return op.sla.filter(row => row.ativo !== false && (!row.servico || op.servicos.includes(row.servico)));
}
export function agreementIssues(s) {
  const c = s.operacao?.combinados || {}, issues = [];
  for (const [field, label] of [['aprovador','aprovador'],['contatoAprovador','contato do aprovador'],['canal','canal oficial'],['horario','horário de atendimento'],['regra','regra de aprovação'],['validadoPor','quem confirmou os combinados']]) if (!String(c[field] || '').trim()) issues.push('Informe ' + label);
  if (!Number.isFinite(Number(c.aprovacaoHoras)) || Number(c.aprovacaoHoras) <= 0) issues.push('Defina o prazo de aprovação em horas');
  if (!Number.isFinite(Number(c.rodadas)) || Number(c.rodadas) < 0) issues.push('Defina as rodadas de alteração incluídas');
  const rows = activeSLAs(s);
  if (!rows.length) issues.push('Inclua pelo menos um prazo de serviço');
  if (rows.some(row => !String(row.entrega || '').trim() || !(Number(row.prazo) > 0) || !String(row.unidade || '').trim() || !String(row.inicio || '').trim() || !String(row.responsavel || '').trim())) issues.push('Complete entrega, prazo, unidade, marco e responsável de cada SLA ativo');
  return issues;
}
export function completionCriteria(s) {
  const op = s.operacao || defaultOperations();
  if (s.tipo === 'apresentacao') return [];
  if (s.tipo === 'alinhamento') {
    return [
      ['reuniao', 'Reunião realizada', Boolean(op.reuniao.realizadaEm)],
      ['escuta', 'Percepção e pontos de melhoria registrados', Boolean(op.alinhamento.percepcao.trim())],
      ['futuro', 'Prioridades futuras da empresa registradas', Boolean(op.alinhamento.planosEmpresa.trim())],
      ['decisao', 'Decisão para o próximo ciclo registrada', Boolean(op.alinhamento.decisao.trim())],
      ['acoes', 'Ações com responsável e prazo', op.alinhamento.acoes.length > 0 && op.alinhamento.acoes.every(a => a.acao.trim() && a.responsavel.trim() && a.prazo)],
    ];
  }
  const items = activeChecklist(s);
  const reviewedAt = Date.parse(op.reuniao.formularioRevisadoEm || '');
  const submittedAt = Math.max(Date.parse(s.entrada?.recebidoEm || '') || 0, Date.parse(s.entrada?.concluidoEm || '') || 0);
  return [
    ['formulario', 'Formulário respondido e revisado', intakeProgress(s.entrada || {}).complete && Boolean(op.reuniao.formularioRevisadoEm) && reviewedAt >= submittedAt],
    ['reuniao', 'Reunião de onboarding realizada', Boolean(op.reuniao.realizadaEm)],
    ['passagem', 'Escopo comercial conferido', Boolean(op.passagem.escopo.trim() && op.passagem.revisadoEm && op.reuniao.escopoConfirmadoEm)],
    ['aprovador', 'Aprovador e contato definidos', Boolean(op.combinados.aprovador.trim() && op.combinados.contatoAprovador.trim())],
    ['sla', 'Prazos e regras de aprovação validados', Boolean(op.combinados.validadoEm && !agreementIssues(s).length)],
    ['equipe', 'Responsável pelo atendimento identificado', op.equipe.some(p => p.nome.trim() && p.contato.trim())],
    ['essenciais', 'Materiais e acessos essenciais conferidos', items.filter(i => i.essencial).every(i => i.status === 'Concluído' || (i.status === 'Não se aplica' && i.observacao.trim()))],
    ['pendencias', 'Pendências com responsável e prazo', items.filter(i => !['Concluído', 'Não se aplica'].includes(i.status)).every(i => i.responsavel.trim() && i.prazo)],
  ];
}
export function completionIssues(s) {
  return completionCriteria(s).filter(([, , ok]) => !ok).map(([, label]) => label);
}
export function setMeetingStatus(s, status) {
  if (status === 'Concluído') {
    const issues = completionIssues(s);
    if (issues.length) throw Error('Antes de concluir: ' + issues.join('; ') + '.');
    s.concluidoEm ||= new Date().toISOString();
  }
  s.status = status;
  return s;
}
export function ensureOperationsSlides(s) {
  if (s.tipo === 'apresentacao') return;
  if (s.versaoRoteiroOperacao >= 1) { syncOperationPages(s); return; }
  s.slides ||= [];
  const specs = [
    ['operacao_abertura', 'Antes de começar: *registro da reunião*', 0],
    ['operacao_equipe', 'Pessoas que cuidam do *seu projeto*', 0],
    ['operacao_sla', 'Clareza nos prazos. *Fluidez nas entregas.*', 0],
    ['operacao_sla', 'Aprovar, ajustar e *seguir com clareza.*', 1],
  ];
  if (s.tipo === 'alinhamento') specs.push(['operacao_escuta', 'Sua percepção e os *próximos movimentos*', 0]);
  const slides = specs.filter(([tipo, , parte]) => !s.slides.some(sl => sl.tipo === tipo && (sl.parte || 0) === parte)).map(([tipo, titulo, parte]) => ({ id: uid('ops'), tipo, titulo, parte, ativo: true, origem: 'roteiro_operacao', topicos: '', tema: 'escuro' }));
  const at = s.slides.findIndex(sl => sl.tipo === 'capa');
  s.slides.splice(at >= 0 ? at + 1 : 0, 0, ...slides);
  // Substitui o texto operacional genérico apenas no slide padrão, preservando alterações do usuário.
  const generic = s.slides.find(sl => sl.id === 'sl_equipe_fluxo' && sl.tipo === 'fluxo');
  if (generic && generic.titulo === 'Sua *equipe dedicada* e como funciona nossa rotina') generic.ativo = false;
  s.versaoRoteiroOperacao = 1;
  syncOperationPages(s);
}
export function syncOperationPages(s) {
  if (!s.operacao || !s.slides?.some(sl => sl.tipo === 'operacao_sla' && sl.origem === 'roteiro_operacao' && !sl.parte)) return;
  const expand = (type, parts, perPage) => {
    const originals = s.slides.filter(sl => sl.tipo === type && sl.origem === 'roteiro_operacao' && (type !== 'operacao_sla' || sl.parte !== 1));
    const at = s.slides.indexOf(originals[0]);
    if (at < 0) return;
    const count = Math.max(1, Math.ceil(parts / perPage));
    const generated = Array.from({ length: count }, (_, i) => {
      const part = type === 'operacao_sla' && i > 0 ? i + 1 : i;
      return { ...originals[0], ...(originals.find(sl => (sl.parte || 0) === part) || {}), id: originals.find(sl => (sl.parte || 0) === part)?.id || uid('ops'), parte: part };
    });
    s.slides = s.slides.filter(sl => !originals.includes(sl));
    s.slides.splice(at, 0, ...generated);
  };
  expand('operacao_sla', activeSLAs(s).length, 3);
  expand('operacao_equipe', s.operacao.equipe.filter(p => p.nome.trim()).length, 6);
}
export function inheritOperations(target, previous) {
  if (!previous?.operacao) return target;
  const op = structuredClone(previous.operacao);
  op.reuniao = { realizadaEm: '', formularioRevisadoEm: op.reuniao?.formularioRevisadoEm || '', escopoConfirmadoEm: op.reuniao?.escopoConfirmadoEm || '' };
  op.gravacao = { ...op.gravacao, consentidoEm: '', registros: [], link: '' };
  op.alinhamento = defaultOperations().alinhamento;
  op.guia = { ...op.guia, geradoEm: '', entregueEm: '' };
  target.operacao = op;
  return target;
}
