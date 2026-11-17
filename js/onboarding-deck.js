import { uid } from './util.js';

export const WORKSHOP_SLIDES = [
  ['proposta_valor', 'Proposta de valor'],
  ['voz_cliente', 'Objeções e dúvidas'],
  ['pautas_conteudo', 'Pautas de conteúdo'],
  ['trafego_cenarios', 'Cenários de tráfego e retorno'],
  ['jornada_lead', 'Jornada de atendimento'],
  ['resultados_ciclo', 'Resultados do ciclo'],
];
export function ensureMarketingDeck(s) {
  s.slides ||= [];
  // O termômetro anterior permanece no histórico; a apresentação usa resultados e decisões.
  for (const slide of s.slides.filter((sl) => sl.tipo === 'satisfacao')) {
    slide.layoutAnterior ||= { tipo: slide.tipo, titulo: slide.titulo, subtitulo: slide.subtitulo };
    Object.assign(slide, {
      tipo: 'resultados_ciclo',
      titulo: 'Resultados que orientam *decisões*',
      subtitulo: 'Números, contexto e próximos passos do ciclo.',
    });
  }
  if (s.versaoRoteiroMarketing >= 1) return;
  const specs = [
    ['proposta_valor', 'Uma razão clara para *escolher você*', 0],
    ['voz_cliente', 'O que faz a pessoa *hesitar?*', 0],
    ['voz_cliente', 'O que ela precisa *entender?*', 1],
    ['voz_cliente', 'Por que ela *escolheria você?*', 2],
    ['pautas_conteudo', 'Boas perguntas. *Conteúdo com intenção.*', 0],
    ['trafego_cenarios', 'Resultado estimado. *Premissas à vista.*', 0],
    ['jornada_lead', 'Do lead à conversa. *Escutar e entender.*', 0],
    ['jornada_lead', 'Da conversa à conversão. *Conduzir e acompanhar.*', 1],
  ];
  if (s.tipo === 'alinhamento' && !s.slides.some((sl) => sl.tipo === 'resultados_ciclo'))
    specs.unshift(['resultados_ciclo', 'Resultados à vista. *Decisões com contexto.*', 0]);
  const generated = specs
    .filter(
      ([tipo, , parte]) => !s.slides.some((sl) => sl.tipo === tipo && (sl.parte || 0) === parte),
    )
    .map(([tipo, titulo, parte]) => ({
      id: uid('ws'),
      origem: 'roteiro_marketing',
      tipo,
      titulo,
      parte,
      ativo: true,
      tema: 'escuro',
      topicos: '',
    }));
  const opening = s.slides.findIndex((sl) => sl.tipo === 'operacao_abertura');
  const cover = opening >= 0 ? opening : s.slides.findIndex((sl) => sl.tipo === 'capa');
  s.slides.splice(cover >= 0 ? cover + 1 : 0, 0, ...generated);
  s.versaoRoteiroMarketing = 1;
}
export function syncContentSlides(s) {
  const slides = (s.slides ||= []),
    existing = slides.filter(
      (sl) => sl.origem === 'roteiro_marketing' && sl.tipo === 'pautas_conteudo',
    );
  let index = slides.findIndex((sl) => existing.includes(sl));
  if (index < 0)
    index = Math.max(
      0,
      slides.findIndex((sl) => sl.tipo === 'trafego_cenarios'),
    );
  s.slides = slides.filter((sl) => !existing.includes(sl));
  const count = Math.max(1, Math.ceil((s.marketing?.pautas?.length || 0) / 2));
  const generated = Array.from({ length: count }, (_, i) => ({
    ...existing.find((sl) => sl.parte === i * 2),
    id: existing.find((sl) => sl.parte === i * 2)?.id || uid('pauta_sl'),
    origem: 'roteiro_marketing',
    tipo: 'pautas_conteudo',
    parte: i * 2,
    ativo: existing.find((sl) => sl.parte === i * 2)?.ativo ?? true,
    tema: 'escuro',
    titulo:
      existing.find((sl) => sl.parte === i * 2)?.titulo ||
      'Boas perguntas. *Conteúdo com intenção.*',
    topicos: '',
  }));
  s.slides.splice(Math.min(index, s.slides.length), 0, ...generated);
}

export function inheritWorkshopContext(target, previous) {
  if (!previous) return target;
  target.contextoOrigem = {
    id: previous.id,
    numero: previous.numero || '',
    data: previous.data || '',
  };
  for (const key of ['estrategia', 'persona', 'atendimento', 'trafego'])
    if (previous[key]) target[key] = structuredClone(previous[key]);
  if (target.estrategia)
    for (const key of ['validador', 'focoValidadoEm', 'focoValidadoPor'])
      delete target.estrategia[key];
  if (target.trafego) delete target.trafego.historicoCenarios;
  if (previous.marketing)
    target.marketing = {
      propostaValor: structuredClone(previous.marketing.propostaValor || {}),
      falas: structuredClone(previous.marketing.falas || []),
      pautas: [],
    };
  for (const id of ['refinar_objecoes', 'refinar_duvidas', 'refinar_escolha']) {
    const answer = previous.perguntas?.find((q) => q.id === id);
    if (!answer) continue;
    const existing = target.perguntas?.find((q) => q.id === id);
    if (existing) {
      if (!existing.resposta?.trim()) existing.resposta = answer.resposta;
    } else (target.perguntas ||= []).push(structuredClone(answer));
  }
  // O resultado observado anterior não é uma previsão nem preenche o período atual.
  const prior = previous.alinhamento45?.indicadores?.atual;
  if (prior)
    (target.alinhamento45 ||= {}).indicadores = { anterior: structuredClone(prior), atual: {} };
  return target;
}
