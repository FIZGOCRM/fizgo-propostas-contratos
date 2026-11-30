import { inheritWorkshopContext } from './onboarding-deck.js';
import { PADRAO_EVENTO, isContratoEquipe, linhasTabelaPrestador, maiorValorTabela } from './contract-defaults.js';
import { ensureOperations, ensureOperationsSlides, inheritOperations } from './onboarding-operations.js';
// Regras de negócio do fluxo: criar proposta, aplicar planos, aprovar → gerar contrato, avisos.
import { selectContractModel } from './contract-selection.js';
import { preferredModel, applyLegalReview } from './contract-review.js';
import { contractIsLocked } from './contract-clauses.js';
import { MODELOS_PROPOSTA } from './modelos-proposta.js';
import { escopoCombinadoPJ, PJ_FUNCOES } from './pj-funcoes.js';
import { store } from './store.js';
import { uid, clone, today, addDays, addMonths, diffDays, fmtDate, brlShort, num, preencher, pct, inteiroExtenso, valorTxt } from './util.js';
import { calcOpcao } from './calc.js';
import { condicoes } from './render-contrato.js';
import { faltaFizgo } from './autentique.js';

export function itemDoCatalogo(ref, qtd) {
  const c = store.state.catalogo.itens.find((i) => i.id === ref);
  if (!c) return null;
  return { id: uid('it'), ref: c.id, nome: c.nome, bullet: c.bullet, unidade: c.unidade, preco: c.preco, cobranca: c.cobranca, semQtd: !!c.semQtd, verba: c.verba || 0, qtd: qtd ?? c.qtdPadrao ?? 1, oculto: false };
}

// Lista unificada de itens das duas tabelas do sistema: Catálogo Principal + Tabela de Serviços Extras
export function todosItensTabelas(filtro = '') {
  const st = store.state;
  const q = String(filtro || '').trim().toLowerCase();
  const res = [];

  (st.catalogo?.itens || []).forEach((i) => {
    const txt = `${i.nome} ${i.categoria || ''} ${i.bullet || ''}`.toLowerCase();
    if (q && !txt.includes(q)) return;
    res.push({
      key: `cat:${i.id}`,
      origem: 'catalogo',
      grupo: `📋 Catálogo · ${i.categoria || 'Geral'}`,
      id: i.id,
      nome: i.nome,
      bullet: i.bullet || i.nome,
      unidade: i.unidade || (i.cobranca === 'unico' ? 'projeto' : 'mês'),
      preco: num(i.preco),
      cobranca: i.cobranca || 'mensal',
      semQtd: !!i.semQtd,
      qtdPadrao: i.qtdPadrao || 1,
    });
  });

  (st.settings?.extras?.categorias || []).forEach((cat) => {
    (cat.itens || []).forEach((ex, idx) => {
      const txt = `${ex.nome} ${cat.nome || ''} ${ex.descricao || ''}`.toLowerCase();
      if (q && !txt.includes(q)) return;
      // Evita duplicar se já tiver exatamente o mesmo nome no catálogo principal
      const cob = ex.unidade === 'mês' ? 'mensal' : 'unico';
      res.push({
        key: `ext:${cat.id}:${idx}`,
        origem: 'extras',
        grupo: `✨ Tabela de Extras · ${cat.nome}`,
        id: `ext_${cat.id}_${idx}`,
        nome: ex.nome,
        bullet: ex.descricao ? `${ex.nome} (${ex.descricao})` : ex.nome,
        unidade: ex.unidade || 'projeto',
        preco: num(ex.cliente || ex.avulso),
        precoAvulso: num(ex.avulso || ex.cliente),
        cobranca: cob,
        semQtd: false,
        qtdPadrao: 1,
      });
    });
  });

  return res;
}

export function criarItemDaTabela(key) {
  if (!key) return null;
  if (key.startsWith('cat:')) {
    return itemDoCatalogo(key.slice(4), 1);
  }
  const found = todosItensTabelas().find((x) => x.key === key);
  if (!found) return null;
  return {
    id: uid('it'),
    ref: found.origem === 'catalogo' ? found.id : '',
    nome: found.nome,
    bullet: found.bullet || found.nome,
    unidade: found.unidade || 'un',
    preco: num(found.preco),
    cobranca: found.cobranca || 'mensal',
    semQtd: !!found.semQtd,
    verba: 0,
    qtd: found.qtdPadrao || 1,
    oculto: false,
  };
}

// Verifica se um item do plano já está salvo na Tabela de Catálogo ou se foi alterado
export function statusItemNaTabela(it) {
  const cat = store.state.catalogo?.itens || [];
  const nomeLimpo = String(it.nome || '').trim().toLowerCase();
  const match = (it.ref && cat.find((x) => x.id === it.ref)) || cat.find((x) => String(x.nome || '').trim().toLowerCase() === nomeLimpo);
  if (!match) return { status: 'novo', match: null };
  const mudou = num(match.preco) !== num(it.preco) ||
    String(match.nome || '').trim() !== String(it.nome || '').trim() ||
    (match.cobranca || 'mensal') !== (it.cobranca || 'mensal');
  return { status: mudou ? 'modificado' : 'salvo', match };
}

// Salva ou atualiza um item diretamente na Tabela do Catálogo (e na Tabela de Extras se aplicável)
export function salvarItemNaTabela(it, categoriaCustom = '') {
  if (!it || !String(it.nome || '').trim()) return null;
  const st = store.state;
  st.catalogo.itens ||= [];
  const nomeLimpo = String(it.nome || '').trim().toLowerCase();
  let existente = (it.ref && st.catalogo.itens.find((x) => x.id === it.ref)) ||
    st.catalogo.itens.find((x) => String(x.nome || '').trim().toLowerCase() === nomeLimpo);

  const cob = it.cobranca === 'unico' ? 'unico' : 'mensal';
  const unid = it.unidade || (cob === 'unico' ? 'pacote' : 'mês');
  const catPadrao = categoriaCustom || (cob === 'unico' ? 'Pacotes & Entrega Única' : 'Serviços Mensais');

  let acao = 'criado';
  if (existente) {
    existente.nome = String(it.nome).trim();
    existente.bullet = String(it.bullet || it.nome).trim();
    existente.preco = num(it.preco);
    existente.cobranca = cob;
    existente.unidade = unid;
    if (categoriaCustom) existente.categoria = categoriaCustom;
    it.ref = existente.id;
    acao = 'atualizado';
  } else {
    existente = {
      id: uid('cat'),
      categoria: catPadrao,
      nome: String(it.nome).trim(),
      unidade: unid,
      preco: num(it.preco),
      cobranca: cob,
      bullet: String(it.bullet || it.nome).trim(),
      qtdPadrao: Math.max(1, num(it.qtd) || 1),
      semQtd: !!it.semQtd,
    };
    st.catalogo.itens.push(existente);
    it.ref = existente.id;
  }

  // Também atualiza na Tabela de Extras caso exista com o mesmo nome
  (st.settings?.extras?.categorias || []).forEach((c) => {
    (c.itens || []).forEach((ex) => {
      if (String(ex.nome || '').trim().toLowerCase() === nomeLimpo) {
        ex.cliente = num(it.preco);
        if (num(ex.avulso) < num(it.preco)) ex.avulso = num(it.preco);
      }
    });
  });

  store.save();
  return { acao, item: existente };
}

// Salva todos os itens ativos de um plano na Tabela de Serviços e salva o próprio Plano na Tabela de Planos
export function salvarPlanoNaTabela(op, nomeCustom = '') {
  const st = store.state;
  st.catalogo.planos ||= [];
  const nomePlano = String(nomeCustom || op.nome || 'Plano Personalizado').trim();
  op.nome = nomePlano;

  // Garante que todos os itens do plano estejam salvos na tabela de itens
  (op.itens || []).forEach((it) => {
    if (String(it.nome || '').trim()) salvarItemNaTabela(it);
  });

  const nomeLimpo = nomePlano.toLowerCase();
  let pl = (op.planoRefId && st.catalogo.planos.find((x) => x.id === op.planoRefId)) ||
    st.catalogo.planos.find((x) => String(x.nome || '').trim().toLowerCase() === nomeLimpo);

  const dadosPlano = {
    nome: nomePlano,
    descricao: op.descricao || '',
    escopoLivre: op.escopoLivre || '',
    modoEdicao: op.modoEdicao || 'catalogo',
    itens: (op.itens || []).map((i) => ({
      ref: i.ref,
      qtd: num(i.qtd) || 1,
      nome: i.nome,
      bullet: i.bullet || i.nome,
      unidade: i.unidade,
      preco: num(i.preco),
      cobranca: i.cobranca || 'mensal',
      semQtd: !!i.semQtd,
      oculto: !!i.oculto,
    })),
    extras: clone(op.extras || []),
    bonus: clone(op.bonus || []),
    precoModo: op.precoModo || 'auto',
    valorTabela: num(op.valorTabela),
    valorMensalFinalManual: num(op.valorMensalFinalManual) || 0,
    valorUnicoManual: num(op.valorUnicoManual) || 0,
    mensalAtivo: op.mensalAtivo,
    unicoAtivo: op.unicoAtivo,
    desconto: clone(op.desconto || { tipo: 'valor', valor: 0 }),
    inicial: clone(op.inicial || { ativo: false, meses: 3, valor: 0, valorFinal: 0 }),
    parcelamento: clone(op.parcelamento || { modo: 'entrada_saldo', parcelas: 3, entradaValor: 0, valorParcela: 0, diaVencimento: 10 }),
    comissao: clone(op.comissao || { ativo: false, percentual: 0, gatilhoValor: 0, incidencia: 'excedente', baseCalculo: '', prazoApuracao: '' }),
    condicoesExtras: op.condicoesExtras || '',
    pontualidade: op.pontualidade !== false,
    kickoff: op.kickoff !== false,
  };

  let acao = 'criado';
  if (pl) {
    Object.assign(pl, dadosPlano);
    op.planoRefId = pl.id;
    acao = 'atualizado';
  } else {
    pl = { id: uid('pl'), ...dadosPlano };
    st.catalogo.planos.push(pl);
    op.planoRefId = pl.id;
  }

  store.save();
  return { acao, plano: pl };
}

export function novaOpcao(nome = 'Plano personalizado') {
  return { id: uid('op'), nome, descricao: '', recomendado: false, itens: [], extras: [], bonus: [], precoModo: 'auto', valorTabela: 0, desconto: { tipo: 'valor', valor: 0 }, inicial: { ativo: false, meses: 3, valor: 0 }, pontualidade: true, kickoff: true };
}

// Opção livre: o preço digitado é o preço cobrado; adicionais são escolhas explícitas.
export function novaOpcaoLivre(nome = 'Plano personalizado') {
  return {
    ...novaOpcao(nome), modoEdicao: 'livre', escopoLivre: '',
    mensalAtivo: true, unicoAtivo: false, precoModo: 'fixo',
    valorMensalFinalManual: 0, valorUnicoManual: 0,
    pontualidade: false, kickoff: false,
    parcelamento: { modo: 'avista', parcelas: 1, entradaValor: 0, valorParcela: 0, diaVencimento: 10 },
  };
}

