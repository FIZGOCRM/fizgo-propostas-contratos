import { formAnswerHTML, bindFormExperience, readFormAnswer } from './form-experience.js';
import { esc } from './util.js';
import { answered, answerError, intakeProgress } from './intake-data.js';
import { visibleQuestions } from './onboarding-schema.js';
import { formBrandHTML } from './branding.js';

export function intakeStep(entrada) {
  const questions = visibleQuestions(entrada.perguntas, entrada.respostas);
  const missing = questions.find((q) => q.required && !answered(q, entrada.respostas[q.id]));
  const completed = Boolean(entrada.concluidoEm) && !missing;
  const current = questions.findIndex((q) => q.id === entrada.perguntaAtual);
  const index = Math.max(0, current);
  return { questions, index, question: questions[index], completed, missing };
}

export function intakeWizardHTML(entrada) {
  const { questions, index, question: q, completed } = intakeStep(entrada);
  if (!questions.length)
    return '<div class="intake-wizard-empty"><h3>Vamos preparar suas perguntas?</h3><p>Abra “Personalizar formulário de entrada” abaixo e adicione perguntas ou aplique um modelo do nicho.</p></div>';
  const count = questions.filter((q) => answered(q, entrada.respostas[q.id])).length;
  if (completed)
    return `<div class="intake-wizard-done"><span class="ff-success-check" aria-hidden="true">✓</span><span class="onb-pill">CADASTRO CONCLUÍDO</span><h3>Tudo certo por aqui.</h3><p>${count} de ${questions.length} etapas respondidas. O cadastro está salvo e pronto para a equipe revisar.</p><p>Próximo passo: agendar o onboarding para refinar objetivos e estratégia.</p><button type="button" class="btn" id="intake-review">Revisar respostas</button><button type="button" class="ff-focus-toggle" id="intake-focus">Expandir ↗</button></div>`;
  const value = entrada.respostas[q.id] || '';
  const progress = intakeProgress(entrada);
  return `<div class="ff-response-summary" id="intake-response-progress">${progress.percent}% respondido · ${progress.count}/${progress.total} etapas</div><div class="ff-topline">${formBrandHTML(entrada.branding)}<button type="button" class="ff-focus-toggle" id="intake-focus">Expandir ↗</button></div><div class="intake-step-meta"><span>${esc(q.group || 'Seu projeto')}</span><span>Etapa ${index + 1} de ${questions.length}</span></div>
    <progress class="intake-progress" value="${progress.count}" max="${questions.length}" aria-label="Progresso do formulário"></progress>
    <form id="intake-step-form" novalidate>
      <span class="ff-question-number" aria-hidden="true">${String(index + 1).padStart(2, '0')} →</span><h3 id="intake-question-title" tabindex="-1">${esc(q.label)}</h3>
      <p class="intake-step-hint" id="intake-answer-hint">${q.description ? esc(q.description) : q.required ? 'Responda do seu jeito. Esta informação é importante para preparar sua estratégia.' : 'Esta pergunta é opcional. Você pode pular e conversar sobre isso na reunião.'}</p>
      ${formAnswerHTML(q, value, { id: 'intake-step-answer', title: 'intake-question-title', hint: 'intake-answer-hint' })}
      <p class="intake-step-error" id="intake-step-error" role="alert"></p>
      <div class="intake-step-actions"><button type="button" class="btn" id="intake-previous" ${index === 0 ? 'disabled' : ''}>← Voltar</button><div>${!q.required ? '<button type="button" class="btn btn-ghost" id="intake-skip">Pular por enquanto</button>' : ''}<button type="submit" class="btn btn-go">${index === questions.length - 1 ? 'Concluir formulário ✓' : 'Próxima pergunta →'}</button></div></div>
      <div class="ff-footnote"><p class="intake-step-saved" role="status">Salvo no seu onboarding</p><span>Enter ↵ para avançar${q.type !== 'select' ? ' · Shift + Enter para nova linha' : ' · A, B, C para escolher'}</span></div>
    </form>`;
}

