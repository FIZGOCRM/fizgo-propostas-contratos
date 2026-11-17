import {
  marketingSectionHTML,
  bindMarketingWorkshop,
  MARKETING_QUESTIONS,
} from '../marketing-workshop.js';
import { trafficSectionHTML, bindTrafficScenario } from '../traffic-scenarios.js';
import { leadJourneySectionHTML, bindLeadJourney } from '../lead-journey.js';
import { alignmentSectionHTML, bindAlignment } from '../alignment-visuals.js';
import { workshopSlideHTML } from '../workshop-views.js';
import { WORKSHOP_SLIDES as MARKETING_SLIDES } from '../onboarding-deck.js';
import { ensureOperations, ensureOperationsSlides, setMeetingStatus, OPERATION_SLIDE_TYPES } from '../onboarding-operations.js';
import { operationsEditorHTML, bindOperations, operationsPresentationHTML, operationSlideHTML } from '../onboarding-operations-view.js';
import { renderClientGuide } from '../render-client-guide.js';
import { recordingButtonHTML, meetingRecordingControls } from '../meeting-recording-ui.js';
import { openMeetingTemplates } from '../meeting-template-library.js';
import { applyMeetingTemplate } from '../meeting-templates.js';
// Módulo de Onboarding, LP Interativa (Apresentar & Editar na Hora), Estúdio de Slides,
// Alinhamento de 45 dias, Vendas Ancoradas, CSAT e Relatório A4.
import { store } from '../store.js';
import { renderIntakeDashboard } from '../intake-dashboard.js';
import { syncEntry } from '../intake-service.js';
import { onboardingVisualHTML, bindOnboardingVisuals } from '../onboarding-visuals.js';
import { researchSlideHTML } from '../onboarding-research.js';
import { csatAverage, csatLabel } from '../customer-health.js';
import {
  presentationArtworkHTML,
  coverSettingsHTML,
  bindCoverSettings,
} from '../presentation-design.js';
import { NICHOS, perguntasNicho } from '../onboarding-schema.js';
import { nicheOptions, configureNiches } from '../niche-catalog.js';
import { openNicheManager } from '../niche-manager.js';
import {
  initStrategy,
  applyNicheQuestions,
  strategyHTML,
  bindStrategy,
  personaAvatarHTML,
  bindPersona,
} from '../onboarding-strategy.js';
import {
  esc,
  fmtDate,
  brlShort,
  today,
  addDays,
  uid,
  clone,
  slug,
  debounce,
  waLink,
  fileToDataURL,
  num,
} from '../util.js';
import { calcOpcao, bulletDoItem } from '../calc.js';
import { novoOnboarding, novaProposta, gerarPropostaDaAncoragem } from '../flow.js';
import { renderOnboardingReport } from '../render-onboarding.js';
import { exportPDF, exportSlidesPDF, printPages } from '../pdf.js';
import { brandLogo } from '../logo.js';
import { areaTheme } from '../branding.js';
import { ICON } from '../icons.js';
import { toast, confirmDialog, modal } from '../ui.js';

const WORKSHOP_SLIDES = [...MARKETING_SLIDES, ...OPERATION_SLIDE_TYPES];

let cleanup = null;
let renderEpoch = 0;
export function unmount() {
  renderEpoch++;
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
}

// Tipos de reunião: rótulo, chip da lista e selo da capa
const TIPOS_SESSAO = {
  onboarding: {
    nome: 'Onboarding & Triagem',
    curto: '🚀 Onboarding',
    chip: 's-aprovada',
    pill: '🚀 ONBOARDING & APRESENTAÇÃO INSTITUCIONAL',
    cat: 'Triagem & Briefing',
  },
  apresentacao: {
    nome: 'Apresentação de proposta',
    curto: '💼 Proposta',
    chip: 's-rascunho',
    pill: '💼 APRESENTAÇÃO DA PROPOSTA',
    cat: 'Diagnóstico',
  },
  alinhamento: {
    nome: 'Reunião de Alinhamento',
    curto: '🤝 Alinhamento',
    chip: 's-enviada',
    pill: '🤝 REUNIÃO DE ALINHAMENTO & CS',
    cat: 'Alinhamento',
  },
};
const tipoSessao = (t) => TIPOS_SESSAO[t] || TIPOS_SESSAO.onboarding;

// Texto do slide: *palavra* vira destaque e {cliente} vira o nome do cliente
function txtSlide(s, cliente) {
  return esc(String(s || '').replace(/\{cliente\}/g, cliente || 'Cliente'))
    .replace(/\*([^*\n]+)\*/g, '<em class="onb-hl">$1</em>')
    .replace(/\n/g, '<br>');
}

const SAUDE_META = {
  naoavaliado: { label: 'Não avaliado', chip: 's-rascunho', icon: '○', cor: '#94A3B8' },
  saudavel: { label: 'Saudável', chip: 's-assinado', icon: '🟢', cor: '#10B981' },
  atencao: { label: 'Atenção / Alerta', chip: 's-enviada', icon: '🟡', cor: '#F59E0B' },
  critico: { label: 'Crítico / Insatisfação', chip: 's-recusada', icon: '🔴', cor: '#EF4444' },
};

// Carrega PDF.js sob demanda para converter cada página de um PDF subido em um Slide editável!
async function carregarPdfJs() {
  if (window.pdfjsLib) return window.pdfjsLib;
  await new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.onload = res;
    s.onerror = rej;
    document.head.appendChild(s);
  });
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  return window.pdfjsLib;
}

async function converterPdfEmSlidesImagens(file) {
  if (file.size > 20 * 1024 * 1024) throw Error('Escolha um PDF de até 20 MB.');
  const pdfjsLib = await carregarPdfJs();
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise;
  try {
    if (pdf.numPages > 60) throw Error('Escolha um PDF de até 60 páginas.');
    const imgs = [];
    let totalBytes = 0;
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      let canvas;
      try {
        const original = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: Math.min(1.8, 1920 / original.width, 1080 / original.height) });
        canvas = document.createElement('canvas');
        canvas.width = vp.width; canvas.height = vp.height;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        totalBytes += dataUrl.length;
        if (totalBytes > 10 * 1024 * 1024) throw Error('As páginas convertidas ultrapassam 10 MB. Divida o PDF ou reduza as imagens.');
        imgs.push({ pagina: p, dataUrl });
      } finally {
        page.cleanup?.();
        if (canvas) canvas.width = canvas.height = 0;
      }
    }
    return imgs;
  } finally { await pdf.destroy(); }
}

export function render(main, id) {
  unmount();
  if (id) return renderSessao(main, id);
  return renderLista(main);
}

// ============================================================================
// 1. LISTA DE ONBOARDINGS, REUNIÕES DE ALINHAMENTO, CSAT & CONFIGURAÇÃO PADRÃO
// ============================================================================
export function renderEntradas(main) {
  unmount();
  return renderLista(main, 'entradas');
}

