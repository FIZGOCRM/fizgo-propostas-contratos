// Minutas editáveis. Aplicação em contratos existentes exige ação explícita no rascunho.
export const IMAGE_CLAUSE = {
  id: 'imagem',
  titulo: 'MARCA, IMAGEM E VOZ — AUTORIZAÇÕES ESPECÍFICAS',
  versao: 2,
  texto: `{{n}}.1. A marca e o logotipo da **CONTRATANTE** poderão ser utilizados pela **CONTRATADA** para executar o escopo contratado, nos canais e durante a vigência acordados. Essa permissão não abrange, por si, imagem, voz ou depoimento de qualquer pessoa física.

{{n}}.2. **O uso de imagem, voz ou depoimento do cliente ou de seus representantes depende de autorização específica, livre e expressa do próprio titular**, com identificação da pessoa, finalidade, canais, prazo e meio de revogação. A contratação do serviço não implica essa autorização. A ausência de autorização de imagem não impede a contratação dos demais serviços.

{{n}}.3. A divulgação pela **CONTRATADA** em portfólio, redes sociais, anúncios ou apresentações próprias, inclusive de cases, métricas identificáveis e depoimentos, depende de aprovação específica da **CONTRATANTE** e, quando houver pessoa identificável, de autorização individual para essa finalidade. Não se presume autorização pelo silêncio.

{{n}}.4. Esta cláusula não autoriza imagem de pacientes, empregados, menores ou terceiros. Quando aplicável, serão necessários instrumentos próprios e observância das regras profissionais e da LGPD. Solicitações de revogação serão registradas e encaminhadas para interrupção de novos usos e retirada dos canais sob controle das Partes, observadas as obrigações legais de conservação.`,
};
export const DELIVERY_CLAUSE = {
  id: 'governanca_entregas',
  titulo: 'APROVAÇÕES, REVISÕES E RESPONSABILIDADES',
  texto: `{{n}}.1. Quantidades, formatos, canais, cronograma, rodadas de ajustes e responsáveis por aprovação constarão do escopo e do plano de trabalho aprovados por escrito pelas Partes. Alterações de escopo ou novas rodadas dependem de orçamento e aceite prévios. O silêncio não substitui aprovação expressa de conteúdo.

{{n}}.2. A **CONTRATANTE** fornecerá materiais, informações corretas e acessos por convite às plataformas, sem compartilhamento de senhas pessoais. A falta de insumos ou de aprovação será comunicada, com registro do impacto e reprogramação das entregas afetadas.

{{n}}.3. Verbas de mídia, licenças, ferramentas e despesas de terceiros somente estarão incluídas no preço se expressamente discriminadas. As contas e os ativos do cliente serão identificados no plano de trabalho, com permissões de acesso e procedimento de devolução definidos pelas Partes.

{{n}}.4. Indicadores, fontes, período de medição e rotina de acompanhamento serão acordados no plano de trabalho. Projeções são cenários e não garantia de vendas, faturamento, agendamentos ou resultado clínico. A **CONTRATADA** responde pela execução do escopo e a **CONTRATANTE** pelo atendimento e operação comercial sob seu controle.`,
};
export const MEDICAL_CLAUSE = {
  id: 'publicidade_medica',
  titulo: 'PUBLICIDADE MÉDICA E REVISÃO TÉCNICA',
  texto: `{{n}}.1. A comunicação observará a Resolução CFM nº 2.336/2023, suas alterações e demais normas profissionais aplicáveis. A **CONTRATANTE** informará e manterá atualizados os dados de identificação profissional, CRM/UF, RQE quando aplicável, especialidades registradas e responsável técnico quando exigido.

{{n}}.2. A **CONTRATANTE** designará o profissional responsável pela revisão técnica e aprovação expressa dos conteúdos antes da publicação. A **CONTRATADA** revisará a comunicação publicitária e sinalizará inconsistências identificadas. Conteúdo pendente de aprovação técnica não será publicado por aprovação tácita.

{{n}}.3. Ficam fora do escopo autorizações genéricas para imagens, prontuários, diagnósticos ou dados de pacientes. Qualquer projeto que envolva imagens de pacientes exige avaliação específica das regras do CFM, da finalidade educativa e da proteção de dados, além das autorizações cabíveis; o termo de imagem do médico não se estende a pacientes.

{{n}}.4. Não serão divulgadas promessas ou garantias de resultado clínico, títulos não comprovados ou conteúdos que ultrapassem a habilitação informada. O plano editorial registrará os temas aprovados, as limitações de comunicação e o fluxo de revisão técnica.`,
};
export const contractIsLocked = (ct) =>
  Boolean(ct.status && ct.status !== 'Rascunho') ||
  Boolean(
    ct.autentique?.id ||
      ct.arquivoAssinado ||
      ct.enviadoEm ||
      ct.assinadoEm ||
      ct.documentoCongeladoEm
  );

export function applyContractPack(ct, { medical = false } = {}) {
  if (contractIsLocked(ct))
    throw Error('Crie uma nova minuta para alterar um contrato enviado ou assinado.');
  if (ct.colaboradorId || ct.partes === 'prestador')
    throw Error('Este roteiro é específico para contratos de clientes.');
  const additions = [IMAGE_CLAUSE, DELIVERY_CLAUSE, ...(medical ? [MEDICAL_CLAUSE] : [])];
  ct.clausulas ||= [];
  for (const clause of additions) {
    const index = ct.clausulas.findIndex((c) => c.id === clause.id);
    if (index >= 0) {
      (ct.historicoClausulas ||= []).push({
        ...structuredClone(ct.clausulas[index]),
        arquivadoEm: new Date().toISOString(),
      });
      ct.clausulas[index] = { ...structuredClone(clause), ativo: true };
    } else {
      const forum = ct.clausulas.findIndex((c) => c.id === 'foro');
      ct.clausulas.splice(forum < 0 ? ct.clausulas.length : forum, 0, {
        ...structuredClone(clause),
        ativo: true,
      });
    }
  }
  if (!medical) {
    const clinical = ct.clausulas.find((clause) => clause.id === MEDICAL_CLAUSE.id);
    if (clinical) clinical.ativo = false;
  }
  // Versões anteriores do modelo audiovisual continham autorização automática de portfólio.
  for (const clause of ct.clausulas)
    if (clause.id === 'propriedade') {
      clause.texto = clause.texto.replace(
        'A **CONTRATADA** poderá exibir trechos do material em seu portfólio, salvo solicitação expressa em contrário.',
        'A exibição em portfólio dependerá das autorizações específicas previstas na cláusula de imagem.'
      );
    }
  ct.pacoteRevisao = { versao: 2, medico: medical, aplicadoEm: new Date().toISOString() };
  return ct;
}
