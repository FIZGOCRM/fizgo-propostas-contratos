// Armazenamento local (IndexedDB) de todo o estado do sistema em um único documento.
import { DEFAULT_SETTINGS, DEFAULT_ITENS, DEFAULT_PLANOS, DEFAULT_ESCOPOS, DEFAULT_MODELOS, DEFAULT_SEGMENTOS, DEFAULT_FUNCOES, PLANOS_ANTIGOS } from './defaults.js';
import { clone, debounce } from './util.js';
import { fillDefaults, validateState } from './data-validation.js';

const DB_NAME = 'FizgoContratos';
const KEY = 'state';

function openDB() {
  return new Promise((res, rej) => {
    let blocked = false;
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => {
      if (blocked) { r.result.close?.(); return; }
      r.result.onversionchange = () => r.result.close();
      res(r.result);
    };
    r.onerror = () => rej(r.error);
    r.onblocked = () => {
      blocked = true;
      rej(Error('O banco está bloqueado por outra aba. Feche as outras abas e tente novamente.'));
    };
  });
}
async function idbGet(key) {
  const db = await openDB();
  return new Promise((res, rej) => {
    try {
      const transaction = db.transaction('kv');
      const objectStore = transaction.objectStore('kv');
      const t = objectStore.get(key), revision = objectStore.get('revision');
      transaction.oncomplete = () => {
        db.close?.();
        res({ value: t.result, revision: revision.result ?? 0 });
      };
      transaction.onerror = () => { db.close?.(); rej(transaction.error || Error('Leitura interrompida.')); };
      transaction.onabort = () => { db.close?.(); rej(transaction.error || Error('Leitura interrompida.')); };
    } catch (error) { db.close?.(); rej(error); }
  });
}
async function idbSet(key, val, expectedRevision) {
  const db = await openDB();
  return new Promise((res, rej) => {
    try {
      const t = db.transaction('kv', 'readwrite');
      const objectStore = t.objectStore('kv'), current = objectStore.get('revision');
      let failure, nextRevision;
      current.onsuccess = () => {
        const actual = current.result ?? 0;
        if (actual !== expectedRevision) {
          failure = Error('Outra aba salvou dados mais recentes. Exporte um backup desta aba e recarregue antes de continuar; a base mais recente foi preservada.');
          t.abort();
          return;
        }
        nextRevision = actual + 1;
        objectStore.put(val, key);
        objectStore.put(nextRevision, 'revision');
      };
      t.oncomplete = () => { db.close?.(); res(nextRevision); };
      t.onerror = t.onabort = () => { db.close?.(); rej(failure || t.error || Error('Gravação interrompida.')); };
    } catch (error) { db.close?.(); rej(error); }
  });
}

// Completa objetos salvos com chaves novas dos padrões (sem sobrescrever o que existe)
const fill = fillDefaults;

