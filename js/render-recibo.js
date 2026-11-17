import { esc, brl, reaisExtenso, fmtDate } from './util.js';
import { documentLogo } from './logo.js';
import { documentStyle } from './branding.js';
import { ensureFonts, paginate } from './paginate.js';

export function receiptBlocks(r, settings) {
  const cfg = settings.recibos || {},
    e = settings.empresa || {};
  const vars = {
    pagador: r.pagador?.nome || '[pagador]',
    documentoPagador: r.pagador?.documento || '[CPF/CNPJ]',
    valor: brl(r.valor),
    valorExtenso: reaisExtenso(r.valor),
    referencia: r.referencia || '[referência do pagamento]',
    formaPagamento: r.formaPagamento || '[forma de pagamento]',
    dataPagamento: fmtDate(r.dataPagamento),
    localPagamento: r.localPagamento || '[local]',
    empresa: e.razaoSocial || e.nomeFantasia || '[recebedor]',
  };
  const statement = String(
    cfg.texto ||
      'Recebemos de {pagador}, documento {documentoPagador}, o valor de {valor} ({valorExtenso}), referente a {referencia}, em {dataPagamento}, por {formaPagamento}, no local {localPagamento}.',
  ).replace(/\{(\w+)\}/g, (match, key) => vars[key] ?? match);
  const lines = (text) => esc(text || '').replace(/\n/g, '<br>');
  return [
    {
      html: `<div class="receipt-heading"><span>${r.status === 'Rascunho' ? 'RASCUNHO · AINDA NÃO EMITIDO' : r.status === 'Cancelado' ? 'CANCELADO' : 'COMPROVANTE DE RECEBIMENTO'}</span><h1>${esc(cfg.titulo || 'Recibo de pagamento')}</h1><strong>${brl(r.valor)}</strong><p>${esc(reaisExtenso(r.valor))}</p></div>`,
      keep: true,
    },
    {
      html: `<div class="receipt-parties"><article><span>RECEBIDO DE</span><h3>${esc(r.pagador?.nome || 'A informar')}</h3><p>CPF/CNPJ: ${esc(r.pagador?.documento || 'A informar')}</p></article><article><span>RECEBEDOR</span><h3>${esc(e.razaoSocial || e.nomeFantasia || 'A informar')}</h3><p>CPF/CNPJ: ${esc(e.cnpj || 'A informar')}<br>${esc([e.cidade, e.uf].filter(Boolean).join('/'))}</p></article></div>`,
    },
    { html: `<div class="blk receipt-statement"><p>${lines(statement)}</p></div>` },
    {
      html: `<div class="receipt-details"><p><b>Data do pagamento</b><span>${fmtDate(r.dataPagamento)}</span></p><p><b>Forma de pagamento</b><span>${esc(r.formaPagamento)}</span></p><p><b>Referência / competência</b><span>${esc(r.competencia || 'Conforme descrição')}</span></p>${r.identificadorPagamento ? `<p><b>Identificador do pagamento</b><span>${esc(r.identificadorPagamento)}</span></p>` : ''}</div>`,
    },
    ...(r.observacoes
      ? [{ html: `<div class="blk"><h4>Observações</h4><p>${lines(r.observacoes)}</p></div>` }]
      : []),
    ...(r.status === 'Cancelado'
      ? [
          {
            html: `<div class="receipt-cancelled"><b>Recibo cancelado em ${fmtDate(r.canceladoEm?.slice(0, 10))}</b><p>${lines(r.motivoCancelamento)}</p></div>`,
          },
        ]
      : []),
    {
      html: `<div class="receipt-signature"><p>${esc(r.localPagamento)}, ${fmtDate(r.dataPagamento)}.</p><div><i></i><strong>${esc(e.representante || e.razaoSocial || 'Recebedor')}</strong><span>${esc(cfg.assinatura || 'Assinatura do recebedor ou representante')}</span></div></div>`,
    },
  ];
}
export async function renderRecibo(r, state) {
  await ensureFonts();
  const settings = r.emissao || state.settings,
    cfg = settings.recibos || {},
    e = settings.empresa || {};
  const shell = `<section class="page contract receipt-document branded-document" data-doc-area="recibos" style="${documentStyle(settings, 'recibos')}"><header class="ct-head">${documentLogo(settings, { area: 'recibos', variant: 'escuro', altura: 34 })}<div><b>${esc(r.numero)}</b><span>${esc(r.status)}</span></div></header><div class="page-body">{{BODY}}</div><footer class="ct-foot"><span>${esc(e.nomeFantasia || e.razaoSocial)} · ${esc(e.cnpj)}</span><span>${esc(cfg.rodape || '')}</span><span>{{PG}} / {{TOT}}</span></footer></section>`;
  const pages = paginate(receiptBlocks(r, settings), () => shell.replace('{{BODY}}', ''));
  return pages.map((body, i) =>
    shell
      .replace('{{BODY}}', body)
      .replace('{{PG}}', i + 1)
      .replace('{{TOT}}', pages.length),
  );
}
