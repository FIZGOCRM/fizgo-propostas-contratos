import { esc, brlShort, excerpt } from './util.js';
import { ICON } from './icons.js';

const text = (value) => esc(value || '').replace(/\n/g, '<br>');
const n = (value) =>
  value === '' || value == null
    ? null
    : Number.isFinite(Number(value))
      ? Math.max(0, Number(value))
      : null;
const amount = (value) => (value == null ? '—' : brlShort(value));
const count = (value) =>
  value == null ? '—' : value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
export function parseLegacyMetric(value) {
  if (typeof value === 'number') return n(value);
  const s = String(value || '').trim();
  if (!/^(?:R\$\s*)?\d+(?:\.\d{3})*(?:,\d+)?$/.test(s)) return null;
  return n(
    s
      .replace(/^R\$\s*/, '')
      .replace(/\./g, '')
      .replace(',', '.'),
  );
}
export function initAlignment(s) {
  const a = (s.alinhamento45 ||= {});
  a.indicadores ||= {
    atual: {
      investimento: parseLegacyMetric(a.investidoPeriodo),
      leads: parseLegacyMetric(a.leadsPeriodo),
      conversoes: parseLegacyMetric(a.vendasPeriodo),
      receita: parseLegacyMetric(a.faturamentoPeriodo),
    },
    anterior: {},
  };
  a.indicadores.atual ||= {};
  a.indicadores.anterior ||= {};
  return a;
}
export function alignmentMetrics(s) {
  const a = initAlignment(s),
    current = Object.fromEntries(Object.entries(a.indicadores.atual).map(([k, v]) => [k, n(v)]));
  return {
    ...current,
    cpl:
      current.leads > 0 && current.investimento != null
        ? current.investimento / current.leads
        : null,
    conversao:
      current.leads > 0 && current.conversoes != null
        ? (current.conversoes / current.leads) * 100
        : null,
    roas:
      current.investimento > 0 && current.receita != null
        ? current.receita / current.investimento
        : null,
  };
}
const metrics = [
  ['investimento', 'Investimento em mídia', true],
  ['leads', 'Contatos recebidos', false],
  ['conversoes', 'Clientes pagantes / atendidos', false],
  ['receita', 'Receita atribuída', true],
];
export function alignmentResultsHTML(s) {
  const a = initAlignment(s),
    m = alignmentMetrics(s);
  return `<div class="alignment-kpis">${metrics
    .map(
      ([key, label, currency]) =>
        `<article><span>${label}</span><b>${currency ? amount(m[key]) : count(m[key])}</b><div class="alignment-compare">${[
          'anterior',
          'atual',
        ]
          .map((period) => {
            const v = n(a.indicadores[period][key]),
              max = Math.max(1, ...['anterior', 'atual'].map((p) => n(a.indicadores[p][key]) || 0));
            return `<div><small>${period === 'atual' ? 'Atual' : 'Anterior'}</small><i style="--value:${((v || 0) / max) * 100}%" class="${v === null ? 'is-empty' : ''}"></i><span>${currency ? amount(v) : count(v)}</span></div>`;
          })
          .join('')}</div></article>`,
    )
    .join(
      '',
    )}</div><div class="alignment-ratios"><span>CPL observado <b>${amount(m.cpl)}</b></span><span>Conversão observada <b>${count(m.conversao)}${m.conversao === null ? '' : '%'}</b></span><span>ROAS observado <b>${count(m.roas)}${m.roas === null ? '' : '×'}</b></span><small>Dados do período informado · ${esc(a.fonteIndicadores || 'registre a fonte e confira a atribuição')}</small></div>`;
}
export function alignmentSectionHTML(s, ro = false) {
  const a = initAlignment(s),
    disabled = ro ? 'disabled' : '';
  return `<section class="onb-lp-sec marketing-workshop alignment-workshop" id="lp-alinhamento"><div class="workshop-heading"><div><span class="workshop-kicker">CICLO / RESULTADOS E APRENDIZADOS</span><h2>O que os números dizem.<br><em>O que vamos decidir.</em></h2><p>Compare períodos, identifique gargalos e combine as ações do próximo ciclo.</p></div><div class="workshop-symbol">${ICON.trending}</div></div><div class="alignment-live-results">${alignmentResultsHTML(s)}</div>
    <details class="workshop-details"><summary>Preencher números e fonte dos períodos</summary><div class="alignment-inputs">${['anterior', 'atual'].map((period) => `<article><h3>Período ${period}</h3>${metrics.map(([key, label]) => `<label class="workshop-field"><span>${label}</span><input type="number" min="0" step="any" data-cycle-period="${period}" data-cycle-metric="${key}" value="${esc(a.indicadores[period][key] ?? '')}" ${disabled}></label>`).join('')}</article>`).join('')}</div><label class="workshop-field"><span>Fonte, datas e critério de atribuição</span><input data-cycle-field="fonteIndicadores" value="${esc(a.fonteIndicadores || '')}" placeholder="Ex.: CRM + plataforma de anúncios · datas do ciclo · vendas atribuídas" ${disabled}></label></details>
    <div class="alignment-decisions">${[
      ['resultadosDestaque', 'Manter e aprofundar', 'O que funcionou e por quê?', 'check'],
      [
        'melhoriasAplicadas',
        'Corrigir e aprender',
        'Onde houve perda e o que precisa mudar?',
        'settings',
      ],
      [
        'acoesProximos45',
        'Testar no próximo ciclo',
        'Qual hipótese, qual ação e como medir?',
        'trending',
      ],
    ]
      .map(
        ([key, title, placeholder, icon]) =>
          `<article><i>${ICON[icon]}</i><h3>${title}</h3><textarea data-cycle-field="${key}" rows="4" placeholder="${placeholder}" ${disabled}>${esc(a[key] || '')}</textarea></article>`,
      )
      .join('')}</div>
    <div class="workshop-fields"><label class="workshop-field"><span>Compromissos do cliente</span><textarea data-cycle-field="contribuicaoCliente" ${disabled}>${esc(a.contribuicaoCliente || '')}</textarea></label><label class="workshop-field"><span>Feedback e pontos de melhoria</span><textarea data-cycle-feedback ${disabled}>${esc(s.satisfacao?.relatoInsatisfacao || '')}</textarea></label><label class="workshop-field"><span>Responsável pelo plano</span><input data-cycle-field="responsavelPlano" value="${esc(a.responsavelPlano || '')}" ${disabled}></label><label class="workshop-field"><span>Prazo das ações</span><input type="date" data-cycle-field="prazoPlano" value="${esc(a.prazoPlano || '')}" ${disabled}></label></div></section>`;
}
export function bindAlignment(host, s, save) {
  const a = initAlignment(s);
  host.querySelectorAll('[data-cycle-metric]').forEach(
    (el) =>
      (el.oninput = () => {
        a.indicadores[el.dataset.cyclePeriod][el.dataset.cycleMetric] = n(el.value);
        save();
        host
          .querySelectorAll('.alignment-live-results')
          .forEach((out) => (out.innerHTML = alignmentResultsHTML(s)));
      }),
  );
  host.querySelectorAll('[data-cycle-field]').forEach(
    (el) =>
      (el.oninput = () => {
        a[el.dataset.cycleField] = el.value;
        save();
      }),
  );
  host.querySelector('[data-cycle-feedback]')?.addEventListener('input', (event) => {
    (s.satisfacao ||= {}).relatoInsatisfacao = event.target.value;
    save();
  });
}
export function alignmentSlideHTML(s) {
  return `<div class="workshop-slide alignment-slide"><span class="workshop-kicker">ALINHAMENTO / EVIDÊNCIAS DO CICLO</span><h2>Resultados à vista.<br><em>Decisões com contexto.</em></h2>${alignmentResultsHTML(s)}<p class="workshop-caption">Compare contatos, clientes pagantes e receita com o mesmo período e critério de atribuição. Campo vazio significa dado ainda não informado.</p></div>`;
}
export function alignmentPlanSlideHTML(s) {
  const a = initAlignment(s);
  return `<div class="workshop-slide cycle-plan-slide"><span class="workshop-kicker">ALINHAMENTO / PRÓXIMO CICLO</span><h2>Um aprendizado.<br><em>Uma próxima ação.</em></h2><div class="cycle-plan-grid">${[
    ['01', 'Manter', a.resultadosDestaque],
    ['02', 'Ajustar', a.melhoriasAplicadas || a.falhasIdentificadas],
    ['03', 'Testar', a.acoesProximos45],
  ]
    .map(
      ([number, title, value]) =>
        `<article><span>${number}</span><h3>${title}</h3><p>${text(excerpt(value, 200)) || 'Definir na reunião com o cliente.'}</p></article>`,
    )
    .join(
      '',
    )}</div><div class="cycle-plan-commitment"><span>Responsável <b>${esc(a.responsavelPlano || 'A definir')}</b></span><span>Prazo <b>${esc(a.prazoPlano || 'A combinar')}</b></span><span>Próxima reunião <b>${esc(s.proximaReuniao || 'A combinar')}</b></span></div></div>`;
}