// Atualiza dados salvos por versões anteriores
function migrar(st) {
  if ((st.versao || 1) < 2) {
    // v2: cláusula de assinatura eletrônica citando a plataforma (Autentique) e ligada por padrão
    const nova = DEFAULT_MODELOS[0].clausulas.find((c) => c.id === 'assinaturaEletronica');
    st.modelos.forEach((m) => m.clausulas.forEach((c) => {
      if (c.id === 'assinaturaEletronica' && !c.texto.includes('{{plataformaAssinatura}}')) Object.assign(c, { texto: nova.texto, ativoPadrao: true, ativo: true });
    }));
    st.versao = 2;
  }
  if (st.versao < 3) {
    // v3: Pix e site da Fizgo, se ainda não preenchidos
    const e = st.settings.empresa;
    const d = DEFAULT_SETTINGS.empresa;
    if (!e.pix) Object.assign(e, { pix: d.pix, pixTipo: d.pixTipo, pixTitular: d.pixTitular });
    if (!e.site) e.site = d.site;
    st.versao = 3;
  }
  if (st.versao < 4) {
    // v4: cláusulas de autoria de campanhas, proteção de conta de anúncios com multa de 30%, direito de imagem,
    // modelos de colaborador MEI com blindagem trabalhista, sublocação de espaço e ferramentas de IA
    const novosModelos = DEFAULT_MODELOS.map(clone);
    novosModelos.forEach((nm) => {
      const idx = (st.modelos || []).findIndex((m) => m.id === nm.id);
      if (idx < 0) st.modelos.push(nm);
    });
    st.versao = 4;
  }
  if (st.versao < 5) {
    // v5: gestão de colaboradores e prestadores (MEI/PJ), arquivamento de documentos e dossiê
    st.colaboradores ||= [];
    st.versao = 5;
  }
  if (st.versao < 6) {
    // v6: proposta com a identidade do site (números, selos, método e comparativo); troca só o que ainda é o texto padrão antigo
    const pf = st.settings.portfolio;
    const d = DEFAULT_SETTINGS.portfolio;
    if (!pf.numeros?.length) pf.numeros = clone(d.numeros);
    if (!st.settings.empresa.whatsapp) st.settings.empresa.whatsapp = DEFAULT_SETTINGS.empresa.whatsapp;
    if (pf.quemSomos === 'Somos a **Fizgo Digital**, agência de marketing de Três Lagoas/MS. Unimos conteúdo estratégico, gestão de redes sociais e tráfego pago para que empresas locais sejam lembradas, desejadas e escolhidas.\n\nCada cliente tem um planejamento próprio, acompanhamento de indicadores e uma equipe próxima, que fala a sua língua.') pf.quemSomos = d.quemSomos;
    st.versao = 6;
  }
  if (st.versao < 7) {
    // v7: contrato do prestador PJ (partes corretas, funções da Bíblia Operacional, SLAs e multas)
    const nm = DEFAULT_MODELOS.find((m) => m.id === 'colaborador_mei');
    const i = st.modelos.findIndex((m) => m.id === 'colaborador_mei');
    if (i < 0) st.modelos.push(clone(nm));
    // MEI é uma PJ: o cadastro passa a usar só "PJ" e tenta reconhecer a função pelo cargo
    const pista = { account: /account|sucesso|cs\b/i, gt: /tr[aá]fego|gestor de projetos/i, designer: /design/i, copy: /copy|redator|conte[uú]do/i, editor: /edi[cç][aã]o|editor/i, captador: /capta|videomaker|fot[oó]grafo/i, ti: /\bti\b|suporte|sistemas/i, financeiro: /financ/i };
    (st.colaboradores || []).forEach((c) => {
      if (c.tipo === 'MEI') c.tipo = 'PJ';
      if (!c.funcaoId) c.funcaoId = Object.keys(pista).find((id) => pista[id].test(c.cargo || '')) || '';
    });
    st.versao = 7;
  }
  if (st.versao < 8) {
    // v8: grade de planos 2026 (Acqua, Lake, Lake Plus, River, Ocean, Avançado, Comet) e adicionais de vídeo,
    // CRM e IA. Planos antigos padrão saem do catálogo; planos criados pelo usuário e propostas já feitas ficam.
    const cat = st.catalogo;
    DEFAULT_ITENS.forEach((it) => { if (!cat.itens.some((x) => x.id === it.id)) cat.itens.push(clone(it)); });
    DEFAULT_PLANOS.forEach(pl => { if (!cat.planos.some(p => p.id === pl.id)) cat.planos.push(clone(pl)); });
    (cat.segmentos || []).forEach((g) => {
      const padrao = DEFAULT_SEGMENTOS.find((d) => d.id === g.id);
      if (PLANOS_ANTIGOS[g.planoId]) g.planoId = padrao ? padrao.planoId : PLANOS_ANTIGOS[g.planoId];
    });
    st.versao = 8;
  }
  if (st.versao < 10) {
    // v10: Força sincronização de catálogo (vídeo R$ 300, arte R$ 60, perna tráfego R$ 1.390)
    // e planos com ancoragem (Lake Plus de R$ 4.120 por R$ 2.990) e modelos especializados.
    const cat = st.catalogo;
    DEFAULT_ITENS.forEach((it) => {
      const idx = (cat.itens || []).findIndex((x) => x.id === it.id);
      if (idx < 0) (cat.itens ||= []).push(clone(it));
    });
    DEFAULT_PLANOS.forEach((pl) => {
      const idx = (cat.planos || []).findIndex((x) => x.id === pl.id);
      if (idx < 0) (cat.planos ||= []).push(clone(pl));
    });
    DEFAULT_MODELOS.forEach((nm) => {
      const idx = (st.modelos || []).findIndex((m) => m.id === nm.id);
      if (idx < 0) (st.modelos ||= []).push(clone(nm));
    });
    st.versao = 10;
  }
  if (st.versao < 11) {
    // v11: Lake (6 artes, 2 vídeos, tráfego) passa a R$ 2.590 de tabela, vendido por R$ 2.090
    // Textos revisados: troca só o que ainda é o padrão antigo ou cita a V4 (concorrente)
    const D = DEFAULT_SETTINGS;
    const velhos = {
      introTitulo: 'Temos um orçamento disponível para você\ne aposto que você irá gostar',
      intro: 'Este orçamento apresenta uma prévia estimativa de valores para **realização do seu projeto**. Uma reunião de Onboarding e análise de indicadores é necessária para melhor entendimento do seu projeto.',
      processoTitulo: 'Antes de passar o orçamento,\ngostaria que você conhecesse o processo após o fechamento!',
      envio: 'Olá, {nome}! Tudo bem? 😊\n\nPreparamos a sua proposta *{numero}* com muito carinho. Ela é válida até {validade}.\n\nVou te enviar o PDF aqui. Qualquer dúvida, estou à disposição!\n\n{empresa} — {slogan}',
    };
    const trocar = (obj, k, novo) => { if (obj && typeof obj[k] === 'string' && (obj[k] === velhos[k] || /V4/.test(obj[k]))) obj[k] = novo; };
    const pr = st.settings.proposta;
    ['introTitulo', 'intro', 'processoTitulo'].forEach((k) => trocar(pr, k, D.proposta[k]));
    if ((pr.etapas || [])[0]?.texto === 'Proposta de orçamento enviada!') pr.etapas = clone(D.proposta.etapas);
    trocar(st.settings.mensagens, 'envio', D.mensagens.envio);
    const pf = st.settings.portfolio;
    trocar(pf, 'quemSomos', D.portfolio.quemSomos);
    trocar(pf, 'metodoTexto', D.portfolio.metodoTexto);
    (pf.diferenciais?.linhas || []).forEach((l) => { if (/V4/.test(l.nos || '')) l.nos = l.nos.replace(/\s*\(?V4 Style\)?/g, '').trim(); });
    (st.settings.avisos || []).forEach((a) => { const pad = D.avisos.find((x) => x.id === a.id); if (pad && /V4/.test(a.texto)) a.texto = pad.texto; });
    (st.catalogo.planos || []).forEach((pl) => { const pad = DEFAULT_PLANOS.find((x) => x.id === pl.id); if (pad && /V4/.test(pl.nome)) pl.nome = pad.nome; });
    (st.modelos || []).forEach((m) => { const pad = DEFAULT_MODELOS.find((x) => x.id === m.id); if (pad && /V4/.test(m.nome)) m.nome = pad.nome; });
    st.versao = 11;
  }
  if (st.versao < 12) {
    // v12: contrato não traz mais a tabela de preços dos extras; demandas extras são orçadas à parte
    const semPreco = (c) => {
      if (c.id !== 'servicos' || !/tabela vigente da \*\*CONTRATADA\*\*:/.test(c.texto)) return;
      c.texto = c.texto.replace(/que serão faturadas de acordo com a tabela vigente da \*\*CONTRATADA\*\*:\n(?:- .*\n?)+/,
        'que serão orçadas à parte e só executadas após a aprovação prévia, por escrito, do orçamento pela **CONTRATANTE**.\n');
    };
    (st.modelos || []).forEach((m) => (m.clausulas || []).forEach(semPreco));
    (st.contratos || []).filter((ct) => ct.status === 'Rascunho').forEach((ct) => (ct.clausulas || []).forEach(semPreco));
    st.versao = 12;
  }
  if (st.versao < 15) {
    // Apenas adiciona modelos ausentes. Migrações não criam clientes fictícios,
    // substituem minutas personalizadas ou mudam condições de contratos existentes.
    for (const model of DEFAULT_MODELOS) {
      if (!st.modelos.some(m => m.id === model.id)) st.modelos.push(clone(model));
    }
    st.onboardings ||= [];
    st.versao = 15;
  }
  if (st.versao < 16) {
    // v16: modelos de contrato para audiovisual pontual (diárias) e consultoria/mentoria/treinamento
    ['audiovisual_pontual', 'consultoria'].forEach((id) => {
      const nm = DEFAULT_MODELOS.find((m) => m.id === id);
      if (nm && !st.modelos.some((m) => m.id === id)) st.modelos.push(clone(nm));
    });
    st.versao = 16;
  }
  if ((st.versao || 1) < 17) {
    // Atualiza somente o texto padrão de modelos; nenhum contrato já criado é alterado.
    const legacyImage = "{{n}}.1. A **CONTRATANTE** autoriza expressamente a **CONTRATADA**, em caráter gratuito e não exclusivo durante o período de prestação dos serviços, a utilizar sua marca comercial, logotipo, imagens, vídeos, fotografias, voz e depoimentos de seus porta-vozes e representantes exclusivamente para a criação, veiculação e impulsionamento dos anúncios e peças publicitárias contratadas (Art. 20 do Código Civil).\n\n{{n}}.2. A **CONTRATADA** fica autorizada a divulgar métricas de desempenho, cases de sucesso e resultados de crescimento obtidos (preservando dados estratégicos restritos e sigilosos) em seu portfólio institucional, redes sociais e apresentações comerciais.";
    for (const model of st.modelos || []) {
      const standard = DEFAULT_MODELOS.find(m => m.id === model.id);
      if (!standard) continue;
      const imageClause = standard.clausulas.find(c => c.id === 'imagem');
      for (const clause of model.clausulas || []) {
        if (imageClause && clause.id === 'imagem' && clause.texto === legacyImage) Object.assign(clause, clone(imageClause));
      }
    }
    for (const id of ['medico_recorrente','medico_pontual']) {
      if (!st.modelos.some(m => m.id === id)) st.modelos.push(clone(DEFAULT_MODELOS.find(m => m.id === id)));
    }
    st.versao = 17;
  }
  // Corrige o destinatário de avisos informado anteriormente, inclusive em fichas salvas.
  st.recibos ||= [];
  if(st.versao<19) {
    for (const model of DEFAULT_MODELOS.filter(m => m.revisaoJuridica)) {
      if (!st.modelos.some(m => m.id === model.id)) st.modelos.push(clone(model));
    }
    st.versao=19;
  }
  if (st.versao < 21) {
    // v20: minuta PJ revisada contra pejotização (escopo por função, autonomia na prática, preço em vez de remuneração).
    // Atualiza só os modelos-padrão; contratos já criados não mudam.
    for (const id of ['rev_202611_colaborador_mei', 'colaborador_autonomo']) {
      const novo = DEFAULT_MODELOS.find((m) => m.id === id);
      const i = st.modelos.findIndex((m) => m.id === id);
      if (!novo) continue;
      if (i < 0) st.modelos.push(clone(novo));
      else st.modelos[i] = { ...st.modelos[i], clausulas: clone(novo.clausulas), revisaoJuridica: clone(novo.revisaoJuridica) };
    }
    st.versao = 21;
  }
  const emailAnterior = 'suporte@fizgo.com.br';
  const emailCorreto = 'suporte@fizgodigital.com.br';
  if (st.settings.onboardingEntrada?.notifyEmail === emailAnterior) st.settings.onboardingEntrada.notifyEmail = emailCorreto;
  (st.onboardings || []).forEach((sessao) => {
    if (sessao.entrada?.notifyEmail === emailAnterior) sessao.entrada.notifyEmail = emailCorreto;
  });
  return st;
}

