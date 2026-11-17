import { marketingReportBlocks } from './marketing-workshop.js';
import { trafficReportHTML } from './traffic-scenarios.js';
import { journeyReportBlocks } from './lead-journey.js';
import { alignmentMetrics } from './alignment-visuals.js';
// Renderizador A4 paginado do Relatório de Onboarding, Triagem, Reunião de Alinhamento,
// Rastreamento de Insatisfação e Propostas Comerciais Vinculadas.
import { csatLabel } from './customer-health.js';
import { researchDecisionText } from './onboarding-research.js';
import { answerText, intakeProgress } from './intake-data.js';
import { NICHOS, RESEARCH_FIELDS } from './onboarding-schema.js';
import { esc, fmtDate, brl, brlShort } from './util.js';
import { calcOpcao, entregaveis } from './calc.js';
import { documentLogo } from './logo.js';
import { documentStyle } from './branding.js';
import { paginate, ensureFonts } from './paginate.js';

const SAUDE_LABEL = {
  naoavaliado: { txt: 'NÃO AVALIADO', cor: '#64748B', bg: '#F8FAFC', bd: '#CBD5E1' },
  saudavel: { txt: 'CONTA SAUDÁVEL', cor: '#047857', bg: '#ECFDF5', bd: '#A7F3D0' },
  atencao: { txt: 'ATENÇÃO / ALERTA', cor: '#B45309', bg: '#FFFBEB', bd: '#FDE68A' },
  critico: { txt: 'CRÍTICO / RISCO DE CHURN', cor: '#B91C1C', bg: '#FEF2F2', bd: '#FECACA' },
};

