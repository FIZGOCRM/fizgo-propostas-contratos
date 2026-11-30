// Monta o contrato a partir dos dados da proposta aprovada + cadastro do cliente + regras.
import { linhasTabelaPrestador } from './contract-defaults.js';
import {
  esc,
  mdBlocks,
  brl,
  valorTxt,
  reaisExtenso,
  fmtDoc,
  fmtDate,
  dataExtenso,
  inteiroExtenso,
  numTxt,
  pct,
  num,
} from './util.js';
import { calcOpcao, entregaveis } from './calc.js';
import { documentLogo } from './logo.js';
import { documentStyle } from './branding.js';
import { paginate, ensureFonts } from './paginate.js';

export function enderecoTxt(c) {
  const p = [];
  if (c.logradouro)
    p.push(
      `${c.logradouro}${c.numero ? ', ' + c.numero : ''}${c.complemento ? ' - ' + c.complemento : ''}`
    );
  if (c.bairro) p.push(c.bairro);
  if (c.cep) p.push(`CEP ${c.cep}`);
  if (c.cidade) p.push(`${c.cidade}${c.uf ? '/' + c.uf : ''}`);
  return p.join(', ') + (p.length ? ' - Brasil' : '');
}

export function qualificacao(c) {
  const doc = fmtDoc(c.documento) || '[documento]';
  const end = enderecoTxt(c) || '[endereço]';
  if (c.tipo === 'PF')
    return `pessoa física, inscrita no CPF sob o nº ${doc}, residente e domiciliada na ${end}`;
  const rep = c.representante?.nome
    ? `neste ato representada por ${c.representante.nome}${c.representante.cpf ? `, inscrito(a) no CPF sob o nº ${fmtDoc(c.representante.cpf)}` : ''}`
    : 'neste ato representada na forma de seus atos constitutivos';
  return `pessoa jurídica de direito privado, inscrita no CNPJ sob o nº ${doc}, com sede na ${end}, ${rep}`;
}

export function camposFaltando(c) {
  const f = [];
  if (!c.nome) f.push('Nome / Razão social');
  if (!c.documento) f.push(c.tipo === 'PF' ? 'CPF' : 'CNPJ');
  if (!c.logradouro) f.push('Endereço');
  if (!c.cidade) f.push('Cidade');
  if (!c.cep) f.push('CEP');
  return f;
}

export function condicoes(ct) {
  const c = calcOpcao(ct.opcao, ct.params);
  return {
    mensal: c.temMensal,
    unico: c.temUnico,
    pontualidade: c.temMensal && c.pontualidade > 0,
    kickoff: c.kickoff > 0,
    comissao: c.temComissao,
  };
}