export function freshState() {
  return {
    versao: 21,
    settings: clone(DEFAULT_SETTINGS),
    catalogo: { itens: clone(DEFAULT_ITENS), planos: clone(DEFAULT_PLANOS), escopos: clone(DEFAULT_ESCOPOS), segmentos: clone(DEFAULT_SEGMENTOS), funcoes: clone(DEFAULT_FUNCOES) },
    modelos: clone(DEFAULT_MODELOS),
    clientes: [],
    colaboradores: [],
    propostas: [],
    contratos: [],
    recibos: [],
    onboardings: [],
  };
}

const listeners = new Set();
let writes = Promise.resolve(), pendingWrites = 0, changeVersion = 0;
let storageRevision = 0;
async function persist(snapshot) {
  storageRevision = await idbSet(KEY, snapshot, storageRevision);
}
function prepared(value) {
  validateState(value);
  return migrar(fill(structuredClone(value), freshState()));
}

export const store = {
  state: null,
  saving: false,
  dirty: false,

  async load() {
    // Uma falha de leitura nunca é tratada como banco vazio.
    const loaded = await idbGet(KEY);
    if (!Number.isSafeInteger(loaded.revision) || loaded.revision < 0) throw Error('A revisão do banco é inválida. Os dados foram preservados.');
    storageRevision = loaded.revision;
    const s = loaded.value;
    this.state = s === undefined ? freshState() : prepared(s);
    if (s === undefined) await this.saveNow();
    return this.state;
  },

  async saveNow() {
    const state = this.state, version = ++changeVersion, snapshot = structuredClone(state);
    this.dirty = true;
    this.saving = true;
    pendingWrites++;
    const task = writes.catch(() => {}).then(() => this.state === state ? persist(snapshot) : undefined);
    writes = task;
    try {
      await task;
      if (this.state === state && changeVersion === version) this.dirty = false;
      listeners.forEach((fn) => fn(this.dirty ? 'pending' : 'saved'));
    } catch (error) {
      listeners.forEach((fn) => fn('error', error));
      throw error;
    } finally {
      this.saving = --pendingWrites > 0;
    }
  },

  save: null, // definido abaixo (debounce)

  onSave(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  async replace(newState) {
    const next = prepared(newState);
    scheduleSave.cancel();
    const task = writes.catch(() => {}).then(() => persist(next));
    writes = task;
    await task;
    this.state = next;
    this.dirty = false;
    changeVersion++;
    listeners.forEach((fn) => fn('saved'));
  },

  // Helpers de coleções
  find(col, id) { return this.state[col].find((x) => x.id === id); },
  upsert(col, item) {
    const arr = this.state[col];
    const i = arr.findIndex((x) => x.id === item.id);
    if (i >= 0) arr[i] = item; else arr.unshift(item);
    this.save();
    return item;
  },
  remove(col, id) {
    this.state[col] = this.state[col].filter((x) => x.id !== id);
    this.save();
  },

  nextNumero(col, prefixo) {
    const ano = new Date().getFullYear();
    const re = new RegExp(`^${prefixo}-${ano}-(\\d+)$`);
    const max = this.state[col].reduce((m, x) => { const r = re.exec(x.numero || ''); return r ? Math.max(m, Number(r[1])) : m; }, 0);
    return `${prefixo}-${ano}-${String(max + 1).padStart(3, '0')}`;
  },
};

const scheduleSave = debounce(() => store.saveNow().catch(() => {}), 400);
store.save = () => { changeVersion++; store.dirty = true; scheduleSave(); };
