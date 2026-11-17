import assert from 'node:assert/strict';
import { intakeStep, intakeWizardHTML, bindIntakeWizard } from '../js/onboarding-intake.js';
const entry = {
  perguntas: [
    { id: 'nome', label: 'Como se chama?', type: 'textarea', required: true },
    { id: 'video', label: 'Vai gravar?', type: 'select', options: ['Sim', 'Com ajuda'] },
    {
      id: 'apoio',
      label: 'Qual apoio?',
      type: 'textarea',
      when: { id: 'video', equals: 'Com ajuda' },
    },
  ],
  respostas: {},
};
// Pequeno DOM simulado para validar a navegação e a persistência sem usar dados reais.
class Element {
  handlers = {};
  value = '';
  attrs = {};
  textContent = '';
  addEventListener(type, fn) {
    this.handlers[type] = fn;
  }
  focus() {}
  setAttribute(k, v) {
    this.attrs[k] = v;
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  fire(type) {
    this.handlers[type]?.({ preventDefault() {} });
  }
}
class Root {
  set innerHTML(html) {
    this.html = html;
    this.elements = {};
    for (const match of html.matchAll(/id="([^"]+)"/g))
      this.elements['#' + match[1]] = new Element();
    const answer = this.elements['#intake-step-answer'];
    if (answer) {
      const step = intakeStep(entry);
      answer.value = entry.respostas[step.question.id] || '';
    }
  }
  querySelector(selector) {
    if (selector.includes(','))
      return (
        this.querySelector(selector.split(',')[0]) ||
        this.querySelector(selector.split(',')[1].trim())
      );
    return this.elements[selector] || null;
  }
}
const root = new Root();
root.innerHTML = intakeWizardHTML(entry);
let saves = 0;
bindIntakeWizard(
  {
    querySelector() {
      return root;
    },
  },
  entry,
  () => saves++
);
root.querySelector('#intake-step-form').fire('submit');
assert.equal(intakeStep(entry).index, 0);
assert(root.querySelector('#intake-step-error').textContent.includes('Responda'));
let answer = root.querySelector('#intake-step-answer');
answer.value = 'Cliente teste';
answer.fire('input');
root.querySelector('#intake-step-form').fire('submit');
assert.equal(intakeStep(entry).question.id, 'video');
assert(root.html.includes('role="radiogroup"'));
assert(root.html.includes('data-choice="0"'));
root.querySelector('#intake-previous').fire('click');
assert.equal(root.querySelector('#intake-step-answer').value, 'Cliente teste');
root.querySelector('#intake-step-form').fire('submit');
answer = root.querySelector('#intake-step-answer');
answer.value = 'Com ajuda';
answer.fire('input');
root.querySelector('#intake-step-form').fire('submit');
assert.equal(intakeStep(entry).question.id, 'apoio');
root.querySelector('#intake-previous').fire('click');
answer = root.querySelector('#intake-step-answer');
answer.value = 'Sim';
answer.fire('input');
root.querySelector('#intake-step-form').fire('submit');
assert(intakeStep(entry).completed);
assert.equal(intakeStep(entry).questions.length, 2);
assert(root.html.includes('Revisar respostas'));
root.querySelector('#intake-review').fire('click');
assert.equal(intakeStep(entry).question.id, 'nome');
assert.equal(root.querySelector('#intake-step-answer').value, 'Cliente teste');
assert(saves > 0);
entry.perguntas = [];
assert(intakeWizardHTML(entry).includes('adicione perguntas'));
console.log(
  'Obrigatórias, avanço, retorno, preservação de respostas, condições, conclusão e revisão: OK'
);
