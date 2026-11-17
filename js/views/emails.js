import { store } from '../store.js';
import { ICON } from '../icons.js';
import { esc, uid, toast } from '../util.js';
import { bind, modal } from '../ui.js';
import { emailRequest, EMAIL_STATES, emailStateLabel } from '../email-service.js';

let timer;
export function unmount() {
  clearInterval(timer);
}
const stamp = (value) => (value ? new Date(value * 1000).toLocaleString('pt-BR') : '—');
const chip = (state) =>
  '<span class="email-state is-' +
  (EMAIL_STATES[state]?.[1] || 'muted') +
  '">' +
  esc(emailStateLabel(state)) +
  '</span>';
const field = (label, path, type = 'text', placeholder = '') =>
  '<label class="field"><span>' +
  esc(label) +
  '</span><input class="in" type="' +
  type +
  '" data-bind="' +
  path +
  '" placeholder="' +
  esc(placeholder) +
  '"></label>';
export async function render(root) {
  clearInterval(timer);
  root.innerHTML =
    '<section class="email-center"><div class="top"><div><h1>E-mails e automações</h1><p>Carregando o serviço de e-mail…</p></div></div></section>';
  const host = root.firstElementChild,
    $ = (selector) => host.querySelector(selector);
  let data,
    config,
    tab = 'integration',
    dirty = false,
    filter = 'all',
    secrets = { apiKey: '', webhookSecret: '' };
  try {
    data = await emailRequest('status');
    config = structuredClone(data.config);
  } catch (error) {
    if (host.isConnected)
      host.innerHTML =
        '<div class="card"><h2>Serviço de e-mail indisponível</h2><p>' +
        esc(error.message) +
        '</p><p>Abra o aplicativo pelo servidor atualizado para configurar o Resend.</p><button class="btn" id="email-reload">Tentar novamente</button></div>';
    $('#email-reload')?.addEventListener('click', () => render(root));
    return;
  }
  if (!host.isConnected) return;
  const company = store.state.settings.empresa || {};
  let testTo = company.email || config.notifyTo || '';
  function mark() {
    dirty = true;
    if ($('#email-dirty')) $('#email-dirty').textContent = 'Alterações ainda não salvas';
  }
  function feedback(error) {
    if ($('#email-feedback')) {
      $('#email-feedback').textContent = error.message || String(error);
      $('#email-feedback').className = 'email-error';
    }
  }
  function counts() {
    const current = data.config;
    $('.email-provider').innerHTML =
      '<span>PROVEDOR / ' +
      esc(current.provider.toUpperCase()) +
      '</span><h2>' +
      (current.configurationError
        ? 'Revisar a configuração'
        : current.active
          ? 'Envio automático ativo'
          : current.ready
            ? 'Dados de envio cadastrados'
            : 'Conectar o Resend') +
      '</h2><p>' +
      (current.configurationError
        ? 'O arquivo de configuração não pôde ser lido. O envio foi pausado; revise e salve os dados da integração.'
        : current.active
          ? 'As etapas ativas entram na fila quando o cliente conclui o cadastro.'
          : current.ready
            ? 'Envie um teste para conferir a integração. A automação permanece pausada até ser ativada.'
            : 'Cadastre sua chave e um remetente de domínio verificado no Resend.') +
      '</p>';
    const stats = data.stats || {};
    const waiting = ['pending', 'paused', 'awaiting_configuration', 'sending', 'error'].reduce(
      (n, key) => n + (stats[key] || 0),
      0,
    );
    const delivered = ['delivered', 'opened', 'clicked'].reduce(
      (n, key) => n + (stats[key] || 0),
      0,
    );
    $('#email-counts').innerHTML =
      '<div><b>' +
      waiting +
      '</b><span>na fila / pendentes</span></div><div><b>' +
      delivered +
      '</b><span>entregas confirmadas</span></div><div><b>' +
      ['failed', 'bounced', 'needs_review', 'complained', 'suppressed'].reduce(
        (n, key) => n + (stats[key] || 0),
        0,
      ) +
      '</b><span>para conferir</span></div>';
  }
  function draw() {
    host.innerHTML =
      '<div class="top"><div><h1>E-mails e automações</h1><p>Formulário concluído → fila persistente → Resend → acompanhamento.</p></div><div class="actions"><button class="btn" id="email-refresh">' +
      ICON.refresh +
      ' Atualizar histórico</button><button class="btn btn-go" id="email-save">' +
      ICON.check +
      ' Salvar configuração</button></div></div>' +
      '<div class="email-overview"><div class="email-provider"></div><div id="email-counts"></div></div>' +
      '<p id="email-feedback" role="status"></p><div class="toolbar"><div class="seg">' +
      [
        ['integration', 'Integração'],
        ['flow', 'Fluxo e mensagens'],
        ['history', 'Histórico de envios'],
      ]
        .map(
          ([key, label]) =>
            '<button data-email-tab="' +
            key +
            '" class="' +
            (tab === key ? 'on' : '') +
            '">' +
            label +
            '</button>',
        )
        .join('') +
      '</div><small class="muted" id="email-dirty">' +
      (dirty ? 'Alterações ainda não salvas' : 'Configuração salva no servidor') +
      '</small></div><div id="email-content"></div>';
    $('#email-save').onclick = () => save().catch(feedback);
    $('#email-refresh').onclick = () => refresh(true).catch(feedback);
    host.querySelectorAll('[data-email-tab]').forEach(
      (button) =>
        (button.onclick = () => {
          tab = button.dataset.emailTab;
          draw();
        }),
    );
    content();
    counts();
  }
  function content() {
    const out = $('#email-content');
    if (tab === 'integration') {
      let webhookUrl = location.origin + '/api/email/resend/webhook';
      try {
        if (config.appUrl) webhookUrl = new URL('/api/email/resend/webhook', config.appUrl).href;
      } catch {}
      out.innerHTML =
        '<div class="email-grid"><div class="card"><div class="card-h"><h3>Conexão com o Resend</h3><a href="https://resend.com/domains" target="_blank" rel="noopener" class="btn btn-sm">Abrir Resend</a></div><div class="email-fields">' +
        '<label class="field"><span>Provedor</span><select class="in" data-bind="provider"><option value="resend">Resend · API</option><option value="smtp">SMTP existente no servidor</option></select></label>' +
        '<label class="field email-span"><span>Chave da API Resend</span><input class="in" id="email-api-key" type="password" autocomplete="new-password" placeholder="' +
        (config.apiKeyConfigured ? 'Chave já cadastrada · preencha somente para trocar' : 're_…') +
        '"><small>A chave fica no servidor e não entra no backup do navegador.</small></label>' +
        field('Remetente', 'from', 'text', 'Sua empresa <email@seudominio.com.br>') +
        field('Responder para (opcional)', 'replyTo', 'email') +
        field('Destino padrão da equipe', 'notifyTo', 'email', 'suporte@fizgodigital.com.br') +
        field(
          'Nome da empresa no e-mail',
          'brandName',
          'text',
          company.nomeFantasia || 'Sua empresa',
        ) +
        field('Cor da marca', 'accent', 'color') +
        field(
          'Endereço do sistema para o botão interno (opcional)',
          'appUrl',
          'url',
          'https://seu-dominio.com',
        ) +
        '</div><label class="receipt-confirm"><input id="email-auto-enabled" type="checkbox" data-bind="enabled"> Ativar o processamento automático da fila</label><p class="small muted">Ao ativar, a fila pendente também será processada. O servidor deve continuar em funcionamento para executar as etapas programadas.</p><p class="small"><a href="docs/RESEND.html" target="_blank" rel="noopener">Ver o passo a passo de configuração</a></p></div><div>' +
        '<div class="card"><div class="card-h"><h3>Teste de envio</h3></div><p class="small muted">Envia uma mensagem de teste ao endereço informado. A configuração atual será salva antes do teste.</p><label class="field"><span>Destinatário do teste</span><input class="in" type="email" id="email-test-to" value="' +
        esc(testTo) +
        '" required></label><button class="btn" id="email-test">' +
        ICON.mail +
        ' Enviar e-mail de teste</button><p class="small muted">A aceitação pela API e a entrega ao destino são etapas diferentes.</p></div>' +
        '<div class="card" style="margin-top:18px"><div class="card-h"><h3>Confirmação de entrega</h3></div><p class="small muted">No Resend, crie um webhook para os eventos de envio, entrega, atraso, devolução e falha.</p><label class="field"><span>Endereço do webhook</span><input class="in" readonly value="' +
        esc(webhookUrl) +
        '"></label><label class="field"><span>Segredo de assinatura</span><input class="in" id="email-webhook-secret" type="password" autocomplete="new-password" placeholder="' +
        (config.webhookConfigured
          ? 'Segredo já cadastrado · preencha somente para trocar'
          : 'whsec_…') +
        '"></label><p class="small muted">O Resend precisa alcançar uma URL pública HTTPS. A assinatura é verificada antes de atualizar o histórico.</p></div></div></div>';
      bind(out, config, mark);
      const key = out.querySelector('#email-api-key'),
        secret = out.querySelector('#email-webhook-secret');
      key.value = secrets.apiKey;
      secret.value = secrets.webhookSecret;
      key.oninput = () => {
        secrets.apiKey = key.value;
        mark();
      };
      secret.oninput = () => {
        secrets.webhookSecret = secret.value;
        mark();
      };
      out.querySelector('#email-test-to').oninput = (e) => (testTo = e.target.value);
      out.querySelector('#email-test').onclick = async () => {
        const input = out.querySelector('#email-test-to');
        if (!input.reportValidity()) return;
        const button = out.querySelector('#email-test');
        button.disabled = true;
        try {
          await save(false, true);
          const result = await emailRequest('test', { to: testTo });
          await refresh();
          const state = result.notification?.state;
          const success = ['sent', 'delivered'].includes(state);
          $('#email-feedback').textContent = success
            ? 'Teste aceito pelo provedor. Acompanhe a entrega no histórico.'
            : result.notification?.error || emailStateLabel(state);
          $('#email-feedback').className = success ? 'email-success' : 'email-error';
        } catch (error) {
          feedback(error);
        } finally {
          button.disabled = false;
        }
      };
    } else if (tab === 'flow') {
      out.innerHTML =
        '<div class="email-trigger"><span>GATILHO AUTOMÁTICO</span><h2>Cliente concluiu o formulário</h2><p>As esperas são contadas a partir da conclusão. Cada etapa tem seu próprio destinatário e mensagem.</p></div><div class="email-flow-steps">' +
        config.flows
          .map(
            (step, i) =>
              '<article class="card email-flow-step ' +
              (step.enabled ? '' : 'is-disabled') +
              '" data-email-step="' +
              i +
              '"><div class="email-step-head"><span>' +
              String(i + 1).padStart(2, '0') +
              '</span><div><h3>' +
              esc(step.name) +
              '</h3><small>' +
              (step.audience === 'internal'
                ? 'Equipe interna'
                : 'Cliente · e-mail do responsável') +
              ' · ' +
              (step.delayMinutes ? step.delayMinutes + ' min após concluir' : 'Imediatamente') +
              '</small></div><label class="switch"><input type="checkbox" data-bind="enabled"><i></i>Ativa</label></div><div class="email-fields">' +
              field('Nome da etapa', 'name') +
              '<label class="field"><span>Enviar para</span><select class="in" data-bind="audience"><option value="internal">Equipe · destino interno do formulário</option><option value="client">Cliente · e-mail do responsável</option></select></label>' +
              field('Esperar minutos após concluir', 'delayMinutes', 'number') +
              field('Assunto', 'subject') +
              '<label class="field email-span"><span>Mensagem</span><textarea class="in" data-bind="text" rows="6"></textarea><small>Use {cliente} e {empresa}. O corpo não inclui respostas ou arquivos do cadastro.</small></label></div><div class="email-step-actions"><button class="btn btn-sm" data-email-preview="' +
              i +
              '">' +
              ICON.eye +
              ' Visualizar e-mail</button><button class="btn btn-sm" data-email-move="' +
              i +
              '" data-direction="-1" ' +
              (i === 0 ? 'disabled' : '') +
              '>↑</button><button class="btn btn-sm" data-email-move="' +
              i +
              '" data-direction="1" ' +
              (i === config.flows.length - 1 ? 'disabled' : '') +
              '>↓</button><button class="btn btn-sm btn-danger" data-email-remove="' +
              i +
              '" ' +
              (config.flows.length === 1 ? 'disabled' : '') +
              '>Remover etapa</button></div></article>',
          )
          .join('') +
        '</div><button class="btn" id="email-add-step" ' +
        (config.flows.length >= 12 ? 'disabled' : '') +
        '>' +
        ICON.plus +
        ' Adicionar etapa</button><p class="small muted">Alterações de conteúdo valem para novas mensagens. Pausar uma etapa interrompe seus envios ainda na fila. Sem e-mail válido do responsável, a etapa para o cliente é registrada como não executada.</p>';
      out.querySelectorAll('[data-email-step]').forEach((card) =>
        bind(card, config.flows[card.dataset.emailStep], (path, value) => {
          if (path === 'delayMinutes') config.flows[card.dataset.emailStep][path] = Number(value);
          mark();
        }),
      );
      out.querySelectorAll('[data-email-preview]').forEach(
        (button) =>
          (button.onclick = async () => {
            try {
              const preview = await emailRequest('preview', {
                flow: config.flows[button.dataset.emailPreview],
                brandName: config.brandName,
              });
              const m = modal({
                title: 'Prévia do e-mail',
                size: 'lg',
                body:
                  '<p><b>' +
                  esc(preview.subject) +
                  '</b></p><iframe class="email-preview" title="Prévia da mensagem" sandbox=""></iframe><p class="small muted">Exemplo com dados fictícios. Nenhum e-mail é enviado nesta prévia.</p>',
                footer: '<button class="btn" data-close>Fechar</button>',
              });
              m.el.querySelector('iframe').srcdoc = preview.html;
            } catch (error) {
              feedback(error);
            }
          }),
      );
      out.querySelector('#email-add-step').onclick = () => {
        config.flows.push({
          id: uid('email'),
          name: 'Nova etapa',
          audience: 'internal',
          delayMinutes: 0,
          enabled: false,
          subject: 'Atualização · {cliente}',
          text: 'Confira o próximo passo do cadastro de {cliente}.\n\n{empresa}',
        });
        mark();
        content();
      };
      out.querySelectorAll('[data-email-remove]').forEach(
        (button) =>
          (button.onclick = () => {
            config.flows.splice(Number(button.dataset.emailRemove), 1);
            mark();
            content();
          }),
      );
      out.querySelectorAll('[data-email-move]').forEach(
        (button) =>
          (button.onclick = () => {
            const i = Number(button.dataset.emailMove),
              j = i + Number(button.dataset.direction);
            if (j >= 0 && j < config.flows.length)
              [config.flows[i], config.flows[j]] = [config.flows[j], config.flows[i]];
            mark();
            content();
          }),
      );
    } else {
      out.innerHTML =
        '<div class="card"><div class="card-h"><div><h3>Histórico e fila</h3><p class="small muted">Últimas 100 mensagens · atualização a cada 20 segundos.</p></div><select class="in" id="email-history-filter"><option value="all">Todos os estados</option><option value="waiting">Na fila / pendentes</option><option value="success">Entregas confirmadas</option><option value="error">Falhas / para conferir</option></select></div><div id="email-history"></div></div>';
      out.querySelector('#email-history-filter').value = filter;
      out.querySelector('#email-history-filter').onchange = (e) => {
        filter = e.target.value;
        history();
      };
      history();
    }
  }
  function history() {
    const target = $('#email-history');
    if (!target) return;
    const rows = (data.outbox || []).filter(
      (row) => filter === 'all' || EMAIL_STATES[row.state]?.[1] === filter,
    );
    target.innerHTML = rows.length
      ? '<div class="table-scroll"><table class="tbl"><thead><tr><th>Mensagem</th><th>Destinatário</th><th>Estado</th><th>Horário / tentativas</th><th>Ações</th></tr></thead><tbody>' +
        rows
          .map(
            (row) =>
              '<tr><td><b>' +
              esc(row.subject || row.title) +
              '</b><div class="small muted">' +
              esc(row.title) +
              '</div>' +
              (row.providerId
                ? '<code class="email-provider-id">' + esc(row.providerId) + '</code>'
                : '') +
              (row.error ? '<p class="email-row-error">' + esc(row.error) + '</p>' : '') +
              '</td><td>' +
              esc(row.recipient || 'Destino a configurar') +
              '<div class="small muted">' +
              (row.audience === 'client' ? 'Cliente' : 'Equipe') +
              '</div></td><td>' +
              chip(row.state) +
              '</td><td>' +
              stamp(row.created) +
              '<div class="small muted">' +
              row.attempts +
              ' tentativa(s)</div>' +
              (['pending', 'error', 'paused', 'awaiting_configuration'].includes(row.state)
                ? '<small>Programado: ' + stamp(row.nextAttempt) + '</small>'
                : '') +
              '</td><td><div class="email-row-actions">' +
              (row.providerId && row.provider === 'resend'
                ? '<button class="btn btn-sm" data-email-action="sync" data-email-id="' +
                  esc(row.id) +
                  '">Consultar entrega</button>'
                : '') +
              (row.state === 'error'
                ? '<button class="btn btn-sm" data-email-action="retry" data-email-id="' +
                  esc(row.id) +
                  '">Tentar novamente</button>'
                : '') +
              (['pending', 'error', 'paused', 'awaiting_configuration'].includes(row.state)
                ? '<button class="btn btn-sm" data-email-action="cancel" data-email-id="' +
                  esc(row.id) +
                  '">Cancelar na fila</button>'
                : '') +
              '</div></td></tr>',
          )
          .join('') +
        '</tbody></table></div>'
      : '<div class="empty"><h3>Nenhuma mensagem nesta seleção.</h3><p>Ao concluir um cadastro, as etapas ativas aparecerão aqui.</p></div>';
    target.querySelectorAll('[data-email-action]').forEach(
      (button) =>
        (button.onclick = async () => {
          button.disabled = true;
          try {
            await emailRequest(button.dataset.emailAction, { id: button.dataset.emailId });
            await refresh();
          } catch (error) {
            feedback(error);
          } finally {
            button.disabled = false;
          }
        }),
    );
  }
  async function save(redraw = true, testing = false) {
    const button = $('#email-save');
    button.disabled = true;
    try {
      const payload = Object.fromEntries(
        [
          'provider',
          'enabled',
          'from',
          'replyTo',
          'notifyTo',
          'brandName',
          'accent',
          'appUrl',
          'flows',
        ].map((key) => [key, config[key]]),
      );
      if (testing) payload.enabled = data.config.enabled;
      if (secrets.apiKey) payload.apiKey = secrets.apiKey;
      if (secrets.webhookSecret) payload.webhookSecret = secrets.webhookSecret;
      const result = await emailRequest('config', payload);
      Object.assign(config, result.config);
      data.config = structuredClone(result.config);
      secrets = { apiKey: '', webhookSecret: '' };
      dirty = false;
      (store.state.settings.onboardingEntrada ||= {}).notifyEmail = config.notifyTo;
      (store.state.onboardings || [])
        .filter((s) => s.entrada && !s.entrada.token)
        .forEach((s) => (s.entrada.notifyEmail = config.notifyTo));
      store.save();
      if (redraw) draw();
      else {
        if ($('#email-api-key')) $('#email-api-key').value = '';
        if ($('#email-webhook-secret')) $('#email-webhook-secret').value = '';
        const enabled = $('#email-auto-enabled');
        if (enabled) enabled.checked = config.enabled;
        $('#email-dirty').textContent = 'Configuração salva no servidor';
        counts();
      }
      toast('Configuração de e-mail salva no servidor.');
    } finally {
      button.disabled = false;
    }
  }
  async function refresh(reloadConfig = false) {
    const fresh = await emailRequest('status');
    if (!host.isConnected) return;
    data = fresh;
    if (reloadConfig && !dirty) {
      config = structuredClone(fresh.config);
      draw();
      return;
    }
    for (const key of ['active', 'ready', 'apiKeyConfigured', 'webhookConfigured'])
      config[key] = fresh.config[key];
    counts();
    if (tab === 'history') history();
  }
  draw();
  timer = setInterval(() => {
    if (host.isConnected) refresh().catch(() => {});
    else clearInterval(timer);
  }, 20000);
}
