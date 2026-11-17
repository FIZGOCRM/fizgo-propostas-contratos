import { store } from '../store.js';
import { ICON } from '../icons.js';
import { esc, brl, fmtDate, today, toast, slug, download } from '../util.js';
import { bind, modal, confirmDialog } from '../ui.js';
import {
  newReceipt,
  issueReceipt,
  cancelReceipt,
  duplicateReceipt,
  PAYMENT_METHODS,
} from '../receipts.js';
import { renderRecibo } from '../render-recibo.js';
import { exportPDF, printPages } from '../pdf.js';

const statusHTML = (r) =>
  `<span class="chip ${r.status === 'Emitido' ? 's-assinado' : r.status === 'Cancelado' ? 's-recusada' : 's-rascunho'}">${esc(r.status)}</span>`;
let resizeObserver;
export function unmount() {
  resizeObserver?.disconnect();
}
export function render(main, id) {
  store.state.recibos ||= [];
  if (id) {
    const r = store.find('recibos', id);
    if (!r) {
      main.innerHTML =
        '<div class="empty">Recibo não encontrado. <a href="#/recibos">Voltar aos recibos</a></div>';
      return;
    }
    editor(main, r);
    return;
  }
  let search = '',
    status = 'Todos';
  const start = () => {
    const r = newReceipt(store.state);
    store.upsert('recibos', r);
    location.hash = `#/recibo/${r.id}`;
  };
  main.innerHTML = `<div class="top"><div><h1>Recibos</h1><p>Registre recebimentos, acompanhe o histórico e emita documentos com a sua marca.</p></div><div class="actions"><a class="btn" href="#/config/personalizacao">${ICON.settings} Personalizar</a><button class="btn btn-go" id="receipt-new">${ICON.plus} Novo recibo</button></div></div><div class="kpis" id="receipt-kpis"></div><div class="toolbar"><input class="in" id="receipt-search" placeholder="Buscar por cliente, número ou referência" aria-label="Buscar recibos"><select class="in" id="receipt-status" aria-label="Filtrar status">${['Todos', 'Rascunho', 'Emitido', 'Cancelado'].map((v) => `<option>${v}</option>`).join('')}</select><button class="btn" id="receipt-csv">${ICON.download} Exportar relatório CSV</button></div><div class="card" id="receipt-list"></div>`;
  const rows = () =>
    store.state.recibos.filter(
      (r) =>
        (status === 'Todos' || r.status === status) &&
        [r.numero, r.pagador?.nome, r.referencia]
          .join(' ')
          .toLocaleLowerCase('pt-BR')
          .includes(search),
    );
  const paint = () => {
    const list = rows(),
      all = store.state.recibos,
      issued = all.filter((r) => r.status === 'Emitido');
    main.querySelector('#receipt-kpis').innerHTML =
      `<div class="kpi"><span class="k-lbl">Recebimentos registrados</span><b class="k-val">${brl(issued.reduce((n, r) => n + Number(r.valor || 0), 0))}</b><span class="k-sub">Somente recibos emitidos</span></div><div class="kpi"><span class="k-lbl">Emitidos</span><b class="k-val">${issued.length}</b></div><div class="kpi"><span class="k-lbl">Rascunhos</span><b class="k-val">${all.filter((r) => r.status === 'Rascunho').length}</b></div><div class="kpi"><span class="k-lbl">Cancelados</span><b class="k-val">${all.filter((r) => r.status === 'Cancelado').length}</b></div>`;
    main.querySelector('#receipt-list').innerHTML = list.length
      ? `<div class="table-scroll"><table class="tbl"><thead><tr><th>Recibo</th><th>Pagador e referência</th><th>Pagamento</th><th>Valor</th><th>Status</th><th></th></tr></thead><tbody>${list.map((r) => `<tr><td><a href="#/recibo/${esc(r.id)}"><b>${esc(r.numero)}</b></a></td><td><b>${esc(r.pagador?.nome || 'Pagador a definir')}</b><div class="small muted">${esc(r.referencia)}</div></td><td>${fmtDate(r.dataPagamento)}<div class="small muted">${esc(r.formaPagamento)}</div></td><td><b>${brl(r.valor)}</b></td><td>${statusHTML(r)}</td><td><a class="btn btn-sm" href="#/recibo/${esc(r.id)}">Abrir ${ICON.arrow}</a></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="empty"><h3>Nenhum recibo nesta seleção.</h3><p>Crie um recibo ou abra um contrato para preparar o recebimento.</p></div>';
  };
  main.querySelector('#receipt-new').onclick = start;
  main.querySelector('#receipt-search').oninput = (e) => {
    search = e.target.value.toLocaleLowerCase('pt-BR');
    paint();
  };
  main.querySelector('#receipt-status').onchange = (e) => {
    status = e.target.value;
    paint();
  };
  main.querySelector('#receipt-csv').onclick = () => {
    const cell = (value) =>
      '"' +
      String(value ?? '')
        .replace(/^[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const lines = [
      [
        'Número',
        'Status',
        'Pagador',
        'CPF/CNPJ',
        'Referência',
        'Data do pagamento',
        'Forma',
        'Valor',
      ],
      ...rows().map((r) => [
        r.numero,
        r.status,
        r.pagador?.nome,
        r.pagador?.documento,
        r.referencia,
        r.dataPagamento,
        r.formaPagamento,
        Number(r.valor || 0)
          .toFixed(2)
          .replace('.', ','),
      ]),
    ];
    download(
      `recibos-${today()}.csv`,
      '\uFEFF' + lines.map((row) => row.map(cell).join(';')).join('\r\n'),
      'text/csv;charset=utf-8',
    );
  };
  paint();
}
function editor(main, r) {
  resizeObserver?.disconnect();
  const st = store.state,
    draft = r.status === 'Rascunho',
    disabled = draft ? '' : 'disabled';
  let revision = 0;
  const control = (label, key, type = 'text', extra = '') =>
    `<label class="field c6"><span>${label}</span><input class="in" type="${type}" data-bind="${key}" ${type === 'number' ? 'data-type="num" min="0.01" step="0.01"' : ''} ${extra} ${disabled}></label>`;
  main.innerHTML = `<div class="top"><div><a class="crumb" href="#/recibos">${ICON.back} Recibos</a><h1>${esc(r.numero)}</h1><p>${statusHTML(r)} · ${draft ? 'Preencha e confirme o recebimento para emitir.' : 'Documento preservado com os dados da emissão.'}</p></div><div class="actions"><button class="btn" data-receipt="duplicate">${ICON.copy} Duplicar</button>${draft ? '<button class="btn btn-danger" data-receipt="delete">Excluir rascunho</button>' : r.status === 'Emitido' ? '<button class="btn btn-danger" data-receipt="cancel">Cancelar recibo</button>' : ''}<button class="btn" data-receipt="print">${ICON.printer} Imprimir</button><button class="btn btn-go" data-receipt="pdf">${ICON.download} Baixar PDF</button></div></div><div class="receipt-editor"><section class="receipt-edit-fields"><div class="card"><div class="card-h"><h3>Pagador e vínculo</h3></div><div class="fgrid"><label class="field c12"><span>Cliente cadastrado</span><select class="in" id="receipt-client" ${disabled}><option value="">Preencher manualmente</option>${st.clientes.map((c) => `<option value="${esc(c.id)}" ${r.clienteId === c.id ? 'selected' : ''}>${esc(c.nomeFantasia || c.nome)}</option>`).join('')}</select></label><label class="field c12"><span>Contrato relacionado (opcional)</span><select class="in" id="receipt-contract" ${disabled}><option value="">Sem vínculo com contrato</option>${st.contratos
    .filter((c) => !c.colaboradorId && (!r.clienteId || c.clienteId === r.clienteId))
    .map(
      (c) =>
        `<option value="${esc(c.id)}" ${r.contratoId === c.id ? 'selected' : ''}>${esc(c.numero)} · ${esc(c.opcao?.nome || 'Contrato')}</option>`,
    )
    .join(
      '',
    )}</select></label>${control('Nome / razão social', 'pagador.nome')}${control('CPF / CNPJ', 'pagador.documento')}${control('E-mail', 'pagador.email', 'email')}${control('WhatsApp', 'pagador.whatsapp')}</div></div><div class="card"><div class="card-h"><h3>Pagamento recebido</h3></div><div class="fgrid">${control('Valor recebido (R$)', 'valor', 'number')}${control('Data do pagamento', 'dataPagamento', 'date', `max="${today()}"`)}<label class="field c6"><span>Forma de pagamento</span><select class="in" data-bind="formaPagamento" ${disabled}>${PAYMENT_METHODS.map((v) => `<option>${v}</option>`).join('')}</select></label>${control('Local do pagamento', 'localPagamento')}${control('Competência / parcela (opcional)', 'competencia')}${control('Identificador / transação (opcional)', 'identificadorPagamento')}<label class="field c12"><span>Referente a</span><textarea class="in" rows="3" maxlength="3000" data-bind="referencia" ${disabled}></textarea></label><label class="field c12"><span>Observações</span><textarea class="in" rows="3" maxlength="3000" data-bind="observacoes" ${disabled}></textarea></label></div></div><div class="card"><div class="card-h"><h3>Emissão</h3></div>${draft ? `<p class="small muted">O vínculo com um contrato sugere os dados. A emissão registra somente o valor recebido neste documento.</p><label class="receipt-confirm"><input type="checkbox" id="receipt-confirm"> Confirmo que este valor foi efetivamente recebido.</label><p id="receipt-errors" role="alert"></p><button class="btn btn-go" id="receipt-issue">${ICON.check} Emitir recibo</button><p class="small muted">Inclui espaço para assinatura do recebedor. <a href="#/config/personalizacao">Personalizar marca e modelo</a>.</p>` : `<p>Emitido em ${fmtDate(r.emitidoEm?.slice(0, 10))}.</p>${r.status === 'Cancelado' ? `<div class="note warn"><b>Cancelado:</b> ${esc(r.motivoCancelamento)}</div>` : ''}<p class="small muted">Para corrigir, cancele e emita outro recibo. O histórico e a numeração ficam preservados.</p>`}</div></section><aside class="receipt-preview"><div class="receipt-preview-bar"><b>Prévia do documento</b><span>${draft ? 'Rascunho' : esc(r.status)}</span></div><div id="receipt-preview" class="fz-doc"></div></aside></div>`;
  const scale = () => {
    const host = main.querySelector('#receipt-preview');
    if (host)
      host
        .querySelectorAll('.page')
        .forEach(
          (page) =>
            (page.style.zoom = Math.min(1, Math.max(0.25, ((host.clientWidth || 814) - 20) / 794))),
        );
  };
  const preview = async () => {
    const n = ++revision;
    const next = await renderRecibo(r, st);
    if (n !== revision || !main.isConnected) return;
    main.querySelector('#receipt-preview').innerHTML = next.join('');
    scale();
  };
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(scale);
    resizeObserver.observe(main.querySelector('#receipt-preview'));
  }
  const save = () => {
    r.atualizadoEm = new Date().toISOString();
    store.upsert('recibos', r);
    preview().catch(() => toast('Não foi possível atualizar a prévia.', 'err'));
  };
  if (draft) {
    bind(main, r, save);
    main.querySelector('#receipt-client').onchange = (e) => {
      const c = st.clientes.find((x) => x.id === e.target.value);
      r.clienteId = e.target.value;
      r.contratoId = '';
      if (c)
        r.pagador = {
          nome: c.nome || c.nomeFantasia || '',
          documento: c.documento || '',
          email: c.email || '',
          whatsapp: c.whatsapp || '',
        };
      save();
      editor(main, r);
    };
    main.querySelector('#receipt-contract').onchange = (e) => {
      r.contratoId = e.target.value;
      if (e.target.value) {
        const fresh = newReceipt(st, { contratoId: e.target.value });
        for (const key of ['clienteId', 'pagador', 'valor', 'referencia']) r[key] = fresh[key];
      }
      save();
      editor(main, r);
    };
    main.querySelector('#receipt-issue').onclick = () => {
      try {
        issueReceipt(r, st.settings, main.querySelector('#receipt-confirm').checked);
        store.upsert('recibos', r);
        editor(main, r);
        toast('Recibo emitido e registrado.');
      } catch (error) {
        main.querySelector('#receipt-errors').textContent = error.message;
      }
    };
  }
  const filename = () => `RECIBO ${r.numero} ${slug(r.pagador?.nome || 'pagador').toUpperCase()}`;
  main.querySelector('[data-receipt="pdf"]').onclick = async () =>
    exportPDF(await renderRecibo(r, st), filename());
  main.querySelector('[data-receipt="print"]').onclick = async () =>
    printPages(await renderRecibo(r, st));
  main.querySelector('[data-receipt="duplicate"]').onclick = () => {
    const copy = duplicateReceipt(r, st);
    store.upsert('recibos', copy);
    location.hash = `#/recibo/${copy.id}`;
  };
  main.querySelector('[data-receipt="delete"]')?.addEventListener('click', async () => {
    if (await confirmDialog('Excluir este rascunho de recibo?', { ok: 'Excluir', danger: true })) {
      store.remove('recibos', r.id);
      location.hash = '#/recibos';
    }
  });
  main.querySelector('[data-receipt="cancel"]')?.addEventListener('click', () => {
    const m = modal({
      title: 'Cancelar recibo',
      body: '<p>O recibo continuará no histórico como cancelado. Esta ação não registra estorno bancário.</p><label class="field"><span>Motivo</span><textarea class="in" id="receipt-cancel-reason" maxlength="2000" rows="3"></textarea></label><p id="receipt-cancel-error" role="alert"></p>',
      footer:
        '<button class="btn" data-close>Voltar</button><button class="btn btn-danger" data-ok>Cancelar recibo</button>',
    });
    m.el.querySelector('[data-ok]').onclick = () => {
      try {
        cancelReceipt(r, m.el.querySelector('#receipt-cancel-reason').value);
        store.upsert('recibos', r);
        m.close();
        editor(main, r);
        toast('Recibo cancelado.');
      } catch (error) {
        m.el.querySelector('#receipt-cancel-error').textContent = error.message;
      }
    };
  });
  preview().catch(() => toast('Não foi possível preparar o recibo.', 'err'));
}
