import { calcOpcao } from './calc.js';
import { formBranding, companyName } from './branding.js';
import { bindFormBuilder } from './form-builder.js';
import { upgradeLogoUpload } from './form-files.js';
import { initMarketing } from './marketing-workshop.js';
import { initLeadJourney } from './lead-journey.js';
import { ensureMarketingDeck } from './onboarding-deck.js';
import { intakeSectionHTML, field } from './onboarding-intake-settings.js';
import { bindIntakeWizard } from './onboarding-intake.js';
import {
  NICHOS,
  perguntasNicho,
  perguntasEstrategicas,
  RESEARCH_FIELDS,
} from './onboarding-schema.js';
import { esc, uid, fileToDataURL } from './util.js';
import { applyRemoteEntry } from './intake-service.js';
import { store } from './store.js';
import { DEFAULT_SETTINGS } from './defaults.js';
import { applyEntryContext, entryContextHTML } from './onboarding-brief.js';
import { toast } from './ui.js';
import { configureNiches, nicheOptions } from './niche-catalog.js';
import { openNicheManager } from './niche-manager.js';
import {
  researchCardsHTML,
  setResearchDecision,
  invalidateResearchDecision,
} from './onboarding-research.js';

export function initStrategy(s) {
  configureNiches(store.state?.settings);
  s.estrategia ||= {
    nicho: 'geral',
    cidade: '',
    foco: '',
    hipotese: '',
    conteudos: '',
    benchmarks: [],
    secoes: [],
    pesquisa: {},
  };
  s.entrada ||= {
    perguntas: perguntasNicho(s.estrategia.nicho),
    respostas: {},
    aviso: '',
    formsUrl: '',
    schemaVersion: 2,
  };
  const e = s.entrada;
  s.estrategia.pesquisa ||= {};
  s.estrategia.benchmarks ||= [];
  s.estrategia.secoes ||= [];
  e.perguntas ||= perguntasNicho(s.estrategia.nicho);
  e.respostas ||= {};
  const settings = store.state?.settings;
  e.branding = formBranding(settings || {});
  const defaultEmail = settings?.onboardingEntrada?.notifyEmail;
  e.notifyEmail ||=
    !/fizgo/i.test(companyName(settings)) && defaultEmail === 'suporte@fizgodigital.com.br'
      ? settings?.empresa?.email || ''
      : defaultEmail || settings?.empresa?.email || '';
  e.aviso ||= (settings?.personalizacao?.formulario?.aviso || '').replaceAll(
    '{empresa}',
    companyName(settings),
  );
  if (!e.schemaVersion && !e.token) {
    e.perguntasAnteriores ||= structuredClone(e.perguntas || []);
    (e.historicoModelos ||= []).push({
      perguntas: structuredClone(e.perguntas || []),
      respostas: structuredClone(e.respostas),
    });
    e.perguntas = perguntasNicho(s.estrategia.nicho);
    e.schemaVersion = 2;
    delete e.concluidoEm;
    delete e.perguntaAtual;
  }
  s.perguntas ||= [];
  upgradeLogoUpload(e.perguntas);
  const contract = store.state?.contratos?.find((c) => c.id === s.contratoId);
  if (contract?.opcao && s.trafego && s.trafego.honorarios === undefined) {
    const price = calcOpcao(contract.opcao, contract.params || {});
    if (price.temMensal) s.trafego.honorarios = price.final;
  }
  initMarketing(s);
  initLeadJourney(s);
  ensureMarketingDeck(s);
  // Respostas estratégicas dos formulários antigos continuam disponíveis na reunião.
  for (const q of perguntasEstrategicas(s.estrategia.nicho)) {
    const answer = e.respostas[q.id];
    if (typeof answer !== 'string' || !answer.trim()) continue;
    const id = 'refinar_' + q.id;
    const existing = s.perguntas.find((item) => item.id === id);
    if (existing) {
      if (!existing.resposta?.trim()) existing.resposta = answer;
    } else {
      s.perguntas.push({
        id,
        categoria: 'Informado na ficha · refinar',
        pergunta: q.label,
        resposta: answer,
      });
    }
  }
}
export function applyNicheQuestions(s) {
  const niche = s.estrategia.nicho;
  const selected =
    s.tipo === 'alinhamento'
      ? ['foco', 'limites']
      : s.tipo === 'apresentacao'
        ? ['foco', 'publico', 'limites']
        : [
            'foco',
            'meta',
            'publico',
            'diferencial',
            'objecoes',
            'duvidas',
            'escolha',
            'tom',
            'registro',
            'limites',
            'capacidade',
            'verba',
          ];
  const questions = perguntasEstrategicas(niche).filter(
    (q) => selected.includes(q.id) || q.id.startsWith('especialidade_'),
  );
  const equivalents = {
    po_1: 'foco',
    po_3: 'publico',
    po_4: 'diferencial',
    po_7: 'verba',
    po_8: 'tom',
  };
  const defaults = DEFAULT_SETTINGS.onboarding?.perguntasOnboarding || [];
  // Somente questões padrão sem resposta e cobertas pelo novo roteiro saem da lista.
  s.perguntas = (s.perguntas || []).filter((q) => {
    const key = equivalents[q.id],
      standard = defaults.find((p) => p.id === q.id);
    return (
      !key ||
      !selected.includes(key) ||
      Boolean(q.resposta?.trim()) ||
      q.pergunta !== standard?.pergunta
    );
  });
  // Retira somente sugestões sem resposta do roteiro anterior, conservando decisões e autoria.
  s.perguntas = (s.perguntas || []).filter(
    (q) => !q.roteiroNicho || q.roteiroNicho === niche || String(q.resposta || '').trim(),
  );
  for (const q of questions) {
    const id = 'refinar_' + q.id;
    const existing = s.perguntas.find((p) => p.id === id);
    if (existing) {
      if (!existing.resposta?.trim()) existing.pergunta = q.label;
      continue;
    }
    s.perguntas.push({
      id,
      categoria: q.group,
      pergunta: q.label,
      resposta: '',
      roteiroNicho: niche,
      placeholder: 'Registre a decisão, evidência ou próximo passo acordado.',
    });
  }
  s.estrategia.roteiroAplicado = niche;
}
export function applyAdministrativeTemplate(s) {
  const e = s.entrada;
  e.perguntasAnteriores = structuredClone(e.perguntas || []);
  (e.historicoModelos ||= []).push({
    perguntas: structuredClone(e.perguntas || []),
    respostas: structuredClone(e.respostas || {}),
  });
  if (e.token) {
    (e.linksAnteriores ||= []).push({ token: e.token, secret: e.secret });
    delete e.token;
    delete e.secret;
  }
  delete e.recebidoEm;
  delete e.remoteUpdated;
  delete e.revisadoEm;
  delete e.notificacao;
  e.perguntas = perguntasNicho(s.estrategia.nicho);
  e.schemaVersion = 2;
  delete e.perguntaAtual;
  delete e.concluidoEm;
}

