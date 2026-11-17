// Modelos de proposta por tipo de serviço (assistente "Proposta rápida").
// Mensal reaproveita os planos do catálogo; os demais montam as opções aqui.
// Itens: { ref, qtd } puxa do catálogo; { nome, bullet, preco, cobranca } cria um item livre.
// modeloContrato: modelo que o contrato usa quando a proposta for aprovada.

export const TIPOS_PROPOSTA = [
  { id: 'mensal', nome: 'Mensal recorrente', ico: '🔁', desc: 'Social media, tráfego e conteúdo com mensalidade' },
  { id: 'unico', nome: 'Serviço único', ico: '🧩', desc: 'Site, marca, CRM e IA: paga uma vez, sem fidelidade' },
  { id: 'audiovisual', nome: 'Audiovisual & evento', ico: '🎬', desc: 'Captação por diária, vídeo institucional e eventos' },
  { id: 'consultoria', nome: 'Consultoria & treinamento', ico: '🎓', desc: 'Mentoria, diagnóstico e treinamento de equipe' },
];

const livre = (nome, bullet, preco, cobranca = 'unico', unidade = 'projeto') => ({ nome, bullet, preco, cobranca, unidade });

const ESCOPO_PROJETO = `## Como funciona
1. **Briefing:** reunião para entender objetivo, público e referências.
2. **Produção:** a equipe desenvolve a primeira versão no prazo combinado.
3. **Ajustes:** você revisa e pede ajustes dentro das rodadas incluídas.
4. **Entrega:** arquivos finais aprovados entregues em alta qualidade.

## O que não está incluso
Custos de terceiros (domínio, hospedagem, licenças, impressão) e mudanças de escopo depois da aprovação, que são orçadas à parte.`;

const ESCOPO_CAPTACAO = `## Como vai ser a *cobertura*
Equipe e equipamentos profissionais no local combinado, com captação de vídeo e fotos, direção de cena e áudio.

## Entregas
Material bruto organizado em pasta compartilhada em até **3 dias úteis** após cada captação. Na opção com edição, primeiras versões em até **7 dias úteis** e entrega final em até **10 dias úteis**, com até **3 rodadas de ajustes**.

## Remarcação
Captações externas dependem do clima. Em caso de chuva forte, remarcamos sem custo, com pelo menos 24 horas de aviso.`;

const ESCOPO_CONSULTORIA = `## Como funcionam os *encontros*
Encontros online ou presenciais, com pauta enviada antes e plano de ação registrado depois de cada sessão.

## Remarcação
Sessões podem ser remarcadas com até 24 horas de antecedência. Faltas sem aviso contam como sessão realizada.

## Material
Planilhas, roteiros e materiais de apoio usados nos encontros ficam com a sua empresa para uso interno.`;

