import { uid, today, clone, num, round2 } from './util.js';
import { calcOpcao } from './calc.js';

export const PAYMENT_METHODS = [
  'Pix',
  'Transferência bancária',
  'Dinheiro',
  'Cartão de crédito',
  'Cartão de débito',
  'Boleto',
  'Outro',
];
export function nextReceiptNumber(records, prefix = 'REC', date = today()) {
  const year = date.slice(0, 4),
    base = `${
      String(prefix)
        .replace(/[^a-z\d]/gi, '')
        .toUpperCase()
        .slice(0, 10) || 'REC'
    }-${year}-`;
  const sequence =
    records.reduce((max, r) => {
      const tail = String(r.numero || '').startsWith(base)
        ? String(r.numero).slice(base.length)
        : '';
      return /^\d+$/.test(tail) ? Math.max(max, Number(tail)) : max;
    }, 0) + 1;
  return base + String(sequence).padStart(4, '0');
}
export function newReceipt(state, { clienteId = '', contratoId = '' } = {}) {
  const ct = state.contratos.find((c) => c.id === contratoId),
    client =
      state.clientes.find((c) => c.id === (clienteId || ct?.clienteId)) || ct?.contratante || {};
  const values = ct?.opcao ? calcOpcao(ct.opcao, ct.params) : null;
  return {
    id: uid('rec'),
    numero: nextReceiptNumber(state.recibos || [], state.settings.recibos?.prefixo),
    status: 'Rascunho',
    clienteId: client.id || clienteId || ct?.clienteId || '',
    contratoId: ct?.id || '',
    pagador: {
      nome: client.nome || client.nomeFantasia || '',
      documento: client.documento || '',
      email: client.email || '',
      whatsapp: client.whatsapp || '',
    },
    valor: values ? (values.temMensal ? values.final : values.unicoTotal) : 0,
    referencia: ct ? `${ct.opcao?.nome || 'Serviços'} · contrato ${ct.numero}` : '',
    dataPagamento: today(),
    localPagamento: [state.settings.empresa.cidade, state.settings.empresa.uf]
      .filter(Boolean)
      .join('/'),
    formaPagamento: 'Pix',
    identificadorPagamento: '',
    competencia: '',
    observacoes: '',
    criadoEm: new Date().toISOString(),
    historico: [],
  };
}
const validDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value || '') &&
  !Number.isNaN(Date.parse(value + 'T12:00:00Z')) &&
  new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) === value;
export function receiptErrors(r, settings) {
  const e = settings.empresa || {},
    errors = [];
  if (!r.pagador?.nome?.trim()) errors.push('Informe o nome de quem pagou.');
  if (!r.pagador?.documento?.trim()) errors.push('Informe o CPF ou CNPJ de quem pagou.');
  if (!Number.isFinite(Number(r.valor)) || round2(num(r.valor)) < 0.01)
    errors.push('Informe um valor recebido de pelo menos R$ 0,01.');
  if (
    !Number.isSafeInteger(Math.round(num(r.valor) * 100)) ||
    Math.abs(num(r.valor) * 100 - Math.round(num(r.valor) * 100)) > 0.000001
  )
    errors.push('Use um valor válido com no máximo duas casas decimais.');
  if (!r.referencia?.trim()) errors.push('Descreva o pagamento recebido.');
  if (!validDate(r.dataPagamento) || r.dataPagamento > today())
    errors.push('Informe uma data válida de recebimento, até hoje.');
  if (!r.localPagamento?.trim()) errors.push('Informe o local do pagamento.');
  if (!PAYMENT_METHODS.includes(r.formaPagamento)) errors.push('Selecione a forma de pagamento.');
  if (!(e.razaoSocial || e.nomeFantasia)?.trim() || !e.cnpj?.trim())
    errors.push('Cadastre nome e CPF/CNPJ do recebedor em Configurações.');
  if (!e.representante?.trim())
    errors.push('Cadastre o nome do recebedor ou representante em Configurações.');
  if (String(r.referencia || '').length > 3000 || String(r.observacoes || '').length > 3000)
    errors.push('Use até 3.000 caracteres na referência e nas observações.');
  return errors;
}
export function issueReceipt(r, settings, confirmed = false) {
  if (r.status !== 'Rascunho') throw Error('Somente rascunhos podem ser emitidos.');
  const errors = receiptErrors(r, settings);
  if (errors.length) throw Error(errors.join(' '));
  if (!confirmed) throw Error('Confirme que o valor foi efetivamente recebido.');
  r.valor = round2(num(r.valor));
  r.emitidoEm = new Date().toISOString();
  r.status = 'Emitido';
  // Preserva o emissor, a marca e o texto usados na emissão.
  r.emissao = {
    empresa: clone(settings.empresa),
    personalizacao: clone(settings.personalizacao || {}),
    recibos: clone(settings.recibos || {}),
  };
  r.emissao.personalizacao.corPrincipal ||= '#233C42';
  r.emissao.personalizacao.corDestaque ||= '#00F07A';
  r.emissao.personalizacao.fonte ||= 'Nunito';
  (r.historico ||= []).push({ acao: 'Emitido', em: r.emitidoEm, valor: r.valor });
  return r;
}
export function cancelReceipt(r, reason) {
  if (r.status !== 'Emitido') throw Error('Somente recibos emitidos podem ser cancelados.');
  if (!reason?.trim()) throw Error('Informe o motivo do cancelamento.');
  r.status = 'Cancelado';
  r.canceladoEm = new Date().toISOString();
  r.motivoCancelamento = reason.trim().slice(0, 2000);
  (r.historico ||= []).push({ acao: 'Cancelado', em: r.canceladoEm, motivo: r.motivoCancelamento });
  return r;
}
export function duplicateReceipt(r, state) {
  const copy = newReceipt(state, { clienteId: r.clienteId, contratoId: r.contratoId });
  for (const key of [
    'pagador',
    'valor',
    'referencia',
    'formaPagamento',
    'competencia',
    'observacoes',
    'localPagamento',
  ])
    if (r[key] !== undefined) copy[key] = clone(r[key]);
  copy.origemId = r.id;
  return copy;
}
