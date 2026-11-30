// Minutas versionadas. Nunca substituem automaticamente modelos personalizados ou contratos existentes.
import { contractIsLocked, IMAGE_CLAUSE, DELIVERY_CLAUSE } from './contract-clauses.js';

export const LEGAL_REVIEW = '2026-11';
export const reviewedModelId = id => `rev_202611_${id}`;
export const preferredModel = (id, models) => models.find(m => m.id === reviewedModelId(id)) || models.find(m => m.id === id);

const clause = (id, titulo, texto, cond) => ({ id, titulo, texto, ativo: true, ...(cond ? { cond } : {}) });
const client = {
  servicos: clause('servicos', 'ESCOPO, ENTREGAS E APROVAÇÕES', `{{n}}.1. Integram a contratação exclusivamente os serviços, quantidades, canais e condições abaixo. Entre as opções da proposta, somente o plano selecionado nesta tabela foi contratado:
[[TABELA_PLANO]]

{{n}}.2. Serviços adicionais, revisões além das {{rodadasAjuste}} rodadas incluídas e mudanças de briefing dependem de orçamento e aprovação expressa por escrito. Atendimento a leads, mídia paga e despesas de terceiros só integram o preço quando expressamente relacionados no escopo.

{{n}}.3. O cronograma depende do briefing, dos acessos e dos materiais necessários. Os materiais serão apresentados com {{antecedenciaEntrega}} dias úteis de antecedência da publicação planejada. A CONTRATANTE terá {{aprovacaoHoras}} horas para consolidar seu retorno. O silêncio desloca o cronograma e não autoriza publicação. Correções de erros imputáveis à CONTRATADA não consomem as rodadas de alteração de briefing.`),
  kickoff: clause('kickoff', 'IMPLANTAÇÃO INICIAL', `A implantação inicial descrita no escopo custa {{kickoffValor}}, correspondente a {{kickoffPct}} da base de {{kickoffBase}}, com vencimento no início da execução. Em caso de encerramento, serão considerados os trabalhos efetivamente executados e os custos comprovados não recuperáveis, com prestação de contas e restituição de eventual saldo não utilizado. Não há retenção automática de toda a taxa.`, 'kickoff'),
  avulsos: clause('avulsos', 'VALOR E PAGAMENTO DOS SERVIÇOS PONTUAIS', `{{n}}.1. O valor total dos serviços pontuais é {{unicoTotalTxt}}. {{pagamentoUnicoTxt}}{{dadosPix}}

{{n}}.2. Os pagamentos antecipados serão compensados na prestação de contas final. Cancelamentos serão apurados conforme as entregas executadas, os custos comprovados e as disposições legais aplicáveis, sem retenção integral automática.`, 'unico'),
  propriedade: clause('propriedade', 'MATERIAIS, DIREITOS AUTORAIS E CONTAS', `{{n}}.1. Após a quitação da respectiva entrega, a CONTRATANTE recebe licença dos direitos patrimoniais sobre os materiais finais aprovados para reprodução, publicação, distribuição e adaptação em seus canais digitais, publicidade e materiais institucionais, no Brasil e no exterior, durante o prazo de proteção legal. A remuneração dessa licença integra o preço. Direitos morais de autoria são preservados.

{{n}}.2. Arquivos editáveis e brutos serão entregues se incluídos no escopo. Métodos, ferramentas e materiais preexistentes da CONTRATADA permanecem de sua titularidade. Fontes, músicas, imagens e outros itens de terceiros seguem suas licenças, que deverão ser informadas ao cliente quando limitarem o uso contratado.

{{n}}.3. As contas, os perfis, os domínios e os dados do cliente permanecem sob controle dele. A troca de agência não impede o uso dos materiais finais licenciados e quitados.`),
  campanhas: clause('campanhas', 'CONTAS DE ANÚNCIOS E TRANSIÇÃO', `{{n}}.1. Os acessos serão concedidos por convite, com o menor nível de permissão necessário. A CONTRATANTE mantém a administração de suas contas e poderá revogar acessos por segurança ou ao encerrar a contratação, sem multa automática por esse ato.

{{n}}.2. Revogações que impeçam entregas devem ser comunicadas, para ajuste do cronograma e apuração dos serviços executados. Nenhuma Parte poderá apagar dados, transferir titularidade ou alterar campanhas fora das instruções autorizadas.

{{n}}.3. Ao término, as Partes registrarão a transição, os acessos a remover e a situação das campanhas. Não haverá exclusão permanente ou desativação unilateral de campanhas fora do combinado, ressalvadas medidas urgentes de segurança, com comunicação imediata.`, 'mensal'),
  rescisao: clause('rescisao', 'ENCERRAMENTO E PRESTAÇÃO DE CONTAS', `{{n}}.1. Qualquer Parte pode solicitar o encerramento por escrito. {{rescisaoComercialTxt}}

{{n}}.2. Serão discriminados os serviços realizados, pagamentos recebidos e despesas de terceiros previamente autorizadas e não recuperáveis, evitando cobrança duplicada. Eventual saldo antecipado por serviço não prestado será restituído em até 15 dias úteis após a apuração.

{{n}}.3. O descumprimento relevante deverá ser comunicado com descrição objetiva e prazo razoável para correção, quando possível. A Parte prejudicada poderá encerrar por inadimplemento, preservados os direitos previstos em lei, inclusive as regras dos arts. 602 e 603 do Código Civil quando incidentes. Nenhuma disposição afasta direitos de consumidores nem a redução legal de penalidade excessiva.`),
  exclusao: clause('exclusao', 'ENTREGA FINAL E RETENÇÃO DE ARQUIVOS', `No encerramento, a CONTRATADA disponibilizará os materiais finais devidos e quitados e as informações necessárias à transição. A CONTRATANTE terá {{prazoMateriais}} dias para baixar o acervo disponibilizado. Antes de eliminar cópias operacionais, a CONTRATADA comunicará o prazo ao cliente. A retenção de documentos por obrigação legal ou defesa de direitos será limitada à finalidade e ao prazo necessários, com acesso restrito.`),
  lgpd: clause('lgpd', 'PROTEÇÃO DE DADOS PESSOAIS', `{{n}}.1. Cada Parte responde pelas decisões de tratamento de dados que efetivamente tomar. Ao tratar dados do cliente segundo suas instruções documentadas, a agência atua como operadora. Para sua própria gestão contratual e obrigações legais, poderá atuar como controladora. A contratação não constitui consentimento genérico para outros usos.

{{n}}.2. As Partes definirão as finalidades, categorias de dados, bases legais e fornecedores utilizados, adotarão controle de acesso, confidencialidade e medidas de segurança proporcionais, e limitarão a coleta ao necessário. Dados de saúde e imagens de pacientes exigem análise específica e não devem ser enviados à agência sem necessidade, fundamento legal e salvaguardas.

{{n}}.3. A Parte que tomar ciência de incidente envolvendo dados da outra comunicará os fatos disponíveis em até 24 horas, complementando a informação durante a apuração. Isso não substitui os prazos e deveres legais de comunicação à autoridade e aos titulares. Ao término, os dados serão devolvidos ou eliminados conforme instruções lícitas, ressalvada a retenção legal, com cooperação para atender aos titulares.`),
  disputas: clause('disputas', 'SOLUÇÃO DE DIVERGÊNCIAS', `As Partes buscarão solução negociada para divergências. Mediação ou arbitragem dependerão de acordo específico e dos requisitos legais aplicáveis; este instrumento não impõe arbitragem obrigatória nem impede acesso ao Judiciário.`),
  foro: clause('foro', 'FORO COMPETENTE', `Para questões civis, fica eleito o foro de {{foroCidade}}/{{foroEstado}}, desde que guarde pertinência com o domicílio de uma das Partes ou o local da obrigação. Prevalecem as competências legais obrigatórias e a proteção do consumidor, quando aplicáveis. Relações de emprego observam a competência trabalhista.`),
  limitacao: clause('limitacao', 'RESPONSABILIDADES', `Cada Parte responde pelos danos comprovadamente decorrentes de sua conduta, conforme a legislação aplicável. Falhas de plataformas de terceiros não afastam o dever de comunicar, mitigar impactos e corrigir falhas próprias. Não há exclusão de responsabilidade por dolo, violação de dever legal ou direitos que não possam ser afastados por contrato.`),
  forca: clause('forca', 'EVENTOS EXTERNOS E IMPEDIMENTOS', `Impedimentos alheios ao controle razoável das Partes deverão ser comunicados com seus efeitos e medidas de mitigação. As Partes ajustarão o cronograma; se a execução se tornar inviável, prestarão contas dos serviços realizados e dos valores antecipados, observada a legislação. A simples alteração de algoritmo não elimina deveres de diligência da agência.`),
  assinaturaEletronica: clause('assinaturaEletronica', 'ASSINATURA ELETRÔNICA', `As Partes poderão assinar por meio da plataforma {{plataformaAssinatura}}, conservando o documento íntegro e as evidências de autoria e aceite. A eficácia e eventual força executiva dependem dos requisitos legais, inclusive do art. 784 do CPC, quando aplicável. Havendo testemunhas, seus dados e assinaturas integrarão o documento.`),
};

