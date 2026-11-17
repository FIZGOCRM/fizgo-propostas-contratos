import { esc, brlShort, num } from './util.js';
import { ICON } from './icons.js';
import { toast } from './ui.js';

import {
  SCENARIOS,
  scenarioPremises,
  calculateTraffic,
  trafficScenarios,
} from './traffic-model.js';
export {
  SCENARIOS,
  scenarioPremises,
  calculateTraffic,
  trafficScenarios,
} from './traffic-model.js';

const display = (value) =>
  value == null || !Number.isFinite(value)
    ? '—'
    : value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const currency = (value) => (value == null ? '—' : brlShort(value));

export function trafficResultsHTML(s, { slide = false } = {}) {
  const t = s.trafego || {},
    base = calculateTraffic(t),
    scenarios = trafficScenarios(t),
    max = Math.max(1, ...scenarios.map((r) => r.revenue || 0));
  return `<div class="traffic-result-kpis"><article><span>INVESTIMENTO TOTAL</span><b>${currency(base.investment)}</b><small>${base.costsReady ? 'Mídia + honorários + outros custos' : 'Total parcial · complete os custos'}</small></article><article><span>ROAS ESTIMADO</span><b>${display(base.roas)}${base.roas === null ? '' : '×'}</b><small>Receita estimada / verba de mídia</small></article><article><span>ROI DE MARKETING</span><b>${display(base.roi)}${base.roi === null ? '' : '%'}</b><small>${base.margin === null ? 'Informe a margem de contribuição' : !base.costsReady ? 'Complete os custos do período' : 'Após custos de marketing · cenário base'}</small></article><article><span>PONTO DE EQUILÍBRIO</span><b>${base.breakEven === null ? '—' : base.breakEven}<em>${base.breakEven === null ? '' : ' clientes'}</em></b><small>${base.margin === null ? 'Depende da margem informada' : !base.costsReady ? 'Complete os custos do período' : base.margin === 0 ? 'Margem zero não cobre o investimento' : 'Conversões pagas para cobrir o marketing'}</small></article></div>
    <div class="traffic-scenario-board">${scenarios.map((r) => `<article class="traffic-scenario ${r.id === 'base' ? 'is-base' : ''}"><div><span>${r.label}</span><small>Premissa de simulação</small></div><b>${currency(r.revenue)}</b><p>Receita estimada</p><div class="traffic-revenue-track"><i style="width:${((r.revenue || 0) / max) * 100}%"></i></div><dl><div><dt>Contatos</dt><dd>≈ ${display(r.leads)}</dd></div><div><dt>Clientes pagantes</dt><dd>≈ ${display(r.conversions)}</dd></div><div><dt>Saldo após marketing</dt><dd>${currency(r.net)}</dd></div></dl></article>`).join('')}</div>
    ${slide ? '' : `<div class="traffic-base-summary"><span>Custo de aquisição no cenário base: <b>${currency(base.cac)}</b> por cliente pagante.</span><span>${base.targetConversions !== null ? `Para a meta informada: ${base.targetConversions} novos clientes · ${base.targetLeads === null ? 'definir conversão' : base.targetLeads + ' contatos estimados'}.` : 'Defina o objetivo financeiro para calcular o volume necessário.'}</span></div>`}`;
}
export function trafficSectionHTML(s, ro = false) {
  const t = (s.trafego ||= {}),
    disabled = ro ? 'disabled' : '';
  const input = (label, key, help = '', max = '') =>
    `<label class="workshop-field"><span>${label}</span>${ro ? `<div class="workshop-read-value">${t[key] == null || t[key] === '' ? 'A informar' : ['taxaConversao', 'margemPct'].includes(key) ? display(num(t[key])) + '%' : currency(num(t[key]))}</div>` : `<input type="number" min="0" ${max ? `max="${max}"` : ''} step="any" data-sim-field="${key}" value="${esc(t[key] ?? '')}">`}${help ? `<small>${help}</small>` : ''}</label>`;
  return `<section class="onb-lp-sec marketing-workshop traffic-workshop" id="lp-trafego"><div class="workshop-heading"><div><span class="workshop-kicker">04 / ALINHAMENTO DE TRÁFEGO</span><h2>Para onde vamos.<br><em>Com quais premissas.</em></h2><p>Compare cenários antes de definir o investimento e a rotina comercial.</p></div><span class="estimate-badge">ESTIMATIVA · RESULTADO NÃO PROMETIDO</span></div>
    <div class="traffic-controls">${input('Verba mensal de mídia (R$)', 'investimentoMensal')}${input('Honorários da agência (R$)', 'honorarios')}${input('Ferramentas e outros custos (R$)', 'outrosCustos')}${input('Ticket médio por cliente pagante (R$)', 'ticketMedio')}${input('Custo por contato / CPL (R$)', 'cplEstimado', 'Premissa a validar; precisa ser maior que zero.')}${input('Contatos que viram clientes pagantes (%)', 'taxaConversao', 'Considere vendas ou atendimentos efetivamente realizados.', '100')}${input('Margem de contribuição antes do marketing (%)', 'margemPct', 'Desconte custos variáveis, taxas e impostos da venda.', '100')}</div>
    <div class="traffic-live-results">${trafficResultsHTML(s)}</div>
    <details class="workshop-details"><summary>Revisar as premissas dos três cenários</summary><p>Os cenários conservador e otimista começam com variações ilustrativas do CPL e da conversão. Edite com o histórico e a capacidade do cliente. Não são benchmarks do mercado.</p><div class="scenario-premises">${SCENARIOS.map(
      ([id, label]) => {
        const v = scenarioPremises(t, id);
        return `<article><h3>${label}</h3><label>CPL (R$)<input type="number" min="0" step="any" data-sim-scenario="${id}" data-sim-key="cplEstimado" value="${v.cplEstimado ?? ''}" ${disabled}></label><label>Conversão em cliente pagante (%)<input type="number" min="0" max="100" step="any" data-sim-scenario="${id}" data-sim-key="taxaConversao" value="${v.taxaConversao ?? ''}" ${disabled}></label></article>`;
      },
    ).join(
      '',
    )}</div>${ro ? '' : '<button class="btn btn-sm" data-sim-reset>Restaurar variações ilustrativas</button>'}</details>
    <details class="workshop-details"><summary>Alinhar objetivo, destino do lead e fontes</summary><div class="workshop-fields">${input('Faturamento mensal atual (R$)', 'faturamentoAtual')}${input('Meta de faturamento mensal (R$)', 'expectativaFaturamento')}<label class="workshop-field"><span>Canal de conversão e região prioritária</span><textarea data-sim-text="destino" ${disabled} placeholder="Ex.: Google e Meta → WhatsApp da recepção · Três Lagoas">${esc(t.destino || '')}</textarea></label><label class="workshop-field"><span>Fontes e período das premissas / capacidade de atendimento</span><textarea data-sim-text="observacoes" ${disabled} placeholder="De onde vêm CPL, ticket e conversão? Quantos novos clientes cabem na operação?">${esc(t.observacoes || '')}</textarea></label></div></details>
    <details class="workshop-details"><summary>Como os resultados são calculados</summary><p>Contatos = mídia ÷ CPL. Clientes pagantes = contatos × conversão. Receita = clientes × ticket. ROAS = receita ÷ mídia. Contribuição = receita × margem. Saldo = contribuição − investimento total de marketing. ROI de marketing = saldo ÷ investimento total de marketing × 100.</p><p>O saldo usa a margem e os custos informados; não representa lucro contábil. Sem margem ou custos completos, o ROI fica a preencher. Informe zero quando um custo não se aplicar. Fonte metodológica: <a href="https://support.google.com/google-ads/answer/1722066?hl=pt-BR" target="_blank" rel="noopener">Google Ads · retorno do investimento</a>.</p></details>
    ${ro ? '' : `<button class="btn btn-go" data-sim-snapshot>${ICON.check} Registrar cenário discutido</button>`}<p class="workshop-caption" data-sim-saved>${t.historicoCenarios?.length ? `${t.historicoCenarios.length} cenário(s) registrado(s) com suas premissas.` : 'Registre a combinação discutida na reunião para comparar com os resultados do próximo ciclo.'}</p></section>`;
}
export function bindTrafficScenario(host, s, save, rerender) {
  const t = (s.trafego ||= {});
  const update = () =>
    host
      .querySelectorAll('.traffic-live-results')
      .forEach(
        (el) => (el.innerHTML = trafficResultsHTML(s, { slide: el.dataset.slide === 'true' })),
      );
  host.querySelectorAll('[data-sim-field],[data-sim-scenario]').forEach(
    (el) =>
      (el.oninput = () => {
        let value = el.value === '' ? null : Math.max(0, num(el.value));
        const key = el.dataset.simField || el.dataset.simKey;
        if (['taxaConversao', 'margemPct'].includes(key) && value !== null)
          value = Math.min(100, value);
        if (el.dataset.simScenario && el.dataset.simScenario !== 'base')
          ((t.cenarios ||= {})[el.dataset.simScenario] ||= {})[key] = value;
        else t[key] = value;
        delete t.validadoEm;
        save();
        update();
        host
          .querySelectorAll(
            `[data-sim-field="${key}"],[data-sim-scenario="base"][data-sim-key="${key}"]`,
          )
          .forEach((input) => {
            if (input !== el) input.value = t[key] ?? '';
          });
        host.querySelectorAll('[data-sim-scenario]').forEach((input) => {
          if (input !== el)
            input.value =
              scenarioPremises(t, input.dataset.simScenario)[input.dataset.simKey] ?? '';
        });
      }),
  );
  host.querySelectorAll('[data-sim-text]').forEach(
    (el) =>
      (el.oninput = () => {
        t[el.dataset.simText] = el.value;
        save();
      }),
  );
  host.querySelector('[data-sim-reset]')?.addEventListener('click', () => {
    delete t.cenarios;
    save();
    rerender();
  });
  host.querySelector('[data-sim-snapshot]')?.addEventListener('click', () => {
    if (!calculateTraffic(t).ready)
      return toast('Informe CPL válido, conversão e ticket para registrar o cenário.', 'warn');
    (t.historicoCenarios ||= []).push({
      em: new Date().toISOString(),
      por: s.estrategia?.validador || s.responsavelFizgo || '',
      premissas: structuredClone(
        Object.fromEntries(Object.entries(t).filter(([key]) => key !== 'historicoCenarios')),
      ),
      resultados: trafficScenarios(t),
    });
    save();
    host.querySelector('[data-sim-saved]').textContent =
      'Cenário registrado com as premissas e os resultados estimados.';
    toast('Cenário da reunião registrado.');
  });
}
export function trafficSlideHTML(s, editable = false) {
  return `<div class="workshop-slide traffic-slide"><span class="workshop-kicker">TRÁFEGO / CENÁRIOS</span><h2>Resultado estimado.<br><em>Premissas à vista.</em></h2><span class="estimate-badge">SIMULAÇÃO · NÃO É GARANTIA</span><div class="traffic-live-results" data-slide="true">${trafficResultsHTML(s, { slide: true })}</div>${
    editable
      ? `<div class="slide-sim-controls">${[
          ['Verba de mídia', 'investimentoMensal'],
          ['CPL', 'cplEstimado'],
          ['Conversão (%)', 'taxaConversao'],
          ['Ticket médio', 'ticketMedio'],
        ]
          .map(
            ([label, key]) =>
              `<label>${label}<input type="number" min="0" step="any" data-sim-field="${key}" value="${esc(s.trafego?.[key] ?? '')}"></label>`,
          )
          .join('')}</div>`
      : '<p class="workshop-caption">A receita depende das premissas, da execução das campanhas e da conversão do atendimento. ROI considera a margem informada.</p>'
  }</div>`;
}
export function trafficReportHTML(s) {
  const t = s.trafego || {},
    base = calculateTraffic(t);
  const cost = (key, value) => (t[key] == null || t[key] === '' ? 'A informar' : currency(value));
  return `<div class="blk"><h3>CENÁRIOS DE TRÁFEGO · ESTIMATIVAS</h3><p>Mídia: ${currency(base.media)} · Honorários: ${cost('honorarios', base.fee)} · Outros custos: ${cost('outrosCustos', base.other)} · Ticket: ${currency(base.ticket)} · Margem antes do marketing: ${display(base.margin)}${base.margin == null ? '' : '%'}</p><table class="ct-table"><thead><tr><th>Cenário</th><th>CPL / conversão</th><th>Clientes pagantes</th><th>Receita estimada</th><th>ROAS</th><th>ROI marketing</th></tr></thead><tbody>${trafficScenarios(
    t,
  )
    .map(
      (r) =>
        `<tr><td>${r.label}</td><td>${currency(r.cpl)} / ${display(r.conversionRate)}${r.conversionRate == null ? '' : '%'}</td><td>≈ ${display(r.conversions)}</td><td>${currency(r.revenue)}</td><td>${display(r.roas)}${r.roas == null ? '' : '×'}</td><td>${display(r.roi)}${r.roi == null ? '' : '%'}</td></tr>`,
    )
    .join(
      '',
    )}</tbody></table><p><small>Simulações, sem promessa de resultado. ROI de marketing = (receita × margem − mídia − honorários − outros custos) ÷ investimento de marketing. ${esc(t.observacoes || '')}</small></p></div>`;
}
