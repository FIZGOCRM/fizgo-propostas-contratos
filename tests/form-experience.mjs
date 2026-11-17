import assert from 'node:assert/strict';
import { formAnswerHTML, bindFormExperience } from '../js/form-experience.js';
const q = { type: 'select', options: ['Sim', 'Com ajuda', 'Ainda não'] };
const input = { value: '' },
  form = {
    addEventListener(t, fn) {
      this[t] = fn;
    },
  };
const buttons = q.options.map((o, i) => ({
  dataset: { choice: String(i) },
  attrs: {},
  addEventListener(t, fn) {
    this[t] = fn;
  },
  setAttribute(k, v) {
    this.attrs[k] = v;
  },
  focus() {},
}));
let changes = 0,
  next = 0;
bindFormExperience(
  { querySelectorAll: () => buttons, querySelector: () => form },
  q,
  input,
  () => changes++,
  () => next++
);
buttons[1].click();
assert.equal(input.value, 'Com ajuda');
assert.equal(buttons[1].attrs['aria-checked'], 'true');
const key = (key, extra = {}) =>
  form.keydown({ key, target: { tagName: 'INPUT' }, preventDefault() {}, ...extra });
key('a');
assert.equal(input.value, 'Sim');
key('ArrowDown');
assert.equal(input.value, 'Com ajuda');
key('Enter');
assert.equal(next, 1);
key('Enter', { shiftKey: true });
assert.equal(next, 1);
key('Enter', { isComposing: true });
assert.equal(next, 1);
key('Enter', { target: { tagName: 'BUTTON' } });
assert.equal(next, 1);
assert(changes === 3);
assert(
  formAnswerHTML(q, 'Com ajuda', { id: 'answer', title: 'title', hint: 'hint' }).includes(
    'aria-checked="true"'
  )
);
assert(
  !formAnswerHTML({ type: 'textarea' }, '<script>', {
    id: 'answer',
    title: 'title',
    hint: 'hint',
  }).includes('<script>')
);
console.log('Cartões de escolha, atalhos, Enter, composição e escape HTML: OK');
