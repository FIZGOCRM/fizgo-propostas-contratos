# Fizgo Digital · Propostas & Contratos

Sistema da Fizgo para criar **propostas comerciais com a identidade da marca** e transformá-las em **contrato com 1 clique** — sem digitar nada duas vezes.

## 🚀 Como Executar o Projeto na Nova Máquina

### 1. Pré-requisitos
* **Python 3.9+** (usa apenas a biblioteca padrão, não precisa de `pip install`)
* (Opcional) **Node.js 18+** se for usar `npm start` ou editar os vídeos em `video-explicativo/`

### 2. Iniciar o Servidor
Você pode iniciar via Python direto ou via npm:

```bash
# Opção 1: Via Python direto (porta padrão 3005)
python3 server.py 3005

# Opção 2: Via npm
npm start
```

Acesse no navegador:
👉 **http://localhost:3005**

### 3. Criar o acesso

Na primeira abertura, escolha usuário e senha na tela de login e guarde o código de recuperação. Não existe senha padrão. Depois, gerencie a senha em **Configurações → Senha e acesso** e use **Sair** na barra lateral.

A conta administrativa, as sessões e os códigos de recuperação ficam no servidor, separados dos registros do navegador. Os formulários enviados aos clientes continuam acessíveis pelos respectivos links individuais.

---

## 💾 Migração dos Dados entre Máquinas (Backup & Restore)
Os dados do sistema (clientes, propostas geradas, contratos, colaboradores e configurações) são armazenados no navegador (IndexedDB). Para transferir tudo para a nova máquina:

1. **Na máquina atual:**
   * Acesse `http://localhost:3005/#/config` (ou clique no menu lateral em *Configurações*).
   * Vá na aba **Backup** e clique em **"Baixar backup"** (será gerado um arquivo `.json` completo com todos os dados).
2. **Na nova máquina:**
   * Abra o sistema no navegador (`http://localhost:3005/#/config`).
   * Vá na aba **Backup**, clique em **"Restaurar backup"** e selecione o arquivo `.json` salvo.
   * Pronto! Todos os seus contratos e propostas estarão imediatamente disponíveis.

*(Dica: se for a primeira vez testando o sistema, clique em "Carregar exemplos" para ver propostas reais e contratos demonstrativos).*

### Dados do servidor

Os formulários públicos, a fila de e-mails e as credenciais usam arquivos na pasta `.private/`, ou no diretório definido em `FIZGO_PRIVATE_DIR`:

* `briefings.sqlite3`: formulários recebidos e fila de avisos.
* `access.sqlite3`: conta administrativa e sessões; as senhas são armazenadas como hashes.
* `mail-settings.json`: configuração privada dos provedores de e-mail.

Essa pasta e os arquivos `.env` ficam fora do Git. O backup exportado na interface cobre os dados do navegador; ele não substitui um backup separado dos arquivos do servidor. Use um mecanismo de backup consistente com SQLite enquanto o servidor estiver em execução.

## Publicação e escolha de hospedagem

**Esta versão é uma aplicação local. O push para o GitHub não a torna pronta para produção.**

Foram identificados estes pontos antes de publicar:

1. Clientes, propostas, contratos e configurações ficam em **IndexedDB**, por navegador e endereço do site. Eles não passam automaticamente de `localhost` para um domínio público e não são sincronizados entre integrantes da equipe. Para operação compartilhada, é necessário persistir esses dados em uma API e banco central, preservando o backup existente.
2. O servidor escuta apenas em `127.0.0.1` e `::1`. Várias APIs administrativas e o cadastro inicial exigem o acesso local da agência. O servidor e a autorização precisam ser adaptados para o domínio público, com autenticação e uma inicialização administrativa segura.
3. Login, formulários e configurações de e-mail usam arquivos locais. Eles exigem armazenamento persistente ou migração para serviços externos.
4. A fila de e-mails roda em uma thread contínua iniciada pelo servidor. Em um ambiente de funções, ela precisa de execução durável, como uma fila ou serviço separado.
5. A autenticação atual tem uma conta administrativa. A venda como SaaS exige usuários, organizações e isolamento de dados por cliente/empresa.

### Vercel

