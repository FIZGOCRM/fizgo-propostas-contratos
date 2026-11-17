import { esc, fmtDate } from './util.js';
import { ICON } from './icons.js';
import { store } from './store.js';
import { modal, toast } from './ui.js';
import { intakeProgress, intakeStages, contactData, answerText } from './intake-data.js';
import { questionAttachmentsHTML } from './form-files.js';
import { syncEntry, mailLabel } from './intake-service.js';
import { renderIntakeReport, intakeCSV } from './render-intake-report.js';
import { exportPDF, printPages } from './pdf.js';

export function lifecycle(s) {
  const p = intakeProgress(s.entrada);
  return {
    complete: p.complete,
    reviewed: p.complete && Boolean(s.entrada?.revisadoEm),
    scheduled: p.complete && Boolean(s.onboardingAgendamento?.data),
    done: s.status === 'Concluído',
    progress: p,
  };
}
export function scheduleOnboarding(s, { data, responsavel = '', observacoes = '' }) {
  if (!intakeProgress(s.entrada).complete)
    throw Error('Conclua e envie o cadastro antes de agendar o onboarding.');
  if (!data || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(data) || isNaN(new Date(data)))
    throw Error('Escolha a data e o horário.');
  s.onboardingAgendamento = { data, responsavel, observacoes };
  return s.onboardingAgendamento;
}
const chip = (text, kind = '') => `<span class="intake-chip ${kind}">${esc(text)}</span>`;
const stagesHTML = (s) =>
  intakeStages(s.entrada)
    .map(
      (g) =>
        `<span class="intake-stage ${g.done ? 'is-done' : g.started ? 'is-started' : ''}" title="${esc(g.label)}"><i>${g.done ? ICON.check : ICON.layers}</i>${esc(g.label)}</span>`,
    )
    .join('');

