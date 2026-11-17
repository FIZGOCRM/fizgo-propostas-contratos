import assert from 'node:assert/strict';
import { store, freshState } from '../js/store.js';

// Texto histórico efetivamente usado pela versão 16; a migração é seletiva.
const legacyImage = `{{n}}.1. A **CONTRATANTE** autoriza expressamente a **CONTRATADA**, em caráter gratuito e não exclusivo durante o período de prestação dos serviços, a utilizar sua marca comercial, logotipo, imagens, vídeos, fotografias, voz e depoimentos de seus porta-vozes e representantes exclusivamente para a criação, veiculação e impulsionamento dos anúncios e peças publicitárias contratadas (Art. 20 do Código Civil).

{{n}}.2. A **CONTRATADA** fica autorizada a divulgar métricas de desempenho, cases de sucesso e resultados de crescimento obtidos (preservando dados estratégicos restritos e sigilosos) em seu portfólio institucional, redes sociais e apresentações comerciais.`;
const saved = freshState();
saved.versao = 16;
saved.modelos = saved.modelos.filter((model) => !model.id.startsWith('medico_'));
saved.modelos
  .find((model) => model.id === 'recorrente')
  .clausulas.find((cl) => cl.id === 'imagem').texto = legacyImage;
saved.modelos
  .find((model) => model.id === 'projeto')
  .clausulas.find((cl) => cl.id === 'imagem').texto =
  'Cláusula personalizada e revisada pela agência.';
saved.contratos = [
  { id: 'assinado', status: 'Assinado', clausulas: [{ id: 'imagem', texto: legacyImage }] },
];
saved.settings.onboardingEntrada = { notifyEmail: 'suporte@fizgo.com.br' };
const contractsBefore = structuredClone(saved.contratos);
const originalDB = globalThis.indexedDB;
globalThis.indexedDB = {
  open() {
    const openRequest = {};
    queueMicrotask(() => {
      openRequest.result = {
        transaction() {
          let reads = 0;
          const transaction = {
            objectStore() {
              return {
                get(key) {
                  reads++;
                  const getRequest = { result: key === 'state' ? saved : undefined };
                  queueMicrotask(() => {
                    getRequest.onsuccess?.();
                    if (--reads === 0) transaction.oncomplete();
                  });
                  return getRequest;
                },
              };
            },
          };
          return transaction;
        },
      };
      openRequest.onsuccess();
    });
    return openRequest;
  },
};
try {
  const migrated = await store.load();
  assert.equal(migrated.versao, 19);
  assert.deepEqual(migrated.recibos, []);
  assert.deepEqual(migrated.contratos, contractsBefore);
  assert(
    migrated.modelos
      .find((model) => model.id === 'recorrente')
      .clausulas.find((cl) => cl.id === 'imagem')
      .texto.includes('depende de autorização específica'),
  );
  assert.equal(
    migrated.modelos
      .find((model) => model.id === 'projeto')
      .clausulas.find((cl) => cl.id === 'imagem').texto,
    'Cláusula personalizada e revisada pela agência.',
  );
  assert.equal(migrated.modelos.filter((model) => model.id.startsWith('medico_')).length, 2);
  assert.equal(migrated.settings.onboardingEntrada.notifyEmail, 'suporte@fizgodigital.com.br');
  // Atualizações antigas também devem preservar os termos de documentos formalizados.
  for (const version of [1, 6, 9, 12, 13, 14, 18]) {
    saved.versao = version;
    saved.clientes = []; saved.colaboradores = [];
    saved.contratos = [{ id: 'ct_rotary_queijos_vinhos', status: 'Assinado',
      params: { nomeEvento: 'Queijos e Vinhos', formaPagamentoEvento: 'avista', comissaoAtiva: false },
      opcao: { nome: 'Queijos e Vinhos', itens: [], parcelamento: { modo: 'avista' } }, clausulas: [{ id: 'pagamento', texto: 'Condição efetivamente assinada' }] }];
    const customized = saved.modelos.find(m => m.id === 'recorrente');
    customized.nome = 'Meu modelo personalizado';
    customized.clausulas = [{ id: 'custom', texto: 'Cláusula própria mantida integralmente.' }];
    const before = structuredClone(saved.contratos);
    const ownModel = structuredClone(customized);
    const result = await store.load();
    assert.deepEqual(result.contratos, before, `v${version}: contrato assinado alterado`);
    assert.deepEqual(result.modelos.find(m => m.id === 'recorrente'), ownModel);
    assert.equal(result.clientes.length, 0, `v${version}: cliente fictício criado`);
    assert.equal(result.colaboradores.length, 0, `v${version}: colaborador fictício criado`);
  }
} finally {
  globalThis.indexedDB = originalDB;
  store.state = null;
}
console.log(
  'Migração v16 → v19 preserva contratos assinados, modelos personalizados e prepara recibos: OK',
);
