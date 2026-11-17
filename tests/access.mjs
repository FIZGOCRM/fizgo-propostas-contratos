import assert from 'node:assert/strict';
import { authRequest, loginDestination, passwordFieldsValid } from '../js/auth-client.js';

const origin = 'http://localhost:3005';
assert.equal(loginDestination('?next=%2F%23%2Fpropostas', '', origin), '/#/propostas');
assert.equal(loginDestination('', '#/onboarding', origin), '/#/onboarding');
assert.equal(loginDestination('?next=https://other.example/steal', '#/painel', origin), '/#/painel');
assert.equal(loginDestination('?next=//other.example/steal', '', origin), '/');
assert.equal(loginDestination('?next=javascript:alert(1)', '', origin), '/');
assert.equal(loginDestination('?next=/login.html', '#/contratos', origin), '/#/contratos');
assert.throws(() => passwordFieldsValid('curta', 'curta'), /12/);
assert.throws(() => passwordFieldsValid('Uma frase privada', 'Outra frase privada'), /iguais/);
assert.throws(() => passwordFieldsValid(' '.repeat(15), ' '.repeat(15)), /12/);
assert.doesNotThrow(() => passwordFieldsValid('Uma frase privada', 'Uma frase privada'));

const originalFetch = globalThis.fetch;
const calls = [];
try {
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return { ok: true, json: async () => ({ authenticated: true }) }; };
  assert((await authRequest()).authenticated);
  await authRequest('login', { username: 'qa', password: 'somente no corpo' });
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.credentials, 'same-origin');
  assert.equal(calls[0].options.cache, 'no-store');
  assert.equal(calls[1].url, '/api/auth/login');
  assert.equal(calls[1].options.headers['X-Fizgo-Request'], '1');
  assert.equal(calls[1].options.headers['Content-Type'], 'application/json');
  assert(!calls[1].url.includes('somente'));
  assert.equal(JSON.parse(calls[1].options.body).password, 'somente no corpo');
  globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({ erro: 'Aguarde', retryAfter: 30 }) });
  await assert.rejects(() => authRequest('login', {}), error => error.status === 429 && error.retryAfter === 30);
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => { throw Error('HTML antigo'); } });
  await assert.rejects(() => authRequest(), /servidor de acesso/);
} finally { globalThis.fetch = originalFetch; }
console.log('Acesso: destino interno, validação de senha, cookies do servidor, envio privado e erros: OK');