export function strategyHTML(s, ro, { entradaOnly = false, studyOnly = false } = {}) {
  initStrategy(s);
  const st = s.estrategia;
  const edit = !ro;
  const study = `<section class="onb-lp-sec onb-strategy" id="lp-estrategia"><div class="onb-lp-sec-head"><div><span class="onb-pill">01 / INTELIGÊNCIA ANTES DA REUNIÃO</span><h2>Do mercado ao seu espaço de crescimento.</h2><p>Pesquisa preparada pela equipe. Hipóteses são discutidas e validadas com o cliente.</p></div></div>
    <div class="onb-lp-grid2"><label class="onb-lp-field"><span>Modelo por nicho</span><select id="strategy-niche" ${ro ? 'disabled' : ''}>${nicheOptions(
      st.nicho,
    )
      .map(
        ([id, n]) =>
          `<option value="${esc(id)}" ${st.nicho === id ? 'selected' : ''}>${esc(n.nome)}</option>`,
      )
      .join(
        '',
      )}</select></label>${field('Cidade / região do estudo', 'data-strategy="cidade"', st.cidade, 'Ex.: Três Lagoas / MS')}</div>
    ${edit ? '<div class="strategy-tags"><button class="btn btn-sm" id="strategy-manage-niches">+ Criar / personalizar nichos</button><button class="btn btn-sm" id="strategy-apply-questions">Aplicar roteiro estratégico deste nicho</button></div><p class="small">As perguntas específicas ficam na reunião. Respostas e links de entrada existentes são preservados.</p>' : ''}
    ${entryContextHTML(s, ro)}
    ${researchCardsHTML(st, ro)}
    <div class="onb-lp-sec-head"><h2>Benchmark de concorrentes</h2>${edit ? '<button class="btn btn-sm" id="strategy-add-benchmark">+ Concorrente</button>' : ''}</div><div class="onb-lp-grid2">${st.benchmarks.map((b, i) => `<article class="onb-lp-card">${field('Concorrente / perfil', `data-benchmark="${i}" data-key="nome"`, b.nome)}${field('Fonte e data', `data-benchmark="${i}" data-key="fonte"`, b.fonte)}${field('Posicionamento, força e lacuna observada', `data-benchmark="${i}" data-key="analise"`, b.analise)}${edit ? `<button class="btn btn-sm" data-remove-benchmark="${i}">Remover</button>` : ''}</article>`).join('') || '<p class="small">Adicione referências locais e registre evidências de cada comparação.</p>'}</div>
    <div class="onb-lp-card" style="margin-top:24px"><h3>Escolha de foco com o cliente</h3><div class="strategy-tags">${(NICHOS[st.nicho]?.focos || []).map((f) => `<button type="button" class="btn btn-sm" data-focus="${esc(f)}" ${ro ? 'disabled' : ''}>${esc(f)}</button>`).join('')}</div><div class="onb-lp-grid2">${field('Micro nicho / foco acordado', 'data-strategy="foco"', st.foco)}${field('Por que este foco? Evidências e hipóteses', 'data-strategy="hipotese"', st.hipotese)}</div>${field('Distribuição de conteúdo e papel no funil', 'data-strategy="conteudos"', st.conteudos, 'Ex.: Educação / autoridade / serviço. Definir percentuais, temas, formatos e CTA com o cliente.')}<p class="small">${st.focoValidadoEm ? 'Foco validado por ' + esc(st.focoValidadoPor) : 'Foco proposto · aguarda decisão do cliente'}</p>${edit ? '<button class="btn btn-sm" id="strategy-validate-focus">Confirmar foco com o cliente</button>' : ''}</div>
    ${st.secoes.map((sec, i) => `<article class="onb-lp-card strategy-custom">${field('Título da seção', `data-custom="${i}" data-key="titulo"`, sec.titulo)}${field('Conteúdo / decisão', `data-custom="${i}" data-key="texto"`, sec.texto)}${edit ? `<div class="strategy-tags"><button class="btn btn-sm" data-move="${i}" data-direction="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="btn btn-sm" data-move="${i}" data-direction="1" ${i === st.secoes.length - 1 ? 'disabled' : ''}>↓</button><button class="btn btn-sm" data-remove-custom="${i}">Remover seção</button></div>` : ''}</article>`).join('')}
    ${edit ? '<button class="btn" id="strategy-add-section">+ Adicionar seção personalizada</button><p class="small">As seções personalizadas aparecem ao final deste estudo, na ordem definida acima.</p>' : ''}
    ${edit ? '<button class="btn btn-go" id="strategy-deck">Atualizar lâminas do estudo e persona</button><p class="small">Cria ou atualiza as lâminas após a capa para apresentar e exportar em PDF. Use novamente após revisar o estudo.</p>' : ''}
    </section>`;
  const intake = intakeSectionHTML(s, ro, { entradaOnly });
  return studyOnly ? study : entradaOnly ? intake : study + intake;
}
export function bindStrategy(host, s, ro, rerender) {
  const save = () => store.upsert('onboardings', s);
  if (!ro) bindIntakeWizard(host, s.entrada, save);
  if (ro) {
    host
      .querySelectorAll(
        '.onb-strategy textarea,.onb-strategy input,.onb-strategy select,.onb-intake textarea,.onb-intake select',
      )
      .forEach((el) => {
        el.disabled = true;
      });
    return;
  }
  const bind = (selector, fn) =>
    host.querySelectorAll(selector).forEach((el) =>
      el.addEventListener('input', () => {
        fn(el);
        save();
      }),
    );
  bind('[data-strategy]', (el) => {
    s.estrategia[el.dataset.strategy] = el.value;
    if (['foco', 'hipotese', 'conteudos'].includes(el.dataset.strategy))
      delete s.estrategia.focoValidadoEm;
  });
  bind('[data-intake]', (el) => (s.entrada[el.dataset.intake] = el.value));
  bind('[data-research]', (el) => {
    const r = (s.estrategia.pesquisa[el.dataset.research] ||= {});
    if (el.dataset.key !== 'observacao') invalidateResearchDecision(r);
    r[el.dataset.key] = el.value;
    const card = el.closest('.research-card');
    if (card && r.decisao === 'pendente') {
      card.dataset.decision = 'pendente';
      card.querySelector('.research-status').textContent = 'A validar';
      card.querySelector('.research-signoff')?.remove();
      card.querySelectorAll('[data-research-decision]').forEach((button) => {
        const pending = button.dataset.researchDecision === 'pendente';
        button.classList.toggle('is-selected', pending);
        button.setAttribute('aria-pressed', String(pending));
      });
    }
  });
  host.querySelectorAll('[data-research-decision]').forEach(
    (el) =>
      (el.onclick = () => {
        try {
          setResearchDecision(
            s.estrategia,
            el.dataset.researchId,
            el.dataset.researchDecision,
            s.estrategia.validador,
          );
          save();
          rerender();
        } catch (error) {
          toast(error.message, 'warn');
        }
      }),
  );
  bind(
    '[data-benchmark]',
    (el) => (s.estrategia.benchmarks[el.dataset.benchmark][el.dataset.key] = el.value),
  );
  bind(
    '[data-custom]',
    (el) => (s.estrategia.secoes[el.dataset.custom][el.dataset.key] = el.value),
  );
  bind('[data-question]', (el) => (s.entrada.perguntas[el.dataset.question].label = el.value));
  if (!ro) bindFormBuilder(host, s.entrada, save, rerender);
  host.querySelectorAll('[data-question-type]').forEach((el) =>
    el.addEventListener('change', () => {
      const q = s.entrada.perguntas[el.dataset.questionType];
      q.type = el.value;
      if (q.type === 'select' && !q.options?.length) q.options = ['Opção 1', 'Opção 2'];
      save();
      rerender();
    }),
  );
  host.querySelectorAll('[data-question-options]').forEach((el) =>
    el.addEventListener('change', () => {
      const options = [
        ...new Set(
          el.value
            .split('\n')
            .map((o) => o.trim())
            .filter(Boolean),
        ),
      ].slice(0, 26);
      if (!options.length) {
        toast('Adicione pelo menos uma opção.', 'warn');
        return;
      }
      s.entrada.perguntas[el.dataset.questionOptions].options = options;
      save();
      rerender();
    }),
  );
  bind('[data-enabled]', (el) => {
    const q = s.entrada.perguntas[el.dataset.enabled];
    q.enabled = el.checked && Boolean(q.label.trim());
  });
  bind('[data-required]', (el) => (s.entrada.perguntas[el.dataset.required].required = el.checked));
  bind('[data-answer]', (el) => (s.entrada.respostas[el.dataset.answer] = el.value));
  host.querySelectorAll('[data-answer]').forEach((el) => {
    if (s.entrada.perguntas.some((q) => q.when?.id === el.dataset.answer))
      el.addEventListener('change', rerender);
  });
  const action = (selector, fn) =>
    host.querySelectorAll(selector).forEach(
      (el) =>
        (el.onclick = () => {
          fn(el);
          save();
          rerender();
        }),
    );
  host.querySelector('#strategy-niche')?.addEventListener('change', (event) => {
    s.estrategia.nicho = event.target.value;
    save();
    rerender();
  });
  host.querySelector('#strategy-manage-niches')?.addEventListener('click', () =>
    openNicheManager((id) => {
      s.estrategia.nicho = id;
      save();
      rerender();
    }, s.estrategia.nicho),
  );
  action('#strategy-apply-questions', () => {
    applyNicheQuestions(s);
    toast('Roteiro do nicho disponível nas perguntas da reunião.');
  });
  action('#strategy-save-model', () => {
    (store.state.settings.modelosOnboarding ||= {})[s.estrategia.nicho] = structuredClone({
      perguntas: s.entrada.perguntas,
      secoes: s.estrategia.secoes.map((sec) => ({ titulo: sec.titulo, texto: '' })),
    });
    toast('Modelo salvo para reutilizar neste nicho.');
  });
  action('#strategy-load-model', () => {
    const model = store.state.settings.modelosOnboarding?.[s.estrategia.nicho];
    if (!model) {
      toast('Nenhum modelo salvo para este nicho.', 'warn');
      return;
    }
    s.entrada.perguntas = structuredClone(model.perguntas);
    s.estrategia.secoes.push(...model.secoes.map((sec) => ({ ...sec, id: uid('sec') })));
  });
  action('#strategy-validate-focus', () => {
    if (!s.estrategia.foco?.trim() || !s.estrategia.validador?.trim()) {
      toast('Informe o foco e quem valida pelo cliente.', 'warn');
      return;
    }
    s.estrategia.focoValidadoEm = new Date().toISOString();
    s.estrategia.focoValidadoPor = s.estrategia.validador;
  });
  action('#strategy-entry-context', () => applyEntryContext(s));
  action('#strategy-deck', () => syncStrategySlides(s));
  action('[data-focus]', (el) => {
    s.estrategia.foco = el.dataset.focus;
    delete s.estrategia.focoValidadoEm;
  });
  action('#strategy-add-benchmark', () =>
    s.estrategia.benchmarks.push({ nome: '', fonte: '', analise: '' }),
  );
  action('[data-remove-benchmark]', (el) =>
    s.estrategia.benchmarks.splice(Number(el.dataset.removeBenchmark), 1),
  );
  action('#strategy-add-section', () =>
    s.estrategia.secoes.push({ id: uid('sec'), titulo: 'Nova seção', texto: '' }),
  );
  action('[data-remove-custom]', (el) =>
    s.estrategia.secoes.splice(Number(el.dataset.removeCustom), 1),
  );
  action('[data-move]', (el) => {
    const i = Number(el.dataset.move),
      j = i + Number(el.dataset.direction);
    if (j >= 0 && j < s.estrategia.secoes.length)
      [s.estrategia.secoes[i], s.estrategia.secoes[j]] = [
        s.estrategia.secoes[j],
        s.estrategia.secoes[i],
      ];
  });
  action('#intake-template', () => applyAdministrativeTemplate(s));
  action('#intake-add', () =>
    s.entrada.perguntas.push({
      id: uid('q'),
      label: 'Nova pergunta',
      type: 'textarea',
      group: 'Seu projeto',
      required: false,
    }),
  );
  action('[data-remove-question]', (el) => {
    const id = s.entrada.perguntas[el.dataset.removeQuestion].id;
    const removed = new Set([id]);
    let previous;
    do {
      previous = removed.size;
      s.entrada.perguntas.forEach(q => { if (removed.has(q.when?.id)) removed.add(q.id); });
    } while (removed.size !== previous);
    s.entrada.perguntas = s.entrada.perguntas.filter(q => !removed.has(q.id));
  });
  const status = (message) => {
    host.querySelector('#intake-result').textContent = message;
  };
  const request = async (url, opts) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000), ...opts });
    const d = await r.json();
    if (!r.ok) throw Error(d.erro || 'Falha na conexão.');
    return d;
  };
  host.querySelector('#intake-wizard')?.addEventListener('intake-completed', async () => {
    try {
      const d = await request('/api/briefings/notify-local', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: s.id + ':' + s.entrada.concluidoEm,
          title: s.clienteNome || s.nomeCliente || 'Cliente',
          notifyTo: s.entrada.notifyEmail || '',
          clientEmail: s.entrada.respostas?.cadastro_responsavel?.email || '',
          brandName: companyName(store.state.settings),
        }),
      });
      s.entrada.notificacao = d.notification;
      save();
      status(
        d.notification?.state === 'sent'
          ? 'Cadastro concluído. Aviso enviado à equipe.'
          : 'Cadastro concluído. ' +
              (d.notification?.state === 'awaiting_configuration'
                ? 'O e-mail aguarda configuração de destinatário/SMTP.'
                : 'Aviso interno na fila de envio.'),
      );
    } catch (error) {
      s.entrada.notificacao = { state: 'error' };
      save();
      status('Cadastro salvo. Não foi possível registrar o aviso interno: ' + error.message);
    }
  });
  host.querySelector('#intake-publish')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      let base = new URL(s.entrada.publicBase || location.origin);
      if (
        !['http:', 'https:'].includes(base.protocol) ||
        (base.protocol !== 'https:' &&
          !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) ||
        base.username ||
        base.password
      )
        throw Error('Use um endereço HTTPS para o acesso externo.');
      const d = await request('/api/briefings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Briefing · ${s.clienteNome || 'Seu negócio'}`,
          questions: s.entrada.perguntas.filter((q) => q.enabled !== false),
          notice: s.entrada.aviso.replaceAll('{empresa}', companyName(store.state.settings)),
          notifyTo: s.entrada.notifyEmail || '',
          branding: formBranding(store.state.settings),
        }),
      });
      if (s.entrada.token)
        (s.entrada.linksAnteriores ||= []).push({
          token: s.entrada.token,
          secret: s.entrada.secret,
        });
      Object.assign(s.entrada, d);
      for (const key of ['recebidoEm', 'concluidoEm', 'remoteUpdated', 'revisadoEm', 'notificacao'])
        delete s.entrada[key];
      save();
      const url = new URL('/briefing.html', base);
      url.hash = d.token;
      const box = host.querySelector('#intake-result');
      box.replaceChildren();
      const a = document.createElement('a');
      a.href = url.href;
      a.textContent = url.href;
      a.target = '_blank';
      a.rel = 'noopener';
      box.append(a);
      if (['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))
        box.append(
          document.createTextNode(
            ' — Este endereço funciona apenas neste computador. Configure o endereço público para enviar ao cliente.',
          ),
        );
      host.querySelector('#intake-sync').disabled = false;
    } catch (err) {
      status(err.message);
    } finally {
      button.disabled = false;
    }
  });
  host.querySelector('#intake-sync')?.addEventListener('click', async () => {
    try {
      const d = await request('/api/briefings/' + encodeURIComponent(s.entrada.token), {
        headers: { 'X-Briefing-Secret': s.entrada.secret },
      });
      if (!d.answers) {
        status('O cliente ainda não enviou as respostas.');
        return;
      }
      applyRemoteEntry(s, d);
      save();
      rerender();
      toast('Respostas recebidas e vinculadas a esta sessão.');
    } catch (err) {
      status(err.message);
    }
  });
}