export function opcaoDoPlano(planoId) {
  const pl = store.state.catalogo.planos.find((p) => p.id === planoId);
  if (!pl) return novaOpcao();
  return {
    ...novaOpcao(pl.nome),
    planoRefId: pl.id,
    descricao: pl.descricao || '',
    escopoLivre: pl.escopoLivre || '',
    modoEdicao: pl.modoEdicao || 'catalogo',
    itens: (pl.itens || []).map((i) => {
      const catIt = itemDoCatalogo(i.ref, i.qtd);
      if (catIt) {
        if (i.preco !== undefined) catIt.preco = num(i.preco);
        if (i.cobranca) catIt.cobranca = i.cobranca;
        if (i.oculto !== undefined) catIt.oculto = !!i.oculto;
        return catIt;
      }
      if (i.nome) {
        return { id: uid('it'), ref: i.ref || '', nome: i.nome, bullet: i.bullet || i.nome, unidade: i.unidade || 'un', preco: num(i.preco), cobranca: i.cobranca || 'mensal', semQtd: !!i.semQtd, verba: 0, qtd: num(i.qtd) || 1, oculto: !!i.oculto };
      }
      return null;
    }).filter(Boolean),
    extras: clone(pl.extras || []),
    bonus: clone(pl.bonus || []),
    precoModo: pl.precoModo || 'auto',
    valorTabela: pl.valorTabela || 0,
    ...(pl.valorMensalFinalManual !== undefined ? { valorMensalFinalManual: pl.valorMensalFinalManual } : {}),
    ...(pl.valorUnicoManual !== undefined ? { valorUnicoManual: pl.valorUnicoManual } : {}),
    ...(pl.mensalAtivo !== undefined ? { mensalAtivo: pl.mensalAtivo } : {}),
    ...(pl.unicoAtivo !== undefined ? { unicoAtivo: pl.unicoAtivo } : {}),
    desconto: clone(pl.desconto || { tipo: 'valor', valor: 0 }),
    inicial: clone(pl.inicial || { ativo: false, meses: 3, valor: 0 }),
    ...(pl.parcelamento ? { parcelamento: clone(pl.parcelamento) } : {}),
    ...(pl.comissao ? { comissao: clone(pl.comissao) } : {}),
    ...(pl.condicoesExtras !== undefined ? { condicoesExtras: pl.condicoesExtras } : {}),
    ...(pl.pontualidade !== undefined ? { pontualidade: pl.pontualidade } : {}),
    ...(pl.kickoff !== undefined ? { kickoff: pl.kickoff } : {}),
  };
}

export function novaProposta(clienteId = '') {
  const s = store.state.settings;
  const cli = store.state.clientes.find((c) => c.id === clienteId);
  const p = {
    id: uid('prop'),
    numero: store.nextNumero('propostas', 'PROP'),
    clienteId,
    saudacao: cli ? (cli.contato || cli.nomeFantasia || cli.nome || '') : '',
    titulo: 'Plano de marketing digital',
    data: today(),
    validadeDias: s.regras.validadeDias,
    status: 'Rascunho',
    regrasComerciais: clone(s.regras),
    opcoes: [opcaoDoPlano('pl_lake')],
    mostrarProcesso: true,
    mostrarComparativo: true,
    introTexto: '',
    diagnostico: { ativo: false, resumo: '', desafios: '', objetivos: '' },
    projecao: { ativo: false, verba: 3000, cpl: 15, conversao: 10, ticket: 500, opcaoId: '' },
    secoes: [],
    avisosOff: [],
    observacoes: '',
    segmentoId: '',
    paginas: { quemSomos: true, metodo: true, resultados: true },
    casesIds: [], // vazio = escolha automática (cases do mesmo segmento primeiro)
    videoUrl: s.portfolio.videoPadrao || '',
    followups: [],
    criadoEm: new Date().toISOString(),
  };
  p.opcoes[0].recomendado = true;
  if (cli?.segmentoId) aplicarSegmento(p, cli.segmentoId);
  store.upsert('propostas', p);
  return p;
}

// Monta opções, escopo e páginas a partir de um modelo de proposta (js/modelos-proposta.js)
function aplicarModeloProposta(p, m) {
  const avisos = store.state.settings.avisos || [];
  Object.assign(p, {
    titulo: m.titulo || m.title,
    capaFrase: m.capaFrase || '',
    observacoes: m.observacoes || '',
    secoes: (m.secoes || []).map((x) => ({ id: uid('sec'), titulo: x.titulo, texto: x.texto })),
    // projetos e consultoria: sem processo de onboarding mensal, sem avisos de mensalidade e sem página de método
    mostrarProcesso: m.tipo === 'mensal',
    avisosOff: m.tipo === 'mensal' ? [] : avisos.map((a) => a.id),
    paginas: { quemSomos: true, metodo: m.tipo === 'mensal', resultados: true },
    // tabela de artes/vídeos/tráfego extras não se aplica a consultoria e treinamento
    tabelaExtras: m.tipo !== 'consultoria',
  });
  p.opcoes = m.opcoes.map((o) => {
    const op = novaOpcao(o.nome);
    op.itens = o.itens.map((it) => {
      if (it.ref) {
        const c = itemDoCatalogo(it.ref, it.qtd);
        if (c && it.preco !== undefined) c.preco = it.preco;
        return c;
      }
      return { id: uid('it'), ref: '', nome: it.nome, bullet: it.bullet, unidade: it.unidade || 'projeto', preco: it.preco, cobranca: it.cobranca || 'unico', semQtd: !it.qtd, verba: 0, qtd: it.qtd || 1, oculto: false };
    }).filter(Boolean);
    op.extras = [...(o.extras || [])];
    op.recomendado = !!o.recomendado;
    const mensal = op.itens.some((i) => i.cobranca !== 'unico');
    op.kickoff = o.kickoff ?? mensal;
    op.pontualidade = o.pontualidade ?? mensal;
    return op;
  });
  if (!p.opcoes.some((o) => o.recomendado)) p.opcoes[0].recomendado = true;
}

// Criação rápida e automática via assistente visual (1 minuto)
export function novaPropostaAssistente({ clienteId = '', pacoteId = 'lake', titulo = '', introTexto = '' } = {}) {
  const s = store.state.settings;
  const cli = store.state.clientes.find((c) => c.id === clienteId);
  const p = {
    id: uid('prop'),
    numero: store.nextNumero('propostas', 'PROP'),
    clienteId,
    saudacao: cli ? (cli.contato || cli.nomeFantasia || cli.nome || '') : '',
    titulo: titulo || 'Plano de Aceleração Comercial & Marketing',
    data: today(),
    validadeDias: s.regras.validadeDias,
    status: 'Rascunho',
    opcoes: [],
    mostrarProcesso: true,
    mostrarComparativo: true,
    introTexto: introTexto || '',
    diagnostico: { ativo: false, resumo: '', desafios: '', objetivos: '' },
    projecao: { ativo: false, verba: 3000, cpl: 15, conversao: 10, ticket: 500, opcaoId: '' },
    secoes: [],
    avisosOff: [],
    observacoes: '',
    segmentoId: '',
    paginas: { quemSomos: true, metodo: true, resultados: true },
    casesIds: [],
    videoUrl: s.portfolio.videoPadrao || '',
    followups: [],
    criadoEm: new Date().toISOString(),
  };

  const modelo = MODELOS_PROPOSTA.find((m) => m.id === pacoteId);
  if (modelo?.opcoes) {
    aplicarModeloProposta(p, modelo);
  } else if (pacoteId === 'so_trafego' || pacoteId === 'trafego') {
    p.titulo = 'Estratégia de Aquisição & Tráfego Pago';
    const op1 = opcaoDoPlano('pl_so_trafego'); op1.recomendado = true;
    p.opcoes = [op1];
  } else if (pacoteId === 'growth_v4' || pacoteId === 'river') {
    p.titulo = 'Assessoria Estratégica de Vendas & Growth';
    const op = opcaoDoPlano('pl_growth_v4'); op.recomendado = true;
    p.opcoes = [op];
  } else if (pacoteId === 'audiovisual') {
    p.titulo = 'Produção Audiovisual & Captação Presencial';
    const op = opcaoDoPlano('pl_audiovisual_local'); op.recomendado = true;
    p.opcoes = [op];
  } else if (pacoteId === 'full_design') {
    p.titulo = 'Design Gráfico Contínuo Sem Limite de Artes';
    const op = opcaoDoPlano('pl_full_design'); op.recomendado = true;
    p.opcoes = [op];
  } else if (pacoteId === 'lakeplus') {
    p.titulo = 'Marketing de Alta Frequência (Lake Plus)';
    const op = opcaoDoPlano('pl_lakeplus'); op.recomendado = true;
    p.opcoes = [op];
  } else if (pacoteId === 'comet') {
    p.titulo = 'Presença Visual Estratégica (Só Artes)';
    const op = opcaoDoPlano('pl_comet'); op.recomendado = true;
    p.opcoes = [op];
  } else if (pacoteId === 'avancado') {
    p.titulo = 'Marketing, CRM & Vendas (Full-Service + Kommo)';
    const op = opcaoDoPlano('pl_avancado'); op.recomendado = true;
    p.opcoes = [op];
  } else if (pacoteId === 'landing') {
    p.titulo = 'Landing Page de Alta Conversão & WhatsApp';
    const op = novaOpcao('Landing Page de Alta Performance');
    op.itens = [
      itemDoCatalogo('landing', 1),
      itemDoCatalogo('copyads', 1),
    ].filter(Boolean);
    op.precoModo = 'fixo';
    op.valorTabela = 2500;
    op.recomendado = true;
    op.pontualidade = false;
    op.kickoff = false;
    p.opcoes = [op];
  } else if (pacoteId === 'ia') {
    p.titulo = 'Atendente Inteligente com IA & CRM no WhatsApp';
    const op = novaOpcao('Implantação IA + Kommo CRM');
    op.itens = [
      itemDoCatalogo('agenteia', 1),
      itemDoCatalogo('kommo', 1),
    ].filter(Boolean);
    op.precoModo = 'fixo';
    op.valorTabela = 4500;
    op.recomendado = true;
    p.opcoes = [op];
  } else if (pacoteId === 'branco') {
    p.titulo = 'Proposta Comercial Personalizada';
    const op = novaOpcao('Plano Estruturado');
    op.recomendado = true;
    p.opcoes = [op];
  } else {
    // lake padrão
    p.titulo = 'Plano de Marketing Completo (Lake)';
    const op = opcaoDoPlano('pl_lake'); op.recomendado = true;
    p.opcoes = [op];
  }

  if (modelo) { p.modeloPropostaId = modelo.id; p.modeloContrato = modelo.modeloContrato || ''; }
  if (modelo?.opcoes) {
    // serviço único, audiovisual e consultoria não usam diagnóstico nem projeção de tráfego
  } else if (cli?.segmentoId) {
    aplicarSegmento(p, cli.segmentoId, { plano: false });
  } else {
    p.diagnostico = {
      ativo: true,
      resumo: `Diagnóstico comercial elaborado com foco em atração qualificada e aumento da taxa de conversão da empresa ${cli?.nomeFantasia || cli?.nome || ''}.`,
      desafios: 'Crescimento dependente de indicações boca a boca\nFalta de previsibilidade na captação mensal de novos clientes\nPresença digital que ainda não converte contatos em vendas reais\nConcorrência cada vez mais ativa nos canais digitais',
      objetivos: 'Implementar máquina previsível de aquisição e novos clientes\nElevar o posicionamento de autoridade no mercado regional e digital\nAumentar a taxa de fechamento e retorno sobre o investimento (ROI)\nEstruturar métricas claras e relatórios transparentes de desempenho',
    };
    p.projecao = { ativo: true, verba: 2500, cpl: 15, conversao: 12, ticket: 450, opcaoId: '' };
  }

  store.upsert('propostas', p);
  return p;
}

