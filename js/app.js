// Inicialização, navegação lateral e roteamento por hash.
import { store } from './store.js';
import { configureNiches } from './niche-catalog.js';
import { ICON } from './icons.js';
import { brandLogo } from './logo.js';
import { ensureFonts } from './paginate.js';
import { alertas } from './flow.js';
import { sincronizarPendentes } from './autentique.js';
import { toast,esc } from './util.js';
import { applyBranding } from './branding.js';
import { isContratoEquipe } from './contract-defaults.js';
import { requireAccess, installAccessControls } from './access-controls.js';
import * as Painel from './views/painel.js';
import * as Propostas from './views/propostas.js';
import * as PropostaEditor from './views/proposta-editor.js';
import * as Contratos from './views/contratos.js';
import * as ContratoEditor from './views/contrato-editor.js';
import * as Clientes from './views/clientes.js';
import * as Colaboradores from './views/colaboradores.js';
import * as Catalogo from './views/catalogo.js';
import * as Calculadoras from './views/calculadoras.js';
import * as Config from './views/config.js';
import * as Portfolio from './views/portfolio.js';
import * as Extras from './views/extras.js';
import * as Onboarding from './views/onboarding.js';
import * as Recibos from './views/recibos.js';
import * as Emails from './views/emails.js';

const ROUTES = {
  painel: Painel, propostas: Propostas, proposta: PropostaEditor, contratos: Contratos, contrato: ContratoEditor,
  onboarding: Onboarding,
  recibos: Recibos, recibo: Recibos,
  emails: Emails,
  entrada: { render: (main, id) => id ? Onboarding.render(main, `${id}?modo=entrada`) : Onboarding.renderEntradas(main), unmount: Onboarding.unmount },
  colaboradores: Colaboradores,
  'contratos-equipe': { render: (main) => Contratos.render(main, 'equipe'), unmount: Contratos.unmount },
  clientes: Clientes, catalogo: Catalogo, portfolio: Portfolio, calculadoras: Calculadoras, extras: Extras, config: Config,
};

const NAV = [
  ['sec', 'Comercial'],
  ['painel', 'Painel', 'home'],
  ['propostas', 'Propostas', 'file', () => store.state.propostas.filter((p) => ['Rascunho', 'Enviada'].includes(p.status)).length],
  ['contratos', 'Contratos de clientes', 'sign', () => store.state.contratos.filter((c) => !isContratoEquipe(c) && c.status !== 'Assinado' && c.status !== 'Encerrado').length],
  ['recibos', 'Recibos', 'wallet'],
  ['entrada', 'Entrada de clientes', 'users'],
  ['onboarding', 'Onboarding & CS', 'play', () => (store.state.onboardings || []).filter((o) => o.satisfacao?.saude === 'critico' || o.satisfacao?.saude === 'atencao' || o.status === 'Em andamento').length],
  ['clientes', 'Clientes', 'users'],
  ['sec', 'Equipe & Prestadores'],
  ['colaboradores', 'Colaboradores & PJ', 'users', () => store.state.colaboradores?.filter((c) => c.status === 'Ativo').length],
  ['contratos-equipe', 'Contratos da equipe', 'sign', () => store.state.contratos.filter((c) => isContratoEquipe(c) && c.status !== 'Assinado' && c.status !== 'Encerrado').length],
  ['sec', 'Ferramentas'],
  ['catalogo', 'Serviços & planos', 'box'],
  ['extras', 'Tabela de extras', 'tag'],
  ['portfolio', 'Portfólio', 'award'],
  ['calculadoras', 'Calculadoras', 'calc'],
  ['emails', 'E-mails & automações', 'mail'],
  ['config', 'Configurações', 'settings'],
];

let current = null;
let access = null;