export function personaAvatarHTML(s, ro) {
  const image = /^data:image\/(png|jpeg|webp);base64,/.test(s.persona.avatarDataUrl || '')
    ? s.persona.avatarDataUrl
    : '';
  return `<div class="persona-visual">${image ? `<img src="${esc(image)}" alt="Avatar ilustrativo da persona">` : `<svg viewBox="0 0 180 180" role="img" aria-label="Avatar ilustrativo da persona"><circle cx="90" cy="90" r="90" fill="#244739"/><circle cx="90" cy="69" r="32" fill="#b1d7bf"/><path d="M30 169c0-61 120-61 120 0" fill="#7cf5b4"/><path d="M58 64c-5-47 71-49 64 0-14-3-25-10-31-19-9 10-21 16-33 19" fill="#102820"/></svg>`}<div><span class="onb-pill">PERSONA / HIPÓTESE A VALIDAR</span><h3>${esc(s.persona.nomePerfil || 'Quem queremos alcançar?')}</h3><p>${esc(s.persona.idadePerfil || 'Defina contexto, motivações e objeções com o cliente.')}</p>${ro ? '' : '<label class="btn btn-sm">Adicionar avatar ilustrativo<input type="file" id="persona-avatar" accept="image/png,image/jpeg,image/webp" hidden></label>'}</div></div>`;
}
export function bindPersona(host, s, rerender) {
  host.querySelector('#persona-avatar')?.addEventListener('change', async (event) => {
    const f = event.target.files[0];
    if (!f) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 2 * 1024 * 1024) {
      toast('Use PNG, JPEG ou WebP de até 2 MB.', 'warn');
      return;
    }
    s.persona.avatarDataUrl = await fileToDataURL(f);
    store.upsert('onboardings', s);
    rerender();
  });
}

