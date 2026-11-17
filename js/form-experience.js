import { groupedAnswerHTML, bindGroupedAnswer, readFormAnswer } from './form-grouped.js';
export { readFormAnswer };
import { esc } from './util.js';
import { fileControlHTML, bindFileControl } from './form-files.js';

export function formAnswerHTML(q, value, { id, title, hint }) {
  if (['group', 'repeat'].includes(q.type)) return groupedAnswerHTML(q, value, { id, title, hint });
  if (q.type === 'file')
    return `<input type="hidden" id="${id}" value="${esc(JSON.stringify(value || ''))}"><div class="ff-file-answer">${fileControlHTML(value, 'data-question-file aria-label="' + esc(q.label) + '"')}</div>`;
  if (q.type === 'select')
    return `<input type="hidden" id="${id}" value="${esc(value)}"><div class="ff-choices" role="radiogroup" aria-labelledby="${title}" aria-describedby="${hint}">${q.options.map((option, i) => `<button class="ff-choice" type="button" role="radio" aria-checked="${value === option}" data-choice="${i}"><kbd>${String.fromCharCode(65 + i)}</kbd><span>${esc(option)}</span><span class="ff-check" aria-hidden="true">✓</span></button>`).join('')}</div>`;
  return `<textarea class="intake-step-answer ff-answer" id="${id}" rows="3" maxlength="4000" aria-labelledby="${title}" aria-describedby="${hint}" placeholder="Escreva sua resposta aqui…" ${q.required ? 'required' : ''}>${esc(value)}</textarea>`;
}

// Mesmos controles no formulário público e no preenchimento pela equipe.
export function bindFormExperience(root, q, input, changed, next) {
  if (['group', 'repeat'].includes(q.type)) bindGroupedAnswer(root, q, input, changed);
  if (q.type === 'file') {
    const mount = () => {
      const box = root.querySelector('.ff-file-answer');
      bindFileControl(box.querySelector('input[type="file"]'), (value) => {
        input.value = JSON.stringify(value);
        changed();
        box.innerHTML = fileControlHTML(
          value,
          'data-question-file aria-label="' + esc(q.label) + '"',
        );
        mount();
      });
    };
    mount();
  }
  const buttons = [...(root.querySelectorAll?.('[data-choice]') || [])];
  function select(index) {
    if (!q.options?.[index]) return;
    input.value = q.options[index];
    buttons.forEach((button, i) => button.setAttribute('aria-checked', String(i === index)));
    changed();
    buttons[index]?.focus();
  }
  buttons.forEach((button) =>
    button.addEventListener('click', () => select(Number(button.dataset.choice))),
  );
  root.querySelector('form')?.addEventListener('keydown', (event) => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (event.target.type === 'file') return;
    if (q.type === 'select' && /^[a-z]$/i.test(key)) {
      const index = key.toUpperCase().charCodeAt(0) - 65;
      if (index < q.options.length) {
        event.preventDefault();
        select(index);
      }
    }
    if (q.type === 'select' && ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(key)) {
      event.preventDefault();
      const current = q.options.indexOf(input.value);
      const direction = ['ArrowDown', 'ArrowRight'].includes(key) ? 1 : -1;
      select((current + direction + q.options.length) % q.options.length);
    }
    if (key === 'Enter' && !event.shiftKey && !['BUTTON', 'A'].includes(event.target.tagName)) {
      event.preventDefault();
      if (['group', 'repeat'].includes(q.type)) {
        const fields = [...root.querySelectorAll('[data-group-field]')];
        const index = fields.indexOf(event.target);
        if (index >= 0 && index < fields.length - 1) {
          fields[index + 1].focus();
          return;
        }
      }
      next();
    }
  });
}