function renderNav(active) {
  const nav = document.getElementById('side-nav');
  let parent = { proposta: 'propostas', contrato: 'contratos',recibo:'recibos' }[active] || active;
  if (active === 'contrato') {
    const id = location.hash.replace(/^#\/?/, '').split('/')[1];
    if (isContratoEquipe(store.find('contratos', id))) parent = 'contratos-equipe';
  }
  nav.innerHTML = NAV.map(([id, label, ico, count]) => {
    if (id === 'sec') return `<div class="sec">${label}</div>`;
    const custom=store.state.settings.personalizacao?.navegacao?.[id];
    if(id!=='config'&&custom?.enabled===false)return '';
    const n = count ? count() : 0;
    return `<a href="#/${id}" class="${parent === id ? 'on' : ''}">${ICON[ico]}<span>${esc(custom?.label||label)}</span>${n ? `<span class="badge">${n}</span>` : ''}</a>`;
  }).join('');
}

export function refreshChrome() {
  configureNiches(store.state.settings);
  applyBranding(store.state.settings);
  document.getElementById('side-logo').innerHTML = brandLogo('claro', 44);
  renderNav(location.hash.replace(/^#\//, '').split('/')[0] || 'painel');
}

async function route() {
  if (!access?.isActive()) return;
  const [name, ...args] = location.hash.replace(/^#\/?/, '').split('/');
  const key = ROUTES[name] ? name : 'painel';
  if (current?.unmount) current.unmount();
  current = ROUTES[key];
  renderNav(key);
  // Novo elemento a cada rota: descarta os listeners da tela anterior
  const old = document.getElementById('main');
  const main = old.cloneNode(false);
  old.replaceWith(main);
  window.scrollTo(0, 0);
  try { await current.render(main, ...args); }
  catch (error) {
    if (main.isConnected) main.innerHTML = `<div class="card"><h2>Não foi possível abrir esta área</h2><p>${esc(error.message || 'Revise os dados e tente novamente.')}</p><a class="btn" href="#/painel">Voltar ao painel</a></div>`;
  }
}

async function boot() {
  const session = await requireAccess();
  if (!session) return;
  await store.load();
  access = installAccessControls(store, session);
  document.querySelector('.app').hidden = false;
  configureNiches(store.state.settings);
  const saveEl = document.getElementById('save-state');
  store.onSave((status, error) => {
    saveEl.textContent = status === 'error' ? 'Falha ao salvar' : status === 'pending' ? 'Salvando…' : 'Tudo salvo';
    saveEl.classList.toggle('busy', status === 'pending');
    saveEl.setAttribute('role', 'status');
    if (status === 'error') toast(error?.message || 'As alterações ainda não foram salvas. Mantenha esta aba aberta e exporte um backup em Configurações.', 'err', 10000);
    renderNav((location.hash.replace(/^#\//, '').split('/')[0]) || 'painel');
  });
  const origSave = store.save;
  store.save = (...a) => { saveEl.textContent = 'Salvando…'; saveEl.classList.add('busy'); return origSave(...a); };
  refreshChrome();
  ensureFonts();
  window.addEventListener('hashchange', route);
  if (!location.hash) location.hash = '#/painel';
  else route();
  window.FZ = { store, alertas };
  // Confere no Autentique os contratos enviados (ao abrir e a cada 15 minutos)
  const sync = async () => {
    if (!access.isActive()) return;
    const avisos = await sincronizarPendentes();
    avisos.forEach((a) => toast(a.texto, a.tipo, 8000));
    if (avisos.length && ['painel', 'contratos', 'contratos-equipe'].includes(location.hash.replace(/^#\//, '').split('/')[0])) route();
  };
  sync();
  setInterval(sync, 15 * 60 * 1000);
}

window.addEventListener('beforeunload', event => {
  if (!store.dirty) return;
  event.preventDefault();
  event.returnValue = '';
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && store.dirty) store.saveNow().catch(() => {});
});
boot().catch(error => {
  document.querySelector('.app').hidden = false;
  const main = document.getElementById('main');
  main.innerHTML = `<div class="card"><h1>Não foi possível abrir os dados</h1><p>${esc(error.message || 'O armazenamento do navegador está indisponível.')}</p><p>Os registros existentes não foram substituídos. Feche outras abas do sistema e tente novamente.</p><button class="btn" id="storage-retry">Tentar novamente</button></div>`;
  main.querySelector('#storage-retry').onclick = () => location.reload();
});
