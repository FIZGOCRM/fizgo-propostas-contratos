// Escopo CONTRATUAL de cada função contratada como PJ.
// A Bíblia Operacional (catalogo.funcoes) descreve a rotina interna; o contrato PJ só pode conter
// o resultado a entregar e o prazo de conclusão. Tempo de resposta em horas/minutos, rotina diária,
// reporte a superior e plantão são indícios de subordinação e ficam fora do contrato.

export const PJ_FUNCOES = {
  ti: {
    objeto: 'suporte técnico em tecnologia da informação e sistemas',
    escopo: [
      'Configuração de novos clientes nas ferramentas de gestão, com cadastro e envio dos convites de acesso.',
      'Configuração técnica da conexão dos canais digitais (Instagram, Facebook e demais integrações).',
      'Criação da estrutura de pastas e das permissões de cada cliente no repositório de arquivos.',
      'Solução de chamados técnicos sobre acessos, sistemas e equipamentos.',
      'Revogação dos acessos de clientes e prestadores encerrados.',
    ],
    entregaveis: [
      ['Novo cliente configurado e convites enviados', 'até 2 (dois) dias úteis após a abertura do chamado'],
      ['Estrutura de pastas e permissões do cliente', 'até 2 (dois) dias úteis após a abertura do chamado'],
      ['Chamado técnico solucionado, ou com diagnóstico e plano de solução', 'até 1 (um) dia útil após a abertura do chamado'],
      ['Acessos revogados', 'até 1 (um) dia útil após a solicitação'],
    ],
    erros: 'configuração incorreta, permissão concedida ou revogada de forma errada, estrutura de pastas fora do padrão ou chamado encerrado sem solução',
    cessaoDireitos: false,
    risco: 'medio',
    alerta: 'Suporte de TI tende a ser contínuo e sob demanda. Mantenha os pedidos por chamado escrito, sem plantão nem obrigação de estar disponível em horário fixo, e deixe o prestador decidir quando e de onde atende.',
  },
  redes: {
    objeto: 'suporte e manutenção de redes e desenvolvimento de soluções de tecnologia',
    escopo: [
      'Instalação, configuração e manutenção preventiva e corretiva das redes de dados (cabeadas e sem fio), roteadores, switches e pontos de acesso da CONTRATANTE e dos clientes por ela indicados.',
      'Solução dos chamados técnicos de rede, conectividade e equipamentos abertos por escrito.',
      'Desenvolvimento e implantação das soluções de tecnologia solicitadas por escrito (sistemas, automações e integrações), com a documentação necessária para operá-las.',
      'Registro das configurações, da topologia e dos acessos de cada rede no repositório indicado pela CONTRATANTE.',
    ],
    entregaveis: [
      ['Chamado de rede solucionado, ou com diagnóstico e plano de solução', 'até 2 (dois) dias úteis após a abertura do chamado'],
      ['Manutenção preventiva das redes sob responsabilidade da CONTRATADA', '1 (uma) vez por mês, em data combinada por escrito com cada cliente'],
      ['Solução de tecnologia desenvolvida e implantada', 'no prazo e nas especificações acordados por escrito em cada pedido'],
      ['Configurações e acessos documentados', 'até 2 (dois) dias úteis após cada alteração'],
    ],
    erros: 'configuração incorreta, rede ou equipamento deixado inoperante por falha na execução, acessos não documentados ou solução entregue fora das especificações do pedido',
    cessaoDireitos: true,
    software: true,
    risco: 'medio',
    alerta: 'Suporte de redes é contínuo e sob demanda. Mantenha os pedidos por chamado escrito, sem plantão nem horário fixo, e deixe o prestador decidir quando e de onde atende. O percentual sobre soluções deve ter base demonstrada a cada mês.',
  },
  designer: {
    objeto: 'criação de peças gráficas (design)',
    escopo: [
      'Criação das peças gráficas solicitadas por briefing, nas especificações técnicas de cada plataforma.',
      'Criação dos criativos de tráfego solicitados por briefing.',
      'Disponibilização dos arquivos finais e editáveis no repositório indicado.',
    ],
    entregaveis: [
      ['Lote de peças do mês', 'até 2 (dois) dias úteis após o briefing completo e, no mínimo, 2 (dois) dias antes da data de publicação informada'],
      ['Criativo de tráfego', 'até 2 (dois) dias úteis após o briefing completo'],
      ['Arquivos finais e editáveis no repositório', 'na data da entrega da peça'],
    ],
    erros: 'erros de ortografia na arte, dimensões incorretas, uso fora da identidade visual do cliente ou envio de arquivo errado',
    cessaoDireitos: true,
    risco: 'baixo',
  },
  editor: {
    objeto: 'edição de vídeo',
    escopo: [
      'Edição dos vídeos a partir dos brutos e roteiros fornecidos, com decupagem, cor, trilha licenciada, legendas e capa.',
      'Exportação nas especificações técnicas e disponibilização do vídeo final e do projeto editável no repositório indicado.',
    ],
    entregaveis: [
      ['Vídeo editado', 'até 3 (três) dias úteis após a disponibilização dos brutos e, no mínimo, 2 (dois) dias antes da data de publicação informada'],
      ['Vídeo final e projeto editável no repositório', 'na data da entrega do vídeo'],
    ],
    erros: 'erros de ortografia nas legendas, falhas de áudio ou de corte, legenda fora da área segura ou exportação fora das especificações',
    cessaoDireitos: true,
    risco: 'baixo',
  },
  captador: {
    objeto: 'captação de vídeo e fotografia',
    escopo: [
      'Captação de vídeo e fotografia nas datas acordadas com a CONTRATANTE e com o cliente, conforme roteiro aprovado e especificações técnicas.',
      'Disponibilização de todas as tomadas no repositório indicado, com a nomenclatura padronizada.',
      'Relatório de cada captação.',
    ],
    entregaveis: [
      ['Proposta de datas de captação', 'até a última semana do mês anterior'],
      ['Brutos completos no repositório', 'no mesmo dia da captação'],
      ['Relatório da captação', 'até o dia útil seguinte à captação'],
    ],
    erros: 'arquivos corrompidos ou perdidos, captação fora das especificações técnicas ou tomadas do roteiro não realizadas',
    cessaoDireitos: true,
    risco: 'medio',
    alerta: 'Se o captador usa equipamentos da Fizgo, registre o empréstimo em termo de comodato. O ideal é que use o próprio equipamento e possa mandar outro profissional qualificado em seu lugar.',
  },
  copy: {
    objeto: 'redação publicitária e planejamento de conteúdo',
    escopo: [
      'Análise prévia de cada novo cliente, com hipóteses de conteúdo.',
      'Planejamento mensal de conteúdo, com as copys e os roteiros de cada peça.',
      'Ajustes do planejamento pedidos pelo cliente.',
    ],
    entregaveis: [
      ['Análise prévia com, no mínimo, 5 (cinco) hipóteses de conteúdo', 'antes da reunião de início do cliente'],
      ['Planejamento mensal completo (copys e roteiros)', 'até o 2º (segundo) sábado de cada mês'],
      ['Ajustes do planejamento pedidos pelo cliente', 'até 1 (um) dia útil após o retorno do cliente'],
    ],
    erros: 'erros de ortografia, informação incorreta sobre o cliente ou descumprimento de norma de conselho profissional indicada na ficha do cliente',
    cessaoDireitos: true,
    risco: 'baixo',
  },
  gt: {
    objeto: 'gestão de tráfego pago e de projetos de marketing',
    escopo: [
      'Planejamento, criação, gestão e otimização das campanhas de tráfego pago dos clientes indicados, com acesso por convite via Business Manager.',
      'Configuração inicial de cada novo cliente e planejamento inicial das campanhas.',
      'Revisão das contas e relatório de resultados ao cliente.',
      'Material e condução das reuniões de alinhamento com os clientes indicados.',
    ],
    entregaveis: [
      ['Configuração inicial e planejamento das campanhas do novo cliente', 'até 3 (três) dias úteis após a reunião de início'],
      ['Relatório de resultados ao cliente', 'semanalmente'],
      ['Análise mensal dos criativos (ranking e top 3)', 'até o 5º (quinto) dia útil do mês seguinte'],
      ['Material da reunião de alinhamento', 'até 5 (cinco) dias antes da reunião'],
    ],
    erros: 'configuração errada de campanha, de orçamento ou de público, ou relatório com dados incorretos',
    cessaoDireitos: true,
    risco: 'medio',
    alerta: 'Evite que o gestor de tráfego responda a um chefe no dia a dia ou cumpra metas de equipe. Combine resultados por cliente e deixe a rotina de trabalho com ele.',
  },
  account: {
    objeto: 'atendimento e sucesso do cliente (customer success)',
    escopo: [
      'Condução do processo de entrada de novos clientes, com grupo de comunicação e formulários.',
      'Registro do retorno dos clientes sobre as entregas e agendamento das publicações aprovadas.',
      'Acompanhamento da satisfação das contas e aplicação das ações de retenção.',
    ],
    entregaveis: [
      ['Grupo do novo cliente criado e configurado', 'até 1 (um) dia útil após o aceite da proposta'],
      ['Retorno do cliente registrado e repassado', 'até 1 (um) dia útil após o retorno'],
      ['Publicação aprovada agendada', 'no mínimo 2 (dois) dias antes da data de publicação'],
      ['Mapa de satisfação das contas atualizado', 'mensalmente'],
    ],
    erros: 'informação repassada de forma incorreta ao cliente ou à equipe, ou publicação agendada com versão não aprovada',
    cessaoDireitos: false,
    risco: 'alto',
    alerta: 'atender clientes em nome da Fizgo, com tempo de resposta curto e rotina diária, é o perfil típico de empregado. Prefira contratar pela CLT ou limitar o PJ a um projeto com escopo fechado.',
  },
  gestor_operacional: {
    nome: 'Gestor Operacional',
    objeto: 'gestão operacional do fluxo de produção',
    escopo: [
      'Organização do fluxo de produção dos clientes na ferramenta de gestão: cronogramas, distribuição dos pedidos aos prestadores e acompanhamento dos prazos.',
      'Conferência de qualidade das entregas antes do envio ao cliente.',
      'Relatório mensal da operação, com entregas realizadas, atrasos, gargalos e propostas de melhoria.',
    ],
    entregaveis: [
      ['Cronograma de produção do mês de cada cliente', 'até o último dia útil do mês anterior'],
      ['Conferência de qualidade das entregas', 'até 1 (um) dia útil após a conclusão pelo prestador'],
      ['Relatório mensal da operação', 'até o 5º (quinto) dia útil do mês seguinte'],
    ],
    erros: 'cronograma com datas incorretas, entrega enviada ao cliente sem conferência ou relatório com dados incorretos',
    cessaoDireitos: false,
    risco: 'alto',
    alerta: 'gestão operacional coordena outras pessoas e participa da rotina interna, perfil típico de cargo de confiança empregado. Se mantiver PJ, ele coordena o fluxo de pedidos, mas não pode contratar, advertir ou desligar ninguém, nem ser apresentado como chefe da equipe.',
  },
  comercial: {
    nome: 'Comercial / Promoção de vendas',
    objeto: 'promoção de vendas e prospecção comercial',
    escopo: [
      'Prospecção de novos clientes para os serviços da CONTRATANTE, por meios e em horários definidos pela própria CONTRATADA.',
      'Apresentação das propostas comerciais elaboradas pela CONTRATANTE aos clientes prospectados.',
      'Encaminhamento à CONTRATANTE dos clientes interessados, para negociação final e assinatura do contrato, que cabem exclusivamente à CONTRATANTE.',
    ],
    entregaveis: [
      ['Registro de cada oportunidade na ferramenta indicada pela CONTRATANTE', 'até 2 (dois) dias úteis após o primeiro contato com o cliente'],
      ['Relatório mensal das oportunidades prospectadas', 'até o 5º (quinto) dia útil do mês seguinte'],
    ],
    erros: 'informação incorreta repassada ao cliente sobre serviços, preços ou condições, ou oportunidade não registrada',
    cessaoDireitos: false,
    risco: 'medio',
    alerta: 'Venda por comissão pode ser enquadrada como representação comercial (Lei 4.886/1965), que exige registro no CORE e dá direito a indenização de 1/12 das comissões ao fim do contrato. Confirme o enquadramento com o advogado. Sem metas impostas, sem horário e com liberdade para vender produtos de outras empresas.',
  },
  financeiro: {
    objeto: 'serviços de rotinas financeiras (BPO financeiro)',
    escopo: [
      'Lançamento das entradas e saídas e conciliação bancária no sistema financeiro indicado.',
      'Execução do calendário de emissão de notas fiscais e dos ciclos de cobrança.',
      'Arquivamento dos contratos assinados no repositório indicado.',
      'Relatório mensal de resultado (DRE).',
    ],
    entregaveis: [
      ['Conciliação bancária', 'semanalmente, referente à semana anterior'],
      ['Ciclos de cobrança', 'nas datas do calendário financeiro acordado'],
      ['Contrato assinado arquivado', 'até 1 (um) dia útil após a assinatura'],
      ['DRE do mês', 'até o 5º (quinto) dia útil do mês seguinte'],
    ],
    erros: 'lançamento ou conciliação incorreta, cobrança enviada com valor ou destinatário errado, ou relatório com dados incorretos',
    cessaoDireitos: false,
    risco: 'alto',
    alerta: 'rotina financeira interna, diária e com reporte à diretoria é típica de empregado. Prefira a CLT ou contratar uma empresa de BPO financeiro que atenda vários clientes.',
  },
};

