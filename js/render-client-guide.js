import { esc, fmtDate, mdBlocks, safeHttpUrl } from './util.js';
import { activeSLAs, activeChecklist, defaultOperations } from './onboarding-operations.js';
import { documentLogo } from './logo.js';
import { documentStyle, areaTheme, contrastInk } from './branding.js';
import { paginate, ensureFonts } from './paginate.js';

const text = value => esc(value || '').replace(/\n/g, '<br>');
const link = (url, title) => { const safe = safeHttpUrl(url); return safe ? `<a href="${esc(safe)}">${esc(title)}</a>` : ''; };
export function clientGuideBlocks(s, state) {
  const op = s.operacao || defaultOperations(), company = state.settings.empresa || {}, c = op.combinados, a = op.alinhamento;
  const blocks = [], push = (html, keep = false) => blocks.push({ html, keep });
  const heading = label => push(`<h3 class="cl-h">${label}</h3>`, true);
  const paragraph = value => { if (String(value || '').trim()) push(`<div class="blk"><p>${text(value)}</p></div>`); };
  push(`<div class="guide-intro"><span>GUIA DO CLIENTE · ${s.tipo === 'alinhamento' ? 'ALINHAMENTO' : 'BOAS-VINDAS'}</span><h1>Clareza para trabalhar juntos.</h1><p>${esc(s.clienteNome || s.nomeCliente || 'Seu projeto')}</p><small>${esc(s.numero)} · Reunião de ${fmtDate(s.data)} · ${c.validadoEm ? 'Combinados confirmados com ' + esc(c.validadoPor) : 'Versão para alinhamento · combinados a confirmar'}</small></div>`);
  heading('01 · Conheça a empresa');
  const intro = op.guia.introducao || state.settings.portfolio?.quemSomos || '';
  if (intro) mdBlocks(intro).forEach(html => push(`<div class="blk">${html}</div>`));
  else paragraph((company.nomeFantasia || company.razaoSocial || 'Nossa equipe') + ' acompanha este projeto com estratégia, organização das entregas e revisão contínua dos resultados.');
  if (company.site || company.email || company.whatsapp) paragraph([company.site, company.email, company.whatsapp].filter(Boolean).join(' · '));
  heading('02 · Escopo e objetivo do projeto');
  const objective = op.passagem.objetivo || s.estrategia?.foco;
  if (objective) paragraph('Objetivo principal: ' + objective);
  const scope = String(op.passagem.escopo || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (scope.length) scope.forEach(line => push(`<div class="blk guide-scope"><p>✓ ${esc(line)}</p></div>`));
  else paragraph('O escopo será confirmado com base no plano contratado.');
  if (op.passagem.fonte) paragraph('Referência do escopo: ' + op.passagem.fonte);
  if (String(op.passagem.verbaMidia || '').trim()) paragraph('Verba de mídia, separada do investimento nos serviços da agência: ' + op.passagem.verbaMidia);
  const strategy = s.estrategia || {}, value = s.marketing?.propostaValor || {};
  if (strategy.foco || strategy.conteudos || value.publico || value.diferencial) {
    heading('Direção estratégica registrada');
    paragraph(strategy.focoValidadoEm ? 'Foco confirmado com ' + (strategy.focoValidadoPor || 'o cliente') + ' em ' + fmtDate(strategy.focoValidadoEm.slice(0, 10)) + '.' : 'Direcionamento proposto para confirmação com o cliente.');
    if (strategy.foco) paragraph('Prioridade: ' + strategy.foco);
    if (strategy.hipotese) paragraph('Evidências e hipóteses discutidas: ' + strategy.hipotese);
    if (strategy.conteudos) paragraph('Direção de conteúdo: ' + strategy.conteudos);
    if (value.publico) paragraph('Público trabalhado: ' + value.publico);
    if (value.solucao) paragraph('Solução e proposta de valor: ' + value.solucao);
    if (value.diferencial) paragraph('Diferencial a comunicar: ' + value.diferencial);
    if (value.limites) paragraph('Limites da comunicação: ' + value.limites);
  }
  heading('03 · Pessoas que acompanham você');
  const people = op.equipe.filter(p => p.nome.trim());
  people.forEach(p => push(`<div class="blk guide-person"><strong>${esc(p.nome)}</strong><p>${esc(p.cargo)}${p.contato ? '<br>' + esc(p.contato) : ''}</p></div>`));
  if (!people.length) paragraph('Os responsáveis pelo projeto serão apresentados pela equipe.');
  paragraph('Canal oficial: ' + c.canal);
  paragraph('Horário de atendimento: ' + c.horario);
  heading('04 · Fluxo e prazos de entrega');
  paragraph('Briefing completo → Planejamento → Produção → Revisão interna → Aprovação do cliente → Publicação → Acompanhamento.');
  activeSLAs(s).forEach(row => push(`<div class="blk guide-sla"><h4>${esc(row.entrega)} · ${esc(row.prazo)} ${esc(row.unidade)}</h4><p>Contagem: ${text(row.inicio)}<br>Responsável: ${esc(row.responsavel)}</p></div>`));
  paragraph('Os prazos dependem dos materiais, acessos e aprovações necessários. Horas úteis seguem o horário de atendimento informado. Eventuais mudanças de cronograma serão comunicadas.');
  heading('05 · Aprovações, revisões e demandas extras');
  paragraph('Aprovador: ' + (c.aprovador || 'A definir') + (c.contatoAprovador ? ' · ' + c.contatoAprovador : ''));
  paragraph('Prazo para retorno: ' + c.aprovacaoHoras + ' horas. Rodadas de mudança de briefing incluídas: ' + c.rodadas + '.');
  paragraph(c.regra);
  paragraph('Concentre os ajustes em um retorno claro e consolidado. Correções de erros da agência não consomem as rodadas de mudança de briefing.');
  paragraph(c.urgencias);
  if (c.revisaoTecnica) paragraph('Revisão técnica: ' + c.revisaoTecnica);
  paragraph(c.validadoEm ? 'Combinados confirmados com ' + c.validadoPor + ' em ' + fmtDate(c.validadoEm.slice(0, 10)) + '.' : 'Confirme os prazos e as condições deste guia com o responsável pelo projeto. Este guia não substitui o contrato.');
  heading('06 · Ferramentas e links do seu projeto');
  for (const tool of op.ferramentas.filter(t => t.ativo !== false && t.status !== 'Não se aplica')) {
    push(`<div class="blk"><h4>${esc(tool.nome)}</h4><p>${text(tool.finalidade)}<br>${tool.responsavel ? 'Apoio: ' + esc(tool.responsavel) + '<br>' : ''}Status: ${esc(tool.status)}</p><p>${[link(tool.url, 'Abrir ambiente do projeto'), link(tool.tutorial, 'Ver tutorial')].filter(Boolean).join(' · ') || 'O responsável enviará o link do seu ambiente.'}</p></div>`);
  }
  paragraph('Os acessos são concedidos por convite e permissões das plataformas. Use os canais oficiais para organizar materiais, demandas e aprovações.');
  const items = activeChecklist(s);
  if (items.length) {
    heading('07 · Materiais e acessos combinados');
    items.forEach(item => paragraph(item.nome + ' — ' + item.status + (item.responsavel ? ' · Responsável: ' + item.responsavel : '') + (item.prazo ? ' · Prazo: ' + fmtDate(item.prazo) : '') + (item.observacao ? '\n' + item.observacao : '')));
  }
  heading('08 · Decisões e próximos passos');
  if (s.tipo === 'alinhamento') {
    paragraph(a.percepcao ? 'Percepção do ciclo: ' + a.percepcao : '');
    paragraph(a.melhorias ? 'Melhorias acordadas: ' + a.melhorias : '');
    paragraph(a.planosEmpresa ? 'Próximos planos da empresa: ' + a.planosEmpresa : '');
    paragraph(a.oportunidades ? 'Oportunidades a estudar: ' + a.oportunidades : '');
    paragraph(a.decisao ? 'Decisão para o próximo ciclo: ' + a.decisao : '');
    a.acoes.forEach(row => paragraph(row.acao + ' · Responsável: ' + (row.responsavel || 'A definir') + ' · Prazo: ' + fmtDate(row.prazo) + ' · ' + row.status));
  } else {
    for (const [key, label, legacy] of [['dias30', '30 dias', 'meta30d'], ['dias60', '60 dias', 'meta60d'], ['dias90', '90 dias', 'meta90d']]) { const value = s.metas?.[key] ?? s.metas?.[legacy]; if (value) paragraph(label + ': ' + value); }
    paragraph(s.metas?.proximosPassos);
  }
  const next = a.proximaData || s.proximaReuniao;
  if (next) paragraph('Próxima reunião: ' + fmtDate(next));
  const recording = link(op.gravacao.link, 'Consultar gravação compartilhada');
  if (recording) push(`<div class="blk"><p>${recording}</p></div>`);
  paragraph(op.guia.observacoes);
  paragraph('A execução e os resultados serão acompanhados conforme os indicadores e responsabilidades acordados. Estimativas de desempenho são hipóteses de planejamento, sujeitas aos dados observados e à revisão conjunta.');
  return blocks;
}
export async function renderClientGuide(s, state) {
  await ensureFonts();
  const settings = state.settings;
  const primary = areaTheme(settings, 'apresentacoes').principal || '#173b35';
  const style = documentStyle(settings, 'apresentacoes') + ';--guide-primary:' + primary + ';--guide-ink:' + contrastInk(primary);
  const shell = body => `<section class="page contract client-guide branded-document" style="${style}"><header class="ct-head">${documentLogo(settings, { area: 'apresentacoes', variant: 'escuro', altura: 34 })}<div><b>Guia do Cliente</b><span>${esc(s.numero)}</span></div></header><div class="page-body">${body}</div><footer class="ct-foot"><span>${esc(settings.empresa.nomeFantasia || settings.empresa.razaoSocial)}</span><span>Guia do projeto · ${esc(s.numero)}</span><span>{{PG}} / {{TOT}}</span></footer></section>`;
  const pages = paginate(clientGuideBlocks(s, state), () => shell(''));
  return pages.map((body, i) => shell(body).replace('{{PG}}', i + 1).replace('{{TOT}}', pages.length));
}
