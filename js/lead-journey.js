import { esc, uid, excerpt } from './util.js';
import { ICON } from './icons.js';
import { isMedicalNiche } from './niche-catalog.js';

const text = (value) => esc(value || '').replace(/\n/g, '<br>');
export function initLeadJourney(s) {
  const med = isMedicalNiche(s.estrategia?.nicho);
  s.atendimento ||= {};
  if (
    s.atendimento.modeloMedico !== undefined &&
    s.atendimento.modeloMedico !== med &&
    !s.atendimento.personalizado
  )
    delete s.atendimento.etapas;
  if (!s.atendimento.etapas) s.atendimento.modeloMedico = med;
  s.atendimento.etapas ||= [
    {
      id: uid('atd'),
      titulo: 'Receber e registrar',
      icone: 'message',
      objetivo: 'Reconhecer a origem do contato e registrar o lead no CRM.',
      mensagem: 'Olá, sou [nome], da equipe [empresa]. Como posso ajudar você hoje?',
      criterio: 'Contato identificado e responsável atribuído.',
    },
    {
      id: uid('atd'),
      titulo: 'Acolher e entender',
      icone: 'users',
      objetivo: med
        ? 'Entender a solicitação de agendamento e as dúvidas de funcionamento. Questões clínicas vão para a equipe assistencial.'
        : 'Escutar o objetivo, o contexto e a principal dificuldade do contato.',
      mensagem: med
        ? 'Você gostaria de informações sobre como funciona a consulta ou sobre horários disponíveis?'
        : 'O que você está buscando resolver neste momento?',
      criterio: 'Necessidade compreendida, sem pedir dados desnecessários.',
    },
    {
      id: uid('atd'),
      titulo: 'Esclarecer e orientar',
      icone: 'eye',
      objetivo: 'Responder às dúvidas e objeções com clareza, respeito e informações verificáveis.',
      mensagem: 'Entendo sua dúvida. Posso explicar como funciona [serviço] e o que está incluído?',
      criterio: 'Dúvida respondida e próximo passo combinado.',
    },
    {
      id: uid('atd'),
      titulo: med ? 'Convidar ao agendamento' : 'Apresentar o próximo passo',
      icone: 'arrow',
      objetivo: med
        ? 'Informar condições, localização e horários para a pessoa decidir sobre o agendamento.'
        : 'Conectar a solução ao que a pessoa procura e apresentar uma proposta clara.',
      mensagem: med
        ? 'Temos [opções de horário]. Alguma delas faz sentido para você?'
        : 'Com base no que conversamos, faz sentido seguir para [proposta/reunião/compra]?',
      criterio: med ? 'Horário e condições confirmados.' : 'Proposta ou ação seguinte confirmada.',
    },
    {
      id: uid('atd'),
      titulo: 'Confirmar e acompanhar',
      icone: 'clock',
      objetivo: 'Confirmar os combinados e retomar contatos no prazo autorizado e acordado.',
      mensagem:
        'Passando para confirmar [combinado]. Se preferir outro momento ou não quiser receber retornos, me avise.',
      criterio: 'Contato com próxima ação, prazo e responsável no CRM.',
    },
    {
      id: uid('atd'),
      titulo: 'Converter e cuidar',
      icone: 'check',
      objetivo: med
        ? 'Registrar comparecimento e atendimento realizado, colher feedback e orientar próximos contatos administrativos.'
        : 'Confirmar pagamento ou contratação, orientar a entrega e acompanhar a experiência.',
      mensagem:
        'Está tudo certo com [próximo passo]. Há alguma dúvida de funcionamento em que a equipe possa ajudar?',
      criterio:
        'Resultado registrado; venda ou atendimento realizado separado de simples agendamento.',
    },
  ].map((step) => ({ ...step, responsavel: '', sla: '' }));
  return s.atendimento;
}
export function leadJourneySectionHTML(s, ro = false) {
  const a = initLeadJourney(s),
    disabled = ro ? 'disabled' : '';
  return `<section class="onb-lp-sec marketing-workshop journey-workshop" id="lp-atendimento"><div class="workshop-heading"><div><span class="workshop-kicker">05 / DO PRIMEIRO CONTATO À CONVERSÃO</span><h2>O anúncio abre a porta.<br><em>O atendimento conduz.</em></h2><p>Combine a experiência, os responsáveis e o critério de passagem de cada etapa.</p></div><div class="workshop-symbol">${ICON.users}</div></div>
    <div class="lead-journey-map">${a.etapas.map((step, i) => `<article><span>0${i + 1}</span><i>${ICON[step.icone] || ICON.arrow}</i><h3>${esc(step.titulo)}</h3><p>${esc(step.criterio)}</p></article>`).join('')}</div>
    <div class="service-agreement"><label class="workshop-field"><span>Horários e canais de atendimento</span><input data-journey-setting="horarios" value="${esc(a.horarios || '')}" placeholder="Dias, horários e WhatsApp / CRM" ${disabled}></label><label class="workshop-field"><span>Prazo desejado para a primeira resposta</span><input data-journey-setting="primeiraResposta" value="${esc(a.primeiraResposta || '')}" placeholder="Definir um SLA possível dentro do horário de atendimento" ${disabled}></label><label class="workshop-field"><span>Rotina de retorno / follow-up</span><input data-journey-setting="retornos" value="${esc(a.retornos || '')}" placeholder="Quem retorna, quando e como respeitar a preferência do contato" ${disabled}></label></div>
    <div class="journey-playbook">${a.etapas.map((step, i) => `<details><summary><span>0${i + 1}</span>${esc(step.titulo)}<small>${esc(step.responsavel || 'Definir responsável')}</small></summary><div class="workshop-fields"><label class="workshop-field"><span>Nome da etapa</span><input data-journey="${i}" data-journey-key="titulo" value="${esc(step.titulo)}" ${disabled}></label><label class="workshop-field"><span>Responsável</span><input data-journey="${i}" data-journey-key="responsavel" value="${esc(step.responsavel)}" ${disabled}></label><label class="workshop-field"><span>Prazo / SLA</span><input data-journey="${i}" data-journey-key="sla" value="${esc(step.sla)}" placeholder="Prazo combinado" ${disabled}></label><label class="workshop-field"><span>Critério de passagem / registro no CRM</span><textarea data-journey="${i}" data-journey-key="criterio" ${disabled}>${esc(step.criterio)}</textarea></label><label class="workshop-field"><span>O que fazer</span><textarea data-journey="${i}" data-journey-key="objetivo" ${disabled}>${esc(step.objetivo)}</textarea></label><label class="workshop-field"><span>Exemplo de mensagem · adapte antes de usar</span><textarea data-journey="${i}" data-journey-key="mensagem" ${disabled}>${esc(step.mensagem)}</textarea></label></div></details>`).join('')}</div>
    <div class="journey-measure"><span>O QUE ACOMPANHAR</span><b>Tempo de resposta</b>${ICON.arrow}<b>Contatos respondidos</b>${ICON.arrow}<b>Próximos passos aceitos</b>${ICON.arrow}<b>Clientes pagantes</b></div>${isMedicalNiche(s.estrategia?.nicho) ? '<p class="workshop-caption">A recepção orienta o fluxo administrativo. Dúvidas clínicas são encaminhadas à equipe assistencial. Não registre dados de pacientes neste material de marketing.</p>' : ''}</section>`;
}
export function bindLeadJourney(host, s, save) {
  const a = initLeadJourney(s);
  host.querySelectorAll('[data-journey-setting]').forEach(
    (el) =>
      (el.oninput = () => {
        a[el.dataset.journeySetting] = el.value;
        save();
      }),
  );
  host.querySelectorAll('[data-journey]').forEach(
    (el) =>
      (el.oninput = () => {
        a.etapas[el.dataset.journey][el.dataset.journeyKey] = el.value;
        a.personalizado = true;
        save();
      }),
  );
}
export function leadJourneySlideHTML(s, part = 0) {
  const a = initLeadJourney(s),
    steps = a.etapas.slice(part * 3, part * 3 + 3);
  return `<div class="workshop-slide journey-slide"><span class="workshop-kicker">ATENDIMENTO / PARTE ${part + 1}</span><h2>${part === 0 ? 'Do lead à conversa.<br><em>Escutar antes de oferecer.</em>' : 'Da conversa à conversão.<br><em>Conduzir e acompanhar.</em>'}</h2><div class="journey-slide-steps">${steps.map((step, i) => `<article><div><span>0${part * 3 + i + 1}</span>${ICON[step.icone] || ICON.arrow}</div><h3>${esc(step.titulo)}</h3><p>${text(excerpt(step.objetivo, 100))}</p><blockquote>“${text(excerpt(step.mensagem, 140))}”</blockquote><footer><span>${esc(step.responsavel || 'Responsável a definir')}</span><small>${esc(step.sla || 'Combinar prazo de atendimento')}</small></footer></article>`).join('')}</div><p class="workshop-caption">${part === 0 ? 'Combinado da primeira resposta: ' + esc(a.primeiraResposta || 'definir um SLA viável com a equipe.') : 'Acompanhe o que virou resultado efetivo. Agendamento e contato não são receita realizada.'}</p></div>`;
}
export function journeyReportBlocks(s) {
  const a = s.atendimento;
  if (!a) return [];
  return [
    `<div class="blk"><h3>JORNADA DE ATENDIMENTO</h3><p>Horários: ${text(a.horarios)} · Primeira resposta: ${text(a.primeiraResposta)} · Retornos: ${text(a.retornos)}</p></div>`,
    ...a.etapas.map(
      (step, i) =>
        `<div class="blk"><h4>${i + 1}. ${esc(step.titulo)}</h4><p>${text(step.objetivo)}</p><p><b>Exemplo:</b> ${text(step.mensagem)}</p><p><b>Responsável:</b> ${text(step.responsavel)} · <b>Prazo:</b> ${text(step.sla)}<br><b>Critério:</b> ${text(step.criterio)}</p></div>`,
    ),
  ];
}
