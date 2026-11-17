import { calculateTraffic } from './traffic-model.js';
// Motor de preços: tudo que a proposta e o contrato mostram sai daqui,
// então os dois documentos sempre batem.
import { num, round2, brl, brlShort, inline } from './util.js';

export function bulletDoItem(item) {
  const qtd = Number(item.qtd) || 0;
  return String(item.bullet || item.nome || '').replace(/\{qtd\}/g, qtd);
}

export function calcOpcao(op, regras = {}) {
  const todasLinhas = (op.itens || []).map((i) => ({
    ...i,
    total: round2((Number(i.qtd) || 0) * num(i.preco)),
  }));
  const linhas = todasLinhas.filter((i) => !i.oculto);
  const mensais = linhas.filter((l) => l.cobranca !== 'unico');
  const unicos = linhas.filter((l) => l.cobranca === 'unico');
  const somaMensal = round2(mensais.reduce((a, l) => a + l.total, 0));
  const somaUnico = round2(unicos.reduce((a, l) => a + l.total, 0));

  const autoMensal =
    mensais.length > 0 ||
    (num(op.valorTabela) > 0 && unicos.length === 0 && !num(op.valorUnicoManual)) ||
    num(op.valorMensalFinalManual) > 0;
  const autoUnico = num(op.valorUnicoManual) > 0 || somaUnico > 0 || unicos.length > 0;

  // Permite ativar ou desligar explicitamente o Valor Mensal e o Pacote Fechado / Valor Único
  const temMensal = op.mensalAtivo !== undefined ? Boolean(op.mensalAtivo) : autoMensal;
  const temUnico = op.unicoAtivo !== undefined ? Boolean(op.unicoAtivo) : autoUnico;

  // Permite definir/ajustar o valor único (pacote fechado) manualmente ou pela soma dos itens
  const baseUnicoSoma =
    somaUnico > 0 ? somaUnico : !temMensal ? somaMensal || num(op.valorTabela) : 0;
  const unicoTotal = temUnico
    ? num(op.valorUnicoManual) > 0
      ? round2(num(op.valorUnicoManual))
      : round2(baseUnicoSoma)
    : 0;

  const pontualidade =
    temMensal && op.pontualidade !== false ? num(regras.descontoPontualidade) : 0;

  const baseMensalSoma = somaMensal > 0 ? somaMensal : !temUnico ? somaUnico : 0;
  let tabela = temMensal ? (op.precoModo === 'fixo' ? num(op.valorTabela) : baseMensalSoma) : 0;
  const d = op.desconto || { tipo: 'valor', valor: 0 };
  let desconto = temMensal
    ? round2(d.tipo === 'pct' ? (tabela * num(d.valor)) / 100 : num(d.valor))
    : 0;
  let cheia = temMensal ? Math.max(0, round2(tabela - desconto)) : 0; // mensalidade sem desconto de pontualidade
  let final = temMensal ? Math.max(0, round2(cheia - pontualidade)) : 0; // mensalidade paga em dia

  // Se o usuário definiu diretamente a mensalidade final ("demais meses"), garante o valor exato
  if (temMensal && num(op.valorMensalFinalManual) > 0) {
    final = round2(num(op.valorMensalFinalManual));
    cheia = round2(final + pontualidade);
    if (tabela < cheia) tabela = cheia;
    desconto = Math.max(0, round2(tabela - cheia));
  }

  // Condição de entrada / Escalonamento (ex.: 3 primeiros meses por 1 valor e os demais meses por outro valor)
  const ini = op.inicial || {};
  const inicialAtivo = Boolean(
    temMensal && ini.ativo && (num(ini.valor) > 0 || num(ini.valorFinal) > 0),
  );
  const inicialMeses = inicialAtivo ? Math.max(1, Math.round(num(ini.meses) || 3)) : 0;
  let inicialCheia = 0;
  let inicialFinal = 0;
  if (inicialMeses) {
    if (num(ini.valorFinal) > 0) {
      inicialFinal = round2(num(ini.valorFinal));
      inicialCheia = round2(inicialFinal + pontualidade);
    } else {
      inicialCheia = round2(num(ini.valor));
      inicialFinal = Math.max(0, round2(inicialCheia - pontualidade));
    }
  }

  // O kickoff é calculado sobre a primeira mensalidade (a de entrada, quando houver)
  const baseCheia = inicialMeses ? inicialCheia : cheia;
  const kickoffPct =
    baseCheia < num(regras.kickoffLimite) ? num(regras.kickoffPctAbaixo) : num(regras.kickoffPct);
  const kickoffBase =
    regras.kickoffBase === 'cheia' ? baseCheia : inicialMeses ? inicialFinal : final;
  const kickoff = temMensal && op.kickoff !== false ? round2((kickoffBase * kickoffPct) / 100) : 0;

  // Parcelamento / Divisão Mensal de Pacote Fechado (ex.: Festa Queijos e Vinhos - valor fechado dividido por mês)
  const parc = op.parcelamento || {};
  const formaUnico =
    parc.modo ||
    regras.formaPagamentoEvento ||
    (num(regras.parcelasEvento) > 1 ? 'parcelado_mensal' : 'entrada_saldo');
  const parcelasUnico = Math.max(1, Math.round(num(parc.parcelas || regras.parcelasEvento || 1)));
  const entradaUnicoManual = num(parc.entradaValor ?? regras.entradaEventoValor);
  const entradaPct = Math.max(0, Math.min(100, num(regras.entradaMaterialPct ?? 50)));
  const unicoEntrada =
    !temUnico ? 0 : formaUnico === 'avista' ? unicoTotal : formaUnico === 'parcelado_mensal'
      ? round2(Math.max(0, Math.min(unicoTotal, entradaUnicoManual)))
      : round2((unicoTotal * entradaPct) / 100);
  const unicoSaldo = Math.max(0, round2(unicoTotal - unicoEntrada));
  const valorParcelaUnico =
    !temUnico || !unicoSaldo ? 0 : num(parc.valorParcela || regras.valorParcelaEvento) > 0
      ? round2(num(parc.valorParcela || regras.valorParcelaEvento))
      : round2(unicoSaldo / parcelasUnico);
  const diaVencimentoUnico = num(parc.diaVencimento || regras.diaVencimento || 10);
  const parcelado = temUnico && formaUnico === 'parcelado_mensal';
  const diferencaParcelas = round2(unicoSaldo - valorParcelaUnico * parcelasUnico);
  const saldoUltimaParcela = round2(unicoSaldo - valorParcelaUnico * (parcelasUnico - 1));
  const erroParcelamento = parcelado && unicoSaldo > 0 && (
    valorParcelaUnico <= 0 || saldoUltimaParcela <= 0 ||
    Math.abs(diferencaParcelas) > Math.max(0.01, parcelasUnico * 0.005 + 0.000001)
  ) ? 'Revise o parcelamento: entrada e parcelas devem fechar o valor total do pacote.' : '';
  const ultimaParcelaUnico = parcelado && !erroParcelamento
    ? saldoUltimaParcela : valorParcelaUnico;
  const notaParcelamento = erroParcelamento || (parcelado && ultimaParcelaUnico !== valorParcelaUnico
    ? 'Última parcela de ' + brl(ultimaParcelaUnico) + ' para ajustar os centavos ao total do pacote.' : '');

  const bonusTotal = round2((op.bonus || []).reduce((a, b) => a + num(b.valor), 0));
  const economiaMes = temMensal ? Math.max(0, round2(tabela - final)) : 0;
  const meses = num(regras.prazoMeses) || 12;
  const mesesIniciais = Math.min(inicialMeses, meses);
  const primeiroAno = round2(
    kickoff + inicialFinal * mesesIniciais + final * (meses - mesesIniciais) + unicoTotal,
  );
  const investimentoInicial = round2(
    kickoff +
      (formaUnico === 'parcelado_mensal' ? unicoEntrada || valorParcelaUnico : unicoEntrada),
  );
  const verba = Math.max(0, ...linhas.map((l) => num(l.verba)));

  // Comissão / Taxa de Sucesso (% sobre ganhos / faturamento a partir de R$ X, ex.: Queijos e Vinhos acima de R$ 200.000,00)
  const com = op.comissao || {};
  const temComissao = Boolean(
    (com.ativo ?? regras.comissaoAtiva) && num(com.percentual ?? regras.comissaoPct) > 0,
  );
  const comissaoPct = temComissao ? num(com.percentual ?? regras.comissaoPct) : 0;
  const comissaoGatilho = round2(num(com.gatilhoValor ?? regras.comissaoGatilho ?? 0));
  const comissaoIncidencia = com.incidencia || regras.comissaoIncidencia || 'excedente'; // 'excedente' | 'total_atingido'
  const comissaoBase = (
    com.baseCalculo ||
    regras.comissaoBase ||
    'os ganhos / arrecadação bruta do evento ou campanha'
  ).trim();
  const comissaoPrazo = (
    com.prazoApuracao ||
    regras.comissaoPrazo ||
    'em até 05 (cinco) dias úteis após a apuração/fechamento dos resultados'
  ).trim();
  const condicoesExtras = (op.condicoesExtras || regras.condicoesExtras || '').trim();

  return {
    linhas,
    somaMensal,
    somaUnico,
    unicoTotal,
    unicoEntrada,
    unicoSaldo,
    formaUnico,
    parcelasUnico,
    valorParcelaUnico,
    ultimaParcelaUnico,
    notaParcelamento,
    erroParcelamento,
    diaVencimentoUnico,
    temMensal,
    temUnico,
    temComissao,
    comissaoPct,
    comissaoGatilho,
    comissaoIncidencia,
    comissaoBase,
    comissaoPrazo,
    condicoesExtras,
    tabela,
    desconto,
    cheia,
    pontualidade,
    final,
    kickoffPct,
    kickoffBase,
    kickoff,
    bonusTotal,
    economiaMes,
    economiaAno: round2(economiaMes * meses),
    primeiroAno,
    inicialMeses,
    inicialCheia,
    inicialFinal,
    investimentoInicial,
    meses,
    verba,
  };
}