// Preenche diagnóstico, projeção e plano sugerido a partir do modelo do segmento
export function aplicarSegmento(p, segmentoId, { plano = true } = {}) {
  const seg = store.state.catalogo.segmentos.find((x) => x.id === segmentoId);
  if (!seg) return;
  p.segmentoId = seg.id;
  p.diagnostico = { ativo: true, resumo: seg.resumo, desafios: seg.desafios, objetivos: seg.objetivos };
  p.projecao = { ...p.projecao, ativo: num(seg.verba) > 0, verba: seg.verba, cpl: seg.cpl, conversao: seg.conversao, ticket: seg.ticket, opcaoId: '' };
  if (plano && seg.planoId) {
    const op = opcaoDoPlano(seg.planoId);
    op.recomendado = true;
    p.opcoes = [op];
  }
}

// Cases que entram na proposta: os escolhidos, ou até 3 automáticos (mesmo segmento primeiro)
export function casesDaProposta(p) {
  const todos = (store.state.settings.portfolio.cases || []).filter((c) => c.ativo !== false);
  if (p.casesIds?.length) return p.casesIds.map((id) => todos.find((c) => c.id === id)).filter(Boolean);
  return [...todos].sort((a, b) => (b.segmentoId === p.segmentoId) - (a.segmentoId === p.segmentoId)).slice(0, 3);
}

// ---------- Mensagens de WhatsApp ----------
function varsBase() {
  const e = store.state.settings.empresa;
  return { empresa: e.nomeFantasia, slogan: e.slogan, pix: e.pix ? `${e.pix}${e.pixTitular ? ` (${e.pixTitular})` : ''}` : '[cadastre a chave Pix em Configurações]' };
}
export function mensagemProposta(p, chave) {
  const st = store.state;
  const cli = st.clientes.find((c) => c.id === p.clienteId);
  const v = valorPrincipal(p);
  const texto = preencher(st.settings.mensagens[chave], {
    ...varsBase(), nome: p.saudacao || cli?.contato || cli?.nomeFantasia || '', numero: p.numero,
    validade: fmtDate(addDays(p.data, p.validadeDias)), valor: brlShort(v.mensal || v.unico),
  });
  return { tel: cli?.whatsapp || '', texto };
}
export function mensagemContrato(ct, chave) {
  const st = store.state;
  const c = calcOpcao(ct.opcao, ct.params);
  const cli = st.clientes.find((x) => x.id === ct.clienteId);
  const k = ct.contratante;
  const texto = preencher(st.settings.mensagens[chave], {
    ...varsBase(), nome: cli?.contato || k.representante?.nome?.split(' ')[0] || k.nomeFantasia || k.nome, numero: ct.numero,
    kickoff: brlShort(c.kickoff), valor: brlShort(ct.mensalidadeVigente || c.final), data: fmtDate(addMonths(ct.dataInicio, ct.params.prazoMeses)),
    link: ct.autentique?.linkCliente || '',
  });
  return { tel: k.whatsapp || cli?.whatsapp || '', texto };
}

// Registra que o follow-up foi feito hoje (o aviso some por alguns dias)
export function registrarFollowup(p) {
  (p.followups ||= []).push(today());
  store.upsert('propostas', p);
}

export function duplicarProposta(id) {
  const src = store.find('propostas', id);
  if (!src) return null;
  const p = clone(src);
  Object.assign(p, { id: uid('prop'), numero: store.nextNumero('propostas', 'PROP'), status: 'Rascunho', data: today(), contratoId: '', opcaoAprovadaId: '', criadoEm: new Date().toISOString(), enviadaEm: '' });
  p.opcoes.forEach((o) => { o.id = uid('op'); });
  store.upsert('propostas', p);
  return p;
}

// Status efetivo: "Enviada" vira "Expirada" quando passa da validade
export function statusProposta(p) {
  if (p.status === 'Enviada' && diffDays(today(), addDays(p.data, p.validadeDias)) < 0) return 'Expirada';
  return p.status;
}

export function valorPrincipal(p) {
  const regras = store.state.settings.regras;
  const op = p.opcoes.find((o) => o.id === p.opcaoAprovadaId) || p.opcoes.find((o) => o.recomendado) || p.opcoes[0];
  if (!op) return { mensal: 0, unico: 0 };
  const c = calcOpcao(op, regras);
  return { mensal: c.temMensal ? c.final : 0, unico: c.unicoTotal, nome: op.nome };
}

// ---------- Proposta aprovada → contrato ----------
export function gerarContrato(propostaId, opcaoId, extras = {}) {
  const st = store.state;
  const p = store.find('propostas', propostaId);
  if (!p) throw Error('Proposta não encontrada.');
  const existing = p.contratoId && store.find('contratos', p.contratoId);
  if (existing) return existing;
  const op = p.opcoes.find((o) => o.id === opcaoId);
  if (!op) throw Error('Selecione uma opção válida da proposta.');
  const cli = store.find('clientes', p.clienteId) || {};
  const regras = clone(p.regrasComerciais || st.settings.regras);
  const calculation = calcOpcao(op, regras);
  if (calculation.erroParcelamento) throw Error(calculation.erroParcelamento);
  const autoModelo = selectContractModel(p, op, calculation, st.modelos);
  const modelo = (extras.modeloId ? st.modelos.find(m => m.id === extras.modeloId) : preferredModel(autoModelo, st.modelos)) || st.modelos[0];
  if (!modelo) throw Error('Cadastre um modelo de contrato antes de continuar.');
  const dataInicio = extras.dataInicio || today();

  const ct = {
    id: uid('ct'),
    numero: store.nextNumero('contratos', 'CT'),
    propostaId: p.id,
    propostaNumero: p.numero,
    clienteId: cli.id || '',
    modeloId: modelo.id,
    revisaoJuridica: clone(modelo.revisaoJuridica || null),
    status: 'Rascunho',
    criadoEm: new Date().toISOString(),
    dataInicio,
    dataAssinatura: extras.dataAssinatura || today(),
    cidadeAssinatura: `${st.settings.empresa.cidade}, Estado de ${st.settings.empresa.estadoExtenso}`,
    contratante: {
      tipo: cli.tipo || 'PJ', nome: cli.nome || '', nomeFantasia: cli.nomeFantasia || '', documento: cli.documento || '',
      logradouro: cli.logradouro || '', numero: cli.numero || '', complemento: cli.complemento || '', bairro: cli.bairro || '',
      cidade: cli.cidade || '', uf: cli.uf || '', cep: cli.cep || '', email: cli.email || '', whatsapp: cli.whatsapp || '',
      representante: clone(cli.representante || { nome: '', cpf: '' }),
    },
    opcao: clone(op),
    params: {
      ...regras,
      prazoEntrega: '30 (trinta) dias úteis',
      foroCidade: st.settings.empresa.cidade,
      foroEstado: st.settings.empresa.estadoExtenso,
      ...(op.parcelamento ? {
        formaPagamentoEvento: op.parcelamento.modo,
        parcelasEvento: op.parcelamento.parcelas,
        entradaEventoValor: op.parcelamento.entradaValor,
        valorParcelaEvento: op.parcelamento.valorParcela,
      } : {}),
      ...(op.comissao ? {
        comissaoAtiva: !!op.comissao.ativo,
        comissaoPct: num(op.comissao.percentual),
        comissaoGatilho: num(op.comissao.gatilhoValor),
        comissaoIncidencia: op.comissao.incidencia || 'excedente',
        comissaoBase: op.comissao.baseCalculo || '',
        comissaoPrazo: op.comissao.prazoApuracao || '',
      } : {}),
      condicoesExtras: op.condicoesExtras || '',
    },
    tituloContrato: modelo.tituloContrato,
    tipoServico: modelo.tipoServico,
    preambulo: modelo.preambulo,
    fecho: modelo.fecho,
    clausulas: clone(modelo.clausulas),
    testemunhas: [{ nome: '', cpf: '' }, { nome: '', cpf: '' }],
    kickoffPago: false,
    arquivoAssinado: null,
  };
  aplicarCondicoes(ct);
  store.upsert('contratos', ct);

  p.status = 'Aprovada';
  p.opcaoAprovadaId = op.id;
  p.contratoId = ct.id;
  p.aprovadaEm = new Date().toISOString();
  store.upsert('propostas', p);
  return ct;
}

// Liga/desliga cláusulas condicionais conforme o plano (mensal, entrega única, pontualidade, kickoff)
export function aplicarCondicoes(ct) {
  const cond = condicoes(ct);
  ct.clausulas.forEach((cl) => { if (cl.cond) cl.ativo = !!cond[cl.cond]; });
}

export function trocarModelo(ct, modeloId) {
  if (contractIsLocked(ct)) throw Error('Contratos enviados ou assinados devem ser ajustados por aditivo.');
  const m = store.state.modelos.find((x) => x.id === modeloId);
  if (!m) return;
  const colab = ct.colaboradorId && store.find('colaboradores', ct.colaboradorId);
  if (!!ct.colaboradorId !== (m.categoria === 'prestador')) throw Error('Escolha um modelo correspondente ao tipo de contratante.');
  if (colab && m.regime && m.regime !== (colab.tipo === 'MEI' ? 'PJ' : colab.tipo)) throw Error('O regime do colaborador não corresponde ao modelo.');
  if (colab?.tipo === 'CLT' && m.regime !== 'CLT') throw Error('Use uma minuta CLT para este empregado.');
  Object.assign(ct, { modeloId, tituloContrato: m.tituloContrato, tipoServico: m.tipoServico, preambulo: m.preambulo, fecho: m.fecho, clausulas: clone(m.clausulas), partes: m.partes || '', revisaoJuridica: clone(m.revisaoJuridica || null) });
  if (m.partes === 'prestador' && colab) prepararContratoPJ(ct, colab);
  aplicarCondicoes(ct);
}

