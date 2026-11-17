import assert from 'node:assert/strict';
import { store, freshState } from '../js/store.js';
import { novaOpcaoLivre, novaProposta, gerarContrato, gerarContratoColaborador, salvarPlanoNaTabela, opcaoDoPlano, gerarPropostaDaAncoragem, revisarContratoRascunho } from '../js/flow.js';
import { calcOpcao, entregaveis } from '../js/calc.js';
import { contratoBlocks } from '../js/render-contrato.js';
import { signatariosAutentique } from '../js/autentique.js';
import { contractIssues } from '../js/contract-checks.js';
import { fmtDoc } from '../js/util.js';

const originalSave = store.save;
store.save = () => {};
store.state = freshState();
try {
  const p = novaProposta();
  p.nicho = 'endocrinologia';
  p.opcoes = ['Essencial', 'Estratégico', 'Completo'].map((name, i) => ({
    ...novaOpcaoLivre(name), valorMensalFinalManual: 1250.15 + i * 500,
    escopoLivre: `Entrega manual ${i + 1}\nCopy <personalizada> & conteúdo`,
    condicoesExtras: 'Verba de mídia paga separadamente.',
  }));
  const savedRules = structuredClone(p.regrasComerciais);
  store.state.settings.regras.descontoPontualidade = 799;
  store.state.settings.regras.kickoffPct = 99;
  const selected = p.opcoes[1];
  const before = calcOpcao(selected, savedRules);
  const ct = gerarContrato(p.id, selected.id);
  assert.equal(ct.modeloId, 'rev_202611_medico_recorrente');
  assert.deepEqual(calcOpcao(ct.opcao, ct.params), before);
  assert.equal(before.final, 1750.15);
  assert.equal(before.kickoff, 0);
  assert.equal(before.pontualidade, 0);
  assert.equal(ct.opcao.nome, 'Estratégico');
  assert.deepEqual(entregaveis(ct.opcao), ['Entrega manual 2', 'Copy &lt;personalizada&gt; &amp; conteúdo']);
  const document = contratoBlocks(ct, store.state.settings).map(b => b.html).join('');
  assert(document.includes('Entrega manual 2'));
  assert(!document.includes('Entrega manual 1'));
  assert(!document.includes('[cláusula removida]'));
  assert(!/\{\{|\[\[/.test(document));
  assert(!document.includes('IRREDUTÍVEL'));
  assert.equal(fmtDoc('00000000e08g12'), '00.000.000/E08G-12');
  assert.equal(fmtDoc('12345678900'), '123.456.789-00');
  const complete = structuredClone(ct);
  complete.contratante = { tipo: 'PJ', nome: 'Empresa QA', documento: '00.000.000/E08G-12', logradouro: 'Rua QA', cidade: 'Três Lagoas', uf: 'MS', cep: '79600-000', representante: { nome: 'Responsável QA' } };
  assert.deepEqual(contractIssues(complete, store.state.settings), []);
  complete.contratante.documento = '';
  assert(contractIssues(complete, store.state.settings).some(x => x.includes('CPF ou CNPJ')));

  const catalog = salvarPlanoNaTabela(selected, 'Manual salvo QA');
  const reloaded = opcaoDoPlano(catalog.plano.id);
  assert.equal(reloaded.escopoLivre, selected.escopoLivre);
  assert.equal(calcOpcao(reloaded, savedRules).final, before.final);
  assert.equal(calcOpcao(reloaded, savedRules).kickoff, 0);

  const oneOff = { ...novaOpcaoLivre('Projeto'), mensalAtivo: false, unicoAtivo: true, valorUnicoManual: 100,
    parcelamento: { modo: 'parcelado_mensal', parcelas: 3, entradaValor: 0 } };
  let c = calcOpcao(oneOff);
  assert.equal(c.valorParcelaUnico, 33.33);
  assert.equal(c.ultimaParcelaUnico, 33.34);
  assert.equal(c.erroParcelamento, '');
  oneOff.valorUnicoManual = .06; oneOff.parcelamento.parcelas = 10;
  c = calcOpcao(oneOff);
  assert(c.erroParcelamento, 'Não deve permitir última parcela negativa');

  const meeting = gerarPropostaDaAncoragem({ estrategia: { nicho: 'endocrinologia' }, ancoragem: { escopoResumo: 'Conteúdo médico', valorAncorado: 1500 } });
  assert.equal(meeting.nicho, 'endocrinologia');

  for (const tipo of ['PJ', 'PF', 'CLT']) {
    const colab = { id: tipo, tipo, nome: 'Profissional QA', cargo: 'Designer', remuneracao: 2500,
      cpfCnpj: tipo === 'PJ' ? '12.345.678/0001-90' : '123.456.789-00',
      dataInicio: '2026-11-16', jornada: 'Segunda a sexta, 8h às 17h, intervalo de 1h, 40h semanais',
      localTrabalho: 'Presencial — endereço contratual', normaColetiva: 'Enquadramento QA para validação',
    };
    store.state.colaboradores.push(colab);
    const generated = gerarContratoColaborador(tipo);
    assert.equal(generated.regimeContratacao, tipo);
    assert.equal(generated.contratante.tipo, tipo === 'PJ' ? 'PJ' : 'PF');
    const html = contratoBlocks(generated, store.state.settings).map(b => b.html).join('');
    assert(!/\{\{|\[\[/.test(html), `${tipo}: variável sem preenchimento`);
    assert(!html.includes('[cláusula removida]'), `${tipo}: referência inválida`);
    if (tipo === 'CLT') {
      assert.equal(generated.partes, 'emprego');
      assert(html.includes('EMPREGADORA'));
      assert(html.includes('EMPREGADO(A)'));
      assert(!html.includes('multa moratória'));
      assert(signatariosAutentique(generated).some(s => s.papel === 'Empregado(a)'));
    } else {
      assert.equal(generated.partes, 'prestador');
      assert(html.includes(tipo === 'PF' ? 'RPA' : 'nota fiscal'));
      assert(!html.includes('entre pessoas jurídicas, nos termos'));
    }
    generated.opcao.valorMensalFinalManual = 2700;
    const updated = contratoBlocks(generated, store.state.settings).map(b => b.html).join('');
    assert(updated.includes('2.700,00'), `${tipo}: alteração de valor não refletida no documento`);
    assert(!updated.includes('2.500,00'), `${tipo}: valor antigo permaneceu na cláusula de remuneração`);
  }
  store.state.colaboradores.push({ id: 'projeto-pf', tipo: 'PF', nome: 'Freelancer QA', remuneracao: 800, periodicidade: 'Por Projeto' });
  const project = gerarContratoColaborador('projeto-pf');
  assert.equal(calcOpcao(project.opcao, project.params).unicoTotal, 800);
  assert.equal(calcOpcao(project.opcao, project.params).temMensal, false);
  assert(contratoBlocks(project, store.state.settings).map(b => b.html).join('').includes('por projeto entregue e aprovado'));

  // Todo modelo mensal revisado deve definir também o pagamento de extras pontuais.
  for (const model of store.state.modelos.filter(m => m.categoria === 'cliente' && m.revisaoJuridica && m.clausulas.some(c => c.id === 'pagamento' && c.cond === 'mensal'))) {
    assert(model.clausulas.some(c => c.id === 'avulsos' || c.id === 'pagamentoUnico'), model.id);
  }
  store.state.colaboradores.push({ id: 'sem-valor', tipo: 'PJ', remuneracao: 0 });
  assert.throws(() => gerarContratoColaborador('sem-valor'), /remuneração/);
  store.state.colaboradores.push({ id: 'clt-incompleto', tipo: 'CLT', remuneracao: 2500 });
  assert.throws(() => gerarContratoColaborador('clt-incompleto'), /Complete cargo/);
  assert.throws(() => gerarContratoColaborador('CLT', 'rev_202611_colaborador_mei'), /regime/);

  const signed = structuredClone(ct);
  signed.status = 'Assinado';
  const signedBefore = structuredClone(signed);
  assert.throws(() => revisarContratoRascunho(signed), /aditivo/);
  assert.deepEqual(signed, signedBefore);
} finally {
  store.save = originalSave;
  store.state = null;
}
console.log('Planos livres, valores congelados, escopo, parcelas e regimes PJ/PF/CLT: OK');
