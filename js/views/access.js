import { authRequest, passwordFieldsValid } from '../auth-client.js';
import { passwordInput, bindPasswordVisibility, recoveryCodeHTML, bindRecoveryDownload } from '../access-login.js';
import { esc } from '../util.js';

const pending = new WeakMap();
export async function render(main, isCurrent = () => true) {
  const request = {};
  pending.set(main, request);
  const current = () => main.isConnected && isCurrent() && pending.get(main) === request;
  main.innerHTML = '<div class="card"><h3>Senha e acesso</h3><p>Conferindo sua sessão…</p></div>';
  try {
    const status = await authRequest();
    if (!current()) return;
    if (!status.authenticated) {
      main.innerHTML = '<div class="card"><h3>Entre para gerenciar o acesso</h3><a class="btn btn-go" href="/login.html">Abrir login</a></div>';
      return;
    }
    main.innerHTML = `<div class="access-settings"><div class="card access-session-info"><strong>✓ Acesso com senha ativo</strong><span>Usuário: ${esc(status.account.username)}</span><span class="small muted">Sessões de até ${status.sessionHours} horas · bloqueio após ${status.idleMinutes} minutos sem atividade.</span></div><div class="access-settings-grid">
      <section class="card"><h3>Trocar minha senha</h3><p>Ao trocar a senha, os outros dispositivos precisam entrar novamente.</p><form id="access-change-form">
        ${passwordInput('change-current', 'Senha atual')}
        ${passwordInput('change-new', 'Nova senha', true)}
        ${passwordInput('change-confirm', 'Confirmar nova senha', true)}
        <button class="access-button" type="submit">Atualizar senha</button>
        <p class="access-error" role="alert"></p><p role="status"></p>
      </form></section>
      <section class="card"><h3>Código de recuperação</h3><p>Use o código guardado no primeiro acesso se esquecer sua senha. Para gerar outro, confirme sua senha atual. O código anterior deixará de funcionar.</p><form id="access-recovery-form">
        ${passwordInput('recovery-current', 'Senha atual')}
        <button class="access-button secondary" type="submit">Gerar novo código</button><p class="access-error" role="alert"></p>
      </form><div id="access-new-recovery"></div></section>
    </div><p>Este acesso protege a área interna. Os clientes continuam preenchendo a ficha pelos links individuais enviados pela equipe.</p></div>`;
    bindPasswordVisibility(main);
    main.querySelector('#access-change-form').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget, button = form.querySelector('button[type=submit]'), error = form.querySelector('[role=alert]'), success = form.querySelector('[role=status]');
      button.disabled = true; error.textContent = ''; success.textContent = '';
      try {
        const password = form.querySelector('#change-new').value;
        passwordFieldsValid(password, form.querySelector('#change-confirm').value);
        await authRequest('password', { currentPassword: form.querySelector('#change-current').value, newPassword: password });
        form.querySelectorAll('input').forEach(input => { input.value = ''; });
        success.textContent = 'Senha atualizada. O acesso continua ativo neste navegador.';
      } catch (failure) { error.textContent = failure.message; }
      finally { button.disabled = false; }
    };
    main.querySelector('#access-recovery-form').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget, button = form.querySelector('button[type=submit]'), error = form.querySelector('[role=alert]');
      button.disabled = true; error.textContent = '';
      try {
        const result = await authRequest('recovery-code', { currentPassword: form.querySelector('#recovery-current').value });
        form.querySelector('input').value = '';
        const out = main.querySelector('#access-new-recovery');
        out.innerHTML = recoveryCodeHTML(result.recoveryCode);
        bindRecoveryDownload(out, result.recoveryCode, status.account.username);
      } catch (failure) { error.textContent = failure.message; }
      finally { button.disabled = false; }
    };
  } catch (error) {
    if (!current()) return;
    main.innerHTML = `<div class="card"><h3>Não foi possível conferir o acesso</h3><p>${esc(error.message)}</p><button class="btn" id="access-settings-retry">Tentar novamente</button></div>`;
    main.querySelector('#access-settings-retry')?.addEventListener('click', () => render(main, isCurrent));
  }
}