const provider = {
  objetoPJ: clause('objetoPJ', 'OBJETO', `{{n}}.1. O presente contrato tem por objeto a prestação, pela CONTRATADA, de serviços de [[funcao]], com autonomia técnica e organizacional, conforme o escopo e os entregáveis da Cláusula {{ref:atribuicoesPJ}}.

{{n}}.2. A CONTRATADA declara exercer atividade profissional própria, compatível com o objeto deste contrato, e dispor dos meios necessários para executá-lo.`),
  atribuicoesPJ: clause('atribuicoesPJ', 'ESCOPO, ENTREGÁVEIS E PRAZOS', `{{n}}.1. O escopo dos serviços compreende:
[[atribuicoes]]

{{n}}.2. Os entregáveis e os prazos de conclusão de cada um são os seguintes:
[[entregas]]

{{n}}.3. Os prazos se referem à conclusão de cada entrega e contam a partir do pedido por escrito, com as informações, os materiais e os acessos necessários, registrado na ferramenta de gestão de tarefas indicada pela CONTRATANTE. Pedidos não registrados não geram obrigação de entrega nem penalidade. Os prazos não representam obrigação de disponibilidade, de tempo de resposta ou de horário de trabalho.

{{n}}.4. A CONTRATADA define o método, a ordem, o local e o horário de execução. As especificações técnicas disponibilizadas pela CONTRATANTE (Manual de Padrões e Processos) descrevem somente o resultado esperado de cada entrega.

{{n}}.5. Considera-se concluída a entrega que atenda às especificações do pedido e aos padrões técnicos, esteja registrada como concluída na ferramenta de gestão e, quando houver arquivos, esteja disponível no repositório indicado.

{{n}}.6. Pedidos fora do escopo, ou acima do volume previsto, poderão ser recusados pela CONTRATADA ou executados mediante orçamento aceito por escrito.`),
  qualidadePJ: clause('qualidadePJ', 'QUALIDADE, AJUSTES E RETRABALHO', `{{n}}.1. A entrega que não atender às especificações do pedido ou aos padrões técnicos poderá ser devolvida pela CONTRATANTE, com a indicação objetiva dos pontos a corrigir, e será reapresentada corrigida pela CONTRATADA em até [[prazoAjuste]] horas úteis, sem custo adicional.

{{n}}.2. Mudanças de pedido feitas após a aprovação não configuram retrabalho e serão tratadas como nova demanda.

{{n}}.3. A CONTRATADA responde pelos erros técnicos de sua responsabilidade (como [[erros]]), devendo corrigi-los com prioridade, sem prejuízo do disposto na Cláusula {{ref:penalidadesPJ}}.`),
  penalidadesPJ: clause('penalidadesPJ', 'FALHAS, CORREÇÃO E EVENTUAIS PENALIDADES', `{{n}}.1. O atraso injustificado poderá gerar multa de [[multaAtraso]] [[base]] por dia útil, limitada, junto de outras penalidades de execução, a [[tetoMultas]] [[base]] no mês, e nunca superior ao valor da obrigação principal atingida. A base e a entrega afetada deverão ser demonstradas. Não se acumulam multas moratória e compensatória pelo mesmo fato sem distinção de seus fundamentos.

{{n}}.2. Antes da cobrança, a CONTRATANTE notificará a ocorrência e permitirá correção quando possível e manifestação em pelo menos cinco dias úteis. Alteração de briefing, falta de acessos ou aprovação, falhas externas comprovadas e força maior não constituem atraso imputável ao prestador.

{{n}}.3. Somente créditos líquidos, vencidos e admitidos pelas Partes ou reconhecidos por decisão competente poderão ser compensados. Valores controvertidos não serão descontados unilateralmente. São preservadas a reparação de dano comprovado, sem duplicidade, e a redução legal de penalidade excessiva.`),
  remuneracaoPJ: clause('remuneracaoPJ', 'PREÇO E PAGAMENTO', `{{n}}.1. A CONTRATANTE pagará à CONTRATADA {{remuneracaoPrestador}}. Demandas adicionais dependem de orçamento aceito por escrito. [[documentoFiscal]]

{{n}}.2. O pagamento será feito até o dia [[diaPagamento]], referente aos serviços do período anterior, por transferência para conta da prestadora[[pix]]. Se faltar documento fiscal necessário, as Partes regularizarão a emissão e registrarão a nova data, sem perda do valor do serviço executado. Retenções legais serão discriminadas.

{{n}}.3. Entregas controvertidas serão identificadas e discutidas, preservando o pagamento da parte incontroversa. A revisão do preço depende de acordo escrito.`),
  autonomiaPJ: clause('autonomiaPJ', 'AUTONOMIA DA PRESTAÇÃO', `{{n}}.1. Este contrato tem natureza civil (arts. 593 a 609 do Código Civil) e é celebrado com prestador que exerce atividade profissional própria, nos termos do art. 442-B da CLT. Para que a prestação seja de fato autônoma, as Partes se obrigam a observar, na prática, o seguinte:
(a) não há jornada, horário, controle de ponto, escala ou plantão: a CONTRATADA organiza seu tempo e seu local de trabalho e responde apenas pelo resultado e pelos prazos de conclusão das entregas;
(b) a CONTRATANTE comunica pedidos e especificações, mas não dirige a forma de execução, não aplica advertências ou punições disciplinares e não inclui a CONTRATADA em sua hierarquia interna;
(c) reuniões dependem de agendamento de comum acordo e se limitam ao alinhamento das entregas;
(d) a CONTRATADA pode executar os serviços por meio de sócios, empregados ou outros profissionais qualificados, comunicando a CONTRATANTE para fins de acesso e sigilo, e permanece responsável pelas entregas;
(e) não há exclusividade: a CONTRATADA pode atender outros clientes, inclusive do mesmo segmento, observada a Cláusula {{ref:naoAliciamentoPJ}};
(f) a CONTRATADA usa meios próprios e arca com os custos da sua atividade (equipamentos, internet, softwares próprios e deslocamentos), salvo despesas de clientes previamente autorizadas. Equipamentos eventualmente emprestados pela CONTRATANTE serão listados em termo de comodato, sem responsabilidade da CONTRATADA pelo desgaste normal.

{{n}}.2. A Parte que entender que a prática se afastou destas condições comunicará a outra por escrito, para que a situação seja corrigida.

{{n}}.3. Cada Parte cumpre suas próprias obrigações tributárias e previdenciárias, e a CONTRATANTE efetuará as retenções que a lei lhe atribuir.`),
  propriedadePJ: clause('propriedadePJ', 'DIREITOS SOBRE AS ENTREGAS', `{{n}}.1. Para cada entrega identificada no briefing e aceita, após seu pagamento, a prestadora cede à CONTRATANTE os direitos patrimoniais necessários à reprodução, publicação, distribuição, comunicação e adaptação em redes sociais, sites, anúncios e materiais institucionais, inclusive para utilização pelos clientes atendidos, no Brasil e no exterior, durante o prazo de proteção legal. O preço dessa cessão integra o valor da entrega. Modalidades de exploração inexistentes na data da contratação e direitos morais não são abrangidos.

{{n}}.2. Arquivos editáveis e brutos só integram a entrega quando especificados. Ferramentas e obras preexistentes serão identificadas e seguem licença compatível com o uso contratado. Elementos de terceiros exigem licenças válidas e informação sobre limitações.

{{n}}.3. Exibição em portfólio depende de autorização específica, da proteção do sigilo e dos direitos de imagem dos envolvidos.`),
  confidencialidadePJ: clause('confidencialidadePJ', 'SIGILO E DADOS PESSOAIS', `{{n}}.1. As informações não públicas obtidas para as entregas serão protegidas durante o contrato e por [[anosSigilo]] anos após seu término. O dever não abrange informação comprovadamente pública, legitimamente conhecida antes, desenvolvida de modo independente ou exigida por lei, caso em que se limitará a divulgação ao necessário.

{{n}}.2. Dados pessoais só serão tratados conforme instruções lícitas, com acesso mínimo necessário, segurança e cooperação para atender aos titulares. Incidentes serão comunicados à CONTRATANTE em até 24 horas da ciência, com complementação dos fatos apurados. Ao término, ocorrerá devolução ou eliminação, ressalvada retenção legal com acesso restrito.

{{n}}.3. Violações serão apuradas de forma documentada, com direito de manifestação e reparação proporcional de prejuízos comprovados, sem desconto unilateral de quantias controvertidas.`),
  naoAliciamentoPJ: clause('naoAliciamentoPJ', 'PROTEÇÃO DA CARTEIRA E LIBERDADE PROFISSIONAL', `Durante a vigência e por seis meses após seu término, a prestadora não utilizará informação confidencial obtida neste contrato para induzir ativamente clientes atendidos no projeto a romper seus contratos com a CONTRATANTE. Não se proíbe o exercício da profissão, publicidade geral, participação em seleção pública ou atendimento obtido sem uso de informação sigilosa e sem aliciamento. Eventual violação exige prova da conduta, do dano e de seu nexo, com direito de manifestação e observância dos limites legais.`),
  rescisaoPJ: clause('rescisaoPJ', 'VIGÊNCIA E ENCERRAMENTO', `{{n}}.1. A prestação autônoma inicia em {{dataInicio}} e vigora por prazo indeterminado. Qualquer Parte poderá encerrar com aviso por escrito de [[avisoPrevio]] dias, observadas as normas legais aplicáveis. As entregas possíveis e a transição nesse período serão acordadas e pagas.

{{n}}.2. Descumprimento relevante deverá ser comunicado, com prazo razoável para correção quando possível. Violação grave que inviabilize a continuidade poderá justificar encerramento imediato, preservada a apuração das responsabilidades.

{{n}}.3. Em até cinco dias úteis do encerramento, as Partes organizarão a transferência dos arquivos devidos e dos acessos, a devolução de equipamentos e a destinação dos dados. Serviços executados serão pagos na data ajustada, com demonstrativo; o pagamento incontroverso não ficará condicionado a exigências estranhas ao escopo.`),
};