function tabelaPlano(ct, c) {
  const op = ct.opcao;
  const bonus = (op.bonus || []).filter((b) => b.nome);
  let valor = '';
  if (c.temMensal && c.inicialMeses) {
    valor += `<strong>${brl(c.inicialCheia)} mensais</strong> nos ${c.inicialMeses} primeiros meses${c.pontualidade ? ` <small>(<strong>${brl(c.inicialFinal)}</strong> com pontualidade)</small>` : ''}<br><br><strong>${brl(c.cheia)} mensais</strong> nos demais meses (a partir do ${c.inicialMeses + 1}º mês)${c.pontualidade ? `<br><small>(<strong>${brl(c.final)}</strong> com desconto de ${brl(c.pontualidade)} por pontualidade)</small>` : ''}`;
  } else if (c.temMensal) {
    valor += `<strong>${brl(c.cheia)} mensais</strong>${c.pontualidade ? `<br><small>(<strong>${brl(c.final)}</strong> com desconto de ${brl(c.pontualidade)} por pontualidade)</small>` : ''}`;
  }
  if (c.temUnico) {
    let subUnico = '';
    if (c.formaUnico === 'parcelado_mensal') {
      subUnico = `Pacote fechado${ct.params?.dataEvento ? ` (até ${fmtDate(ct.params.dataEvento)})` : ''} pago de forma mensal dividida: ${c.unicoEntrada > 0 ? `entrada de <strong>${brl(c.unicoEntrada)}</strong> + ` : ''}<strong>${c.parcelasUnico}x mensais de ${brl(c.valorParcelaUnico)}</strong> (vencimento todo dia ${c.diaVencimentoUnico}). ${esc(c.notaParcelamento)}`;
    } else if (c.formaUnico === 'avista') {
      subUnico = `Pacote fechado à vista na assinatura${ct.params?.dataEvento ? ` (evento até ${fmtDate(ct.params.dataEvento)})` : ''}`;
    } else if (ct.modeloId === 'pacote_evento' || ct.params?.nomeEvento) {
      subUnico = `Pacote fechado${ct.params?.dataEvento ? ` (até ${fmtDate(ct.params.dataEvento)})` : ''} — ${pct(ct.params.entradaMaterialPct)} entrada (${brl(c.unicoEntrada)}) + saldo de ${brl(c.unicoSaldo)}`;
    } else {
      subUnico = `valor único (${pct(ct.params.entradaMaterialPct)} entrada + saldo na entrega)`;
    }
    valor += `${valor ? '<br><br>' : ''}<strong>${brl(c.unicoTotal)} (Valor Fechado)</strong><br><small>${subUnico}</small>`;
  }
  if (c.temComissao) {
    const gatilhoDesc =
      c.comissaoGatilho > 0
        ? `a partir de <strong>${brl(c.comissaoGatilho)}</strong> (${c.comissaoIncidencia === 'total_atingido' ? 'incidente sobre o total ao atingir a meta' : 'incidente sobre o valor que ultrapassar a meta'})`
        : 'incidente sobre os resultados apurados';
    valor += `${valor ? '<br><br>' : ''}<strong>+ ${pct(c.comissaoPct)} sobre ganhos / resultados</strong><br><small>${gatilhoDesc} — Base: ${esc(c.comissaoBase)}${c.comissaoPrazo ? ` (${esc(c.comissaoPrazo)})` : ''}</small>`;
  }
  if (c.condicoesExtras) {
    valor += `${valor ? '<br><br>' : ''}<small><strong>Condições adicionais:</strong> ${esc(c.condicoesExtras)}</small>`;
  }
  return `<table class="ct-table"><thead><tr><th>Plano / Pacote</th><th>Descrição do serviço</th><th>Valor & Condição</th></tr></thead>
    <tbody><tr><td><strong>${esc(op.nome)}</strong>${ct.params?.nomeEvento ? `<br><small style="color:var(--green-d);font-weight:700">${esc(ct.params.nomeEvento)}</small>` : ''}</td><td><ul>${entregaveis(
      op
    )
      .map((i) => `<li>${i}</li>`)
      .join('')}</ul>
    ${bonus.length ? `<div class="ct-bonus">Bônus inclusos, sem custo adicional: ${bonus.map((b) => esc(b.nome)).join(', ')}.</div>` : ''}</td>
    <td>${valor}</td></tr></tbody></table>`;
}

const exceto = (c, valor) =>
  c.inicialMeses
    ? `, exceto nos ${numTxt(c.inicialMeses)} primeiros meses de vigência, em que será de ${valorTxt(valor)} mensais, passando ao valor integral nos demais meses (a partir do ${c.inicialMeses + 1}º mês)`
    : '';