A Vercel oferece [execução de Python em Functions](https://vercel.com/docs/functions/runtimes/python), mas o `server.py` atual não expõe uma aplicação ASGI/WSGI pronta para esse modelo. Além disso, o [sistema de arquivos das funções](https://vercel.com/docs/functions/runtimes#file-system-support) é somente leitura, com espaço temporário por instância: o SQLite local não preserva os dados entre instâncias ou reinícios.

Para usar a Vercel neste projeto, adapte a API, migre o armazenamento do servidor e os registros compartilhados para um banco hospedado, configure a execução durável dos e-mails e mantenha as rotas de autenticação e APIs sob uma origem compatível com os cookies. Não publique apenas os arquivos estáticos esperando que as APIs locais acompanhem o site.

### Railway ou Render

Um serviço Python contínuo com [volume no Railway](https://docs.railway.com/volumes) ou [disco persistente no Render](https://render.com/docs/disks) fica mais próximo da execução atual. Isso ainda exige os ajustes de servidor, autorização pública e dados compartilhados descritos acima. No Render, os discos persistentes são oferecidos em serviços pagos; apenas o diretório montado é preservado entre publicações.

Para um SaaS com várias empresas, um banco central como PostgreSQL e uma API com isolamento por organização são o próximo passo, independentemente da hospedagem escolhida.

---

## ⚙️ Variáveis de Ambiente (.env)
O sistema aceita um arquivo `.env` opcional na raiz:
```bash
cp .env.example .env
```
Variáveis disponíveis:
* `PORT`: Porta do servidor local (padrão: `3005`).
* `AUTENTIQUE_TOKEN`: Token de API da Autentique (pode ser configurado aqui ou direto na interface em *Configurações → Autentique*).
* `AUTENTIQUE_URL`: Endpoint da API GraphQL (padrão: `https://api.autentique.com.br/v2/graphql`).

---

## O fluxo

1. **Cliente** — cadastre pelo CNPJ (busca razão social e endereço automaticamente) ou CEP.
2. **Proposta** — escolha um plano pronto ou monte na **calculadora** (quantidade × preço de tabela). Ofereça até 4 opções; o comparativo é gerado sozinho.
3. **Estratégia** (opcional) — diagnóstico do cliente e projeção de resultados (leads, clientes, faturamento, ROI).
4. **Enviar** — baixe o PDF ou abra o WhatsApp com mensagem pronta. O sistema avisa quando a proposta está para vencer.
5. **Aprovar → Contrato** — escolha a opção aprovada, complete os dados que faltarem e o contrato sai preenchido: plano, valores, kickoff, pontualidade e valores por extenso.
6. **Assinatura** — status, testemunhas, kickoff recebido e anexo da via assinada. O painel avisa fim do período sem fidelidade, renovação e reajuste.

## Deixando a proposta mais bonita e persuasiva

- **Portfólio** (menu lateral): cadastre a página "Quem somos", números, equipe com foto, cases com resultados, depoimentos e logos de clientes. Essas páginas só entram na proposta quando têm conteúdo.
- **Modelos por segmento** (Portfólio → Modelos por segmento): ao escolher o segmento do cliente, a proposta já sai com diagnóstico, projeção, plano sugerido e os cases do mesmo segmento.
- **Vídeo**: cole o link de um vídeo explicando a proposta (aba Conteúdo); vira um QR code clicável na página final.

## Lembretes e WhatsApp

O painel avisa follow-up de proposta sem resposta, proposta vencendo, kickoff pendente, renovação e reajuste anual, cada um com um botão de WhatsApp com a mensagem pronta. Os textos ficam em *Configurações → Mensagens WhatsApp*.

## Assinatura pelo Autentique

1. Gere um token em [painel.autentique.com.br/perfil/api](https://painel.autentique.com.br/perfil/api) e cole em *Configurações → Autentique* (clique em "Testar conexão").
2. Comece com o **modo teste** ligado (documentos sem validade, sem gastar créditos). Depois desligue.
3. Na aba *Assinatura* do contrato, clique em **Enviar para assinatura**: o PDF vai para o contratante (e-mail, ou WhatsApp se não houver e-mail), para a Fizgo e para as testemunhas com e-mail.
4. O sistema confere o Autentique ao abrir e a cada 15 minutos. Quando todos assinam, o contrato vira "Assinado" e a via assinada fica anexada. Recusas aparecem no painel.

O Autentique não aceita chamadas direto do navegador, por isso o sistema precisa ser aberto pelo `server.py` (ele repassa as chamadas). Sem token, a aba mostra o passo a passo manual.

> Depois de uma atualização do sistema, recarregue a página com **Cmd + Shift + R** para o navegador pegar os arquivos novos.

## Regras que o sistema aplica sozinho

Editáveis em *Configurações → Regras comerciais*:

- Kickoff de 60% (100% para mensalidades abaixo de R$ 1.000), não reembolsável
- Desconto de R$ 100 por pontualidade (pagamento até o dia 5; vencimento dia 8)
- Contrato de 12 meses, 3 primeiros sem fidelidade, renovação de 6 meses, aviso prévio de 30 dias
- Multa rescisória de 50% das mensalidades restantes
- Material visual: 50% de entrada + 50% na entrega
- Proposta válida por 7 dias

Os avisos [1]–[6] do rodapé da proposta usam essas regras, então mudar um valor atualiza tudo.

## Estrutura

```
index.html            app (sem build; módulos ES)
css/app.css           interface
css/doc.css           páginas A4 da proposta e do contrato + impressão
js/defaults.js        dados da Fizgo, catálogo, planos, avisos e cláusulas
js/calc.js            motor de preços (proposta e contrato usam o mesmo cálculo)
js/render-proposta.js páginas da proposta
js/render-contrato.js contrato com variáveis, numeração automática e paginação
js/flow.js            proposta → contrato, avisos do painel, contratos MEI
js/views/             telas (painel, propostas, contratos, colaboradores, clientes, etc.)
```

## Validação e guias

```bash
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
```

Os testes usam dados fictícios e armazenamento temporário; não enviam e-mails reais. Há testes de cálculos, propostas, contratos, formulários, personalização, recibos, onboarding, modelos e autenticação. A captura de tela e microfone é testada com dispositivos simulados.

Guias de uso em `docs/`: [onboarding e operação](docs/ONBOARDING-OPERACAO.html), [senha e acesso](docs/SENHA-ACESSO.html), [e-mails e Resend](docs/RESEND.html), [recibos e personalização](docs/RECIBOS-PERSONALIZACAO.html). As prévias demonstrativas usam dados fictícios.