export function revisedModels(bases) {
  const models = bases.filter(m => !m.revisaoJuridica).map(base => {
    const model = structuredClone(base);
    model.id = reviewedModelId(base.id);
    model.nome += ' · revisão nov/2026';
    model.revisaoJuridica = { versao: LEGAL_REVIEW, baseId: base.id, status: 'Minuta para revisão' };
    model.clausulas = model.clausulas.map(c => {
      const replacement = model.partes === 'prestador' ? provider[c.id] || client[c.id] : client[c.id];
      if (!replacement) return c;
      // Mantém o prazo específico de projetos, eventos, diárias e consultoria.
      return { ...replacement, ...(c.cond ? { cond: c.cond } : {}), ativo: c.ativo !== false };
    });
    if (model.categoria === 'cliente') {
      const pagamento = model.clausulas.find(c => c.id === 'pagamento');
      if (pagamento && pagamento.cond !== 'mensal') Object.assign(pagamento, { texto: 'Pelos serviços pontuais, será pago o total de {{unicoTotalTxt}}. {{pagamentoUnicoTxt}}{{dadosPix}}' });
      for (const c of model.clausulas.filter(c => c.id === 'pagamentoUnico')) c.texto = client.avulsos.texto;
      if (pagamento?.cond === 'mensal' && !model.clausulas.some(c => ['avulsos', 'pagamentoUnico'].includes(c.id))) {
        model.clausulas.splice(model.clausulas.indexOf(pagamento) + 1, 0, structuredClone(client.avulsos));
      }
      if (base.id === 'consultoria') {
        model.clausulas.find(c => c.id === 'servicos').texto += '\n\nA consultoria tem caráter de orientação. A execução das recomendações pelo prestador só integra o preço quando expressamente incluída no escopo.';
      }
      const prazo = model.clausulas.find(c => c.id === 'prazo' && c.cond === 'mensal');
      if (prazo) prazo.texto = 'A vigência inicial é de {{prazoMeses}} meses, a partir de {{dataInicio}}, respeitado o limite legal para prestação civil. Os {{mesesSemFidelidade}} primeiros meses não têm multa por saída. Após o prazo inicial, a continuidade será por prazo indeterminado, com aviso de {{avisoPrevio}} dias para encerramento, sem nova fidelização automática.';
      model.clausulas = model.clausulas.filter(c => c.id !== 'imagem').concat({ ...IMAGE_CLAUSE, ativo: true });
      if (!model.clausulas.some(c => c.id === DELIVERY_CLAUSE.id)) model.clausulas.push({ ...DELIVERY_CLAUSE, ativo: true });
    }
    if (base.id === 'sublocacao_ia') {
      model.nome = 'Cessão de uso e comodato de equipamentos · revisão nov/2026';
      model.tituloContrato = 'Termo de Cessão de Uso e Comodato';
      model.partes = 'prestador';
      model.preambulo = bases.find(m => m.id === 'colaborador_mei').preambulo;
      model.clausulas = [
        clause('comodatoObjeto', 'BENS E CONDIÇÕES DE USO', 'A CONTRATANTE disponibilizará gratuitamente à CONTRATADA os equipamentos, espaços e acessos identificados em inventário anexo, com descrição, estado de conservação, local, finalidade, prazo e responsáveis. O uso depende da disponibilidade e das licenças dos fornecedores. Este termo não constitui sublocação onerosa e não altera o regime real de prestação ou de emprego. O uso de imóvel de terceiro depende das autorizações aplicáveis.'),
        clause('comodatoCuidados', 'CONSERVAÇÃO E SEGURANÇA', 'A CONTRATADA utilizará os bens na finalidade acordada, protegerá os acessos e comunicará avarias ou incidentes. Desgaste normal não gera indenização. Dano imputável será apurado com manifestação das Partes, sem desconto salarial automático nem retenção unilateral de remuneração controvertida. Não se permite sublicenciar ferramentas ou compartilhar credenciais em desacordo com suas licenças.'),
        clause('comodatoDevolucao', 'ENCERRAMENTO E DEVOLUÇÃO', 'Qualquer Parte poderá solicitar o encerramento, combinando a devolução dos bens e a retirada de arquivos pessoais em até cinco dias úteis, sem apagar dados de clientes. Acessos poderão ser suspensos imediatamente por segurança, com comunicação e preservação dos dados. A devolução será documentada no inventário, sem quitação geral de obrigações do contrato de trabalho ou de prestação de serviços.'),
        structuredClone(client.foro), structuredClone(client.assinaturaEletronica),
      ];
    }
    return model;
  });
  const pj = models.find(m => m.id === reviewedModelId('colaborador_mei'));
  if (pj) {
    pj.regime = 'PJ';
    const pf = structuredClone(pj);
    Object.assign(pf, { id: 'colaborador_autonomo', nome: 'Pessoa física autônoma · revisão nov/2026', tituloContrato: 'Contrato de Prestação de Serviços Autônomos', regime: 'PF' });
    pf.revisaoJuridica.baseId = 'colaborador_autonomo';
    models.push(pf);
  }
  return models;
}