export const MODELOS_PROPOSTA = [
  // ---------- Mensal ----------
  { id: 'lakeplus', tipo: 'mensal', ico: '⚡', badge: 'Mais vendido', title: 'Marketing Alta Frequência (Lake Plus)', desc: '4 Reels, 8 artes, tráfego Meta Ads, captação presencial e benefícios Fizgo.', price: 'R$ 2.990/mês', modeloContrato: 'recorrente' },
  { id: 'lake', tipo: 'mensal', ico: '👑', badge: 'Três Lagoas', title: 'Marketing Completo Local (Lake)', desc: 'Captação presencial, 2 Reels, 6 artes, tráfego pago, copy e gestão de postagens.', price: 'R$ 2.090/mês', modeloContrato: 'recorrente' },
  { id: 'so_trafego', tipo: 'mensal', ico: '🎯', badge: 'Só tráfego', title: 'Tráfego Pago (1 plataforma)', desc: 'Gestão de anúncios no Instagram e Facebook para gerar contatos no WhatsApp.', price: 'R$ 1.390/mês', modeloContrato: 'contrato_trafego' },
  { id: 'comet', tipo: 'mensal', ico: '🖼️', badge: 'Só artes', title: 'Presença Visual (Só Artes)', desc: '8 artes por mês, copywriting e gestão e agendamento de postagens.', price: 'R$ 930/mês', modeloContrato: 'recorrente' },
  { id: 'full_design', tipo: 'mensal', ico: '🎨', title: 'Design Contínuo Sem Limite', desc: 'Criação de artes em fluxo contínuo para equipes com alta demanda.', price: 'R$ 4.500/mês', modeloContrato: 'contrato_design_full' },
  { id: 'audiovisual', tipo: 'mensal', ico: '📹', title: 'Audiovisual mensal', desc: 'Captação presencial todo mês com edição de Reels para as redes.', price: 'mensal', modeloContrato: 'contrato_audiovisual' },
  { id: 'growth_v4', tipo: 'mensal', ico: '📈', title: 'Assessoria de vendas & growth', desc: 'Tráfego multicanal, funil e acompanhamento comercial, também remoto.', price: 'mensal', modeloContrato: 'contrato_growth_v4' },
  { id: 'avancado', tipo: 'mensal', ico: '🏆', badge: 'Full-service', title: 'Full-Service + CRM Kommo', desc: 'Captação, tráfego multicanal, CRM no WhatsApp e treinamento comercial.', price: 'R$ 6.900/mês', modeloContrato: 'contrato_growth_v4' },

  // ---------- Serviço único ----------
  {
    id: 'site', tipo: 'unico', ico: '🌐', title: 'Site institucional', desc: 'One page ou site completo de até 5 páginas, otimizado para Google e celular.', price: 'R$ 2.390 a R$ 2.990', modeloContrato: 'projeto',
    titulo: 'Site institucional', capaFrase: 'Um site que *trabalha por você* enquanto você atende.',
    opcoes: [
      { nome: 'Opção 1 · Site one page', itens: [livre('Site institucional one page', 'Site em uma página: apresentação, serviços, depoimentos e contato integrado ao WhatsApp', 2390)], extras: ['Prazo de 15 dias úteis', '2 rodadas de ajustes'] },
      { nome: 'Opção 2 · Site completo', recomendado: true, itens: [livre('Site completo (até 5 páginas)', 'Site com até 5 páginas, otimizado para Google (SEO básico) e celular, integrado ao WhatsApp e ao pixel', 2990)], extras: ['Prazo de 25 dias úteis', '3 rodadas de ajustes'] },
    ],
    secoes: [{ titulo: 'Como vai ser o *projeto*', texto: ESCOPO_PROJETO }],
  },
  {
    id: 'landing', tipo: 'unico', ico: '🚀', title: 'Landing page & funil', desc: 'Página de alta conversão com copy persuasiva e integração com WhatsApp.', price: 'R$ 2.390', modeloContrato: 'projeto',
    titulo: 'Landing page de alta conversão', capaFrase: 'Uma página feita para *transformar visita em contato*.',
    opcoes: [
      { nome: 'Landing page + copy', recomendado: true, itens: [livre('Landing page de alta conversão', 'Página única focada em uma oferta, responsiva, integrada ao WhatsApp e ao pixel', 1990), livre('Copywriting da página', 'Texto persuasivo da página, do título à chamada para o WhatsApp', 400)], extras: ['Prazo de 10 dias úteis', '2 rodadas de ajustes'] },
    ],
    secoes: [{ titulo: 'Como vai ser o *projeto*', texto: ESCOPO_PROJETO }],
  },
  {
    id: 'identidade', tipo: 'unico', ico: '✒️', title: 'Logo & identidade visual', desc: 'Logo com manual ou identidade completa com paleta, tipografia e aplicações.', price: 'R$ 1.590 a R$ 3.290', modeloContrato: 'projeto',
    titulo: 'Identidade visual', capaFrase: 'Uma marca que as pessoas *reconhecem de longe*.',
    opcoes: [
      { nome: 'Opção 1 · Criação de logo', itens: [{ ref: 'logo', qtd: 1, preco: 1590 }], extras: ['Prazo de 15 dias úteis', '3 rodadas de ajustes'] },
      { nome: 'Opção 2 · Identidade visual completa', recomendado: true, itens: [{ ref: 'identidade', qtd: 1, preco: 3290 }], extras: ['Prazo de 20 dias úteis', '3 rodadas de ajustes', 'Arquivos finais em PNG, PDF e vetor'] },
    ],
    secoes: [{ titulo: 'Como vai ser o *projeto*', texto: ESCOPO_PROJETO }],
  },
  {
    id: 'ia', tipo: 'unico', ico: '🤖', title: 'IA + CRM no WhatsApp', desc: 'Atendente de IA treinada para o negócio, com ou sem o CRM Kommo.', price: 'R$ 2.500 a R$ 4.500', modeloContrato: 'projeto',
    titulo: 'Atendente de IA & CRM no WhatsApp', capaFrase: 'Nenhum contato *esquecido* no WhatsApp, nem de madrugada.',
    opcoes: [
      { nome: 'Opção 1 · Atendente de IA', itens: [{ ref: 'agenteia', qtd: 1 }], extras: ['Prazo de 15 dias úteis', 'Manutenção da IA: R$ 400/mês, contratada à parte'] },
      { nome: 'Opção 2 · IA + CRM Kommo', recomendado: true, itens: [{ ref: 'agenteia', qtd: 1 }, { ref: 'kommo', qtd: 1, preco: 2000 }], extras: ['Prazo de 20 dias úteis', 'Funil, etapas e automações configurados'] },
    ],
    secoes: [{ titulo: 'Como vai ser o *projeto*', texto: ESCOPO_PROJETO }],
  },

  // ---------- Audiovisual & evento ----------
  {
    id: 'av_diaria', tipo: 'audiovisual', ico: '🎥', title: 'Captação por diária', desc: 'Só captação ou captação + edição, cobrando por diária (modelo Senac).', price: 'R$ 600 por diária', modeloContrato: 'audiovisual_pontual',
    titulo: 'Cobertura audiovisual', capaFrase: 'Cada momento *registrado* com qualidade de cinema.',
    opcoes: [
      { nome: 'Opção 1 · Somente captação', itens: [{ ...livre('Captação presencial de vídeo e foto', '{qtd} diárias de captação com equipe e equipamentos profissionais (até 4 horas cada)', 600, 'unico', 'diária'), qtd: 2 }], extras: ['Brutos entregues em até 3 dias úteis'] },
      { nome: 'Opção 2 · Captação + edição', recomendado: true, itens: [{ ...livre('Captação presencial de vídeo e foto', '{qtd} diárias de captação com equipe e equipamentos profissionais (até 4 horas cada)', 600, 'unico', 'diária'), qtd: 2 }, livre('Edição de 2 vídeos', 'Edição e finalização de 1 vídeo horizontal (até 3 min) e 1 vertical para redes (até 1min30)', 800)], extras: ['Primeiras versões em até 7 dias úteis', 'Até 3 rodadas de ajustes'] },
    ],
    secoes: [{ titulo: 'Como vai ser a *cobertura*', texto: ESCOPO_CAPTACAO }],
    observacoes: 'Drone opcional: R$ 600 por voo.',
  },
  {
    id: 'av_institucional', tipo: 'audiovisual', ico: '🏢', title: 'Vídeo institucional', desc: 'Roteiro, captação e edição de um vídeo de até 2 minutos + versão para redes.', price: 'R$ 1.990 a R$ 2.790', modeloContrato: 'audiovisual_pontual',
    titulo: 'Vídeo institucional', capaFrase: 'A sua empresa contada em *2 minutos*.',
    opcoes: [
      { nome: 'Opção 1 · Vídeo institucional', itens: [livre('Vídeo institucional', 'Roteiro, 1 diária de captação e edição completa de vídeo de até 2 minutos', 1990)], extras: ['Entrega em até 15 dias úteis', '3 rodadas de ajustes'] },
      { nome: 'Opção 2 · Institucional + 3 cortes', recomendado: true, itens: [livre('Vídeo institucional', 'Roteiro, 1 diária de captação e edição completa de vídeo de até 2 minutos', 1990), livre('3 cortes verticais para redes', '3 vídeos verticais de até 45s com legenda, a partir do mesmo material', 800)], extras: ['Entrega em até 15 dias úteis', '3 rodadas de ajustes'] },
    ],
    secoes: [{ titulo: 'Como vai ser a *produção*', texto: ESCOPO_CAPTACAO }],
  },
  {
    id: 'av_evento', tipo: 'audiovisual', ico: '🎉', title: 'Cobertura de evento (pacote fechado)', desc: 'Divulgação antes, cobertura no dia e aftermovie depois. Contrato até a data do evento.', price: 'a partir de R$ 3.500', modeloContrato: 'pacote_evento',
    titulo: 'Cobertura completa do evento', capaFrase: 'Do convite ao *aftermovie*: o seu evento contado do começo ao fim.',
    opcoes: [
      { nome: 'Opção 1 · Cobertura no dia', itens: [livre('Cobertura do evento', 'Captação de vídeo e fotos no dia do evento (até 6 horas), com 2 profissionais', 1800), livre('Aftermovie', 'Vídeo resumo do evento de até 1min30, com trilha licenciada', 900)], extras: ['Fotos tratadas em até 5 dias úteis', 'Aftermovie em até 7 dias úteis'] },
      { nome: 'Opção 2 · Antes, durante e depois', recomendado: true, itens: [livre('Campanha de divulgação', '6 artes e 2 Reels de chamada para o evento, com calendário de postagens', 1200), livre('Cobertura do evento', 'Captação de vídeo e fotos no dia do evento (até 6 horas), com 2 profissionais', 1800), livre('Aftermovie + 3 cortes', 'Vídeo resumo de até 1min30 e 3 cortes verticais para redes', 1300)], extras: ['Pacote fechado até a data do evento', 'Fotos tratadas em até 5 dias úteis'] },
    ],
    secoes: [{ titulo: 'Como vai ser a *cobertura*', texto: ESCOPO_CAPTACAO }],
  },

  // ---------- Consultoria & treinamento ----------
  {
    id: 'cons_diagnostico', tipo: 'consultoria', ico: '🔎', title: 'Diagnóstico de marketing e vendas', desc: 'Análise de redes, anúncios, site e atendimento, com plano de ação de 90 dias.', price: 'R$ 990', modeloContrato: 'consultoria',
    titulo: 'Diagnóstico de marketing e vendas', capaFrase: 'Antes de investir mais, *descubra onde está o vazamento*.',
    opcoes: [
      { nome: 'Diagnóstico + plano de 90 dias', recomendado: true, itens: [livre('Diagnóstico estratégico', 'Análise de redes sociais, anúncios, site, concorrentes e atendimento no WhatsApp', 690), livre('Plano de ação de 90 dias', 'Apresentação do diagnóstico e plano de ação priorizado em reunião de 1h30', 300)], extras: ['Entrega em até 10 dias úteis'] },
    ],
    secoes: [{ titulo: 'Como funciona o *diagnóstico*', texto: ESCOPO_CONSULTORIA }],
  },
  {
    id: 'cons_mentoria', tipo: 'consultoria', ico: '🧭', title: 'Mentoria mensal', desc: 'Encontros mensais com o estrategista para marketing, vendas e metas.', price: 'R$ 1.200 a R$ 2.200/mês', modeloContrato: 'consultoria',
    titulo: 'Mentoria de marketing e vendas', capaFrase: 'Um estrategista *do seu lado* todo mês.',
    opcoes: [
      { nome: 'Opção 1 · 2 encontros por mês', itens: [livre('Mentoria estratégica', '2 encontros mensais de 1h30 com plano de ação e acompanhamento no WhatsApp', 1200, 'mensal', 'mês')], kickoff: false, pontualidade: false },
      { nome: 'Opção 2 · 4 encontros por mês', recomendado: true, itens: [livre('Mentoria estratégica', '4 encontros mensais de 1h30 com plano de ação e acompanhamento no WhatsApp', 2200, 'mensal', 'mês')], kickoff: false, pontualidade: false },
    ],
    secoes: [{ titulo: 'Como funciona a *mentoria*', texto: ESCOPO_CONSULTORIA }],
  },
  {
    id: 'cons_treinamento', tipo: 'consultoria', ico: '🎓', title: 'Treinamento de equipe', desc: 'Treinamento comercial ou de atendimento no WhatsApp, presencial ou online.', price: 'R$ 1.990 a R$ 3.490', modeloContrato: 'consultoria',
    titulo: 'Treinamento comercial da equipe', capaFrase: 'Equipe treinada *vende mais* com o mesmo número de contatos.',
    opcoes: [
      { nome: 'Opção 1 · Treinamento de 4 horas', itens: [livre('Treinamento comercial', '1 turma, 4 horas, com script de atendimento e simulações', 1990, 'unico', 'treinamento')], extras: ['Material de apoio incluso'] },
      { nome: 'Opção 2 · Treinamento + acompanhamento', recomendado: true, itens: [livre('Treinamento comercial', '1 turma, 4 horas, com script de atendimento e simulações', 1990, 'unico', 'treinamento'), livre('Acompanhamento de 30 dias', 'Análise de conversas reais e 2 encontros de reforço com a equipe', 1500)], extras: ['Material de apoio incluso'] },
    ],
    secoes: [{ titulo: 'Como funciona o *treinamento*', texto: ESCOPO_CONSULTORIA }],
  },
];
