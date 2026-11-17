import { esc, today, fmtDate } from './util.js';
import { answerText, intakeProgress, contactData } from './intake-data.js';
import { documentLogo } from './logo.js';
import { paginate, ensureFonts } from './paginate.js';

export function intakeReportBlocks(sessions, { detail = true } = {}) {
  const blocks = [],
    push = (html, keep = false) => blocks.push({ html, keep });
  const complete = sessions.filter((s) => intakeProgress(s.entrada).complete).length;
  push(
    `<div class="ct-title"><h1>RELATÓRIO GERAL · ENTRADA DE CLIENTES</h1><span>${fmtDate(today())} · ${sessions.length} formulário(s) · ${complete} concluído(s)</span></div>`,
    true
  );
  for (const s of sessions) {
    const e = s.entrada || {},
      p = intakeProgress(e),
      c = contactData(s);
    push(
      `<h3 class="cl-h">${esc(s.clienteNome || s.nomeCliente || 'Cliente')} · ${p.complete ? 'CONCLUÍDO' : p.percent + '% PREENCHIDO'}</h3>`,
      true
    );
    const info = [
      ['CNPJ', c.empresa.cnpj],
      ['Responsável', c.responsavel.nome],
      ['Contato do responsável', c.responsavel.telefone],
      ['Financeiro', c.financeiro.nome],
      ['Contato financeiro', c.financeiro.telefone],
      ['Revisão cadastral', e.revisadoEm ? 'Conferido' : 'Pendente'],
      ['Onboarding agendado', s.onboardingAgendamento?.data?.replace('T', ' ') || 'Não agendado'],
    ];
    for (const [label, value] of info)
      push(
        `<p style="margin:3px 0;font-size:10pt"><strong>${label}:</strong> ${esc(value || '—')}</p>`
      );
    if (detail)
      for (const q of p.questions) {
        push(`<h4 style="margin:12px 0 5px">${esc(q.label)}</h4>`, true);
        const text = answerText(q, e.respostas?.[q.id]) || 'Não respondido';
        // Blocos curtos permitem paginação inclusive de respostas longas e vários sócios.
        for (const line of text.split('\n')) {
          const chunks = line.match(/[\s\S]{1,350}(?:\s|$)|[\s\S]{1,350}/g) || [''];
          for (const chunk of chunks)
            push(
              `<p style="font-size:10pt;line-height:1.5;margin:2px 0;overflow-wrap:anywhere">${esc(chunk)}</p>`
            );
        }
      }
    push('<hr style="border:0;border-top:1px solid #D4DDD7;margin:16px 0">');
  }
  return blocks;
}
export async function renderIntakeReport(sessions, settings, options) {
  await ensureFonts();
  const shell = `<section class="page contract onb-report"><header class="ct-head">${documentLogo(settings,{area:'formularios',variant:'escuro',altura:30})}<div><b>ENTRADA DE CLIENTES</b><span>Cadastro e andamento dos formulários</span></div></header><div class="page-body">{{BODY}}</div><footer class="ct-foot"><span>${esc(settings.empresa?.nomeFantasia || 'Sua empresa')}</span><span>Relatório interno · ${fmtDate(today())}</span><span>{{PG}} / {{TOT}}</span></footer></section>`;
  const pages = paginate(intakeReportBlocks(sessions, options), () =>
    shell.replace('{{BODY}}', '')
  );
  return pages.map((body, i) =>
    shell
      .replace('{{PG}}', i + 1)
      .replace('{{TOT}}', pages.length)
      .replace('{{BODY}}', () => body)
  );
}
export function intakeCSV(sessions) {
  const rows = [
    [
      'Cliente',
      'CNPJ',
      'Fundação',
      'Responsável',
      'WhatsApp responsável',
      'E-mail responsável',
      'Financeiro',
      'WhatsApp financeiro',
      'E-mail financeiro',
      'Proprietários',
      'Progresso',
      'Cadastro concluído',
      'Revisado',
      'Onboarding',
    ],
  ];
  sessions.forEach((s) => {
    const c = contactData(s),
      p = intakeProgress(s.entrada);
    rows.push([
      s.clienteNome || s.nomeCliente,
      c.empresa.cnpj,
      c.empresa.fundacao,
      c.responsavel.nome,
      c.responsavel.telefone,
      c.responsavel.email,
      c.financeiro.nome,
      c.financeiro.telefone,
      c.financeiro.email,
      c.proprietarios
        .map((p) => `${p.nome || ''} (${p.nascimento || 'nascimento não informado'})`)
        .join(' | '),
      p.percent + '%',
      p.complete ? 'Sim' : 'Não',
      s.entrada?.revisadoEm ? 'Sim' : 'Não',
      s.onboardingAgendamento?.data,
    ]);
  });
  const cell = (v) => {
    let text = String(v ?? '');
    if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  return '\ufeff' + rows.map((row) => row.map(cell).join(';')).join('\r\n');
}