export function revisarContratoRascunho(ct) {
  const colab = ct.colaboradorId && store.find('colaboradores', ct.colaboradorId);
  if (ct.colaboradorId && !colab) throw Error('Localize o cadastro do prestador para preencher a minuta.');
  applyLegalReview(ct, store.state.modelos);
  if (ct.partes === 'prestador') {
    prepararContratoPJ(ct, colab);
  }
  aplicarCondicoes(ct);
  return ct;
}

// Qualificação do prestador no contrato, a partir do cadastro do colaborador.
export function parteDoColaborador(colab) {
  const e = store.state.settings.empresa;
  const regime = colab.tipo === 'CLT' ? 'CLT' : colab.tipo === 'PF' ? 'PF' : 'PJ';
  return {
    tipo: regime === 'PJ' ? 'PJ' : 'PF',
    nome: colab.razaoSocial || colab.nome,
    nomeFantasia: colab.nome,
    documento: colab.cpfCnpj || '',
    logradouro: colab.logradouro || '',
    numero: colab.numero || '',
    complemento: colab.complemento || '',
    bairro: colab.bairro || '',
    cidade: colab.cidade || e.cidade,
    uf: colab.uf || e.uf,
    cep: colab.cep || '',
    email: colab.email || '',
    whatsapp: colab.telefone || '',
    representante: {
      nome: colab.nome,
      cpf: colab.cpfResponsavel || (colab.tipo === 'PF' ? colab.cpfCnpj : ''),
    },
  };
}

// Leva para o cadastro do colaborador o que foi corrigido na qualificação do contrato.
export function salvarParteNoColaborador(ct) {
  const colab = store.find('colaboradores', ct.colaboradorId);
  if (!colab) return null;
  const k = ct.contratante || {};
  Object.assign(colab, {
    razaoSocial: k.nome || colab.razaoSocial, cpfCnpj: k.documento || colab.cpfCnpj,
    logradouro: k.logradouro || '', numero: k.numero || '', complemento: k.complemento || '', bairro: k.bairro || '',
    cidade: k.cidade || '', uf: k.uf || '', cep: k.cep || '', email: k.email || '', telefone: k.whatsapp || '',
    nome: k.representante?.nome || colab.nome, cpfResponsavel: k.representante?.cpf || colab.cpfResponsavel,
  });
  store.upsert('colaboradores', colab);
  return colab;
}

// Refaz o rascunho do contrato da equipe com os valores atuais do cadastro (forma de pagamento, valor,
// comissão, início e função). As cláusulas voltam ao modelo: ajustes manuais nelas precisam ser refeitos.
export function atualizarContratoEquipe(ct) {
  const colab = store.find('colaboradores', ct.colaboradorId);
  if (!colab) throw Error('Localize o cadastro do colaborador deste contrato.');
  if (contractIsLocked(ct)) throw Error('Contrato enviado ou assinado: crie uma nova minuta para alterar.');
  const porProjeto = colab.tipo !== 'CLT' && colab.periodicidade === 'Por Projeto';
  const rem = num(colab.remuneracao);
  const it = ct.opcao.itens?.[0];
  if (it) Object.assign(it, { preco: rem, cobranca: porProjeto ? 'unico' : 'mensal' });
  Object.assign(ct.opcao, {
    valorTabela: rem, mensalAtivo: !porProjeto, unicoAtivo: porProjeto, valorUnicoManual: porProjeto ? rem : 0,
    nome: funcaoDoColaborador(colab)?.nome || colab.cargo || ct.opcao.nome,
  });
  ct.params.periodicidadePrestador = colab.tipo === 'CLT' ? 'Mensal' : colab.periodicidade || 'Mensal';
  ct.params.tabelaPrestador = colab.tipo === 'CLT' ? [] : clone(linhasTabelaPrestador(colab.tabelaValores));
  ct.params.cargoCLT = colab.cargo || ''; ct.params.salarioCLT = rem;
  ct.dataInicio = colab.dataInicio || ct.dataInicio;
  ct.contratante = parteDoColaborador(colab);
  revisarContratoRascunho(ct);
  ct.atualizadoEm = new Date().toISOString();
  store.upsert('contratos', ct);
  return ct;
}

export function gerarContratoColaborador(colaboradorId, modeloId = '') {
  const st = store.state;
  const colab = store.find('colaboradores', colaboradorId);
  if (!colab) return null;
  const regime = colab.tipo === 'CLT' ? 'CLT' : colab.tipo === 'PF' ? 'PF' : 'PJ';
  const defaultId = regime === 'CLT' ? 'colaborador_clt' : regime === 'PF' ? 'colaborador_autonomo' : 'colaborador_mei';
  const selectedId = !modeloId || modeloId === 'colaborador_mei' || modeloId === 'recorrente' ? defaultId : modeloId;
  const modelo = preferredModel(selectedId, st.modelos);
  if (!modelo || modelo.categoria !== 'prestador') throw Error('Selecione um modelo de contrato compatível com o colaborador.');
  const isSublocacao = selectedId === 'sublocacao_ia' || modelo.revisaoJuridica?.baseId === 'sublocacao_ia';
  if ((modelo.regime === 'CLT') !== (regime === 'CLT') && !isSublocacao) throw Error('O regime do colaborador não corresponde ao modelo de contrato.');
  if (modelo.regime && modelo.regime !== regime && !isSublocacao) throw Error('O regime do colaborador não corresponde ao modelo de contrato.');
  if (!isSublocacao && !(num(colab.remuneracao) > 0) && !(num(colab.comissaoPct) > 0) && !linhasTabelaPrestador(colab.tabelaValores).length) throw Error('Informe o valor, a tabela por serviço ou a comissão acordada no cadastro do colaborador.');
  if (regime === 'CLT' && !isSublocacao && (!colab.cargo || !colab.dataInicio || !colab.jornada || !colab.localTrabalho || !colab.normaColetiva)) {
    throw Error('Complete cargo, admissão, jornada, local de trabalho e enquadramento coletivo no cadastro CLT.');
  }
  const e = st.settings.empresa;
  const regras = clone(st.settings.regras);
  const dataInicio = colab.dataInicio || today();
  const prefixo = isSublocacao ? 'COW' : 'COLAB';
  const porProjeto = regime !== 'CLT' && colab.periodicidade === 'Por Projeto';

  const op = {
    id: uid('op'),
    nome: isSublocacao ? 'Cessão de Espaço & Comodato de IA' : (funcaoDoColaborador(colab)?.nome || colab.cargo || 'Prestação de serviços'),
    descricao: colab.especialidade || '',
    recomendado: true,
    itens: [
      {
        id: uid('it'),
        ref: 'custom',
        nome: isSublocacao ? 'Sublocação de Estação Coworking & Comodato Tecnológico IA' : (colab.cargo || 'Prestação de Serviços Especializados'),
        bullet: isSublocacao ? 'Disponibilização de infraestrutura civil, computadores, Claude AI, ChatGPT, Midjourney e nuvem' : (colab.especialidade || 'Autonomia técnica e operacional, sem subordinação e sem exclusividade'),
        unidade: 'Mês',
        preco: isSublocacao ? 0 : num(colab.remuneracao),
        cobranca: porProjeto ? 'unico' : 'mensal',
        semQtd: true,
        verba: 0,
        qtd: 1,
      },
    ],
    extras: [],
    bonus: [],
    precoModo: 'tabela',
    valorTabela: isSublocacao ? 0 : num(colab.remuneracao),
    mensalAtivo: !porProjeto, unicoAtivo: porProjeto,
    valorUnicoManual: porProjeto ? num(colab.remuneracao) : 0,
    desconto: { tipo: 'valor', valor: 0 },
    pontualidade: false,
    kickoff: false,
  };

  const ct = {
    id: uid('ct'),
    numero: store.nextNumero('contratos', prefixo),
    propostaId: '',
    propostaNumero: '',
    clienteId: '',
    colaboradorId: colab.id,
    regimeContratacao: regime,
    partes: modelo.partes,
    revisaoJuridica: clone(modelo.revisaoJuridica || null),
    modeloId: modelo.id,
    status: 'Rascunho',
    criadoEm: new Date().toISOString(),
    dataInicio,
    dataAssinatura: today(),
    cidadeAssinatura: `${e.cidade}, Estado de ${e.estadoExtenso}`,
    contratante: parteDoColaborador(colab),
    opcao: op,
    params: {
      ...regras,
      prazoMeses: 12,
      diaVencimento: 10,
      descontoPontualidade: 0,
      kickoffPct: 0,
      prazoEntrega: 'Contínuo',
      foroCidade: e.cidade,
      foroEstado: e.estadoExtenso,
      cargoCLT: colab.cargo || '', salarioCLT: num(colab.remuneracao),
      jornadaCLT: colab.jornada || '', localCLT: colab.localTrabalho || '', normaCLT: colab.normaColetiva || '',
      periodicidadePrestador: regime === 'CLT' ? 'Mensal' : colab.periodicidade || 'Mensal',
      tabelaPrestador: regime === 'CLT' ? [] : clone(linhasTabelaPrestador(colab.tabelaValores)),
    },
    tituloContrato: modelo.tituloContrato,
    tipoServico: modelo.tipoServico,
    preambulo: modelo.preambulo,
    fecho: modelo.fecho,
    clausulas: clone(modelo.clausulas),
    testemunhas: [{ nome: '', cpf: '' }, { nome: '', cpf: '' }],
    kickoffPago: true,
    arquivoAssinado: null,
  };

  if (modelo.partes === 'prestador') prepararContratoPJ(ct, colab);
  aplicarCondicoes(ct);
  store.upsert('contratos', ct);
  return ct;
}

