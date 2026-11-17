import { esc, uid } from './util.js';
export const GROUP_FIELD_TYPES = [
  ['text', 'Texto'],
  ['email', 'E-mail'],
  ['tel', 'Telefone'],
  ['cnpj', 'CNPJ'],
  ['date', 'Data'],
  ['file', 'Arquivo (logo)'],
];
export function groupedFieldSettingsHTML(q, index) {
  if (!['group', 'repeat'].includes(q.type)) return '';
  return `<div class="builder-subfields"><p class="small"><b>${q.type === 'repeat' ? 'Grupo repetível' : 'Campos agrupados'}</b> · Personalize os campos sem alterar seus identificadores.</p>${(q.fields || []).map((f, i) => `<div class="builder-subfield"><label><span>Nome do campo</span><input class="in" data-subfield="${index}" data-field-index="${i}" data-field-key="label" value="${esc(f.label)}"></label><label><span>Tipo</span><select class="in" data-subfield="${index}" data-field-index="${i}" data-field-key="type">${GROUP_FIELD_TYPES.map(([value, label]) => `<option value="${value}" ${f.type === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label><label><input type="checkbox" data-subfield="${index}" data-field-index="${i}" data-field-key="required" ${f.required ? 'checked' : ''}> Obrigatório</label><button class="btn btn-sm" data-remove-subfield="${index}" data-field-index="${i}" ${(q.fields || []).length <= 1 ? 'disabled' : ''}>Remover campo</button></div>`).join('')}<button class="btn btn-sm" data-add-subfield="${index}">+ Campo neste grupo</button></div>`;
}
export function bindFormBuilder(host, entry, save, rerender) {
  host.querySelectorAll('[data-subfield]').forEach((el) =>
    el.addEventListener(
      el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input',
      () => {
        const f = entry.perguntas[el.dataset.subfield]?.fields?.[el.dataset.fieldIndex];
        if (!f) return;
        f[el.dataset.fieldKey] = el.type === 'checkbox' ? el.checked : el.value;
        save();
      },
    ),
  );
  host.querySelectorAll('[data-question-description]').forEach(
    (el) =>
      (el.oninput = () => {
        entry.perguntas[el.dataset.questionDescription].description = el.value;
        save();
      }),
  );
  const action = (selector, fn) =>
    host.querySelectorAll(selector).forEach(
      (el) =>
        (el.onclick = () => {
          fn(el);
          save();
          rerender();
        }),
    );
  action('[data-add-subfield]', (el) => {
    const q = entry.perguntas[el.dataset.addSubfield];
    if (q.fields.length < 16)
      q.fields.push({ id: uid('campo'), label: 'Novo campo', type: 'text', required: false });
  });
  action('[data-remove-subfield]', (el) => {
    const q = entry.perguntas[el.dataset.removeSubfield];
    if (q.fields.length > 1) q.fields.splice(Number(el.dataset.fieldIndex), 1);
  });
  action('[data-move-question]', (el) => {
    const i = Number(el.dataset.moveQuestion),
      j = i + Number(el.dataset.direction);
    if (j >= 0 && j < entry.perguntas.length)
      [entry.perguntas[i], entry.perguntas[j]] = [entry.perguntas[j], entry.perguntas[i]];
  });
  action('[data-add-question-group]', (el) => {
    if (entry.perguntas.length >= 60) return;
    entry.perguntas.push({
      id: uid('grupo'),
      label:
        el.dataset.addQuestionGroup === 'repeat'
          ? 'Novo grupo repetível'
          : 'Novo grupo de informações',
      type: el.dataset.addQuestionGroup,
      required: false,
      group: 'Seu projeto',
      fields: [{ id: uid('campo'), label: 'Nome', type: 'text', required: true }],
    });
  });
}