function renderLista(main, abaInicial = 'sessoes') {
  configureNiches(store.state.settings);
  let aba = abaInicial;
  let disposeDashboard = null;
  cleanup = () => {
    disposeDashboard?.();
  };
  let filtroTipo = 'todos';
  let filtroSaude = 'todos';
  let q = '';

  function abrirModalNovaSessao(tipoPadrao = 'onboarding', modelo = null) {
    const st = store.state;
    const clientes = st.clientes || [];
    const contratos = st.contratos || [];
    const propostas = st.propostas || [];
    const m = modal(
      tipoPadrao === 'alinhamento'
        ? '🤝 Nova Reunião de Alinhamento & CS'
        : '🚀 Novo Onboarding & Apresentação (Estilo Google Slides)',
      `<div class="fgrid">
        <div class="field c12">
          <label class="lbl">Tipo de Sessão</label>
          <select class="in" id="n-tipo">
            <option value="onboarding" ${tipoPadrao === 'onboarding' ? 'selected' : ''}>🚀 Onboarding Inicial (Apresentação da Empresa + Perguntas de Triagem)</option>
            <option value="apresentacao" ${tipoPadrao === 'apresentacao' ? 'selected' : ''}>💼 Apresentação de Proposta (Diagnóstico ao vivo + Proposta editável no slide)</option>
            <option value="alinhamento" ${tipoPadrao === 'alinhamento' ? 'selected' : ''}>🤝 Reunião de Alinhamento (Resultados + Rastreamento de Insatisfação + Propostas)</option>
          </select>
        </div>
        <div class="field c12">
          <label class="lbl">Selecionar Cliente Cadastrado (opcional)</label>
          <select class="in" id="n-cli">
            <option value="">— Digitar nome manualmente abaixo —</option>
            ${clientes.map((c) => `<option value="${c.id}">${esc(c.nomeFantasia || c.nome)}</option>`).join('')}
          </select>
        </div>
        <div class="field c8">
          <label class="lbl">Nome do Cliente / Empresa</label>
          <input class="in" id="n-clinome" placeholder="Ex.: Rotary Clube / Clínica Exemplo">
        </div>
        <div class="field c4">
          <label class="lbl">Data da Reunião</label>
          <input class="in" type="date" id="n-data" value="${new Date().toISOString().slice(0, 10)}">
        </div>
        <div class="field c12">
          <label class="lbl">Título da Apresentação / Reunião</label>
          <input class="in" id="n-titulo" placeholder="${tipoPadrao === 'alinhamento' ? 'Ex.: Reunião de Alinhamento Mensal & Plano de Ação' : 'Ex.: Onboarding & Triagem Estratégica'}">
        </div>
<label class="field c12"><span>Nicho / especialidade do roteiro</span><select class="in" id="n-nicho">${nicheOptions()
        .map(([id, n]) => `<option value="${esc(id)}">${esc(n.nome)}</option>`)
        .join('')}</select></label>
        <div class="field c6">
          <label class="lbl">Vincular a um Contrato (opcional)</label>
          <select class="in" id="n-ct">
            <option value="">— Nenhum —</option>
            ${contratos.map((c) => `<option value="${c.id}">${esc(c.numero)} — ${esc(c.contratante?.nomeFantasia || c.contratante?.nome || '')}</option>`).join('')}
          </select>
        </div>
        <div class="field c6">
          <label class="lbl">Colocar Proposta na Apresentação (opcional)</label>
          <select class="in" id="n-prop">
            <option value="">— Nenhuma agora (pode adicionar no slide) —</option>
            ${propostas.map((p) => `<option value="${p.id}">${esc(p.numero)} — ${esc(p.cliente?.nomeFantasia || p.cliente?.nome || p.titulo || '')}</option>`).join('')}
          </select>
        </div>
      </div>`,
      `<button class="btn" data-close>Cancelar</button><button class="btn btn-go" id="n-criar">${ICON.play} Abrir Estúdio de Apresentação</button>`
    );

    const selCli = m.el.querySelector('#n-cli');
    const inpNome = m.el.querySelector('#n-clinome');
    const inpTit = m.el.querySelector('#n-titulo');
    const selTipo = m.el.querySelector('#n-tipo');
    if (modelo) {
      selTipo.disabled = true;
      const niche = m.el.querySelector('#n-nicho');
      if ([...niche.options].some(option => option.value === modelo.nicho)) { niche.value = modelo.nicho; niche.dataset.manual = 'true'; }
    }

    const syncTitulo = () => {
      const t = selTipo.value;
      const n = inpNome.value.trim();
      inpTit.value = `${t === 'onboarding' ? 'Onboarding & Triagem Estratégica' : tipoSessao(t).nome}${n ? ' — ' + n : ''}`;
    };

    selCli.onchange = () => {
      const cli = store.find('clientes', selCli.value);
      if (cli) {
        inpNome.value = cli.nomeFantasia || cli.nome || '';
        syncTitulo();
      }
    };
    m.el.querySelector('#n-nicho').onchange = (event) => {
      event.target.dataset.manual = 'true';
    };
    selTipo.onchange = syncTitulo;
    inpNome.oninput = syncTitulo;

    m.el.querySelector('#n-criar').onclick = () => {
      const s = novoOnboarding({
        tipo: selTipo.value,
        clienteId: selCli.value,
        contratoId: m.el.querySelector('#n-ct').value,
        titulo: inpTit.value.trim(),
        propostaId: m.el.querySelector('#n-prop').value,
      });
      initStrategy(s);
      const nicheChoice = m.el.querySelector('#n-nicho');
      if (nicheChoice.dataset.manual || !s.contextoOrigem) s.estrategia.nicho = nicheChoice.value;
      s.entrada.perguntas = perguntasNicho(s.estrategia.nicho);
      applyNicheQuestions(s);
      const nomeDigitado = inpNome.value.trim() || s.nomeCliente || 'Cliente';
      s.clienteNome = nomeDigitado;
      s.nomeCliente = nomeDigitado;
      s.data = m.el.querySelector('#n-data').value || s.data;
      const propId = m.el.querySelector('#n-prop').value;
      if (propId && !s.propostasIds.includes(propId)) s.propostasIds.push(propId);
      if (modelo) applyMeetingTemplate(s, modelo);
      store.upsert('onboardings', s);
      m.close();
      location.hash = `#/onboarding/${s.id}`;
    };
  }

  function novaEntrada() {
    const m = modal(
      'Novo formulário de entrada',
      `<div class="fgrid">
      <div class="field c12"><label class="lbl" for="entrada-cliente">Cliente cadastrado (opcional)</label><select class="in" id="entrada-cliente"><option value="">Novo cliente / informar nome</option>${store.state.clientes.map((c) => `<option value="${esc(c.id)}">${esc(c.nomeFantasia || c.nome)}</option>`).join('')}</select></div>
      <div class="field c12"><label class="lbl" for="entrada-nome">Nome do cliente / empresa</label><input class="in" id="entrada-nome" placeholder="Ex.: Dr. Augusto Pavan"></div>
      <div class="field c12"><label class="lbl" for="entrada-nicho">Nicho do formulário</label><select class="in" id="entrada-nicho">${nicheOptions()
        .map(([id, n]) => `<option value="${id}">${esc(n.nome)}</option>`)
        .join('')}</select></div>
      <p class="small muted">O formulário fica vinculado ao onboarding deste cliente. Você poderá personalizar as perguntas, preencher com ele ou gerar um link.</p>
      </div>`,
      '<button class="btn" data-close>Cancelar</button><button class="btn btn-go" id="entrada-criar">Criar formulário de entrada</button>'
    );
    const name = m.el.querySelector('#entrada-nome');
    m.el.querySelector('#entrada-cliente').onchange = (event) => {
      const c = store.find('clientes', event.target.value);
      name.value = c ? c.nomeFantasia || c.nome || '' : '';
    };
    m.el.querySelector('#entrada-criar').onclick = () => {
      if (!name.value.trim()) {
        name.focus();
        toast('Informe o nome do cliente.', 'warn');
        return;
      }
      const s = novoOnboarding({
        tipo: 'onboarding',
        clienteId: m.el.querySelector('#entrada-cliente').value,
        titulo: 'Onboarding — ' + name.value.trim(),
      });
      s.clienteNome = s.nomeCliente = name.value.trim();
      initStrategy(s);
      s.estrategia.nicho = m.el.querySelector('#entrada-nicho').value;
      const model = store.state.settings.modelosOnboarding?.[s.estrategia.nicho];
      s.entrada.perguntas = model ? clone(model.perguntas) : perguntasNicho(s.estrategia.nicho);
      store.upsert('onboardings', s);
      m.close();
      location.hash = `#/entrada/${s.id}`;
    };
  }

  function paint() {
    disposeDashboard?.();
    disposeDashboard = null;
    const st = store.state;
    const lista = st.onboardings || [];
    const onbs = lista.filter((o) => o.tipo !== 'alinhamento'); // onboardings e apresentações de proposta
    const alins = lista.filter((o) => o.tipo === 'alinhamento');
    const criticos = lista.filter((o) => o.satisfacao?.saude === 'critico');
    const atencao = lista.filter((o) => o.satisfacao?.saude === 'atencao');
    const mediaCsat = csatAverage(lista);

    const filtrados = lista.filter((o) => {
      if (filtroTipo !== 'todos' && o.tipo !== filtroTipo) return false;
      if (filtroSaude !== 'todos' && (o.satisfacao?.saude || 'naoavaliado') !== filtroSaude)
        return false;
      if (!q) return true;
      return `${o.numero} ${o.titulo} ${o.clienteNome || o.nomeCliente} ${o.participantes || o.participantesCliente}`
        .toLowerCase()
        .includes(q.toLowerCase());
    });

    main.innerHTML = `
      <header class="top">
        <div>
          <h1>${aba === 'entradas' ? 'Entrada de clientes' : 'Onboarding, Apresentações & CS'}</h1>
          <p>${aba === 'entradas' ? 'Crie e personalize o formulário de entrada, preencha com o cliente e acompanhe as respostas.' : 'Formulário de entrada, pesquisa de mercado, apresentações e acompanhamento do cliente em um só lugar.'}</p>
        </div>
        <div class="top-r">
          <button class="btn" id="btn-nichos">+ Nichos e roteiros</button>
          <button class="btn" id="btn-modelos-reuniao">Modelos de reunião</button>
          <button class="btn" id="btn-cfg-padrao">${ICON.sliders} Configurar Slides & Perguntas</button>
          <button class="btn btn-dark" id="btn-novo-alin">🤝 Nova Reunião de Alinhamento</button>
          <button class="btn btn-go" id="btn-novo-onb">${ICON.plus} Nova Apresentação / Onboarding</button>
        </div>
      </header>

      <div class="pad">
        <section class="entrada-banner" aria-labelledby="entrada-banner-title">
          <div><span class="entrada-eyebrow">PRIMEIRO PASSO / ONBOARDING</span><h2 id="entrada-banner-title">Formulário de entrada do cliente</h2><p>Organize empresa, financeiro e proprietários. Acompanhe cada etapa antes de agendar a reunião de onboarding.</p></div>
          <div class="entrada-banner-actions"><button class="btn btn-go" id="btn-nova-entrada">${ICON.plus} Novo formulário de entrada</button>${aba !== 'entradas' ? '<button class="btn" id="btn-ver-entradas">Ver formulários e respostas</button>' : ''}</div>
        </section>
        <div class="kpis" ${aba === 'entradas' ? 'style="display:none"' : ''}>
          <div class="kpi"><span class="k-lbl">Onboardings & Apresentações</span><b class="k-val">${onbs.length}</b><span class="k-sub">${onbs.filter((o) => o.status === 'Concluído').length} concluídos · ${onbs.filter((o) => o.status !== 'Concluído').length} em andamento</span></div>
          <div class="kpi"><span class="k-lbl">Reuniões de Alinhamento</span><b class="k-val">${alins.length}</b><span class="k-sub">Acompanhamento de entregas e metas</span></div>
          <div class="kpi"><span class="k-lbl">Saúde da Base (CSAT Médio)</span><b class="k-val" style="color:${Number(mediaCsat) >= 8 ? 'var(--mint-ink)' : Number(mediaCsat) >= 6 ? '#B45309' : 'var(--red)'}">${mediaCsat} / 10</b><span class="k-sub">🟢 ${lista.length - criticos.length - atencao.length} saudáveis · 🟡 ${atencao.length} atenção · 🔴 ${criticos.length} críticos</span></div>
          <div class="kpi"><span class="k-lbl">Insatisfações em Aberto</span><b class="k-val" style="color:${criticos.length + atencao.length > 0 ? 'var(--red)' : 'var(--mint-ink)'}">${lista.filter((o) => (o.satisfacao?.saude === 'critico' || o.satisfacao?.saude === 'atencao') && o.satisfacao?.statusAcao !== 'Resolvido').length}</b><span class="k-sub">Com plano de ação corretiva rastreado</span></div>
        </div>

        <div class="tabs" style="margin-bottom:16px">
          <button class="${aba === 'entradas' ? 'on' : ''}" data-aba="entradas">Formulários de entrada</button>
          <button class="${aba === 'sessoes' ? 'on' : ''}" data-aba="sessoes">🎬 Apresentações, Onboardings & Alinhamentos (${lista.length})</button>
          <button class="${aba === 'insatisfacao' ? 'on' : ''}" data-aba="insatisfacao">🚨 Rastreamento de Insatisfação & CSAT (${criticos.length + atencao.length})</button>
          <button class="${aba === 'config' ? 'on' : ''}" data-aba="config">⚙️ Configurar Slides & Perguntas Padrão</button>
        </div>

        <div id="onb-tab-content"></div>
      </div>`;

    main.querySelector('#btn-nova-entrada').onclick = novaEntrada;
    main.querySelector('#btn-ver-entradas')?.addEventListener('click', () => {
      aba = 'entradas';
      paint();
    });
    main.querySelector('#btn-novo-onb').onclick = () => abrirModalNovaSessao('onboarding');
    main.querySelector('#btn-novo-alin').onclick = () => abrirModalNovaSessao('alinhamento');
    main.querySelector('#btn-nichos').onclick = () => openNicheManager(paint);
    main.querySelector('#btn-modelos-reuniao').onclick = () => openMeetingTemplates(null, {
      convertPDF: converterPdfEmSlidesImagens,
      onNew: model => abrirModalNovaSessao(model.tipo, model),
    });
    main.querySelector('#btn-cfg-padrao').onclick = () => {
      aba = 'config';
      paint();
    };
    main.querySelectorAll('[data-aba]').forEach(
      (b) =>
        (b.onclick = () => {
          aba = b.dataset.aba;
          paint();
        })
    );

    const box = main.querySelector('#onb-tab-content');
    if (aba === 'entradas') renderAbaEntradas(box, lista);
    else if (aba === 'sessoes') renderAbaSessoes(box, filtrados);
    else if (aba === 'insatisfacao') renderAbaInsatisfacao(box, lista);
    else renderAbaConfig(box);
  }

  function renderAbaEntradas(box, lista) {
    const sessions = lista.filter((s) => s.tipo === 'onboarding' || s.entrada);
    sessions.forEach((s) => {
      initStrategy(s);
      s.entrada.notifyEmail ||= store.state.settings.onboardingEntrada?.notifyEmail || '';
    });
    store.save();
    disposeDashboard = renderIntakeDashboard(box, sessions, { onNew: novaEntrada });
  }

  function renderAbaSessoes(box, filtrados) {
    box.innerHTML = `
      <div class="card">
        <div class="bar">
          <div class="search">${ICON.search}<input placeholder="Buscar por cliente, título ou número..." value="${esc(q)}" id="q-onb"></div>
          <select class="in" style="width:auto" id="f-tipo">
            <option value="todos" ${filtroTipo === 'todos' ? 'selected' : ''}>Todos os tipos</option>
            <option value="onboarding" ${filtroTipo === 'onboarding' ? 'selected' : ''}>🚀 Onboarding & Triagem</option>
            <option value="apresentacao" ${filtroTipo === 'apresentacao' ? 'selected' : ''}>💼 Apresentação de Proposta</option>
            <option value="alinhamento" ${filtroTipo === 'alinhamento' ? 'selected' : ''}>🤝 Reunião de Alinhamento</option>
          </select>
          <select class="in" style="width:auto" id="f-saude">
            <option value="todos" ${filtroSaude === 'todos' ? 'selected' : ''}>Todas as saúdes (CSAT)</option>
            <option value="saudavel" ${filtroSaude === 'saudavel' ? 'selected' : ''}>🟢 Conta Saudável</option>
            <option value="atencao" ${filtroSaude === 'atencao' ? 'selected' : ''}>🟡 Atenção / Alerta</option>
            <option value="critico" ${filtroSaude === 'critico' ? 'selected' : ''}>🔴 Crítico / Insatisfação</option>
          </select>
        </div>

        ${
          filtrados.length
            ? `<table class="tbl">
          <thead><tr><th>Nº / Data</th><th>Tipo</th><th>Cliente & Título</th><th>Slides & Perguntas</th><th>Propostas</th><th>Saúde / CSAT</th><th>Status</th><th></th></tr></thead>
          <tbody>
            ${filtrados
              .map((o) => {
                const respCount = (o.perguntas || []).filter((p) =>
                  String(p.resposta || '').trim()
                ).length;
                const totPerg = (o.perguntas || []).length;
                const sm =
                  SAUDE_META[o.satisfacao?.saude || 'naoavaliado'] || SAUDE_META.naoavaliado;
                const propsCount = (o.propostasIds || []).length;
                const nomeCli = o.clienteNome || o.nomeCliente || 'Cliente';
                return `<tr data-open="${o.id}">
                <td><b class="mono">${esc(o.numero)}</b><div class="small muted">${fmtDate(o.data)}</div></td>
                <td><span class="chip ${tipoSessao(o.tipo).chip}">${tipoSessao(o.tipo).curto}</span></td>
                <td><b>${esc(nomeCli)}</b><div class="small muted">${esc(o.titulo)}</div></td>
                <td><b>${(o.slides || []).filter((s) => s.ativo !== false).length} slides</b> · ${respCount}/${totPerg} resp.${o.googleSlidesUrl ? '<div class="small" style="color:var(--green-d)">📊 Google Slides conectado</div>' : ''}</td>
                <td>${propsCount ? `<span class="chip s-aprovada">💼 ${propsCount} proposta(s)</span>` : '<span class="small muted">—</span>'}</td>
                <td><span class="chip ${sm.chip}">${sm.icon} ${sm.label} (${csatLabel(o.satisfacao?.nota)})</span>
                  ${(o.satisfacao?.categoriasInsatisfacao || []).length ? `<div class="small" style="color:var(--red);margin-top:2px">${esc(o.satisfacao.categoriasInsatisfacao.join(', '))}</div>` : ''}
                </td>
                <td><span class="chip ${o.status === 'Concluído' ? 's-assinado' : 's-rascunho'}">${esc(o.status || 'Em andamento')}</span></td>
                <td class="acts" onclick="event.stopPropagation()">
                  <a class="btn btn-sm" href="#/entrada/${esc(o.id)}">Formulário de entrada</a>
                  <button class="btn btn-sm btn-go" data-apr-onb="${o.id}" title="Abrir LP em Tela Cheia para Apresentar e Preencher na Hora">${ICON.play} Apresentar LP</button>
                  <button class="btn btn-sm" data-open="${o.id}" title="Abrir LP Interativa / Editar Slides">Abrir LP</button>
                  <button class="btn btn-sm" data-rel="${o.id}" title="Ver Relatório A4 / PDF">${ICON.file} Relatório</button>
                  <button class="btn btn-sm btn-ghost btn-danger" data-del="${o.id}" title="Excluir">${ICON.trash}</button>
                </td>
              </tr>`;
              })
              .join('')}
          </tbody>
        </table>`
            : `<div class="empty">${ICON.play}<b>Nenhuma apresentação ou sessão encontrada</b><p>Crie um Onboarding com slides estilo Google Apresentações (onde você pode subir slides e mexer dentro na hora) ou uma Reunião de Alinhamento.</p></div>`
        }
      </div>`;

    box.querySelector('#q-onb').oninput = (e) => {
      q = e.target.value;
      paint();
    };
    box.querySelector('#f-tipo').onchange = (e) => {
      filtroTipo = e.target.value;
      paint();
    };
    box.querySelector('#f-saude').onchange = (e) => {
      filtroSaude = e.target.value;
      paint();
    };
    box.querySelectorAll('[data-apr-onb]').forEach(
      (el) =>
        (el.onclick = () => {
          location.hash = `#/onboarding/${el.dataset.aprOnb}?modo=apresentar`;
        })
    );
    box.querySelectorAll('[data-open]').forEach(
      (el) =>
        (el.onclick = () => {
          location.hash = `#/onboarding/${el.dataset.open}`;
        })
    );
    box.querySelectorAll('[data-rel]').forEach(
      (el) =>
        (el.onclick = () => {
          location.hash = `#/onboarding/${el.dataset.rel}?modo=relatorio`;
        })
    );
    box.querySelectorAll('[data-del]').forEach(
      (el) =>
        (el.onclick = async () => {
          const o = store.find('onboardings', el.dataset.del);
          if (!o) return;
          if (
            !(await confirmDialog(`Excluir a sessão "${esc(o.titulo)}" (${esc(o.numero)})?`, {
              ok: 'Excluir',
              danger: true,
            }))
          )
            return;
          store.remove('onboardings', o.id);
          toast('Sessão excluída.');
          paint();
        })
    );
  }

  function renderAbaInsatisfacao(box, lista) {
    const comPonto = lista.filter(
      (o) =>
        ['atencao', 'critico'].includes(o.satisfacao?.saude) ||
        (o.satisfacao?.categoriasInsatisfacao || []).length > 0 ||
        o.satisfacao?.relatoInsatisfacao ||
        o.satisfacao?.planoAcao
    );
    box.innerHTML = `
      <div class="card" style="padding:18px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:10px">
          <div>
            <h3 style="margin:0">🚨 Painel de Rastreamento de Insatisfação, CSAT & Planos de Ação</h3>
            <p class="small muted" style="margin:4px 0 0">Acompanhe todos os pontos de atrito relatados em reuniões de alinhamento ou onboardings e garanta que nenhuma insatisfação fique sem resolução.</p>
          </div>
          <button class="btn btn-dark" id="btn-nova-alin-ins">🤝 Registrar Reunião de Alinhamento / Insatisfação</button>
        </div>

        ${
          comPonto.length
            ? `<table class="tbl">
          <thead><tr><th>Cliente / Sessão</th><th>Saúde & Nota</th><th>Pontos de Insatisfação</th><th>Relato & Plano de Ação Corretiva</th><th>Prazo / Responsável</th><th>Status da Ação</th><th></th></tr></thead>
          <tbody>
            ${comPonto
              .map((o) => {
                const sat = o.satisfacao || {};
                const sm = SAUDE_META[sat.saude || 'naoavaliado'] || SAUDE_META.naoavaliado;
                const nomeCli = o.clienteNome || o.nomeCliente || 'Cliente';
                return `<tr>
                <td><b>${esc(nomeCli)}</b><div class="small muted">${esc(o.numero)} · ${fmtDate(o.data)}</div></td>
                <td><span class="chip ${sm.chip}">${sm.icon} ${sm.label}</span><div class="small" style="margin-top:4px">Nota CSAT: <b>${csatLabel(sat.nota)}</b></div></td>
                <td>${(sat.categoriasInsatisfacao || []).length ? sat.categoriasInsatisfacao.map((c) => `<span class="chip s-recusada" style="margin:2px">${esc(c)}</span>`).join('') : '<span class="small muted">Geral</span>'}</td>
                <td style="max-width:320px">
                  ${sat.relatoInsatisfacao ? `<div class="small"><b>Relato:</b> ${esc(sat.relatoInsatisfacao)}</div>` : ''}
                  ${sat.planoAcao ? `<div class="small" style="margin-top:4px;color:var(--mint-ink)"><b>Plano:</b> ${esc(sat.planoAcao)}</div>` : '<span class="small muted">Sem plano definido</span>'}
                </td>
                <td><div class="small"><b>${esc(sat.responsavelAcao || o.responsavelFizgo || 'Fizgo')}</b></div><div class="small muted">${sat.prazoAcao ? fmtDate(sat.prazoAcao) : 'Imediato'}</div></td>
                <td>
                  <select class="in" data-status-acao="${o.id}" style="padding:4px 8px;font-size:12px;width:auto">
                    ${['Pendente', 'Em execução', 'Resolvido'].map((st) => `<option ${sat.statusAcao === st ? 'selected' : ''}>${st}</option>`).join('')}
                  </select>
                </td>
                <td class="acts"><button class="btn btn-sm" data-open="${o.id}">Abrir</button></td>
              </tr>`;
              })
              .join('')}
          </tbody>
        </table>`
            : `<div class="empty">${ICON.check}<b>Nenhuma insatisfação pendente!</b><p>Todos os clientes estão com status Saudável. Durante qualquer reunião de alinhamento você pode marcar pontos de atenção e criar planos de ação no slide de Termômetro de Satisfação.</p></div>`
        }
      </div>`;

    box
      .querySelector('#btn-nova-alin-ins')
      ?.addEventListener('click', () => abrirModalNovaSessao('alinhamento'));
    box.querySelectorAll('[data-open]').forEach(
      (b) =>
        (b.onclick = () => {
          location.hash = `#/onboarding/${b.dataset.open}`;
        })
    );
    box.querySelectorAll('[data-status-acao]').forEach(
      (sel) =>
        (sel.onchange = () => {
          const o = store.find('onboardings', sel.dataset.statusAcao);
          if (!o) return;
          o.satisfacao ||= {};
          o.satisfacao.statusAcao = sel.value;
          if (sel.value === 'Resolvido' && o.satisfacao.saude === 'critico')
            o.satisfacao.saude = 'atencao';
          store.upsert('onboardings', o);
          toast('Status do plano de ação atualizado!');
          paint();
        })
    );
  }

  function renderAbaConfig(box) {
    const cfg = (store.state.settings.onboarding ||= {});
    cfg.slidesOnboarding ||= [];
    cfg.slidesAlinhamento ||= [];
    cfg.perguntasOnboarding ||= [];
    cfg.perguntasAlinhamento ||= [];
    cfg.categoriasInsatisfacao ||= [];

    box.innerHTML = `
      <div class="grid2" style="gap:16px;align-items:start">
        <div class="card" style="padding:18px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <div>
              <h3 style="margin:0">🎬 Slides Padrão do Onboarding</h3>
              <p class="small muted" style="margin:2px 0 0">Estes slides vêm prontos em todo novo Onboarding (e você pode subir novos ou editar tudo direto no slide).</p>
            </div>
            <button class="btn btn-sm" id="add-sl-onb">${ICON.plus} Slide</button>
          </div>
          <div id="cfg-sl-onb" style="display:flex;flex-direction:column;gap:8px">
            ${cfg.slidesOnboarding
              .map(
                (s, i) => `
              <div class="box" style="padding:10px" data-idx="${i}">
                <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">
                  <span class="chip">${i + 1}</span>
                  <input class="in" data-f="titulo" value="${esc(s.titulo)}" placeholder="Título do slide" style="font-weight:700">
                  <select class="in" data-f="tipo" style="width:170px">
                    <option value="capa" ${s.tipo === 'capa' ? 'selected' : ''}>Capa / Boas-vindas</option>
                    <option value="empresa" ${s.tipo === 'empresa' ? 'selected' : ''}>Apresentação Empresa</option>
                    <option value="fluxo" ${s.tipo === 'fluxo' ? 'selected' : ''}>Fluxo & Regras / SLA</option>
                    <option value="perguntas" ${s.tipo === 'perguntas' ? 'selected' : ''}>Perguntas (Preencher)</option>
                    <option value="propostas" ${s.tipo === 'propostas' ? 'selected' : ''}>Propostas Comerciais</option>
                    ${WORKSHOP_SLIDES.map(([id, label]) => `<option value="${id}" ${s.tipo === id ? 'selected' : ''}>${label}</option>`).join('')}
                    <option value="metas" ${s.tipo === 'metas' ? 'selected' : ''}>Metas 30/60/90 Dias</option>
                    <option value="livre" ${s.tipo === 'livre' ? 'selected' : ''}>Slide Livre / Imagem</option>
                  </select>
                  <button class="btn btn-sm btn-ghost btn-danger" data-rm-sl="${i}">${ICON.trash}</button>
                </div>
                <input class="in" data-f="subtitulo" value="${esc(s.subtitulo || '')}" placeholder="Subtítulo" style="margin-bottom:6px;font-size:12px">
                <textarea class="in" data-f="topicos" rows="2" placeholder="Tópicos (1 por linha)" style="font-size:12px">${esc(s.topicos || '')}</textarea>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="card" style="padding:18px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <div>
              <h3 style="margin:0">❓ Perguntas Padrão (Triagem & Alinhamento)</h3>
              <p class="small muted" style="margin:2px 0 0">Perguntas que aparecem no slide interativo para preencher durante a reunião e gerar o relatório.</p>
            </div>
          </div>

          <div style="margin-bottom:14px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <b>🚀 Perguntas de Triagem (Onboarding)</b>
              <button class="btn btn-sm" id="add-p-onb">${ICON.plus} Nova pergunta</button>
            </div>
            <div id="cfg-p-onb" style="display:flex;flex-direction:column;gap:6px">
              ${cfg.perguntasOnboarding
                .map(
                  (p, i) => `
                <div style="display:flex;gap:6px;align-items:center" data-pi="${i}">
                  <input class="in" data-pf="categoria" value="${esc(p.categoria || '')}" placeholder="Categoria" style="width:140px;font-size:12px">
                  <input class="in" data-pf="pergunta" value="${esc(p.pergunta || '')}" placeholder="Pergunta de triagem..." style="flex:1;font-size:12px">
                  <button class="btn btn-sm btn-ghost btn-danger" data-rm-ponb="${i}">${ICON.trash}</button>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <div style="margin-bottom:14px;padding-top:12px;border-top:1px solid var(--line)">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <b>🤝 Perguntas de Reunião de Alinhamento</b>
              <button class="btn btn-sm" id="add-p-alin">${ICON.plus} Nova pergunta</button>
            </div>
            <div id="cfg-p-alin" style="display:flex;flex-direction:column;gap:6px">
              ${cfg.perguntasAlinhamento
                .map(
                  (p, i) => `
                <div style="display:flex;gap:6px;align-items:center" data-pai="${i}">
                  <input class="in" data-paf="categoria" value="${esc(p.categoria || '')}" placeholder="Categoria" style="width:140px;font-size:12px">
                  <input class="in" data-paf="pergunta" value="${esc(p.pergunta || '')}" placeholder="Pergunta de alinhamento..." style="flex:1;font-size:12px">
                  <button class="btn btn-sm btn-ghost btn-danger" data-rm-palin="${i}">${ICON.trash}</button>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <div style="padding-top:12px;border-top:1px solid var(--line)">
            <label class="lbl">Categorias de Rastreamento de Insatisfação (separadas por vírgula)</label>
            <input class="in" id="cfg-cats-ins" value="${esc((cfg.categoriasInsatisfacao || []).join(', '))}">
          </div>
        </div>
      </div>`;

    const saveCfg = debounce(() => store.touch(), 250);

    box.querySelector('#cfg-sl-onb').addEventListener('input', (e) => {
      const card = e.target.closest('[data-idx]');
      if (!card) return;
      const idx = Number(card.dataset.idx);
      const f = e.target.dataset.f;
      if (f) {
        cfg.slidesOnboarding[idx][f] = e.target.value;
        saveCfg();
      }
    });
    box.querySelectorAll('[data-rm-sl]').forEach(
      (b) =>
        (b.onclick = () => {
          cfg.slidesOnboarding.splice(Number(b.dataset.rmSl), 1);
          store.touch();
          renderAbaConfig(box);
        })
    );
    box.querySelector('#add-sl-onb').onclick = () => {
      cfg.slidesOnboarding.push({
        id: uid('sl'),
        tipo: 'empresa',
        titulo: 'Novo Slide Institucional',
        subtitulo: '',
        conteudo: '',
        topicos: '',
        ativo: true,
      });
      store.touch();
      renderAbaConfig(box);
    };

    box.querySelector('#cfg-p-onb').addEventListener('input', (e) => {
      const row = e.target.closest('[data-pi]');
      if (!row) return;
      cfg.perguntasOnboarding[Number(row.dataset.pi)][e.target.dataset.pf] = e.target.value;
      saveCfg();
    });
    box.querySelectorAll('[data-rm-ponb]').forEach(
      (b) =>
        (b.onclick = () => {
          cfg.perguntasOnboarding.splice(Number(b.dataset.rmPonb), 1);
          store.touch();
          renderAbaConfig(box);
        })
    );
    box.querySelector('#add-p-onb').onclick = () => {
      cfg.perguntasOnboarding.push({
        id: uid('po'),
        categoria: 'Geral',
        pergunta: 'Nova pergunta de triagem?',
        placeholder: '',
      });
      store.touch();
      renderAbaConfig(box);
    };

    box.querySelector('#cfg-p-alin').addEventListener('input', (e) => {
      const row = e.target.closest('[data-pai]');
      if (!row) return;
      cfg.perguntasAlinhamento[Number(row.dataset.pai)][e.target.dataset.paf] = e.target.value;
      saveCfg();
    });
    box.querySelectorAll('[data-rm-palin]').forEach(
      (b) =>
        (b.onclick = () => {
          cfg.perguntasAlinhamento.splice(Number(b.dataset.rmPalin), 1);
          store.touch();
          renderAbaConfig(box);
        })
    );
    box.querySelector('#add-p-alin').onclick = () => {
      cfg.perguntasAlinhamento.push({
        id: uid('pa'),
        categoria: 'Alinhamento',
        pergunta: 'Nova pergunta de alinhamento?',
        placeholder: '',
      });
      store.touch();
      renderAbaConfig(box);
    };

    box.querySelector('#cfg-cats-ins').oninput = (e) => {
      cfg.categoriasInsatisfacao = e.target.value
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      saveCfg();
    };
  }

  paint();
}

// ============================================================================
// 2. ESTÚDIO DE APRESENTAÇÃO ESTILO GOOGLE APRESENTAÇÕES (SUBIR E MEXER DENTRO)
// ============================================================================
async function renderSessao(main, rawId) {
  const epoch = renderEpoch;
  const [id, queryStr] = String(rawId).split('?');
  const sessao = store.find('onboardings', id);
  if (!sessao) {
    toast('Sessão de onboarding/alinhamento não encontrada.', 'warn');
    location.hash = '#/onboarding';
    return;
  }

  // Normalização de compatibilidade de campos
  sessao.clienteNome ||= sessao.nomeCliente || '';
  sessao.nomeCliente = sessao.clienteNome;
  sessao.participantes ||= sessao.participantesCliente || '';
  sessao.participantesCliente = sessao.participantes;
  sessao.slides ||= [];
  // tópicos dos slides padrão vêm em lista; o estúdio edita um por linha
  sessao.slides.forEach((x) => {
    if (Array.isArray(x.topicos)) x.topicos = x.topicos.join('\n');
  });
  sessao.perguntas ||= [];
  sessao.propostasIds ||= [];
  sessao.escolhas ||= {};
  sessao.historico ||= [];
  sessao.satisfacao ||= {
    nota: null,
    saude: 'naoavaliado',
    categoriasInsatisfacao: [],
    relatoInsatisfacao: '',
    planoAcao: '',
    responsavelAcao: '',
    prazoAcao: '',
    statusAcao: 'Pendente',
  };
  sessao.metas ||= { dias30: '', dias60: '', dias90: '', proximosPassos: '' };
  sessao.metas.dias30 ??= sessao.metas.meta30d || '';
  sessao.metas.dias60 ??= sessao.metas.meta60d || '';
  sessao.metas.dias90 ??= sessao.metas.meta90d || '';
  sessao.estudoCliente ||= {
    nicho: '',
    especialidades: '',
    diferenciais: '',
    concorrentes: '',
    oportunidades: '',
  };
  sessao.instagram ||= {
    arroba: '',
    seguidores: '',
    frequencia: '',
    notaBio: null,
    notaFeed: null,
    notaReels: null,
    pontosFortes: '',
    pontosMelhoria: '',
    printDataUrl: '',
  };
  sessao.ferramentas ||= { linksObservacoes: '', marcadas: [] };
  sessao.persona ||= {
    nomePerfil: '',
    idadePerfil: '',
    localRenda: '',
    dores: '',
    desejos: '',
    objecoes: '',
    canais: '',
    gatilhoDecisao: '',
  };
  sessao.swot ||= { forcas: '', fraquezas: '', oportunidades: '', ameacas: '' };
  sessao.trafego ||= {
    faturamentoAtual: 0,
    expectativaFaturamento: 0,
    ticketMedio: 0,
    investimentoMensal: 1500,
    taxaConversao: 12,
    cplEstimado: 15,
    observacoes: '',
  };
  sessao.ancoragem ||= {
    tituloOferta: 'Assessoria Estratégica Fizgo',
    escopoResumo:
      'Gestão de tráfego pago\nEstratégia e roteiros de conteúdo\nOtimização de funil e acompanhamento',
    valorCheio: 3500,
    valorAncorado: 2490,
    cobranca: 'mensal',
    parcelas: 1,
    prazoCondicao: 'Condição válida para fechamento na reunião',
    okCliente: false,
  };
  sessao.proximaReuniao ||= addDays(sessao.data || today(), 45);
  sessao.alinhamento45 ||= {
    investidoPeriodo: '',
    leadsPeriodo: '',
    vendasPeriodo: '',
    faturamentoPeriodo: '',
    resultadosDestaque: '',
    falhasIdentificadas: '',
    melhoriasAplicadas: '',
    acoesProximos45: '',
    contribuicaoCliente:
      'Responder leads no WhatsApp em até 10 minutos\nEnviar feedbacks semanais de qualidade dos leads\nGravar vídeos brutos seguindo os roteiros enviados\nAprovar criativos em até 24h a 48h',
    mensagemImpacto:
      'Os próximos 45 dias serão o nosso ciclo de aceleração: com o funil ajustado e execução alinhada dos dois lados, vamos transformar tráfego qualificado em faturamento previsível no caixa.',
  };
  sessao.notasSecoes ||= {};
  initStrategy(sessao);
  ensureOperations(sessao, store.state);
  ensureOperationsSlides(sessao);
  if (sessao.entrada.token && sessao.entrada.secret) {
    try {
      await syncEntry(sessao);
      if (!main.isConnected || epoch !== renderEpoch || store.find('onboardings', sessao.id) !== sessao) return;
      ensureOperations(sessao, store.state);
      store.upsert('onboardings', sessao);
    } catch {
      /* A edição local continua disponível sem conexão. */
    }
    if (!main.isConnected || epoch !== renderEpoch || store.find('onboardings', sessao.id) !== sessao) return;
  }

  let modo = queryStr?.includes('entrada')
    ? 'entrada'
    : queryStr?.includes('operacao')
      ? 'operacao'
    : queryStr?.includes('relatorio')
      ? 'relatorio'
      : queryStr?.includes('slides')
        ? 'slides'
        : 'lp'; // 'lp' | 'slides' | 'painel' | 'relatorio'
  let apresentando = Boolean(queryStr?.includes('apresentar'));
  let lpSomenteLeitura = false;
  let slideIdx = 0;
  let pages = [];
  let presenterRoot = null;
  let entrouFsNativo = false;
  let hudTimer = null;

  const salvar = debounce(() => {
    sessao.nomeCliente = sessao.clienteNome;
    sessao.participantesCliente = sessao.participantes;
    store.upsert('onboardings', sessao);
  }, 160);

  const saveOperations = () => {
    if (store.find('onboardings', sessao.id) !== sessao) return;
    store.upsert('onboardings', sessao);
    const select = main.querySelector('#hdr-status');
    if (select && main.querySelector('[data-session-id]')?.dataset.sessionId === sessao.id) select.value = sessao.status;
  };
  const recording = meetingRecordingControls(sessao, saveOperations);
  const openTemplates = () => openMeetingTemplates(sessao, { convertPDF: converterPdfEmSlidesImagens, onApplied: () => { modo = 'slides'; slideIdx = 0; paintHeader(); } });
  async function downloadClientGuide() {
    try {
      const guidePages = await renderClientGuide(sessao, store.state);
      sessao.operacao.guia.geradoEm = new Date().toISOString(); saveOperations();
      await exportPDF(guidePages, '[' + slug(sessao.clienteNome || 'CLIENTE').toUpperCase() + '] GUIA DO CLIENTE ' + sessao.numero);
    } catch (error) { toast('Não foi possível preparar o guia: ' + error.message, 'err'); }
  }
  function renderModoOperacao(stage) {
    stage.innerHTML = operationsEditorHTML(sessao, store.state);
    bindOperations(stage, sessao, store.state, { save: saveOperations, rerender: () => renderModoOperacao(stage), guide: downloadClientGuide, proposals: () => abrirModalVincularProposta(() => renderModoOperacao(stage)) });
  }
  async function renderModoGuia(stage) {
    stage.innerHTML = '<div class="pad"><div class="ops-actions"><button class="btn btn-go" id="guide-download">Baixar Guia do Cliente</button><button class="btn" id="guide-print">Imprimir guia</button><button class="btn" id="guide-delivered">' + (sessao.operacao.guia.entregueEm ? '✓ Entrega registrada' : 'Registrar entrega ao cliente') + '</button></div><p class="small muted">Documento para o cliente com empresa, equipe, escopo, prazos, aprovações, ferramentas e decisões. Depois de enviar o documento, registre a entrega.</p><div class="fz-doc guide-preview-wrap" id="guide-preview"></div></div>';
    stage.querySelector('#guide-download').onclick = downloadClientGuide;
    stage.querySelector('#guide-delivered').onclick = () => { sessao.operacao.guia.entregueEm = new Date().toISOString(); saveOperations(); paintHeader(); };
    const guidePages = await renderClientGuide(sessao, store.state);
    if (!stage.isConnected) return;
    stage.querySelector('#guide-preview').innerHTML = guidePages.join('');
    stage.querySelector('#guide-print').onclick = () => printPages(guidePages);
  }

  function slidesAtivos() {
    ensureOperationsSlides(sessao);
    return sessao.slides.filter((s) => s.ativo !== false);
  }

  // Modal para Subir Apresentação Pronta (PDF de múltiplos slides ou Imagens) ou Conectar Google Apresentações
  function abrirModalSubirApresentacao(onDone) {
    const m = modal(
      '📤 Subir Apresentação ou Conectar Google Apresentações',
      `<div style="display:flex;flex-direction:column;gap:16px">
        <div class="box" style="background:rgba(0,240,122,.06);border:1.5px dashed var(--green-d);padding:16px">
          <h4 style="margin:0 0 6px;color:var(--teal)">1. Subir Apresentação do Computador (PDF ou Imagens de Slides)</h4>
          <p class="small muted" style="margin:0 0 12px">
            Suba um <b>arquivo PDF</b> (exportado do Google Apresentações, Canva ou PowerPoint) ou selecione <b>várias imagens (PNG/JPG)</b> de uma vez.
            Cada página vira um <b>Slide editável no seu roteiro</b>, onde você pode clicar, adicionar <b>Caixas de Texto</b>, escrever por cima, reordenar ou colocar perguntas no meio!
          </p>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <label class="btn btn-go" style="cursor:pointer">
              ${ICON.upload} Escolher PDF ou Imagens de Slides
              <input type="file" id="up-slides-files" accept="application/pdf,image/*" multiple style="display:none">
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;cursor:pointer">
              <input type="checkbox" id="chk-substituir-slides"> Substituir os slides atuais pelos subidos
            </label>
          </div>
          <div id="up-slides-status" class="small" style="margin-top:8px;color:var(--teal);font-weight:700"></div>
        </div>

        <div class="box" style="padding:16px">
          <h4 style="margin:0 0 6px;color:var(--teal)">2. Conectar Link Direto do Google Apresentações / Canva</h4>
          <p class="small muted" style="margin:0 0 10px">
            Cole o link do <b>Google Apresentações</b>. <b>Importar</b> traz cada slide para cá, editável e salvo no sistema (compartilhe no Google como "Qualquer pessoa com o link"). <b>Só conectar</b> abre o Google ao lado das perguntas, sem copiar os slides.
          </p>
          <div class="fgrid">
            <div class="field c9">
              <input class="in" id="inp-gslides-url" value="${esc(sessao.googleSlidesUrl || '')}" placeholder="Ex.: https://docs.google.com/presentation/d/1aBcDeFgHiJkLmNoPqRsTuVwXyZ/edit">
            </div>
            <div class="field c3">
              <select class="in" id="sel-gslides-modo">
                <option value="edit" ${sessao.googleSlidesModo !== 'embed' ? 'selected' : ''}>Modo Edição (/edit)</option>
                <option value="embed" ${sessao.googleSlidesModo === 'embed' ? 'selected' : ''}>Modo Apresentar (/embed)</option>
              </select>
            </div>
          </div>
          <div style="display:flex;gap:8px;margin-top:10px">
            <button class="btn btn-go btn-sm" id="btn-importar-gslides" title="Baixa os slides do Google e transforma em slides editáveis aqui (a apresentação precisa estar compartilhada por link)">${ICON.download} Importar como slides editáveis</button>
            <button class="btn btn-dark btn-sm" id="btn-salvar-gslides">${ICON.check} Só conectar o link</button>
            ${sessao.googleSlidesUrl ? `<button class="btn btn-sm btn-danger" id="btn-rm-gslides">${ICON.trash} Desconectar Link</button>` : ''}
          </div>
        </div>
      </div>`,
      `<button class="btn" data-close>Fechar</button>`
    );

    const fileInp = m.el.querySelector('#up-slides-files');
    const stEl = m.el.querySelector('#up-slides-status');

    const processar = async (files) => {
      if (!files.length) return;
      const substituir = m.el.querySelector('#chk-substituir-slides').checked;
      stEl.textContent = '⏳ Processando páginas e montando slides editáveis...';

      const novosSlides = [];
      for (const f of files) {
        if ((f.type || '').includes('pdf') || f.name.toLowerCase().endsWith('.pdf')) {
          try {
            const paginas = await converterPdfEmSlidesImagens(f);
            paginas.forEach((pg) => {
              novosSlides.push({
                id: uid('sl'),
                tipo: 'livre',
                titulo: `${f.name.replace(/\.pdf$/i, '')} — Pág. ${pg.pagina}`,
                subtitulo: '',
                conteudo: '',
                topicos: '',
                bgImage: pg.dataUrl,
                caixasTexto: [],
                ativo: true,
              });
            });
          } catch {
            // Fallback offline se CDN não carregar: guarda o PDF embutido
            const dUrl = await fileToDataURL(f);
            novosSlides.push({
              id: uid('sl'),
              tipo: 'pdf_embed',
              titulo: f.name.replace(/\.pdf$/i, ''),
              pdfDataUrl: dUrl,
              caixasTexto: [],
              ativo: true,
            });
          }
        } else if ((f.type || '').startsWith('image/')) {
          const dUrl = await fileToDataURL(f);
          novosSlides.push({
            id: uid('sl'),
            tipo: 'livre',
            titulo: f.name.replace(/\.[^.]+$/, ''),
            subtitulo: '',
            conteudo: '',
            topicos: '',
            bgImage: dUrl,
            caixasTexto: [],
            ativo: true,
          });
        }
      }

      if (novosSlides.length) {
        if (substituir) sessao.slides = novosSlides;
        else sessao.slides.splice(slideIdx + 1, 0, ...novosSlides);
        store.upsert('onboardings', sessao);
        toast(`${novosSlides.length} slide(s) importado(s)! Você já pode mexer dentro deles.`);
        m.close();
        if (onDone) onDone();
      } else {
        stEl.textContent = 'Não foi possível ler o arquivo selecionado.';
      }
    };
    fileInp.onchange = (e) => processar([...(e.target.files || [])]);

    // Google Apresentações compartilhado por link → PDF (pelo servidor local) → slides editáveis
    m.el.querySelector('#btn-importar-gslides').onclick = async () => {
      const id = (m.el
        .querySelector('#inp-gslides-url')
        .value.match(/presentation\/d\/([a-zA-Z0-9_-]+)/) || [])[1];
      if (!id)
        return toast(
          'Cole o link do Google Apresentações (docs.google.com/presentation/d/...).',
          'warn'
        );
      stEl.textContent = '⏳ Baixando a apresentação do Google...';
      try {
        const r = await fetch(`/api/google-slides/pdf?id=${encodeURIComponent(id)}`);
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || `Erro ${r.status}`);
        await processar([
          new File([await r.blob()], 'Google Apresentações.pdf', { type: 'application/pdf' }),
        ]);
      } catch (err) {
        stEl.textContent = `⚠️ ${err.message}`;
      }
    };

    m.el.querySelector('#btn-salvar-gslides').onclick = () => {
      const raw = m.el.querySelector('#inp-gslides-url').value.trim();
      sessao.googleSlidesUrl = raw;
      sessao.googleSlidesModo = m.el.querySelector('#sel-gslides-modo').value;
      sessao.usarGoogleSlides = Boolean(raw);
      store.upsert('onboardings', sessao);
      m.close();
      toast(raw ? 'Google Apresentações conectado!' : 'Link removido.');
      if (onDone) onDone();
    };

    m.el.querySelector('#btn-rm-gslides')?.addEventListener('click', () => {
      sessao.googleSlidesUrl = '';
      sessao.usarGoogleSlides = false;
      store.upsert('onboardings', sessao);
      m.close();
      if (onDone) onDone();
    });
  }

  function formatarUrlGoogleSlides(url, modoEmbed = 'edit') {
    const u = String(url || '').trim();
    if (!u) return '';
    const m = u.match(/presentation\/d\/([a-zA-Z0-9_-]+)/);
    if (m) {
      return `https://docs.google.com/presentation/d/${m[1]}/${modoEmbed === 'embed' ? 'embed?start=false&loop=false&delayms=5000' : 'edit?usp=sharing'}`;
    }
    return u;
  }

  function abrirModalVincularProposta(onDone) {
    const st = store.state;
    const todas = st.propostas || [];
    const m = modal(
      '💼 Colocar / Criar Proposta na Apresentação',
      `<p class="muted" style="margin-top:0">Selecione as propostas comerciais que deseja exibir no slide de Propostas e incluir automaticamente no Relatório A4 da reunião, ou crie uma proposta agora mesmo.</p>
      <div style="display:flex;flex-direction:column;gap:8px;max-height:300px;overflow:auto;margin-bottom:14px">
        ${
          todas.length
            ? todas
                .map((p) => {
                  const ja = sessao.propostasIds.includes(p.id);
                  const ops = (p.opcoes || [])
                    .map(
                      (o) =>
                        `${o.nome}: ${brlShort(calcOpcao(o, st.settings.regras).final || calcOpcao(o, st.settings.regras).unicoTotal)}`
                    )
                    .join(' · ');
                  return `<label class="box" style="display:flex;align-items:center;gap:10px;cursor:pointer;padding:10px">
            <input type="checkbox" value="${p.id}" class="chk-prop" ${ja ? 'checked' : ''}>
            <div style="flex:1">
              <b>${esc(p.numero)} — ${esc(p.saudacao || p.titulo || 'Proposta')}</b>
              <div class="small muted">${esc(ops || p.titulo || '')}</div>
            </div>
            <span class="chip">${esc(p.status)}</span>
          </label>`;
                })
                .join('')
            : '<div class="small muted">Nenhuma proposta cadastrada ainda.</div>'
        }
      </div>
      <div class="box" style="background:rgba(0,240,122,.06);border:1px dashed var(--mint-ink)">
        <b style="font-size:13px">⚡ Precisa criar uma nova proposta comercial para esta reunião?</b>
        <div style="display:flex;gap:8px;margin-top:8px">
          <button class="btn btn-sm btn-dark" id="btn-criar-prop-agora">${ICON.plus} Criar Nova Proposta para ${esc(sessao.clienteNome || 'este Cliente')}</button>
        </div>
      </div>`,
      `<button class="btn" data-close>Cancelar</button><button class="btn btn-go" id="btn-salvar-props">${ICON.check} Aplicar na Apresentação</button>`
    );

    m.el.querySelector('#btn-salvar-props').onclick = () => {
      sessao.propostasIds = [...m.el.querySelectorAll('.chk-prop:checked')].map((c) => c.value);
      store.upsert('onboardings', sessao);
      m.close();
      toast('Propostas atualizadas na apresentação!');
      if (onDone) onDone();
    };

    m.el.querySelector('#btn-criar-prop-agora').onclick = () => {
      const p = novaProposta(sessao.clienteId || null);
      if (!sessao.clienteId && sessao.clienteNome) {
        p.saudacao = sessao.clienteNome;
        store.upsert('propostas', p);
      }
      if (!sessao.propostasIds.includes(p.id)) sessao.propostasIds.push(p.id);
      store.upsert('onboardings', sessao);
      m.close();
      toast('Proposta criada e vinculada! Abrindo editor da proposta...');
      location.hash = `#/proposta/${p.id}`;
    };
  }

  function adicionarPerguntaModal(onDone) {
    const m = modal(
      '❓ Nova Pergunta Personalizada',
      `<div class="fgrid">
        <div class="field c4">
          <label class="lbl">Categoria</label>
          <input class="in" id="np-cat" value="${tipoSessao(sessao.tipo).cat}" placeholder="Ex.: Comercial, Tráfego...">
        </div>
        <div class="field c8">
          <label class="lbl">Pergunta</label>
          <input class="in" id="np-perg" placeholder="Digite a pergunta que será respondida na reunião...">
        </div>
        <div class="field c12">
          <label class="lbl">Resposta já coletada (opcional — pode preencher no slide)</label>
          <textarea class="in" id="np-resp" rows="3" placeholder="Preencha aqui ou direto durante a apresentação..."></textarea>
        </div>
      </div>`,
      `<button class="btn" data-close>Cancelar</button><button class="btn btn-go" id="np-ok">${ICON.plus} Adicionar Pergunta</button>`
    );
    m.el.querySelector('#np-ok').onclick = () => {
      const perg = m.el.querySelector('#np-perg').value.trim();
      if (!perg) return toast('Digite a pergunta.', 'warn');
      sessao.perguntas.push({
        id: uid('perg'),
        categoria: m.el.querySelector('#np-cat').value.trim() || 'Geral',
        pergunta: perg,
        placeholder: 'Digite a resposta coletada na hora...',
        resposta: m.el.querySelector('#np-resp').value,
      });
      store.upsert('onboardings', sessao);
      m.close();
      toast('Pergunta adicionada!');
      if (onDone) onDone();
    };
  }

  function adicionarSlideModal(onDone) {
    const m = modal(
      '➕ Novo Slide (Estilo Google Apresentações)',
      `<div class="fgrid">
        <div class="field c6">
          <label class="lbl">Escolha o Layout / Tipo do Slide</label>
          <select class="in" id="ns-tipo">
            <option value="livre">✨ Slide Livre (Título + Caixas de Texto / Imagem)</option>
            <option value="empresa">🏢 Apresentação Institucional / Cards de Tópicos</option>
            <option value="fluxo">⚙️ Fluxo de Trabalho / Regras / SLA</option>
            <option value="perguntas">❓ Perguntas Interativas (Preencher na Hora)</option>
            <option value="propostas">💼 Apresentação de Propostas Comerciais</option>
            ${WORKSHOP_SLIDES.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}
            <option value="metas">🎯 Metas 30/60/90 Dias & Próximos Passos</option>
            <option value="capa">🎬 Capa / Identificação da Reunião</option>
          </select>
        </div>
        <div class="field c6">
          <label class="lbl">Título Inicial do Slide</label>
          <input class="in" id="ns-tit" value="Novo Slide da Apresentação" placeholder="Você também pode editar clicando direto no slide">
        </div>
        <div class="field c12">
          <label class="lbl">Subtítulo (opcional)</label>
          <input class="in" id="ns-sub" placeholder="Clique no slide depois para editar livremente">
        </div>
        <div class="field c12">
          <label class="lbl">Tópicos / Cards (opcional — 1 por linha)</label>
          <textarea class="in" id="ns-top" rows="3" placeholder="Ponto 1\nPonto 2"></textarea>
        </div>
      </div>`,
      `<button class="btn" data-close>Cancelar</button><button class="btn btn-go" id="ns-ok">${ICON.plus} Inserir Slide</button>`
    );
    m.el.querySelector('#ns-ok').onclick = () => {
      const novo = {
        id: uid('sl'),
        tipo: m.el.querySelector('#ns-tipo').value,
        titulo: m.el.querySelector('#ns-tit').value.trim() || 'Novo Slide',
        subtitulo: m.el.querySelector('#ns-sub').value.trim(),
        conteudo: '',
        topicos: m.el.querySelector('#ns-top').value.trim(),
        caixasTexto: [],
        ativo: true,
      };
      sessao.slides.splice(slideIdx + 1, 0, novo);
      store.upsert('onboardings', sessao);
      slideIdx = Math.min(slidesAtivos().length - 1, slideIdx + 1);
      m.close();
      toast('Slide inserido! Clique em qualquer texto do slide para editar.');
      if (onDone) onDone();
    };
  }

  function paintHeader() {
    const sm = SAUDE_META[sessao.satisfacao?.saude || 'naoavaliado'] || SAUDE_META.naoavaliado;
    main.innerHTML = `
      <header class="top onb-session-header" data-session-id="${esc(sessao.id)}">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <a class="btn btn-sm" href="#/onboarding">${ICON.back} Onboarding & CS</a>
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <h1 style="font-size:18px;margin:0">${esc(sessao.titulo || sessao.clienteNome || 'Sessão')}</h1>
              <span class="chip ${tipoSessao(sessao.tipo).chip}">${tipoSessao(sessao.tipo).curto}</span>
              <span class="chip ${sm.chip}" id="hdr-saude">${sm.icon} ${sm.label}${sessao.satisfacao?.nota == null ? '' : ' (' + csatLabel(sessao.satisfacao.nota) + ')'}</span>
              <span class="chip ${sessao.operacao.guia.entregueEm ? 's-assinado' : 's-rascunho'}">${sessao.operacao.guia.entregueEm ? '✓ Guia entregue' : 'Guia a enviar'}</span>
            </div>
            <p class="small muted" style="margin:2px 0 0">${esc(sessao.numero)} · Cliente: <b>${esc(sessao.clienteNome || 'Não definido')}</b> · Data: ${fmtDate(sessao.data)}</p>
          </div>
        </div>
        <div class="top-r">
          <button class="btn btn-sm btn-go" id="hdr-apresentar">${ICON.play} Apresentar LP em Tela Cheia</button>
          ${recordingButtonHTML(sessao)}
          <button class="btn btn-sm" id="hdr-templates">Modelos de reunião</button>
          <button class="btn btn-sm" id="hdr-guide">Guia do Cliente</button>
          <button class="btn btn-sm" id="hdr-baixar-deck">${ICON.download} Baixar Apresentação</button>
          <button class="btn btn-sm btn-dark" id="hdr-up-slides">📤 Subir Slides / Google</button>
          <div class="tabs" style="margin:0">
            <button class="${modo === 'entrada' ? 'on' : ''}" data-modo="entrada">Formulário de entrada</button>
            <button class="${modo === 'lp' ? 'on' : ''}" data-modo="lp">🌐 LP Ao Vivo (Apresentar & Editar)</button>
            <button class="${modo === 'slides' ? 'on' : ''}" data-modo="slides">🎬 Slides / Upload</button>
            <button class="${modo === 'painel' ? 'on' : ''}" data-modo="painel">📝 Painel & CSAT</button>
            <button class="${modo === 'operacao' ? 'on' : ''}" data-modo="operacao">Equipe, SLA & entrega</button>
            <button class="${modo === 'guia' ? 'on' : ''}" data-modo="guia">Guia do Cliente</button>
            <button class="${modo === 'relatorio' ? 'on' : ''}" data-modo="relatorio">📄 Ata interna A4</button>
          </div>
          <select class="in" id="hdr-status" style="width:auto;font-weight:700">
            ${['Em andamento', 'Concluído', 'Pendente Ação'].map((s) => `<option ${sessao.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
      </header>
      <div id="onb-stage"></div>`;

    main.querySelector('#hdr-apresentar').onclick = () => entrarApresentacao();
    main.querySelector('#hdr-templates').onclick = openTemplates;
    main.querySelector('#hdr-guide').onclick = () => { modo = 'guia'; paintHeader(); };
    main.querySelector('#hdr-baixar-deck').onclick = () => baixarApresentacaoPDF();
    main.querySelector('#hdr-up-slides').onclick = () =>
      abrirModalSubirApresentacao(() => paintHeader());
    main.querySelectorAll('[data-modo]').forEach(
      (b) =>
        (b.onclick = () => {
          modo = b.dataset.modo;
          paintHeader();
        })
    );
    main.querySelector('#hdr-status').onchange = (e) => {
      try { setMeetingStatus(sessao, e.target.value); }
      catch (error) { e.target.value = sessao.status; toast(error.message, 'warn', 9000); return; }
      store.upsert('onboardings', sessao);
      if (sessao.status === 'Concluído') { modo = 'guia'; paintHeader(); }
      toast(`Status atualizado para ${sessao.status}`);
    };

    const stage = main.querySelector('#onb-stage');
    if (modo === 'entrada') renderModoEntrada(stage);
    else if (modo === 'lp') renderModoLP(stage);
    else if (modo === 'slides') renderModoSlides(stage);
    else if (modo === 'painel') renderModoPainel(stage);
    else if (modo === 'operacao') renderModoOperacao(stage);
    else if (modo === 'guia') renderModoGuia(stage);
    else renderModoRelatorio(stage);
    recording.refresh();
  }

  function renderModoEntrada(host) {
    host.innerHTML = `<div class="onb-lp-shell onb-redesign entrada-workspace"><div class="onb-lp-body">
      <div class="entrada-context-bar"><div><span class="entrada-eyebrow">FORMULÁRIO DE ENTRADA</span><strong>${esc(sessao.clienteNome || sessao.nomeCliente || 'Novo cliente')}</strong></div><details><summary>Nicho: ${esc(NICHOS[sessao.estrategia.nicho]?.nome || 'Personalizado')}</summary><label class="onb-lp-field"><span>Nicho / modelo de perguntas</span><select id="strategy-niche">${nicheOptions(
        sessao.estrategia.nicho
      )
        .map(
          ([key, n]) =>
            `<option value="${key}" ${sessao.estrategia.nicho === key ? 'selected' : ''}>${esc(n.nome)}</option>`
        )
        .join(
          ''
        )}</select></label><p class="small">Depois de escolher o nicho, aplique as perguntas em “Personalizar formulário de entrada”.</p></details></div>
      ${strategyHTML(sessao, false, { entradaOnly: true })}
      </div></div>`;
    bindStrategy(host, sessao, false, () => renderModoEntrada(host));
  }

  function baixarApresentacaoPDF() {
    const list = slidesAtivos();
    const e = store.state.settings.empresa || {};
    const htmls = list.map((sl, i) => {
      const prevIdx = slideIdx;
      slideIdx = i;
      const html = renderSlideCanvasHTML(sl, list, e, { editavel: false });
      slideIdx = prevIdx;
      return `<div style="width:1280px;height:720px;display:flex">${html}</div>`;
    });
    const nome = `[${slug(sessao.clienteNome || 'CLIENTE').toUpperCase()}] APRESENTACAO ${sessao.numero}`;
    exportSlidesPDF(htmls, nome);
  }

  // --------------------------------------------------------------------------
  // MODO 0 (PADRÃO): LP INTERATIVA (APRESENTAÇÃO VISUAL CONTÍNUA + EDIÇÃO AO VIVO)
  // --------------------------------------------------------------------------
  function renderModoLP(host, { telaCheia = false } = {}) {
    const e = store.state.settings.empresa || {};
    const presentationCopy=store.state.settings.personalizacao?.apresentacoes||{};
    const cfg = store.state.settings.onboarding || {};
    const isOnboarding = sessao.tipo === 'onboarding';
    const isVendas = sessao.tipo === 'apresentacao';
    const isAlin = sessao.tipo === 'alinhamento';
    const est = sessao.estudoCliente;
    const ig = sessao.instagram;
    const ferr = sessao.ferramentas;
    const per = sessao.persona;
    const sw = sessao.swot;
    const anc = sessao.ancoragem;
    const a45 = sessao.alinhamento45;
    const m = sessao.metas;
    const tools = cfg.ferramentasApoio || [];
    const guiaPassos =
      cfg.instrucoesConducao?.[sessao.tipo] || cfg.instrucoesConducao?.onboarding || [];
    const uploadedSlides = (sessao.slides || []).filter((s) => s.bgImage || s.tipo === 'pdf_embed');
    const props = (sessao.propostasIds || [])
      .map((pid) => store.find('propostas', pid))
      .filter(Boolean);
    const ro = lpSomenteLeitura;
    const disAttr = ro ? 'readonly disabled' : '';

    const footnote = (
      chave,
      dica = 'Caso o cliente comente algo nesta parte, registre aqui...'
    ) => `
      <div class="onb-lp-footnote">
        <span>📝 Nota de rodapé:</span>
        <input type="text" data-fn="${chave}" value="${esc(sessao.notasSecoes?.[chave] || '')}" placeholder="${esc(dica)}" ${ro ? 'readonly' : ''}>
      </div>`;

    const ancCalcHTML = () => {
      const cheio = num(anc.valorCheio);
      const esp = num(anc.valorAncorado);
      const eco = Math.max(0, cheio - esp);
      const pctOff = cheio > 0 && eco > 0 ? Math.round((eco / cheio) * 100) : 0;
      const sufixo =
        anc.cobranca === 'mensal'
          ? '/mês'
          : anc.cobranca === 'parcelado' && num(anc.parcelas) > 1
            ? ` (${num(anc.parcelas)}x de ${brlShort(esp / Math.max(1, num(anc.parcelas)))})`
            : ' (Pacote fechado)';
      return `
        <div class="onb-anc-preview">
          <span class="onb-pill" style="margin-bottom:8px">VALOR ANCORADO NA REUNIÃO</span>
          <h4>${esc(anc.tituloOferta || 'Proposta estratégica')}</h4>
          ${cheio > esp ? `<div class="onb-anc-old">Valor de tabela / referência: <s>${brlShort(cheio)}${anc.cobranca === 'mensal' ? '/mês' : ''}</s></div>` : ''}
          <div class="onb-anc-price">${brlShort(esp)}<span>${sufixo}</span></div>
          ${eco > 0 ? `<div class="onb-anc-save">✔ Economia imediata de <b>${brlShort(eco)}</b> (${pctOff}% OFF na condição de reunião)</div>` : ''}
          <ul class="onb-anc-list">
            ${String(anc.escopoResumo || '')
              .split('\n')
              .map((x) => x.trim())
              .filter(Boolean)
              .map((x) => `<li>✔ ${esc(x)}</li>`)
              .join('')}
          </ul>
          ${anc.prazoCondicao ? `<p class="small" style="opacity:.82;margin:8px 0 0">${esc(anc.prazoCondicao)}</p>` : ''}
        </div>`;
    };

    const navLinks = isAlin
      ? [
          ['lp-hero', 'Início'],
          ['lp-alinhamento', 'Ciclo 45 Dias'],
          ['lp-perguntas', 'Perguntas'],
          ['lp-trafego', 'Cenários de tráfego'],
          ['lp-slides-area', 'Material / PDF'],
        ]
      : isVendas
        ? [
            ['lp-hero', 'Início'],
            ['lp-estudo', 'Estudo & Insta'],
            ['lp-trafego', 'Tráfego & ROI'],
            ['lp-perguntas', 'Diagnóstico'],
            ['lp-proposta', 'Valor Ancorado'],
            ['lp-slides-area', 'Slides / PDF'],
          ]
        : [
            ['lp-hero', 'Início'],
            ['lp-estudo', 'Estudo & Insta'],
            ['lp-persona', 'Persona & SWOT'],
            ['lp-trafego', 'Tráfego & Metas'],
            ['lp-perguntas', 'Triagem'],
            ['lp-metas', '30/60/90d'],
            ['lp-slides-area', 'Slides / PDF'],
          ];

    navLinks.splice(
      1,
      0,
      ['lp-estrategia', 'Mercado & foco'],
      ...(!isAlin ? [['lp-inteligencia', 'Direção e plano']] : []),
      ['lp-mensagem', 'Mensagem e valor'],
      ['lp-conteudo', 'Pautas'],
      ['lp-atendimento', 'Atendimento']
    );

    if (!isVendas) navLinks.splice(1, 0, ['lp-operacao', 'Equipe, SLA & aprovações']);
    host.innerHTML = `
      <div class="onb-lp-shell onb-redesign ${isAlin ? 'is-alinhamento' : 'is-onboarding'} ${telaCheia ? 'is-fs' : ''} ${ro ? 'is-readonly' : ''}">
        <!-- BARRA SUPERIOR FLUTUANTE DA LP -->
        <nav class="onb-lp-topbar">
          <div class="onb-lp-navpills">
            ${navLinks.map(([href, label]) => `<a href="#${href}" data-lp-jump="${href}">${label}</a>`).join('')}
          </div>
          <div class="onb-lp-actions">
            ${recordingButtonHTML(sessao)}
            <button type="button" class="btn btn-sm" id="lp-btn-guia">🎙️ Guia de Condução</button>
            <button type="button" class="btn btn-sm" id="lp-btn-ro">${ro ? '✎ Editar na Hora' : '👁 Visão Limpa'}</button>
            <button type="button" class="btn btn-sm" id="lp-btn-dl">${ICON.download} Baixar Apresentação</button>
            ${
              telaCheia
                ? `<button type="button" class="btn btn-sm btn-danger" id="lp-btn-exit-fs">✕ Sair da Tela Cheia</button>`
                : `<button type="button" class="btn btn-sm btn-go" id="lp-btn-fs">${ICON.play} Tela Cheia</button>`
            }
          </div>
        </nav>

        <div class="onb-lp-body">
          <!-- 1. HERO LP -->
          <section class="onb-lp-sec onb-lp-hero" id="lp-hero">
            <div class="onb-lp-hero-top">
              <div>${brandLogo('claro', 34,'horizontal','apresentacoes')}</div>
              <span class="onb-pill">${isAlin ? '🤝 ALINHAMENTO ESTRATÉGICO · CICLO DE 45 DIAS' : isVendas ? '💼 APRESENTAÇÃO CONSULTIVA DE VENDAS' : '🚀 ONBOARDING ESTRATÉGICO DE ENTRADA'}</span>
            </div>
            <div class="onb-editorial-hero-grid"><div class="onb-editorial-hero-copy">
            <div class="onb-lp-eyebrow">${esc(e.nomeFantasia||e.razaoSocial||'Sua empresa')} <span>/</span> ${isAlin ? 'EVOLUÇÃO & PRÓXIMOS PASSOS' : isVendas ? 'ESTRATÉGIA & CRESCIMENTO' : 'O INÍCIO DE UMA PARCERIA'}</div>
            <h1 class="onb-lp-headline">${presentationCopy[isAlin?'tituloAlinhamento':'tituloOnboarding']?esc(presentationCopy[isAlin?'tituloAlinhamento':'tituloOnboarding']).replace(/\n/g,'<br>'):isAlin ? 'Clareza para evoluir.<br><em>Foco para acelerar.</em>' : isVendas ? 'Uma estratégia feita<br><em>para o seu próximo passo.</em>' : 'Grandes resultados<br><em>começam com direção.</em>'}</h1>
            <input aria-label="Título da apresentação" class="onb-lp-h1" data-lps="titulo" value="${esc(sessao.titulo || '')}" placeholder="Título da Apresentação..." ${disAttr}>
            <p class="onb-lp-subtitle">${
              presentationCopy[isAlin?'subtituloAlinhamento':'subtituloOnboarding']?esc(presentationCopy[isAlin?'subtituloAlinhamento':'subtituloOnboarding']):isAlin
                ? 'Análise transparente dos últimos 45 dias, melhorias aplicadas, ações conjuntas e metas de aceleração.'
                : isVendas
                  ? 'Diagnóstico do seu cenário atual, cenários de investimento em tráfego e condição exclusiva desenhada para o seu momento.'
                  : 'Mapeamento completo do negócio, estudo prévio, persona, matriz SWOT, cenários de tráfego e plano de voo 30/60/90 dias.'
            }</p>

            </div>${presentationArtworkHTML(sessao, 'lp-editorial-art')}</div>
            ${ro ? '' : coverSettingsHTML(sessao)}
            <div class="onb-lp-meta4">
              <div class="onb-lp-field"><label>Cliente / Empresa</label><input data-lps="clienteNome" value="${esc(sessao.clienteNome || '')}" placeholder="Nome do cliente..." ${disAttr}></div>
              <div class="onb-lp-field"><label>Participantes</label><input data-lps="participantes" value="${esc(sessao.participantes || '')}" placeholder="Quem está na call..." ${disAttr}></div>
              <div class="onb-lp-field"><label>Responsável pela condução</label><input data-lps="responsavelFizgo" value="${esc(sessao.responsavelFizgo || e.representante || '')}" placeholder="Responsável..." ${disAttr}></div>
              <div class="onb-lp-field"><label>${isAlin ? 'Próxima Reunião (+45d)' : 'Data da Reunião'}</label><input type="date" data-lps="${isAlin ? 'proximaReuniao' : 'data'}" value="${esc(isAlin ? sessao.proximaReuniao || '' : sessao.data || '')}" ${disAttr}></div>
            </div>
            <div class="onb-lp-agenda" aria-label="Roteiro da reunião">
              ${(isAlin
                ? [
                    ['01', 'Olhar para os resultados', 'O que aprendemos neste ciclo'],
                    ['02', 'Alinhar expectativas', 'Feedbacks, prioridades e oportunidades'],
                    ['03', 'Definir o próximo passo', 'Um plano de ação para os próximos 45 dias'],
                  ]
                : [
                    ['01', 'Conhecer o seu negócio', 'Contexto, público e oportunidades'],
                    ['02', 'Traçar a estratégia', 'Objetivos claros e metas de crescimento'],
                    ['03', 'Construir juntos', 'Responsabilidades e próximos passos'],
                  ]
              )
                .map(
                  ([n, title, desc]) =>
                    `<div class="onb-lp-agenda-item"><span>${n}</span><div><strong>${title}</strong><small>${desc}</small></div></div>`
                )
                .join('')}
            </div>
            ${footnote('hero', 'Nota rápida da abertura ou expectativa inicial que o cliente mencionou...')}
            ${!isVendas ? `<div class="ops-opening-notice"><div><span class="ops-eyebrow">ANTES DE COMEÇAR</span><p>${esc(sessao.operacao.gravacao.aviso)}</p></div>${recordingButtonHTML(sessao)}</div>` : ''}
          </section>

          ${!isVendas ? operationsPresentationHTML(sessao) : ''}
          ${isAlin ? alignmentSectionHTML(sessao, ro) : ''}
          ${sessao.contextoOrigem ? `<div class="context-reused">Base de trabalho: ${esc(sessao.contextoOrigem.numero)} · ${fmtDate(sessao.contextoOrigem.data)}. Revise o que mudou neste ciclo.</div>` : ''}
          ${isAlin ? `<details class="onb-lp-sec cycle-research-appendix"><summary>Revisitar contexto, estudo de mercado e foco</summary>${strategyHTML(sessao, ro, { studyOnly: true })}</details>` : strategyHTML(sessao, ro, { studyOnly: true })}
          ${isAlin ? '' : onboardingVisualHTML(sessao, ro)}

          ${
            !isAlin
              ? `
          <!-- 2. ESTUDO PRÉVIO DO CLIENTE + ANÁLISE DE INSTAGRAM + FERRAMENTAS -->
          <section class="onb-lp-sec" id="lp-estudo">
            <div class="onb-lp-sec-head">
              <div>
                <span class="onb-pill">🔍 SURPRESA DE IMPACTO · ESTUDO PRÉVIO</span>
                <h2>Raio-X do Negócio & Análise de Instagram</h2>
                <p class="small muted" style="color:#94A3B8">Estudo preparado previamente para mostrar domínio do nicho, diferenciais e gargalos de posicionamento logo na abertura.</p>
              </div>
              <label class="btn btn-sm" style="cursor:pointer">
                📸 Subir Print do Instagram
                <input type="file" id="lp-ig-print" accept="image/*" style="display:none" ${ro ? 'disabled' : ''}>
              </label>
            </div>

            <div class="onb-lp-grid2">
              <div class="onb-lp-card">
                <h3>🏢 Estudo Prévio do Cliente</h3>
                <div class="onb-lp-formgrid">
                  <div class="onb-lp-field"><label>Nicho / Segmento</label><input data-obj="estudoCliente" data-k="nicho" value="${esc(est.nicho || '')}" placeholder="Ex.: Odontologia estética, Restaurante..." ${disAttr}></div>
                  <div class="onb-lp-field"><label>Especialidades / Carros-chefe</label><input data-obj="estudoCliente" data-k="especialidades" value="${esc(est.especialidades || '')}" placeholder="Serviços de maior margem/demanda..." ${disAttr}></div>
                  <div class="onb-lp-field full"><label>Diferenciais Encontrados</label><textarea rows="2" data-obj="estudoCliente" data-k="diferenciais" placeholder="O que torna o negócio único frente à concorrência..." ${disAttr}>${esc(est.diferenciais || '')}</textarea></div>
                  <div class="onb-lp-field full"><label>Concorrentes & Referências Analisadas</label><textarea rows="2" data-obj="estudoCliente" data-k="concorrentes" placeholder="Quem disputa o mesmo cliente na região..." ${disAttr}>${esc(est.concorrentes || '')}</textarea></div>
                  <div class="onb-lp-field full"><label>Oportunidades de Impacto Imediato</label><textarea rows="2" data-obj="estudoCliente" data-k="oportunidades" placeholder="Oportunidades identificadas pela equipe antes do início..." ${disAttr}>${esc(est.oportunidades || '')}</textarea></div>
                </div>
              </div>

              <div class="onb-lp-card">
                <h3>📱 Auditoria de Instagram ${ig.arroba ? `<span class="chip s-aprovada">${esc(ig.arroba)}</span>` : ''}</h3>
                <div class="onb-lp-formgrid">
                  <div class="onb-lp-field"><label>@ Arroba</label><input data-obj="instagram" data-k="arroba" value="${esc(ig.arroba || '')}" placeholder="@perfil" ${disAttr}></div>
                  <div class="onb-lp-field"><label>Seguidores / Freq.</label><input data-obj="instagram" data-k="seguidores" value="${esc(ig.seguidores || '')}" placeholder="Ex.: 12,4k · 3x/sem" ${disAttr}></div>
                  <div class="onb-lp-field"><label>Nota Bio (0-10)</label><input type="number" min="0" max="10" data-obj="instagram" data-k="notaBio" value="${ig.notaBio ?? ''}" ${disAttr}></div>
                  <div class="onb-lp-field"><label>Nota Feed / Reels (0-10)</label><div style="display:flex;gap:6px"><input type="number" min="0" max="10" data-obj="instagram" data-k="notaFeed" value="${ig.notaFeed ?? ''}" title="Feed" ${disAttr}><input type="number" min="0" max="10" data-obj="instagram" data-k="notaReels" value="${ig.notaReels ?? ''}" title="Reels" ${disAttr}></div></div>
                  <div class="onb-lp-field full"><label>Pontos Fortes do Perfil</label><textarea rows="2" data-obj="instagram" data-k="pontosFortes" placeholder="O que já transmite autoridade..." ${disAttr}>${esc(ig.pontosFortes || '')}</textarea></div>
                  <div class="onb-lp-field full"><label>Gargalos & O que Mudar Já</label><textarea rows="2" data-obj="instagram" data-k="pontosMelhoria" placeholder="Bio confusa, falta de CTA, poucos Reels de prova social..." ${disAttr}>${esc(ig.pontosMelhoria || '')}</textarea></div>
                </div>
                ${ig.printDataUrl ? `<div style="margin-top:10px;position:relative"><img src="${esc(ig.printDataUrl)}" style="width:100%;max-height:200px;object-fit:cover;border-radius:10px;border:1px solid rgba(0,240,122,.3)"></div>` : ''}
              </div>
            </div>

            <div class="onb-lp-toolsbox">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px">
                <b>🧰 Ferramentas Complementares (Ficha Consistente do Cliente)</b>
                <span class="small" style="color:#94A3B8">Abra para auditar e cole os achados abaixo para entrar no dossiê</span>
              </div>
              <div class="onb-lp-toolpills">
                ${tools.map((t) => `<a class="onb-tool-link" href="${esc(t.url)}" target="_blank" rel="noopener" title="${esc(t.resumo)}">↗ ${esc(t.nome)}</a>`).join('')}
              </div>
              <textarea class="onb-lp-in" rows="2" style="margin-top:8px" data-obj="ferramentas" data-k="linksObservacoes" placeholder="Resumo das ferramentas (anúncios dos concorrentes na Meta Ad Library, nota no Google Meu Negócio, termos no Google Trends, PageSpeed)..." ${disAttr}>${esc(ferr.linksObservacoes || '')}</textarea>
            </div>
            ${footnote('estudo', 'Anotação de rodapé sobre o estudo prévio ou Instagram...')}
          </section>
          `
              : ''
          }

          ${
            isOnboarding
              ? `
          <!-- 3. PERSONA + MATRIZ SWOT -->
          <section class="onb-lp-sec" id="lp-persona">
            <div class="onb-lp-sec-head">
              <div>
                <span class="onb-pill">🎯 INTELIGÊNCIA DE MERCADO · PERSONA & SWOT</span>
                <h2>Desenho de Persona & Matriz SWOT</h2>
              </div>
            </div>

            <div class="onb-lp-card" style="margin-bottom:16px">
              ${personaAvatarHTML(sessao, ro)}
              <h3>👤 Perfil do Cliente Ideal (Persona)</h3>
              <div class="onb-lp-formgrid cols3">
                <div class="onb-lp-field"><label>Arquétipo / Nome da Persona</label><input data-obj="persona" data-k="nomePerfil" value="${esc(per.nomePerfil || '')}" placeholder="Ex.: Mariana Executiva" ${disAttr}></div>
                <div class="onb-lp-field"><label>Faixa Etária & Perfil</label><input data-obj="persona" data-k="idadePerfil" value="${esc(per.idadePerfil || '')}" placeholder="Ex.: 30 a 48 anos, empresária" ${disAttr}></div>
                <div class="onb-lp-field"><label>Localização & Poder Aquisitivo</label><input data-obj="persona" data-k="localRenda" value="${esc(per.localRenda || '')}" placeholder="Ex.: Classe A/B · Raio 15km" ${disAttr}></div>
                <div class="onb-lp-field"><label>Dores & Problemas Urgentes</label><textarea rows="2" data-obj="persona" data-k="dores" placeholder="O que tira o sono dela..." ${disAttr}>${esc(per.dores || '')}</textarea></div>
                <div class="onb-lp-field"><label>Desejos & Transformação</label><textarea rows="2" data-obj="persona" data-k="desejos" placeholder="O resultado que ela busca..." ${disAttr}>${esc(per.desejos || '')}</textarea></div>
                <div class="onb-lp-field"><label>Objeções & Gatilho de Compra</label><textarea rows="2" data-obj="persona" data-k="objecoes" placeholder="O que trava e o que faz fechar..." ${disAttr}>${esc(per.objecoes || '')}</textarea></div>
              </div>
            </div>

            <div class="onb-swot-grid">
              <div class="onb-swot-q s"><span>💪 FORÇAS (Interno +)</span><textarea rows="3" data-obj="swot" data-k="forcas" placeholder="Equipe, tradição, localização, atendimento, prova social..." ${disAttr}>${esc(sw.forcas || '')}</textarea></div>
              <div class="onb-swot-q w"><span>⚠️ FRAQUEZAS (Interno -)</span><textarea rows="3" data-obj="swot" data-k="fraquezas" placeholder="Falta de CRM, demora no WhatsApp, poucos criativos..." ${disAttr}>${esc(sw.fraquezas || '')}</textarea></div>
              <div class="onb-swot-q o"><span>🚀 OPORTUNIDADES (Externo +)</span><textarea rows="3" data-obj="swot" data-k="oportunidades" placeholder="Datas sazonais, tráfego local pouco explorado, novo produto..." ${disAttr}>${esc(sw.oportunidades || '')}</textarea></div>
              <div class="onb-swot-q t"><span>🛡️ AMEAÇAS (Externo -)</span><textarea rows="3" data-obj="swot" data-k="ameacas" placeholder="Guerra de preço concorrente, mudanças de algoritmo..." ${disAttr}>${esc(sw.ameacas || '')}</textarea></div>
            </div>
            ${footnote('persona', 'Observações faladas pelo cliente durante o desenho da Persona / SWOT...')}
          </section>
          `
              : ''
          }


          ${marketingSectionHTML(sessao, ro)}
          ${trafficSectionHTML(sessao, ro)}
          ${leadJourneySectionHTML(sessao, ro)}

          <!-- 5. PERGUNTAS ESTRATÉGICAS DE TRIAGEM / ALINHAMENTO -->
          <section class="onb-lp-sec" id="lp-perguntas">
            <div class="onb-lp-sec-head">
              <div>
                <span class="onb-pill">✍️ PERGUNTAS ESTRATÉGICAS AO VIVO</span>
                <h2>${isAlin ? 'Escuta Ativa do Ciclo' : isVendas ? 'Diagnóstico Estratégico' : 'Triagem & Briefing Profundo'}</h2>
              </div>
              ${ro ? '' : `<button type="button" class="btn btn-sm btn-go" id="lp-add-perg">${ICON.plus} Nova Pergunta</button>`}
            </div>

            <div class="onb-lp-qgrid">
              ${sessao.perguntas
                .map((p, idx) => ({ p, idx }))
                .filter(({ p }) => !MARKETING_QUESTIONS.some((q) => p.id === 'refinar_' + q.id))
                .map(
                  ({ p, idx }) => `
                <div class="onb-q-card">
                  <div class="onb-q-head">
                    <span class="onb-q-cat">${esc(p.categoria || 'Estratégia')}</span>
                    <strong>${idx + 1}. ${esc(p.pergunta)}</strong>
                  </div>
                  <textarea data-qidx="${idx}" rows="2" placeholder="${esc(p.placeholder || 'Registre aqui na hora o que o cliente respondeu...')}" ${disAttr}>${esc(p.resposta || '')}</textarea>
                </div>
              `
                )
                .join('')}
            </div>
            ${footnote('perguntas', 'Nota de rodapé das perguntas estratégicas...')}
          </section>

          ${
            isVendas || props.length
              ? `
          <!-- 6. PROPOSTA ANCORADA + GERAR PROPOSTA COM 1 CLIQUE -->
          <section class="onb-lp-sec" id="lp-proposta">
            <div class="onb-lp-sec-head">
              <div>
                <span class="onb-pill">💎 VALOR ANCORADO & FECHAMENTO NA CALL</span>
                <h2>Proposta & Condição Especial</h2>
                <p class="small" style="color:#94A3B8">Mostre o valor ancorado para o cliente enxergar o benefício líquido e gere a proposta oficial com um clique assim que ele der OK.</p>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-sm" id="lp-btn-vincprop">${ICON.plus} Vincular Proposta Existente</button>
              </div>
            </div>

            <div class="onb-anchor-box">
              <div class="onb-lp-card">
                <h3>⚙️ Configurar Valor Ancorado na Hora</h3>
                <div class="onb-lp-formgrid">
                  <div class="onb-lp-field full"><label>Nome da Solução / Plano</label><input data-anc="tituloOferta" value="${esc(anc.tituloOferta || '')}" ${disAttr}></div>
                  <div class="onb-lp-field"><label>Valor Cheio / Ancorado ("De R$")</label><input type="number" step="50" data-anc="valorCheio" value="${num(anc.valorCheio)}" ${disAttr}></div>
                  <div class="onb-lp-field"><label>Valor Condição Especial ("Por R$")</label><input type="number" step="50" data-anc="valorAncorado" value="${num(anc.valorAncorado)}" ${disAttr}></div>
                  <div class="onb-lp-field"><label>Modalidade</label>
                    <select data-anc="cobranca" ${disAttr}>
                      <option value="mensal" ${anc.cobranca === 'mensal' ? 'selected' : ''}>Mensalidade recorrente</option>
                      <option value="unico" ${anc.cobranca === 'unico' ? 'selected' : ''}>Pacote fechado à vista</option>
                      <option value="parcelado" ${anc.cobranca === 'parcelado' ? 'selected' : ''}>Pacote fechado parcelado</option>
                    </select>
                  </div>
                  <div class="onb-lp-field"><label>Parcelas (se parcelado)</label><input type="number" min="1" max="24" data-anc="parcelas" value="${num(anc.parcelas) || 1}" ${disAttr}></div>
                  <div class="onb-lp-field full"><label>Entregáveis Inclusos (1 por linha)</label><textarea rows="3" data-anc="escopoResumo" ${disAttr}>${esc(anc.escopoResumo || '')}</textarea></div>
                  <div class="onb-lp-field full"><label>Gatilho / Validade da Condição</label><input data-anc="prazoCondicao" value="${esc(anc.prazoCondicao || '')}" ${disAttr}></div>
                </div>
                <div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap">
                  <button type="button" class="btn btn-go" id="lp-btn-gerar-prop">${ICON.check} Cliente deu OK → Fazer Proposta Agora</button>
                </div>
              </div>

              <div id="lp-anc-calc">${ancCalcHTML()}</div>
            </div>

            ${props.length ? `<div style="margin-top:16px">${props.map((p) => cartaoProposta(p, { editavel: !ro })).join('')}</div>` : ''}
            ${footnote('proposta', 'Objeções, condições combinadas ou pedido específico sobre o valor...')}
          </section>
          `
              : ''
          }

          <!-- 7. METAS 30/60/90 + FECHAMENTO DE IMPACTO + APRESENTAÇÃO SUBIDA (BAIXAR & TELA CHEIA) -->
          <section class="onb-lp-sec" id="${isAlin ? 'lp-impacto' : 'lp-metas'}">
            ${
              !isAlin
                ? `
              <div class="onb-lp-sec-head">
                <div>
                  <span class="onb-pill">🎯 PLANO DE VOO 30 / 60 / 90 DIAS</span>
                  <h2>Próximos Passos & Aceleração</h2>${ro ? '' : '<button class="btn btn-sm" id="lp-validate-plan">Confirmar plano com o cliente</button>'}<p class="small">${sessao.metas.validadoEm ? 'Plano confirmado em ' + fmtDate(sessao.metas.validadoEm.slice(0, 10)) : 'Proposta de plano · validar prazos e responsáveis na reunião'}</p>
                </div>
              </div>
              <div class="onb-metas-grid" style="margin-bottom:14px">
                <div class="onb-lp-field"><label>🚀 Primeiros 30 Dias</label><textarea rows="3" data-obj="metas" data-k="dias30" placeholder="Setup, acessos, primeiras campanhas..." ${disAttr}>${esc(m.dias30 || '')}</textarea></div>
                <div class="onb-lp-field"><label>📈 60 Dias</label><textarea rows="3" data-obj="metas" data-k="dias60" placeholder="Otimização e escala de criativos..." ${disAttr}>${esc(m.dias60 || '')}</textarea></div>
                <div class="onb-lp-field"><label>🏆 90 Dias</label><textarea rows="3" data-obj="metas" data-k="dias90" placeholder="Previsibilidade comercial e ROI..." ${disAttr}>${esc(m.dias90 || '')}</textarea></div>
              </div>
              <div class="onb-lp-field" style="margin-bottom:18px"><label>✅ Próximos Passos Acordados</label><textarea rows="2" data-obj="metas" data-k="proximosPassos" ${disAttr}>${esc(m.proximosPassos || '')}</textarea></div>
            `
                : ''
            }

            <div class="onb-lp-impact-end">
              <span class="onb-pill">🔥 MENSAGEM DE IMPACTO & COMPROMISSO</span>
              <textarea class="onb-lp-impact-txt" rows="2" data-obj="alinhamento45" data-k="mensagemImpacto" ${disAttr}>${esc(a45.mensagemImpacto || '')}</textarea>
              ${isAlin ? `<div class="small" style="color:#00F07A;font-weight:700">📅 Próxima Reunião de Alinhamento (Ciclo 45 dias): ${fmtDate(sessao.proximaReuniao)}</div>` : ''}
            </div>
          </section>

          <section class="onb-lp-sec" id="lp-slides-area">
            <div class="onb-lp-sec-head">
              <div>
                <span class="onb-pill">📁 ÁREA DA APRESENTAÇÃO SUBIDA & DOWNLOAD</span>
                <h2>Apresentação Anexa (${uploadedSlides.length ? `${uploadedSlides.length} slide(s) subido(s)` : `${slidesAtivos().length} slides do roteiro`})</h2>
                <p class="small" style="color:#94A3B8">Baixe a apresentação completa em PDF (16:9) ou abra os slides subidos/Google Apresentações em tela cheia.</p>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-sm" id="lp-up-slides">📤 Subir PDF / Imagens / Google</button>
                <button type="button" class="btn btn-sm btn-go" id="lp-dl-pdf">${ICON.download} Baixar Apresentação (PDF)</button>
                <button type="button" class="btn btn-sm btn-dark" id="lp-ver-slides">${ICON.play} Abrir Slides em Tela Cheia</button>
              </div>
            </div>
            ${
              uploadedSlides.length
                ? `
              <div class="onb-lp-thumbs">
                ${uploadedSlides
                  .map(
                    (s) => `
                  <div class="onb-lp-thumb" data-open-slid="${s.id}">
                    ${s.bgImage ? `<img src="${esc(s.bgImage)}" alt="${esc(s.titulo || 'Slide')}">` : `<div class="onb-lp-thumb-pdf">PDF</div>`}
                    <span>${esc(s.titulo || 'Slide')}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>
            `
                : sessao.googleSlidesUrl
                  ? `<div class="box" style="background:rgba(255,255,255,.06);border-color:rgba(0,240,122,.3);color:#E2E8F0">📊 <b>Google Apresentações conectado:</b> ${esc(sessao.googleSlidesUrl)}</div>`
                  : '<p class="small" style="color:#94A3B8;margin:0">Use o botão acima para subir uma apresentação em PDF/imagens ou conectar o Google Apresentações — ela ficará salva aqui para baixar ou apresentar em tela cheia.</p>'
            }
            ${footnote('final', 'Observações finais da reunião...')}
          </section>
        </div>

        <!-- GAVETA DE INSTRUÇÕES DE CONDUÇÃO DO APRESENTADOR -->
        <aside class="onb-guide-drawer" id="lp-guide-drawer" hidden>
          <div class="onb-guide-head">
            <b>🎙️ Instruções de Condução (${esc(tipoSessao(sessao.tipo).curto)})</b>
            <button type="button" class="btn btn-sm" id="lp-close-guide">✕</button>
          </div>
          <ol class="onb-guide-list">
            ${guiaPassos.map((passo) => `<li>${esc(passo)}</li>`).join('')}
          </ol>
          <div style="margin-top:12px">
            <label class="small" style="font-weight:700;color:#00F07A;display:block;margin-bottom:4px">Anotações Privadas do Apresentador</label>
            <textarea class="in" id="lp-guia-custom" rows="4" style="background:rgba(255,255,255,.07);color:#fff;border-color:rgba(255,255,255,.18)" placeholder="Lembretes pessoais de condução, gatilhos, casos para citar...">${esc(sessao.guiaCustom || '')}</textarea>
          </div>
        </aside>
      </div>`;

    host.querySelector('#lp-validate-plan')?.addEventListener('click', () => {
      if (!sessao.estrategia.validador?.trim())
        return toast('Informe quem valida pelo cliente no estudo de mercado.', 'warn');
      sessao.metas.validadoEm = new Date().toISOString();
      sessao.metas.validadoPor = sessao.estrategia.validador;
      salvar();
      renderModoLP(host, { telaCheia });
    });
    if (!ro) {
      const reopen = () => renderModoLP(host, { telaCheia });
      bindMarketingWorkshop(host, sessao, salvar, reopen);
      bindTrafficScenario(host, sessao, salvar, reopen);
      bindLeadJourney(host, sessao, salvar);
      if (isAlin) bindAlignment(host, sessao, salvar);
    }
    bindOnboardingVisuals(host, sessao, ro, salvar);
    bindStrategy(host, sessao, ro, () => renderModoLP(host, { telaCheia }));
    bindPersona(host, sessao, () => renderModoLP(host, { telaCheia }));
    if (!ro) bindCoverSettings(host, sessao, salvar, () => renderModoLP(host, { telaCheia }));

    // Navegação suave das âncoras da LP
    host.querySelectorAll('[data-lp-jump]').forEach((a) => {
      a.onclick = (ev) => {
        ev.preventDefault();
        const target = host.querySelector(`#${a.dataset.lpJump}`);
        let parent = target?.parentElement;
        while (parent && parent !== host) {
          if (parent.tagName === 'DETAILS') parent.open = true;
          parent = parent.parentElement;
        }
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });

    // Ações da barra superior da LP
    recording.refresh();
    host.querySelector('#lp-btn-guia').onclick = () => {
      const dr = host.querySelector('#lp-guide-drawer');
      if (dr) dr.hidden = !dr.hidden;
    };
    host.querySelector('#lp-close-guide')?.addEventListener('click', () => {
      const dr = host.querySelector('#lp-guide-drawer');
      if (dr) dr.hidden = true;
    });
    host.querySelector('#lp-btn-ro').onclick = () => {
      lpSomenteLeitura = !lpSomenteLeitura;
      renderModoLP(host, { telaCheia });
    };
    host.querySelector('#lp-btn-dl').onclick = () => baixarApresentacaoPDF();
    host.querySelector('#lp-dl-pdf').onclick = () => baixarApresentacaoPDF();
    host.querySelector('#lp-btn-fs')?.addEventListener('click', () => entrarApresentacao());
    host.querySelector('#lp-btn-exit-fs')?.addEventListener('click', () => sairApresentacao());
    host.querySelector('#lp-up-slides').onclick = () =>
      abrirModalSubirApresentacao(() => renderModoLP(host, { telaCheia }));
    host.querySelector('#lp-ver-slides').onclick = () => entrarApresentacao({ forcarSlides: true });
    host.querySelectorAll('[data-open-slid]').forEach((el) => {
      el.onclick = () => {
        const idx = slidesAtivos().findIndex((s) => s.id === el.dataset.openSlid);
        if (idx >= 0) slideIdx = idx;
        entrarApresentacao({ forcarSlides: true });
      };
    });

    // Bindings diretos sem perder o foco
    host.querySelectorAll('[data-lps]').forEach((inp) => {
      inp.oninput = () => {
        sessao[inp.dataset.lps] = inp.value;
        salvar();
      };
    });
    host.querySelectorAll('[data-obj]').forEach((inp) => {
      inp.oninput = () => {
        const obj = (sessao[inp.dataset.obj] ||= {});
        obj[inp.dataset.k] = inp.type === 'number' ? num(inp.value) : inp.value;
        salvar();
      };
    });
    host.querySelectorAll('[data-fn]').forEach((inp) => {
      inp.oninput = () => {
        (sessao.notasSecoes ||= {})[inp.dataset.fn] = inp.value;
        salvar();
      };
    });
    host.querySelector('#lp-guia-custom')?.addEventListener('input', (ev) => {
      sessao.guiaCustom = ev.target.value;
      salvar();
    });

    // Print do Instagram na LP
    host.querySelector('#lp-ig-print')?.addEventListener('change', async (ev) => {
      const f = ev.target.files?.[0];
      if (!f) return;
      sessao.instagram.printDataUrl = await fileToDataURL(f);
      store.upsert('onboardings', sessao);
      toast('Print do Instagram adicionado à LP!');
      renderModoLP(host, { telaCheia });
    });

    // Cálculo em tempo real da Ancoragem na Reunião de Vendas
    host.querySelectorAll('[data-anc]').forEach((inp) => {
      const fn = () => {
        sessao.ancoragem[inp.dataset.anc] = inp.type === 'number' ? num(inp.value) : inp.value;
        salvar();
        const ancBox = host.querySelector('#lp-anc-calc');
        if (ancBox) ancBox.innerHTML = ancCalcHTML();
      };
      inp.oninput = fn;
      inp.onchange = fn;
    });

    host.querySelector('#lp-btn-gerar-prop')?.addEventListener('click', () => {
      sessao.ancoragem.okCliente = true;
      const p = gerarPropostaDaAncoragem(sessao);
      toast(`Proposta ${p.numero} criada com sucesso a partir do valor ancorado!`);
      renderModoLP(host, { telaCheia });
    });
    host
      .querySelector('#lp-btn-vincprop')
      ?.addEventListener('click', () =>
        abrirModalVincularProposta(() => renderModoLP(host, { telaCheia }))
      );

    // Perguntas e CSAT na LP
    host.querySelectorAll('[data-qidx]').forEach((ta) => {
      ta.oninput = () => {
        const idx = Number(ta.dataset.qidx);
        if (sessao.perguntas[idx]) {
          sessao.perguntas[idx].resposta = ta.value;
          salvar();
        }
      };
    });
    host
      .querySelector('#lp-add-perg')
      ?.addEventListener('click', () =>
        adicionarPerguntaModal(() => renderModoLP(host, { telaCheia }))
      );
    if (props.length && !ro) bindPropostaEditavel(host);
  }

  // --------------------------------------------------------------------------
  // MODO 1: ESTÚDIO INTERATIVO ESTILO GOOGLE APRESENTAÇÕES (SUBIR E MEXER DENTRO)
  // --------------------------------------------------------------------------
  function renderModoSlides(stage) {
    const ativos = slidesAtivos();
    if (!ativos.length) {
      sessao.slides = clone(store.state.settings.onboarding?.slidesOnboarding || []);
      store.upsert('onboardings', sessao);
    }
    const list = slidesAtivos();
    if (slideIdx >= list.length) slideIdx = Math.max(0, list.length - 1);
    const sl = list[slideIdx];
    sl.caixasTexto ||= [];
    const e = store.state.settings.empresa || {};

    // Se o usuário conectou um Google Apresentações em nuvem e ativou a visualização direta
    if (sessao.googleSlidesUrl && sessao.usarGoogleSlides) {
      const iframeUrl = formatarUrlGoogleSlides(
        sessao.googleSlidesUrl,
        sessao.googleSlidesModo || 'edit'
      );
      stage.innerHTML = `
        <div class="onb-workspace" style="grid-template-columns: 1fr 400px">
          <div class="onb-stage-main" style="padding:14px">
            <div class="onb-deck-bar">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <span class="chip s-aprovada">📊 Google Apresentações Ao Vivo</span>
                <span class="small muted">Edite seus slides do Google à esquerda ou apresente em tela cheia!</span>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="btn btn-sm btn-go" id="btn-gslides-fs">${ICON.play} Apresentar em Tela Cheia</button>
                <button class="btn btn-sm" id="btn-gslides-toggle-modo">Alternar para ${sessao.googleSlidesModo === 'embed' ? 'Modo Edição (/edit)' : 'Modo Apresentação (/embed)'}</button>
                <button class="btn btn-sm" id="btn-voltar-slides-nativos">🎬 Usar slides nativos</button>
                <a class="btn btn-sm btn-dark" href="${esc(sessao.googleSlidesUrl)}" target="_blank" rel="noopener">Abrir em Nova Aba ↗</a>
              </div>
            </div>
            <iframe src="${esc(iframeUrl)}" style="width:100%;flex:1;min-height:640px;border:none;border-radius:14px;background:#fff;box-shadow:0 16px 40px rgba(0,0,0,.35)" allowfullscreen></iframe>
          </div>
          <aside class="onb-sidebar" style="border-left:1px solid var(--line);border-right:none">
            <h3 style="margin:0 0 8px;font-size:14px">✍️ Preenchimento na Hora (Vai p/ o Relatório A4)</h3>
            <div style="display:flex;flex-direction:column;gap:10px;overflow-y:auto;padding-right:4px">
              ${sessao.perguntas
                .map(
                  (p, idx) => `
                <div class="box" style="padding:8px 10px">
                  <div class="small" style="font-weight:700;color:var(--teal)">${idx + 1}. ${esc(p.pergunta)}</div>
                  <textarea class="in" data-side-q="${idx}" rows="2" style="margin-top:4px;font-size:12px" placeholder="Anote a resposta aqui...">${esc(p.resposta || '')}</textarea>
                </div>
              `
                )
                .join('')}
              <button class="btn btn-sm" id="side-add-perg">${ICON.plus} Nova Pergunta</button>
              <button class="btn btn-sm btn-dark" id="side-vinc-prop">💼 Colocar Proposta (${sessao.propostasIds.length})</button>
              <button class="btn btn-sm btn-go" id="side-ir-rel">${ICON.file} Ver Relatório A4 Gerado</button>
            </div>
          </aside>
        </div>`;

      stage.querySelector('#btn-gslides-fs').onclick = () => entrarApresentacao();
      stage.querySelector('#btn-gslides-toggle-modo').onclick = () => {
        sessao.googleSlidesModo = sessao.googleSlidesModo === 'embed' ? 'edit' : 'embed';
        store.upsert('onboardings', sessao);
        renderModoSlides(stage);
      };
      stage.querySelector('#btn-voltar-slides-nativos').onclick = () => {
        sessao.usarGoogleSlides = false;
        store.upsert('onboardings', sessao);
        renderModoSlides(stage);
      };
      stage.querySelectorAll('[data-side-q]').forEach((ta) => {
        ta.oninput = () => {
          sessao.perguntas[Number(ta.dataset.sideQ)].resposta = ta.value;
          salvar();
        };
      });
      stage.querySelector('#side-add-perg').onclick = () =>
        adicionarPerguntaModal(() => renderModoSlides(stage));
      stage.querySelector('#side-vinc-prop').onclick = () =>
        abrirModalVincularProposta(() => renderModoSlides(stage));
      stage.querySelector('#side-ir-rel').onclick = () => {
        modo = 'relatorio';
        paintHeader();
      };
      return;
    }

    stage.innerHTML = `
      <div class="onb-workspace">
        <!-- BARRA LATERAL DE MINIATURAS ESTILO GOOGLE SLIDES -->
        <aside class="onb-sidebar">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:4px">
            <b style="font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)">Slides (${list.length})</b>
            <div style="display:flex;gap:4px">
              <button class="btn btn-sm" id="btn-up-deck" title="Subir PDF ou Imagens de Slides">${ICON.upload} Subir</button>
              <button class="btn btn-sm btn-go" id="btn-add-slide" title="Inserir Novo Slide">${ICON.plus} Slide</button>
            </div>
          </div>

          ${
            sessao.googleSlidesUrl
              ? `
            <button class="btn btn-sm btn-dark" id="btn-ativar-gslides" style="margin-bottom:8px;width:100%">📊 Abrir Google Slides Conectado</button>
          `
              : ''
          }

          <div class="onb-slide-list">
            ${list
              .map(
                (s, i) => `
              <div class="onb-slide-thumb ${i === slideIdx ? 'active' : ''}" data-sidx="${i}">
                <span class="onb-thumb-num">${i + 1}</span>
                ${s.bgImage ? `<img src="${esc(s.bgImage)}" style="width:42px;height:26px;object-fit:cover;border-radius:4px;border:1px solid rgba(255,255,255,.2);flex:none">` : ''}
                <div style="flex:1;min-width:0">
                  <div style="font-weight:700;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(
                    String(s.titulo || `Slide ${i + 1}`)
                      .replace(/\*/g, '')
                      .replace(/\{cliente\}/g, sessao.clienteNome || 'Cliente')
                  )}</div>
                  <div class="small muted" style="font-size:10.5px">${
                    s.bgImage
                      ? '🖼️ Slide Subido / Editável'
                      : s.tipo === 'capa'
                        ? '🎬 Capa & Identificação'
                        : s.tipo === 'empresa'
                          ? '🏢 Apresentação institucional'
                          : s.tipo === 'fluxo'
                            ? '⚙️ Fluxo & SLA'
                            : s.tipo === 'perguntas'
                              ? `❓ Perguntas (${(sessao.perguntas || []).filter((p) => p.resposta).length}/${(sessao.perguntas || []).length})`
                              : s.tipo === 'propostas'
                                ? `💼 Propostas (${(sessao.propostasIds || []).length})`
                                : WORKSHOP_SLIDES.some(([type]) => type === s.tipo)
                                  ? WORKSHOP_SLIDES.find(([type]) => type === s.tipo)[1]
                                  : s.tipo === 'livre'
                                    ? '✨ Slide Livre'
                                    : '🎯 Metas 30/60/90'
                  }</div>
                </div>
                <div class="onb-thumb-acts" onclick="event.stopPropagation()">
                  <button type="button" title="Subir slide" data-mv-sl="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
                  <button type="button" title="Descer slide" data-mv-sl="${i}" data-dir="1" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
                </div>
              </div>
            `
              )
              .join('')}
          </div>

          <div style="margin-top:auto;padding-top:10px;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:6px">
            <button class="btn btn-sm btn-go" id="btn-fs-slide">⛶ Apresentar em Tela Cheia</button>
            <button class="btn btn-sm" id="btn-ir-relatorio">${ICON.file} Gerar Relatório A4 Agora</button>
          </div>
        </aside>

        <!-- PALCO PRINCIPAL + BARRA DE FERRAMENTAS ESTILO GOOGLE APRESENTAÇÕES -->
        <div class="onb-stage-main" id="deck-fullscreen-target">
          <div class="onb-deck-bar">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <button class="btn btn-sm btn-go" id="tb-add-textbox" title="Adicionar uma caixa de texto móvel em cima deste slide">🔤 + Caixa de Texto</button>
              <label class="btn btn-sm" style="cursor:pointer" title="Subir ou trocar a imagem de fundo deste slide">
                🖼️ Imagem de Fundo
                <input type="file" id="tb-bg-img" accept="image/*" style="display:none">
              </label>
              ${sl.bgImage ? `<button class="btn btn-sm btn-ghost btn-danger" id="tb-rm-bg" title="Remover imagem de fundo">✕ Fundo</button>` : ''}
              <select class="in" id="tb-tipo-sl" style="width:auto;padding:5px 8px;font-size:12px" title="Mudar layout do slide">
                <option value="pesquisa_estrategica" ${sl.tipo === 'pesquisa_estrategica' ? 'selected' : ''}>Layout: Estudo e validação</option>
                <option value="persona_estrategica" ${sl.tipo === 'persona_estrategica' ? 'selected' : ''}>Layout: Persona visual</option>
                <option value="capa" ${sl.tipo === 'capa' ? 'selected' : ''}>Layout: Capa</option>
                <option value="empresa" ${sl.tipo === 'empresa' ? 'selected' : ''}>Layout: Empresa / Tópicos</option>
                <option value="fluxo" ${sl.tipo === 'fluxo' ? 'selected' : ''}>Layout: Fluxo & SLA</option>
                <option value="livre" ${sl.tipo === 'livre' ? 'selected' : ''}>Layout: Slide Livre / Imagem</option>
                <option value="perguntas" ${sl.tipo === 'perguntas' ? 'selected' : ''}>Layout: Perguntas (Preencher)</option>
                <option value="propostas" ${sl.tipo === 'propostas' ? 'selected' : ''}>Layout: Propostas Comerciais</option>
                ${WORKSHOP_SLIDES.map(([id, label]) => `<option value="${id}" ${sl.tipo === id ? 'selected' : ''}>Layout: ${label}</option>`).join('')}
                <option value="metas" ${sl.tipo === 'metas' ? 'selected' : ''}>Layout: Metas 30/60/90</option>
              </select>
              <select class="in" id="tb-tema-sl" style="width:auto;padding:5px 8px;font-size:12px" title="Cor / Tema do slide">
                <option value="escuro" ${(sl.tema || 'escuro') === 'escuro' ? 'selected' : ''}>🎨 Tema escuro</option>
                <option value="claro" ${sl.tema === 'claro' ? 'selected' : ''}>🎨 Tema Claro Clean</option>
                <option value="verde" ${sl.tema === 'verde' ? 'selected' : ''}>🎨 Tema Verde Performance</option>
                <option value="azul" ${sl.tema === 'azul' ? 'selected' : ''}>🎨 Tema Azul Executivo</option>
              </select>
              <button class="btn btn-sm" id="tb-dup-sl" title="Duplicar este slide">${ICON.copy} Duplicar</button>
              ${list.length > 1 ? `<button class="btn btn-sm btn-ghost btn-danger" id="tb-del-sl" title="Excluir este slide">${ICON.trash}</button>` : ''}
            </div>

            <div style="display:flex;gap:6px;align-items:center">
              <span class="small muted" style="font-size:11.5px">💡 Clique no texto para editar</span>
              <button class="btn btn-sm" id="btn-prev-sl" ${slideIdx === 0 ? 'disabled' : ''}>← Anterior</button>
              <button class="btn btn-sm btn-dark" id="btn-next-sl" ${slideIdx >= list.length - 1 ? 'disabled' : ''}>Próximo →</button>
              <button class="btn btn-sm btn-go" id="tb-apresentar" title="Apresentar limpo em tela cheia (F5)">${ICON.play} Apresentar</button>
            </div>
          </div>

          ${renderSlideCanvasHTML(sl, list, e, { editavel: true })}

          <!-- NOTAS DO APRESENTADOR (ESTILO GOOGLE APRESENTAÇÕES) -->
          <div class="onb-speaker-notes">
            <span>📝 Notas deste slide (também entram no Relatório A4 se preenchidas):</span>
            <input type="text" id="sl-notas-inp" value="${esc(sl.notas || '')}" placeholder="Clique para adicionar anotações do apresentador ou observações deste slide...">
          </div>
        </div>
      </div>`;

    // Navegação e ações da barra lateral
    stage.querySelectorAll('[data-sidx]').forEach(
      (el) =>
        (el.onclick = () => {
          slideIdx = Number(el.dataset.sidx);
          renderModoSlides(stage);
        })
    );
    stage.querySelectorAll('[data-mv-sl]').forEach(
      (btn) =>
        (btn.onclick = () => {
          const idx = Number(btn.dataset.mvSl);
          const dir = Number(btn.dataset.dir);
          const targetIdx = idx + dir;
          if (targetIdx < 0 || targetIdx >= sessao.slides.length) return;
          [sessao.slides[idx], sessao.slides[targetIdx]] = [
            sessao.slides[targetIdx],
            sessao.slides[idx],
          ];
          slideIdx = targetIdx;
          store.upsert('onboardings', sessao);
          renderModoSlides(stage);
        })
    );

    stage.querySelector('#btn-prev-sl').onclick = () => {
      if (slideIdx > 0) {
        slideIdx--;
        renderModoSlides(stage);
      }
    };
    stage.querySelector('#btn-next-sl').onclick = () => {
      if (slideIdx < list.length - 1) {
        slideIdx++;
        renderModoSlides(stage);
      }
    };
    stage.querySelector('#btn-add-slide').onclick = () =>
      adicionarSlideModal(() => renderModoSlides(stage));
    stage.querySelector('#btn-up-deck').onclick = () =>
      abrirModalSubirApresentacao(() => renderModoSlides(stage));
    stage.querySelector('#btn-ativar-gslides')?.addEventListener('click', () => {
      sessao.usarGoogleSlides = true;
      store.upsert('onboardings', sessao);
      renderModoSlides(stage);
    });
    stage.querySelector('#btn-ir-relatorio').onclick = () => {
      modo = 'relatorio';
      paintHeader();
    };
    stage.querySelector('#btn-fs-slide').onclick = () => entrarApresentacao();
    stage.querySelector('#tb-apresentar').onclick = () => entrarApresentacao();

    // Controles da Barra de Ferramentas Estilo Google Slides
    stage.querySelector('#tb-add-textbox').onclick = () => {
      sl.caixasTexto ||= [];
      const offset = (sl.caixasTexto.length * 5) % 30;
      sl.caixasTexto.push({
        id: uid('cx'),
        texto: 'Digite seu texto aqui...',
        x: 12 + offset,
        y: 18 + offset,
        w: 40,
        fontSize: 20,
        estilo: 'escuro',
      });
      store.upsert('onboardings', sessao);
      renderModoSlides(stage);
    };

    stage.querySelector('#tb-bg-img').onchange = async (ev) => {
      const f = ev.target.files[0];
      if (!f) return;
      sl.bgImage = await fileToDataURL(f);
      store.upsert('onboardings', sessao);
      toast('Imagem aplicada ao slide! Você pode adicionar caixas de texto por cima.');
      renderModoSlides(stage);
    };

    stage.querySelector('#tb-rm-bg')?.addEventListener('click', () => {
      sl.bgImage = '';
      store.upsert('onboardings', sessao);
      renderModoSlides(stage);
    });

    stage.querySelector('#tb-tipo-sl').onchange = (ev) => {
      sl.tipo = ev.target.value;
      store.upsert('onboardings', sessao);
      renderModoSlides(stage);
    };

    stage.querySelector('#tb-tema-sl').onchange = (ev) => {
      sl.tema = ev.target.value;
      store.upsert('onboardings', sessao);
      renderModoSlides(stage);
    };

    stage.querySelector('#tb-dup-sl').onclick = () => {
      const copia = clone(sl);
      copia.id = uid('sl');
      copia.titulo = `${sl.titulo || 'Slide'} (cópia)`;
      sessao.slides.splice(slideIdx + 1, 0, copia);
      slideIdx++;
      store.upsert('onboardings', sessao);
      toast('Slide duplicado!');
      renderModoSlides(stage);
    };

    stage.querySelector('#tb-del-sl')?.addEventListener('click', async () => {
      if (
        !(await confirmDialog(`Excluir o slide "${esc(sl.titulo)}"?`, {
          ok: 'Excluir',
          danger: true,
        }))
      )
        return;
      const realIdx = sessao.slides.indexOf(sl);
      if (realIdx >= 0) sessao.slides.splice(realIdx, 1);
      slideIdx = Math.max(0, slideIdx - 1);
      store.upsert('onboardings', sessao);
      renderModoSlides(stage);
    });

    stage.querySelector('#sl-notas-inp').oninput = (ev) => {
      sl.notas = ev.target.value;
      salvar();
    };

    bindSlideInteractiveInputs(stage, sl);
  }

  function renderSlideCanvasHTML(sl, list, e, { editavel = true } = {}) {
    const temaBg = {
      escuro: areaTheme(store.state.settings,'apresentacoes').fundo || '#090B0A',
      claro: 'linear-gradient(145deg, #FFFFFF 0%, #F1F5F9 100%)',
      verde: 'linear-gradient(145deg, #064E3B 0%, #022C22 100%)',
      azul: 'linear-gradient(145deg, #1E293B 0%, #0F172A 100%)',
    }[sl.tema || 'escuro'];
    const isClaro = sl.tema === 'claro';
    const estilosBox = {
      escuro: 'background:rgba(15,23,42,.88);color:#fff;border:1.5px solid #00F07A;',
      verde: 'background:#00F07A;color:#052E16;border:1.5px solid #052E16;font-weight:700;',
      claro: 'background:rgba(255,255,255,.94);color:#0F172A;border:1.5px solid #CBD5E1;',
      amarelo: 'background:#FEF08A;color:#422006;border:1.5px solid #EAB308;font-weight:700;',
      transparente: editavel
        ? 'background:rgba(0,0,0,.25);color:#fff;border:1px dashed rgba(255,255,255,.45);backdrop-filter:blur(2px);'
        : 'background:transparent;color:#fff;border:none;box-shadow:none;',
    };
    const bgStyle = sl.bgImage
      ? `url('${sl.bgImage}') center/contain no-repeat, ${editavel ? '#0B1315' : '#070E10'}`
      : temaBg;

    return `
      <div class="onb-slide-canvas ${isClaro ? 'theme-light' : ''} ${sl.bgImage ? 'has-bg' : ''} ${editavel ? '' : 'is-presenting'}" id="slide-canvas" style="background:${bgStyle};color:${isClaro ? '#0F172A' : '#FFFFFF'}">
        ${
          !sl.bgImage
            ? `
          <div class="onb-slide-top" style="border-bottom-color:${isClaro ? 'rgba(15,23,42,.1)' : 'rgba(255,255,255,.1)'}">
            <div>${brandLogo(isClaro ? 'escuro' : 'claro', 30,'horizontal','apresentacoes')}</div>
            <div style="text-align:right;font-size:12px;opacity:.85">
              <b>${esc(sessao.clienteNome || 'Cliente Parceiro')}</b> · ${fmtDate(sessao.data)}
            </div>
          </div>
        `
            : ''
        }

        <div class="onb-slide-body" style="${sl.bgImage ? 'justify-content:flex-start' : ''}">
          ${renderSlideContent(sl, e, isClaro, editavel)}
        </div>

        ${
          (sl.caixasTexto || []).length
            ? `
          <div class="onb-floating-layer" id="floating-layer">
            ${(sl.caixasTexto || [])
              .map(
                (cx, cIdx) => `
              <div class="onb-textbox ${editavel ? '' : 'is-presenting'}" data-cx="${cIdx}" style="left:${cx.x ?? 10}%;top:${cx.y ?? 15}%;width:${cx.w ?? 38}%;${estilosBox[cx.estilo || 'escuro'] || estilosBox.escuro}">
                ${
                  editavel
                    ? `
                  <div class="onb-textbox-handle" data-drag-cx="${cIdx}">
                    <span>✥ Arrastar caixa</span>
                    <div class="onb-textbox-tools">
                      <button type="button" data-cx-font="${cIdx}" data-d="-2" title="Diminuir fonte">A-</button>
                      <button type="button" data-cx-font="${cIdx}" data-d="2" title="Aumentar fonte">A+</button>
                      <button type="button" data-cx-style="${cIdx}" title="Trocar cor da caixa">🎨</button>
                      <button type="button" data-cx-del="${cIdx}" title="Remover caixa">✕</button>
                    </div>
                  </div>
                `
                    : ''
                }
                <div class="onb-textbox-content" ${editavel ? `contenteditable="true" data-cx-edit="${cIdx}"` : ''} style="font-size:${cx.fontSize || 18}px">${editavel ? esc(cx.texto || 'Clique para digitar...') : txtSlide(cx.texto || '', sessao.clienteNome)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        `
            : editavel
              ? '<div class="onb-floating-layer" id="floating-layer"></div>'
              : ''
        }

        ${
          !sl.bgImage
            ? `
          <div class="onb-slide-foot" style="border-top-color:${isClaro ? 'rgba(15,23,42,.1)' : 'rgba(255,255,255,.1)'};color:${isClaro ? '#64748B' : 'rgba(255,255,255,.6)'}">
            <span>${esc(e.nomeFantasia || 'Fizgo Digital')} — ${esc(e.slogan || 'Inteligência Comercial & Performance')}${!editavel && sl.notas ? ` · 📝 ${esc(sl.notas)}` : ''}</span>
            <span>Slide ${String(slideIdx + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')}</span>
          </div>
        `
            : !editavel && sl.notas
              ? `<div class="onb-slide-bgfoot">📝 ${esc(sl.notas)}</div>`
              : ''
        }
      </div>`;
  }

  let apresentandoSlides = false;

  function renderApresentacaoFrame() {
    if (!presenterRoot) return;
    const ativos = slidesAtivos();
    if (!ativos.length) {
      sessao.slides = clone(store.state.settings.onboarding?.slidesOnboarding || []);
      store.upsert('onboardings', sessao);
    }
    const list = slidesAtivos();
    if (slideIdx >= list.length) slideIdx = Math.max(0, list.length - 1);
    const sl = list[slideIdx];
    const e = store.state.settings.empresa || {};
    const usarGSlides = Boolean(sessao.googleSlidesUrl && sessao.usarGoogleSlides);

    presenterRoot.innerHTML = `
      <div class="onb-presenter-stage">
        ${
          usarGSlides
            ? `<iframe src="${esc(formatarUrlGoogleSlides(sessao.googleSlidesUrl, 'embed'))}" class="onb-presenter-gslides" allowfullscreen></iframe>`
            : renderSlideCanvasHTML(sl, list, e, { editavel: false })
        }
      </div>
      <div class="onb-fs-hud" id="onb-fs-hud">
        ${recordingButtonHTML(sessao)}
        ${
          usarGSlides
            ? ''
            : `
          <button type="button" class="onb-hud-btn" id="hud-prev" ${slideIdx === 0 ? 'disabled' : ''} title="Slide anterior (←)">←</button>
          <span class="onb-hud-count">${String(slideIdx + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')}</span>
          <button type="button" class="onb-hud-btn" id="hud-next" ${slideIdx >= list.length - 1 ? 'disabled' : ''} title="Próximo slide (→)">→</button>
          <span class="onb-hud-sep"></span>
        `
        }
        ${!document.fullscreenElement ? `<button type="button" class="onb-hud-btn" id="hud-native-fs" title="Expandir para tela cheia do monitor">⛶ Tela Cheia</button>` : ''}
        <button type="button" class="onb-hud-btn" id="hud-dl-deck" title="Baixar Apresentação em PDF">📥 Baixar PDF</button>
        <button type="button" class="onb-hud-btn" id="hud-editar" title="Voltar para editar (E)">✎ Voltar / LP</button>
        <button type="button" class="onb-hud-btn is-exit" id="hud-sair" title="Sair da apresentação (ESC)">✕ Sair</button>
      </div>`;

    presenterRoot.querySelector('#hud-prev')?.addEventListener('click', () => {
      if (slideIdx > 0) {
        slideIdx--;
        renderApresentacaoFrame();
      }
    });
    presenterRoot.querySelector('#hud-next')?.addEventListener('click', () => {
      if (slideIdx < list.length - 1) {
        slideIdx++;
        renderApresentacaoFrame();
      }
    });
    presenterRoot.querySelector('#hud-native-fs')?.addEventListener('click', () => {
      presenterRoot?.requestFullscreen?.().catch(() => {});
    });
    presenterRoot
      .querySelector('#hud-dl-deck')
      ?.addEventListener('click', () => baixarApresentacaoPDF());
    presenterRoot.querySelector('#hud-editar')?.addEventListener('click', () => sairApresentacao());
    presenterRoot.querySelector('#hud-sair')?.addEventListener('click', () => sairApresentacao());
    recording.refresh();

    // Em slides de proposta na apresentação, permite apenas destacar a opção escolhida sem caixas de edição
    presenterRoot.querySelectorAll('[data-pe-esc]').forEach((b) => {
      b.onclick = () => {
        const [pid, oid] = b.dataset.peEsc.split('|');
        const p = store.find('propostas', pid);
        const op = p?.opcoes.find((o) => o.id === oid);
        if (!p || !op) return;
        const ja = sessao.escolhas[p.id] === op.id;
        if (ja) delete sessao.escolhas[p.id];
        else sessao.escolhas[p.id] = op.id;
        sessao.historico.push({
          em: new Date().toISOString(),
          propostaId: p.id,
          numero: p.numero,
          texto: ja
            ? `Escolha desfeita: ${op.nome}`
            : `Cliente escolheu: ${op.nome} (${precoTxt(calcOpcao(op, store.state.settings.regras)).replace(/<[^>]+>/g, '')})`,
        });
        store.upsert('onboardings', sessao);
        renderApresentacaoFrame();
      };
    });
  }

  function ativarHudTemporario() {
    if (!presenterRoot) return;
    presenterRoot.classList.add('hud-active');
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => presenterRoot?.classList.remove('hud-active'), 2200);
  }

  async function entrarApresentacao({ tentarFullscreenNativo = true, forcarSlides = false } = {}) {
    apresentando = true;
    apresentandoSlides = forcarSlides || modo === 'slides';
    entrouFsNativo = false;
    if (!presenterRoot) {
      presenterRoot = document.createElement('div');
      presenterRoot.id = 'onb-presenter-root';
      presenterRoot.className = 'onb-presenter';
      presenterRoot.onmousemove = ativarHudTemporario;
      document.body.appendChild(presenterRoot);
    }
    if (apresentandoSlides) {
      presenterRoot.classList.remove('onb-presenter-lp');
      renderApresentacaoFrame();
    } else {
      presenterRoot.classList.add('onb-presenter-lp');
      renderModoLP(presenterRoot, { telaCheia: true });
    }
    ativarHudTemporario();
    if (tentarFullscreenNativo) {
      try {
        if (!document.fullscreenElement && presenterRoot.requestFullscreen) {
          await presenterRoot.requestFullscreen();
        }
      } catch {
        // Fallback: .onb-presenter já cobre 100% da viewport
      }
    }
  }

  function sairApresentacao() {
    if (!apresentando && !presenterRoot) return;
    apresentando = false;
    apresentandoSlides = false;
    entrouFsNativo = false;
    clearTimeout(hudTimer);
    if (document.fullscreenElement === presenterRoot) {
      document.exitFullscreen?.().catch(() => {});
    }
    presenterRoot?.remove();
    presenterRoot = null;
    const stg = main.querySelector('#onb-stage');
    if (!stg) return;
    if (modo === 'lp') renderModoLP(stg);
    else if (modo === 'slides') renderModoSlides(stg);
  }

  function renderSlideContent(sl, e, isClaro = false, editavel = true) {
    const ce = (attr) => (editavel ? `contenteditable="true" ${attr}` : '');
    const txtOrEmpty = (raw, placeholder) =>
      editavel ? esc(raw || placeholder) : txtSlide(raw || '', sessao.clienteNome);

    // Se for um PDF embutido inteiro (fallback offline)
    if (sl.tipo === 'pdf_embed' && sl.pdfDataUrl) {
      return `<iframe src="${esc(sl.pdfDataUrl)}" style="width:100%;height:${editavel ? '500px' : '82vh'};border:none;border-radius:10px;background:#fff"></iframe>`;
    }

    // Se o slide tem uma imagem de fundo subida pelo usuário e tipo 'livre', deixa a imagem brilhar limpa
    if (sl.bgImage && sl.tipo === 'livre' && !sl.subtitulo && !sl.conteudo && !sl.topicos) {
      return `<div style="pointer-events:none;height:100%"></div>`;
    }

    const bullets = String(sl.topicos || '')
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);

    const operational = operationSlideHTML(sessao, sl);
    if (operational) return operational;
    const workshop = workshopSlideHTML(sessao, sl, editavel);
    if (workshop) return workshop;

    if (sl.tipo === 'pesquisa_estrategica') return researchSlideHTML(sessao, sl);

    if (sl.tipo === 'persona_estrategica') {
      return `<div class="onb-std-slide">${personaAvatarHTML(sessao, true)}<h2>${esc(sessao.persona.nomePerfil || 'Persona a validar')}</h2><div class="onb-lp-grid2"><div><h3>Dores & desejos</h3><p>${esc(sessao.persona.dores || '')}</p><p>${esc(sessao.persona.desejos || '')}</p></div><div><h3>Contexto & objeções</h3><p>${esc(sessao.persona.localRenda || '')}</p><p>${esc(sessao.persona.objecoes || '')}</p></div></div></div>`;
    }

    // 1. SLIDE CAPA
    if (sl.tipo === 'capa') {
      const metaCapa = [
        { lbl: 'Cliente / Empresa', val: sessao.clienteNome || 'A definir' },
        ...(sessao.participantes ? [{ lbl: 'Participantes', val: sessao.participantes }] : []),
        ...(sessao.responsavelFizgo || e.representante
          ? [{ lbl: 'Condução', val: sessao.responsavelFizgo || e.representante }]
          : []),
        { lbl: 'Data', val: fmtDate(sessao.data) },
      ];
      return `
        <div class="onb-hero-slide editorial-hero-slide">
          ${sl.bgImage ? '' : presentationArtworkHTML(sessao, 'slide-editorial-art')}
          <span class="onb-pill">${tipoSessao(sessao.tipo).pill}</span>
          <h1 ${ce('data-ce="titulo"')} ${editavel ? 'title="Clique para editar o título diretamente"' : ''} style="color:${isClaro ? '#0F172A' : '#fff'}">${txtOrEmpty(sl.titulo, 'Clique para digitar o título')}</h1>
          ${editavel || sl.subtitulo ? `<p class="onb-sub" ${ce('data-ce="subtitulo"')} ${editavel ? 'title="Clique para editar o subtítulo"' : ''}>${txtOrEmpty(sl.subtitulo, 'Clique para editar o subtítulo')}</p>` : ''}
          ${editavel || sl.conteudo ? `<p class="onb-lead" ${ce('data-ce="conteudo"')} style="color:${isClaro ? '#334155' : '#CBD5E1'}">${txtOrEmpty(sl.conteudo, 'Clique aqui para personalizar o texto de boas-vindas desta apresentação.')}</p>` : ''}

          ${
            editavel
              ? `
            <div class="onb-live-grid" style="margin-top:20px">
              <div class="onb-live-field">
                <label>Cliente / Empresa Parceira</label>
                <input type="text" data-sbind="clienteNome" value="${esc(sessao.clienteNome || '')}" placeholder="Nome do cliente ou empresa...">
              </div>
              <div class="onb-live-field">
                <label>Participantes Presentes na Reunião</label>
                <input type="text" data-sbind="participantes" value="${esc(sessao.participantes || '')}" placeholder="Ex.: João (Diretor), Maria (Comercial)...">
              </div>
              <div class="onb-live-field">
                <label>Responsável pela condução</label>
                <input type="text" data-sbind="responsavelFizgo" value="${esc(sessao.responsavelFizgo || e.representante || '')}" placeholder="Responsável pela condução...">
              </div>
              <div class="onb-live-field">
                <label>Data da Reunião</label>
                <input type="date" data-sbind="data" value="${esc(sessao.data || '')}">
              </div>
            </div>
          `
              : `
            <div class="onb-meta-strip">
              ${metaCapa
                .map(
                  (item) => `
                <div class="onb-meta-item">
                  <span>${esc(item.lbl)}</span>
                  <strong>${esc(item.val)}</strong>
                </div>
              `
                )
                .join('')}
            </div>
          `
          }
        </div>`;
    }

    // 2. SLIDE EMPRESA / FLUXO / LIVRE
    if (sl.tipo === 'empresa' || sl.tipo === 'fluxo' || sl.tipo === 'livre') {
      return `
        <div class="onb-std-slide">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <span class="onb-pill">${sl.tipo === 'empresa' ? '🏢 APRESENTAÇÃO DA EMPRESA' : sl.tipo === 'fluxo' ? '⚙️ FLUXO OPERACIONAL & COMBINADOS' : '✨ SLIDE PERSONALIZADO'}</span>
            ${editavel ? `<button type="button" class="btn btn-sm" id="sl-add-bullet" style="background:rgba(0,240,122,.18);color:#00F07A;border-color:rgba(0,240,122,.4)">${ICON.plus} Adicionar Card / Tópico</button>` : ''}
          </div>
          ${editavel || sl.titulo ? `<h2 ${ce('data-ce="titulo"')} ${editavel ? 'title="Clique para editar o título"' : ''} style="color:${isClaro ? '#0F172A' : '#fff'}">${txtOrEmpty(sl.titulo, 'Título do Slide')}</h2>` : ''}
          ${editavel || sl.subtitulo ? `<p class="onb-sub" ${ce('data-ce="subtitulo"')} ${editavel ? 'title="Clique para editar o subtítulo"' : ''}>${txtOrEmpty(sl.subtitulo, 'Subtítulo (clique para editar)')}</p>` : ''}
          ${editavel || sl.conteudo ? `<p class="onb-lead" ${ce('data-ce="conteudo"')} ${editavel ? 'title="Clique para editar o texto"' : ''} style="color:${isClaro ? '#334155' : '#CBD5E1'}">${txtOrEmpty(sl.conteudo, 'Clique para digitar o texto principal deste slide...')}</p>` : ''}
          ${
            bullets.length
              ? `
            <div class="onb-bullets-grid">
              ${bullets
                .map(
                  (b, i) => `
                <div class="onb-bullet-card" style="${isClaro ? 'background:#fff;border-color:#CBD5E1;color:#0F172A' : ''}">
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <span class="onb-bullet-num">${String(i + 1).padStart(2, '0')}</span>
                    ${editavel ? `<button type="button" class="btn-rm-bullet" data-rm-b="${i}" title="Remover este card">✕</button>` : ''}
                  </div>
                  <p ${ce(`data-ce-bullet="${i}"`)} style="color:${isClaro ? '#1E293B' : '#F1F5F9'}">${editavel ? esc(b) : txtSlide(b, sessao.clienteNome)}</p>
                </div>
              `
                )
                .join('')}
            </div>
          `
              : ''
          }
        </div>`;
    }

    // 3. SLIDE PERGUNTAS DE TRIAGEM / ALINHAMENTO
    if (sl.tipo === 'perguntas') {
      const pergs = sessao.perguntas || [];
      return `
        <div class="onb-std-slide">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
            <div>
              <span class="onb-pill">${editavel ? '✍️ PREENCHIMENTO NA HORA · VAI PARA O RELATÓRIO A4' : '📋 ROTEIRO ESTRATÉGICO DA REUNIÃO'}</span>
              <h2 ${ce('data-ce="titulo"')} style="color:${isClaro ? '#0F172A' : '#fff'}">${txtOrEmpty(sl.titulo, 'Perguntas Estratégicas')}</h2>
              ${editavel || sl.subtitulo ? `<p class="onb-sub" ${ce('data-ce="subtitulo"')}>${txtOrEmpty(sl.subtitulo, 'Preencha as respostas abaixo junto com o cliente')}</p>` : ''}
            </div>
            ${editavel ? `<button class="btn btn-sm btn-go" id="sl-add-perg">${ICON.plus} Nova Pergunta na Hora</button>` : ''}
          </div>

          <div class="onb-questions-live ${editavel ? '' : 'is-present'}">
            ${pergs
              .map(
                (p, idx) => `
              <div class="onb-q-card">
                <div class="onb-q-head">
                  <span class="onb-q-cat" ${ce(`data-ce-qcat="${idx}"`)}>${esc(p.categoria || 'Triagem')}</span>
                  <strong ${ce(`data-ce-qperg="${idx}"`)}>${txtSlide(p.pergunta, sessao.clienteNome)}</strong>
                </div>
                ${
                  editavel
                    ? `<textarea data-qidx="${idx}" rows="2" placeholder="${esc(p.placeholder || 'Digite aqui a resposta do cliente durante a apresentação...')}">${esc(p.resposta || '')}</textarea>`
                    : String(p.resposta || '').trim()
                      ? `<div class="onb-q-answer">${esc(p.resposta).replace(/\n/g, '<br>')}</div>`
                      : ''
                }
              </div>
            `
              )
              .join('')}
          </div>
        </div>`;
    }

    // 4. SLIDE TERMÔMETRO DE SATISFAÇÃO & RASTREAMENTO DE INSATISFAÇÃO
    // 5. SLIDE PROPOSTAS
    if (sl.tipo === 'propostas') {
      const props = (sessao.propostasIds || [])
        .map((pid) => store.find('propostas', pid))
        .filter(Boolean);
      const hist = sessao.historico || [];
      return `
        <div class="onb-std-slide">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
            <div>
              <span class="onb-pill">${editavel ? '💼 PROPOSTA · AJUSTE AO VIVO COM O CLIENTE' : '💼 PROPOSTA COMERCIAL & INVESTIMENTO'}</span>
              <h2 ${ce('data-ce="titulo"')} style="color:${isClaro ? '#0F172A' : '#fff'}">${txtOrEmpty(sl.titulo, 'Proposta Comercial')}</h2>
              ${editavel || sl.subtitulo ? `<p class="onb-sub" ${ce('data-ce="subtitulo"')}>${txtOrEmpty(sl.subtitulo, 'Opções comerciais desenhadas para o momento do cliente')}</p>` : ''}
            </div>
            ${editavel ? `<button class="btn btn-sm btn-go" id="sl-vincular-prop">${ICON.plus} Colocar / Criar Proposta Aqui</button>` : ''}
          </div>
          ${
            props.length
              ? props.map((p) => cartaoProposta(p, { editavel })).join('')
              : `
            <div class="onb-empty-slide">
              <p>Nenhuma proposta comercial vinculada a este slide ainda.</p>
              ${editavel ? `<button class="btn btn-go" id="sl-vincular-prop-empty">${ICON.plus} Colocar Proposta Existente ou Criar Nova</button>` : ''}
            </div>`
          }
          ${
            editavel && hist.length
              ? `<details class="onb-hist"><summary>📝 ${hist.length} alteraç${hist.length === 1 ? 'ão feita' : 'ões feitas'} nesta reunião</summary><ul>${hist
                  .slice()
                  .reverse()
                  .map(
                    (h) =>
                      `<li><b>${new Date(h.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</b> · ${esc(h.numero)} · ${esc(h.texto)}</li>`
                  )
                  .join('')}</ul></details>`
              : ''
          }
        </div>`;
    }

    // 6. SLIDE METAS 30/60/90 DIAS & PRÓXIMOS PASSOS
    const m = sessao.metas || {};
    if (!editavel) {
      return `
        <div class="onb-std-slide">
          <span class="onb-pill">🎯 PLANO DE 30 / 60 / 90 DIAS & PRÓXIMOS PASSOS</span>
          <h2 style="color:${isClaro ? '#0F172A' : '#fff'}">${txtSlide(sl.titulo || 'Metas & Próximos Passos', sessao.clienteNome)}</h2>
          ${sl.subtitulo ? `<p class="onb-sub">${txtSlide(sl.subtitulo, sessao.clienteNome)}</p>` : ''}
          <div class="onb-metas-grid">
            ${[
              ['🚀 Primeiros 30 Dias', m.dias30, 'Setup, estruturação e validação inicial'],
              ['📈 60 Dias', m.dias60, 'Tração, otimização de funil e criativos'],
              ['🏆 90 Dias', m.dias90, 'Escala, previsibilidade e consolidação'],
            ]
              .map(
                ([lbl, val, def]) => `
              <div class="onb-bullet-card" style="${isClaro ? 'background:#fff;border-color:#CBD5E1;color:#0F172A' : ''}">
                <span class="onb-q-cat">${lbl}</span>
                <p style="color:${isClaro ? '#1E293B' : '#F1F5F9'}">${val ? esc(val).replace(/\n/g, '<br>') : `<span style="opacity:.65">${def}</span>`}</p>
              </div>
            `
              )
              .join('')}
          </div>
          ${
            m.proximosPassos
              ? `
            <div class="onb-bullet-card" style="margin-top:12px;${isClaro ? 'background:#fff;border-color:#CBD5E1;color:#0F172A' : ''}">
              <span class="onb-q-cat">✅ Próximos Passos & Combinados</span>
              <p style="color:${isClaro ? '#1E293B' : '#F1F5F9'}">${esc(m.proximosPassos).replace(/\n/g, '<br>')}</p>
            </div>
          `
              : ''
          }
        </div>`;
    }

    return `
      <div class="onb-std-slide">
        <span class="onb-pill">🎯 PLANO DE 30 / 60 / 90 DIAS & PRÓXIMOS PASSOS</span>
        <h2 contenteditable="true" data-ce="titulo" style="color:${isClaro ? '#0F172A' : '#fff'}">${esc(sl.titulo)}</h2>
        <p class="onb-sub" contenteditable="true" data-ce="subtitulo">${esc(sl.subtitulo || 'Metas claras para os próximos ciclos')}</p>

        <div class="onb-metas-grid">
          <div class="onb-live-field">
            <label>🚀 Primeiros 30 Dias (Setup & Estruturação)</label>
            <textarea data-mbind="dias30" rows="4" placeholder="Metas e entregas dos primeiros 30 dias...">${esc(m.dias30 || '')}</textarea>
          </div>
          <div class="onb-live-field">
            <label>📈 60 Dias (Tração & Otimização)</label>
            <textarea data-mbind="dias60" rows="4" placeholder="Metas de 60 dias...">${esc(m.dias60 || '')}</textarea>
          </div>
          <div class="onb-live-field">
            <label>🏆 90 Dias (Escala & Consolidação)</label>
            <textarea data-mbind="dias90" rows="4" placeholder="Metas de 90 dias...">${esc(m.dias90 || '')}</textarea>
          </div>
        </div>

        <div class="onb-live-field" style="margin-top:12px">
          <label>✅ Checklist de Próximos Passos & Combinados Finais</label>
          <textarea data-mbind="proximosPassos" rows="3" placeholder="Ex.: 1. Cliente enviar acessos até sexta-feira; 2. Agência apresentar cronograma na terça...">${esc(m.proximosPassos || '')}</textarea>
        </div>
      </div>`;
  }

  // ---------- Proposta no slide ----------
  const precoTxt = (c) =>
    `${c.temMensal ? (c.inicialMeses ? `${brlShort(c.inicialFinal)}/mês (${c.inicialMeses}m) → ${brlShort(c.final)}/mês` : `${brlShort(c.final)}<small>/mês</small>`) : ''}${c.temUnico ? `${c.temMensal ? ' + ' : ''}${c.formaUnico === 'parcelado_mensal' && c.parcelasUnico > 1 ? `${c.parcelasUnico}x de ${brlShort(c.valorParcelaUnico)} (${brlShort(c.unicoTotal)})` : brlShort(c.unicoTotal)}` : ''}`;

  function cartaoProposta(p, { editavel = true } = {}) {
    // Depois de aprovada ou com contrato, a proposta só é exibida: mudar valores aqui não mudaria o contrato
    const travada = !editavel || !!p.contratoId || p.status === 'Aprovada';
    return `<div class="onb-prop-card">
      <div class="onb-prop-head">
        <div><strong>${esc(p.numero)} · ${esc(p.titulo || p.saudacao || 'Proposta')}</strong><div class="onb-prop-meta">${fmtDate(p.data)} · ${esc(p.status)}</div></div>
        ${editavel ? `<a class="btn btn-sm" href="#/proposta/${p.id}">Abrir no editor ↗</a>` : ''}
      </div>
      ${editavel && (!!p.contratoId || p.status === 'Aprovada') ? '<div class="onb-prop-lock">🔒 Proposta já aprovada: os valores ficam só para consulta. Para mudar, ajuste no contrato.</div>' : ''}
      <div class="onb-prop-options">${(p.opcoes || []).map((op) => opcaoCard(p, op, travada, editavel)).join('')}</div>
    </div>`;
  }

  function opcaoCard(p, op, travada, editavel = true) {
    const c = calcOpcao(op, store.state.settings.regras);
    const k = `${p.id}|${op.id}`;
    const ce = travada ? '' : 'contenteditable="true"';
    const dis = travada ? 'disabled' : '';
    const escolhida = sessao.escolhas[p.id] === op.id;
    const fixo = op.precoModo === 'fixo' && c.temMensal;
    const itensVisiveis = (op.itens || []).filter((i) => !i.oculto);
    return `<div class="onb-prop-opt ${escolhida ? 'escolhida' : ''}">
      <div class="onb-opt-top">
        <span class="onb-opt-nome" ${ce} ${travada ? '' : `data-pe-nome="${k}"`}>${esc(op.nome)}</span>
        ${
          editavel && !travada
            ? `<button type="button" class="onb-mini ${op.recomendado ? 'on' : ''}" data-pe-rec="${k}" title="Marcar como recomendada">★</button>`
            : op.recomendado
              ? '<span class="onb-mini on">★ Recomendada</span>'
              : ''
        }
      </div>
      <ul class="onb-opt-itens">
        ${itensVisiveis
          .map(
            (i) => `<li class="${editavel ? '' : 'is-present'}">
          <span class="onb-opt-bul" ${ce} ${travada ? '' : `data-pe-bul="${k}|${i.id}"`}>${esc(bulletDoItem(i))}</span>
          ${
            editavel
              ? `
            <span class="onb-opt-num">
              ${i.semQtd ? '' : `<input type="number" min="0" ${dis} data-pe-qtd="${k}|${i.id}" value="${num(i.qtd)}" title="Quantidade"><i>×</i>`}
              ${fixo && i.cobranca !== 'unico' ? '' : `<i>R$</i><input type="number" min="0" step="10" ${dis} data-pe-preco="${k}|${i.id}" value="${num(i.preco)}" title="Valor ${i.cobranca === 'unico' ? 'único' : 'mensal'}">`}
              ${travada ? '' : `<button type="button" class="onb-mini" data-pe-rm="${k}|${i.id}" title="Remover item">✕</button>`}
            </span>
          `
              : ''
          }
        </li>`
          )
          .join('')}
      </ul>
      ${editavel && !travada ? `<button type="button" class="onb-mini add" data-pe-add="${k}">+ item</button>` : ''}
      ${editavel && fixo ? `<label class="onb-opt-fixo">Mensalidade de tabela <i>R$</i><input type="number" min="0" step="10" ${dis} data-pe-vt="${k}" value="${num(op.valorTabela)}"></label>` : ''}
      <div class="onb-opt-total" data-pe-tot="${k}">${precoTxt(c)}</div>
      <button type="button" class="onb-escolher ${escolhida ? 'on' : ''}" data-pe-esc="${k}">${escolhida ? '✔ Opção escolhida pelo cliente' : 'Cliente escolheu esta'}</button>
    </div>`;
  }

  function bindPropostaEditavel(stage) {
    const achar = (key) => {
      const [pid, oid, iid] = key.split('|');
      const p = store.find('propostas', pid);
      const op = p?.opcoes.find((o) => o.id === oid);
      return { p, op, it: iid ? op?.itens.find((i) => i.id === iid) : null, k: `${pid}|${oid}` };
    };
    // Cada mudança fica no histórico da reunião (aparece no slide e no relatório)
    const registrar = (p, texto) => {
      sessao.historico.push({
        em: new Date().toISOString(),
        propostaId: p.id,
        numero: p.numero,
        texto,
      });
      store.upsert('onboardings', sessao);
    };
    const total = (k) => {
      const { op } = achar(k);
      const el = stage.querySelector(`[data-pe-tot="${k}"]`);
      if (el && op) el.innerHTML = precoTxt(calcOpcao(op, store.state.settings.regras));
    };
    const reabrir = () => renderModoSlides(stage);

    stage.querySelectorAll('[data-pe-nome]').forEach((el) => {
      const { p, op } = achar(el.dataset.peNome);
      let antes = op.nome;
      el.addEventListener('focus', () => {
        antes = op.nome;
      });
      el.addEventListener('input', () => {
        op.nome = el.innerText.trim();
        store.upsert('propostas', p);
      });
      el.addEventListener('blur', () => {
        if (op.nome !== antes) registrar(p, `Opção renomeada: "${antes}" → "${op.nome}"`);
      });
    });
    stage.querySelectorAll('[data-pe-bul]').forEach((el) => {
      const { p, op, it } = achar(el.dataset.peBul);
      let antes = it.bullet;
      el.addEventListener('focus', () => {
        antes = it.bullet;
        el.innerText = it.bullet || it.nome || '';
      });
      el.addEventListener('input', () => {
        it.bullet = el.innerText.trim();
        store.upsert('propostas', p);
      });
      el.addEventListener('blur', () => {
        el.textContent = bulletDoItem(it);
        if (it.bullet !== antes)
          registrar(
            p,
            `${op.nome}: item "${bulletDoItem({ ...it, bullet: antes })}" → "${bulletDoItem(it)}"`
          );
      });
    });
    const numero = (attr, campo, rotulo) =>
      stage.querySelectorAll(`[${attr}]`).forEach((inp) => {
        const { p, op, it, k } = achar(inp.getAttribute(attr));
        const alvo = campo === 'valorTabela' ? op : it;
        let antes = alvo[campo];
        inp.addEventListener('focus', () => {
          antes = alvo[campo];
        });
        inp.addEventListener('input', () => {
          alvo[campo] = num(inp.value);
          store.upsert('propostas', p);
          total(k);
        });
        inp.addEventListener('change', () => {
          if (num(antes) === num(alvo[campo])) return;
          const fmt = (v) => (campo === 'qtd' ? String(num(v)) : brlShort(num(v)));
          registrar(p, `${op.nome}: ${rotulo(it)} ${fmt(antes)} → ${fmt(alvo[campo])}`);
        });
      });
    numero('data-pe-qtd', 'qtd', (it) => `quantidade de "${it.nome}"`);
    numero('data-pe-preco', 'preco', (it) => `valor de "${it.nome}"`);
    numero('data-pe-vt', 'valorTabela', () => 'mensalidade de tabela');

    stage.querySelectorAll('[data-pe-rec]').forEach(
      (b) =>
        (b.onclick = () => {
          const { p, op } = achar(b.dataset.peRec);
          p.opcoes.forEach((o) => {
            o.recomendado = o === op ? !o.recomendado : false;
          });
          store.upsert('propostas', p);
          registrar(
            p,
            op.recomendado
              ? `${op.nome} marcada como recomendada`
              : `${op.nome} deixou de ser a recomendada`
          );
          reabrir();
        })
    );
    stage.querySelectorAll('[data-pe-rm]').forEach(
      (b) =>
        (b.onclick = () => {
          const { p, op, it } = achar(b.dataset.peRm);
          op.itens = op.itens.filter((x) => x !== it);
          store.upsert('propostas', p);
          registrar(p, `${op.nome}: item removido "${bulletDoItem(it)}"`);
          reabrir();
        })
    );
    stage.querySelectorAll('[data-pe-add]').forEach(
      (b) =>
        (b.onclick = () => {
          const { p, op } = achar(b.dataset.peAdd);
          const mensal = op.itens.some((i) => i.cobranca !== 'unico');
          const novo = {
            id: uid('it'),
            ref: '',
            nome: 'Novo item',
            bullet: 'Novo item (clique para escrever)',
            unidade: mensal ? 'mês' : 'projeto',
            preco: 0,
            cobranca: mensal ? 'mensal' : 'unico',
            semQtd: true,
            verba: 0,
            qtd: 1,
            oculto: false,
          };
          op.itens.push(novo);
          store.upsert('propostas', p);
          registrar(p, `${op.nome}: item adicionado`);
          reabrir();
          stage.querySelector(`[data-pe-bul="${p.id}|${op.id}|${novo.id}"]`)?.focus();
        })
    );
    stage.querySelectorAll('[data-pe-esc]').forEach(
      (b) =>
        (b.onclick = () => {
          const { p, op } = achar(b.dataset.peEsc);
          const ja = sessao.escolhas[p.id] === op.id;
          if (ja) delete sessao.escolhas[p.id];
          else sessao.escolhas[p.id] = op.id;
          registrar(
            p,
            ja
              ? `Escolha desfeita: ${op.nome}`
              : `Cliente escolheu: ${op.nome} (${precoTxt(calcOpcao(op, store.state.settings.regras)).replace(/<[^>]+>/g, '')})`
          );
          reabrir();
        })
    );
  }

  function bindSlideInteractiveInputs(stage, sl) {
    if (sl.tipo === 'trafego_cenarios')
      bindTrafficScenario(stage, sessao, salvar, () => renderModoSlides(stage));
    // 1. Edição Direta no Slide (contenteditable) igual ao Google Apresentações!
    // Fora de edição mostra o texto formatado; ao clicar, volta ao texto cru (com *destaque* e {cliente})
    const formatado = (el, cru) => {
      const mostrar = () => {
        if (cru()) el.innerHTML = txtSlide(cru(), sessao.clienteNome);
      };
      mostrar();
      el.addEventListener('focus', () => {
        if (cru()) el.innerText = cru();
      });
      el.addEventListener('blur', mostrar);
    };
    stage.querySelectorAll('[data-ce]').forEach((el) => formatado(el, () => sl[el.dataset.ce]));
    stage.querySelectorAll('[data-ce-bullet]').forEach((el) =>
      formatado(
        el,
        () =>
          String(sl.topicos || '')
            .split('\n')
            .map((x) => x.trim())
            .filter(Boolean)[Number(el.dataset.ceBullet)]
      )
    );

    stage.querySelectorAll('[data-ce]').forEach((el) => {
      el.addEventListener('input', () => {
        const campo = el.dataset.ce;
        sl[campo] = el.innerText.trim();
        salvar();
      });
    });

    stage.querySelectorAll('[data-ce-bullet]').forEach((el) => {
      el.addEventListener('input', () => {
        const bIdx = Number(el.dataset.ceBullet);
        const arr = String(sl.topicos || '')
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean);
        arr[bIdx] = el.innerText.replace(/\n+/g, ' ').trim();
        sl.topicos = arr.join('\n');
        salvar();
      });
    });

    stage.querySelector('#sl-add-bullet')?.addEventListener('click', () => {
      const arr = String(sl.topicos || '')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean);
      arr.push('Novo tópico (clique aqui para editar o texto)');
      sl.topicos = arr.join('\n');
      store.upsert('onboardings', sessao);
      renderModoSlides(stage);
    });

    stage.querySelectorAll('[data-rm-b]').forEach((btn) => {
      btn.onclick = () => {
        const bIdx = Number(btn.dataset.rmB);
        const arr = String(sl.topicos || '')
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean);
        arr.splice(bIdx, 1);
        sl.topicos = arr.join('\n');
        store.upsert('onboardings', sessao);
        renderModoSlides(stage);
      };
    });

    // Edição direta do texto das perguntas no slide
    stage.querySelectorAll('[data-ce-qperg]').forEach((el) => {
      el.addEventListener('input', () => {
        const idx = Number(el.dataset.ceQperg);
        if (sessao.perguntas[idx]) {
          sessao.perguntas[idx].pergunta = el.innerText.trim();
          salvar();
        }
      });
    });
    stage.querySelectorAll('[data-ce-qcat]').forEach((el) => {
      el.addEventListener('input', () => {
        const idx = Number(el.dataset.ceQcat);
        if (sessao.perguntas[idx]) {
          sessao.perguntas[idx].categoria = el.innerText.trim();
          salvar();
        }
      });
    });

    // 2. Caixas de Texto Livres e Arrastáveis no Slide (Floating Textboxes)
    const canvas = stage.querySelector('#slide-canvas');
    stage.querySelectorAll('[data-cx-edit]').forEach((el) => {
      el.addEventListener('input', () => {
        const cIdx = Number(el.dataset.cxEdit);
        if (sl.caixasTexto?.[cIdx]) {
          sl.caixasTexto[cIdx].texto = el.innerText;
          salvar();
        }
      });
    });

    stage.querySelectorAll('[data-cx-font]').forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const cIdx = Number(btn.dataset.cxFont);
        const delta = Number(btn.dataset.d);
        const cx = sl.caixasTexto?.[cIdx];
        if (!cx) return;
        cx.fontSize = Math.min(48, Math.max(12, (cx.fontSize || 18) + delta));
        store.upsert('onboardings', sessao);
        renderModoSlides(stage);
      };
    });

    stage.querySelectorAll('[data-cx-style]').forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const cIdx = Number(btn.dataset.cxStyle);
        const cx = sl.caixasTexto?.[cIdx];
        if (!cx) return;
        const ordem = ['escuro', 'verde', 'claro', 'amarelo', 'transparente'];
        cx.estilo = ordem[(ordem.indexOf(cx.estilo || 'escuro') + 1) % ordem.length];
        store.upsert('onboardings', sessao);
        renderModoSlides(stage);
      };
    });

    stage.querySelectorAll('[data-cx-del]').forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const cIdx = Number(btn.dataset.cxDel);
        sl.caixasTexto.splice(cIdx, 1);
        store.upsert('onboardings', sessao);
        renderModoSlides(stage);
      };
    });

    // Drag & Drop das caixas de texto dentro do slide
    stage.querySelectorAll('[data-drag-cx]').forEach((handle) => {
      handle.onmousedown = (ev) => {
        if (ev.target.closest('button')) return;
        ev.preventDefault();
        const cIdx = Number(handle.dataset.dragCx);
        const boxEl = handle.closest('.onb-textbox');
        const cx = sl.caixasTexto?.[cIdx];
        if (!cx || !canvas || !boxEl) return;
        const rect = canvas.getBoundingClientRect();
        const startX = ev.clientX;
        const startY = ev.clientY;
        const origX = cx.x ?? 10;
        const origY = cx.y ?? 15;

        const onMove = (me) => {
          const dxPct = ((me.clientX - startX) / rect.width) * 100;
          const dyPct = ((me.clientY - startY) / rect.height) * 100;
          cx.x = Math.max(0, Math.min(85, Math.round((origX + dxPct) * 10) / 10));
          cx.y = Math.max(0, Math.min(85, Math.round((origY + dyPct) * 10) / 10));
          boxEl.style.left = `${cx.x}%`;
          boxEl.style.top = `${cx.y}%`;
        };
        const onUp = () => {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          store.upsert('onboardings', sessao);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      };
    });

    // 3. Campos diretos da sessão (capa)
    stage.querySelectorAll('[data-sbind]').forEach((inp) => {
      inp.oninput = () => {
        sessao[inp.dataset.sbind] = inp.value;
        salvar();
      };
    });

    // 4. Perguntas preenchidas na hora
    stage.querySelectorAll('[data-qidx]').forEach((ta) => {
      ta.oninput = () => {
        const idx = Number(ta.dataset.qidx);
        if (sessao.perguntas[idx]) {
          sessao.perguntas[idx].resposta = ta.value;
          salvar();
        }
      };
    });
    stage
      .querySelector('#sl-add-perg')
      ?.addEventListener('click', () => adicionarPerguntaModal(() => renderModoSlides(stage)));

    // 6. Propostas no slide
    stage
      .querySelector('#sl-vincular-prop')
      ?.addEventListener('click', () => abrirModalVincularProposta(() => renderModoSlides(stage)));
    stage
      .querySelector('#sl-vincular-prop-empty')
      ?.addEventListener('click', () => abrirModalVincularProposta(() => renderModoSlides(stage)));
    if (sl.tipo === 'propostas') bindPropostaEditavel(stage);

    // 7. Metas 30/60/90
    stage.querySelectorAll('[data-mbind]').forEach((ta) => {
      ta.oninput = () => {
        sessao.metas[ta.dataset.mbind] = ta.value;
        salvar();
      };
    });
  }

  // --------------------------------------------------------------------------
  // MODO 2: PAINEL COMPLETO (EDIÇÃO EM 1 TELA DE PERGUNTAS, INSATISFAÇÃO, ETC.)
  // --------------------------------------------------------------------------
  function renderModoPainel(stage) {
    const sat = sessao.satisfacao || {};
    const m = sessao.metas || {};
    const props = (sessao.propostasIds || [])
      .map((pid) => store.find('propostas', pid))
      .filter(Boolean);

    stage.innerHTML = `
      <div class="pad" style="display:grid;grid-template-columns:1.2fr .8fr;gap:16px;align-items:start">
        <div style="display:flex;flex-direction:column;gap:16px">
          <div class="card" style="padding:18px">
            <h3 style="margin:0 0 12px">📋 Dados da Reunião & Identificação</h3>
            <div class="fgrid">
              <div class="field c8"><label class="lbl">Título da Sessão</label><input class="in" data-pbind="titulo" value="${esc(sessao.titulo || '')}"></div>
              <div class="field c4"><label class="lbl">Data</label><input class="in" type="date" data-pbind="data" value="${esc(sessao.data || '')}"></div>
              <div class="field c6"><label class="lbl">Nome do Cliente</label><input class="in" data-pbind="clienteNome" value="${esc(sessao.clienteNome || '')}"></div>
              <div class="field c6"><label class="lbl">Participantes</label><input class="in" data-pbind="participantes" value="${esc(sessao.participantes || '')}"></div>
              <div class="field c12"><label class="lbl">Responsável pela condução</label><input class="in" data-pbind="responsavelFizgo" value="${esc(sessao.responsavelFizgo || '')}"></div>
            </div>
          </div>

          <div class="card" style="padding:18px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
              <div>
                <h3 style="margin:0">❓ Perguntas Personalizáveis (Triagem & Alinhamento)</h3>
                <p class="small muted" style="margin:2px 0 0">Adicione, edite ou remova perguntas e preencha as respostas coletadas.</p>
              </div>
              <button class="btn btn-sm btn-go" id="pnl-add-perg">${ICON.plus} Adicionar Pergunta</button>
            </div>
            <div id="pnl-pergs" style="display:flex;flex-direction:column;gap:10px">
              ${sessao.perguntas
                .map(
                  (p, i) => `
                <div class="box" data-pq="${i}">
                  <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">
                    <input class="in" data-pqf="categoria" value="${esc(p.categoria || '')}" placeholder="Categoria" style="width:150px;font-size:12px;font-weight:700">
                    <input class="in" data-pqf="pergunta" value="${esc(p.pergunta || '')}" placeholder="Pergunta..." style="flex:1;font-weight:700">
                    <button class="btn btn-sm btn-ghost btn-danger" data-rm-pq="${i}">${ICON.trash}</button>
                  </div>
                  <textarea class="in" data-pqf="resposta" rows="2" placeholder="Resposta coletada na reunião...">${esc(p.resposta || '')}</textarea>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <div class="card" style="padding:18px">
            <h3 style="margin:0 0 12px">🎯 Metas 30 / 60 / 90 Dias & Próximos Passos</h3>
            <div class="fgrid">
              <div class="field c4"><label class="lbl">30 Dias</label><textarea class="in" data-pmbind="dias30" rows="3">${esc(m.dias30 || '')}</textarea></div>
              <div class="field c4"><label class="lbl">60 Dias</label><textarea class="in" data-pmbind="dias60" rows="3">${esc(m.dias60 || '')}</textarea></div>
              <div class="field c4"><label class="lbl">90 Dias</label><textarea class="in" data-pmbind="dias90" rows="3">${esc(m.dias90 || '')}</textarea></div>
              <div class="field c12"><label class="lbl">Próximos Passos Acordados</label><textarea class="in" data-pmbind="proximosPassos" rows="3">${esc(m.proximosPassos || '')}</textarea></div>
              <div class="field c12"><label class="lbl">Observações Gerais da Ata</label><textarea class="in" data-pbind="observacoes" rows="2">${esc(sessao.observacoes || '')}</textarea></div>
            </div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:16px">
          <div class="card" style="padding:18px;border-left:4px solid ${SAUDE_META[sat.saude || 'naoavaliado']?.cor || '#10B981'}">
            <h3 style="margin:0 0 12px">🚨 Rastreamento de Insatisfação & Saúde (CSAT)</h3>
            <div class="fgrid">
              <div class="field c6">
                <label class="lbl">Saúde da Conta</label>
                <select class="in" data-psat="saude">
                  <option value="saudavel" ${sat.saude === 'saudavel' ? 'selected' : ''}>🟢 Conta Saudável</option>
                  <option value="atencao" ${sat.saude === 'atencao' ? 'selected' : ''}>🟡 Atenção / Alerta</option>
                  <option value="critico" ${sat.saude === 'critico' ? 'selected' : ''}>🔴 Crítico / Insatisfação</option>
                </select>
              </div>
              <div class="field c6">
                <label class="lbl">Nota CSAT (1 a 10)</label>
                <input class="in" type="number" min="1" max="10" data-psat="nota" value="${sat.nota ?? ''}" placeholder="Não avaliado">
              </div>
              <div class="field c12">
                <label class="lbl">Relato de Insatisfação / Dores do Cliente</label>
                <textarea class="in" data-psat="relatoInsatisfacao" rows="3" placeholder="Descreva qualquer insatisfação apontada...">${esc(sat.relatoInsatisfacao || '')}</textarea>
              </div>
              <div class="field c12">
                <label class="lbl">Plano de Ação Corretiva</label>
                <textarea class="in" data-psat="planoAcao" rows="3" placeholder="O que faremos para corrigir...">${esc(sat.planoAcao || '')}</textarea>
              </div>
              <div class="field c5"><label class="lbl">Responsável</label><input class="in" data-psat="responsavelAcao" value="${esc(sat.responsavelAcao || '')}"></div>
              <div class="field c4"><label class="lbl">Prazo</label><input class="in" type="date" data-psat="prazoAcao" value="${esc(sat.prazoAcao || '')}"></div>
              <div class="field c3">
                <label class="lbl">Status</label>
                <select class="in" data-psat="statusAcao">
                  ${['Pendente', 'Em execução', 'Resolvido'].map((s) => `<option ${sat.statusAcao === s ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
              </div>
            </div>
          </div>

          <div class="card" style="padding:18px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
              <h3 style="margin:0">💼 Propostas Colocadas na Reunião</h3>
              <button class="btn btn-sm btn-dark" id="pnl-vinc-prop">${ICON.plus} Gerenciar Propostas</button>
            </div>
            ${
              props.length
                ? `<div style="display:flex;flex-direction:column;gap:8px">
              ${props
                .map(
                  (
                    p
                  ) => `<div class="box" style="display:flex;justify-content:space-between;align-items:center">
                <div><b>${esc(p.numero)} — ${esc(p.titulo || p.saudacao || '')}</b><div class="small muted">${(p.opcoes || []).length} opção(ões) de plano</div></div>
                <a class="btn btn-sm" href="#/proposta/${p.id}">Editar Proposta</a>
              </div>`
                )
                .join('')}
            </div>`
                : '<p class="small muted" style="margin:0">Nenhuma proposta vinculada ainda.</p>'
            }
          </div>
        </div>
      </div>`;

    stage.querySelectorAll('[data-pbind]').forEach(
      (inp) =>
        (inp.oninput = () => {
          sessao[inp.dataset.pbind] = inp.value;
          salvar();
        })
    );
    stage.querySelectorAll('[data-pmbind]').forEach(
      (inp) =>
        (inp.oninput = () => {
          sessao.metas[inp.dataset.pmbind] = inp.value;
          salvar();
        })
    );
    stage.querySelectorAll('[data-psat]').forEach((inp) => {
      const fn = () => {
        sessao.satisfacao[inp.dataset.psat] =
          inp.type === 'number' ? (inp.value === '' ? null : Number(inp.value)) : inp.value;
        salvar();
      };
      inp.oninput = fn;
      inp.onchange = () => {
        fn();
        paintHeader();
      };
    });

    stage.querySelector('#pnl-pergs').addEventListener('input', (e) => {
      const box = e.target.closest('[data-pq]');
      if (!box) return;
      const i = Number(box.dataset.pq);
      const f = e.target.dataset.pqf;
      if (f) {
        sessao.perguntas[i][f] = e.target.value;
        salvar();
      }
    });
    stage.querySelectorAll('[data-rm-pq]').forEach(
      (b) =>
        (b.onclick = () => {
          sessao.perguntas.splice(Number(b.dataset.rmPq), 1);
          store.upsert('onboardings', sessao);
          renderModoPainel(stage);
        })
    );
    stage.querySelector('#pnl-add-perg').onclick = () =>
      adicionarPerguntaModal(() => renderModoPainel(stage));
    stage.querySelector('#pnl-vinc-prop').onclick = () =>
      abrirModalVincularProposta(() => renderModoPainel(stage));
  }

  // --------------------------------------------------------------------------
  // MODO 3: RELATÓRIO A4 GERADO AUTOMATICAMENTE (COM PDF, IMPRESSÃO E WHATSAPP)
  // --------------------------------------------------------------------------
  async function renderModoRelatorio(stage) {
    stage.innerHTML = `
      <div style="padding:16px 24px">
        <div class="card" style="padding:12px 16px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <div>
            <b>📄 Ata interna completa · Onboarding / Alinhamento (A4)</b>
            <span class="small muted" style="margin-left:8px">Reúne o diagnóstico e as respostas completas do cadastro. Para enviar os combinados ao cliente, use o Guia do Cliente.</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-wa" id="rel-wa">${ICON.whatsapp} Enviar Resumo no WhatsApp</button>
            <button class="btn" id="rel-print">${ICON.print} Imprimir</button>
            <button class="btn btn-go" id="rel-pdf">${ICON.download} Baixar Relatório em PDF</button>
          </div>
        </div>
        <div id="rel-preview-wrap" style="display:flex;justify-content:center;overflow:auto;padding-bottom:40px">
          <div class="fz-doc" id="rel-doc"></div>
        </div>
      </div>`;

    pages = await renderOnboardingReport(sessao, store.state);
    const docEl = stage.querySelector('#rel-doc');
    if (docEl) docEl.innerHTML = pages.join('');

    const nomeArq = `[${slug(sessao.clienteNome || 'CLIENTE').toUpperCase()}] RELATORIO ${sessao.numero}`;
    stage.querySelector('#rel-pdf').onclick = () => exportPDF(pages, nomeArq);
    stage.querySelector('#rel-print').onclick = () => printPages(pages);
    stage.querySelector('#rel-wa').onclick = () => {
      const cli = store.find('clientes', sessao.clienteId);
      const tel = cli?.whatsapp || '';
      const respPreenchidas = (sessao.perguntas || []).filter((p) =>
        String(p.resposta || '').trim()
      );
      const resumoTxt = [
        `Olá, *${sessao.clienteNome || 'parceiro(a)'}*! Tudo bem? 🚀`,
        `Segue o resumo da nossa sessão *${sessao.titulo}* (${sessao.numero}) realizada em ${fmtDate(sessao.data)}:`,
        '',
        respPreenchidas.length ? `*Principais pontos alinhados:*` : '',
        ...respPreenchidas.slice(0, 6).map((p) => `• *${p.pergunta}:* ${p.resposta}`),
        '',
        sessao.metas?.proximosPassos ? `*Próximos Passos:*\n${sessao.metas.proximosPassos}` : '',
        '',
        `Também geramos o relatório completo em PDF pela *${store.state.settings.empresa.nomeFantasia || "nossa equipe"}*. Qualquer dúvida estamos à disposição!`,
      ]
        .filter(Boolean)
        .join('\n');
      window.open(waLink(tel, resumoTxt), '_blank');
    };
  }

  // Atalho de teclado para navegação, F5 para apresentar e ESC para sair
  const onKey = (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    const digitando =
      tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
    if (apresentando) {
      if (e.key === 'Escape') {
        e.preventDefault();
        sairApresentacao();
        return;
      }
      if (!apresentandoSlides || digitando) return;
      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        sairApresentacao();
        return;
      }
      const list = slidesAtivos();
      if (
        (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') &&
        slideIdx < list.length - 1
      ) {
        e.preventDefault();
        slideIdx++;
        renderApresentacaoFrame();
      } else if ((e.key === 'ArrowLeft' || e.key === 'PageUp') && slideIdx > 0) {
        e.preventDefault();
        slideIdx--;
        renderApresentacaoFrame();
      }
      return;
    }
    if (digitando) return;
    if (e.key === 'F5' && (modo === 'lp' || modo === 'slides')) {
      e.preventDefault();
      entrarApresentacao();
      return;
    }
    if (modo !== 'slides') return;
    const list = slidesAtivos();
    if (e.key === 'ArrowRight' && slideIdx < list.length - 1) {
      slideIdx++;
      renderModoSlides(main.querySelector('#onb-stage'));
    } else if (e.key === 'ArrowLeft' && slideIdx > 0) {
      slideIdx--;
      renderModoSlides(main.querySelector('#onb-stage'));
    }
  };
  const onFsChange = () => {
    if (!apresentando || !presenterRoot) return;
    if (document.fullscreenElement === presenterRoot) {
      entrouFsNativo = true;
      presenterRoot.querySelector('#hud-native-fs')?.remove();
    } else if (entrouFsNativo) {
      sairApresentacao();
    }
  };
  window.addEventListener('keydown', onKey);
  document.addEventListener('fullscreenchange', onFsChange);
  cleanup = () => {
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('fullscreenchange', onFsChange);
    recording.dispose();
    sairApresentacao();
  };

  paintHeader();
  if (apresentando) entrarApresentacao({ tentarFullscreenNativo: false });
}