export function buildVars(ct, settings) {
  const e = settings.empresa;
  const r = ct.params || {};
  const c = calcOpcao(ct.opcao, r);
  const k = ct.contratante;
  const basePacote = c.unicoTotal || c.cheia * (num(r.prazoMeses) || 1);
  const trTipo = r.taxaRompimentoTipo || 'pct';
  const trVal = num(r.taxaRompimentoValor ?? r.multaRescisoriaPct ?? 40);
  const taxaRompimentoTxt =
    trTipo === 'fixo' && trVal > 0
      ? valorTxt(trVal)
      : `${pct(trVal)} (${inteiroExtenso(trVal)} por cento) sobre o valor global do pacote fechado${basePacote > 0 ? `, equivalente a ${valorTxt((basePacote * trVal) / 100)}` : ''}`;
  const dataEventoFmt = r.dataEvento
    ? fmtDate(r.dataEvento)
    : r.prazoEntrega || 'a data de conclusão do evento';

  const comissaoPctTxt =
    c.comissaoPct > 0
      ? `${pct(c.comissaoPct)} (${inteiroExtenso(Math.round(c.comissaoPct))} por cento)`
      : '0%';
  const comissaoGatilhoTxt =
    c.comissaoGatilho > 0 ? valorTxt(c.comissaoGatilho) : 'R$ 0,00 (zero reais)';
  const comissaoRegraTxt =
    c.comissaoGatilho > 0
      ? c.comissaoIncidencia === 'total_atingido'
        ? `a partir do atingimento da meta de ${comissaoGatilhoTxt}, incidindo o percentual de ${comissaoPctTxt} sobre o montante total apurado`
        : `a partir de ${comissaoGatilhoTxt}, incidindo o percentual de ${comissaoPctTxt} sobre todo o valor que ultrapassar o patamar de ${comissaoGatilhoTxt}`
      : `incidindo o percentual de ${comissaoPctTxt} sobre o montante apurado`;
  const comissaoGanhosTxt = c.temComissao
    ? `Adicionalmente aos valores fixos pactuados, a CONTRATADA fará jus a uma comissão/remuneração variável de ${comissaoPctTxt} sobre ${c.comissaoBase}, ${comissaoRegraTxt}, a ser apurada e paga ${c.comissaoPrazo}.`
    : '';
  const condicoesExtrasTxt = c.condicoesExtras
    ? `Condições especiais acordadas: ${c.condicoesExtras}`
    : '';

  let condicaoPagamentoPadrao = '';
  if (c.formaUnico === 'parcelado_mensal') {
    condicaoPagamentoPadrao =
      c.unicoEntrada > 0
        ? `valor fechado global de ${valorTxt(c.unicoTotal)}, sendo pago mediante entrada de ${valorTxt(c.unicoEntrada)} na assinatura deste contrato e o saldo dividido de forma mensal em ${numTxt(c.parcelasUnico)} parcelas mensais e sucessivas de ${valorTxt(c.valorParcelaUnico)}, com vencimento todo dia ${c.diaVencimentoUnico} (${inteiroExtenso(c.diaVencimentoUnico)}) de cada mês.`
        : `valor fechado global de ${valorTxt(c.unicoTotal)}, pago de forma mensal dividido em ${numTxt(c.parcelasUnico)} parcelas mensais e sucessivas de ${valorTxt(c.valorParcelaUnico)}, com vencimento todo dia ${c.diaVencimentoUnico} (${inteiroExtenso(c.diaVencimentoUnico)}) de cada mês.`;
  } else if (c.formaUnico === 'avista' || num(r.entradaMaterialPct) >= 100) {
    condicaoPagamentoPadrao = `pagamento único à vista no valor integral de ${valorTxt(c.unicoTotal)} na assinatura deste contrato.`;
  } else {
    condicaoPagamentoPadrao = `${pct(r.entradaMaterialPct)} (${inteiroExtenso(r.entradaMaterialPct)} por cento) de entrada, no valor de ${valorTxt(c.unicoEntrada)}, na assinatura deste contrato, e o saldo remanescente de ${valorTxt(c.unicoSaldo)} até a realização do evento/entrega final (${dataEventoFmt}).`;
  }
  if (c.notaParcelamento) condicaoPagamentoPadrao += " " + c.notaParcelamento;
  const pagamentoUnicoTxt = condicaoPagamentoPadrao;
  if (comissaoGanhosTxt) condicaoPagamentoPadrao += ` ${comissaoGanhosTxt}`;
  if (condicoesExtrasTxt) condicaoPagamentoPadrao += ` ${condicoesExtrasTxt}`;

  let condEventoFinal = (r.condicaoPagamentoEvento || '').trim() || condicaoPagamentoPadrao;
  if ((r.condicaoPagamentoEvento || '').trim()) {
    if (
      comissaoGanhosTxt &&
      !condEventoFinal.toLowerCase().includes('comissão') &&
      !condEventoFinal.toLowerCase().includes('ganhos')
    ) {
      condEventoFinal += ` ${comissaoGanhosTxt}`;
    }
    if (condicoesExtrasTxt && !condEventoFinal.includes(c.condicoesExtras)) {
      condEventoFinal += ` ${condicoesExtrasTxt}`;
    }
  }

  return {
    calc: c,
    v: {
      'contratante.nome': k.nome || '[CONTRATANTE]',
      'contratante.qualificacao': qualificacao(k),
      'contratada.nome': e.razaoSocial || e.nomeFantasia,
      'contratada.cnpj': e.cnpj,
      'contratada.endereco': `${e.logradouro} - ${e.bairro}, CEP ${e.cep}, ${e.cidade}/${e.uf}, Brasil`,
      'contratada.representante': e.representante,
      // Contrato com prestador: a Fizgo contrata e o prestador (guardado em ct.contratante) é contratado
      'fizgo.nome': e.razaoSocial || e.nomeFantasia,
      'fizgo.cnpj': e.cnpj,
      'fizgo.endereco': `${e.logradouro} - ${e.bairro}, CEP ${e.cep}, ${e.cidade}/${e.uf}, Brasil`,
      'fizgo.representante': e.representante,
      'prestador.nome': k.nome || '[PRESTADOR]',
      'prestador.qualificacao': qualificacao(k),
      tituloContrato: ct.tituloContrato,
      tipoServico: ct.tipoServico || 'marketing digital',
      origemProposta: ct.propostaNumero
        ? ` e na Proposta Comercial nº ${ct.propostaNumero}, que passa a integrar o presente instrumento`
        : '',
      dataInicio: fmtDate(ct.dataInicio),
      nomeEvento: r.nomeEvento || ct.opcao?.nome || 'Evento Contratado',
      dataEvento: dataEventoFmt,
      condicaoPagamentoEvento: condEventoFinal,
      pagamentoUnicoTxt,
      rescisaoComercialTxt: c.temMensal
        ? `Nos serviços recorrentes, haverá aviso de ${num(r.avisoPrevioDias)} dias, com remuneração dos serviços nesse período. Durante os ${num(r.mesesSemFidelidade)} primeiros meses não há multa de saída. No restante da vigência inicial, o encerramento imotivado pelo cliente poderá gerar multa de ${pct(r.multaRescisoriaPct)} apenas sobre as mensalidades vincendas desse prazo, sem duplicidade com o aviso e limitada à obrigação remanescente, sujeita à redução legal quando cabível. Na continuidade por prazo indeterminado não há nova fidelização. Serviços pontuais agregados serão apurados separadamente.`
        : 'Nos projetos e eventos, serão apuradas as etapas realizadas e as despesas autorizadas não recuperáveis. A proximidade da data do evento, por si só, não impõe pagamento integral por entregas não executadas. Eventual indenização por encerramento antecipado observará o regime legal aplicável e os fatos comprovados.',
      cargoCLT: r.cargoCLT || '[informar cargo]',
      salarioCLT: valorTxt(c.final),
      remuneracaoPrestador: linhasTabelaPrestador(r.tabelaPrestador).length
        ? `os valores abaixo, sem valor fixo mínimo: ${linhasTabelaPrestador(r.tabelaPrestador).map((l, i) => `(${String.fromCharCode(97 + i)}) ${valorTxt(num(l.valor))} ${l.tipo === 'unidade' ? `por ${String(l.servico).trim()} realizada e entregue` : `por mês para cada cliente da CONTRATANTE cujo serviço de ${String(l.servico).trim()} esteja a cargo da CONTRATADA naquele mês`}`).join('; ')}. A relação de clientes e de entregas de cada mês é combinada por escrito no início do mês e pode variar por acordo entre as partes, e a CONTRATADA pode recusar novos clientes ou entregas. Cliente incluído ou retirado no curso do mês será pago proporcionalmente às entregas realizadas`
        : r.periodicidadePrestador === 'Por Projeto'
        ? `${valorTxt(c.unicoTotal)} por projeto entregue e aprovado`
        : r.periodicidadePrestador === 'Por Cliente'
          ? `${valorTxt(c.final)} por mês para cada cliente da CONTRATANTE cuja produção esteja a cargo da CONTRATADA naquele mês, conforme a relação de clientes combinada por escrito no início de cada mês. O número de clientes pode variar mês a mês por acordo entre as partes, sem valor fixo mínimo, e a CONTRATADA pode recusar novos clientes. Cliente incluído ou retirado no curso do mês será pago proporcionalmente às entregas realizadas`
        : r.periodicidadePrestador === 'Por Hora'
          ? `${valorTxt(c.final)} por hora técnica efetivamente prestada, conforme relatório acordado`
          : `${valorTxt(c.final)} por mês, pelo pacote de serviços do escopo, independentemente do tempo dedicado à sua execução`,
      jornadaCLT: r.jornadaCLT || '[informar jornada e intervalos]',
      localCLT: r.localCLT || '[informar local e modalidade]',
      normaCLT: r.normaCLT || '[confirmar enquadramento coletivo]',
      comissaoPctTxt,
      comissaoGatilhoTxt,
      comissaoBaseTxt: c.comissaoBase,
      comissaoRegraTxt,
      comissaoPrazoTxt: c.comissaoPrazo,
      comissaoGanhosTxt,
      condicoesExtrasTxt,
      taxaRompimentoTxt,
      prazoMeses: numTxt(r.prazoMeses),
      mesesSemFidelidade: numTxt(r.mesesSemFidelidade),
      renovacaoMeses: numTxt(r.renovacaoMeses),
      avisoPrevio: numTxt(r.avisoPrevioDias),
      antecedenciaEntrega: numTxt(r.antecedenciaEntregaDias),
      aprovacaoHoras: numTxt(r.aprovacaoHoras),
      prazoMateriais: numTxt(r.prazoMateriaisDias),
      confidencialidadeAnos: numTxt(r.confidencialidadeAnos),
      rodadasAjuste: numTxt(r.rodadasAjuste),
      prazoEntrega: r.prazoEntrega || '30 (trinta) dias úteis',
      kickoffPct: `${pct(c.kickoffPct)} (${inteiroExtenso(c.kickoffPct)} por cento)`,
      kickoffBase: brl(c.kickoffBase),
      kickoffValor: valorTxt(c.kickoff),
      // Com condição de entrada, a mensalidade cheia vale a partir do mês seguinte ao período especial
      mensalidadeTxt: valorTxt(c.final) + exceto(c, c.inicialFinal),
      mensalidadeCheiaTxt: valorTxt(c.cheia) + exceto(c, c.inicialCheia),
      descontoPontualidadeTxt: valorTxt(c.pontualidade),
      diaVencimento: `${r.diaVencimento} (${inteiroExtenso(r.diaVencimento)})`,
      diaPontualidade: `${r.diaPontualidade} (${inteiroExtenso(r.diaPontualidade)})`,
      multaPct: `${pct(r.multaRescisoriaPct)} (${inteiroExtenso(r.multaRescisoriaPct)} por cento)`,
      entradaMaterialPct: `${pct(r.entradaMaterialPct)} (${inteiroExtenso(r.entradaMaterialPct)} por cento)`,
      unicoTotalTxt: valorTxt(c.unicoTotal || c.cheia * (num(r.prazoMeses) || 1)),
      unicoEntrada: valorTxt(c.unicoEntrada),
      unicoSaldo: valorTxt(c.unicoSaldo),
      multaContaAnunciosTxt:
        c.cheia * (r.prazoMeses || 12) + (c.unicoTotal || 0) > 0
          ? ` (equivalente a ${valorTxt((c.cheia * (r.prazoMeses || 12) + (c.unicoTotal || 0)) * 0.3)})`
          : '',
      multaContaAnuncios: valorTxt((c.cheia * (r.prazoMeses || 12) + (c.unicoTotal || 0)) * 0.3),
      dadosPix: e.pix
        ? ` Os pagamentos deverão ser feitos via Pix para a chave${e.pixTipo ? ` (${e.pixTipo})` : ''} ${e.pix}${e.pixTitular ? `, de titularidade de ${e.pixTitular}` : ''}.`
        : '',
      foroCidade: r.foroCidade || e.cidade,
      foroEstado: r.foroEstado || e.estadoExtenso,
      plataformaAssinatura:
        r.plataformaAssinatura ||
        settings.regras.plataformaAssinatura ||
        'de assinatura eletrônica',
    },
  };
}

