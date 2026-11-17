import { contactData } from './intake-data.js';
import { esc } from './util.js';

export function applyEntryContext(session) {
  const c = contactData(session);
  const fill = (obj, key, value) => {
    if (!String(obj[key] || '').trim() && value) obj[key] = value;
  };
  session.estrategia ||= {};
  session.estudoCliente ||= {};
  fill(session, 'clienteNome', c.empresa.nomeFantasia);
  fill(session, 'participantes', c.responsavel.nome);
  fill(session.estrategia, 'cidade', c.empresa.cidade);
  fill(session.estudoCliente, 'nicho', c.operacao.segmento);
  fill(session.estudoCliente, 'especialidades', c.operacao.servicos);
  session.instagram ||= {};
  fill(session.instagram, 'arroba', c.canais.instagram);
  const registry = session.perguntas?.find((q) => q.id === 'refinar_registro');
  if (registry)
    fill(
      registry,
      'resposta',
      [c.empresa.nomeFantasia, c.operacao.crm, c.operacao.rqe].filter(Boolean).join(' · ')
    );
  session.estrategia.contextoEntradaEm = new Date().toISOString();
}
export function entryContextHTML(session, ro) {
  const c = contactData(session);
  if (!c.empresa.nomeFantasia && !c.operacao.segmento && !c.responsavel.nome) return '';
  const items = [
    ['Negócio', c.empresa.nomeFantasia],
    ['Região', c.empresa.cidade],
    [
      'Especialidade / serviços',
      [c.operacao.segmento, c.operacao.servicos].filter(Boolean).join(' · '),
    ],
    ['Ponto de contato', [c.responsavel.nome, c.responsavel.cargo].filter(Boolean).join(' · ')],
  ];
  return `<div class="entry-strategy-context"><div><span>CONTEXTO RECEBIDO NA FICHA</span><h3>Começamos de onde o cliente já respondeu.</h3></div><dl>${items
    .filter(([, v]) => v)
    .map(([label, v]) => `<div><dt>${esc(label)}</dt><dd>${esc(v)}</dd></div>`)
    .join(
      ''
    )}</dl>${ro ? '' : '<button class="btn btn-sm" id="strategy-entry-context">Preencher dados da reunião com a ficha</button><p class="small">Completa campos vazios. O diagnóstico e as decisões serão refinados com o cliente.</p>'}</div>`;
}
