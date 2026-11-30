// Editor de contrato: dados herdados da proposta, condições, cláusulas e assinatura.
import { applyContractPack, contractIsLocked } from '../contract-clauses.js';
import { PADRAO_COMISSAO_CLIENTE, isContratoEquipe } from '../contract-defaults.js';
import { contractIssues } from '../contract-checks.js';
import { renderAuthorizationTab } from '../contract-authorization.js';
import { store } from '../store.js';
import { newReceipt } from '../receipts.js';
import { ICON } from '../icons.js';
import {
  esc,
  brl,
  brlShort,
  pct,
  uid,
  clone,
  debounce,
  fmtDate,
  addMonths,
  toast,
  slug,
  num,
  round2,
  today,
  fileToDataURL,
  waLink,
} from '../util.js';
import { bind, field, inp, money, numIn, sw, statusChip, confirmDialog, modal } from '../ui.js';
import { calcOpcao } from '../calc.js';
import { renderContrato, camposFaltando, numerarClausulas } from '../render-contrato.js';
import { exportPDF, printPages } from '../pdf.js';
import {
  aplicarCondicoes,
  trocarModelo,
  mensagemContrato,
  converterTextoEmClausulas,
  novoOnboarding,
  todosItensTabelas,
  criarItemDaTabela,
  statusItemNaTabela,
  salvarItemNaTabela,
  salvarPlanoNaTabela,
  opcaoDoPlano,
  revisarContratoRascunho,
  atualizarContratoEquipe,
  parteDoColaborador,
  salvarParteNoColaborador,
  funcaoDoColaborador,
} from '../flow.js';
import {
  autentiqueAtivo,
  signatariosAutentique,
  enviarContrato,
  atualizarStatus,
  cancelarEnvio,
  linkPainel,
} from '../autentique.js';
import { clienteForm, wireClienteForm } from './clientes.js';

const TABS = [
  ['contratante', 'Contratante'],
  ['plano', 'Plano & valores'],
  ['condicoes', 'Condições'],
  ['clausulas', 'Cláusulas'],
  ['autorizacoes', 'Imagem & voz'],
  ['assinatura', 'Assinatura'],
];
// Contrato da equipe: sem plano comercial, kickoff, fidelidade nem autorização de imagem de cliente.
const TABS_EQUIPE = [
  ['contratante', 'Prestador'],
  ['valores', 'Valores e escopo'],
  ['clausulas', 'Cláusulas'],
  ['assinatura', 'Assinatura'],
];

let cleanup = null;
export function unmount() {
  cleanup && cleanup();
  cleanup = null;
}