export function bindIntakeWizard(host, entrada, save) {
  const root = host.querySelector('#intake-wizard');
  if (!root) return;
  function paint(focus = false) {
    root.innerHTML = intakeWizardHTML(entrada);
    if (root.classList?.contains('is-focus'))
      root.querySelector('#intake-focus').textContent = 'Sair do modo foco ↙';
    bind();
    if (focus)
      root.querySelector('#intake-question-title, #intake-review')?.focus({ preventScroll: true });
  }
  function bind() {
    const { question: q, index, questions, completed } = intakeStep(entrada);
    root.querySelector('#intake-focus')?.addEventListener('click', () => {
      const expanded = root.classList.toggle('is-focus');
      if (expanded) {
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', 'Formulário em modo foco');
      } else {
        root.removeAttribute('role');
        root.removeAttribute('aria-modal');
        root.removeAttribute('aria-label');
      }
      root.querySelector('#intake-focus').textContent = expanded
        ? 'Sair do modo foco ↙'
        : 'Expandir ↗';
      if (expanded) root.querySelector('#intake-question-title')?.focus();
    });
    root.querySelector('#intake-review')?.addEventListener('click', () => {
      delete entrada.concluidoEm;
      entrada.perguntaAtual = questions[0]?.id;
      save();
      paint(true);
    });
    if (!q || completed) return;
    const answer = root.querySelector('#intake-step-answer');
    const changed = () => {
      entrada.respostas[q.id] = readFormAnswer(q, answer);
      delete entrada.concluidoEm;
      answer.removeAttribute('aria-invalid');
      root.querySelector('#intake-step-error').textContent = '';
      save();
      const p = intakeProgress(entrada);
      const summary = root.querySelector('#intake-response-progress');
      if (summary) summary.textContent = `${p.percent}% respondido · ${p.count}/${p.total} etapas`;
      const bar = root.querySelector('.intake-progress');
      if (bar) bar.value = p.count;
    };
    answer.addEventListener('input', changed);
    bindFormExperience(root, q, answer, changed, () => advance());
    function advance(skip = false) {
      if (skip) answer.value = '';
      entrada.respostas[q.id] = readFormAnswer(q, answer);
      const error = answerError(q, entrada.respostas[q.id]);
      if (error && (q.required || answer.value)) {
        root.querySelector('#intake-step-error').textContent = error;
        answer.setAttribute('aria-invalid', 'true');
        (root.querySelector('[data-group-field], [data-choice]') || answer).focus();
        return;
      }
      const visible = visibleQuestions(entrada.perguntas, entrada.respostas);
      const current = visible.findIndex((item) => item.id === q.id);
      const next = visible[current + 1];
      if (next) entrada.perguntaAtual = next.id;
      else {
        const missing = visible.find(
          (item) => item.required && !answered(item, entrada.respostas[item.id]),
        );
        if (missing) entrada.perguntaAtual = missing.id;
        else {
          entrada.concluidoEm = new Date().toISOString();
          root.dispatchEvent?.(new CustomEvent('intake-completed', { bubbles: true }));
        }
      }
      save();
      paint(true);
    }
    root.querySelector('#intake-step-form').addEventListener('submit', (event) => {
      event.preventDefault();
      advance();
    });
    root.querySelector('#intake-skip')?.addEventListener('click', () => advance(true));
    root.querySelector('#intake-previous').addEventListener('click', () => {
      entrada.respostas[q.id] = readFormAnswer(q, answer);
      entrada.perguntaAtual = questions[Math.max(0, index - 1)].id;
      save();
      paint(true);
    });
  }
  root.addEventListener?.('keydown', (event) => {
    if (!root.classList?.contains('is-focus')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      root.querySelector('#intake-focus')?.click();
      return;
    }
    if (event.key === 'Tab') {
      const controls = [
        ...root.querySelectorAll(
          'button:not(:disabled),textarea,input:not([type="hidden"]),[tabindex="0"]',
        ),
      ].filter((el) => el.getClientRects().length);
      const first = controls[0],
        last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  });
  bind();
}
