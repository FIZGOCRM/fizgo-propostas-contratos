import { esc, uid, excerpt } from './util.js';
import { ICON } from './icons.js';
import { isMedicalNiche } from './niche-catalog.js';
import { toast } from './ui.js';

import { MARKETING_QUESTIONS } from './marketing-questions.js';
import { syncContentSlides } from './onboarding-deck.js';
export { MARKETING_QUESTIONS } from './marketing-questions.js';
export const MARKETING_TOOLS = [
  {
    nome: 'AnswerThePublic',
    url: 'https://answerthepublic.com/',
    ajuda: 'Levantar perguntas, comparações e temas a partir de sugestões de busca.',
    saida: 'Pergunta do público → gancho de conteúdo',
    fonte:
      'https://answerthepublic.zendesk.com/hc/en-us/articles/13932754469275-AnswerThePublic-Starter-Guide',
  },
  {
    nome: 'AlsoAsked',
    url: 'https://alsoasked.com/',
    ajuda: 'Explorar perguntas relacionadas e a sequência de dúvidas na pesquisa.',
    saida: 'Dúvida principal → dúvidas que vêm depois',
    fonte: 'https://alsoasked.com/faqs',
  },
  {
    nome: 'Google Trends',
    url: 'https://trends.google.com/trends/explore?geo=BR',
    ajuda: 'Comparar interesse, sazonalidade, região e período. O índice é relativo, de 0 a 100.',
    saida: 'Tema + recorte + fonte; sem tratar índice como volume',
    fonte: 'https://support.google.com/trends/answer/4365533?hl=pt-BR',
  },
  {
    nome: 'Search Console',
    url: 'https://search.google.com/search-console',
    ajuda:
      'Analisar consultas e páginas que já atraem visitas ao site. Requer acesso à propriedade.',
    saida: 'Consulta real → conteúdo a aprofundar',
    fonte: 'https://support.google.com/webmasters/answer/7576553?hl=pt-BR',
  },
];
const text = (value) => esc(value || '').replace(/\n/g, '<br>');
const medical = (s) => isMedicalNiche(s.estrategia?.nicho);
export function initMarketing(s) {
  s.marketing ||= {};
  const m = s.marketing;
  m.propostaValor ||= {
    publico:
      s.persona?.nomePerfil || s.perguntas?.find((q) => q.id === 'refinar_publico')?.resposta || '',
    destino: s.persona?.desejos || '',
    solucao: '',
    diferencial: s.perguntas?.find((q) => q.id === 'refinar_diferencial')?.resposta || '',
    prova: '',
    limites: '',
  };
  m.falas ||= [];
  m.pautas ||= [];
  s.perguntas ||= [];
  for (const q of MARKETING_QUESTIONS) {
    const id = 'refinar_' + q.id;
    if (s.perguntas.some((p) => p.id === id)) continue;
    const previous =
      q.id === 'objecoes'
        ? s.persona?.objecoes
        : q.id === 'escolha'
          ? s.perguntas.find((p) => p.id === 'refinar_diferencial')?.resposta
          : '';
    s.perguntas.push({
      id,
      categoria: 'Mensagem & conteúdo',
      pergunta: q.label,
      resposta: previous || '',
      placeholder: q.help,
    });
  }
  return m;
}
export const discoveryAnswer = (s, id) =>
  s.perguntas?.find((q) => q.id === 'refinar_' + id)?.resposta || '';
export function valueStatement(s) {
  const p = s.marketing?.propostaValor || {};
  if (!p.publico?.trim() || !p.destino?.trim() || !p.solucao?.trim()) return '';
  return `Para ${p.publico.trim()}, oferecemos ${p.solucao.trim()} para ${p.destino.trim()}${p.diferencial?.trim() ? ', com ' + p.diferencial.trim() : ''}.`;
}
const hash = (str) =>
  [...str].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