export function render(main, id) {
  const ct = store.find('contratos', id);
  if (!ct) {
    main.innerHTML = `<div class="empty"><h3>Contrato não encontrado</h3><a class="btn" href="#/contratos">Voltar</a></div>`;
    return;
  }
  const st = store.state;
  if (contractIsLocked(ct) && !ct.documentoCongeladoEm) {
    ct.documentoCongeladoEm = ct.assinadoEm || ct.enviadoEm || new Date().toISOString();
    store.upsert('contratos', ct);
  }
  const equipe = isContratoEquipe(ct);
  const ABAS = equipe ? TABS_EQUIPE : TABS;
  const listaUrl = equipe ? '#/contratos-equipe' : '#/contratos';
  let tab = 'contratante';
  let zoom = null;
  let pages = [];
  const openCl = new Set();

  main.innerHTML = `
  <div class="editor">
    <div class="ed-left">
      <div class="ed-head">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <a class="crumb" href="${listaUrl}" style="margin:0">${ICON.back} ${equipe ? 'Contratos da equipe' : 'Contratos de clientes'}</a>
          <div style="display:flex;gap:6px">
            ${equipe ? (ct.colaboradorId ? `<a class="btn btn-sm" href="#/colaboradores">${ICON.users} Cadastro</a>` : '') : `<button class="btn btn-sm" data-act="go-onb" title="Abrir ou iniciar Onboarding / Alinhamento">${ICON.play} Onboarding</button>
            <button class="btn btn-sm" data-act="new-receipt">${ICON.wallet} Recibo</button>`}
            <button class="btn btn-sm btn-ghost btn-danger" data-act="excluir" title="Excluir este contrato">${ICON.trash} Excluir</button>
          </div>
        </div>
        <div class="ed-title"><h1 class="mono">${esc(ct.numero)}</h1><span id="st-chip"></span></div>
        <div class="small muted">${ct.propostaNumero ? `Gerado da proposta <a href="#/proposta/${ct.propostaId}">${esc(ct.propostaNumero)}</a>` : ''}</div>
        <div class="tabs" id="tabs">${ABAS.map(([k, l], i) => `<button data-tab="${k}"><span class="n">${i + 1}</span>${l}</button>`).join('')}</div>
      </div>
      <div class="ed-body" id="tab"></div>
      <div class="ed-foot"><button class="btn btn-ghost" data-nav="-1">${ICON.back} Anterior</button><button class="btn btn-dark" data-nav="1">Próximo ${ICON.arrow}</button></div>
    </div>
    <div class="ed-right">
      <div class="pv-bar">
        <div class="pv-zoom"><button class="btn btn-sm btn-icon" data-z="-1">${ICON.minus}</button><span id="zv">100%</span><button class="btn btn-sm btn-icon" data-z="1">${ICON.plus}</button><span id="pgc" style="margin-left:8px"></span></div>
        <div class="actions">
          <button class="btn btn-sm" data-act="print">${ICON.printer} Imprimir</button>
          <button class="btn btn-sm btn-go" data-act="pdf">${ICON.download} Baixar PDF</button>
          <button class="btn btn-sm btn-danger" data-act="excluir" title="Excluir este contrato">${ICON.trash} Excluir</button>
        </div>
      </div>
      <div class="pv" id="pv"><div class="pv-loading">Montando o contrato…</div></div>
    </div>
  </div>`;

  const tabEl = main.querySelector('#tab');
  const pv = main.querySelector('#pv');
  const fitZoom = () => Math.min(1, Math.max(0.35, (pv.clientWidth - 48) / 794));
  const preview = debounce(async () => {
    if (ct.arquivoExterno && ct.usarArquivoExterno) {
      const isImg = (ct.arquivoExterno.tipo || '').startsWith('image/');
      pv.innerHTML = `
        <div style="max-width:820px;margin:0 auto;display:flex;flex-direction:column;gap:12px">
          <div class="box" style="background:#fff;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <div>
              <b>📎 Visualizando arquivo subido: ${esc(ct.arquivoExterno.nome)}</b>
              <div class="small muted">Você pode usar este PDF subido ou alternar para o gerador timbrado A4 da Fizgo.</div>
            </div>
            <button class="btn btn-sm btn-dark" id="btn-toggle-ext-pv">Alternar para Minuta Gerada A4</button>
          </div>
          ${
            isImg
              ? `<img src="${esc(ct.arquivoExterno.data)}" style="width:100%;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.18)">`
              : `<iframe src="${esc(ct.arquivoExterno.data)}" style="width:100%;height:82vh;border:none;border-radius:8px;background:#fff;box-shadow:0 10px 30px rgba(0,0,0,.18)"></iframe>`
          }
        </div>`;
      pv.querySelector('#btn-toggle-ext-pv')?.addEventListener('click', () => {
        ct.usarArquivoExterno = false;
        changed();
      });
      main.querySelector('#pgc').textContent = 'Arquivo externo';
      return;
    }
    pages = await renderContrato(ct, store.state);
    if (zoom == null) zoom = fitZoom();
    const sc = pv.scrollTop;
    const bannerExt = ct.arquivoExterno
      ? `<div style="max-width:794px;width:100%;margin-bottom:10px;background:#fff;padding:10px 14px;border-radius:10px;display:flex;justify-content:space-between;align-items:center">
          <span class="small">📎 Este contrato possui o arquivo <b>${esc(ct.arquivoExterno.nome)}</b> anexado.</span>
          <button class="btn btn-sm" id="btn-back-ext-pv">Usar PDF Subido</button>
        </div>`
      : '';
    pv.innerHTML = `${bannerExt}<div class="fz-doc" style="zoom:${zoom}">${pages.join('')}</div>`;
    pv.querySelector('#btn-back-ext-pv')?.addEventListener('click', () => {
      ct.usarArquivoExterno = true;
      changed();
    });
    pv.scrollTop = sc;
    main.querySelector('#zv').textContent = `${Math.round(zoom * 100)}%`;
    main.querySelector('#pgc').textContent = `${pages.length} páginas`;
  }, 260);
  const changed = () => {
    ct.atualizadoEm = new Date().toISOString();
    store.upsert('contratos', ct);
    main.querySelector('#st-chip').innerHTML = statusChip(ct.status);
    preview();
  };

  // ---------------------------------------------------------------- Contratante
  function tabPrestador() {
    const colab = ct.colaboradorId && store.find('colaboradores', ct.colaboradorId);
    tabEl.innerHTML = `<div id="miss"></div>
      <div class="sec"><div class="sec-h"><div><h3>${ICON.users} Qualificação do prestador</h3><p>Vem do cadastro${colab ? ` de <b>${esc(colab.nome)}</b>` : ''} em Colaboradores. Alterações aqui valem só para este contrato, até você salvar no cadastro.</p></div></div>
        <div class="fgrid">
          ${field(ct.contratante.tipo === 'PF' ? 'Nome completo' : 'Razão social', inp('contratante.nome'), 'c8')}
          ${field(ct.contratante.tipo === 'PF' ? 'CPF' : 'CNPJ', inp('contratante.documento'), 'c4')}
          ${field('Representante (pessoa que assina)', inp('contratante.representante.nome'), 'c8')}
          ${field('CPF do representante', inp('contratante.representante.cpf'), 'c4')}
          ${field('CEP', inp('contratante.cep'), 'c3')}
          ${field('Logradouro', inp('contratante.logradouro'), 'c6')}
          ${field('Número', inp('contratante.numero'), 'c3')}
          ${field('Complemento', inp('contratante.complemento'), 'c4')}
          ${field('Bairro', inp('contratante.bairro'), 'c4')}
          ${field('Cidade', inp('contratante.cidade'), 'c3')}
          ${field('UF', inp('contratante.uf', 'maxlength="2"'), 'c1')}
          ${field('E-mail (recebe o link de assinatura)', inp('contratante.email', 'type="email"'), 'c6')}
          ${field('WhatsApp', inp('contratante.whatsapp'), 'c6')}
        </div></div>
      <div class="sec" style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm" data-act="pull-colab">${ICON.refresh} Puxar de novo do cadastro</button>
        ${colab ? `<button class="btn btn-sm" data-act="push-colab">${ICON.upload} Salvar no cadastro do colaborador</button>` : ''}
      </div>`;
    const miss = () => {
      const f = camposFaltando(ct.contratante);
      const risco = ct.alertaPJ ? `<div class="note" style="margin-bottom:14px">${ICON.alert}<span><b>Cuidado com a pejotização${ct.riscoPJ === 'alto' ? ' (risco alto)' : ''}:</b> ${esc(ct.alertaPJ)}</span></div>` : '';
      tabEl.querySelector('#miss').innerHTML = risco + (f.length
        ? `<div class="note" style="margin-bottom:14px">${ICON.alert}<span>Faltam: <b>${f.join(', ')}</b></span></div>`
        : `<div class="note ok" style="margin-bottom:14px">${ICON.check}<span>Qualificação completa do prestador.</span></div>`);
    };
    bind(tabEl, ct, () => { miss(); changed(); });
    miss();
    tabEl.querySelector('[data-act="pull-colab"]').onclick = () => {
      const c = store.find('colaboradores', ct.colaboradorId);
      if (!c) return toast('Cadastro do colaborador não encontrado.', 'err');
      ct.contratante = parteDoColaborador(c);
      changed();
      tabPrestador();
      toast('Dados atualizados do cadastro.');
    };
    tabEl.querySelector('[data-act="push-colab"]')?.addEventListener('click', () => {
      if (salvarParteNoColaborador(ct)) toast('Cadastro do colaborador atualizado.');
    });
  }

  // ---------------------------------------------------------------- Valores (equipe)
  function tabValoresEquipe() {
    const colab = ct.colaboradorId && store.find('colaboradores', ct.colaboradorId);
    if (!colab) {
      tabEl.innerHTML = `<div class="note">${ICON.alert}<span>Este contrato não está ligado a um cadastro de colaborador. Ajuste valores e escopo direto na aba Cláusulas.</span></div>`;
      return;
    }
    const fs = store.state.catalogo.funcoes || [];
    const c = calcOpcao(ct.opcao, ct.params);
    const per = ct.params?.periodicidadePrestador || 'Mensal';
    const tabAtual = (ct.params?.tabelaPrestador || []).filter((l) => num(l.valor) > 0);
    const valorAtual = tabAtual.length ? tabAtual.map((l) => `${brl(l.valor)} ${l.tipo === 'unidade' ? `por ${esc(l.servico)}` : `por cliente de ${esc(l.servico)}/mês`}`).join(' · ') : per === 'Por Cliente' ? `${brl(c.final)} por cliente/mês` : per === 'Por Projeto' ? `${brl(c.unicoTotal || c.final)} por projeto` : per === 'Por Hora' ? `${brl(c.final)} por hora` : c.final > 0 ? `${brl(c.final)} por mês` : 'sem valor fixo';
    tabEl.innerHTML = `
      <div class="note info" style="margin-bottom:14px">${ICON.sparkle}<span>No contrato hoje: <b>${valorAtual}</b>${num(ct.comissaoPct) > 0 ? ` + <b>${pct(ct.comissaoPct)}</b> variável` : ''}, início em <b>${fmtDate(ct.dataInicio)}</b>. Os campos abaixo são do cadastro de ${esc(colab.nome)}.</span></div>
      <div class="sec"><div class="sec-h"><div><h3>${ICON.wallet} Valor e forma de pagamento</h3><p>Critérios do contrato da equipe: valor pelos serviços do escopo, nunca salário. Valem só para este prestador.</p></div></div>
        <div class="fgrid">
          ${field('Forma de pagamento', `<select class="in" data-bind="periodicidade"><option value="Mensal">Mensal (pacote de serviços)</option><option value="Por Cliente">Por cliente atendido (mensal, variável)</option><option value="Por Projeto">Por projeto entregue</option><option value="Por Hora">Por hora técnica</option></select>`, 'c6')}
          ${field('Valor (R$)', money('remuneracao', 'placeholder="0 = só variável"'), 'c6', 'Mensal: valor do mês. Por cliente: valor de cada cliente. Por projeto/hora: valor de cada unidade.')}
          ${field('Parte variável (%)', numIn('comissaoPct', '%'), 'c4', 'Opcional.')}
          ${field('Base da parte variável', inp('comissaoBase', 'placeholder="Em branco: faturamento de serviços recebido pela Fizgo"'), 'c8')}
          ${field('Início da prestação', inp('dataInicio', 'type="date"'), 'c6', 'Não pode ser anterior à abertura do CNPJ.')}
        </div></div>
      <div class="sec"><div class="sec-h"><div><h3>${ICON.wallet} Tabela de valores por serviço</h3><p>Use quando o prestador recebe valores diferentes por tipo de serviço (ex.: R$ 170 por cliente de design, R$ 150 por captação). Se preenchida, substitui o valor único acima.</p></div></div>
        <div id="tab-val"></div>
        <button class="btn btn-sm" data-act="add-linha">${ICON.plus} Adicionar serviço</button></div>
      <div class="sec"><div class="sec-h"><div><h3>${ICON.file} Função e escopo</h3><p>A função define objeto, entregáveis, prazos de conclusão e o risco de pejotização.</p></div></div>
        <div class="fgrid">
          ${field('Função principal', `<select class="in" data-bind="funcaoId"><option value="">— escolher —</option>${fs.map((f) => `<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select>`, 'c6')}
          ${field('Cargo / descrição curta', inp('cargo'), 'c6')}
        </div></div>
      <div class="sec">
        <div class="note" style="margin-bottom:10px">${ICON.alert}<span>Aplicar refaz as cláusulas a partir do modelo do contrato da equipe. Ajustes feitos à mão na aba Cláusulas precisarão ser refeitos.</span></div>
        <button class="btn btn-go" data-act="aplicar-equipe">${ICON.refresh} Aplicar ao contrato</button>
      </div>`;
    bind(tabEl, colab, () => store.upsert('colaboradores', colab));
    const desenharTabela = () => {
      colab.tabelaValores ||= [];
      tabEl.querySelector('#tab-val').innerHTML = colab.tabelaValores.map((l, i) => `
        <div class="fgrid" style="align-items:end;margin-bottom:6px">
          ${field(i ? '' : 'Serviço', `<input class="in" data-l="${i}" data-k="servico" value="${esc(l.servico || '')}" placeholder="Ex.: design, vídeo, captação">`, 'c4')}
          ${field(i ? '' : 'Como paga', `<select class="in" data-l="${i}" data-k="tipo"><option value="cliente" ${l.tipo !== 'unidade' ? 'selected' : ''}>Por cliente/mês</option><option value="unidade" ${l.tipo === 'unidade' ? 'selected' : ''}>Por entrega realizada</option></select>`, 'c4')}
          ${field(i ? '' : 'Valor (R$)', `<input class="in" type="number" step="0.01" min="0" data-l="${i}" data-k="valor" value="${num(l.valor) || ''}">`, 'c3')}
          <div class="field c1"><button class="btn btn-sm btn-ghost btn-danger" data-del-linha="${i}" title="Remover">${ICON.trash}</button></div>
        </div>`).join('') || '<p class="small muted">Nenhum serviço na tabela: vale o valor único acima.</p>';
    };
    desenharTabela();
    tabEl.querySelector('#tab-val').addEventListener('input', (ev) => {
      const el = ev.target.closest('[data-l]');
      if (!el) return;
      const l = colab.tabelaValores[Number(el.dataset.l)];
      l[el.dataset.k] = el.dataset.k === 'valor' ? num(el.value) : el.value;
      store.upsert('colaboradores', colab);
    });
    tabEl.querySelector('#tab-val').addEventListener('change', (ev) => ev.target.dispatchEvent(new Event('input', { bubbles: true })));
    tabEl.querySelector('#tab-val').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-del-linha]');
      if (!b) return;
      colab.tabelaValores.splice(Number(b.dataset.delLinha), 1);
      store.upsert('colaboradores', colab);
      desenharTabela();
    });
    tabEl.querySelector('[data-act="add-linha"]').onclick = () => {
      (colab.tabelaValores ||= []).push({ servico: '', tipo: 'cliente', valor: 0 });
      store.upsert('colaboradores', colab);
      desenharTabela();
    };
    tabEl.querySelector('[data-act="aplicar-equipe"]').onclick = async () => {
      if (!(await confirmDialog('Refazer as cláusulas deste rascunho com os valores e a função do cadastro?', { ok: 'Aplicar' }))) return;
      try {
        atualizarContratoEquipe(ct);
        changed();
        tabValoresEquipe();
        toast('Contrato atualizado com os valores do cadastro.');
      } catch (err) {
        toast(err.message, 'err');
      }
    };
  }

  function tabContratante() {
    if (equipe) return tabPrestador();
    tabEl.innerHTML = `<div id="miss"></div>
      <div class="sec"><div class="sec-h"><div><h3>${ICON.users} Dados do contratante</h3><p>Vieram do cadastro do cliente. Alterações aqui valem só para este contrato.</p></div></div>
        <div id="cf">${clienteForm()}</div></div>
      <div class="sec" style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm" data-act="pull">${ICON.refresh} Puxar de novo do cadastro</button>
        ${ct.clienteId || ct.colaboradorId ? `<button class="btn btn-sm" data-act="push">${ICON.upload} Salvar no cadastro</button>` : ''}
      </div>`;
    const miss = () => {
      const f = camposFaltando(ct.contratante);
      const risco = ct.alertaPJ ? `<div class="note" style="margin-bottom:14px">${ICON.alert}<span><b>Cuidado com a pejotização${ct.riscoPJ === 'alto' ? ' (risco alto)' : ''}:</b> ${esc(ct.alertaPJ)}</span></div>` : '';
      tabEl.querySelector('#miss').innerHTML = risco + (f.length
        ? `<div class="note" style="margin-bottom:14px">${ICON.alert}<span>Faltam: <b>${f.join(', ')}</b></span></div>`
        : `<div class="note ok" style="margin-bottom:14px">${ICON.check}<span>Qualificação completa do contratante.</span></div>`);
    };
    wireClienteForm(tabEl.querySelector('#cf'), ct.contratante, () => {
      miss();
      changed();
    });
    miss();
    tabEl.querySelector('[data-act="pull"]').onclick = () => {
      const c =
        store.find('clientes', ct.clienteId) || store.find('colaboradores', ct.colaboradorId);
      if (!c) return toast('Registro não encontrado no cadastro.', 'err');
      const { id, criadoEm, observacoes, documentos, ...rest } = clone(c);
      Object.assign(ct.contratante, rest);
      changed();
      tabContratante();
      toast('Dados atualizados do cadastro.');
    };
    tabEl.querySelector('[data-act="push"]')?.addEventListener('click', () => {
      const cCli = ct.clienteId ? store.find('clientes', ct.clienteId) : null;
      if (cCli) {
        Object.assign(cCli, clone(ct.contratante));
        store.upsert('clientes', cCli);
        return toast('Cadastro do cliente atualizado.');
      }
      const cColab = ct.colaboradorId ? store.find('colaboradores', ct.colaboradorId) : null;
      if (cColab) {
        Object.assign(cColab, clone(ct.contratante));
        store.upsert('colaboradores', cColab);
        return toast('Cadastro do colaborador atualizado.');
      }
    });
  }

  // ---------------------------------------------------------------- Plano
  function tabPlano() {
    const op = ct.opcao;
    const autoMensal =
      (op.itens || []).some((i) => !i.oculto && i.cobranca !== 'unico') ||
      (num(op.valorTabela) > 0 &&
        !(op.itens || []).some((i) => i.cobranca === 'unico') &&
        !num(op.valorUnicoManual)) ||
      num(op.valorMensalFinalManual) > 0;
    const autoUnico =
      num(op.valorUnicoManual) > 0 ||
      (op.itens || []).some((i) => !i.oculto && i.cobranca === 'unico');
    if (op.mensalAtivo === undefined) op.mensalAtivo = autoMensal;
    if (op.unicoAtivo === undefined)
      op.unicoAtivo = autoUnico || (!op.mensalAtivo && ct.modeloId === 'pacote_evento');

    op.inicial ||= { ativo: false, meses: 3, valor: 0, valorFinal: 0 };
    if (op.inicial.ativo && !num(op.inicial.valorFinal) && num(op.inicial.valor) > 0) {
      op.inicial.valorFinal = calcOpcao(op, ct.params).inicialFinal;
    }
    op.parcelamento ||= {
      modo:
        ct.params?.formaPagamentoEvento ||
        (ct.modeloId === 'pacote_evento' ? 'parcelado_mensal' : 'entrada_saldo'),
      parcelas: num(ct.params?.parcelasEvento) || 3,
      entradaValor: num(ct.params?.entradaEventoValor) || 0,
      valorParcela: num(ct.params?.valorParcelaEvento) || 0,
      diaVencimento: num(ct.params?.diaVencimento) || 10,
    };
    op.comissao ||= {
      ativo: !!(ct.params?.comissaoAtiva || num(ct.params?.comissaoPct) > 0),
      percentual: num(ct.params?.comissaoPct) || 0,
      gatilhoValor: num(ct.params?.comissaoGatilho) || 0,
      incidencia: ct.params?.comissaoIncidencia || 'excedente',
      baseCalculo: ct.params?.comissaoBase || PADRAO_COMISSAO_CLIENTE.base,
      prazoApuracao:
        ct.params?.comissaoPrazo || PADRAO_COMISSAO_CLIENTE.prazo,
    };
    if (op.condicoesExtras == null) op.condicoesExtras = ct.params?.condicoesExtras || '';
    const p = store.find('propostas', ct.propostaId);

    const renderOpcoesTabela = (filtro = '') => {
      const todos = todosItensTabelas(filtro);
      const grupos = [...new Set(todos.map((i) => i.grupo))];
      return (
        `<option value="">🔍 Escolher item da Tabela (${todos.length} disponíveis)…</option>` +
        grupos
          .map(
            (g) =>
              `<optgroup label="${esc(g)}">${todos
                .filter((i) => i.grupo === g)
                .map(
                  (i) =>
                    `<option value="${esc(i.key)}">${esc(i.nome)} — ${brlShort(i.preco)}/${esc(i.unidade)}${i.cobranca === 'unico' ? ' (único/pacote)' : ' (mensal)'}</option>`
                )
                .join('')}</optgroup>`
          )
          .join('')
      );
    };

    tabEl.innerHTML = `
      ${p ? `<div class="note info" style="margin-bottom:14px">${ICON.file}<span>Plano copiado da proposta <b>${esc(p.numero)}</b>. <a href="#" data-act="resync">Puxar novamente da proposta</a></span></div>` : ''}
      <div class="sec">
        <div class="sec-h">
          <div>
            <h3>${ICON.layers} Plano / Pacote — Buscar na Tabela ou Salvar na Tabela</h3>
            <p>Puxe um plano pronto da tabela ou salve o pacote que você montou aqui para usar em futuros contratos e propostas.</p>
          </div>
          <button type="button" class="btn btn-sm btn-go" id="ct-save-plano-tab" title="Salva este plano e todos os seus itens na Tabela de Planos">${ICON.check} 💾 Salvar Plano na Tabela</button>
        </div>
        <div class="fgrid">
          <div class="field c12">
            <label>🔍 Buscar Plano Pronto na Tabela</label>
            <div class="in-group">
              <select class="in" id="ct-plano-sel">
                <option value="">— escolher plano salvo na tabela —</option>
                ${(st.catalogo.planos || []).map((pl) => `<option value="${pl.id}" ${op.planoRefId === pl.id ? 'selected' : ''}>${esc(pl.nome)} (${brlShort(pl.valorTabela || 0)})</option>`).join('')}
              </select>
              <button type="button" class="btn btn-dark" id="ct-load-plano-tab">Carregar da Tabela</button>
            </div>
          </div>
          ${field('Nome do plano / pacote no contrato', inp('nome'), 'c12')}
        </div>
      </div>

      <div class="sec">
        <div class="sec-h">
          <div>
            <h3>${ICON.calc} Itens do Plano (Ativar/Desligar, Buscar na Tabela ou Salvar na Tabela)</h3>
            <p>Adicione itens, ligue/desligue cada item no switch e clique em <b>💾 Salvar</b> para já ir guardando novos serviços na Tabela do sistema.</p>
          </div>
          <button type="button" class="btn btn-sm" id="ct-save-all-items-tab" title="Salva todos os itens abaixo na Tabela de Serviços">💾 Salvar Todos na Tabela</button>
        </div>
        <div class="items" id="items"></div>
        <div style="background:#F8FAFC;border:1px solid var(--line);border-radius:10px;padding:10px;margin-top:10px">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <input class="in" id="q-tab-ct" placeholder="🔎 Digite para filtrar na tabela..." style="max-width:210px">
            <select class="in" id="add-sel-ct" style="flex:1;min-width:220px">${renderOpcoesTabela('')}</select>
            <button class="btn" type="button" data-act="free-mensal">${ICON.plus} Novo Mensal</button>
            <button class="btn btn-dark" type="button" data-act="free-unico">${ICON.plus} Novo Pacote/Único</button>
          </div>
        </div>
      </div>
      <div class="sec"><div class="sec-h"><h3>Entregas extras / observações do escopo</h3></div><div class="field"><textarea class="in" rows="2" id="extras"></textarea></div></div>
      <div class="sec">
        <div class="sec-h"><div><h3>${ICON.wallet} Preço e Modalidades de Cobrança (Ativar ou Desligar)</h3><p>Ative ou desligue livremente o <b>Valor Mensal</b>, o <b>Escalonamento (3 meses + demais)</b>, o <b>Pacote Fechado / Único</b> e a <b>% sobre Ganhos</b>.</p></div></div>
        <div class="fgrid" id="vals">

          <!-- 1. BLOCO DE VALOR MENSAL RECORRENTE (COM SWITCH PARA ATIVAR OU DESLIGAR) -->
          <div class="field c12" style="background:#FFFFFF;border:1.5px solid var(--line);border-radius:12px;padding:12px 14px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
              ${sw('mensalAtivo', '<b>🔄 Ativar Cobrança de Valor Mensal Recorrente</b>')}
              <span class="small muted">Ligue para contratos mensais ou desligue se for apenas pacote fechado / único</span>
            </div>
            <div class="fgrid" data-ct-mensal style="margin-top:12px;padding-top:10px;border-top:1px dashed var(--line)">
              ${field('Modo do valor mensal', `<select class="in" data-bind="precoModo"><option value="auto">Somar itens mensais ativos</option><option value="fixo">Valor fixo de tabela</option></select>`, 'c4')}
              ${field('Valor de tabela (R$)', money('valorTabela'), 'c4')}
              ${field('Arrumar Mensalidade Final (R$)', money('valorMensalFinalManual', 'placeholder="Cravar valor mensal final"'), 'c4')}
              <div class="field c12"><label>Desconto / Condição especial</label><div class="in-group"><input class="in" type="number" step="0.01" data-type="num" data-bind="desconto.valor"><select class="in" data-bind="desconto.tipo" style="max-width:80px"><option value="valor">R$</option><option value="pct">%</option></select></div></div>
              <div class="field c12" style="flex-direction:row;gap:22px;flex-wrap:wrap">${sw('pontualidade', 'Desconto de pontualidade')}${sw('kickoff', 'Cobrar kickoff')}</div>

              <!-- ESCALONAMENTO: 3 MESES POR UM VALOR + DEMAIS POR OUTRO -->
              <div class="field c12" style="background:rgba(0,240,122,.07);border:1.5px solid rgba(0,196,100,.35);border-radius:12px;padding:12px 14px;margin-top:4px">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
                  ${sw('inicial.ativo', '<b>🔥 Fazer 3 meses (ou X meses) por um valor e os demais meses por outro valor</b>')}
                  <button type="button" class="btn btn-sm btn-dark" id="ct-preset-3m">⚡ Configurar 3 Meses + Demais Meses</button>
                </div>
                <div class="fgrid" data-ct-ini style="margin-top:10px">
                  <div class="field c4"><label>Primeiros quantos meses?</label><input class="in" type="number" min="1" max="24" step="1" data-type="num" data-bind="inicial.meses"></div>
                  <div class="field c4"><label>Valor mensal nos primeiros meses (R$)</label>${money('inicial.valorFinal', 'placeholder="Ex.: 1500"')}</div>
                  <div class="field c4"><label>Valor mensal nos demais meses (R$)</label>${money('valorMensalFinalManual', 'placeholder="Ex.: 2200"')}</div>
                  <div class="field c12"><span class="hint">Preenche automaticamente na tabela e na cláusula de pagamento os primeiros meses por um valor e os demais meses por outro valor.</span></div>
                </div>
              </div>
            </div>
          </div>

          <!-- 2. PACOTE FECHADO / VALOR ÚNICO (COM SWITCH PARA ATIVAR OU DESLIGAR) -->
          <div class="field c12" style="background:#F8FAFC;border:1.5px solid var(--line);border-radius:12px;padding:12px 14px;margin-top:4px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
              ${sw('unicoAtivo', '<b>🎉 Ativar Pacote Fechado / Valor Único (com opção de dividir mensalmente)</b>')}
            </div>
            <div class="fgrid" data-ct-unico style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--line)">
              <div class="field c4"><label>Valor Total Fechado do Pacote (R$)</label>${money('valorUnicoManual', 'placeholder="Soma dos itens ou cravar valor"')}</div>
              <div class="field c8"><label>Como o Valor Fechado será pago?</label>
                <select class="in" data-bind="parcelamento.modo">
                  <option value="parcelado_mensal">📅 Valor Fechado dividido em Parcelas Mensais (ex.: dividido por mês até o evento)</option>
                  <option value="entrada_saldo">💰 Entrada (%) na assinatura + Saldo até o evento/entrega</option>
                  <option value="avista">⚡ À vista na assinatura</option>
                </select>
              </div>
              <div class="field c3" data-ct-parc><label>Nº de Parcelas Mensais</label><input class="in" type="number" min="1" max="36" step="1" data-type="num" data-bind="parcelamento.parcelas" placeholder="Ex.: 4"></div>
              <div class="field c3" data-ct-parc><label>Entrada no Ato (R$)</label>${money('parcelamento.entradaValor', 'placeholder="0,00"')}</div>
              <div class="field c3" data-ct-parc><label>Valor da Parcela Mensal (R$)</label>${money('parcelamento.valorParcela', 'placeholder="Auto se vazio"')}</div>
              <div class="field c3" data-ct-parc><label>Dia Vencimento Mensal</label><input class="in" type="number" min="1" max="31" data-type="num" data-bind="parcelamento.diaVencimento" placeholder="Ex.: 10"></div>
              <div class="field c12"><span class="hint">Se deixar "Valor da Parcela Mensal" em branco, o sistema divide automaticamente o Valor Total Fechado (menos entrada) pelo Nº de Parcelas Mensais.</span></div>
            </div>
          </div>

          <!-- 3. COMISSÃO / % SOBRE GANHOS A PARTIR DE META + CONDIÇÕES EXTRAS -->
          <div class="field c12" style="background:rgba(14,165,233,.06);border:1.5px solid rgba(14,165,233,.35);border-radius:12px;padding:12px 14px;margin-top:4px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
              ${sw('comissao.ativo', '<b>📈 Ativar % sobre Ganhos / Faturamento (opcional, a partir de uma meta)</b>')}
            </div>
            <div class="fgrid" data-ct-com style="margin-top:10px">
              <div class="field c3"><label>% sobre Ganhos / Resultados</label><div class="in-group"><input class="in" type="number" step="0.1" min="0" max="100" data-type="num" data-bind="comissao.percentual" placeholder="Ex.: 10"><span>%</span></div></div>
              <div class="field c4"><label>A partir de qual valor / meta (R$)?</label>${money('comissao.gatilhoValor', 'placeholder="0 = desde o primeiro real"')}</div>
              <div class="field c5"><label>Como calcula a %?</label>
                <select class="in" data-bind="comissao.incidencia">
                  <option value="excedente">Sobre o que ultrapassar a meta</option>
                  <option value="total_atingido">Sobre o valor total assim que atingir a meta</option>
                </select>
              </div>
              <div class="field c6"><label>Sobre quais ganhos incide? (Base de cálculo)</label><input class="in" data-bind="comissao.baseCalculo" placeholder="Ex.: a receita bruta apurada com o projeto"></div>
              <div class="field c6"><label>Prazo e forma de apuração / pagamento</label><input class="in" data-bind="comissao.prazoApuracao" placeholder="Ex.: em até 5 dias úteis após o fechamento da apuração"></div>
              <div class="field c12"><span class="hint">Quando ativo, adiciona automaticamente na Tabela de Valores, nas Condições de Pagamento e ativa a Cláusula de Remuneração Variável sobre Ganhos no contrato!</span></div>
            </div>
            <div class="field c12" style="margin-top:10px;border-top:1px dashed rgba(14,165,233,.3);padding-top:10px">
              <label>📝 Informações Adicionais de Valores & Condições Especiais (Campo Livre)</label>
              <textarea class="in" rows="2" data-bind="condicoesExtras" placeholder="Escreva aqui qualquer regra extra de valores, bônus de meta, condição especial de pagamento ou observação que deseje exibir nos Valores e na Cláusula de Pagamento..."></textarea>
            </div>
          </div>
        </div>
        <div id="sum" style="margin-top:12px"></div></div>`;

    const syncVis = () => {
      tabEl.querySelectorAll('[data-ct-mensal]').forEach((el) => {
        el.style.display = op.mensalAtivo ? '' : 'none';
      });
      tabEl.querySelectorAll('[data-ct-ini]').forEach((el) => {
        el.style.display = op.mensalAtivo && op.inicial?.ativo ? '' : 'none';
      });
      tabEl.querySelectorAll('[data-ct-unico]').forEach((el) => {
        el.style.display = op.unicoAtivo ? '' : 'none';
      });
      tabEl.querySelectorAll('[data-ct-parc]').forEach((el) => {
        el.style.display =
          op.unicoAtivo && op.parcelamento?.modo === 'parcelado_mensal' ? '' : 'none';
      });
      tabEl.querySelectorAll('[data-ct-com]').forEach((el) => {
        el.style.display = op.comissao?.ativo ? '' : 'none';
      });
    };

    const drawItems = () => {
      tabEl.querySelector('#items').innerHTML = op.itens
        .map((it, i) => {
          const stTab = statusItemNaTabela(it);
          const btnLabel =
            stTab.status === 'salvo'
              ? '✓ Na tabela'
              : stTab.status === 'modificado'
                ? '💾 Atualizar tabela'
                : '💾 Salvar na tabela';
          return `<div class="item ${it.cobranca === 'unico' ? 'unico' : ''} ${it.oculto ? 'off' : ''}" data-i="${i}" style="${it.oculto ? 'opacity:.52' : ''}">
          <label class="switch" title="${it.oculto ? 'Item desligado (clique para ativar)' : 'Item ativo no plano (clique para desligar)'}" style="margin-right:4px">
            <input type="checkbox" data-toggle-item="${i}" ${it.oculto ? '' : 'checked'}><i></i>
          </label>
          <div class="nm">
            <input class="in" value="${esc(it.nome)}" data-f="nome" style="padding:4px 8px;font-weight:700;font-size:13px">
            <div style="display:flex;gap:8px;align-items:center;margin-top:2px;flex-wrap:wrap">
              <small style="cursor:pointer;text-decoration:underline" data-toggle-cob="${i}" title="Clique para alternar entre Mensal e Pacote/Único">${it.cobranca === 'unico' ? '📦 pacote / único (mudar)' : '🔄 mensal (mudar)'}</small>
              <button type="button" class="btn btn-sm" data-save-tab="${i}" style="padding:1px 7px;font-size:10.5px;${stTab.status === 'salvo' ? 'background:rgba(16,185,129,.12);color:#047857;border-color:rgba(16,185,129,.3)' : ''}" title="Salvar ou atualizar este item na Tabela de Serviços">${btnLabel}</button>
            </div>
          </div>
          <div class="stepper ${it.semQtd ? 'off' : ''}"><button type="button" data-q="-1">${ICON.minus}</button><input value="${it.qtd}" data-f="qtd"><button type="button" data-q="1">${ICON.plus}</button></div>
          <div class="money"><input type="number" step="0.01" value="${it.preco}" data-f="preco"></div>
          <div class="tot">${it.oculto ? '<small class="muted">desligado</small>' : brlShort(num(it.qtd) * num(it.preco))}</div>
          <button type="button" class="btn btn-ghost btn-icon btn-sm" data-rm="${i}">${ICON.x}</button></div>`;
        })
        .join('');
    };
    const drawSum = () => {
      const c = calcOpcao(op, ct.params);
      tabEl.querySelector('#sum').innerHTML = `<div class="sum">
        ${
          c.temMensal
            ? `
          ${c.inicialMeses ? `<div class="sum-row"><span>🔥 ${c.inicialMeses} primeiros meses (com pontualidade)</span><b>${brl(c.inicialFinal)}/mês <small style="opacity:.75">(sem pont.: ${brl(c.inicialCheia)})</small></b></div>` : ''}
          <div class="sum-row"><span>Mensalidade ${c.inicialMeses ? `nos demais meses (a partir do ${c.inicialMeses + 1}º mês)` : 'integral'}</span><b>${brl(c.cheia)}/mês</b></div>
          <div class="sum-row"><span>Mensalidade com pontualidade (até dia ${ct.params.diaPontualidade})</span><b>${brl(c.final)}/mês</b></div>
          ${c.kickoff ? `<div class="sum-row"><span>Kickoff (${pct(c.kickoffPct)})</span><b>${brl(c.kickoff)}</b></div>` : ''}
        `
            : ''
        }
        ${
          c.temUnico
            ? `
          <div class="sum-row"><span>🎉 Valor Total Fechado do Pacote / Entrega Única</span><b>${brl(c.unicoTotal)}</b></div>
          ${
            c.formaUnico === 'parcelado_mensal' && c.parcelasUnico > 1
              ? `<div class="sum-row"><span>📅 Pagamento Mensal Dividido</span><b>${c.unicoEntrada > 0 ? `Entrada ${brl(c.unicoEntrada)} + ` : ''}${c.parcelasUnico}x mensais de ${brl(c.valorParcelaUnico)} (todo dia ${c.diaVencimentoUnico})</b></div>`
              : `<div class="sum-row"><span>Condição (Entrada + Saldo)</span><b>${brl(c.unicoEntrada)} + ${brl(c.unicoSaldo)}</b></div>`
          }
        `
            : ''
        }
        ${
          c.temComissao
            ? `
          <div class="sum-row"><span>📈 Comissão / % sobre Ganhos</span><b>+ ${pct(c.comissaoPct)} ${c.comissaoGatilho > 0 ? `a partir de ${brl(c.comissaoGatilho)} (${c.comissaoIncidencia === 'total_atingido' ? 'sobre o total' : 'sobre o excedente'})` : 'sobre ganhos'}</b></div>
        `
            : ''
        }
        ${
          c.condicoesExtras
            ? `
          <div class="sum-row"><span>📝 Condições Extras</span><b>${esc(c.condicoesExtras)}</b></div>
        `
            : ''
        }
      </div>`;
    };
    const after = () => {
      if (op.parcelamento) {
        ct.params.formaPagamentoEvento = op.parcelamento.modo;
        ct.params.parcelasEvento = op.parcelamento.parcelas;
        ct.params.entradaEventoValor = op.parcelamento.entradaValor;
        ct.params.valorParcelaEvento = op.parcelamento.valorParcela;
        if (op.parcelamento.diaVencimento) ct.params.diaVencimento = op.parcelamento.diaVencimento;
      }
      if (op.comissao) {
        ct.params.comissaoAtiva = !!op.comissao.ativo;
        ct.params.comissaoPct = num(op.comissao.percentual);
        ct.params.comissaoGatilho = num(op.comissao.gatilhoValor);
        ct.params.comissaoIncidencia = op.comissao.incidencia || 'excedente';
        ct.params.comissaoBase = op.comissao.baseCalculo || '';
        ct.params.comissaoPrazo = op.comissao.prazoApuracao || '';
      }
      ct.params.condicoesExtras = op.condicoesExtras || '';
      syncVis();
      aplicarCondicoes(ct);
      drawSum();
      changed();
    };
    syncVis();
    drawItems();
    drawSum();
    bind(tabEl.querySelector('.sec .fgrid'), op, changed);
    bind(tabEl.querySelector('#vals'), op, (path, val) => {
      if (path === 'inicial.valorFinal') {
        const pont = op.pontualidade !== false ? num(ct.params.descontoPontualidade) : 0;
        op.inicial.valor = num(val) > 0 ? num(val) + pont : 0;
      }
      if (path === 'valorMensalFinalManual') {
        tabEl.querySelectorAll('[data-bind="valorMensalFinalManual"]').forEach((inpEl) => {
          if (document.activeElement !== inpEl) inpEl.value = val || '';
        });
      }
      after();
    });
    tabEl.querySelector('#ct-preset-3m')?.addEventListener('click', () => {
      op.inicial.ativo = true;
      op.inicial.meses = 3;
      const cNow = calcOpcao(op, ct.params);
      if (!num(op.inicial.valorFinal))
        op.inicial.valorFinal = Math.max(0, (cNow.final || 2000) - 500);
      if (!num(op.valorMensalFinalManual) && cNow.final > 0) op.valorMensalFinalManual = cNow.final;
      after();
      tabPlano();
    });
    const ex = tabEl.querySelector('#extras');
    ex.value = (op.extras || []).join('\n');
    ex.oninput = () => {
      op.extras = ex.value.split('\n');
      changed();
    };
    const items = tabEl.querySelector('#items');
    items.addEventListener('change', (e) => {
      if (e.target.dataset.toggleItem != null) {
        const it = op.itens[Number(e.target.dataset.toggleItem)];
        if (it) {
          it.oculto = !e.target.checked;
          drawItems();
          after();
        }
      }
    });
    items.addEventListener('input', (e) => {
      const r = e.target.closest('.item');
      if (!r) return;
      const it = op.itens[r.dataset.i];
      if (e.target.dataset.f === 'nome') {
        it.nome = e.target.value;
        it.bullet = e.target.value;
      }
      if (e.target.dataset.f === 'qtd') it.qtd = Math.max(0, Math.round(num(e.target.value)));
      if (e.target.dataset.f === 'preco') it.preco = num(e.target.value);
      r.querySelector('.tot').innerHTML = it.oculto
        ? '<small class="muted">desligado</small>'
        : brlShort(num(it.qtd) * num(it.preco));
      after();
    });
    items.addEventListener('click', (e) => {
      const saveTabBtn = e.target.closest('[data-save-tab]');
      if (saveTabBtn) {
        const it = op.itens[Number(saveTabBtn.dataset.saveTab)];
        const res = salvarItemNaTabela(it);
        if (res) {
          toast(
            `Item "${it.nome}" ${res.acao === 'atualizado' ? 'atualizado' : 'salvo'} na Tabela de Serviços!`
          );
          tabEl.querySelector('#add-sel-ct').innerHTML = renderOpcoesTabela(
            tabEl.querySelector('#q-tab-ct')?.value || ''
          );
          drawItems();
          after();
        }
        return;
      }
      const toggleCob = e.target.closest('[data-toggle-cob]');
      if (toggleCob) {
        const it = op.itens[Number(toggleCob.dataset.toggleCob)];
        it.cobranca = it.cobranca === 'unico' ? 'mensal' : 'unico';
        if (it.cobranca === 'unico') op.unicoAtivo = true;
        else op.mensalAtivo = true;
        drawItems();
        after();
        return;
      }
      const b = e.target.closest('button');
      if (!b) return;
      const r = b.closest('.item');
      if (b.dataset.q) {
        const it = op.itens[r.dataset.i];
        it.qtd = Math.max(0, num(it.qtd) + Number(b.dataset.q));
        r.querySelector('[data-f="qtd"]').value = it.qtd;
        r.querySelector('.tot').innerHTML = it.oculto
          ? '<small class="muted">desligado</small>'
          : brlShort(num(it.qtd) * num(it.preco));
        after();
      }
      if (b.dataset.rm != null) {
        op.itens.splice(Number(b.dataset.rm), 1);
        drawItems();
        after();
      }
    });
    tabEl.querySelector('#q-tab-ct')?.addEventListener('input', (e) => {
      tabEl.querySelector('#add-sel-ct').innerHTML = renderOpcoesTabela(e.target.value);
    });
    tabEl.querySelector('#add-sel-ct')?.addEventListener('change', (e) => {
      const novoIt = criarItemDaTabela(e.target.value);
      e.target.value = '';
      if (!novoIt) return;
      op.itens.push(novoIt);
      if (novoIt.cobranca === 'unico') op.unicoAtivo = true;
      else op.mensalAtivo = true;
      drawItems();
      after();
    });
    tabEl.querySelector('[data-act="free-mensal"]')?.addEventListener('click', () => {
      op.itens.push({
        id: uid('it'),
        ref: '',
        nome: 'Novo serviço mensal',
        bullet: 'Novo serviço mensal',
        unidade: 'mês',
        preco: 0,
        cobranca: 'mensal',
        qtd: 1,
        oculto: false,
      });
      op.mensalAtivo = true;
      drawItems();
      after();
    });
    tabEl.querySelector('[data-act="free-unico"]')?.addEventListener('click', () => {
      op.itens.push({
        id: uid('it'),
        ref: '',
        nome: 'Item do pacote fechado / único',
        bullet: 'Item do pacote fechado / único',
        unidade: 'pacote',
        preco: 0,
        cobranca: 'unico',
        qtd: 1,
        oculto: false,
      });
      op.unicoAtivo = true;
      drawItems();
      after();
    });
    tabEl.querySelector('#ct-save-all-items-tab')?.addEventListener('click', () => {
      let n = 0;
      (op.itens || []).forEach((it) => {
        if (salvarItemNaTabela(it)) n++;
      });
      toast(`${n} item(ns) salvo(s)/atualizado(s) na Tabela de Serviços!`);
      tabEl.querySelector('#add-sel-ct').innerHTML = renderOpcoesTabela(
        tabEl.querySelector('#q-tab-ct')?.value || ''
      );
      drawItems();
      after();
    });
    tabEl.querySelector('#ct-save-plano-tab')?.addEventListener('click', () => {
      const res = salvarPlanoNaTabela(op);
      toast(
        `Plano "${res.plano.nome}" ${res.acao === 'atualizado' ? 'atualizado' : 'salvo'} na Tabela de Planos!`
      );
      tabPlano();
    });
    tabEl.querySelector('#ct-load-plano-tab')?.addEventListener('click', async () => {
      const plId = tabEl.querySelector('#ct-plano-sel')?.value;
      if (!plId) return toast('Selecione um plano na lista primeiro.', 'warn');
      if (
        op.itens.length &&
        !(await confirmDialog(
          'Substituir os itens e valores atuais pelo plano selecionado da tabela?',
          { ok: 'Carregar' }
        ))
      )
        return;
      ct.opcao = opcaoDoPlano(plId);
      aplicarCondicoes(ct);
      changed();
      tabPlano();
      toast('Plano carregado da tabela!');
    });
    tabEl.querySelector('[data-act="resync"]')?.addEventListener('click', async (e) => {
      e.preventDefault();
      const src = p.opcoes.find((o) => o.id === (p.opcaoAprovadaId || op.id)) || p.opcoes[0];
      if (
        !(await confirmDialog(
          `Substituir o plano do contrato pela opção "${esc(src.nome)}" da proposta?`,
          { ok: 'Puxar' }
        ))
      )
        return;
      ct.opcao = clone(src);
      aplicarCondicoes(ct);
      changed();
      tabPlano();
    });
  }

  // ---------------------------------------------------------------- Condições
  function tabCondicoes() {
    ct.params ||= {};
    // O bloco de pacote fechado só aparece em contratos de evento/valor único: não é regra de todo contrato.
    const ehEvento = ct.modeloId === 'pacote_evento' || ct.revisaoJuridica?.baseId === 'pacote_evento' || !!ct.params.nomeEvento || !!ct.params.dataEvento || !!ct.opcao?.unicoAtivo;
    ct.params.taxaRompimentoTipo ||= 'pct';
    if (ct.params.taxaRompimentoValor == null) ct.params.taxaRompimentoValor = 30;
    ct.params.formaPagamentoEvento ||=
      ct.opcao?.parcelamento?.modo ||
      (ct.modeloId === 'pacote_evento' ? 'parcelado_mensal' : 'entrada_saldo');
    if (!ct.params.parcelasEvento) ct.params.parcelasEvento = ct.opcao?.parcelamento?.parcelas || 3;
    if (ct.params.comissaoAtiva == null)
      ct.params.comissaoAtiva = !!(
        ct.opcao?.comissao?.ativo || num(ct.opcao?.comissao?.percentual) > 0
      );
    if (ct.params.comissaoPct == null)
      ct.params.comissaoPct = num(ct.opcao?.comissao?.percentual) || 0;
    if (ct.params.comissaoGatilho == null)
      ct.params.comissaoGatilho = num(ct.opcao?.comissao?.gatilhoValor) || 0;
    ct.params.comissaoIncidencia ||= ct.opcao?.comissao?.incidencia || 'excedente';
    ct.params.comissaoBase ||=
      ct.opcao?.comissao?.baseCalculo || PADRAO_COMISSAO_CLIENTE.base;
    ct.params.comissaoPrazo ||=
      ct.opcao?.comissao?.prazoApuracao || PADRAO_COMISSAO_CLIENTE.prazo;
    if (ct.params.condicoesExtras == null)
      ct.params.condicoesExtras = ct.opcao?.condicoesExtras || '';

    tabEl.innerHTML = `
      <div class="sec"><div class="sec-h"><h3>${ICON.file} Modelo e datas</h3></div>
        <div class="fgrid">
          ${field('Modelo de contrato', `<select class="in" id="modelo">${st.modelos.map((m) => `<option value="${m.id}" ${m.id === ct.modeloId ? 'selected' : ''}>${esc(m.nome)}</option>`).join('')}</select>`, 'c12', 'Trocar o modelo recarrega as cláusulas.')}
          ${field('Título do contrato', inp('tituloContrato'), 'c12')}
          ${field('Início dos serviços', inp('dataInicio', 'type="date"'), 'c6')}
          ${field('Data da assinatura', inp('dataAssinatura', 'type="date"'), 'c6')}
          ${field('Local da assinatura', inp('cidadeAssinatura'), 'c12')}
        </div></div>
      ${ehEvento ? `<div class="sec" style="border-left:3px solid var(--mint);padding-left:12px"><div class="sec-h"><div><h3>🎉 Pacote Fechado por Evento / Prestação Única</h3><p>Para eventos ou projetos com data final, pagamento fechado (à vista, com entrada ou em parcelas) e taxa de rompimento própria. Os valores valem só para este contrato.</p></div></div>
        <div class="fgrid">
          ${field('Nome do Evento / Projeto de Prestação Única', inp('params.nomeEvento', 'placeholder="Ex.: Inauguração, festa anual, lançamento"'), 'c8')}
          ${field('Data do Evento / Prazo Final', inp('params.dataEvento', 'type="date"'), 'c4')}
          ${field(
            'Como o Valor Fechado será Pago?',
            `<select class="in" data-bind="params.formaPagamentoEvento">
            <option value="parcelado_mensal">📅 Valor Fechado dividido em Parcelas Mensais (ex.: dividido por mês)</option>
            <option value="entrada_saldo">💰 Entrada (%) na assinatura + Saldo até o evento</option>
            <option value="avista">⚡ Pagamento Único à Vista</option>
          </select>`,
            'c6'
          )}
          ${field('Dividir em quantas parcelas mensais?', numIn('params.parcelasEvento', 'x'), 'c3')}
          ${field('Valor da Parcela Mensal (R$)', money('params.valorParcelaEvento', 'placeholder="Auto se 0"'), 'c3')}
          ${field('Entrada no Ato (R$ — opcional)', money('params.entradaEventoValor', 'placeholder="0,00"'), 'c4')}
          ${field('Tipo de Taxa de Rompimento', `<select class="in" data-bind="params.taxaRompimentoTipo"><option value="pct">Percentual (%) sobre o pacote fechado</option><option value="fixo">Valor Fixo em Reais (R$)</option></select>`, 'c4')}
          ${field('Valor da Taxa de Rompimento (% ou R$)', `<input class="in" type="number" step="0.01" data-bind="params.taxaRompimentoValor" data-type="num" placeholder="Ex.: 30 ou 1500">`, 'c4', 'Preenche {{taxaRompimentoTxt}}.')}
          <div class="field c12">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
              <label style="margin:0">Texto da Condição de Pagamento no Contrato (Opcional — deixe em branco para gerar automático pelas parcelas acima)</label>
              <button type="button" class="btn btn-sm" id="btn-limpar-cond-ev">🔄 Usar Texto Automático das Parcelas</button>
            </div>
            ${inp('params.condicaoPagamentoEvento', 'placeholder="Em branco = gera automaticamente: Valor fechado global de R$ X, pago de forma mensal dividido em N parcelas mensais..."')}
          </div>
        </div></div>
      ` : ''}
      <div class="sec" style="border-left:3px solid #0EA5E9;padding-left:12px">
        <div class="sec-h">
          <div>
            <h3>📈 Comissão / % sobre Ganhos & Condições Especiais</h3>
            <p>Configure aqui (ou na aba Plano & valores) a cobrança de % sobre ganhos a partir de um patamar/meta e outras observações financeiras.</p>
          </div>
        </div>
        <div class="fgrid">
          <div class="field c12">${sw('params.comissaoAtiva', '<b>Ativar cobrança de % sobre ganhos / faturamento no contrato</b>')}</div>
          ${field('% sobre Ganhos / Resultados', numIn('params.comissaoPct', '%'), 'c3')}
          ${field('A partir de qual valor / meta (R$)?', money('params.comissaoGatilho', 'placeholder="0 = desde o primeiro real"'), 'c4')}
          ${field(
            'Como calcula a %?',
            `<select class="in" data-bind="params.comissaoIncidencia">
            <option value="excedente">Sobre o que ultrapassar a meta</option>
            <option value="total_atingido">Sobre o valor total assim que atingir a meta</option>
          </select>`,
            'c5'
          )}
          ${field('Sobre quais ganhos incide? (Base de cálculo)', inp('params.comissaoBase', 'placeholder="Ex.: a receita bruta apurada com o projeto"'), 'c6')}
          ${field('Prazo e forma de apuração / pagamento', inp('params.comissaoPrazo', 'placeholder="Ex.: em até 5 dias úteis após o fechamento da apuração"'), 'c6')}
          <div class="field c12">
            <label>📝 Informações Adicionais de Valores & Condições Especiais (aparece na Tabela e na Cláusula de Pagamento)</label>
            <textarea class="in" rows="2" data-bind="params.condicoesExtras" placeholder="Escreva aqui qualquer regra extra de valores, bônus de meta, condição especial de pagamento ou observação..."></textarea>
          </div>
        </div>
      </div>
      <div class="sec"><div class="sec-h"><div><h3>${ICON.wallet} Pagamento (Recorrência Mensal / Projetos)</h3><p>Vieram das regras comerciais; ajuste só se este cliente negociou diferente.</p></div></div>
        <div class="fgrid">
          ${field('Vencimento (dia)', numIn('params.diaVencimento'), 'c4')}
          ${field('Pontualidade até dia', numIn('params.diaPontualidade'), 'c4')}
          ${field('Desconto pontualidade', money('params.descontoPontualidade'), 'c4')}
          ${field('Kickoff', numIn('params.kickoffPct', '%'), 'c4')}
          ${field('Kickoff abaixo de', money('params.kickoffLimite'), 'c4')}
          ${field('Kickoff nesse caso', numIn('params.kickoffPctAbaixo', '%'), 'c4')}
          ${field('Base do kickoff', `<select class="in" data-bind="params.kickoffBase"><option value="pontualidade">Mensalidade com pontualidade</option><option value="cheia">Mensalidade integral</option></select>`, 'c6')}
          ${field('Entrada material visual', numIn('params.entradaMaterialPct', '%'), 'c6')}
        </div></div>
      <div class="sec"><div class="sec-h"><h3>${ICON.clock} Prazos (Mensal / Geral)</h3></div>
        <div class="fgrid">
          ${field('Duração', numIn('params.prazoMeses', 'meses'), 'c4')}
          ${field('Sem fidelidade', numIn('params.mesesSemFidelidade', 'meses'), 'c4')}
          ${field('Renovação', numIn('params.renovacaoMeses', 'meses'), 'c4')}
          ${field('Aviso prévio', numIn('params.avisoPrevioDias', 'dias'), 'c4')}
          ${field('Multa rescisória', numIn('params.multaRescisoriaPct', '%'), 'c4')}
          ${field('Aprovação de materiais', numIn('params.aprovacaoHoras', 'h'), 'c4')}
          ${field('Prazo de entrega (projetos)', inp('params.prazoEntrega'), 'c8')}
          ${field('Rodadas de ajuste', numIn('params.rodadasAjuste'), 'c4')}
          ${field('Foro (cidade)', inp('params.foroCidade'), 'c6')}
          ${field('Foro (estado)', inp('params.foroEstado'), 'c6')}
        </div></div>`;
    bind(tabEl, ct, (path) => {
      if (path.startsWith('params.')) {
        ct.opcao.parcelamento ||= {};
        if (path === 'params.formaPagamentoEvento')
          ct.opcao.parcelamento.modo = ct.params.formaPagamentoEvento;
        if (path === 'params.parcelasEvento')
          ct.opcao.parcelamento.parcelas = ct.params.parcelasEvento;
        if (path === 'params.valorParcelaEvento')
          ct.opcao.parcelamento.valorParcela = ct.params.valorParcelaEvento;
        if (path === 'params.entradaEventoValor')
          ct.opcao.parcelamento.entradaValor = ct.params.entradaEventoValor;
        ct.opcao.comissao ||= {};
        if (path === 'params.comissaoAtiva') ct.opcao.comissao.ativo = !!ct.params.comissaoAtiva;
        if (path === 'params.comissaoPct') {
          ct.opcao.comissao.percentual = num(ct.params.comissaoPct);
          if (num(ct.params.comissaoPct) > 0) {
            ct.params.comissaoAtiva = true;
            ct.opcao.comissao.ativo = true;
          }
        }
        if (path === 'params.comissaoGatilho')
          ct.opcao.comissao.gatilhoValor = num(ct.params.comissaoGatilho);
        if (path === 'params.comissaoIncidencia')
          ct.opcao.comissao.incidencia = ct.params.comissaoIncidencia;
        if (path === 'params.comissaoBase') ct.opcao.comissao.baseCalculo = ct.params.comissaoBase;
        if (path === 'params.comissaoPrazo')
          ct.opcao.comissao.prazoApuracao = ct.params.comissaoPrazo;
        if (path === 'params.condicoesExtras') ct.opcao.condicoesExtras = ct.params.condicoesExtras;
        aplicarCondicoes(ct);
      }
      changed();
    });
    tabEl.querySelector('#btn-limpar-cond-ev')?.addEventListener('click', () => {
      ct.params.condicaoPagamentoEvento = '';
      const el = tabEl.querySelector('[data-bind="params.condicaoPagamentoEvento"]');
      if (el) el.value = '';
      changed();
      toast('Texto automático de parcelamento mensal ativado!');
    });
    tabEl.querySelector('#modelo').onchange = async (e) => {
      if (
        !(await confirmDialog(
          'Trocar o modelo vai recarregar todas as cláusulas (edições manuais nas cláusulas serão perdidas). Continuar?',
          { ok: 'Trocar' }
        ))
      ) {
        e.target.value = ct.modeloId;
        return;
      }
      try { trocarModelo(ct, e.target.value); }
      catch (error) { e.target.value = ct.modeloId; toast(error.message, 'warn'); return; }
      changed();
      tabCondicoes();
    };
  }

  // ---------------------------------------------------------------- Cláusulas
  function tabClausulas() {
    const refs = numerarClausulas(ct.clausulas);
    if (contractIsLocked(ct)) ct.clausulas.forEach((c) => openCl.add(c.id));
    tabEl.innerHTML = `
      <div class="box" style="margin-bottom:12px;background:rgba(15,23,42,.03);border:1px dashed var(--line)">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div>
            <b style="font-size:13px">📤 Subir ou Colar Qualquer Contrato</b>
            <div class="small muted">Anexe um PDF externo pronto ou cole o texto completo de qualquer minuta para converter em cláusulas.</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <label class="btn btn-sm" style="cursor:pointer">${ICON.upload} ${ct.arquivoExterno ? 'Trocar PDF/Imagem' : 'Subir PDF/Imagem'}<input type="file" id="up-ext-cl" accept="application/pdf,image/*" style="display:none"></label>
            ${ct.arquivoExterno ? `<button class="btn btn-sm btn-danger" data-act="rm-ext">${ICON.trash} Remover anexo</button>` : ''}
            <button class="btn btn-sm btn-dark" data-act="paste-text">✍️ Colar Texto de Minuta</button>
          </div>
        </div>
        ${
          ct.arquivoExterno
            ? `<div class="small" style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line);display:flex;justify-content:space-between;align-items:center">
          <span>📎 Arquivo anexado: <b>${esc(ct.arquivoExterno.nome)}</b></span>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="chk-use-ext" ${ct.usarArquivoExterno ? 'checked' : ''}> Usar este arquivo como documento principal</label>
        </div>`
            : ''
        }
      </div>
      <div class="note info" style="margin-bottom:12px">${ICON.sparkle}<span>As variáveis entre <b>{{ }}</b> são preenchidas sozinhas (valores, datas, extenso, <b>{{nomeEvento}}</b>, <b>{{dataEvento}}</b>, <b>{{taxaRompimentoTxt}}</b>). <b>{{n}}</b> é o número da cláusula. Desligue o que não se aplica.</span></div>
      <div class="contract-review-card box" style="margin-bottom:18px"><span class="small muted">REVISÃO DO ESCOPO E DA COMUNICAÇÃO</span><h3>Um acordo claro para cada projeto.</h3><p class="small">Inclua regras de aprovações, ajustes, mídia e autorizações específicas. O modelo médico acrescenta identificação profissional e revisão técnica.</p><label><input type="checkbox" id="contract-medical" ${ct.pacoteRevisao?.medico || ct.modeloId?.startsWith('medico_') ? 'checked' : ''}> Este projeto é de publicidade médica</label><div style="margin-top:14px"><button class="btn btn-dark" id="contract-apply-pack">Revisar cláusulas deste rascunho</button></div><p class="small muted">A versão anterior das cláusulas substituídas é arquivada. Revise as minutas com sua assessoria jurídica antes do uso.</p></div>
      <div id="cls">${ct.clausulas
        .map(
          (cl, i) => `<div class="clause ${cl.ativo ? '' : 'off'}" data-c="${i}">
        <div class="clause-h"><label class="switch"><input type="checkbox" data-f="ativo" ${cl.ativo ? 'checked' : ''}><i></i></label>
          <span class="num">${cl.ativo ? `${refs[cl.id]}ª` : '—'}</span><span class="t" data-toggle>${esc(cl.titulo)}</span>
          <button class="btn btn-ghost btn-icon btn-sm" data-mv="-1">${ICON.up}</button><button class="btn btn-ghost btn-icon btn-sm" data-mv="1">${ICON.down}</button><button class="btn btn-ghost btn-icon btn-sm" data-toggle>${ICON.pen}</button></div>
        ${
          openCl.has(cl.id)
            ? `<div class="clause-b"><input class="in" data-f="titulo" value="${esc(cl.titulo)}" style="margin-bottom:6px"><textarea class="in" data-f="texto">${esc(cl.texto)}</textarea>
          <div style="display:flex;justify-content:space-between;margin-top:6px"><button class="btn btn-sm" data-reset>${ICON.refresh} Restaurar padrão</button>${cl.custom ? `<button class="btn btn-sm btn-danger" data-rm>${ICON.trash} Remover</button>` : ''}</div></div>`
            : ''
        }
      </div>`
        )
        .join('')}</div>
      <div class="add-row"><button class="btn" data-act="add">${ICON.plus} Nova cláusula</button><button class="btn btn-ghost" data-act="restore">${ICON.refresh} Restaurar todas do modelo</button></div>`;
    const legalCard = document.createElement('div');
    legalCard.className = 'note info';
    legalCard.style.marginBottom = '16px';
    legalCard.innerHTML = `<div><b>Minutas revisadas · novembro/2026</b><p>Revise pagamento, cancelamento, contas, direitos autorais e proteção de dados. Aplicar substitui as cláusulas do rascunho e arquiva a versão anterior. Contratos enviados ou assinados exigem aditivo.</p><button class="btn btn-sm" id="contract-legal-review">Aplicar minuta revisada ao rascunho</button> <a href="docs/REVISAO-CONTRATOS-PLANOS.html" target="_blank" rel="noopener">Ver revisão e fontes</a></div>`;
    tabEl.querySelector('#cls').before(legalCard);
    legalCard.querySelector('button').onclick = async () => {
      if (!(await confirmDialog('Substituir as cláusulas deste rascunho pela minuta revisada e arquivar o texto anterior?', { ok: 'Aplicar minuta' }))) return;
      try { revisarContratoRascunho(ct); changed(); tabClausulas(); toast('Minuta aplicada. Confira as condições antes da assinatura.'); }
      catch (error) { toast(error.message, 'warn'); }
    };
    tabEl.querySelector('#contract-apply-pack').onclick = () => {
      try {
        applyContractPack(ct, { medical: tabEl.querySelector('#contract-medical').checked });
        changed();
        tabClausulas();
        toast('Cláusulas atualizadas no rascunho. Revise o conteúdo antes de enviar.');
      } catch (error) {
        toast(error.message, 'warn');
      }
    };
    tabEl.querySelector('#up-ext-cl')?.addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 12 * 1024 * 1024) return toast('Arquivo muito grande (máx. 12 MB).', 'err');
      ct.arquivoExterno = { nome: f.name, tipo: f.type, data: await fileToDataURL(f) };
      ct.usarArquivoExterno = true;
      changed();
      tabClausulas();
      toast('Arquivo do contrato carregado!');
    });
    tabEl.querySelector('[data-act="rm-ext"]')?.addEventListener('click', () => {
      ct.arquivoExterno = null;
      ct.usarArquivoExterno = false;
      changed();
      tabClausulas();
    });
    tabEl.querySelector('#chk-use-ext')?.addEventListener('change', (e) => {
      ct.usarArquivoExterno = e.target.checked;
      changed();
    });
    tabEl.querySelector('[data-act="paste-text"]')?.addEventListener('click', () => {
      const m = modal(
        'Colar Minuta / Texto de Qualquer Contrato',
        `
        <p class="muted" style="margin-top:0">Cole abaixo o texto completo do contrato. O sistema dividirá automaticamente pelas cláusulas ("CLÁUSULA...") ou criará cláusulas editáveis mantendo a formatação A4 da Fizgo.</p>
        <textarea class="in" id="raw-minuta" rows="12" placeholder="CLÁUSULA 1 - DO OBJETO..."></textarea>
      `,
        `<button class="btn" data-close>Cancelar</button><button class="btn btn-go" id="go-minuta">${ICON.check} Converter em Cláusulas</button>`
      );
      m.el.querySelector('#go-minuta').onclick = () => {
        const txt = m.el.querySelector('#raw-minuta').value.trim();
        if (!txt) return toast('Cole o texto da minuta.', 'warn');
        ct.clausulas = converterTextoEmClausulas(txt);
        ct.usarArquivoExterno = false;
        m.close();
        changed();
        tabClausulas();
        toast('Minuta convertida em cláusulas!');
      };
    });
    const cls = tabEl.querySelector('#cls');
    cls.addEventListener('input', (e) => {
      const i = Number(e.target.closest('[data-c]').dataset.c);
      const f = e.target.dataset.f;
      if (f === 'titulo' || f === 'texto') {
        ct.clausulas[i][f] = e.target.value;
        changed();
      }
    });
    cls.addEventListener('change', (e) => {
      if (e.target.dataset.f !== 'ativo') return;
      const i = Number(e.target.closest('[data-c]').dataset.c);
      ct.clausulas[i].ativo = e.target.checked;
      changed();
      tabClausulas();
    });
    cls.addEventListener('click', (e) => {
      const t = e.target.closest('[data-toggle],[data-mv],[data-reset],[data-rm]');
      if (!t) return;
      const i = Number(t.closest('[data-c]').dataset.c);
      const cl = ct.clausulas[i];
      if (t.dataset.toggle != null) {
        openCl.has(cl.id) ? openCl.delete(cl.id) : openCl.add(cl.id);
        tabClausulas();
        return;
      }
      if (t.dataset.mv) {
        const j = i + Number(t.dataset.mv);
        if (j < 0 || j >= ct.clausulas.length) return;
        [ct.clausulas[i], ct.clausulas[j]] = [ct.clausulas[j], ct.clausulas[i]];
      }
      if (t.dataset.reset != null) {
        const m = st.modelos.find((x) => x.id === ct.modeloId);
        const orig = m?.clausulas.find((x) => x.id === cl.id);
        if (orig) Object.assign(cl, { titulo: orig.titulo, texto: orig.texto });
      }
      if (t.dataset.rm != null) ct.clausulas.splice(i, 1);
      changed();
      tabClausulas();
    });
    tabEl.querySelector('[data-act="add"]').onclick = () => {
      const cl = {
        id: uid('cl'),
        titulo: 'NOVA CLÁUSULA',
        texto: 'Texto da cláusula. Use **negrito** e {{n}}.1. para subitens.',
        ativo: true,
        custom: true,
      };
      const idx = ct.clausulas.findIndex((x) => x.id === 'foro');
      ct.clausulas.splice(idx >= 0 ? idx : ct.clausulas.length, 0, cl);
      openCl.add(cl.id);
      changed();
      tabClausulas();
    };
    tabEl.querySelector('[data-act="restore"]').onclick = async () => {
      if (
        !(await confirmDialog(
          'Restaurar todas as cláusulas do modelo? Edições feitas neste contrato serão perdidas.',
          { ok: 'Restaurar' }
        ))
      )
        return;
      try { trocarModelo(ct, ct.modeloId); }
      catch (error) { toast(error.message, 'warn'); return; }
      changed();
      tabClausulas();
    };
  }

  // ---------------------------------------------------------------- Assinatura
  function signatarios() {
    const k = ct.contratante;
    const e = st.settings.empresa;
    const lista = [
      {
        nome: k.tipo === 'PF' ? k.nome : k.representante?.nome || k.nome,
        email: k.email,
        papel: ct.partes === 'emprego' ? 'Empregado(a)' : ct.partes === 'prestador' ? 'Contratada (prestador)' : 'Contratante',
      },
      { nome: e.representante, email: e.email, papel: ct.partes === 'emprego' ? 'Empregadora' : ct.partes === 'prestador' ? 'Contratante (Fizgo)' : 'Contratada (Fizgo)' },
    ];
    (ct.testemunhas || [])
      .filter((t) => t.nome)
      .forEach((t) => lista.push({ nome: t.nome, email: t.email || '', papel: 'Testemunha' }));
    return lista;
  }
  // Envio manual (sem token do Autentique)
  function secManual(c) {
    return `<div class="sec"><div class="sec-h"><div><h3>${ICON.send} Assinatura pelo Autentique</h3><p>3 passos: baixe o PDF, crie o documento no Autentique e avise ${equipe ? 'o prestador' : 'o cliente'}. <a href="#/config/autentique">Conecte o Autentique</a> para fazer tudo com 1 clique.</p></div></div>
        <div class="box" style="display:flex;flex-direction:column;gap:10px">
          <div class="steps-mini"><b>1</b><button class="btn btn-dark" data-act="pdf2">${ICON.download} Baixar PDF do contrato</button></div>
          <div class="steps-mini"><b>2</b><a class="btn" href="https://painel.autentique.com.br" target="_blank" rel="noopener">${ICON.sign} Abrir o Autentique</a></div>
          <div class="signers">${signatarios()
            .map(
              (x, i) =>
                `<div class="signer"><div><b>${esc(x.nome || '—')}</b><span>${esc(x.papel)}</span></div><span class="mono small">${esc(x.email || 'sem e-mail')}</span>${x.email ? `<button class="btn btn-sm btn-ghost" data-copy="${i}" title="Copiar e-mail">${ICON.copy}</button>` : ''}</div>`
            )
            .join('')}</div>
          <div class="steps-mini"><b>3</b><button class="btn btn-wa" data-act="wa">${ICON.whatsapp} Avisar ${equipe ? 'o prestador' : 'o cliente'} no WhatsApp</button></div>
          ${!equipe && c.kickoff && !ct.kickoffPago ? `<button class="btn" data-act="wa-kick">${ICON.wallet} Cobrar kickoff (${brlShort(c.kickoff)}) no WhatsApp</button>` : ''}
          <p class="small muted" style="margin:0">Quando o Autentique avisar que todos assinaram, baixe a via assinada e anexe abaixo: o contrato vira "Assinado".</p>
        </div></div>`;
  }
  // Envio e acompanhamento automáticos pelo Autentique
  function secAutentique(c) {
    const a = ct.autentique;
    const teste = st.settings.autentique.sandbox;
    if (!a) {
      const sig = signatariosAutentique(ct);
      return `<div class="sec"><div class="sec-h"><div><h3>${ICON.send} Assinatura pelo Autentique</h3><p>${st.settings.autentique.envioCliente === 'link' ? 'O Autentique gera o link de assinatura e você manda para o cliente no WhatsApp.' : 'O contrato vai em PDF para todos assinarem por e-mail ou WhatsApp.'}</p></div></div>
        <div class="box" style="display:flex;flex-direction:column;gap:10px">
          ${teste ? `<div class="note">${ICON.alert}<span><b>Modo teste ligado</b>: o documento não vale juridicamente. Desligue em <a href="#/config/autentique">Configurações → Autentique</a> para enviar de verdade.</span></div>` : ''}
          <div class="signers" style="margin:0">${sig.map((x) => `<div class="signer"><div><b>${esc(x.nome || '—')}</b><span>${esc(x.papel)}${x.via ? ` · via ${x.via}` : ''}</span></div>${x.faltando ? `<span class="small" style="color:var(--red);font-weight:700">falta ${esc(x.faltando)}</span>` : `<span class="mono small">${esc(x.signer.email || x.signer.phone || 'link')}</span>`}</div>`).join('')}</div>
          <button class="btn btn-go" data-act="aut-enviar">${ICON.send} ${teste ? 'Enviar teste' : 'Enviar para assinatura'} no Autentique</button>
          ${!equipe && c.kickoff && !ct.kickoffPago ? `<button class="btn" data-act="wa-kick">${ICON.wallet} Cobrar kickoff (${brlShort(c.kickoff)}) no WhatsApp</button>` : ''}
        </div></div>`;
    }
    const ass = a.assinaturas || [];
    const estado = (x) =>
      x.recusou
        ? `<span class="chip s-recusada">Recusou${x.motivo ? `: ${esc(x.motivo)}` : ''}</span>`
        : x.assinou
          ? `<span class="chip s-assinado">Assinou ${fmtDate(x.assinou.slice(0, 10))}</span>`
          : x.visualizou
            ? '<span class="chip s-enviada">Visualizou</span>'
            : '<span class="chip">Aguardando</span>';
    return `<div class="sec"><div class="sec-h"><div><h3>${ICON.send} Assinatura pelo Autentique ${a.sandbox ? '<span class="chip s-expirada">teste</span>' : ''}</h3><p>Enviado em ${fmtDate(a.enviadoEm.slice(0, 10))} · atualizado ${new Date(a.verificadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</p></div></div>
      <div class="box" style="display:flex;flex-direction:column;gap:10px">
        ${a.linkCliente && ct.status !== 'Assinado' && !ass.some((x) => x.visualizou || x.assinou) ? `<div class="note info">${ICON.whatsapp}<span>Pronto! Agora mande o link de assinatura para o cliente no WhatsApp.</span></div>` : ''}
        <div class="signers" style="margin:0">${ass.map((x, i) => `<div class="signer"><div><b>${esc(x.nome || x.email)}</b><span>${esc(x.email)}</span></div>${estado(x)}${x.link && !x.assinou ? `<button class="btn btn-sm btn-ghost" data-link="${i}" title="Copiar link de assinatura">${ICON.copy}</button>` : ''}</div>`).join('')}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-dark" data-act="aut-status">${ICON.refresh} Atualizar status</button>
          <a class="btn" href="${linkPainel(ct)}" target="_blank" rel="noopener">Abrir no Autentique</a>
          ${ct.status !== 'Assinado' ? `<button class="btn btn-wa" data-act="wa">${ICON.whatsapp} ${a.linkCliente ? 'Mandar link no WhatsApp' : equipe ? 'Avisar o prestador' : 'Avisar o cliente'}</button>` : ''}
          ${a.linkCliente && ct.status !== 'Assinado' ? `<button class="btn" data-act="copy-link">${ICON.copy} Copiar link</button>` : ''}
          ${!equipe && c.kickoff && !ct.kickoffPago ? `<button class="btn" data-act="wa-kick">${ICON.wallet} Cobrar kickoff</button>` : ''}
        </div>
        ${ct.status !== 'Assinado' ? `<button class="btn btn-ghost btn-sm btn-danger" data-act="aut-cancelar" style="align-self:flex-start">${ICON.trash} Cancelar envio</button>` : ''}
        ${ct.status === 'Assinado' && !ct.arquivoAssinado && a.arquivos?.signed ? `<a class="btn btn-sm" href="${esc(a.arquivos.signed)}" target="_blank" rel="noopener">${ICON.download} Via assinada no Autentique</a>` : ''}
      </div></div>`;
  }
  function comemorar() {
    if (window.confetti)
      window.confetti({
        particleCount: 160,
        spread: 90,
        origin: { y: 0.6 },
        colors: ['#00F07A', '#233C42', '#ffffff'],
      });
    toast('Contrato assinado! Bem-vindo(a) à Fizgo 🚀');
  }
  function tabAssinatura() {
    const c = calcOpcao(ct.opcao, ct.params);
    // Ao abrir a aba, confere o Autentique se a última consulta tem mais de 1 minuto
    if (
      ct.autentique?.id &&
      ct.status === 'Enviado' &&
      autentiqueAtivo() &&
      Date.now() - new Date(ct.autentique.verificadoEm).getTime() > 60000 &&
      !tabAssinatura.busy
    ) {
      tabAssinatura.busy = true;
      atualizarStatus(ct)
        .then(() => {
          if (ct.autentique?.concluidoAgora) {
            delete ct.autentique.concluidoAgora;
            comemorar();
          }
          changed();
          if (tab === 'assinatura') tabAssinatura();
        })
        .catch(() => {})
        .finally(() => {
          tabAssinatura.busy = false;
        });
    }
    tabEl.innerHTML = `
      <div class="sec"><div class="sec-h"><h3>${ICON.sign} Status</h3></div>
        <div class="fgrid">${field('Situação do contrato', `<select class="in" data-bind="status">${['Rascunho', 'Enviado', 'Assinado', 'Encerrado'].map((s) => `<option>${s}</option>`).join('')}</select>`, 'c12')}
        ${!equipe && c.kickoff ? `<div class="field c12">${sw('kickoffPago', `Kickoff de ${brlShort(c.kickoff)} recebido`)}</div>` : ''}</div></div>
      <div class="sec"><div class="sec-h"><h3>${ICON.users} Testemunhas</h3></div>
        <div class="fgrid">
          ${field('Testemunha 1', inp('testemunhas.0.nome'), 'c5')}${field('CPF', inp('testemunhas.0.cpf'), 'c3')}${field('E-mail (Autentique)', inp('testemunhas.0.email'), 'c4')}
          ${field('Testemunha 2', inp('testemunhas.1.nome'), 'c5')}${field('CPF', inp('testemunhas.1.cpf'), 'c3')}${field('E-mail (Autentique)', inp('testemunhas.1.email'), 'c4')}
        </div></div>
      ${autentiqueAtivo() ? secAutentique(c) : secManual(c)}
      <div class="sec"><div class="sec-h"><div><h3>${ICON.clip} Contrato assinado</h3><p>Guarde aqui a via assinada (PDF).</p></div></div>
        <div class="box">${
          ct.arquivoAssinado
            ? `<div style="display:flex;gap:8px;align-items:center;justify-content:space-between"><span class="small"><b>${esc(ct.arquivoAssinado.nome)}</b></span><span><button class="btn btn-sm" data-act="dl">${ICON.download}</button><button class="btn btn-sm btn-danger" data-act="rmf">${ICON.trash}</button></span></div>`
            : `<input type="file" accept="application/pdf,image/*" id="up" class="in">`
        }</div></div>
      ${
        c.temMensal && ct.partes !== 'emprego'
          ? `<div class="sec"><div class="sec-h"><h3>${ICON.clock} Linha do tempo</h3></div><div class="box small" style="display:grid;gap:6px">
        <div>Início: <b>${fmtDate(ct.dataInicio)}</b></div>
        <div>Fim do período sem fidelidade: <b>${fmtDate(addMonths(ct.dataInicio, ct.params.mesesSemFidelidade))}</b></div>
        <div>Fim da vigência / renovação: <b>${fmtDate(addMonths(ct.dataInicio, ct.params.prazoMeses))}</b></div>
        <div>Reajuste IGP-M a partir de: <b>${fmtDate(addMonths(ct.dataInicio, 12))}</b></div></div></div>
      <div class="sec"><div class="sec-h"><div><h3>${ICON.trending} Reajuste anual</h3><p>Informe o IGP-M acumulado de 12 meses. O contrato assinado não muda; a nova mensalidade passa a valer no painel.</p></div></div>
        <div class="box"><div class="in-group"><div class="suffix" data-s="%" style="flex:1"><input class="in" type="number" step="0.01" id="igpm" placeholder="Ex.: 4,5"></div><button class="btn btn-dark" data-act="reajustar">Aplicar reajuste</button></div>
          <div class="small muted" id="reaj-prev" style="margin-top:6px">Mensalidade atual: <b>${brlShort(ct.mensalidadeVigente || c.final)}</b></div>
          ${(ct.reajustes || []).length ? `<div class="small" style="margin-top:8px">${ct.reajustes.map((r) => `<div>${fmtDate(r.data)}: ${pct(r.pct)} · ${brlShort(r.de)} → <b>${brlShort(r.para)}</b></div>`).join('')}</div>` : ''}</div></div>`
          : ''
      }
      <div class="sec">
        <div class="sec-h"><h3>🗑️ Excluir Contrato</h3></div>
        <div class="box" style="border:1px dashed var(--red);background:rgba(239,68,68,0.06);padding:14px;border-radius:10px">
          <p style="margin:0 0 10px;color:var(--red);font-size:13px;line-height:1.4">Deseja excluir este contrato permanentemente? Se foi gerado a partir de uma proposta, a proposta voltará a ficar disponível para gerar novo contrato.</p>
          <button class="btn btn-danger" data-act="excluir" style="width:100%">${ICON.trash} Excluir contrato definitivamente</button>
        </div>
      </div>`;
    const issues = contractIssues(ct, st.settings);
    if (ct.status === 'Rascunho' && issues.length) {
      const warning = document.createElement('div');
      warning.className = 'note';
      warning.innerHTML = `<div><b>Complete antes de enviar para assinatura</b><ul>${issues.map(issue => `<li>${esc(issue)}</li>`).join('')}</ul></div>`;
      tabEl.prepend(warning);
    }
    if (contractIsLocked(ct)) {
      const statusSelect = tabEl.querySelector('[data-bind="status"]');
      if (statusSelect)
        [...statusSelect.options]
          .filter((option) => option.value === 'Rascunho')
          .forEach((option) => (option.disabled = true));
    }
    bind(tabEl, ct, (path) => {
      if (path === 'status' && ct.status === 'Assinado') {
        ct.assinadoEm ||= new Date().toISOString();
        comemorar();
      }
      changed();
    });
    tabEl.querySelector('[data-act="pdf2"]')?.addEventListener('click', baixar);
    const enviarWa = (chave) => {
      const m = mensagemContrato(ct, chave);
      window.open(waLink(m.tel, m.texto), '_blank');
    };
    tabEl.querySelector('[data-act="wa"]')?.addEventListener('click', () => {
      enviarWa(ct.autentique?.linkCliente ? 'assinatura' : 'contrato');
      if (ct.status === 'Rascunho') {
        ct.status = 'Enviado';
        ct.enviadoEm = new Date().toISOString();
        changed();
        tabAssinatura();
      }
    });
    const ocupado = async (btn, fn) => {
      btn.disabled = true;
      try {
        await fn();
      } catch (err) {
        toast(err.message, 'err', 6000);
      }
      btn.disabled = false;
    };
    tabEl.querySelector('[data-act="aut-enviar"]')?.addEventListener('click', (e) =>
      ocupado(e.currentTarget, async () => {
        const teste = st.settings.autentique.sandbox;
        if (
          !(await confirmDialog(
            `${teste ? 'Enviar um <b>teste</b>' : 'Enviar'} o contrato ${esc(ct.numero)} para assinatura no Autentique? ${st.settings.autentique.envioCliente === 'link' ? 'Depois é só mandar o link para o cliente no WhatsApp.' : 'Todos os signatários recebem o convite.'}`,
            { ok: 'Enviar' }
          ))
        )
          return;
        await enviarContrato(ct);
        changed();
        tabAssinatura();
        toast(teste ? 'Teste enviado ao Autentique!' : 'Contrato enviado para assinatura!');
      })
    );
    tabEl.querySelector('[data-act="aut-status"]')?.addEventListener('click', (e) =>
      ocupado(e.currentTarget, async () => {
        await atualizarStatus(ct);
        if (ct.autentique.concluidoAgora) {
          delete ct.autentique.concluidoAgora;
          comemorar();
        }
        changed();
        tabAssinatura();
      })
    );
    tabEl.querySelector('[data-act="aut-cancelar"]')?.addEventListener('click', (e) =>
      ocupado(e.currentTarget, async () => {
        if (
          !(await confirmDialog(
            'Cancelar o envio? O documento é removido do Autentique e você pode enviar de novo depois de ajustar o contrato.',
            { ok: 'Cancelar envio', danger: true }
          ))
        )
          return;
        await cancelarEnvio(ct);
        changed();
        tabAssinatura();
        toast('Envio cancelado.', 'warn');
      })
    );
    tabEl
      .querySelectorAll('[data-link]')
      .forEach(
        (b) =>
          (b.onclick = () =>
            navigator.clipboard
              .writeText(ct.autentique.assinaturas[b.dataset.link].link)
              .then(() => toast('Link de assinatura copiado!')))
      );
    tabEl
      .querySelector('[data-act="copy-link"]')
      ?.addEventListener('click', () =>
        navigator.clipboard
          .writeText(ct.autentique.linkCliente)
          .then(() => toast('Link de assinatura copiado!'))
      );
    tabEl
      .querySelector('[data-act="wa-kick"]')
      ?.addEventListener('click', () => enviarWa('kickoff'));
    tabEl.querySelectorAll('[data-copy]').forEach(
      (b) =>
        (b.onclick = () => {
          navigator.clipboard
            .writeText(signatarios()[b.dataset.copy].email)
            .then(() => toast('E-mail copiado!'));
        })
    );
    const igpm = tabEl.querySelector('#igpm');
    const atual = ct.mensalidadeVigente || c.final;
    igpm?.addEventListener('input', () => {
      tabEl.querySelector('#reaj-prev').innerHTML =
        `Mensalidade atual: <b>${brlShort(atual)}</b>${num(igpm.value) ? ` → nova: <b>${brl(round2(atual * (1 + num(igpm.value) / 100)))}</b>` : ''}`;
    });
    tabEl.querySelector('[data-act="reajustar"]')?.addEventListener('click', async () => {
      const v = num(igpm.value);
      if (!v) return toast('Informe o percentual do IGP-M.', 'warn');
      const para = round2(atual * (1 + v / 100));
      if (
        !(await confirmDialog(
          `Reajustar em ${pct(v)}: mensalidade de ${brl(atual)} para ${brl(para)}?`,
          { ok: 'Aplicar reajuste' }
        ))
      )
        return;
      ct.mensalidadeVigente = para;
      (ct.reajustes ||= []).push({ data: today(), pct: v, de: atual, para });
      changed();
      tabAssinatura();
      toast('Reajuste aplicado ao contrato.');
    });
    tabEl.querySelector('#up')?.addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 8 * 1024 * 1024) return toast('Arquivo muito grande (máx. 8 MB).', 'err');
      ct.arquivoAssinado = { nome: f.name, tipo: f.type, data: await fileToDataURL(f) };
      if (ct.status !== 'Assinado') {
        ct.status = 'Assinado';
        ct.assinadoEm = new Date().toISOString();
      }
      changed();
      tabAssinatura();
      toast('Via assinada anexada.');
    });
    tabEl.querySelector('[data-act="dl"]')?.addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = ct.arquivoAssinado.data;
      a.download = ct.arquivoAssinado.nome;
      a.click();
    });
    tabEl.querySelector('[data-act="rmf"]')?.addEventListener('click', () => {
      ct.arquivoAssinado = null;
      changed();
      tabAssinatura();
    });
  }

  const TABFN = {
    contratante: tabContratante,
    plano: tabPlano,
    condicoes: tabCondicoes,
    clausulas: tabClausulas,
    autorizacoes: () => renderAuthorizationTab(tabEl, ct, st, changed),
    valores: tabValoresEquipe,
    assinatura: tabAssinatura,
  };
  const showTab = (k) => {
    tab = k;
    main
      .querySelectorAll('#tabs button')
      .forEach((b) => b.classList.toggle('on', b.dataset.tab === k));
    TABFN[k]();
    if (contractIsLocked(ct) && !['assinatura', 'autorizacoes'].includes(k)) {
      tabEl.querySelectorAll('input,textarea,select,button').forEach((el) => (el.disabled = true));
      const note = document.createElement('div');
      note.className = 'note info';
      note.innerHTML =
        '<span>Documento enviado ou concluído. Crie uma nova minuta para revisar o conteúdo sem alterar esta versão.</span><button class="btn btn-sm" id="contract-new-version">Criar nova minuta</button>';
      tabEl.prepend(note);
      note.querySelector('button').onclick = () => {
        const draft = clone(ct);
        const originalId = ct.id;
        for (const key of [
          'autentique',
          'arquivoAssinado',
          'assinadoEm',
          'documentoCongeladoEm',
          'enviadoEm',
          'autorizacaoImagem',
          'linkAssinatura',
        ])
          delete draft[key];
        Object.assign(draft, {
          id: uid('ct'),
          numero: store.nextNumero('contratos', equipe ? 'COLAB' : 'CT'),
          status: 'Rascunho',
          origemContratoId: originalId,
          criadoEm: new Date().toISOString(),
        });
        store.upsert('contratos', draft);
        location.hash = '#/contrato/' + draft.id;
      };
    }
    tabEl.scrollTop = 0;
    const i = ABAS.findIndex((t) => t[0] === k);
    main.querySelector('[data-nav="-1"]').style.visibility = i ? 'visible' : 'hidden';
    main.querySelector('[data-nav="1"]').style.visibility =
      i < ABAS.length - 1 ? 'visible' : 'hidden';
  };
  const nome = () =>
    `[${slug(ct.contratante.nomeFantasia || ct.contratante.nome || 'CLIENTE').toUpperCase()}] CONTRATO ${ct.numero}`;
  async function baixar() {
    const original = ct.arquivoAssinado?.data || ct.autentique?.arquivos?.signed;
    if (original) {
      const a = document.createElement('a');
      a.href = original;
      a.download = ct.arquivoAssinado?.nome || `${nome()}-assinado.pdf`;
      a.target = '_blank';
      a.rel = 'noopener';
      a.click();
      return;
    }
    if (ct.arquivoExterno && ct.usarArquivoExterno) {
      const a = document.createElement('a');
      a.href = ct.arquivoExterno.data;
      a.download = ct.arquivoExterno.nome || `${nome()}.pdf`;
      a.click();
      return;
    }
    if (!pages.length) pages = await renderContrato(ct, store.state);
    exportPDF(pages, nome());
  }

  const excluirContrato = async () => {
    const msg = `Excluir permanentemente o contrato ${ct.numero}? Esta ação não pode ser desfeita.`;
    if (!(await confirmDialog(msg, { ok: 'Excluir Contrato', danger: true }))) return;
    if (ct.propostaId) {
      const prop = store.find('propostas', ct.propostaId);
      if (prop && prop.contratoId === ct.id) {
        prop.contratoId = '';
        store.upsert('propostas', prop);
      }
    }
    store.remove('contratos', ct.id);
    toast('Contrato excluído com sucesso.');
    location.hash = listaUrl;
  };

  main.addEventListener('click', (e) => {
    if(e.target.closest('[data-act="new-receipt"]')){
      e.preventDefault();const receipt=newReceipt(store.state,{contratoId:ct.id});store.upsert('recibos',receipt);location.hash=`#/recibo/${receipt.id}`;return;
    }
    const b = e.target.closest('[data-act="excluir"]');
    if (b) {
      e.preventDefault();
      excluirContrato();
    }
    const onbBtn = e.target.closest('[data-act="go-onb"]');
    if (onbBtn) {
      e.preventDefault();
      let onb = (store.state.onboardings || []).find(
        (o) => o.contratoId === ct.id || (ct.clienteId && o.clienteId === ct.clienteId)
      );
      if (!onb)
        onb = novoOnboarding({ clienteId: ct.clienteId, contratoId: ct.id, tipo: 'onboarding' });
      location.hash = `#/onboarding/${onb.id}`;
    }
  });

  main.querySelector('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) showTab(b.dataset.tab);
  });
  main.querySelectorAll('[data-nav]').forEach(
    (b) =>
      (b.onclick = () => {
        const i = ABAS.findIndex((t) => t[0] === tab) + Number(b.dataset.nav);
        if (ABAS[i]) showTab(ABAS[i][0]);
      })
  );
  main.querySelectorAll('[data-z]').forEach(
    (b) =>
      (b.onclick = () => {
        zoom = Math.min(1.4, Math.max(0.3, (zoom || 1) + Number(b.dataset.z) * 0.1));
        const d = pv.querySelector('.fz-doc');
        if (d) d.style.zoom = zoom;
        main.querySelector('#zv').textContent = `${Math.round(zoom * 100)}%`;
      })
  );
  main.querySelector('.pv-bar [data-act="pdf"]').onclick = baixar;
  main.querySelector('.pv-bar [data-act="print"]').onclick = async () => {
    if (!pages.length) pages = await renderContrato(ct, store.state);
    printPages(pages);
  };
  const onResize = debounce(() => {
    zoom = fitZoom();
    const d = pv.querySelector('.fz-doc');
    if (d) d.style.zoom = zoom;
  }, 200);
  window.addEventListener('resize', onResize);
  cleanup = () => window.removeEventListener('resize', onResize);

  main.querySelector('#st-chip').innerHTML = statusChip(ct.status);
  showTab(tab);
  preview();
}
