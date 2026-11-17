# Entrada de clientes e onboarding estratégico

## Fluxo

1. **Entrada de clientes** (`#/entrada`): cadastro administrativo em etapas curtas.
2. Concluir a ficha: confirmação verde e registro do aviso interno.
3. Conferir o cadastro e agendar o onboarding pelo painel.
4. **Onboarding**: reunião para validar pesquisa, foco, público, copy, metas e plano de ação.

A ficha usa dados agrupados: empresa/CNPJ/fundação/cidade, responsável com telefone/e-mail, contato financeiro com telefone/e-mail, proprietários (adicionar até 10, com nome e nascimento opcional), operação e canais/materiais. Campos obrigatórios são indicados; CNPJ é opcional para quem atua como pessoa física. Não solicite dados de pacientes ou senhas.

Cinco perguntas iniciais estão reservadas em **Personalizar ficha e configurar envio**. Cole cada pergunta e marque sua inclusão. Espaços vazios e desativados não aparecem ao cliente nem impedem concluir.

As questões de foco, metas em 90 dias, público, diferenciais e comunicação ficam em **Refinar no onboarding**. Respostas antigas são preservadas no histórico de modelos e nas questões de refinamento. Fichas antigas que já têm link mantêm a versão enviada até a aplicação explícita do novo modelo. Novas versões arquivam a referência ao link anterior; não o revogam.

## Visão geral e relatório

O painel mostra o progresso real das respostas, as etapas em verde, contatos principais, cadastro conferido, onboarding agendado e estado do aviso interno. Há busca por cliente/CNPJ/contato e filtros de andamento. **Todas as respostas** apresenta os cadastros juntos sem abrir cada formulário.

**Relatório geral PDF**, **Imprimir** e **Exportar planilha CSV** usam o conjunto filtrado. O PDF inclui dados completos por cliente, incluindo proprietários e respostas cadastradas. Trate essas exportações como documentos internos.

A atualização é automática a cada 20 segundos no painel e pode ser feita manualmente. Dados recebidos são lidos com o segredo da agência, sem expor o estado interno pelo link do cliente. Rascunhos remotos também aparecem no progresso. O agendamento exige que o cadastro tenha sido concluído/enviado; ele registra data/horário, responsável e observações no sistema, sem criar convite em calendário externo.

## Formulário público

`briefing.html#TOKEN` apresenta boas-vindas, finalidade e autorização antes de começar a salvar rascunhos. Há uma etapa por tela, campos agrupados quando relacionados, cartões para escolhas, Enter para avançar (ou mudar de campo em um grupo), A/B/C para escolher e Shift + Enter para uma nova linha em texto livre. O modo foco interno permite sair com Escape.

O rascunho é salvo no servidor e em `sessionStorage` nesta aba. Se atualizar a mesma aba, é possível continuar. O link público não devolve respostas pessoais já armazenadas; fechar a aba pode exigir preencher novamente para o cliente, enquanto a equipe ainda pode consultar o rascunho recebido. O envio final é validado no servidor, aceita apenas um envio por link e impede que rascunhos atrasados o sobrescrevam.

O link expira para preenchimento em 30 dias; a agência mantém leitura autenticada do cadastro recebido. O prazo não apaga os registros do banco. Google Forms existente é somente referência externa, sem importação automática das respostas.

## E-mail interno

Destino padrão autorizado: **suporte@fizgodigital.com.br**. O usuário optou por configurar o envio depois. Até lá, o cadastro é salvo normalmente e o aviso fica em **aguardando configuração**. Não foi enviado e-mail real nesta implementação.

O backend mantém uma fila persistente em `.private/briefings.sqlite3`. Conclusões públicas e internas geram eventos; o mesmo evento não cria avisos duplicados. O processo de envio tenta os avisos pendentes a cada 30 segundos, com até cinco tentativas para falhas SMTP. O corpo do aviso contém somente o nome do cliente e orientação para abrir o sistema, sem CNPJ, nascimento ou dados de contato.

Para ativar futuramente, preencha o `.env` conforme `.env.example` e reinicie o servidor:

- `FIZGO_NOTIFY_TO=suporte@fizgodigital.com.br`
- `FIZGO_SMTP_HOST`, `FIZGO_SMTP_FROM`
- `FIZGO_SMTP_PORT` (587 para STARTTLS ou 465 para SSL)
- `FIZGO_SMTP_MODE=starttls` ou `ssl`
- `FIZGO_SMTP_USER` e `FIZGO_SMTP_PASSWORD`, se o provedor exigir autenticação

Credenciais ficam no servidor, nunca no navegador. O painel distingue enviado, em fila, em envio, falha e aguardando configuração. O status enviado significa aceitação pelo SMTP, não confirmação de leitura. Para links já publicados, o destinatário é o da versão publicada.

## Apresentação

O onboarding inclui um painel visual com progresso cadastral, preparação das pesquisas, benchmark, foco e uma trilha de decisões. O gráfico editorial é preenchido com percentuais reais definidos na reunião; inicialmente fica a definir. O funil de tráfego é rotulado como simulação e usa os campos editáveis de orçamento, CPL, conversão e ticket. Não apresenta projeções como resultados garantidos.

No estudo, registre mercado macro, especialidade, demanda local, oportunidades, fontes, datas e natureza da informação (hipótese ou evidência). A aplicação não pesquisa automaticamente volumes locais nem inventa estudos sobre clientes. Seções personalizadas podem ser adicionadas e ordenadas. **Atualizar lâminas do estudo e persona** gera as lâminas após a capa preservando material autoral/importado. A persona aceita avatar PNG/JPEG/WebP de até 2 MB.

## Operação

Execute `python3 server.py 3005`. A agência cria links pelo acesso local. O servidor escuta em loopback. **Link localhost não funciona no telefone do cliente.** Para acesso externo é necessário proxy HTTPS para o mesmo servidor, armazenamento persistente, backup e isolamento das rotas internas. Não reescreva o Host público para localhost, pois as rotas locais são exclusivas da agência. Esta alteração não implementou hospedagem pública nem autenticação de equipe.

Faça backup tanto do estado IndexedDB do navegador quanto da pasta privada do servidor. O SQLite contém fichas e fila de avisos; o IndexedDB contém a associação às sessões, estudos e agendamentos.

## Validação

- `PYTHONPYCACHEPREFIX=/private/tmp/fizgo-pycache python3 -m unittest discover -s tests -v`
- `node tests/intake-data.mjs`
- `node tests/onboarding-intake.mjs`
- `node tests/form-experience.mjs`
- `node tests/onboarding-strategy.mjs`

Os testes cobrem cadastro estruturado, múltiplos proprietários, obrigatórias, formatos, progresso, migração de dados, leitura protegida, rascunhos, envio final, expiração, preservação de lâminas, relatório, bloqueio de agendamento e fila de avisos sem envio real.

## Referências do desenho inicial

- [HubSpot — Client onboarding questionnaire](https://blog.hubspot.com/service/new-client-onboarding-questionnaire)
- [Typeform — Form builder](https://www.typeform.com/try/form-builder)
- [SurveyMonkey — One question at a time](https://help.surveymonkey.com/en/surveymonkey/create/one-question-at-a-time/)
- [CFM — Publicidade médica](https://publicidademedica.cfm.org.br/resolucao/o-que-muda)
