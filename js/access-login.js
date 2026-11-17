import { authRequest, loginDestination, passwordFieldsValid } from './auth-client.js';
import { esc, download } from './util.js';

export function passwordInput(id, label, fresh = false) {
  return `<label class="access-field"><span>${label}</span><span class="access-password"><input type="password" id="${id}" required ${fresh ? 'minlength="12" maxlength="128"' : 'maxlength="512"'} autocomplete="${fresh ? 'new-password' : 'current-password'}"><button type="button" class="access-reveal" data-reveal="${id}" aria-label="Mostrar ${label.toLowerCase()}" aria-pressed="false">Mostrar</button></span>${fresh ? '<small>12 a 128 caracteres. Uma frase é fácil de lembrar.</small>' : ''}</label>`;
}
export function bindPasswordVisibility(root) {
  root.querySelectorAll('[data-reveal]').forEach(button => button.addEventListener('click', () => {
    const field = root.querySelector('#' + button.dataset.reveal);
    const visible = field.type === 'password';
    field.type = visible ? 'text' : 'password'; button.textContent = visible ? 'Ocultar' : 'Mostrar';
    button.setAttribute('aria-pressed', String(visible)); button.setAttribute('aria-label', visible ? 'Ocultar senha' : 'Mostrar senha');
  }));
}
export function recoveryCodeHTML(code) {
  return `<p class="access-success">Guarde este código em um local seguro. Ele permite recuperar seu acesso e aparece somente agora.</p><code class="access-recovery-code">${esc(code)}</code><button class="access-button secondary" type="button" data-recovery-download>Baixar código de recuperação ↓</button>`;
}
export function bindRecoveryDownload(root, code, username) {
  root.querySelector('[data-recovery-download]')?.addEventListener('click', () => download('fizgo-recuperacao.txt', 'Fizgo · Recuperação de acesso\nUsuário: ' + username + '\nCódigo: ' + code + '\n\nMantenha este arquivo em local seguro. O código permite redefinir a senha.\n', 'text/plain;charset=utf-8'));
}

export async function renderAccessLogin(root) {
  let mode = 'login', username = '', status;
  const resume = new URLSearchParams(location.search).get('resume') === '1';
  const finish = () => {
    if (resume) {
      root.innerHTML = '<span class="access-eyebrow">ACESSO RESTABELECIDO</span><h2>Você já pode continuar.</h2><p>Volte à guia anterior do sistema e clique em “Retomar painel”.</p><a class="access-button" href="/">Abrir painel nesta guia ↗</a>';
    } else location.replace(loginDestination(location.search, location.hash));
  };
  const showRecovery = (code, account) => {
    root.innerHTML = `<span class="access-eyebrow">ACESSO CONFIGURADO</span><h2>Seu painel está pronto.</h2>${recoveryCodeHTML(code)}<label class="access-check" style="margin:22px 0"><input id="recovery-kept" type="checkbox"> Guardei meu código de recuperação.</label><button id="access-continue" class="access-button" style="width:100%" disabled>Continuar para o painel ↗</button>`;
    bindRecoveryDownload(root, code, account);
    root.querySelector('#recovery-kept').onchange = event => { root.querySelector('#access-continue').disabled = !event.target.checked; };
    root.querySelector('#access-continue').onclick = finish;
  };
  const draw = () => {
    const setup = mode === 'setup', recover = mode === 'recover';
    root.innerHTML = `<span class="access-eyebrow">${setup ? 'PRIMEIRO ACESSO' : recover ? 'RECUPERAÇÃO DE ACESSO' : 'ACESSO AO PAINEL'}</span><h2>${setup ? 'Crie seu acesso.' : recover ? 'Uma nova senha.' : 'Bom ter você aqui.'}</h2><p>${setup ? 'Defina seu usuário e uma senha para entrar no sistema.' : recover ? 'Use o código guardado na configuração do acesso para definir uma nova senha.' : 'Entre para acompanhar seus clientes e próximos passos.'}</p>
      <form class="access-form" id="access-form">
        <label class="access-field"><span>Usuário ou e-mail</span><input id="access-username" name="username" required minlength="3" maxlength="100" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(username || (setup ? 'admin' : ''))}"></label>
        ${recover ? '<label class="access-field"><span>Código de recuperação</span><input id="recovery-code" name="recoveryCode" required maxlength="100" autocomplete="off" placeholder="XXXX-XXXX-XXXX-XXXX-…"></label>' : ''}
        ${passwordInput('access-password', setup || recover ? 'Nova senha' : 'Senha', setup || recover)}
        ${setup || recover ? passwordInput('access-confirm', 'Confirmar senha', true) : ''}
        <p id="access-error" class="access-error" role="alert"></p>
        <button class="access-button" id="access-submit" type="submit">${setup ? 'Criar meu acesso' : recover ? 'Redefinir senha' : 'Entrar no painel'} ↗</button>
      </form><div class="access-links">${setup ? '<span class="access-caption">Você poderá trocar a senha em Configurações.</span>' : `<button type="button" class="access-link" id="access-switch">${recover ? '← Voltar para o login' : 'Esqueci minha senha'}</button>`}</div>`;
    bindPasswordVisibility(root);
    root.querySelector('#access-switch')?.addEventListener('click', () => { username = root.querySelector('#access-username').value; mode = recover ? 'login' : 'recover'; draw(); });
    root.querySelector('#access-form').onsubmit = async event => {
      event.preventDefault();
      const button = root.querySelector('#access-submit'), error = root.querySelector('#access-error');
      button.disabled = true; error.textContent = '';
      username = root.querySelector('#access-username').value.trim();
      const password = root.querySelector('#access-password').value;
      try {
        if (setup || recover) passwordFieldsValid(password, root.querySelector('#access-confirm').value);
        const result = await authRequest(setup ? 'setup' : recover ? 'recover' : 'login', { username, ...(recover ? { recoveryCode: root.querySelector('#recovery-code').value, newPassword: password } : { password }) });
        root.querySelectorAll('input[type=password],input[type=text][id^=access-p]').forEach(input => { input.value = ''; });
        if (result.recoveryCode) showRecovery(result.recoveryCode, result.username);
        else finish();
      } catch (failure) {
        error.textContent = failure.message;
        if (failure.code === 'SETUP_REQUIRED') { await load(); return; }
        if (failure.status === 409 && setup) { mode = 'login'; draw(); return; }
      } finally { button.disabled = false; }
    };
  };
  const load = async () => {
    try {
      status = await authRequest();
      if (status.authenticated) { finish(); return; }
      mode = status.configured ? 'login' : 'setup';
      if (!status.configured && !status.setupAllowed) {
        root.innerHTML = '<span class="access-eyebrow">CONFIGURAR ACESSO</span><h2>Comece neste computador.</h2><p>Abra o sistema em localhost para cadastrar o primeiro usuário e a senha.</p>';
        return;
      }
      draw();
    } catch {
      root.innerHTML = '<span class="access-eyebrow">CONECTAR AO SISTEMA</span><h2>Vamos reconectar.</h2><p>O servidor de acesso não respondeu. Inicie o sistema com <b>npm start</b> e tente novamente.</p><button class="access-button" id="access-retry">Tentar novamente</button>';
      root.querySelector('#access-retry').onclick = load;
    }
  };
  await load();
}

const root = typeof document !== 'undefined' ? document.getElementById('access-root') : null;
if (root) renderAccessLogin(root);
