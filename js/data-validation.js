// Valida arquivos antes de substituir dados; completa apenas chaves ausentes.
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export function validateDataTree(value, depth = 0) {
  if (typeof value === 'number' && !Number.isFinite(value))
    throw Error('O arquivo contém um valor numérico inválido.');
  if (depth > 60) throw Error('O arquivo contém uma estrutura muito profunda.');
  if (!value || typeof value !== 'object') return;
  for (const [key, item] of Object.entries(value)) {
    if (['__proto__', 'constructor', 'prototype'].includes(key))
      throw Error('O arquivo contém uma chave de dados inválida.');
    validateDataTree(item, depth + 1);
  }
}
export function fillDefaults(target, defaults) {
  if (!object(target)) throw Error('Estrutura de dados inválida.');
  for (const [key, fallback] of Object.entries(defaults)) {
    if (target[key] === undefined || (object(fallback) && target[key] === null))
      target[key] = structuredClone(fallback);
    else if (object(fallback)) {
      if (!object(target[key])) throw Error('Configuração inválida: ' + key);
      fillDefaults(target[key], fallback);
    } else if (Array.isArray(fallback) && !Array.isArray(target[key]))
      throw Error('Lista de dados inválida: ' + key);
  }
  return target;
}
export function validateState(value) {
  if (!object(value)) throw Error('O backup precisa conter um objeto de dados.');
  validateDataTree(value);
  for (const key of [
    'clientes',
    'colaboradores',
    'propostas',
    'contratos',
    'recibos',
    'onboardings',
    'modelos',
  ]) {
    if (value[key] === undefined) continue;
    const ids = new Set();
    if (!Array.isArray(value[key])) throw Error('Lista inválida: ' + key);
    for (const row of value[key]) {
      if (!object(row) || typeof row.id !== 'string' || !row.id || ids.has(row.id))
        throw Error('Registro inválido ou repetido em ' + key + '.');
      ids.add(row.id);
      for (const field of ['opcoes', 'clausulas', 'slides', 'perguntas', 'historico'])
        if (row[field] !== undefined && !Array.isArray(row[field]))
          throw Error('Lista inválida: ' + key + '.' + field);
      if (key === 'propostas' && !Array.isArray(row.opcoes))
        throw Error('Uma proposta do backup está sem opções.');
      for (const option of row.opcoes || (row.opcao ? [row.opcao] : []))
        if (!object(option) || !Array.isArray(option.itens))
          throw Error('Uma opção comercial está com itens inválidos.');
    }
  }
}