export function applyLegalReview(ct, models) {
  if (contractIsLocked(ct)) throw Error('Contratos enviados ou assinados devem ser ajustados por aditivo.');
  const base = ct.revisaoJuridica?.baseId || ct.modeloId;
  const model = models.find(m => m.id === reviewedModelId(base)) || models.find(m => m.id === base && m.revisaoJuridica);
  if (!model) throw Error('Escolha uma minuta revisada compatível com este contrato.');
  (ct.historicoModelos ||= []).push({ em: new Date().toISOString(), modeloId: ct.modeloId,
    tituloContrato: ct.tituloContrato, tipoServico: ct.tipoServico, preambulo: ct.preambulo, fecho: ct.fecho,
    clausulas: structuredClone(ct.clausulas) });
  ct.modeloId = model.id;
  ct.clausulas = structuredClone(model.clausulas);
  ct.tituloContrato = model.tituloContrato;
  ct.preambulo = model.preambulo;
  ct.fecho = model.fecho;
  ct.partes = model.partes || '';
  ct.revisaoJuridica = structuredClone(model.revisaoJuridica);
  return ct;
}

export const EMPLOYMENT_MODEL = {
  id: 'colaborador_clt', categoria: 'prestador', regime: 'CLT', partes: 'emprego',
  nome: 'Empregado CLT · minuta para revisão', tituloContrato: 'Contrato Individual de Trabalho por Prazo Indeterminado',
  tipoServico: 'relação de emprego', revisaoJuridica: { versao: LEGAL_REVIEW, baseId: 'colaborador_clt', status: 'Conferir enquadramento e norma coletiva' },
  preambulo: '**{{fizgo.nome}}**, CNPJ {{fizgo.cnpj}}, com sede na {{fizgo.endereco}}, representada por {{fizgo.representante}}, doravante EMPREGADORA, e **{{prestador.nome}}**, {{prestador.qualificacao}}, doravante EMPREGADO(A), ajustam o presente contrato de trabalho:',
  fecho: 'As Partes declaram ter lido as condições e conservam uma cópia deste instrumento. Prevalecem a legislação trabalhista e a norma coletiva aplicável.',
  clausulas: [
    clause('admissaoCLT', 'ADMISSÃO E FUNÇÃO', 'A admissão ocorrerá em {{dataInicio}}, por prazo indeterminado, na função de {{cargoCLT}}. As atribuições serão compatíveis com o cargo e com as condições legais de saúde e segurança. Este modelo não institui período de experiência.'),
    clause('salarioCLT', 'SALÁRIO E DIREITOS', 'O salário-base mensal é {{salarioCLT}}, pago até o quinto dia útil do mês subsequente, observados piso e adicionais legais ou coletivos. São assegurados registro, FGTS, contribuições previdenciárias, férias acrescidas de um terço, 13º salário, repousos e demais direitos. Descontos somente nas hipóteses autorizadas por lei, sem multas civis sobre o salário.'),
    clause('jornadaCLT', 'JORNADA, INTERVALOS E LOCAL', 'Jornada e intervalos: {{jornadaCLT}}. Local e modalidade: {{localCLT}}. Aplicam-se os limites legais e coletivos, o registro de jornada quando devido e o pagamento ou compensação lícita de horas extraordinárias. Banco de horas, compensação e teletrabalho dependem dos requisitos e instrumentos específicos; este contrato não os autoriza genericamente.'),
    clause('normaCLT', 'NORMA COLETIVA E BENEFÍCIOS', 'Enquadramento coletivo informado: {{normaCLT}}. A EMPREGADORA deverá confirmar sindicato, categoria, base territorial, vigência da norma, piso e benefícios aplicáveis. Serão concedidos os benefícios legais e coletivos, inclusive vale-transporte quando devido. Alterações contratuais observam o art. 468 da CLT.'),
    clause('sigiloCLT', 'SIGILO, DADOS E IMAGEM', 'O(A) EMPREGADO(A) protegerá informações não públicas e dados pessoais acessados no trabalho, usando-os somente para suas atribuições e observando as orientações de segurança. A obrigação não impede denúncia lícita, exercício de direitos ou uso de conhecimentos profissionais gerais. Uso promocional de imagem e voz depende de autorização específica e facultativa, sem prejuízo pela recusa.'),
    clause('materiaisCLT', 'FERRAMENTAS E MATERIAIS', 'A EMPREGADORA providenciará os meios necessários ao trabalho e orientações de segurança. Equipamentos cedidos serão inventariados; desgaste normal não gera desconto. O uso e a entrega das criações feitas no exercício do cargo serão definidos por escrito, respeitados direitos morais de autor e licenças de terceiros.'),
    clause('encerramentoCLT', 'ENCERRAMENTO', 'O encerramento observará as hipóteses, avisos, verbas, garantias e prazos da legislação trabalhista e da norma coletiva, sem renúncia prévia ou quitação geral de direitos não discriminados. A competência é da Justiça do Trabalho conforme as regras legais.'),
    client.assinaturaEletronica,
  ],
};