// Lista de entregáveis (HTML inline) para proposta e contrato
export function entregaveis(op) {
  const list = (op.itens || []).filter((i) => !i.oculto).map((i) => inline(bulletDoItem(i)));
  String(op.escopoLivre || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean).forEach(x => list.push(inline(x)));
  (op.extras || []).filter((x) => String(x).trim()).forEach((x) => list.push(inline(x)));
  return list;
}

export function calcProjecao(p, mensalidade) {
  const result = calculateTraffic({
    investimentoMensal: p.verba,
    cplEstimado: p.cpl,
    taxaConversao: p.conversao,
    ticketMedio: p.ticket,
    honorarios: mensalidade,
    outrosCustos: 0,
  });
  return {
    verba: result.media,
    cpl: result.cpl ?? 0,
    conv: result.conversionRate ?? 0,
    ticket: result.ticket,
    leads: result.leads ?? 0,
    clientes: result.conversions ?? 0,
    receita: result.revenue ?? 0,
    investimento: result.investment,
    receitaSobreInvestimento:
      result.investment > 0 && result.revenue !== null ? result.revenue / result.investment : 0,
    dadosValidos: result.ready,
  };
}

// Substitui {variavel} nos avisos usando as regras comerciais
export function textoAviso(texto, regras) {
  const v = {
    ...regras,
    descontoPontualidade: brl(regras.descontoPontualidade),
    kickoffLimite: brl(regras.kickoffLimite),
    restoMaterialPct: 100 - num(regras.entradaMaterialPct),
  };
  return String(texto).replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? v[k] : m));
}

export { brl, brlShort };
