import { visibleQuestions } from './onboarding-schema.js';
import { formAnswerHTML, bindFormExperience, readFormAnswer } from './form-experience.js';
import { answerError, answered, intakeProgress } from './intake-data.js';
import { esc } from './util.js';
import { formBrandHTML, applyFormBranding, FORM_COPY } from './branding.js';
const root = document.querySelector('#briefing');
const token = location.hash.slice(1);
let answers = {},
  index = 0,
  payload,
  sending = false,
  consent = false,
  draftTimer;
let draftChain = Promise.resolve();
const storageKey = 'fizgo-intake:' + token;
function remember() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ answers, index, consent }));
  } catch {}
}
function draftStatus(message) {
  const el = root.querySelector('#draft-status');
  if (el) el.textContent = message;
}
function saveDraft() {
  if (!consent || sending) return draftChain;
  const snapshot = structuredClone(answers);
  draftStatus('Salvando progresso…');
  draftChain = draftChain
    .catch(() => {})
    .then(() =>
      request({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'draft', answers: snapshot, consent: true }),
      }),
    )
    .then(() => draftStatus('Progresso salvo'))
    .catch(() =>
      draftStatus(
        'Sem conexão. Suas respostas continuam nesta aba; tente enviar novamente ao terminar.',
      ),
    );
  return draftChain;
}
function scheduleDraft() {
  remember();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft, 1200);
}
const endpoint = '/api/briefings/' + encodeURIComponent(token);
async function request(options) {
  const res = await fetch(endpoint, { signal: AbortSignal.timeout(15000), ...options });
  const data = await res.json();
  if (!res.ok) throw Error(data.erro || 'Falha de conexão.');
  return data;
}
const brand = () =>
  `<div class="ff-topline">${formBrandHTML(payload?.branding)}<span class="ff-public-title">${esc(payload?.title || 'Boas-vindas')}</span></div>`;
const agency = () => payload?.branding?.empresa || 'equipe responsável';
const copy = (key) =>
  esc(payload?.branding?.[key] || FORM_COPY[key] || '')
    .replaceAll('{empresa}', esc(agency()))
    .replace(/\n/g, '<br>');
