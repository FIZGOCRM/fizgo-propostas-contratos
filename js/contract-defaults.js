// Padrões de cada tipo de contrato. São pontos de partida, nunca regras únicas:
// tudo pode ser alterado no contrato, e o que for específico de um cliente fica só no contrato dele.

// Pacote fechado / prestação única até a data de um evento (contrato de CLIENTE).
export const PADRAO_EVENTO = {
  parcelas: 1,
  entradaPct: 50,
  taxaRompimentoPct: 50,
  comissaoBase: 'a receita bruta do evento ou projeto, conforme demonstrativo apresentado pela CONTRATANTE',
  comissaoPrazo: 'em até 5 (cinco) dias úteis após o fechamento da apuração',
  entregaveis: (nomeEvento) => [
    `Planejamento e criativos de divulgação de ${nomeEvento}`,
    'Execução das entregas do pacote até a data do evento',
  ],
};

// Comissão sobre ganhos em contratos de cliente (taxa de sucesso), quando não houver base própria.
export const PADRAO_COMISSAO_CLIENTE = {
  base: 'a receita bruta apurada com o projeto, conforme demonstrativo apresentado pela CONTRATANTE',
  prazo: 'em até 5 (cinco) dias úteis após o fechamento da apuração do período',
};

// Contrato da EQUIPE (prestador PJ, autônomo, CLT ou coworking) x contrato de CLIENTE.
// Cada área tem números, avisos e critérios próprios: custo da equipe nunca entra como receita.
export const isContratoEquipe = (ct) => Boolean(
  ct && (ct.colaboradorId || ct.partes === 'prestador' || ct.partes === 'emprego' ||
    ['colaborador_mei', 'colaborador_autonomo', 'colaborador_clt', 'sublocacao_ia'].includes(ct.modeloId) ||
    ['colaborador_mei', 'colaborador_autonomo', 'colaborador_clt', 'sublocacao_ia'].includes(ct.revisaoJuridica?.baseId))
);

// Tabela de valores por serviço do prestador (ex.: R$ 170 por cliente de design, R$ 150 por captação).
// tipo 'cliente': valor mensal por cliente atendido naquele serviço; tipo 'unidade': valor por entrega realizada.
export const linhasTabelaPrestador = (tabela) => (tabela || []).filter((l) => l && Number(l.valor) > 0 && String(l.servico || '').trim());
export const maiorValorTabela = (tabela) => Math.max(0, ...linhasTabelaPrestador(tabela).map((l) => Number(l.valor)));