export function renderIntakeDashboard(host, sessions, { onNew } = {}) {
  let search = '',
    filter = 'all',
    detail = false,
    busy = false,
    disposed = false;
  host.innerHTML = `<div class="intake-hub">
    <div id="intake-hub-overview"></div>
    <div class="intake-hub-toolbar"><label class="intake-search">${ICON.search}<input id="intake-hub-search" placeholder="Buscar cliente, CNPJ ou contato…" aria-label="Buscar formulários"></label><select class="in" id="intake-hub-filter" aria-label="Filtrar formulários"><option value="all">Todos os formulários</option><option value="pending">Não iniciados</option><option value="in-progress">Em preenchimento</option><option value="complete">Cadastros concluídos</option><option value="ready">Prontos para agendar</option><option value="scheduled">Onboardings agendados</option></select><div class="intake-view-switch"><button class="is-on" id="intake-view-summary">Visão geral</button><button id="intake-view-detail">Todas as respostas</button></div></div>
    <div class="intake-hub-actions"><button class="btn btn-sm" id="intake-hub-sync">${ICON.refresh} Atualizar respostas</button><button class="btn btn-sm" id="intake-hub-pdf">${ICON.download} Relatório geral PDF</button><button class="btn btn-sm" id="intake-hub-print">${ICON.printer} Imprimir</button><button class="btn btn-sm" id="intake-hub-csv">${ICON.file} Exportar planilha CSV</button><button class="btn btn-sm" id="intake-hub-email">${ICON.bell} Avisos internos</button><span class="small muted" id="intake-sync-status" role="status"></span></div>
    <div id="intake-hub-clients"></div></div>`;
  const filtered = () =>
    sessions.filter((s) => {
      const l = lifecycle(s),
        c = contactData(s);
      if (
        search &&
        !JSON.stringify([s.clienteNome, s.nomeCliente, c.empresa, c.responsavel, c.financeiro])
          .toLowerCase()
          .includes(search.toLowerCase())
      )
        return false;
      return (
        filter === 'all' ||
        (filter === 'pending' && !l.complete && !l.progress.count) ||
        (filter === 'in-progress' && !l.complete && l.progress.count > 0) ||
        (filter === 'complete' && l.complete) ||
        (filter === 'ready' && l.complete && !l.scheduled) ||
        (filter === 'scheduled' && l.scheduled)
      );
    });
  function paintOverview() {
    const ls = sessions.map(lifecycle),
      n = sessions.length,
      complete = ls.filter((l) => l.complete).length,
      reviewed = ls.filter((l) => l.reviewed).length,
      scheduled = ls.filter((l) => l.scheduled).length;
    const avg = n ? Math.round(ls.reduce((sum, l) => sum + l.progress.percent, 0) / n) : 0;
    host.querySelector('#intake-hub-overview').innerHTML =
      `<section class="intake-command-center"><div><span class="intake-eyebrow">CLIENT SUCCESS / VISÃO CONSOLIDADA</span><h2>Todo começo,<br><em>bem organizado.</em></h2><p>Cadastros, contatos e próximos passos em um só painel.</p><div class="intake-command-meta">${ICON.refresh} Atualização automática a cada 20 segundos</div></div><div class="intake-command-right"><div class="intake-ring" role="img" aria-label="${avg}% de preenchimento médio"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" class="ring-track"/><circle cx="60" cy="60" r="50" pathLength="100" stroke-dasharray="${avg} 100" class="ring-fill"/></svg><div><strong>${avg}%</strong><small>preenchimento médio</small></div></div><div class="intake-summary-numbers"><span><strong>${n}</strong>formulários</span><span><strong>${complete}</strong>concluídos</span><span><strong>${complete - scheduled}</strong>para agendar</span></div></div></section>
    <div class="intake-pipeline">${[
      ['Cadastros concluídos', complete, ICON.check],
      ['Cadastros conferidos', reviewed, ICON.eye],
      ['Onboardings agendados', scheduled, ICON.clock],
      ['Reuniões concluídas', ls.filter((l) => l.done).length, ICON.target],
    ]
      .map(
        ([label, count, svg], i) =>
          `<div class="intake-pipeline-item ${count ? 'is-done' : ''}"><span>${svg}</span><div><small>0${i + 1} / ${label}</small><strong>${count}<em> / ${n}</em></strong></div></div>`,
      )
      .join('')}</div>`;
  }
  function paintClients() {
    const list = filtered();
    host.querySelector('#intake-hub-clients').innerHTML =
      `<div class="intake-result-caption"><strong>${list.length} formulário(s)</strong><span>${detail ? 'Respostas agrupadas por cliente · nenhuma ficha precisa ser aberta separadamente' : 'Progresso de cada etapa e contatos principais'}</span></div>${
        list.length
          ? list
              .map((s) => {
                const e = s.entrada || {},
                  p = intakeProgress(e),
                  c = contactData(s),
                  l = lifecycle(s);
                const name = s.clienteNome || s.nomeCliente || c.empresa.nomeFantasia || 'Cliente';
                return `<article class="intake-client ${l.complete ? 'is-complete' : ''}"><div class="intake-client-top"><div class="intake-client-name"><span class="intake-client-avatar">${esc(name.slice(0, 2).toUpperCase())}</span><div><h3>${esc(name)}</h3><span>${esc(c.empresa.cnpj || 'CNPJ ainda não informado')} · ${c.empresa.fundacao ? 'Fundação ' + fmtDate(c.empresa.fundacao) : 'Ficha cadastral'}</span></div></div><div>${chip(l.complete ? 'Cadastro concluído' : p.count ? 'Em preenchimento' : 'Aguardando preenchimento', l.complete ? 'is-green' : p.count ? 'is-amber' : '')}${l.scheduled ? chip('Onboarding agendado', 'is-green') : ''}</div></div>
      <div class="intake-client-progress"><progress value="${p.percent}" max="100" aria-label="Progresso de ${esc(name)}"></progress><strong>${p.percent}%</strong><small>${p.count}/${p.total} etapas respondidas</small></div>
      <div class="intake-stages">${stagesHTML(s)}</div>
      <div class="intake-contact-grid"><div><span>${ICON.users} RESPONSÁVEL</span><strong>${esc(c.responsavel.nome || 'A preencher')}</strong><small>${esc(c.responsavel.telefone || 'WhatsApp pendente')}</small><small>${esc(c.responsavel.email || '')}</small></div><div><span>${ICON.wallet} FINANCEIRO</span><strong>${esc(c.financeiro.nome || 'A preencher')}</strong><small>${esc(c.financeiro.telefone || 'WhatsApp pendente')}</small><small>${esc(c.financeiro.email || '')}</small></div><div><span>${ICON.clock} PRÓXIMO PASSO</span><strong>${l.scheduled ? esc(s.onboardingAgendamento.data.replace('T', ' às ')) : l.complete ? 'Agendar onboarding' : 'Concluir cadastro'}</strong><small>${l.scheduled ? esc(s.onboardingAgendamento.responsavel || 'Responsável a definir') : l.complete ? 'Cadastro disponível para a equipe' : 'Aguardando informações do cliente'}</small><small class="intake-mail-state ${e.notificacao?.state === 'sent' ? 'is-green' : ''}">${ICON.mail} ${esc(mailLabel(e.notificacao?.state))}</small></div></div>
      ${detail ? `<div class="intake-all-answers">${p.questions.map((q) => `<section><h4>${esc(q.label)}</h4><p>${esc(answerText(q, e.respostas?.[q.id]) || 'Ainda não respondido')}</p>${questionAttachmentsHTML(q, e.respostas?.[q.id])}</section>`).join('')}${c.proprietarios.length ? '<small>Datas de nascimento e dados cadastrais são de uso interno.</small>' : ''}</div>` : ''}
      <footer><span class="small muted">${e.recebidoEm ? 'Recebido em ' + new Date(e.recebidoEm * 1000).toLocaleString('pt-BR') : e.concluidoEm ? 'Preenchido pela equipe' : e.atualizadoEm ? 'Rascunho atualizado ' + new Date(e.atualizadoEm * 1000).toLocaleString('pt-BR') : 'Sem envio confirmado'}</span><div><a class="btn btn-sm" href="#/entrada/${esc(s.id)}">${ICON.pen} Abrir ficha</a><button class="btn btn-sm" data-review-entry="${esc(s.id)}" ${!l.complete ? 'disabled' : ''}>${l.reviewed ? ICON.check : ICON.eye} ${l.reviewed ? 'Conferido' : 'Conferir cadastro'}</button><button class="btn btn-go btn-sm" data-schedule-entry="${esc(s.id)}" ${!l.complete ? 'disabled title="Conclua o cadastro antes de agendar"' : ''}>${ICON.clock} ${l.scheduled ? 'Editar agendamento' : 'Agendar onboarding'}</button><a class="btn btn-sm" href="#/onboarding/${esc(s.id)}">${ICON.play} Onboarding</a></div></footer></article>`;
              })
              .join('')
          : `<div class="card entrada-empty"><h3>${sessions.length ? 'Nenhum formulário neste filtro.' : 'Vamos conhecer seu próximo cliente?'}</h3><p>${sessions.length ? 'Ajuste a busca para ver outros cadastros.' : 'Crie uma ficha com dados da empresa, financeiro, responsável e proprietários.'}</p>${!sessions.length ? '<button class="btn btn-go" id="intake-first">Criar primeiro formulário</button>' : ''}</div>`
      }`;
    host.querySelector('#intake-first')?.addEventListener('click', onNew);
    host.querySelectorAll('[data-review-entry]').forEach(
      (el) =>
        (el.onclick = () => {
          const s = sessions.find((s) => s.id === el.dataset.reviewEntry);
          if (!lifecycle(s).complete) return;
          s.entrada.revisadoEm ||= new Date().toISOString();
          store.upsert('onboardings', s);
          paint();
        }),
    );
    host
      .querySelectorAll('[data-schedule-entry]')
      .forEach(
        (el) =>
          (el.onclick = () =>
            openSchedule(sessions.find((s) => s.id === el.dataset.scheduleEntry))),
      );
  }
  function paint() {
    if (disposed || !host.isConnected) return;
    paintOverview();
    paintClients();
  }
  function openSchedule(s) {
    if (!lifecycle(s).complete) {
      toast('Conclua o cadastro para agendar.', 'warn');
      return;
    }
    const previous = s.onboardingAgendamento || {};
    const m = modal(
      'Agendar onboarding · ' + esc(s.clienteNome || s.nomeCliente),
      `<p>O cadastro está concluído. Escolha o horário da reunião de refinamento.</p><div class="fgrid"><label class="field c6"><span class="lbl">Data e horário</span><input class="in" type="datetime-local" id="schedule-date" value="${esc(previous.data || '')}"></label><label class="field c6"><span class="lbl">Condução</span><input class="in" id="schedule-owner" value="${esc(previous.responsavel || s.responsavelFizgo || '')}"></label><label class="field c12"><span class="lbl">Observações / link da reunião</span><textarea class="in" id="schedule-note">${esc(previous.observacoes || '')}</textarea></label><p id="schedule-error" role="alert"></p></div>`,
      '<button class="btn" data-close>Cancelar</button><button class="btn btn-go" id="schedule-save">Salvar agendamento</button>',
    );
    m.el.querySelector('#schedule-save').onclick = () => {
      try {
        scheduleOnboarding(s, {
          data: m.el.querySelector('#schedule-date').value,
          responsavel: m.el.querySelector('#schedule-owner').value,
          observacoes: m.el.querySelector('#schedule-note').value,
        });
        store.upsert('onboardings', s);
        m.close();
        paint();
        toast('Onboarding agendado no sistema.');
      } catch (e) {
        m.el.querySelector('#schedule-error').textContent = e.message;
      }
    };
  }
  async function refresh(silent = false) {
    if (busy || disposed) return;
    busy = true;
    const status = host.querySelector('#intake-sync-status');
    if (!silent) status.textContent = 'Buscando respostas…';
    const targets = sessions.filter(
        (s) => (s.entrada?.token && s.entrada?.secret) || s.entrada?.notificacao?.id,
      ),
      results = [];
    for (let i = 0; i < targets.length; i += 4) {
      const batch = await Promise.allSettled(
        targets.slice(i, i + 4).map((s) => syncEntry(s).then(() => store.upsert('onboardings', s))),
      );
      results.push(...batch);
      if (disposed) return;
    }
    busy = false;
    if (disposed || !host.isConnected) return;
    const failed = results.filter((r) => r.status === 'rejected').length;
    status.textContent = failed
      ? `${failed} formulário(s) sem sincronização. Os dados locais continuam disponíveis.`
      : targets.length
        ? 'Atualizado agora'
        : 'Dados locais atualizados';
    paint();
  }
  async function report(print = false) {
    const list = filtered();
    if (!list.length) {
      toast('Nenhum formulário para exportar.', 'warn');
      return;
    }
    const pages = await renderIntakeReport(list, store.state.settings, { detail: true });
    if (print) printPages(pages);
    else await exportPDF(pages, 'RELATORIO GERAL - ENTRADA DE CLIENTES');
  }
  async function notifications() {
    let status;
    try {
      const r = await fetch('/api/briefings/status');
      if (r.ok) status = await r.json();
    } catch {}
    const settings = (store.state.settings.onboardingEntrada ||= {
      notifyEmail: 'suporte@fizgodigital.com.br',
    });
    const m = modal(
      'Avisos internos de conclusão',
      `<p>Ao concluir o cadastro, o sistema registra um aviso para a equipe. O cadastro é salvo mesmo se o e-mail não puder ser enviado.</p><label class="field"><span class="lbl">E-mail interno de destino</span><input class="in" type="email" id="intake-notify-email" value="${esc(settings.notifyEmail || '')}" placeholder="equipe@suaagencia.com.br"></label><p class="note ${status?.emailReady ? 'info' : ''}">${status?.emailReady ? 'Envio por ' + esc(status.provider === 'resend' ? 'Resend' : 'SMTP') + ' configurado.' : 'O envio ainda não está ativo. Configure o Resend em E-mails e automações; os avisos são preservados na fila.'}</p><p><a class="btn btn-sm" href="#/emails">Configurar Resend e fluxo de e-mails</a></p><p class="small muted">A configuração é aplicada a novos formulários. Para links já enviados, gere uma nova versão da ficha com o destinatário correto.</p>`,
      '<button class="btn" data-close>Fechar</button><button class="btn btn-go" id="notify-save">Salvar destino</button>',
    );
    m.el.querySelector('#notify-save').onclick = () => {
      const input = m.el.querySelector('#intake-notify-email');
      if (!input.reportValidity()) return;
      settings.notifyEmail = input.value.trim();
      sessions
        .filter((s) => !s.entrada?.token)
        .forEach((s) => (s.entrada.notifyEmail = settings.notifyEmail));
      store.save();
      m.close();
      toast('Destino dos avisos salvo.');
    };
  }
  host.querySelector('#intake-hub-search').oninput = (e) => {
    search = e.target.value;
    paintClients();
  };
  host.querySelector('#intake-hub-filter').onchange = (e) => {
    filter = e.target.value;
    paintClients();
  };
  for (const [id, value] of [
    ['intake-view-summary', false],
    ['intake-view-detail', true],
  ])
    host.querySelector('#' + id).onclick = () => {
      detail = value;
      host.querySelector('#intake-view-summary').classList.toggle('is-on', !detail);
      host.querySelector('#intake-view-detail').classList.toggle('is-on', detail);
      paintClients();
    };
  host.querySelector('#intake-hub-sync').onclick = () => refresh();
  host.querySelector('#intake-hub-pdf').onclick = () =>
    report().catch(() => toast('Não foi possível gerar o relatório.', 'err'));
  host.querySelector('#intake-hub-print').onclick = () =>
    report(true).catch(() => toast('Não foi possível preparar a impressão.', 'err'));
  host.querySelector('#intake-hub-email').onclick = notifications;
  host.querySelector('#intake-hub-csv').onclick = () => {
    const blob = new Blob([intakeCSV(filtered())], { type: 'text/csv;charset=utf-8;' }),
      url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = 'entrada-clientes.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  paint();
  refresh(true);
  const timer = setInterval(() => {
    if (host.isConnected) refresh(true);
  }, 20000);
  return () => {
    disposed = true;
    clearInterval(timer);
  };
}