// Lâminas derivadas explicitamente: não altera o material autoral/importado.
export function syncStrategySlides(s) {
  const st = s.estrategia;
  const generated = [];
  const add = (
    title,
    text,
    subtitle = 'Estudo estratégico · ' + (NICHOS[st.nicho]?.nome || 'Personalizado'),
  ) => {
    if (!text?.trim()) return;
    const chunks = String(text).match(/[\s\S]{1,750}(?:\s|$)|[\s\S]{1,750}/g) || [];
    chunks.forEach((chunk, i) =>
      generated.push({
        id: uid('est'),
        origem: 'estrategia',
        tipo: 'livre',
        tema: 'escuro',
        ativo: true,
        titulo: title + (chunks.length > 1 ? ` (${i + 1}/${chunks.length})` : ''),
        subtitulo: subtitle,
        conteudo: chunk,
        topicos: '',
      }),
    );
  };
  RESEARCH_FIELDS.forEach(([id, title]) => {
    const r = st.pesquisa[id];
    if (!r?.texto) return;
    const first = generated.length;
    add(title, r.texto);
    generated.slice(first).forEach((sl) => {
      sl.tipo = 'pesquisa_estrategica';
      sl.campoPesquisa = id;
    });
  });
  st.benchmarks.forEach((b) =>
    add(
      'Benchmark · ' + (b.nome || 'Concorrente'),
      b.analise ? b.analise + '\n\nFonte / data: ' + (b.fonte || 'Não informada') : '',
    ),
  );
  add(
    st.focoValidadoEm ? 'Foco validado com o cliente' : 'Foco proposto para validação',
    [st.foco, st.hipotese].filter(Boolean).join('\n\n'),
  );
  add('Distribuição de conteúdo', st.conteudos);
  st.secoes.forEach((sec) => add(sec.titulo, sec.texto));
  generated.push({
    id: uid('persona'),
    origem: 'estrategia',
    tipo: 'persona_estrategica',
    tema: 'escuro',
    ativo: true,
    titulo: 'Persona · hipótese a validar',
    topicos: '',
  });
  s.slides = (s.slides || []).filter((sl) => sl.origem !== 'estrategia');
  const cover = s.slides.findIndex((sl) => sl.tipo === 'capa');
  s.slides.splice(cover >= 0 ? cover + 1 : 0, 0, ...generated);
}
