import { uid, safeHttpUrl } from './util.js';

export const TEMPLATE_FORMAT = 'fizgo-modelo-reuniao';
export const TEMPLATE_LIMIT = 10 * 1024 * 1024;
const TYPES = new Set(['capa', 'empresa', 'fluxo', 'perguntas', 'metas', 'propostas', 'livre', 'pesquisa_estrategica', 'persona_estrategica', 'proposta_valor', 'voz_cliente', 'pautas_conteudo', 'trafego_cenarios', 'jornada_lead', 'resultados_ciclo', 'operacao_abertura', 'operacao_equipe', 'operacao_sla', 'operacao_escuta']);
const plain = value => typeof value === 'string' ? value.slice(0, 30000) : '';
function sanitizeSlide(slide) {
  if (!slide || typeof slide !== 'object' || Array.isArray(slide) || !TYPES.has(slide.tipo)) throw Error('O modelo contém um tipo de slide não suportado.');
  const clean = { id: uid('sl'), tipo: slide.tipo, ativo: slide.ativo !== false, parte: Math.max(0, Math.min(200, Math.floor(Number(slide.parte) || 0))) };
  for (const key of ['titulo', 'subtitulo', 'conteudo', 'badge', 'categoriaFiltro', 'campoPesquisa']) clean[key] = plain(slide[key]);
  clean.tema = ['escuro', 'claro', 'verde', 'azul'].includes(slide.tema) ? slide.tema : 'escuro';
  if (['roteiro_operacao', 'roteiro_marketing', 'estrategia'].includes(slide.origem)) clean.origem = slide.origem;
  clean.topicos = Array.isArray(slide.topicos) ? slide.topicos.map(plain).join('\n') : plain(slide.topicos);
  if (slide.caixasTexto !== undefined) {
    if (!Array.isArray(slide.caixasTexto) || slide.caixasTexto.length > 80) throw Error('Um slide pode ter até 80 caixas de texto.');
    const number = (value, fallback, min, max) => Math.min(max, Math.max(min, Number.isFinite(Number(value)) ? Number(value) : fallback));
    clean.caixasTexto = slide.caixasTexto.map(box => {
      if (!box || typeof box !== 'object') throw Error('Uma caixa de texto do modelo está inválida.');
      return { id: uid('cx'), texto: plain(box.texto), x: number(box.x, 10, 0, 95), y: number(box.y, 15, 0, 95), w: number(box.w, 40, 5, 100), fontSize: number(box.fontSize, 20, 8, 96), estilo: ['escuro','verde','claro','amarelo','transparente'].includes(box.estilo) ? box.estilo : 'escuro' };
    });
  }
  if (slide.bgImage) {
    if (typeof slide.bgImage !== 'string' || (!/^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=\r\n]+$/i.test(slide.bgImage) && !safeHttpUrl(slide.bgImage))) throw Error('Uma imagem do modelo tem formato inválido.');
    clean.bgImage = slide.bgImage.startsWith('data:') ? slide.bgImage : safeHttpUrl(slide.bgImage).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29');
  }
  return clean;
}
export function validateMeetingTemplate(data) {
  if (!data || data.formato !== TEMPLATE_FORMAT || data.versao !== 1 || !['onboarding', 'alinhamento'].includes(data.tipo)) throw Error('Escolha um modelo de onboarding ou alinhamento exportado pelo sistema.');
  if (!Array.isArray(data.slides) || !data.slides.length || data.slides.length > 60) throw Error('O modelo precisa ter entre 1 e 60 slides.');
  if (data.perguntas !== undefined && (!Array.isArray(data.perguntas) || data.perguntas.length > 100)) throw Error('O roteiro pode ter até 100 perguntas.');
  if (new TextEncoder().encode(JSON.stringify(data)).length > TEMPLATE_LIMIT) throw Error('O modelo ultrapassa 10 MB. Reduza o número ou o tamanho das imagens.');
  const name = plain(data.nome).trim();
  if (!name) throw Error('Informe o nome do modelo.');
  const questions = (data.perguntas || []).map(question => {
    if (!question || typeof question !== 'object' || !plain(question.pergunta).trim()) throw Error('Uma pergunta do roteiro está inválida.');
    return { id: uid('q'), pergunta: plain(question.pergunta), categoria: plain(question.categoria), placeholder: plain(question.placeholder), resposta: '' };
  });
  return { id: uid('modelo'), formato: TEMPLATE_FORMAT, versao: 1, nome: name.slice(0, 160), tipo: data.tipo, nicho: plain(data.nicho).slice(0, 100) || 'geral', fonte: plain(data.fonte).slice(0, 200), criadoEm: new Date().toISOString(), slides: data.slides.map(sanitizeSlide), perguntas: questions };
}
export function templateFromSession(s, name, niche = 'geral') {
  if (!s || !['onboarding', 'alinhamento'].includes(s.tipo)) throw Error('Abra um onboarding ou alinhamento para salvar seu roteiro.');
  if (s.usarGoogleSlides && s.googleSlidesUrl) throw Error('Exporte o Google Apresentações em PDF e suba o arquivo para criar um modelo reutilizável.');
  const client = s.clienteNome || s.nomeCliente;
  const slides = structuredClone(s.slides || []).filter(slide => !(slide.origem === 'estrategia' && slide.tipo === 'livre'));
  slides.forEach(slide => { if (slide.tipo === 'pesquisa_estrategica') slide.conteudo = ''; });
  if (client) for (const slide of slides) for (const key of ['titulo', 'subtitulo', 'conteudo', 'topicos']) {
    if (typeof slide[key] === 'string') slide[key] = slide[key].split(client).join('{cliente}');
  }
  if (client) for (const slide of slides) for (const box of slide.caixasTexto || []) if (typeof box.texto === 'string') box.texto = box.texto.split(client).join('{cliente}');
  const questions = (s.perguntas || []).map(question => ({ pergunta: client ? String(question.pergunta || '').split(client).join('{cliente}') : question.pergunta, categoria: question.categoria, placeholder: question.placeholder }));
  return validateMeetingTemplate({ formato: TEMPLATE_FORMAT, versao: 1, nome: name, tipo: s.tipo, nicho: niche, fonte: 'Roteiro do sistema', slides, perguntas: questions });
}
export function applyMeetingTemplate(s, template) {
  const validated = validateMeetingTemplate(template);
  if (s.tipo !== validated.tipo) throw Error('O tipo do modelo deve corresponder ao tipo da reunião.');
  (s.historicoApresentacoes ||= []).push({
    em: new Date().toISOString(), slides: structuredClone(s.slides || []),
    versaoRoteiroMarketing: s.versaoRoteiroMarketing, versaoRoteiroOperacao: s.versaoRoteiroOperacao,
    modeloReuniaoAplicado: structuredClone(s.modeloReuniaoAplicado || null),
  });
  s.historicoApresentacoes = s.historicoApresentacoes.slice(-2);
  s.slides = validated.slides;
  const existingQuestions = new Set((s.perguntas || []).map(question => String(question.pergunta).trim().toLowerCase()));
  for (const question of validated.perguntas) {
    const key = question.pergunta.trim().toLowerCase();
    if (!existingQuestions.has(key)) { (s.perguntas ||= []).push(question); existingQuestions.add(key); }
  }
  s.modeloReuniaoAplicado = { id: template.id || validated.id, nome: validated.nome, tipo: validated.tipo, nicho: validated.nicho, aplicadoEm: new Date().toISOString() };
  s.versaoRoteiroMarketing = 1; s.versaoRoteiroOperacao = 1;
  return s;
}
export function restorePreviousMeetingTemplate(s) {
  const previous = s.historicoApresentacoes?.pop();
  if (!previous) throw Error('Nenhuma apresentação anterior foi arquivada.');
  Object.assign(s, previous);
  delete s.em;
  return s;
}
