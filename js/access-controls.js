import { authRequest } from './auth-client.js';
import { esc, toast } from './util.js';

export async function requireAccess() {
  try {
    const status = await authRequest();
    if (!status.authenticated) {
      location.replace('/login.html?next=' + encodeURIComponent(location.pathname + location.search + location.hash));
      return null;
    }
    return status;
  } catch (error) {
    const root = document.createElement('section');
    root.className = 'access-lock';
    root.innerHTML = '<div class="access-card"><span class="access-eyebrow">ACESSO AO PAINEL</span><h2>Não foi possível conferir o acesso.</h2><p>Verifique se o servidor está aberto com npm start.</p><button class="access-button" id="access-reconnect">Tentar novamente</button></div>';
    document.body.appendChild(root);
    root.querySelector('button').onclick = () => location.reload();
    return null;
  }
}

export function installAccessControls(store, initial) {
  let active = true, checking = false, lastActivity = Date.now(), overlay = null;
  const app = document.querySelector('.app'), slot = document.getElementById('access-session');
  const Channel = window.BroadcastChannel;
  const channel = Channel ? new Channel('fizgo-access') : null;
  const lock = () => {
    if (!active) return;
    active = false;
    app.hidden = true;
    document.body.classList.add('access-is-locked');
    document.exitFullscreen?.().catch(() => {});
    store.saveNow().catch(() => {}); // A cópia em memória permanece disponível para retomar.
    overlay = document.createElement('section');
    overlay.className = 'access-lock'; overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML = '<div class="access-card"><span class="access-eyebrow">PAINEL BLOQUEADO</span><h2>Entre para continuar.</h2><p>Suas alterações permanecem nesta guia. Abra o acesso em outra guia e depois retome o painel.</p><a class="access-button" href="/login.html?resume=1" target="_blank" rel="noopener">Abrir login ↗</a><button class="access-button secondary" id="access-resume">Retomar painel</button><p class="access-error" role="alert"></p></div>';
    document.body.appendChild(overlay);
    overlay.querySelector('button').onclick = async () => {
      try {
        const result = await authRequest();
        if (!result.authenticated) throw Error('Entre com sua senha na outra guia antes de retomar.');
        active = true; app.hidden = false; document.body.classList.remove('access-is-locked'); overlay.remove(); overlay = null; lastActivity = Date.now();
        if (slot) slot.querySelector('a').textContent = result.account.username;
      } catch (error) { overlay.querySelector('[role=alert]').textContent = error.message; }
    };
  };
  const check = async () => {
    if (!active || checking || document.visibilityState === 'hidden') return;
    checking = true;
    try {
      const result = Date.now() - lastActivity < 90_000 ? await authRequest('session', {}) : await authRequest();
      if (result.authenticated === false) lock();
    } catch (error) { if (error.status === 401) lock(); }
    finally { checking = false; }
  };
  if (slot) {
    slot.innerHTML = `<a href="#/config/acesso" title="Gerenciar senha e acesso">${esc(initial.account.username)}</a><button type="button">Sair</button>`;
    slot.querySelector('button').onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await store.saveNow();
        await authRequest('logout', {});
        channel?.postMessage('locked');
        active = false; app.hidden = true;
        location.replace('/login.html');
      } catch (error) { toast('Não foi possível sair: ' + error.message, 'err'); }
      finally { button.disabled = false; }
    };
  }
  channel?.addEventListener('message', event => { if (event.data === 'locked') lock(); });
  const interaction = () => { if (active) lastActivity = Date.now(); };
  document.addEventListener('pointerdown', interaction, { passive: true });
  document.addEventListener('keydown', interaction);
  document.addEventListener('visibilitychange', check);
  const interval = setInterval(check, 60_000);
  return { isActive: () => active, lock, check, dispose() { clearInterval(interval); channel?.close(); document.removeEventListener('pointerdown', interaction); document.removeEventListener('keydown', interaction); document.removeEventListener('visibilitychange', check); } };
}
