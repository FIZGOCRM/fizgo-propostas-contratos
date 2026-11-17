// Modelos editáveis; sugestões estratégicas nunca representam pesquisa realizada.
import { MARKETING_QUESTIONS } from './marketing-questions.js';
import { NICHOS, isMedicalNiche } from './niche-catalog.js';
export { NICHOS } from './niche-catalog.js';
export function perguntasEstrategicas(nicho = 'geral') {
  const q = (id, label, group, required = false, extra = {}) => ({
    id,
    label,
    group,
    required,
    type: 'textarea',
    ...extra,
  });
  return [
    q('negocio', 'Como seu negócio se chama e o que oferece?', 'Seu negócio', true),
    q('cidade', 'Em qual cidade e região você atende? Há atendimento online?', 'Seu negócio', true),
    q('canais', 'Qual seu site, Instagram e WhatsApp comercial?', 'Seu negócio'),
    q('foco', (NICHOS[nicho] || NICHOS.geral).pergunta, 'Prioridades', true),
    q(
      'meta',
      'O que faria os próximos 90 dias serem um sucesso? Qual indicador podemos acompanhar?',
      'Prioridades',
      true,
    ),
    q(
      'publico',
      'Quem você mais quer atrair? O que essa pessoa busca e o que a impede de decidir?',
      'Público & mensagem',
      true,
    ),
    q(
      'diferencial',
      'Por que alguém escolhe você? Conte um diferencial concreto e uma dúvida frequente.',
      'Público & mensagem',
    ),
    ...MARKETING_QUESTIONS.map((item) =>
      q(item.id, item.label, 'Mensagem & conteúdo', false, { placeholder: item.help }),
    ),
    q(
      'tom',
      'Como sua marca deve falar? Há promessas, termos ou temas que devemos evitar?',
      'Público & mensagem',
    ),
    q(
      'concorrentes',
      'Quais concorrentes locais e referências você acompanha? Pode enviar links.',
      'Mercado',
    ),
    q(
      'capacidade',
      'Quantos novos clientes consegue atender por mês? Quem responde aos contatos e em quanto tempo?',
      'Operação',
    ),
    q(
      'verba',
      'Qual faixa de investimento mensal está disponível para mídia? Quem aprova os conteúdos?',
      'Operação',
    ),
    q('video', 'Você consegue gravar vídeos curtos para o conteúdo?', 'Conteúdo', false, {
      type: 'select',
      options: ['Sim', 'Com ajuda', 'Ainda não'],
    }),
    q(
      'apoioVideo',
      'Que apoio ajudaria na gravação? Roteiro, treinamento ou captação?',
      'Conteúdo',
      false,
      { when: { id: 'video', equals: 'Com ajuda' } },
    ),
    ...(isMedicalNiche(nicho)
      ? [
          q(
            'registro',
            'Informe nome profissional, CRM/UF, especialidade e RQE, quando houver.',
            'Identificação profissional',
            true,
          ),
          q(
            'limites',
            'Quais limites de atuação e de comunicação a equipe precisa respeitar? Quem fará a revisão técnica?',
            'Identificação profissional',
          ),
        ]
      : []),
    ...(NICHOS[nicho]?.perguntas || []).map((label, i) =>
      q(`especialidade_${nicho}_${i + 1}`, label, 'Especialidade · foco e jornada', true),
    ),
  ];
}
export function visibleQuestions(questions = [], answers = {}) {
  const byId = new Map(questions.map(q => [q.id, q]));
  function visible(q, seen = new Set()) {
    if (q.enabled === false || seen.has(q.id)) return false;
    if (!q.when) return true;
    const parent = byId.get(q.when.id);
    return Boolean(parent && answers[parent.id] === q.when.equals && visible(parent, new Set([...seen, q.id])));
  }
  return questions.filter(q => visible(q));
}
export const RESEARCH_FIELDS = [
  ['macro', '01 / Mercado macro', 'Tendências, comportamento e contexto nacional.'],
  [
    'especialidade',
    '02 / Especialidade',
    'Subáreas, necessidades do público e hipóteses de posicionamento.',
  ],
  [
    'local',
    '03 / Demanda local',
    'Cidade, termos pesquisados, período e sinais de intenção. Não estime volumes sem fonte.',
  ],
  [
    'oportunidades',
    '04 / Oportunidades',
    'Lacunas observadas e hipóteses a validar com o cliente.',
  ],
];