// Prazos em horas ou minutos e rotinas diárias indicam disponibilidade/jornada, não entrega.
const SINAL_SUBORDINACAO = /\b(\d+\s*(h|horas?|minutos?)\b(?!\s*antes)|diariamente|todos os dias|plantão|imediatamente)/i;

// Monta o escopo contratual da função. Funções criadas pelo usuário usam a Bíblia, sem os prazos de resposta.
export function escopoContratualPJ(funcao, colab = {}) {
  const fixo = funcao && PJ_FUNCOES[funcao.id];
  if (fixo) return { ...fixo, removidos: [] };
  const atribuicoes = funcao?.atribuicoes?.length ? funcao.atribuicoes : [colab.especialidade || 'Execução das demandas da especialidade da CONTRATADA registradas por escrito.'];
  const todas = (funcao?.entregas || []).map(([e, p]) => [e, p]);
  const removidos = todas.filter(([, p]) => SINAL_SUBORDINACAO.test(p));
  return {
    objeto: funcao?.nome || colab.cargo || 'serviços especializados de marketing',
    escopo: atribuicoes,
    entregaveis: todas.filter((x) => !removidos.includes(x)),
    erros: 'entrega fora das especificações do pedido ou dos padrões técnicos acordados',
    cessaoDireitos: true,
    risco: removidos.length ? 'medio' : 'baixo',
    alerta: removidos.length ? `Prazos em horas ou rotina diária foram retirados do contrato por indicarem jornada: ${removidos.map(([e]) => e).join('; ')}.` : '',
    removidos,
  };
}

const NIVEL = { baixo: 0, medio: 1, alto: 2 };

// Junta a função principal e as funções adicionais do prestador num único escopo contratual.
export function escopoCombinadoPJ(funcoes, colab = {}) {
  const partes = funcoes.filter(Boolean).map((f) => escopoContratualPJ(f, colab));
  if (partes.length <= 1) return partes[0] || escopoContratualPJ(null, colab);
  return {
    objeto: ((o) => (o.length > 1 ? `${o.slice(0, -1).join(', ')} e ${o[o.length - 1]}` : o[0] || ''))(partes.map((p) => p.objeto)),
    escopo: partes.flatMap((p) => p.escopo),
    entregaveis: partes.flatMap((p) => p.entregaveis),
    erros: partes.map((p) => p.erros).join('; '),
    cessaoDireitos: partes.some((p) => p.cessaoDireitos),
    software: partes.some((p) => p.software),
    risco: partes.reduce((r, p) => (NIVEL[p.risco] > NIVEL[r] ? p.risco : r), 'baixo'),
    alerta: partes.map((p) => p.alerta).filter(Boolean).join(' '),
    removidos: partes.flatMap((p) => p.removidos),
  };
}