function success() {
  clearTimeout(draftTimer);
  try {
    sessionStorage.removeItem(storageKey);
  } catch {}
  root.innerHTML = `${brand()}<div class="ff-welcome"><span class="ff-success-check" aria-hidden="true">✓</span><span class="onb-pill">CADASTRO CONCLUÍDO</span><h1>${copy('tituloConclusao')}</h1><p>${copy('textoConclusao')}</p></div>`;
}
function welcome() {
  root.innerHTML = `${brand()}<section class="ff-welcome"><span class="caption">VAMOS CONHECER SEU NEGÓCIO</span><h1>${copy('tituloBoasVindas')}</h1><p>${copy('textoBoasVindas')}</p><p class="ff-privacy-notice">${esc(payload.notice)}</p><label class="ff-consent"><input type="checkbox" id="start-consent" ${consent ? 'checked' : ''}> Li a finalidade e autorizo o envio das informações e o salvamento do progresso à ${esc(agency())}.</label><p id="start-error" role="alert"></p><button class="ff-start" id="start">${Object.keys(answers).length ? 'Continuar de onde parei' : copy('botaoInicio')} →</button><p class="caption">${payload.questions.length} etapas no cadastro · você pode voltar e revisar antes de enviar.</p></section>`;
  root.querySelector('#start').onclick = () => {
    if (!root.querySelector('#start-consent').checked) {
      root.querySelector('#start-error').textContent = 'Confirme a finalidade para começar.';
      return;
    }
    consent = true;
    remember();
    render(true);
  };
}
function render(focus = false) {
  const questions = visibleQuestions(payload.questions, answers);
  index = Math.max(0, Math.min(index, questions.length));
  const q = questions[index];
  const progress = intakeProgress({ perguntas: payload.questions, respostas: answers });
  root.innerHTML = `${brand()}<div class="intake-step-meta"><span>${q ? esc(q.group || 'Seu negócio') : 'Tudo pronto'}</span><span>${q ? `${index + 1} de ${questions.length}` : 'Último passo'}</span></div><progress class="intake-progress" aria-label="Progresso do formulário" max="${Math.max(1, questions.length)}" value="${progress.count}"></progress><form novalidate><span class="ff-question-number" aria-hidden="true">${String(index + 1).padStart(2, '0')} →</span><h1 id="question-title" tabindex="-1">${q ? esc(q.label) : 'Podemos preparar sua estratégia?'}</h1>${q ? `<p class="caption" id="answer-hint">${q.description ? esc(q.description) : q.required ? 'Conte do seu jeito. Esta resposta é importante para preparar seu projeto.' : 'Opcional. Se preferir, você pode responder na reunião.'}</p>${formAnswerHTML(q, answers[q.id] || '', { id: 'answer', title: 'question-title', hint: 'answer-hint' })}` : `<p>${esc(payload.notice)}</p><p class="caption">Não envie senhas, prontuários ou dados de pacientes.</p><label><input type="checkbox" id="consent"> Li a finalidade e autorizo o envio destas informações à ${esc(agency())}.</label>`}<p role="alert" id="error"></p><div class="actions"><button type="button" id="back" ${index === 0 ? 'disabled' : ''}>← Voltar</button><div>${q && !q.required ? '<button type="button" id="skip">Pular</button>' : ''}<button type="submit">${q ? 'Continuar ✓' : 'Enviar respostas ✓'}</button></div></div><p class="ff-response-summary" id="response-progress">${progress.percent}% respondido · ${progress.count}/${progress.total} etapas</p><div class="ff-footnote"><span id="draft-status">Seu progresso é salvo ao preencher</span><span>Enter ↵ para avançar${q?.type === 'select' ? ' · A, B, C para escolher' : ' · Shift + Enter para nova linha'}</span><span>${esc(payload.branding?.rodape || payload.branding?.empresa || '')}</span></div></form>`;
  const input = root.querySelector('#answer');
  const error = (message) => {
    root.querySelector('#error').textContent = message;
  };
  const changed = () => {
    answers[q.id] = readFormAnswer(q, input);
    error('');
    input.removeAttribute('aria-invalid');
    scheduleDraft();
    const p = intakeProgress({ perguntas: payload.questions, respostas: answers });
    root.querySelector('#response-progress').textContent =
      `${p.percent}% respondido · ${p.count}/${p.total} etapas`;
    root.querySelector('progress').value = p.count;
  };
  if (input) {
    input.oninput = changed;
    bindFormExperience(root, q, input, changed, () => advance());
  }
  if (focus) root.querySelector('#question-title').focus({ preventScroll: true });
  root.querySelector('#back').onclick = () => {
    if (sending) return;
    if (q) answers[q.id] = readFormAnswer(q, input);
    index--;
    remember();
    render(true);
  };
  root.querySelector('#skip')?.addEventListener('click', () => {
    answers[q.id] = '';
    index++;
    scheduleDraft();
    render(true);
  });
  async function advance() {
    if (sending) return;
    if (q) {
      answers[q.id] = readFormAnswer(q, input);
      const invalid = answerError(q, answers[q.id]);
      if (invalid) {
        error(invalid);
        input.setAttribute('aria-invalid', 'true');
        (root.querySelector('[data-group-field], [data-choice]') || input).focus();
        return;
      }
      index++;
      scheduleDraft();
      render(true);
      return;
    }
    if (!root.querySelector('#consent').checked) {
      error('Confirme a finalidade do envio para continuar.');
      root.querySelector('#consent').focus();
      return;
    }
    const missing = questions.findIndex(
      (item) => item.required && !answered(item, answers[item.id]),
    );
    if (missing >= 0) {
      index = missing;
      render(true);
      return;
    }
    const button = root.querySelector('[type="submit"]');
    button.disabled = true;
    sending = true;
    root.querySelector('#back').disabled = true;
    clearTimeout(draftTimer);
    try {
      await draftChain;
      await request({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers, consent: true }),
      });
      success();
    } catch (err) {
      // Uma resposta perdida após o envio não deve prender o cliente num erro 409.
      try {
        if ((await request()).submitted) {
          success();
          return;
        }
      } catch {}
      error(err.message);
      button.disabled = false;
      sending = false;
      root.querySelector('#back').disabled = false;
    }
  }
  root.querySelector('form').onsubmit = (event) => {
    event.preventDefault();
    advance();
  };
}
try {
  payload = await request();
  applyFormBranding(payload.branding);
  try {
    const draft = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    if (draft?.answers && typeof draft.answers === 'object') {
      answers = draft.answers;
      index = Math.max(0, Number(draft.index) || 0);
      consent = Boolean(draft.consent);
    }
  } catch {}
  if (payload.submitted) success();
  else welcome();
} catch (error) {
  root.textContent = error.message;
}