// Ficha de entrada administrativa. Diagnóstico e metas ficam para a reunião.
export function perguntasNicho(nicho = 'geral') {
  const f = (id, label, type = 'text', required = false, placeholder = '') => ({
    id,
    label,
    type,
    required,
    placeholder,
  });
  const group = (id, label, stage, fields, description) => ({
    id,
    label,
    stage,
    group: 'Cadastro · ' + label,
    type: 'group',
    required: true,
    fields,
    description,
  });
  return [
    group(
      'cadastro_empresa',
      'Vamos começar pelos dados da empresa.',
      'empresa',
      [
        f('nomeFantasia', 'Nome da empresa / nome profissional', 'text', true),
        f('razaoSocial', 'Razão social'),
        f('cnpj', 'CNPJ (se houver)', 'cnpj', false, '00.000.000/0000-00'),
        f('fundacao', 'Data de fundação', 'date'),
        f('cidade', 'Cidade / UF', 'text', true),
        f('endereco', 'Endereço comercial'),
      ],
      'Informações para organizar seu cadastro. Se você atua como pessoa física, deixe o CNPJ em branco.',
    ),
    group(
      'cadastro_responsavel',
      'Quem será nosso contato no dia a dia?',
      'responsavel',
      [
        f('nome', 'Nome do responsável', 'text', true),
        f('cargo', 'Cargo / função'),
        f('telefone', 'WhatsApp com DDD', 'tel', true),
        f('email', 'E-mail de contato', 'email', true),
      ],
      'Este será o ponto de contato da equipe para combinar entregas e aprovações.',
    ),
    group(
      'cadastro_financeiro',
      'Com quem falamos sobre o financeiro?',
      'financeiro',
      [
        f('nome', 'Nome do contato financeiro', 'text', true),
        f('telefone', 'WhatsApp do financeiro', 'tel', true),
        f('email', 'E-mail para cobranças e notas', 'email', true),
      ],
      'Pode ser a mesma pessoa responsável pelo projeto. Informe os dados para faturamento.',
    ),
    {
      id: 'cadastro_proprietarios',
      label: 'Quem são os proprietários da empresa?',
      stage: 'proprietarios',
      group: 'Cadastro · Proprietários',
      type: 'repeat',
      required: true,
      description: 'Adicione um proprietário por cartão. A data de nascimento é opcional.',
      fields: [
        f('nome', 'Nome completo', 'text', true),
        f('nascimento', 'Data de nascimento', 'date'),
        f('telefone', 'WhatsApp (opcional)', 'tel'),
      ],
    },
    group(
      'cadastro_operacao',
      'Um pouco sobre a sua operação.',
      'operacao',
      [
        f('segmento', 'Segmento / especialidade', 'text', true),
        f('servicos', 'Principais produtos ou serviços'),
        f('horarios', 'Horários de atendimento'),
        f('atendimento', 'Quem recebe os novos contatos?'),
        ...(isMedicalNiche(nicho)
          ? [f('crm', 'CRM / UF'), f('rqe', 'RQE / especialidade registrada')]
          : []),
      ],
      'Um primeiro contexto para a equipe se preparar. O foco e as metas serão refinados no onboarding.',
    ),
    {
      ...group(
        'cadastro_canais',
        'Onde encontramos sua marca hoje?',
        'canais',
        [
          f('instagram', 'Instagram'),
          f('site', 'Site'),
          f('logo', 'Envie o logotipo da sua empresa', 'file'),
          f('materiais', 'Link de outros materiais (opcional)'),
        ],
        'Envie o logo diretamente aqui. Para outros materiais, você também pode compartilhar um link. Não informe senhas.',
      ),
      required: false,
    },
    ...Array.from({ length: 5 }, (_, i) => ({
      id: 'inicial_reservada_' + (i + 1),
      label: '',
      group: 'Perguntas iniciais',
      stage: 'complemento',
      type: 'textarea',
      required: false,
      enabled: false,
      reservada: true,
    })),
  ];
}
