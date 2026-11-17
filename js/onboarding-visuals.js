import { esc, num } from './util.js';
import { ICON } from './icons.js';
import { intakeProgress } from './intake-data.js';
import { NICHOS, RESEARCH_FIELDS } from './onboarding-schema.js';

function donut(values, labels, colors, { empty = 'A definir', caption = 'Distribuição' } = {}) {
  const total = values.reduce((a, b) => a + b, 0),
    denominator = Math.max(100, total);
  let offset = 0;
  const arcs = values
    .map((value, i) => {
      const part = (value / denominator) * 100,
        arc = `<circle cx="72" cy="72" r="56" pathLength="100" stroke="${colors[i]}" stroke-dasharray="${part} ${100 - part}" stroke-dashoffset="${-offset}"/>`;
      offset += part;
      return arc;
    })
    .join('');
  return `<div class="pn-donut" role="img" aria-label="${esc(labels.map((l, i) => l + ': ' + values[i] + '%').join(', '))}"><svg viewBox="0 0 144 144"><circle class="pn-ring-track" cx="72" cy="72" r="56"/>${total <= 100 ? arcs : ''}</svg><div><strong>${total > 100 ? 'Ajustar' : total ? total + '%' : empty}</strong><small>${esc(caption)}</small></div></div>`;
}
function mixHTML(s, ro) {
  const items = s.estrategia.distribuicao || [0, 0, 0],
    labels = ['Educação', 'Autoridade', 'Conversão'],
    colors = ['#A7F3BB', '#8EC8DF', '#D5B5F2'];
  const values = labels.map((_, i) => Math.max(0, Math.min(100, num(items[i]))));
  const sum = values.reduce((a, b) => a + b, 0);
  return `<div class="pn-mix-chart">${donut(values, labels, colors, { caption: 'do conteúdo' })}<div><div class="pn-chart-legend">${labels.map((label, i) => `<label><i style="background:${colors[i]}"></i><span>${label}</span><input type="number" min="0" max="100" step="1" data-content-share="${i}" aria-label="Percentual de ${label}" value="${values[i]}" ${ro ? 'disabled' : ''}><b>%</b></label>`).join('')}</div><p class="pn-mix-note ${sum > 100 ? 'has-error' : ''}" id="pn-mix-note">${sum > 100 ? 'A distribuição excede 100%. Ajuste os percentuais.' : sum === 100 ? 'Mix definido para validar com o cliente.' : `${100 - sum}% ainda a definir com o cliente.`}</p></div></div>`;
}
export function onboardingVisualHTML(s, ro = false) {
  const p = intakeProgress(s.entrada),
    st = s.estrategia,
    research = RESEARCH_FIELDS.filter(([id]) => st.pesquisa[id]?.texto?.trim()),
    evidence = research.filter(
      ([id]) => st.pesquisa[id].status === 'Evidência' && st.pesquisa[id].fonte?.trim()
    ),
    benchmarks = st.benchmarks.filter((b) => b.nome && b.analise);
  return `<section class="onb-lp-sec pn-intelligence" id="lp-inteligencia"><div class="pn-section-kicker">${ICON.sparkle} DOS DADOS À DIREÇÃO</div><div class="pn-intelligence-heading"><div><h2>A estratégia começa<br>com <em>boas perguntas.</em></h2><p>O cadastro organiza. A reunião transforma contexto em decisões.</p></div><a class="pn-intake-link" href="#/entrada/${esc(s.id)}">${p.complete ? ICON.check : ICON.file}<span>${p.complete ? 'Cadastro recebido' : 'Ficha de entrada'}<small>${p.complete ? 'Pronto para refinar no onboarding' : p.percent + '% preenchido · acompanhar cadastro'}</small></span>${ICON.arrow}</a></div>
    <div class="pn-insight-grid"><article><span>${ICON.file} ENTRADA</span><strong>${p.percent}<small>%</small></strong><p>${p.count} de ${p.total} etapas respondidas</p><progress max="100" value="${p.percent}" aria-label="Preenchimento do cadastro"></progress></article><article><span>${ICON.globe} MERCADO</span><strong>${research.length}<small> / 4</small></strong><p>Blocos de pesquisa preparados</p><div class="pn-mini-segments">${RESEARCH_FIELDS.map(([id]) => `<i class="${st.pesquisa[id]?.texto ? 'is-on' : ''}"></i>`).join('')}</div></article><article><span>${ICON.eye} BENCHMARK</span><strong>${benchmarks.length.toString().padStart(2, '0')}</strong><p>Concorrentes com análise registrada</p><small>${evidence.length} bloco(s) com evidência e fonte</small></article><article><span>${ICON.target} FOCO INICIAL</span><strong class="pn-focus-value">${esc(st.foco || 'Vamos definir juntos')}</strong><p>${esc(NICHOS[st.nicho]?.nome || 'Personalizado')}</p></article></div>
    <div class="pn-conversation-path">${[
      ['check', 'Cadastro', 'Organizar as informações', p.complete],
      ['globe', 'Pesquisa', 'Preparar contexto e oportunidades', research.length === 4],
      ['target', 'Direção', 'Validar foco e público', Boolean(st.focoValidadoEm)],
      ['trending', 'Plano de ação', 'Alinhar os próximos 90 dias', Boolean(s.metas?.validadoEm)],
    ]
      .map(
        ([ico, title, desc, done], i) =>
          `<div class="${done ? 'is-done' : ''}"><span>${done ? ICON.check : ICON[ico]}</span><small>0${i + 1}</small><h3>${title}</h3><p>${desc}</p></div>`
      )
      .join('')}</div>
    <div class="pn-decision-grid"><article class="pn-mix"><div class="pn-card-heading"><span>${ICON.layers}</span><div><small>ESTRATÉGIA EDITORIAL</small><h3>Conteúdo com intenção.</h3></div></div><p>Combine o papel de cada conteúdo antes de produzir.</p><div id="pn-content-mix">${mixHTML(s, ro)}</div></article><article class="pn-direction"><div class="pn-card-heading"><span>${ICON.target}</span><div><small>DECISÃO COMPARTILHADA</small><h3>Um foco. Um próximo passo.</h3></div></div><blockquote>${esc(st.foco || 'Qual frente do negócio merece nossa atenção neste primeiro ciclo?')}</blockquote><p>${esc(st.hipotese || 'Valide a oportunidade com o cliente. Registre o porquê do foco escolhido no estudo de mercado.')}</p><a href="#lp-estrategia" data-lp-jump="lp-estrategia">Abrir estudo e alinhar o foco ${ICON.arrow}</a></article></div>
    </section>`;
}
export function bindOnboardingVisuals(host, s, ro, save) {
  if (ro) return;
  function bind() {
    host.querySelectorAll('[data-content-share]').forEach(
      (el) =>
        (el.oninput = () => {
          const value = Math.max(0, Math.min(100, num(el.value)));
          (s.estrategia.distribuicao ||= [0, 0, 0])[Number(el.dataset.contentShare)] = value;
          delete s.estrategia.focoValidadoEm;
          save();
          const values = s.estrategia.distribuicao.map(num),
            sum = values.reduce((a, b) => a + b, 0);
          const note = host.querySelector('#pn-mix-note');
          note.textContent =
            sum > 100
              ? 'A distribuição excede 100%. Ajuste os percentuais.'
              : sum === 100
                ? 'Mix definido para validar com o cliente.'
                : `${100 - sum}% ainda a definir com o cliente.`;
          note.classList.toggle('has-error', sum > 100);
          const chart = host.querySelector('#pn-content-mix .pn-donut');
          const temp = document.createElement('div');
          temp.innerHTML = donut(
            values,
            ['Educação', 'Autoridade', 'Conversão'],
            ['#A7F3BB', '#8EC8DF', '#D5B5F2'],
            { caption: 'do conteúdo' }
          );
          chart.replaceWith(temp.firstElementChild);
        })
    );
  }
  bind();
}