// Criação de contrato direto (sem necessidade de proposta prévia)
export function criarContratoDireto({ clienteId = '', colaboradorId = '', modeloId = 'recorrente', planoId = 'pl_lake', nomePlano = '', valorMensal = null, valorUnico = null, prazoMeses = 12 } = {}) {
  const st = store.state;
  if (colaboradorId) {
    return gerarContratoColaborador(colaboradorId, modeloId);
  }
  const cli = st.clientes.find((c) => c.id === clienteId) || {};
  const e = st.settings.empresa;
  const regras = clone(st.settings.regras);
  if (prazoMeses) regras.prazoMeses = prazoMeses;

  const modelo = preferredModel(modeloId, st.modelos) || st.modelos[0];
  const isProjeto = ['projeto', 'aditivo', 'medico_pontual', 'audiovisual_pontual', 'pacote_evento'].includes(modelo.revisaoJuridica?.baseId || modelo.id);

  let op;
  if (planoId && st.catalogo.planos.find((p) => p.id === planoId)) {
    op = opcaoDoPlano(planoId);
  } else {
    op = novaOpcao(nomePlano || (isProjeto ? 'Prestação de Serviços Pontual' : 'Gestão e Estratégia de Marketing'));
    if (isProjeto) {
      op.itens = [{
        id: uid('it'), ref: 'custom', nome: nomePlano || 'Projeto de Marketing e Desenvolvimento', bullet: 'Execução do escopo acordado e entregas contratuais',
        unidade: 'projeto', preco: num(valorUnico), cobranca: 'unico', semQtd: true, verba: 0, qtd: 1,
      }];
      op.precoModo = 'fixo';
      op.valorTabela = num(valorUnico);
      op.pontualidade = false;
      op.kickoff = false;
    } else {
      op.itens = [{
        id: uid('it'), ref: 'custom', nome: nomePlano || 'Gestão Estratégica de Marketing Digital e Tráfego', bullet: 'Gestão contínua de campanhas, produção de conteúdo e otimização de vendas',
        unidade: 'Mês', preco: num(valorMensal), cobranca: 'mensal', semQtd: true, verba: 0, qtd: 1,
      }];
      op.precoModo = 'fixo';
      op.valorTabela = num(valorMensal);
      op.pontualidade = true;
      op.kickoff = true;
    }
  }

  if (valorMensal !== null) {
    op.mensalAtivo = num(valorMensal) > 0; op.valorMensalFinalManual = num(valorMensal);
    op.pontualidade = false; op.kickoff = false;
  }
  if (valorUnico !== null) {
    op.unicoAtivo = num(valorUnico) > 0; op.valorUnicoManual = num(valorUnico);
  }
  const ct = {
    id: uid('ct'),
    numero: store.nextNumero('contratos', 'CT'),
    propostaId: '',
    propostaNumero: '',
    clienteId: cli.id || '',
    colaboradorId: '',
    modeloId: modelo.id,
    status: 'Rascunho',
    criadoEm: new Date().toISOString(),
    dataInicio: today(),
    dataAssinatura: today(),
    cidadeAssinatura: `${e.cidade}, Estado de ${e.estadoExtenso}`,
    contratante: {
      tipo: cli.tipo || 'PJ', nome: cli.nome || '', nomeFantasia: cli.nomeFantasia || '', documento: cli.documento || '',
      logradouro: cli.logradouro || '', numero: cli.numero || '', complemento: cli.complemento || '', bairro: cli.bairro || '',
      cidade: cli.cidade || e.cidade, uf: cli.uf || e.uf, cep: cli.cep || '', email: cli.email || '', whatsapp: cli.whatsapp || '',
      representante: clone(cli.representante || { nome: '', cpf: '' }),
    },
    opcao: clone(op),
    params: { ...regras, prazoEntrega: '30 (trinta) dias úteis', foroCidade: e.cidade, foroEstado: e.estadoExtenso },
    tituloContrato: modelo.tituloContrato,
    tipoServico: modelo.tipoServico,
    preambulo: modelo.preambulo,
    fecho: modelo.fecho,
    clausulas: clone(modelo.clausulas),
    testemunhas: [{ nome: '', cpf: '' }, { nome: '', cpf: '' }],
    kickoffPago: false,
    arquivoAssinado: null,
  };
  aplicarCondicoes(ct);
  store.upsert('contratos', ct);
  return ct;
}

// Emissão dedicada de Contrato de Prestação Única / Pacote Fechado por Evento. Os dados do evento vêm do formulário: nada aqui é de um cliente específico.
export function criarContratoPacoteEvento({
  clienteId = '',
  nomeContratante = '',
  nomeEvento = '',
  dataEvento = '',
  valorPacote = 0,
  entradaPct = PADRAO_EVENTO.entradaPct,
  taxaRompimentoTipo = 'pct',
  taxaRompimentoValor = PADRAO_EVENTO.taxaRompimentoPct,
  condicaoPagamentoEvento = '',
  entregaveisTexto = '',
} = {}) {
  const st = store.state;
  const e = st.settings.empresa;
  const regras = clone(st.settings.regras);
  let cli = st.clientes.find((c) => c.id === clienteId);
  if (!cli && nomeContratante) {
    cli = {
      id: uid('cli'),
      tipo: 'PJ',
      nome: nomeContratante.toUpperCase(),
      nomeFantasia: nomeContratante,
      documento: '',
      cidade: e.cidade,
      uf: e.uf,
      cep: '',
      representante: { nome: '', cpf: '' },
      criadoEm: new Date().toISOString(),
    };
    store.upsert('clientes', cli);
  }
  cli = cli || {};

  const modelo = st.modelos.find((m) => m.id === 'pacote_evento') || st.modelos.find((m) => m.id === 'projeto') || st.modelos[0];
  const dEv = dataEvento || addDays(today(), 45);
  const linhasEntregas = String(entregaveisTexto || '').split('\n').map((l) => l.trim()).filter(Boolean);

  if (!nomeEvento || !dataEvento || !(num(valorPacote) > 0)) throw Error('Informe o nome do evento, a data e o valor do pacote.');
  const op = novaOpcao(`Pacote Fechado — ${nomeEvento}`);
  op.descricao = `Pacote fechado até a data do evento (${fmtDate(dEv)})`;
  op.itens = (linhasEntregas.length ? linhasEntregas : PADRAO_EVENTO.entregaveis(nomeEvento)).map((linha, idx) => ({
    id: uid('it'),
    ref: 'custom',
    nome: linha,
    bullet: linha,
    unidade: 'pacote',
    preco: idx === 0 ? num(valorPacote) : 0,
    cobranca: 'unico',
    semQtd: true,
    verba: 0,
    qtd: 1,
  }));
  op.precoModo = 'fixo';
  op.valorTabela = num(valorPacote);
  op.valorUnicoManual = num(valorPacote);
  op.pontualidade = false;
  op.kickoff = false;
  op.parcelamento = {
    modo: PADRAO_EVENTO.parcelas > 1 ? 'parcelado_mensal' : 'avista',
    parcelas: PADRAO_EVENTO.parcelas,
    entradaValor: 0,
    valorParcela: 0,
    diaVencimento: num(regras.diaVencimento) || 10,
  };

  const ct = {
    id: uid('ct'),
    numero: store.nextNumero('contratos', 'CT'),
    propostaId: '',
    propostaNumero: '',
    clienteId: cli.id || '',
    colaboradorId: '',
    modeloId: modelo.id,
    status: 'Rascunho',
    criadoEm: new Date().toISOString(),
    dataInicio: today(),
    dataAssinatura: today(),
    cidadeAssinatura: `${e.cidade}, Estado de ${e.estadoExtenso}`,
    contratante: {
      tipo: cli.tipo || 'PJ',
      nome: cli.nome || nomeContratante || '',
      nomeFantasia: cli.nomeFantasia || nomeContratante || '',
      documento: cli.documento || '',
      logradouro: cli.logradouro || '',
      numero: cli.numero || '',
      complemento: cli.complemento || '',
      bairro: cli.bairro || '',
      cidade: cli.cidade || e.cidade,
      uf: cli.uf || e.uf,
      cep: cli.cep || '',
      email: cli.email || '',
      whatsapp: cli.whatsapp || '',
      representante: clone(cli.representante || { nome: '', cpf: '' }),
    },
    opcao: op,
    params: {
      ...regras,
      nomeEvento,
      dataEvento: dEv,
      formaPagamentoEvento: PADRAO_EVENTO.parcelas > 1 ? 'parcelado_mensal' : 'avista',
      parcelasEvento: PADRAO_EVENTO.parcelas,
      entradaEventoValor: 0,
      valorParcelaEvento: 0,
      entradaMaterialPct: num(entradaPct ?? PADRAO_EVENTO.entradaPct),
      taxaRompimentoTipo: taxaRompimentoTipo || 'pct',
      taxaRompimentoValor: num(taxaRompimentoValor ?? PADRAO_EVENTO.taxaRompimentoPct),
      condicaoPagamentoEvento: condicaoPagamentoEvento || '',
      prazoEntrega: `até a data do evento (${fmtDate(dEv)})`,
      foroCidade: e.cidade,
      foroEstado: e.estadoExtenso,
    },
    tituloContrato: modelo.tituloContrato,
    tipoServico: modelo.tipoServico,
    preambulo: modelo.preambulo,
    fecho: modelo.fecho,
    clausulas: clone(modelo.clausulas),
    testemunhas: [{ nome: '', cpf: '' }, { nome: '', cpf: '' }],
    kickoffPago: false,
    arquivoAssinado: null,
  };
  aplicarCondicoes(ct);
  store.upsert('contratos', ct);
  return ct;
}

// Converte qualquer minuta de texto colada pelo usuário em cláusulas editáveis do contrato
export function converterTextoEmClausulas(textoBruto) {
  const txt = String(textoBruto || '').trim();
  if (!txt) return [];
  const linhas = txt.split('\n');
  const clausulas = [];
  let atual = null;
  const reClausula = /^(?:CL[ÁA]USULA\s+[^:—–-]+|\d+\s*[.ºª-]\s*[A-ZÀ-Ú]{3,})\s*[:—–-]?\s*(.*)$/i;

  for (const l of linhas) {
    const m = reClausula.exec(l.trim());
    if (m) {
      if (atual && (atual.texto.trim() || atual.titulo)) clausulas.push(atual);
      const tituloLimpo = (m[1] || l.trim()).replace(/^[:—–-\s]+/, '').toUpperCase() || 'DISPOSIÇÕES CONTRATUAIS';
      atual = { id: uid('cl'), titulo: tituloLimpo, texto: '', ativo: true, custom: true };
    } else {
      if (!atual) {
        atual = { id: uid('cl'), titulo: 'DISPOSIÇÕES E CONDIÇÕES GERAIS DO CONTRATO', texto: '', ativo: true, custom: true };
      }
      atual.texto += (atual.texto ? '\n' : '') + l;
    }
  }
  if (atual && (atual.texto.trim() || atual.titulo)) clausulas.push(atual);
  return clausulas;
}