export function contentSignals(s) {
  const rows = (s.marketing?.falas || []).filter((row) => row.frase?.trim());
  const normalize = (value) => value.trim().toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ');
  const summaries = MARKETING_QUESTIONS.flatMap((q) =>
    discoveryAnswer(s, q.id)
      .split('\n')
      .map((v) => v.trim())
      .filter(Boolean)
      .map((frase) => ({
        id: q.id + '_' + hash(frase),
        tipo: q.id === 'objecoes' ? 'Objeção' : q.id === 'duvidas' ? 'Dúvida' : 'Motivo de escolha',
        frase,
        fonte: 'Registrado na conversa de onboarding',
      })),
  );
  return [
    ...rows,
    ...summaries.filter(
      (summary) => !rows.some((row) => normalize(row.frase) === normalize(summary.frase)),
    ),
  ].slice(0, 30);
}
export function generateContentDrafts(s) {
  const m = initMarketing(s),
    sources = contentSignals(s);
  let created = 0;
  for (const source of sources) {
    if (
      m.pautas.some(
        (p) =>
          p.origemId === source.id ||
          p.origemFrase?.trim().toLocaleLowerCase('pt-BR') ===
            source.frase.trim().toLocaleLowerCase('pt-BR'),
      )
    )
      continue;
    const purpose =
      source.tipo === 'Objeção'
        ? 'Construir confiança'
        : source.tipo === 'Dúvida'
          ? 'Educar'
          : 'Mostrar diferenciais';
    m.pautas.push({
      id: uid('pauta'),
      origemId: source.id,
      origemFrase: source.frase,
      fonte: source.fonte || 'Conversa com o cliente',
      objetivo: purpose,
      titulo:
        (source.tipo === 'Objeção' ? 'Antes de decidir: ' : 'Vamos esclarecer: ') + source.frase,
      formato: 'Reel educativo ou carrossel',
      gancho: source.frase,
      roteiro: `1. Apresente a dúvida no contexto do público.\n2. ${source.resposta || 'Construa e valide a resposta com o cliente antes de produzir.'}\n3. ${source.prova || 'Inclua uma explicação ou evidência verificável, sem inventar provas.'}`,
      cta: medical(s)
        ? 'Fale com a recepção para entender como funciona a avaliação individual.'
        : 'Converse com a equipe para entender a solução e o próximo passo.',
      status: 'Rascunho',
      criadoEm: new Date().toISOString(),
    });
    created++;
  }
  syncContentSlides(s);
  return created;
}
function field(label, attr, value, ro, placeholder = '', rows = 2) {
  return `<label class="workshop-field"><span>${esc(label)}</span>${ro ? `<div class="workshop-read-value">${text(value) || '<i>A definir na reunião</i>'}</div>` : `<textarea rows="${rows}" ${attr} placeholder="${esc(placeholder)}">${esc(value || '')}</textarea>`}</label>`;
}
export function marketingSectionHTML(s, ro = false) {
  const m = initMarketing(s),
    p = m.propostaValor;
  return `<section class="onb-lp-sec marketing-workshop" id="lp-mensagem"><div class="workshop-heading"><div><span class="workshop-kicker">02 / MENSAGEM QUE FAZ SENTIDO</span><h2>Antes do conteúdo,<br><em>entenda a escolha.</em></h2><p>Dúvidas, objeções e motivos reais de compra orientam a estratégia editorial.</p></div><div class="workshop-symbol">${ICON.message || ICON.users}</div></div>
    <div class="discovery-question-grid">${MARKETING_QUESTIONS.map((q, i) => `<article><span class="workshop-number">0${i + 1}</span><h3>${q.label}</h3><p>${q.help}</p>${field('O que o cliente relatou', `data-discovery="${q.id}"`, discoveryAnswer(s, q.id), ro, 'Frases reais, uma por linha.', 4)}</article>`).join('')}</div>
    <div class="workshop-heading workshop-subheading"><div><span class="workshop-kicker">PROPOSTA DE VALOR</span><h3>Uma razão clara para escolher você.</h3><p>Proposta de valor explica para quem a solução existe, qual avanço ela ajuda a buscar e por que faz sentido escolhê-la.</p></div></div>
    <div class="value-destination"><div><span>DE ONDE O PÚBLICO PARTE</span><strong>Dúvidas, necessidades<br>e dificuldades</strong></div><div class="value-path">${ICON.arrow}<span>Seu serviço / sua abordagem</span>${ICON.arrow}</div><div><span>PARA ONDE QUER IR</span><strong>O destino que<br>tem valor para ele</strong></div></div>
    <div class="value-explainer"><span>DESTINO / SIMPLES / ATRATIVO</span><p>Inspirado na “Roma”, de Érico Rocha: descreva um destino que o público entenda e considere relevante. Depois, conecte a sua solução a esse destino com uma mensagem responsável.</p><a href="https://ericorocha.com.br/2021/10/27/as-3-etapas-que-te-ajudam-a-definir-a-sua-roma/" target="_blank" rel="noopener">Entender a referência ${ICON.arrow}</a></div>
    <div class="workshop-fields">${[
      [
        'Público prioritário',
        'publico',
        medical(s)
          ? 'Ex.: adultos que buscam compreender e cuidar da saúde metabólica'
          : 'Ex.: pequenos negócios que precisam organizar sua comunicação',
      ],
      [
        'Avanço que esse público procura',
        'destino',
        medical(s)
          ? 'Ex.: entender a própria saúde e tomar decisões de cuidado com orientação'
          : 'Ex.: comunicar sua oferta com clareza',
      ],
      [
        'Solução / abordagem oferecida',
        'solucao',
        medical(s)
          ? 'Ex.: acompanhamento endocrinológico individualizado'
          : 'Ex.: estratégia, conteúdo e acompanhamento de indicadores',
      ],
      [
        'Diferencial concreto',
        'diferencial',
        'Qual processo, experiência ou forma de atender diferencia a solução?',
      ],
      [
        'Como comprovar o diferencial',
        'prova',
        'Fonte, processo documentado, evidência ou material autorizado.',
      ],
      [
        'Limites da mensagem',
        'limites',
        medical(s)
          ? 'Sem prometer emagrecimento, cura ou resultado clínico; revisão técnica.'
          : 'O que não devemos prometer ou afirmar sem evidência?',
      ],
    ]
      .map(([label, key, example]) =>
        field(label, `data-value-field="${key}"`, p[key], ro, example),
      )
      .join('')}</div>
    <div class="value-statement"><span>RASCUNHO DA MENSAGEM CENTRAL</span><blockquote data-value-output>${text(valueStatement(s)) || 'Para quem você existe, qual avanço ajuda a buscar e como entrega valor?'}</blockquote><small>Revise a frase, as evidências e os limites antes de usar na comunicação.</small></div>
    <details class="workshop-details"><summary>Banco de falas e evidências para a pauta</summary><p>Registre o contexto, a resposta e a prova que sustentam o conteúdo. Use falas sem dados pessoais ou informações de pacientes.</p><div class="signal-bank">${m.falas.map((row, i) => `<article class="signal-card"><div class="signal-card-top"><select data-signal="${i}" data-signal-key="tipo" ${ro ? 'disabled' : ''}>${['Objeção', 'Dúvida', 'Motivo de escolha'].map((type) => `<option ${row.tipo === type ? 'selected' : ''}>${type}</option>`).join('')}</select>${ro ? '' : `<button class="btn btn-sm" data-signal-remove="${i}">Remover</button>`}</div>${field('Fala real do público', `data-signal="${i}" data-signal-key="frase"`, row.frase, ro)}<div class="workshop-fields">${field('Resposta a validar', `data-signal="${i}" data-signal-key="resposta"`, row.resposta, ro)}${field('Prova / diferencial verificável', `data-signal="${i}" data-signal-key="prova"`, row.prova, ro)}${field('Fonte / contexto / período', `data-signal="${i}" data-signal-key="fonte"`, row.fonte, ro)}</div></article>`).join('') || '<p class="workshop-caption">As respostas acima já podem originar pautas. Use o banco para detalhar as falas prioritárias.</p>'}</div>${ro ? '' : '<button class="btn btn-sm" data-signal-add>+ Registrar uma fala</button>'}</details>
    <details class="workshop-details"><summary>Ferramentas para aprofundar as perguntas e os temas</summary><p>Pesquise um termo público da especialidade ou serviço. Registre fonte, região e período no estudo de mercado. Os links abrem ferramentas externas; os dados são trazidos e revisados pela equipe.</p><div class="marketing-tools">${MARKETING_TOOLS.map((tool) => `<article><span>PESQUISA ASSISTIDA</span><h3>${tool.nome}</h3><p>${tool.ajuda}</p><small>${tool.saida}</small><a href="${tool.url}" target="_blank" rel="noopener">Abrir ferramenta ${ICON.arrow}</a></article>`).join('')}</div></details></section>
    <section class="onb-lp-sec marketing-workshop" id="lp-conteudo"><div class="workshop-heading"><div><span class="workshop-kicker">03 / DA ESCUTA À PAUTA</span><h2>Conteúdo que responde.<br><em>E ajuda a decidir.</em></h2><p>Cada pauta começa em uma pergunta, objeção ou motivo de escolha registrado.</p></div>${ro ? '' : '<button class="btn btn-go" data-content-generate>Gerar pautas da conversa</button>'}</div>
    <div class="content-draft-grid">${m.pautas.map((draft, i) => `<article class="content-draft"><div><span>${esc(draft.objetivo)}</span><small>RASCUNHO EDITÁVEL</small></div><h3>${esc(draft.titulo)}</h3><blockquote>“${esc(draft.origemFrase)}”</blockquote><p>${esc(draft.formato)}</p><details><summary>Revisar gancho, roteiro e chamada</summary>${field('Título', `data-draft="${i}" data-draft-key="titulo"`, draft.titulo, ro)}${field('Gancho de abertura', `data-draft="${i}" data-draft-key="gancho"`, draft.gancho, ro)}${field('Roteiro / estrutura', `data-draft="${i}" data-draft-key="roteiro"`, draft.roteiro, ro, '', 4)}${field('Chamada para o próximo passo', `data-draft="${i}" data-draft-key="cta"`, draft.cta, ro)}${field('Formato', `data-draft="${i}" data-draft-key="formato"`, draft.formato, ro)}<p class="workshop-caption">${esc(draft.fonte)} · ${esc(draft.status)}</p></details></article>`).join('') || '<div class="content-empty"><span>PERGUNTA → RESPOSTA → EVIDÊNCIA → CONVITE</span><h3>O briefing vira matéria-prima.</h3><p>Registre as objeções e dúvidas. Depois, gere rascunhos com gancho, estrutura, formato e chamada para ação.</p></div>'}</div>
    ${medical(s) ? '<p class="workshop-caption">Conteúdos médicos precisam de revisão técnica e observância das regras de publicidade médica. As pautas são rascunhos para validação.</p>' : ''}</section>`;
}
export function bindMarketingWorkshop(host, s, save, rerender) {
  const m = initMarketing(s);
  host.querySelectorAll('[data-discovery]').forEach(
    (el) =>
      (el.oninput = () => {
        s.perguntas.find((q) => q.id === 'refinar_' + el.dataset.discovery).resposta = el.value;
        save();
      }),
  );
  host.querySelectorAll('[data-value-field]').forEach(
    (el) =>
      (el.oninput = () => {
        m.propostaValor[el.dataset.valueField] = el.value;
        delete m.propostaValor.validadoEm;
        save();
        const output = host.querySelector('[data-value-output]');
        if (output)
          output.textContent = valueStatement(s) || 'Defina o público, o destino e a solução.';
      }),
  );
  host.querySelectorAll('[data-signal]').forEach(
    (el) =>
      (el.oninput = () => {
        m.falas[el.dataset.signal][el.dataset.signalKey] = el.value;
        save();
      }),
  );
  host.querySelectorAll('[data-draft]').forEach(
    (el) =>
      (el.oninput = () => {
        m.pautas[el.dataset.draft][el.dataset.draftKey] = el.value;
        save();
      }),
  );
  host.querySelector('[data-signal-add]')?.addEventListener('click', () => {
    m.falas.push({
      id: uid('fala'),
      tipo: 'Objeção',
      frase: '',
      resposta: '',
      prova: '',
      fonte: '',
    });
    save();
    rerender();
  });
  host.querySelectorAll('[data-signal-remove]').forEach(
    (button) =>
      (button.onclick = () => {
        const removed = m.falas.splice(Number(button.dataset.signalRemove), 1)[0];
        (m.falasArquivadas ||= []).push(removed);
        save();
        rerender();
      }),
  );
  host.querySelector('[data-content-generate]')?.addEventListener('click', () => {
    const count = generateContentDrafts(s);
    save();
    rerender();
    toast(
      count
        ? `${count} pauta(s) criada(s) para revisão.`
        : 'Registre novas falas ou revise as pautas existentes.',
    );
  });
}
export function valueSlideHTML(s) {
  const p = s.marketing?.propostaValor || {};
  return `<div class="workshop-slide value-slide"><span class="workshop-kicker">POSICIONAMENTO / PROPOSTA DE VALOR</span><h2>Por que escolher<br><em>o seu negócio?</em></h2><p class="slide-lead">Uma mensagem conecta o público, o avanço que ele procura e um diferencial que você consegue sustentar.</p><div class="value-slide-canvas">${[
    ['01', 'Para quem', p.publico],
    ['02', 'Destino desejado', p.destino],
    ['03', 'Como ajudamos', p.solucao],
    ['04', 'Por que confiar', p.diferencial],
  ]
    .map(
      ([n, title, value]) =>
        `<article><span>${n}</span><h3>${title}</h3><p>${text(excerpt(value, 120)) || 'Definir com o cliente'}</p></article>`,
    )
    .join(
      '',
    )}</div><blockquote>${text(excerpt(valueStatement(s), 210)) || 'O destino precisa ser claro, compreensível e relevante para o público.'}</blockquote><small>Inspiração: Roma / DSA, de Érico Rocha. Revise evidências e limites da mensagem.</small></div>`;
}
export function discoverySlideHTML(s, part = 0) {
  const q = MARKETING_QUESTIONS[part] || MARKETING_QUESTIONS[0];
  const lines = discoveryAnswer(s, q.id)
    .split('\n')
    .filter((v) => v.trim())
    .slice(0, 4);
  return `<div class="workshop-slide discovery-slide"><span class="workshop-kicker">VOZ DO PÚBLICO / ${q.id === 'objecoes' ? 'OBJEÇÕES' : q.id === 'duvidas' ? 'DÚVIDAS' : 'MOTIVOS DE ESCOLHA'}</span><h2>${q.id === 'objecoes' ? 'O que faz a pessoa<br><em>hesitar?</em>' : q.id === 'duvidas' ? 'O que ela precisa<br><em>entender?</em>' : 'O que faz a pessoa<br><em>escolher você?</em>'}</h2><div class="discovery-slide-grid"><div>${lines.length ? lines.map((line, i) => `<article><span>0${i + 1}</span><p>“${text(excerpt(line, 110))}”</p></article>`).join('') : '<article><p>Vamos registrar as frases reais que aparecem antes da decisão.</p></article>'}</div><aside><span>DA ESCUTA À COMUNICAÇÃO</span><h3>Pergunta real.<br>Resposta clara.<br>Próximo passo.</h3><p>${q.help}</p><div class="response-diagram"><span>Escutar</span>${ICON.arrow}<span>Esclarecer</span>${ICON.arrow}<span>Orientar</span></div></aside></div></div>`;
}
export function contentSlideHTML(s, offset = 0) {
  const drafts = s.marketing?.pautas?.slice(offset, offset + 2) || [];
  return `<div class="workshop-slide content-slide"><span class="workshop-kicker">PLANO EDITORIAL / RASCUNHOS</span><h2>Boas perguntas.<br><em>Conteúdo com intenção.</em></h2><div class="content-slide-grid">${drafts.length ? drafts.map((d) => `<article><span>${esc(d.objetivo)}</span><h3>${esc(excerpt(d.titulo, 85))}</h3><p>Gancho: “${esc(excerpt(d.gancho, 90))}”</p><small>${esc(d.formato)}</small><div>${text(excerpt(d.cta, 120))}</div><b>Rascunho para validação</b></article>`).join('') : `<article><span>01 / EDUCAR</span><h3>Responda às dúvidas que chegam antes da compra.</h3><p>Uma pergunta real, uma explicação clara e um próximo passo.</p></article><article><span>02 / CONSTRUIR CONFIANÇA</span><h3>Mostre como sua abordagem gera valor.</h3><p>Use processos e evidências verificáveis para esclarecer objeções.</p></article>`}</div></div>`;
}
export function marketingReportBlocks(s) {
  const m = s.marketing || {},
    p = m.propostaValor || {},
    blocks = [];
  blocks.push(
    `<div class="blk"><h3>PROPOSTA DE VALOR & MENSAGEM</h3><p>${text(valueStatement(s)) || 'A definir na reunião.'}</p><p><b>Evidência:</b> ${text(p.prova)}<br><b>Limites:</b> ${text(p.limites)}</p></div>`,
  );
  for (const q of MARKETING_QUESTIONS)
    if (discoveryAnswer(s, q.id))
      blocks.push(
        `<div class="blk"><h4>${esc(q.label)}</h4><p>${text(discoveryAnswer(s, q.id))}</p></div>`,
      );
  for (const d of m.pautas || [])
    blocks.push(
      `<div class="blk"><h4>PAUTA / ${esc(d.titulo)}</h4><p>${esc(d.objetivo)} · ${esc(d.formato)} · ${esc(d.status)}</p><p><b>Fala de origem:</b> ${text(d.origemFrase)}<br><b>Gancho:</b> ${text(d.gancho)}</p><p>${text(d.roteiro)}</p><p><b>CTA:</b> ${text(d.cta)}</p></div>`,
    );
  return blocks;
}
