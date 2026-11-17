// Catálogo compartilhado por formulários, reuniões e apresentações.
// Nichos personalizados ficam nas configurações; links publicados conservam suas perguntas.
const medical = (nome, focos, perguntas) => ({
  nome: `Medicina / ${nome}`,
  medico: true,
  focos,
  perguntas,
  pergunta:
    'Qual área terá prioridade neste ciclo, dentro das suas habilitações? O que ficará fora do foco?',
});

export const BUILTIN_NICHES = {
  geral: {
    nome: 'Negócios & serviços',
    focos: ['Serviço prioritário', 'Autoridade local', 'Recorrência'],
    pergunta: 'Qual serviço você quer priorizar e por que agora?',
    perguntas: [],
  },
  medico: medical(
    'clínicas e consultórios',
    ['Especialidade prioritária', 'Educação do público', 'Agendamentos qualificados'],
    [
      'Qual é a principal jornada do paciente, da primeira dúvida ao agendamento?',
      'Quais atendimentos têm disponibilidade e quais não devem ser divulgados neste momento?',
    ]
  ),
  endocrinologia: medical(
    'endocrinologia',
    ['Saúde metabólica', 'Emagrecimento', 'Diabetes', 'Tireoide', 'Saúde do homem'],
    [
      'Entre saúde metabólica, diabetes, tireoide e outros temas da sua atuação, qual público e necessidade serão priorizados?',
      'Como é o acompanhamento de longo prazo? Que expectativas sobre emagrecimento e tratamento precisamos esclarecer sem prometer resultados?',
      'Há uma hipótese de público, como homens interessados em saúde metabólica? Que evidências locais confirmam ou contradizem essa hipótese?',
    ]
  ),
  dermatologia: medical(
    'dermatologia',
    ['Dermatologia clínica', 'Acne', 'Saúde da pele', 'Cabelos', 'Procedimentos habilitados'],
    [
      'Qual será o equilíbrio entre dermatologia clínica, prevenção e procedimentos da sua atuação?',
      'Quais dúvidas sobre indicação, riscos, recuperação e expectativas aparecem antes da consulta?',
    ]
  ),
  cardiologia: medical(
    'cardiologia',
    ['Prevenção', 'Hipertensão', 'Acompanhamento', 'Avaliação cardiovascular'],
    [
      'Qual perfil e momento de cuidado cardiovascular são prioritários: prevenção, diagnóstico ou acompanhamento?',
      'Que dúvidas sobre consulta e exames podem ser esclarecidas sem estimular autodiagnóstico?',
    ]
  ),
  ginecologia: medical(
    'ginecologia',
    ['Prevenção', 'Climatério', 'Saúde reprodutiva', 'Acompanhamento'],
    [
      'Qual fase de vida e linha de cuidado terão prioridade na comunicação?',
      'Quais barreiras de confiança, acolhimento e privacidade precisamos considerar na jornada de agendamento?',
    ]
  ),
  ortopedia: medical(
    'ortopedia',
    ['Coluna', 'Joelho', 'Esporte', 'Qualidade de vida'],
    [
      'Quais regiões anatômicas e perfis de atendimento fazem parte da sua atuação e terão prioridade?',
      'Que dúvidas sobre avaliação, opções de cuidado e recuperação precisam ser explicadas sem garantir desfechos?',
    ]
  ),
  pediatria: medical(
    'pediatria',
    ['Puericultura', 'Desenvolvimento', 'Orientação às famílias', 'Acompanhamento'],
    [
      'Qual faixa etária e necessidade das famílias terão prioridade?',
      'Quem participa da decisão de agendamento e quais dúvidas sobre rotina e acompanhamento são recorrentes?',
    ]
  ),
  psiquiatria: medical(
    'psiquiatria',
    ['Acolhimento', 'Educação em saúde mental', 'Acompanhamento', 'Acesso à consulta'],
    [
      'Qual público e linha de cuidado fazem parte do seu foco, sem segmentação publicitária por diagnóstico individual?',
      'Como esclarecer sigilo, funcionamento da consulta e acompanhamento para reduzir barreiras de acesso?',
    ]
  ),
  urologia: medical(
    'urologia',
    ['Saúde do homem', 'Prevenção', 'Saúde urinária', 'Acompanhamento'],
    [
      'Qual linha de cuidado será o foco e quais dúvidas ou constrangimentos dificultam a procura por atendimento?',
      'Quais mensagens educativas ajudam a orientar a busca de avaliação, sem prometer resultados?',
    ]
  ),
  odontologia: {
    nome: 'Odontologia',
    focos: ['Prevenção', 'Reabilitação', 'Estética', 'Ortodontia'],
    pergunta: 'Quais tratamentos são prioritários e qual a capacidade de novos atendimentos?',
    perguntas: [
      'Quem revisa os conteúdos conforme as regras do CRO e quais tratamentos não devem ser divulgados?',
    ],
  },
  personalizado: {
    nome: 'Outro / personalizado',
    focos: [],
    pergunta: 'Qual micro nicho, serviço e público terão prioridade neste início?',
    perguntas: [],
  },
};

export const NICHOS = {};
export function configureNiches(settings = {}) {
  Object.keys(NICHOS).forEach((id) => delete NICHOS[id]);
  Object.assign(NICHOS, structuredClone(BUILTIN_NICHES));
  for (const item of settings.nichosPersonalizados || []) {
    if (!item.id || BUILTIN_NICHES[item.id]) continue;
    NICHOS[item.id] = { ...item, personalizado: true };
  }
  return NICHOS;
}
export const nicheOptions = (current) =>
  Object.entries(NICHOS).filter(([id, n]) => !n.arquivado || id === current);
export const isMedicalNiche = (id) => Boolean(NICHOS[id]?.medico);

export function saveCustomNiche(settings, input) {
  const nome = String(input.nome || '')
    .trim()
    .slice(0, 100);
  if (!nome) throw Error('Informe o nome do nicho.');
  const id = input.id || `nicho_${crypto.randomUUID()}`;
  if (BUILTIN_NICHES[id]) throw Error('Crie uma cópia para personalizar um modelo padrão.');
  const lines = (value) =>
    [
      ...new Set(
        (Array.isArray(value) ? value : String(value || '').split('\n'))
          .map((v) => String(v).trim())
          .filter(Boolean)
      ),
    ].slice(0, 30);
  const item = {
    id,
    nome,
    medico: Boolean(input.medico),
    focos: lines(input.focos),
    perguntas: lines(input.perguntas),
    pergunta: String(input.pergunta || '').trim() || BUILTIN_NICHES.personalizado.pergunta,
    arquivado: Boolean(input.arquivado),
  };
  const list = (settings.nichosPersonalizados ||= []);
  const index = list.findIndex((n) => n.id === id);
  if (index < 0) list.push(item);
  else list[index] = item;
  configureNiches(settings);
  return item;
}
configureNiches();