// Permite subir qualquer contrato (PDF/arquivo pronto ou texto livre colado) para cliente ou prestador
export function criarContratoUploadOuLivre({
  clienteId = '',
  colaboradorId = '',
  nomeContratante = '',
  tituloContrato = 'Contrato de Prestação de Serviços',
  cobrancaTipo = 'unico', // 'unico' | 'mensal'
  valor = 0,
  nomeEvento = '',
  dataEvento = '',
  taxaRompimentoTipo = 'pct',
  taxaRompimentoValor = 50,
  status = 'Rascunho',
  arquivoExterno = null,
  textoLivre = '',
} = {}) {
  const st = store.state;
  const e = st.settings.empresa;
  const regras = clone(st.settings.regras);
  const colab = colaboradorId ? st.colaboradores.find((c) => c.id === colaboradorId) : null;
  let cli = clienteId ? st.clientes.find((c) => c.id === clienteId) : null;

  if (!cli && !colab && nomeContratante) {
    cli = {
      id: uid('cli'),
      tipo: 'PJ',
      nome: nomeContratante.toUpperCase(),
      nomeFantasia: nomeContratante,
      documento: '',
      cidade: e.cidade,
      uf: e.uf,
      cep: '',
      representante: { nome: '', cpf: '' },
      criadoEm: new Date().toISOString(),
    };
    store.upsert('clientes', cli);
  }

  const modelo = st.modelos.find((m) => m.id === (cobrancaTipo === 'unico' ? 'pacote_evento' : 'contrato_livre')) || st.modelos[0];
  const op = novaOpcao(nomeEvento || tituloContrato);
  op.itens = [{
    id: uid('it'),
    ref: 'custom',
    nome: nomeEvento || tituloContrato,
    bullet: nomeEvento ? `Execução do pacote fechado referente a ${nomeEvento}` : `Execução integral do objeto previsto em ${tituloContrato}`,
    unidade: cobrancaTipo === 'unico' ? 'pacote' : 'mês',
    preco: num(valor),
    cobranca: cobrancaTipo === 'unico' ? 'unico' : 'mensal',
    semQtd: true,
    verba: 0,
    qtd: 1,
  }];
  op.precoModo = 'fixo';
  op.valorTabela = num(valor);
  op.pontualidade = cobrancaTipo === 'mensal';
  op.kickoff = false;

  const clausulasCustom = textoLivre ? converterTextoEmClausulas(textoLivre) : [];
  const kSrc = colab || cli || {};

  const ct = {
    id: uid('ct'),
    numero: store.nextNumero('contratos', colab ? 'COLAB' : 'CT'),
    propostaId: '',
    propostaNumero: '',
    clienteId: cli?.id || '',
    colaboradorId: colab?.id || '',
    modeloId: textoLivre ? 'contrato_livre' : modelo.id,
    partes: colab ? 'prestador' : 'cliente',
    status: status || 'Rascunho',
    criadoEm: new Date().toISOString(),
    dataInicio: today(),
    dataAssinatura: today(),
    cidadeAssinatura: `${e.cidade}, Estado de ${e.estadoExtenso}`,
    contratante: {
      tipo: kSrc.tipo === 'PF' ? 'PF' : 'PJ',
      nome: kSrc.razaoSocial || kSrc.nome || nomeContratante || '',
      nomeFantasia: kSrc.nomeFantasia || kSrc.nome || nomeContratante || '',
      documento: kSrc.documento || kSrc.cpfCnpj || '',
      logradouro: kSrc.logradouro || '',
      numero: kSrc.numero || '',
      complemento: kSrc.complemento || '',
      bairro: kSrc.bairro || '',
      cidade: kSrc.cidade || e.cidade,
      uf: kSrc.uf || e.uf,
      cep: kSrc.cep || '',
      email: kSrc.email || '',
      whatsapp: kSrc.whatsapp || kSrc.telefone || '',
      representante: clone(kSrc.representante || { nome: kSrc.nome || '', cpf: kSrc.cpfResponsavel || '' }),
    },
    opcao: op,
    params: {
      ...regras,
      nomeEvento: nomeEvento || '',
      dataEvento: dataEvento || '',
      taxaRompimentoTipo: taxaRompimentoTipo || 'pct',
      taxaRompimentoValor: num(taxaRompimentoValor ?? PADRAO_EVENTO.taxaRompimentoPct),
      prazoEntrega: dataEvento ? `até ${fmtDate(dataEvento)}` : 'Conforme cronograma acordado',
      foroCidade: e.cidade,
      foroEstado: e.estadoExtenso,
    },
    tituloContrato: tituloContrato || modelo.tituloContrato,
    tipoServico: nomeEvento || tituloContrato,
    preambulo: colab ? (st.modelos.find((m) => m.id === 'colaborador_mei')?.preambulo || modelo.preambulo) : modelo.preambulo,
    fecho: modelo.fecho,
    clausulas: clausulasCustom.length ? clausulasCustom : clone(modelo.clausulas),
    testemunhas: [{ nome: '', cpf: '' }, { nome: '', cpf: '' }],
    kickoffPago: cobrancaTipo === 'unico',
    arquivoExterno: arquivoExterno || null,
    usarArquivoExterno: Boolean(arquivoExterno),
    arquivoAssinado: status === 'Assinado' && arquivoExterno ? clone(arquivoExterno) : null,
  };
  if (!clausulasCustom.length) aplicarCondicoes(ct);
  store.upsert('contratos', ct);
  return ct;
}

// ---------- Criação de Sessão de Onboarding ou Reunião de Alinhamento ----------
export function novoOnboarding({ clienteId = '', contratoId = '', tipo = 'onboarding', titulo = '', propostaId = '' } = {}) {
  const st = store.state;
  const cfg = st.settings.onboarding || {};
  const prop = propostaId ? st.propostas.find((x) => x.id === propostaId) : null;
  if (prop && !clienteId) clienteId = prop.clienteId || '';
  const linkedContract = contratoId || prop?.contratoId;
  const ct = linkedContract ? st.contratos.find((c) => c.id === linkedContract) : clienteId ? st.contratos.find((c) => c.clienteId === clienteId && !c.colaboradorId) : null;
  const cli = st.clientes.find((c) => c.id === (clienteId || ct?.clienteId)) || {};
  const isAli = tipo === 'alinhamento';
  const isApr = tipo === 'apresentacao';

  const slidesBase = clone(isApr ? (cfg.slidesApresentacao || []) : isAli ? (cfg.slidesAlinhamento || []) : (cfg.slidesOnboarding || []));
  const perguntasBase = clone(isApr ? (cfg.perguntasApresentacao || []) : isAli ? (cfg.perguntasAlinhamento || []) : (cfg.perguntasOnboarding || [])).map((p) => ({
    ...p,
    resposta: '',
  }));

  const sessao = {
    id: uid('onb'),
    numero: store.nextNumero('onboardings', isApr ? 'APR' : isAli ? 'ALI' : 'ONB'),
    tipo: isApr ? 'apresentacao' : isAli ? 'alinhamento' : 'onboarding',
    status: 'Em andamento', // 'Em andamento' | 'Concluído' | 'Ação Pendente'
    data: today(),
    clienteId: cli.id || '',
    nomeCliente: cli.nomeFantasia || cli.nome || ct?.contratante?.nomeFantasia || ct?.contratante?.nome || prop?.saudacao || '',
    contratoId: ct?.id || '',
    titulo: titulo || (isApr ? `Apresentação da proposta${prop ? ` ${prop.numero}` : ''} — ${cli.nomeFantasia || cli.nome || prop?.saudacao || 'Cliente'}` : isAli ? `Reunião de Alinhamento Estratégico — ${cli.nomeFantasia || cli.nome || 'Cliente'}` : `Onboarding & Triagem Inicial — ${cli.nomeFantasia || cli.nome || 'Cliente'}`),
    participantesCliente: cli.contato || cli.representante?.nome || '',
    responsavelFizgo: st.settings.empresa.representante || 'Equipe Fizgo Digital',
    slides: slidesBase,
    perguntas: perguntasBase,
    metas: {
      meta30d: isAli ? 'Executar ajustes solicitados e escalar campanhas de maior retorno' : 'Configurar acessos, aprovar linha editorial, realizar 1ª captação e subir campanhas de tráfego',
      meta60d: isAli ? 'Otimizar custo por lead (CPL) e testar novos ganchos criativos' : 'Otimizar público vencedor, estabilizar geração diária de leads e validar scripts de vendas',
      meta90d: isAli ? 'Consolidar previsibilidade de vendas e avaliar expansão de escopo' : 'Escalar verba nas campanhas com maior ROAS e consolidar máquina comercial',
      proximosPassos: isApr
        ? 'Enviar a proposta ajustada no WhatsApp\nGerar o contrato da opção escolhida e enviar para assinatura\nAgendar a reunião de onboarding'
        : isAli
        ? 'Enviar ata de alinhamento no grupo do WhatsApp\nAplicar ajustes acordados nas campanhas e criativos\nApresentar evolução no próximo ciclo'
        : 'Criar grupo oficial no WhatsApp com a equipe\nConcluir liberação de acessos (Meta / Google / Instagram)\nAgendar primeira sessão de captação / briefing de conteúdo\nApresentar planejamento no prazo combinado',
    },
    // Rastreamento de Insatisfação e Saúde da Conta (CSAT / NPS)
    satisfacao: {
      nota: null, // Avaliação real de 1 a 10, quando coletada
      saude: 'naoavaliado', // 'naoavaliado' | 'saudavel' | 'atencao' | 'critico'
      categoriasInsatisfacao: [],
      relatoInsatisfacao: '',
      planoAcao: '',
      responsavelAcao: '',
      prazoAcao: addDays(today(), 7),
      statusAcao: 'Em dia', // 'Em dia' | 'Pendente' | 'Em andamento' | 'Resolvido'
    },
    // Estudo prévio + Análise de Instagram (para surpreender na call)
    estudoCliente: {
      nicho: cli.segmento || '',
      especialidades: '',
      diferenciais: '',
      concorrentes: '',
      oportunidades: '',
    },
    instagram: {
      arroba: cli.instagram || '',
      seguidores: '',
      frequencia: '',
      notaBio: null,
      notaFeed: null,
      notaReels: null,
      pontosFortes: '',
      pontosMelhoria: '',
      printDataUrl: '',
    },
    ferramentas: {
      linksObservacoes: '',
      marcadas: [],
    },
    // Desenho de perfil da Persona
    persona: {
      nomePerfil: '',
      idadePerfil: '',
      localRenda: '',
      dores: '',
      desejos: '',
      objecoes: '',
      canais: '',
      gatilhoDecisao: '',
    },
    // Matriz SWOT
    swot: {
      forcas: '',
      fraquezas: '',
      oportunidades: '',
      ameacas: '',
    },
    // Mapeamento de Tráfego e Meta de Vendas
    trafego: {
      faturamentoAtual: 0,
      expectativaFaturamento: 0,
      ticketMedio: 0,
      investimentoMensal: 1500,
      taxaConversao: 12,
      cplEstimado: 15,
      observacoes: '',
    },
    // Ancoragem na Reunião de Vendas (para dar OK e gerar proposta na hora)
    ancoragem: {
      tituloOferta: 'Assessoria Estratégica Fizgo',
      escopoResumo: 'Gestão de tráfego pago\nEstratégia e roteiros de conteúdo\nOtimização de funil e acompanhamento de resultados',
      valorCheio: 3500,
      valorAncorado: 2490,
      cobranca: 'mensal',
      parcelas: 1,
      prazoCondicao: 'Condição válida para fechamento na reunião',
      okCliente: false,
    },
    // Alinhamento Estratégico de 45 em 45 dias
    proximaReuniao: addDays(today(), 45),
    alinhamento45: {
      investidoPeriodo: '',
      leadsPeriodo: '',
      vendasPeriodo: '',
      faturamentoPeriodo: '',
      resultadosDestaque: '',
      falhasIdentificadas: '',
      melhoriasAplicadas: '',
      acoesProximos45: '',
      contribuicaoCliente: 'Responder leads no WhatsApp em até 10 minutos\nEnviar feedbacks semanais de qualidade dos leads\nGravar vídeos brutos seguindo os roteiros enviados\nAprovar criativos dentro do prazo de 24h a 48h',
      mensagemImpacto: 'Os próximos 45 dias serão o nosso ciclo de aceleração: com o funil ajustado e execução alinhada dos dois lados, vamos transformar tráfego qualificado em faturamento previsível no caixa.',
    },
    notasSecoes: {}, // { chaveSecao: 'nota de rodapé caso o cliente fale algo' }
    propostasIds: prop ? [prop.id] : [],
    escolhas: {}, // propostaId → opção que o cliente escolheu na reunião
    historico: [], // alterações feitas na proposta durante a reunião
    observacoesGerais: '',
    criadoEm: new Date().toISOString(),
  };

  if(isAli) {
    const previous=[...(st.onboardings || [])].filter(o=>
      (sessao.clienteId && o.clienteId===sessao.clienteId) || (sessao.contratoId && o.contratoId===sessao.contratoId)
    ).sort((a,b)=>String(b.criadoEm || b.data || '').localeCompare(String(a.criadoEm || a.data || ''))).find(o=>o.marketing || o.operacao);
    inheritWorkshopContext(sessao,previous);
    inheritOperations(sessao, previous);
  }

  if (!isApr) { ensureOperations(sessao, st); ensureOperationsSlides(sessao); }
  store.upsert('onboardings', sessao);
  return sessao;
}

