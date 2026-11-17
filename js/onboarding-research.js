import { esc } from './util.js';
import { RESEARCH_FIELDS } from './onboarding-schema.js';
import { ICON } from './icons.js';

export const RESEARCH_DECISIONS = {
  pendente: { label: 'A validar', icon: 'clock' },
  aprovado: { label: 'OK com o cliente', icon: 'check' },
  ajustar: { label: 'Precisa ajustar', icon: 'pen' },
  descartado: { label: 'Descartado', icon: 'x' },
};
export const researchDecision = (r) =>
  RESEARCH_DECISIONS[r?.decisao] || RESEARCH_DECISIONS.pendente;
export function researchSummary(strategy) {
  const values = RESEARCH_FIELDS.map(([id]) => strategy.pesquisa?.[id] || {});
  return {
    preparados: values.filter((r) => r.texto?.trim()).length,
    evidencias: values.filter(
      (r) => r.status === 'Evidência' && r.texto?.trim() && r.fonte?.trim() && r.data
    ).length,
    validados: values.filter((r) => r.decisao === 'aprovado').length,
    ajustes: values.filter((r) => r.decisao === 'ajustar').length,
  };
}
export function setResearchDecision(strategy, id, decision, who) {
  if (!RESEARCH_FIELDS.some(([key]) => key === id) || !RESEARCH_DECISIONS[decision])
    throw Error('Decisão inválida.');
  const r = (strategy.pesquisa[id] ||= {});
  if (decision !== 'pendente') {
    if (!r.texto?.trim()) throw Error('Registre o achado antes de validar.');
    if (!String(who || '').trim()) throw Error('Informe quem está validando pelo cliente.');
    if (r.status === 'Evidência' && (!r.fonte?.trim() || !r.data))
      throw Error('Uma evidência precisa de fonte e data da consulta.');
    if (['ajustar', 'descartado'].includes(decision) && !r.observacao?.trim())
      throw Error('Registre o motivo ou ajuste solicitado.');
  }
  const event = {
    decisao: decision,
    por: String(who || '').trim(),
    em: new Date().toISOString(),
    observacao: r.observacao || '',
    achado: {
      texto: r.texto || '',
      fonte: r.fonte || '',
      data: r.data || '',
      natureza: r.status || 'Hipótese a validar',
    },
  };
  (r.historicoValidacoes ||= []).push(event);
  Object.assign(r, { decisao: decision, validadoPor: event.por, validadoEm: event.em });
  return r;
}
export function invalidateResearchDecision(r) {
  // Edição do achado ou da fonte exige nova decisão; conserva o histórico anterior.
  if (r.decisao && r.decisao !== 'pendente') {
    r.decisao = 'pendente';
    delete r.validadoPor;
    delete r.validadoEm;
  }
}
const text = (value) => esc(value || '').replace(/\n/g, '<br>');
export function researchCardsHTML(strategy, ro) {
  const stats = researchSummary(strategy);
  return `<div class="research-overview"><div><span>PREPARADO PELA EQUIPE</span><b>${stats.preparados}<small> / 4 blocos</small></b></div><div><span>COM FONTE E DATA</span><b>${stats.evidencias}<small> evidências</small></b></div><div><span>VALIDADO COM O CLIENTE</span><b>${stats.validados}<small> / 4 decisões</small></b></div><div><span>EM REVISÃO</span><b>${stats.ajustes}<small> ajustes</small></b></div></div>
    <div class="research-process"><span>01 · O que pesquisamos</span>${ICON.arrow}<span>02 · O que encontramos</span>${ICON.arrow}<span>03 · O que validamos</span>${ICON.arrow}<span>04 · O foco escolhido</span></div>
    ${!ro ? `<label class="onb-lp-field research-validator"><span>Quem valida pelo cliente nesta reunião?</span><input data-strategy="validador" value="${esc(strategy.validador || '')}" placeholder="Nome do participante que está tomando a decisão"></label>` : ''}
    <div class="strategy-research">${RESEARCH_FIELDS.map(([id, title, help]) => {
      const r = strategy.pesquisa[id] || {},
        d = researchDecision(r);
      const field = (label, key, rows = 3) =>
        `<label class="onb-lp-field"><span>${esc(label)}</span><textarea rows="${rows}" data-research="${id}" data-key="${key}">${esc(r[key] || '')}</textarea></label>`;
      return `<article class="onb-lp-card research-card" data-decision="${esc(r.decisao || 'pendente')}"><div class="research-card-head"><h3>${title}</h3><span class="research-status">${ICON[d.icon] || ''} ${d.label}</span></div><p class="small">${help}</p>
        ${ro ? `<div class="research-finding">${r.texto ? text(r.texto) : '<p class="research-empty">Pesquisa ainda em preparação.</p>'}</div><div class="research-source"><b>${esc(r.status || 'Hipótese a validar')}</b><span>Fonte: ${text(r.fonte || 'Não informada')}</span><span>Consulta: ${esc(r.data || 'Não informada')}</span></div>` : `${field('Síntese / o que encontramos', 'texto')}<div class="onb-lp-formgrid">${field('Fonte / link e recorte pesquisado', 'fonte', 2)}<label class="onb-lp-field"><span>Data da consulta</span><input type="date" data-research="${id}" data-key="data" value="${esc(r.data || '')}"></label></div><label class="onb-lp-field"><span>Natureza do achado</span><select data-research="${id}" data-key="status"><option ${r.status !== 'Evidência' ? 'selected' : ''}>Hipótese a validar</option><option ${r.status === 'Evidência' ? 'selected' : ''}>Evidência</option></select></label>`}
        ${
          ro
            ? r.observacao
              ? `<div class="research-feedback"><b>Decisão e próximos ajustes</b><p>${text(r.observacao)}</p></div>`
              : ''
            : `${field('Comentário do cliente / ajuste / próximo passo', 'observacao', 2)}<div class="research-decisions" aria-label="Validação de ${esc(title)}">${[
                ['aprovado', 'check', 'OK'],
                ['ajustar', 'pen', 'Ajustar'],
                ['descartado', 'x', 'Descartar'],
                ['pendente', 'clock', 'A validar'],
              ]
                .map(
                  ([value, icon, label]) =>
                    `<button type="button" class="btn btn-sm ${r.decisao === value ? 'is-selected' : ''}" data-research-decision="${value}" data-research-id="${id}" aria-pressed="${r.decisao === value}">${ICON[icon] || ''} ${label}</button>`
                )
                .join('')}</div>`
        }
        ${r.validadoEm ? `<p class="research-signoff">${esc(r.validadoPor)} · ${new Date(r.validadoEm).toLocaleDateString('pt-BR')} · ${d.label}</p>` : ''}
      </article>`;
    }).join('')}</div>`;
}
export function researchDecisionText(r) {
  return `${researchDecision(r).label}${r.validadoPor ? ' · ' + r.validadoPor : ''}${r.observacao ? '\nComentário: ' + r.observacao : ''}`;
}

export function researchSlideHTML(session, slide) {
  const r = session.estrategia?.pesquisa?.[slide.campoPesquisa] || {},
    d = researchDecision(r);
  return `<div class="research-presentation-slide" data-decision="${esc(r.decisao || 'pendente')}"><div class="research-slide-kicker">INTELIGÊNCIA DE MERCADO <span>/</span> ${esc(r.status || 'Hipótese a validar')}</div><h2>${esc(slide.titulo)}</h2><div class="research-slide-grid"><article><span>O QUE ENCONTRAMOS</span><p>${text(slide.conteudo || r.texto)}</p><footer><b>Fonte e recorte</b><small>${text(r.fonte || 'Fonte ainda não registrada')}<br>Consulta: ${esc(r.data || 'Não informada')}</small></footer></article><aside><span class="research-status">${ICON[d.icon] || ''} ${d.label}</span><h3>O que isso significa<br>para o seu negócio?</h3><p>${text(r.observacao || 'Vamos discutir este achado e registrar a decisão do cliente no estudo.')}</p>${r.validadoPor ? `<small>Validação: ${esc(r.validadoPor)}</small>` : '<small>A decisão do cliente será registrada na reunião.</small>'}</aside></div></div>`;
}