export function onboardingBlocks(sessao, state) {
  const blocks = [];
  const push = (html, keep = false) => blocks.push({ html, keep });
  const e = state.settings.empresa || {};
  const isAlin = sessao.tipo === 'alinhamento';
  const isApr = sessao.tipo === 'apresentacao';
  const sat = sessao.satisfacao || {};
  const saudeInfo = SAUDE_LABEL[sat.saude || 'naoavaliado'] || SAUDE_LABEL.naoavaliado;

  // 1. Cabeçalho / Título do Relatório
  push(
    `<div class="ct-title" style="margin-bottom:14px">
    <h1>${esc(sessao.titulo || (isApr ? 'ATA DA APRESENTAÇÃO DE PROPOSTA' : isAlin ? 'ATA DE REUNIÃO DE ALINHAMENTO & CS' : 'RELATÓRIO DE ONBOARDING & TRIAGEM ESTRATÉGICA')).toUpperCase()}</h1>
    <span>Registro nº ${esc(sessao.numero)} · Data: ${fmtDate(sessao.data)} · Status: ${esc(sessao.status || 'Em andamento')}</span>
  </div>`,
    true
  );

  // 2. Quadro de Identificação da Reunião
  const nomeCli = sessao.clienteNome || sessao.nomeCliente || 'Não informado';
  const partCli = sessao.participantes || sessao.participantesCliente || 'Representante do cliente';
  push(
    `<div class="blk">
    <table class="ct-table">
      <tbody>
        <tr>
          <td style="width:50%"><strong>Cliente / Parceiro:</strong><br>${esc(nomeCli)}</td>
          <td style="width:50%"><strong>Modalidade:</strong><br>${isApr ? 'Apresentação de proposta comercial' : isAlin ? 'Reunião de Alinhamento, Resultados & CS' : 'Onboarding, Apresentação da Empresa & Triagem'}</td>
        </tr>
        <tr>
          <td><strong>Participantes (Cliente):</strong><br>${esc(partCli)}</td>
          <td><strong>Responsável pela condução:</strong><br>${esc(sessao.responsavelFizgo || e.representante || 'Equipe responsável')}</td>
        </tr>
      </tbody>
    </table>
  </div>`,
    true
  );

  const strategy = sessao.estrategia;
  const text = (value) => esc(String(value || '')).replace(/\n/g, '<br>');
  if (strategy) {
    push(
      `<h3 class="cl-h">ESTUDO DE MERCADO · ${esc(NICHOS[strategy.nicho]?.nome || 'Personalizado')}</h3>`,
      true
    );
    RESEARCH_FIELDS.forEach(([id, title]) => {
      const r = strategy.pesquisa?.[id];
      if (r?.texto)
        push(
          `<div class="blk"><h4>${esc(title)}</h4><p>${text(r.texto)}</p><p><small>${esc(r.status || 'Hipótese a validar')} · Fonte: ${esc(r.fonte || 'Não informada')} · Consulta: ${esc(r.data || 'Não informada')}<br>${text(researchDecisionText(r))}</small></p></div>`
        );
    });
    (strategy.benchmarks || []).forEach((b) =>
      push(
        `<div class="blk"><h4>Benchmark · ${esc(b.nome)}</h4><p>${text(b.analise)}</p><small>${esc(b.fonte)}</small></div>`
      )
    );
    if (strategy.foco || strategy.conteudos)
      push(
        `<div class="blk"><h4>Foco acordado & conteúdo</h4><p>${text(strategy.foco)}</p><p>${text(strategy.hipotese)}</p><p>${text(strategy.conteudos)}</p></div>`
      );
    (strategy.secoes || []).forEach((sec) =>
      push(`<div class="blk"><h4>${esc(sec.titulo)}</h4><p>${text(sec.texto)}</p></div>`)
    );
  }
  const intake = sessao.entrada;
  if (intake)
    intakeProgress(intake).questions.forEach((q) => {
      if (intake.respostas?.[q.id])
        push(
          `<div class="blk"><h4>${esc(q.label)}</h4><p>${text(answerText(q, intake.respostas[q.id]))}</p></div>`
        );
    });

  // 3. Estudo Prévio do Cliente, Análise de Instagram & Ferramentas Complementares
  const est = sessao.estudoCliente || {};
  const ig = sessao.instagram || {};
  const ferr = sessao.ferramentas || {};
  if (
    est.nicho ||
    est.especialidades ||
    est.diferenciais ||
    est.concorrentes ||
    est.oportunidades ||
    ig.arroba ||
    ig.pontosFortes ||
    ig.pontosMelhoria ||
    ferr.linksObservacoes
  ) {
    push(`<h3 class="cl-h">ESTUDO PRÉVIO DO CLIENTE & ANÁLISE DE INSTAGRAM</h3>`, true);
    push(`<div class="blk">
      <table class="ct-table">
        <tbody>
          ${est.nicho || est.especialidades ? `<tr><td style="width:50%"><strong>Nicho de Atuação:</strong><br>${esc(est.nicho || '—')}</td><td style="width:50%"><strong>Especialidades / Carros-chefe:</strong><br>${esc(est.especialidades || '—')}</td></tr>` : ''}
          ${est.diferenciais || est.concorrentes ? `<tr><td><strong>Diferenciais Competitivos:</strong><br>${esc(est.diferenciais || '—')}</td><td><strong>Concorrentes & Referências:</strong><br>${esc(est.concorrentes || '—')}</td></tr>` : ''}
          ${est.oportunidades ? `<tr><td colspan="2"><strong>Diagnóstico & Oportunidades Identificadas:</strong><br>${esc(est.oportunidades)}</td></tr>` : ''}
          ${ig.arroba || ig.seguidores || ig.frequencia ? `<tr><td><strong>Instagram Analisado:</strong> ${esc(ig.arroba || '—')} (${esc(ig.seguidores || '—')} seg.) · Freq.: ${esc(ig.frequencia || '—')}</td><td><strong>Notas Visuais (0–10):</strong> Bio ${ig.notaBio ?? '—'} · Feed ${ig.notaFeed ?? '—'} · Reels ${ig.notaReels ?? '—'}</td></tr>` : ''}
          ${ig.pontosFortes || ig.pontosMelhoria ? `<tr><td><strong>Pontos Fortes no Instagram:</strong><br>${esc(ig.pontosFortes || '—')}</td><td><strong>Pontos de Melhoria no Instagram:</strong><br>${esc(ig.pontosMelhoria || '—')}</td></tr>` : ''}
          ${ferr.linksObservacoes ? `<tr><td colspan="2"><strong>Ferramentas Complementares & Achados de Mercado:</strong><br>${esc(ferr.linksObservacoes)}</td></tr>` : ''}
        </tbody>
      </table>
    </div>`);
  }

  // 3B. Desenho de Perfil (Persona) & Matriz SWOT
  const per = sessao.persona || {};
  const sw = sessao.swot || {};
  if (per.nomePerfil || per.dores || per.desejos || per.objecoes || per.gatilhoDecisao) {
    push(`<h3 class="cl-h">DESENHO DE PERFIL & PERSONA IDEAL</h3>`, true);
    push(`<div class="blk">
      <table class="ct-table">
        <tbody>
          <tr><td style="width:50%"><strong>Arquétipo / Perfil:</strong> ${esc(per.nomePerfil || '—')} (${esc(per.idadePerfil || '—')})</td><td style="width:50%"><strong>Localização & Poder Aquisitivo:</strong> ${esc(per.localRenda || '—')}</td></tr>
          <tr><td><strong>Dores & Medos Principais:</strong><br>${esc(per.dores || '—')}</td><td><strong>Desejos & Transformação Buscada:</strong><br>${esc(per.desejos || '—')}</td></tr>
          <tr><td><strong>Objeções Mais Comuns:</strong><br>${esc(per.objecoes || '—')}</td><td><strong>Canais & Gatilho de Decisão:</strong><br>${esc([per.canais, per.gatilhoDecisao].filter(Boolean).join(' · ') || '—')}</td></tr>
        </tbody>
      </table>
    </div>`);
  }
  if (sw.forcas || sw.fraquezas || sw.oportunidades || sw.ameacas) {
    push(`<h3 class="cl-h">MATRIZ SWOT ESTRATÉGICA</h3>`, true);
    push(`<div class="blk">
      <table class="ct-table">
        <thead><tr><th style="width:50%;background:#ECFDF5;color:#065F46">Forças (Interno +)</th><th style="width:50%;background:#FFFBEB;color:#92400E">Fraquezas (Interno -)</th></tr></thead>
        <tbody><tr><td style="white-space:pre-line">${esc(sw.forcas || '—')}</td><td style="white-space:pre-line">${esc(sw.fraquezas || '—')}</td></tr></tbody>
        <thead><tr><th style="background:#EFF6FF;color:#1E40AF">Oportunidades (Externo +)</th><th style="background:#FEF2F2;color:#991B1B">Ameaças (Externo -)</th></tr></thead>
        <tbody><tr><td style="white-space:pre-line">${esc(sw.oportunidades || '—')}</td><td style="white-space:pre-line">${esc(sw.ameacas || '—')}</td></tr></tbody>
      </table>
    </div>`);
  }

  if (sessao.marketing) marketingReportBlocks(sessao).forEach((html) => push(html));
  if (sessao.trafego) push(trafficReportHTML(sessao));
  if (sessao.atendimento) journeyReportBlocks(sessao).forEach((html) => push(html));
  if (isAlin) {
    const metric = alignmentMetrics(sessao);
    const money = (value) => (value == null ? '—' : brl(value));
    push(
      `<div class="blk"><h3>INDICADORES DO CICLO · DADOS INFORMADOS</h3><table class="ct-table"><tr><th>Mídia</th><th>Contatos</th><th>Clientes pagantes</th><th>Receita atribuída</th></tr><tr><td>${money(metric.investimento)}</td><td>${metric.leads ?? '—'}</td><td>${metric.conversoes ?? '—'}</td><td>${money(metric.receita)}</td></tr></table><p><small>${esc(sessao.alinhamento45?.fonteIndicadores || 'Fonte e período a informar.')}</small></p></div>`
    );
  }

  // 3D. Ciclo de Alinhamento 45 Dias (Resultados, Falhas/Melhorias, Ações, Contrapartida do Cliente & Impacto)
  const a45 = sessao.alinhamento45 || {};
  if (
    isAlin &&
    (a45.resultadosDestaque ||
      a45.falhasIdentificadas ||
      a45.melhoriasAplicadas ||
      a45.acoesProximos45 ||
      a45.contribuicaoCliente)
  ) {
    push(`<h3 class="cl-h">BALANÇO DO CICLO (45 DIAS) & CONTRAPARTIDA DO CLIENTE</h3>`, true);
    push(`<div class="blk">
      <table class="ct-table">
        <tbody>
          <tr><td><strong>Investido:</strong> ${esc(a45.investidoPeriodo || '—')}</td><td><strong>Leads:</strong> ${esc(a45.leadsPeriodo || '—')}</td><td><strong>Vendas:</strong> ${esc(a45.vendasPeriodo || '—')}</td><td><strong>Faturamento:</strong> ${esc(a45.faturamentoPeriodo || '—')}</td></tr>
          <tr><td colspan="2" style="white-space:pre-line"><strong>Resultados Obtidos & Vitórias:</strong><br>${esc(a45.resultadosDestaque || '—')}</td><td colspan="2" style="white-space:pre-line"><strong>Falhas Identificadas & Melhorias Aplicadas:</strong><br>${esc([a45.falhasIdentificadas, a45.melhoriasAplicadas].filter(Boolean).join('\n\n') || '—')}</td></tr>
          <tr><td colspan="2" style="white-space:pre-line"><strong>Propostas de Ações (Próximos 45 dias):</strong><br>${esc(a45.acoesProximos45 || '—')}</td><td colspan="2" style="white-space:pre-line;background:#ECFDF5"><strong>O que o Cliente Faz para Contribuir:</strong><br>${esc(a45.contribuicaoCliente || '—')}</td></tr>
          ${a45.mensagemImpacto ? `<tr><td colspan="4" style="background:#0F1F23;color:#fff"><strong>Visão de Impacto — Próximo Ciclo (${sessao.proximaReuniao ? fmtDate(sessao.proximaReuniao) : '+45 dias'}):</strong> ${esc(a45.mensagemImpacto)}</td></tr>` : ''}
        </tbody>
      </table>
    </div>`);
  }

  // 3E. Resumo da Apresentação da Empresa & Slides Personalizados (extraído dos slides ativos)
  const slidesApres = (sessao.slides || []).filter(
    (s) =>
      s.ativo !== false &&
      (s.tipo === 'empresa' ||
        s.tipo === 'fluxo' ||
        s.tipo === 'livre' ||
        s.bgImage ||
        (s.caixasTexto || []).length)
  );
  if (slidesApres.length) {
    push(
      `<h3 class="cl-h">1. APRESENTAÇÃO INSTITUCIONAL & SLIDES APRESENTADOS (${esc(e.nomeFantasia || 'FIZGO DIGITAL')})</h3>`,
      true
    );
    slidesApres.forEach((sl) => {
      const bullets = String(sl.topicos || '')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean);
      const caixas = (sl.caixasTexto || []).filter((c) => String(c.texto || '').trim());
      push(`<div class="blk" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;padding:10px 12px;margin-bottom:8px">
        <p style="margin:0 0 4px"><strong>${esc(
          String(sl.titulo || 'Slide da Apresentação')
            .replace(/\*/g, '')
            .replace(/\{cliente\}/g, sessao.clienteNome || sessao.nomeCliente || 'Cliente')
        )}</strong>${sl.subtitulo ? ` — <span style="color:#475569">${esc(sl.subtitulo)}</span>` : ''}</p>
        ${sl.conteudo ? `<p style="margin:0 0 6px;color:#334155">${esc(sl.conteudo)}</p>` : ''}
        ${bullets.length ? `<ul style="margin:4px 0 0 18px;padding:0">${bullets.map((b) => `<li style="margin-bottom:2px">${esc(b)}</li>`).join('')}</ul>` : ''}
        ${caixas.length ? `<div style="margin-top:6px;padding-top:6px;border-top:1px dashed #CBD5E1">${caixas.map((cx) => `<p style="margin:2px 0;font-size:9.5pt;color:#1E293B">• ${esc(cx.texto)}</p>`).join('')}</div>` : ''}
        ${sl.notas ? `<p style="margin:6px 0 0;font-size:9pt;color:#64748B"><em>Nota da apresentação: ${esc(sl.notas)}</em></p>` : ''}
      </div>`);
    });
  }

  // 4. Perguntas de Triagem & Alinhamento preenchidas na hora
  const pergs = (sessao.perguntas || []).filter((p) => p.pergunta);
  if (pergs.length) {
    push(
      `<h3 class="cl-h">2. ${isApr ? 'DIAGNÓSTICO FEITO NA APRESENTAÇÃO' : isAlin ? 'PERGUNTAS DE ALINHAMENTO & DIAGNÓSTICO' : 'PERGUNTAS DE TRIAGEM & BRIEFING ESTRATÉGICO'}</h3>`,
      true
    );
    const cats = [...new Set(pergs.map((p) => p.categoria || 'Geral'))];
    cats.forEach((cat) => {
      push(
        `<div class="blk"><p style="margin:6px 0 4px;font-weight:700;color:#0F172A;text-transform:uppercase;font-size:9.5pt;letter-spacing:.04em">▸ ${esc(cat)}</p></div>`,
        true
      );
      pergs
        .filter((p) => (p.categoria || 'Geral') === cat)
        .forEach((p, idx) => {
          const resp = String(p.resposta || '').trim();
          push(`<div class="blk" style="border-left:3px solid ${resp ? '#00C464' : '#CBD5E1'};padding:6px 10px;margin-bottom:7px;background:${resp ? '#F8FAFC' : '#FFFFFF'}">
          <p style="margin:0 0 3px;font-weight:700;color:#1E293B">${idx + 1}. ${esc(p.pergunta)}</p>
          <p style="margin:0;color:${resp ? '#0F172A' : '#94A3B8'};white-space:pre-line">${resp ? esc(resp) : '— Não preenchido durante a sessão —'}</p>
        </div>`);
        });
    });
  }

  // 5. Rastreamento de Satisfação / Insatisfação & Plano de Ação Corretiva
  const temInsatisfacao =
    (sat.categoriasInsatisfacao || []).length > 0 ||
    sat.relatoInsatisfacao ||
    sat.planoAcao ||
    ['atencao', 'critico'].includes(sat.saude) ||
    isAlin;
  if (temInsatisfacao || sat.nota != null) {
    push(
      `<h3 class="cl-h">3. TERMÔMETRO DE SATISFAÇÃO (CSAT) & RASTREAMENTO DE INSATISFAÇÃO</h3>`,
      true
    );
    const catsIns = sat.categoriasInsatisfacao || [];
    push(`<div class="blk" style="border:1px solid ${saudeInfo.bd};background:${saudeInfo.bg};border-radius:6px;padding:10px 12px;margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:6px">
        <div><strong>Status de Saúde do Cliente:</strong> <span style="color:${saudeInfo.cor};font-weight:800">${saudeInfo.txt}</span></div>
        <div><strong>Nota de Satisfação (CSAT):</strong> <span style="font-weight:800;font-size:11pt">${csatLabel(sat.nota)}</span></div>
      </div>
      ${catsIns.length ? `<p style="margin:4px 0"><strong>Pontos de Insatisfação / Atrito Mapeados:</strong> ${catsIns.map((c) => esc(c)).join(' · ')}</p>` : '<p style="margin:4px 0"><strong>Pontos de Insatisfação:</strong> Nenhum ponto crítico de insatisfação reportado.</p>'}
      ${sat.relatoInsatisfacao ? `<p style="margin:6px 0 0;white-space:pre-line"><strong>Relato Detalhado do Cliente:</strong><br>${esc(sat.relatoInsatisfacao)}</p>` : ''}
    </div>`);

    if (sat.planoAcao) {
      push(`<div class="blk" style="border:1px solid #CBD5E1;background:#FFFFFF;border-radius:6px;padding:10px 12px;margin-bottom:8px">
        <p style="margin:0 0 4px"><strong>Plano de Ação Corretiva & Compromissos Acordados:</strong></p>
        <p style="margin:0 0 6px;white-space:pre-line">${esc(sat.planoAcao)}</p>
        <p style="margin:0;font-size:9pt;color:#475569">
          <strong>Responsável:</strong> ${esc(sat.responsavelAcao || sessao.responsavelFizgo || 'Equipe responsável')} ·
          <strong>Prazo Limite:</strong> ${sat.prazoAcao ? fmtDate(sat.prazoAcao) : 'Imediato'} ·
          <strong>Status da Ação:</strong> ${esc(sat.statusAcao || 'Pendente')}
        </p>
      </div>`);
    }
  }

  // 6. Propostas Comerciais Apresentadas / Vinculadas na Reunião
  const props = (sessao.propostasIds || [])
    .map((id) => (state.propostas || []).find((p) => p.id === id))
    .filter(Boolean);
  if (props.length) {
    push(`<h3 class="cl-h">4. PROPOSTAS COMERCIAIS APRESENTADAS NA REUNIÃO</h3>`, true);
    props.forEach((p) => {
      const ops = p.opcoes || [];
      push(`<div class="blk" style="border:1px solid #CBD5E1;border-radius:6px;padding:10px 12px;margin-bottom:10px">
        <p style="margin:0 0 6px"><strong>Proposta ${esc(p.numero)} — ${esc(p.titulo || p.cliente?.nome || '')}</strong> · Status: <strong>${esc(p.status)}</strong></p>
        <table class="ct-table" style="margin:4px 0">
          <thead><tr><th>Opção de Plano / Escopo</th><th>Entregáveis Inclusos</th><th style="width:32%">Investimento</th></tr></thead>
          <tbody>
            ${ops
              .map((op) => {
                const c = calcOpcao(op, state.settings.regras);
                const ents = entregaveis(op)
                  .map((s) => s.replace(/<[^>]+>/g, ''))
                  .join('; ');
                const valStr =
                  [
                    c.temMensal
                      ? `${c.inicialMeses ? `${brlShort(c.inicialFinal)}/mês (${c.inicialMeses}m) → ` : ''}${brlShort(c.final)}/mês`
                      : '',
                    c.temUnico
                      ? `${brlShort(c.unicoTotal)}${c.formaUnico === 'parcelado_mensal' && c.parcelasUnico > 1 ? ` (${c.parcelasUnico}x de ${brlShort(c.valorParcelaUnico)})` : ' (Pacote/Único)'}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' + ') || brl(0);
                const escolhida = (sessao.escolhas || {})[p.id] === op.id;
                return `<tr${escolhida ? ' style="background:#ECFDF5"' : ''}>
                <td><strong>${esc(op.nome)}</strong>${escolhida ? '<br><strong style="color:#047857">✔ Escolhida pelo cliente</strong>' : ''}${op.descricao ? `<br><small>${esc(op.descricao)}</small>` : ''}</td>
                <td>${esc(ents || 'Conforme escopo detalhado na proposta')}</td>
                <td><strong>${valStr}</strong></td>
              </tr>`;
              })
              .join('')}
          </tbody>
        </table>
        ${
          (sessao.historico || []).filter((h) => h.propostaId === p.id).length
            ? `<p style="margin:8px 0 2px"><strong>Ajustes feitos na reunião:</strong></p>
        <ul style="margin:0;padding-left:18px">${sessao.historico
          .filter((h) => h.propostaId === p.id)
          .map(
            (h) =>
              `<li>${new Date(h.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${esc(h.texto)}</li>`
          )
          .join('')}</ul>`
            : ''
        }
      </div>`);
    });
  }

  // 7. Metas 30/60/90 Dias, Próximos Passos & Observações Finais
  const m = sessao.metas || {};
  const d30 = m.dias30 ?? m.meta30d ?? '';
  const d60 = m.dias60 ?? m.meta60d ?? '';
  const d90 = m.dias90 ?? m.meta90d ?? '';
  const obs = sessao.observacoes || sessao.observacoesGerais || '';
  if (d30 || d60 || d90 || m.proximosPassos || obs) {
    push(`<h3 class="cl-h">5. METAS ESTRATÉGICAS (30 / 60 / 90 DIAS) & PRÓXIMOS PASSOS</h3>`, true);
    push(`<div class="blk">
      <table class="ct-table">
        <thead><tr><th style="width:33%">Primeiros 30 Dias (Estruturação)</th><th style="width:33%">60 Dias (Tração & Otimização)</th><th style="width:34%">90 Dias (Escala & Consolidação)</th></tr></thead>
        <tbody>
          <tr>
            <td style="white-space:pre-line">${esc(d30 || '—')}</td>
            <td style="white-space:pre-line">${esc(d60 || '—')}</td>
            <td style="white-space:pre-line">${esc(d90 || '—')}</td>
          </tr>
        </tbody>
      </table>
      ${m.proximosPassos ? `<p style="margin:8px 0 4px"><strong>Checklist de Próximos Passos & Pendências:</strong></p><p style="margin:0;white-space:pre-line">${esc(m.proximosPassos)}</p>` : ''}
      ${obs ? `<p style="margin:8px 0 4px"><strong>Observações Gerais da Reunião:</strong></p><p style="margin:0;white-space:pre-line">${esc(obs)}</p>` : ''}
      ${
        Object.values(sessao.notasSecoes || {}).some((x) => String(x || '').trim())
          ? `
        <p style="margin:8px 0 4px"><strong>Notas de Rodapé Registradas na Apresentação:</strong></p>
        <ul style="margin:0;padding-left:18px">${Object.entries(sessao.notasSecoes || {})
          .filter(([, v]) => String(v || '').trim())
          .map(([k, v]) => `<li><strong>${esc(k)}:</strong> ${esc(v)}</li>`)
          .join('')}</ul>
      `
          : ''
      }
    </div>`);
  }

  // 8. Bloco de Ciência / Assinatura da Ata
  push(`<div class="ct-end" style="margin-top:18px">
    <p class="ct-local">Relatório gerado em ${fmtDate(sessao.data)} — ${esc(e.cidade || 'Presidente Prudente')}/${esc(e.uf || 'SP')}.</p>
    <div class="ct-sigs">
      <div><i></i><b>${esc(sessao.clienteNome || 'Representante do Cliente')}</b><span>${esc(sessao.participantes || 'Cliente / Contratante')}</span><em>CIENTE DO ALINHAMENTO</em></div>
      <div><i></i><b>${esc(e.nomeFantasia || e.razaoSocial || 'Fizgo Digital')}</b><span>${esc(sessao.responsavelFizgo || e.representante || 'Responsável pela condução')}</span><em>RESPONSÁVEL TÉCNICO / CS</em></div>
    </div>
  </div>`);

  return blocks;
}

function shell(sessao, settings) {
  const e = settings.empresa || {};
  return `<section class="page contract onb-report branded-document" style="${documentStyle(settings,'apresentacoes')}">
    <header class="ct-head">${documentLogo(settings,{area:'apresentacoes',variant:'escuro',altura:34})}<div><b>${esc(sessao.numero)}</b><span>${esc(sessao.titulo || 'Relatório de Onboarding & Alinhamento')}</span></div></header>
    <div class="page-body">{{BODY}}</div>
    <footer class="ct-foot"><span>${esc(e.razaoSocial || 'Fizgo Digital')} · CNPJ ${esc(e.cnpj || '')}</span><span>Relatório de Onboarding & CS</span><span>Página {{PG}} de {{TOT}}</span></footer>
  </section>`;
}

export async function renderOnboardingReport(sessao, state) {
  await ensureFonts();
  const sh = shell(sessao, state.settings);
  const bodies = paginate(onboardingBlocks(sessao, state), () => sh.replace('{{BODY}}', ''));
  return bodies.map((b, i) =>
    sh
      .replace('{{PG}}', i + 1)
      .replace('{{TOT}}', bodies.length)
      .replace('{{BODY}}', () => b)
  );
}