// Gera proposta oficial diretamente da ancoragem aprovada na reunião de vendas ("depois só dá o OK que faz a proposta")
export function gerarPropostaDaAncoragem(sessao) {
  const anc = sessao.ancoragem || {};
  const cli = sessao.clienteId ? store.find('clientes', sessao.clienteId) : null;
  const p = novaProposta(sessao.clienteId || null);
  const nome = sessao.clienteNome || sessao.nomeCliente || cli?.nomeFantasia || cli?.nome || 'Cliente';
  p.saudacao = nome;
  p.titulo = anc.tituloOferta || `Proposta Estratégica — ${nome}`;
  p.nicho = sessao.estrategia?.nicho || cli?.nicho || p.nicho || '';
  p.status = anc.okCliente ? 'Aprovada' : 'Enviada';

  const linhas = String(anc.escopoResumo || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const ehUnico = anc.cobranca === 'unico' || anc.cobranca === 'parcelado';
  const op = novaOpcao(anc.tituloOferta || 'Plano Recomendado');
  op.recomendado = true;
  op.precoModo = 'fixo';
  op.mensalAtivo = !ehUnico;
  op.unicoAtivo = ehUnico;
  if (ehUnico) {
    op.valorTabela = 0;
    op.valorUnicoManual = num(anc.valorAncorado);
    op.parcelamento = {
      modo: anc.cobranca === 'parcelado' ? 'parcelado_mensal' : 'avista',
      parcelas: Math.max(1, num(anc.parcelas) || 1),
    };
  } else {
    op.valorTabela = Math.max(num(anc.valorCheio), num(anc.valorAncorado));
    op.valorMensalFinalManual = num(anc.valorAncorado);
  }
  op.itens = (linhas.length ? linhas : ['Assessoria Estratégica Fizgo Digital']).map((txt, idx) => ({
    id: uid('it'),
    ref: '',
    nome: txt,
    bullet: txt,
    unidade: ehUnico ? 'projeto' : 'mês',
    preco: idx === 0 ? num(anc.valorAncorado) : 0,
    cobranca: ehUnico ? 'unico' : 'mensal',
    semQtd: true,
    verba: 0,
    qtd: 1,
    oculto: false,
  }));
  p.opcoes = [op];

  const tr = sessao.trafego || {};
  if (num(tr.investimentoMensal) > 0 || num(tr.ticketMedio) > 0) {
    p.projecao = {
      ativo: true,
      verba: num(tr.investimentoMensal),
      cpl: tr.cplEstimado === '' || tr.cplEstimado == null ? '' : num(tr.cplEstimado),
      conversao: tr.taxaConversao === '' || tr.taxaConversao == null ? '' : num(tr.taxaConversao),
      ticket: num(tr.ticketMedio),
      opcaoId: op.id,
    };
  }
  if (anc.prazoCondicao) p.garantia = anc.prazoCondicao;

  store.upsert('propostas', p);
  sessao.propostasIds ||= [];
  if (!sessao.propostasIds.includes(p.id)) sessao.propostasIds.push(p.id);
  sessao.escolhas ||= {};
  sessao.escolhas[p.id] = op.id;
  sessao.historico ||= [];
  sessao.historico.push({
    em: new Date().toISOString(),
    propostaId: p.id,
    numero: p.numero,
    texto: `Proposta ${p.numero} gerada direto da LP de Vendas (Ancorado: de ${brlShort(num(anc.valorCheio))} por ${brlShort(num(anc.valorAncorado))})`,
  });
  store.upsert('onboardings', sessao);
  return p;
}

// Reunião de apresentação da proposta: reabre a que ainda está em andamento ou cria uma nova
export function apresentacaoDaProposta(propostaId) {
  const aberta = (store.state.onboardings || []).find((o) => o.tipo === 'apresentacao' && o.status !== 'Concluído' && (o.propostasIds || []).includes(propostaId));
  return aberta || novoOnboarding({ tipo: 'apresentacao', propostaId });
}

// Contrato do prestador PJ: a Fizgo é a CONTRATANTE. Preenche a função (atribuições e SLAs da
// Bíblia Operacional), a remuneração e as multas direto no texto, que fica editável no contrato.
export function funcaoDoColaborador(colab) {
  const fs = store.state.catalogo.funcoes || [];
  return fs.find((f) => f.id === colab.funcaoId) || null;
}
function prepararContratoPJ(ct, colab) {
  const R = store.state.settings.regrasPJ;
  const f = funcaoDoColaborador(colab);
  const extras = (colab.funcoesAdicionais || []).map((id) => (store.state.catalogo.funcoes || []).find((x) => x.id === id) || (PJ_FUNCOES[id] && { id, nome: PJ_FUNCOES[id].nome || id })).filter(Boolean);
  const esc = escopoCombinadoPJ([f, ...extras], colab);
  const comissao = num(colab.comissaoPct);
  const rem = num(colab.remuneracao);
  const mensal = (colab.periodicidade || 'Mensal') === 'Mensal';
  const pc = (x) => `${pct(x)} (${inteiroExtenso(num(x))} por cento)`;
  const n = (x) => `${num(x)} (${inteiroExtenso(num(x))})`;
  const tabela = linhasTabelaPrestador(colab.tabelaValores);
  const porCliente = colab.periodicidade === 'Por Cliente' || tabela.length > 0;
  const minimoMulta = (m) => valorTxt(Math.max(rem, maiorValorTabela(tabela)) * num(m));
  const meses = (m) => porCliente
    ? `valor equivalente a ${n(m)} vezes a média mensal paga à **CONTRATADA** nos 6 (seis) meses anteriores ao fato, ou desde o início do contrato, se menor, e nunca inferior a ${minimoMulta(m)}`
    : `${valorTxt(rem * num(m))}, equivalente a ${n(m)} ${mensal ? 'vezes o valor mensal dos serviços' : 'vezes o valor de referência'}`;
  // "Valor dos serviços", nunca "salário" ou "remuneração fixa": o preço paga o escopo, não o tempo.
  const remTxt = {
    Mensal: `o valor mensal de ${valorTxt(rem)} pelo pacote de serviços descrito no escopo, independentemente do tempo que a **CONTRATADA** dedicar à sua execução`,
    'Por Projeto': `o valor de ${valorTxt(rem)} por projeto entregue e aprovado`,
    'Por Cliente': `o valor de ${valorTxt(rem)} por mês para cada cliente cuja produção esteja a cargo da **CONTRATADA** naquele mês`,
    'Por Hora': `o valor de ${valorTxt(rem)} por hora técnica efetivamente prestada, conforme relatório aprovado pela **CONTRATANTE**`,
  }[colab.periodicidade || 'Mensal'] || `o valor de ${valorTxt(rem)}`;
  const lista = (arr) => (arr || []).map((x) => `- ${x}`).join('\n');
  const vars = {
    funcao: esc.objeto,
    atribuicoes: lista(esc.escopo),
    entregas: lista(esc.entregaveis.map(([e, p]) => `**${e}:** ${p}.`)) || '- Cada demanda: no prazo de conclusão acordado por escrito no pedido.',
    erros: esc.erros,
    base: mensal && rem > 0 ? 'do valor mensal dos serviços' : 'do valor faturado pela **CONTRATADA**',
    remuneracao: remTxt,
    documentoFiscal: colab.tipo === 'PF' ? 'O pagamento será documentado por recibo ou RPA, com retenções e recolhimentos legalmente exigidos, discriminados pela CONTRATANTE.' : 'A prestadora emitirá nota fiscal idônea referente aos serviços, com as retenções legalmente exigidas.',
    pix: colab.chavePix ? ` (chave Pix ${colab.chavePix})` : '',
    multaAtraso: pc(R.multaAtrasoPct), multaNaoEntrega: pc(R.multaNaoEntregaPct), multaErroGrave: pc(R.multaErroGravePct), tetoMultas: pc(R.tetoMultasPct),
    diasNaoEntrega: n(R.diasNaoEntrega), prazoDefesa: n(R.prazoDefesaHoras), prazoAjuste: n(R.prazoAjusteHoras), avisoPrevio: n(R.avisoPrevioDias),
    diaNF: n(R.diaNF), diaPagamento: n(R.diaPagamento), diaPagamentoAtraso: n(R.diaPagamentoAtraso), anosSigilo: n(R.anosSigilo),
    multaSigilo: meses(R.multaSigiloMeses), multaAliciamento: meses(R.multaAliciamentoMeses),
  };
  const fill = (t) => String(t || '').replace(/\[\[(\w+)\]\]/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  ct.partes = 'prestador';
  ct.funcaoId = f?.id || '';
  ct.tipoServico = vars.funcao;
  ct.riscoPJ = esc.risco;
  ct.alertaPJ = esc.alerta || '';
  // Funções que não produzem obra criativa (TI, financeiro, atendimento) não precisam de cessão de direitos autorais.
  const prop = ct.clausulas.find((c) => c.id === 'propriedadePJ');
  if (prop && !esc.cessaoDireitos) Object.assign(prop, { titulo: 'DOCUMENTAÇÃO E CONFIGURAÇÕES', texto: PROPRIEDADE_SEM_OBRA });
  // Funções que desenvolvem software: a cessão cobre também sistemas e códigos (Lei 9.609/1998, art. 4º).
  if (prop && esc.software && !prop.texto.includes('9.609')) {
    const itens = (prop.texto.match(/\{\{n\}\}\.\d+\./g) || []).length;
    prop.texto += `\n\n{{n}}.${itens + 1}. Os sistemas, códigos-fonte, scripts, automações e integrações desenvolvidos pela **CONTRATADA** em razão deste contrato pertencem à **CONTRATANTE**, nos termos do art. 4º da Lei nº 9.609/1998, e serão entregues com o código-fonte, as credenciais e a documentação necessários para mantê-los, inclusive após o encerramento do contrato. Ferramentas e bibliotecas preexistentes da **CONTRATADA** ou de terceiros continuam de seus titulares e serão identificadas, com licença compatível com o uso contratado.`;
  }
  // Parte variável: base definida e demonstrada, para não parecer participação nos lucros de empregado.
  const rp = ct.clausulas.find((c) => c.id === 'remuneracaoPJ');
  if (rp && comissao > 0) {
    const base = colab.comissaoBase || 'o faturamento mensal de serviços efetivamente recebido pela **CONTRATANTE**, excluídos verbas de mídia, repasses a terceiros e tributos sobre a nota';
    const regra = `O valor variável será apurado mensalmente, pago no mês seguinte e acompanhado de demonstrativo da base de cálculo, que a **CONTRATADA** poderá conferir. Ele integra o preço dos serviços e não constitui participação nos lucros, nos resultados ou no capital da **CONTRATANTE**.`;
    const [primeiro, ...resto] = rp.texto.split('\n\n');
    if (rem > 0) {
      const variavel = `{{n}}.2. Além do valor fixo, a **CONTRATANTE** pagará à **CONTRATADA** um valor variável de ${pc(comissao)} sobre ${base}. ${regra}`;
      const renumerado = resto.map((t) => t.replace(/^\{\{n\}\}\.(\d+)\./, (m, d) => `{{n}}.${Number(d) + 1}.`));
      rp.texto = [primeiro, variavel, ...renumerado].join('\n\n');
    } else {
      // Só comissão: não há valor fixo mensal.
      const fiscal = primeiro.includes('nota fiscal') || primeiro.includes('recibo') ? ` ${vars.documentoFiscal}` : ' [[documentoFiscal]]';
      rp.texto = [`{{n}}.1. Pelos serviços do escopo, a **CONTRATANTE** pagará à **CONTRATADA** exclusivamente um valor variável de ${pc(comissao)} sobre ${base}. Não há valor fixo mensal. ${regra}${fiscal}`, ...resto].join('\n\n');
    }
  }
  ct.comissaoPct = comissao;
  ct.clausulas.forEach((c) => { c.texto = fill(c.texto); });
}

const PROPRIEDADE_SEM_OBRA = `{{n}}.1. As configurações, os cadastros, os documentos e os registros produzidos para a execução dos serviços nos sistemas da **CONTRATANTE** e de seus clientes pertencem a eles e permanecerão nesses sistemas, inclusive após o encerramento deste contrato.

{{n}}.2. Métodos, conhecimentos e ferramentas próprias da **CONTRATADA**, anteriores ou independentes deste contrato, continuam sendo dela.`;

// ---------- Avisos do sistema ----------
export function alertas() {
  const st = store.state;
  const hoje = today();
  const out = [];
  st.propostas.forEach((p) => {
    const cli = st.clientes.find((c) => c.id === p.clienteId);
    const nome = cli?.nomeFantasia || cli?.nome || p.saudacao || p.numero;
    const venc = addDays(p.data, p.validadeDias);
    const d = diffDays(hoje, venc);
    const ultimoContato = [p.enviadaEm?.slice(0, 10) || p.data, ...(p.followups || [])].sort().pop();
    const semResposta = diffDays(ultimoContato, hoje);
    const prop = { tipo: 'proposta', id: p.id };
    if (p.status === 'Enviada' && d < 0) out.push({ tipo: 'amber', ico: 'clock', titulo: `Proposta de ${nome} expirou`, texto: `Venceu em ${fmtDate(venc)}. Faça um follow-up ou renove a validade.`, href: `#/proposta/${p.id}`, wa: { ...prop, msg: 'followup' }, ordem: 2 });
    else if (p.status === 'Enviada' && d <= 2) out.push({ tipo: 'red', ico: 'clock', titulo: `Proposta de ${nome} vence ${d === 0 ? 'hoje' : `em ${d} dia${d > 1 ? 's' : ''}`}`, texto: 'Lembre o cliente de garantir as condições.', href: `#/proposta/${p.id}`, wa: { ...prop, msg: 'vencendo' }, ordem: 1 });
    else if (p.status === 'Enviada' && semResposta >= num(st.settings.regras.followupDias || 2)) out.push({ tipo: 'blue', ico: 'whatsapp', titulo: `Follow-up: ${nome}`, texto: `Proposta enviada há ${semResposta} dias sem resposta.`, href: `#/proposta/${p.id}`, wa: { ...prop, msg: 'followup' }, ordem: 2 });
    if (p.status === 'Aprovada' && !p.contratoId) out.push({ tipo: 'green', ico: 'sign', titulo: `${nome} aprovou — falta o contrato`, texto: 'Gere o contrato com 1 clique a partir da proposta.', href: `#/proposta/${p.id}`, ordem: 1 });
    if (p.status === 'Rascunho' && diffDays(p.data, hoje) >= 3) out.push({ tipo: 'blue', ico: 'send', titulo: `Rascunho parado: ${nome}`, texto: `Criado em ${fmtDate(p.data)} e ainda não enviado.`, href: `#/proposta/${p.id}`, ordem: 4 });
  });
  st.contratos.forEach((ct) => {
    const equipe = isContratoEquipe(ct);
    const nome = equipe ? (store.find('colaboradores', ct.colaboradorId)?.nome || ct.contratante.nome || ct.numero) : (ct.contratante.nomeFantasia || ct.contratante.nome || ct.numero);
    const c = calcOpcao(ct.opcao, ct.params);
    if (ct.autentique?.recusado && ct.status !== 'Assinado') out.push({ tipo: 'red', ico: 'x', titulo: `${nome} recusou a assinatura`, texto: 'Veja o motivo no contrato e reenvie após ajustar.', href: `#/contrato/${ct.id}`, ordem: 0 });
    else if (ct.status === 'Enviado' && ct.autentique?.assinaturas?.some((s) => s.assinou) && faltaFizgo(ct)) out.push({ tipo: 'green', ico: 'sign', titulo: `${nome} assinou — falta a sua assinatura`, texto: `${ct.numero} · assine pelo e-mail do Autentique para concluir.`, href: `#/contrato/${ct.id}`, ordem: 0 });
    else if (['Rascunho', 'Enviado'].includes(ct.status) && diffDays(ct.criadoEm.slice(0, 10), hoje) >= 3) out.push({ tipo: 'amber', ico: 'sign', titulo: `Contrato de ${nome} sem assinatura`, texto: `${ct.numero} · gerado há ${diffDays(ct.criadoEm.slice(0, 10), hoje)} dias.`, href: `#/contrato/${ct.id}`, wa: ct.autentique?.linkCliente ? { tipo: 'contrato', id: ct.id, msg: 'assinatura' } : undefined, ordem: 2 });
    if (ct.autentique?.sandbox && ct.status === 'Enviado') out.push({ tipo: 'amber', ico: 'alert', titulo: `${ct.numero} foi enviado em modo teste`, texto: 'Assinatura de teste não tem validade jurídica. Desligue o modo teste em Configurações e reenvie.', href: `#/contrato/${ct.id}`, ordem: 1 });
    // Kickoff, fidelidade, renovação e reajuste são regras de cliente; a equipe segue o próprio contrato.
    if (ct.status !== 'Assinado' || equipe) return;
    if (c.kickoff && !ct.kickoffPago) out.push({ tipo: 'red', ico: 'wallet', titulo: `Kickoff pendente: ${nome}`, texto: `${brlShort(c.kickoff)} a receber via Pix.`, href: `#/contrato/${ct.id}`, wa: { tipo: 'contrato', id: ct.id, msg: 'kickoff' }, ordem: 1 });
    if (!c.temMensal) return;
    const fimFid = addMonths(ct.dataInicio, ct.params.mesesSemFidelidade);
    const dFid = diffDays(hoje, fimFid);
    if (dFid >= 0 && dFid <= 15) out.push({ tipo: 'blue', ico: 'target', titulo: `${nome}: fim do período sem fidelidade em ${dFid} dia${dFid === 1 ? '' : 's'}`, texto: 'Hora de apresentar resultados e reforçar o relacionamento.', href: `#/contrato/${ct.id}`, ordem: 3 });
    const fim = addMonths(ct.dataInicio, ct.params.prazoMeses);
    const dFim = diffDays(hoje, fim);
    if (dFim >= 0 && dFim <= num(ct.params.avisoPrevioDias) + 15) out.push({ tipo: 'amber', ico: 'refresh', titulo: `Renovação de ${nome} em ${dFim} dias`, texto: `Vigência termina em ${fmtDate(fim)}. Marque a conversa de resultados.`, href: `#/contrato/${ct.id}`, wa: { tipo: 'contrato', id: ct.id, msg: 'renovacao' }, ordem: 2 });
    // Reajuste anual: a cada 12 meses de contrato
    const anos = Math.ceil(Math.max(1, diffDays(ct.dataInicio, hoje)) / 365);
    const aniv = addMonths(ct.dataInicio, 12 * anos);
    const dAniv = diffDays(hoje, aniv);
    if (dAniv >= 0 && dAniv <= 30 && !(ct.reajustes || []).some((r) => r.data >= addDays(aniv, -45))) out.push({ tipo: 'amber', ico: 'trending', titulo: `Reajuste anual de ${nome} em ${dAniv} dia${dAniv === 1 ? '' : 's'}`, texto: `Mensalidade atual ${brlShort(ct.mensalidadeVigente || c.final)}. Aplique o IGP-M no contrato.`, href: `#/contrato/${ct.id}`, ordem: 2 });
  });
  (st.colaboradores || []).forEach((c) => {
    const docs = c.documentos || [];
    const isPj = c.tipo === 'MEI' || c.tipo === 'PJ';
    const total = isPj ? 3 : 2;
    const hasRes = docs.some((d) => d.tipoDoc === 'residencia');
    const hasIdt = docs.some((d) => d.tipoDoc === 'identidade');
    const hasCnp = docs.some((d) => d.tipoDoc === 'cnpj');
    const count = (hasRes ? 1 : 0) + (hasIdt ? 1 : 0) + (isPj && hasCnp ? 1 : 0);
    if (count < total && c.status !== 'Inativo') {
      out.push({
        tipo: 'amber',
        ico: 'file',
        titulo: `Dossiê incompleto: ${c.nome}`,
        texto: `Faltam ${total - count} documento(s) cadastrais para regularização jurídica.`,
        href: '#/colaboradores',
        ordem: 3,
      });
    }
  });
  (st.onboardings || []).forEach((s) => {
    const sat = s.satisfacao || {};
    const nome = s.nomeCliente || s.titulo || s.numero;
    if ((sat.saude === 'critico' || sat.saude === 'atencao') && sat.statusAcao !== 'Resolvido') {
      out.push({
        tipo: sat.saude === 'critico' ? 'red' : 'amber',
        ico: 'alert',
        titulo: `${sat.saude === 'critico' ? 'Insatisfação Crítica' : 'Ponto de Atenção'}: ${nome}`,
        texto: `${(sat.categoriasInsatisfacao || []).join(', ') || sat.relatoInsatisfacao || 'Plano de ação corretivo pendente no alinhamento.'}`,
        href: `#/onboarding/${s.id}`,
        ordem: sat.saude === 'critico' ? 0 : 1,
      });
    }
  });
  return out.sort((a, b) => a.ordem - b.ordem);
}
