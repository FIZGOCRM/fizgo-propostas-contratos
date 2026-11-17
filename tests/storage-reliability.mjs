import assert from 'node:assert/strict';
import { store, freshState } from '../js/store.js';

let stored = freshState(),
  revision = 0,
  readError = false,
  writeError = false,
  abortOnly = false,
  blocked = false;
let writes = 0,
  closes = 0;
const previous = globalThis.indexedDB;
globalThis.indexedDB = {
  open() {
    const request = {};
    queueMicrotask(() => {
      if (blocked) {
        request.onblocked();
        return;
      }
      request.result = {
        close() {
          closes++;
        },
        transaction(name, mode) {
          const transaction = {};
          let reads = 0,
            committing = false,
            aborted = false;
          const pending = new Map();
          transaction.abort = () => {
            aborted = true;
            transaction.onabort();
          };
          transaction.objectStore = () => ({
            get(key) {
              const get = {};
              reads++;
              queueMicrotask(() => {
                if (readError) {
                  transaction.error = Error('Leitura indisponível');
                  transaction.onerror();
                } else {
                  get.result = key === 'revision' ? revision : structuredClone(stored);
                  get.onsuccess?.();
                  if (--reads === 0 && mode !== 'readwrite') transaction.oncomplete();
                }
              });
              return get;
            },
            put(value, key) {
              pending.set(key, structuredClone(value));
              if (committing) return;
              committing = true;
              writes++;
              queueMicrotask(() => {
                if (aborted) return;
                if (writeError || abortOnly) {
                  transaction.error = Error('Gravação recusada');
                  (abortOnly ? transaction.onabort : transaction.onerror)();
                } else {
                  stored = pending.get('state');
                  revision = pending.get('revision');
                  transaction.oncomplete();
                }
              });
            },
          });
          return transaction;
        },
      };
      request.onsuccess();
    });
    return request;
  },
};
const events = [];
const unsubscribe = store.onSave((status) => events.push(status));
try {
  readError = true;
  await assert.rejects(store.load(), /Leitura/);
  assert.equal(writes, 0, 'Falha de leitura não pode recriar ou sobrescrever o banco.');
  readError = false;
  blocked = true;
  await assert.rejects(store.load(), /bloqueado/);
  blocked = false;
  await store.load();
  const oldState = store.state;
  writeError = true;
  await assert.rejects(store.saveNow(), /Gravação/);
  assert.equal(events.at(-1), 'error');
  assert.equal(store.dirty, true);
  assert.equal(store.saving, false);
  assert(!events.includes('saved'));
  await assert.rejects(store.replace(freshState()), /Gravação/);
  assert.equal(store.state, oldState, 'Falha na importação preserva os dados abertos.');
  writeError = false;
  abortOnly = true;
  await assert.rejects(store.saveNow(), /Gravação/);
  abortOnly = false;
  await store.saveNow();
  assert.equal(events.at(-1), 'saved');
  assert.equal(store.dirty, false);
  const writesBeforeBadImport = writes;
  for (const invalid of [
    null,
    [],
    { clientes: 'inválido' },
    { settings: [] },
    { valor: Infinity },
    { propostas: [{ id: 'x', opcoes: null }] },
    JSON.parse('{"__proto__":{"polluted":true}}'),
  ]) {
    await assert.rejects(store.replace(invalid));
    assert.equal(store.state, oldState);
  }
  assert.equal(writes, writesBeforeBadImport);
  assert.equal({}.polluted, undefined);
  const oldBackup = freshState();
  oldBackup.versao = 16;
  oldBackup.modelos = oldBackup.modelos.filter((model) => !model.id.startsWith('medico_'));
  oldBackup.settings.onboardingEntrada = { notifyEmail: 'suporte@fizgo.com.br' };
  oldBackup.contratos = [
    { id: 'signed', status: 'Assinado', clausulas: [{ id: 'clause', texto: 'Texto histórico' }] },
  ];
  await store.replace(oldBackup);
  assert.equal(store.state.versao, 19);
  assert.equal(store.state.settings.onboardingEntrada.notifyEmail, 'suporte@fizgodigital.com.br');
  assert.equal(store.state.modelos.filter((model) => model.id.startsWith('medico_')).length, 2);
  assert.equal(store.state.contratos[0].clausulas[0].texto, 'Texto histórico');
  assert.notEqual(
    oldBackup.versao,
    store.state.versao,
    'A migração não altera o arquivo fornecido.',
  );
  store.state.settings.empresa.nomeFantasia = 'Alteração anterior';
  store.save();
  const replacement = freshState();
  replacement.settings.empresa.nomeFantasia = 'Backup importado';
  await store.replace(replacement);
  await new Promise((resolve) => setTimeout(resolve, 450));
  assert.equal(
    stored.settings.empresa.nomeFantasia,
    'Backup importado',
    'Debounce antigo não pode desfazer a importação.',
  );
  const otherTab = (await import('../js/store.js?audit=other-tab')).store;
  await otherTab.load();
  store.state.settings.empresa.nomeFantasia = 'Alteração da primeira aba';
  await store.saveNow();
  otherTab.state.settings.empresa.nomeFantasia = 'Alteração antiga da segunda aba';
  await assert.rejects(otherTab.saveNow(), /Outra aba salvou/);
  assert.equal(stored.settings.empresa.nomeFantasia, 'Alteração da primeira aba');
  assert.equal(otherTab.dirty, true);
  store.state.settings.empresa.nomeFantasia = 'Primeira edição';
  const first = store.saveNow();
  store.state.settings.empresa.nomeFantasia = 'Segunda edição';
  const second = store.saveNow();
  await first;
  assert.equal(store.dirty, true, 'Uma gravação mais nova ainda está pendente.');
  await second;
  assert.equal(store.dirty, false);
  assert.equal(stored.settings.empresa.nomeFantasia, 'Segunda edição');
  assert(closes > 0);
} finally {
  unsubscribe();
  globalThis.indexedDB = previous;
}
console.log(
  'Armazenamento: leitura bloqueada, falha/aborto, estado de salvamento, importação inválida, migração e preservação da base: OK',
);