export function numerarClausulas(clausulas) {
  const refs = {};
  let n = 0;
  clausulas.forEach((cl) => {
    if (cl.ativo) refs[cl.id] = ++n;
  });
  return refs;
}

const ordinal = (n) => `${n}ª`;

function fill(text, v, n, refs) {
  return String(text || '')
    .replace(/\{\{n\}\}/g, n)
    .replace(/\{\{ref:(\w+)\}\}/g, (m, id) =>
      refs[id] ? ordinal(refs[id]) : '[cláusula removida]'
    )
    .replace(/\{\{([\w.]+)\}\}/g, (m, key) => (v[key] !== undefined ? v[key] : m));
}

export function contratoBlocks(ct, settings) {
  const { v, calc } = buildVars(ct, settings);
  const refs = numerarClausulas(ct.clausulas);
  const e = settings.empresa;
  const k = ct.contratante;
  const blocks = [];
  const tabela = tabelaPlano(ct, calc);
  const push = (html, keep = false) => blocks.push({ html, keep });
  const fromText = (text, n) =>
    mdBlocks(fill(text, v, n, refs)).forEach((b) =>
      push(
        b === '[[TABELA_PLANO]]'
          ? `<div class="blk">${tabela}</div>`
          : `<div class="blk">${b}</div>`,
        false
      )
    );

  push(
    `<div class="ct-title"><h1>${esc(ct.tituloContrato).toUpperCase()}</h1><span>Contrato nº ${esc(ct.numero)}${ct.propostaNumero ? ` · Ref. Proposta ${esc(ct.propostaNumero)}` : ''}</span></div>`,
    true
  );
  push('<div class="blk"><p><strong>ENTRE:</strong></p></div>', true);
  fromText(ct.preambulo, 0);

  ct.clausulas
    .filter((cl) => cl.ativo)
    .forEach((cl) => {
      const n = refs[cl.id];
      push(`<h3 class="cl-h">CLÁUSULA ${ordinal(n)}: ${esc(cl.titulo)}</h3>`, true);
      fromText(cl.texto, n);
    });

  fromText(ct.fecho, 0);
  const local = `${esc(ct.cidadeAssinatura || `${e.cidade}, Estado de ${e.estadoExtenso}`)}, ${dataExtenso(ct.dataAssinatura)}.`;
  const docK = k.documento ? `${k.tipo === 'PF' ? 'CPF' : 'CNPJ'} ${fmtDoc(k.documento)}` : '';
  const prestador = ct.partes === 'prestador';
  const emprego = ct.partes === 'emprego';
  const sigOutro = (papel) =>
    `<div data-sig="outro"><i></i><b>${esc(k.nome || papel)}</b>${docK ? `<span>${docK}</span>` : ''}${k.tipo !== 'PF' && k.representante?.nome ? `<span>${esc(k.representante.nome)}</span>` : ''}<em>${papel}</em></div>`;
  const sigFizgo = (papel) =>
    `<div data-sig="fizgo"><i></i><b>${esc(e.razaoSocial)}</b><span>CNPJ ${esc(e.cnpj)}</span><span>${esc(e.representante)}</span><em>${papel}</em></div>`;
  push(`<div class="ct-end"><p class="ct-local">${local}</p>
    <div class="ct-sigs">${emprego ? sigFizgo('EMPREGADORA') + sigOutro('EMPREGADO(A)') : prestador ? sigFizgo('CONTRATANTE') + sigOutro('CONTRATADA') : sigOutro('CONTRATANTE') + sigFizgo('CONTRATADA')}</div></div>`);
  const t = ct.testemunhas || [];
  push(`<div class="ct-wit"><p><strong>Testemunhas:</strong></p><div class="ct-sigs">
    ${[0, 1].map((i) => `<div data-sig="t${i}"><i></i><b>${esc(t[i]?.nome || 'Nome:')}</b><span>CPF: ${t[i]?.cpf ? fmtDoc(t[i].cpf) : ''}</span></div>`).join('')}
  </div></div>`);
  return blocks;
}

function shell(ct, settings) {
  const e = settings.empresa;
  return `<section class="page contract branded-document" data-doc-area="contratos" style="${documentStyle(settings,'contratos')}">
    <header class="ct-head">${documentLogo(settings,{area:'contratos',variant:'escuro',altura:34})}<div><b>${esc(ct.numero)}</b><span>${esc(ct.tituloContrato)}</span></div></header>
    <div class="page-body">{{BODY}}</div>
    <footer class="ct-foot"><span>${esc(e.razaoSocial)} · CNPJ ${esc(e.cnpj)} · ${esc(e.cidade)}/${esc(e.uf)}</span><span class="rub">Rubricas: <i data-rub="outro"></i><i data-rub="fizgo"></i></span><span>Página {{PG}} de {{TOT}}</span></footer>
  </section>`;
}

export async function renderContrato(ct, state) {
  await ensureFonts();
  const sh = shell(ct, state.settings);
  const bodies = paginate(contratoBlocks(ct, state.settings), () => sh.replace('{{BODY}}', ''));
  return bodies.map((b, i) =>
    sh
      .replace('{{PG}}', i + 1)
      .replace('{{TOT}}', bodies.length)
      .replace('{{BODY}}', () => b)
  );
}

export { reaisExtenso };
