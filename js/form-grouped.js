import { esc } from './util.js';
import { answerObject } from './intake-data.js';
import { fileControlHTML, bindFileControl } from './form-files.js';

function rowHTML(q, row, index, id) {
  const item = q.itemLabel || (/propriet|sóci/i.test(q.label) ? 'Proprietário' : 'Item');
  return `<div class="ff-owner" data-owner-row="${index}">${q.type === 'repeat' ? `<div class="ff-owner-head"><strong>${esc(item)} ${index + 1}</strong>${index > 0 ? `<button type="button" data-owner-remove="${index}" class="ff-owner-remove">Remover</button>` : ''}</div>` : ''}<div class="ff-field-grid">${q.fields
    .map((f) => {
      const inputId = id + '-' + index + '-' + f.id;
      if (f.type === 'file')
        return `<div class="ff-field ff-file-field"><span>${esc(f.label)}${f.required ? ' *' : ''}</span>${fileControlHTML(row[f.id], `id="${inputId}" data-group-field="${esc(f.id)}" data-row="${index}" aria-label="${esc(f.label)}"`)}</div>`;
      return `<label class="ff-field" for="${inputId}"><span>${esc(f.label)}${f.required ? ' <b aria-label="obrigatório">*</b>' : ''}</span><input id="${inputId}" type="${['email', 'tel', 'date'].includes(f.type) ? f.type : 'text'}" data-group-field="${esc(f.id)}" data-row="${index}" value="${esc(row[f.id] || '')}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''} maxlength="${f.type === 'cnpj' ? 18 : 500}" autocomplete="off"></label>`;
    })
    .join('')}</div></div>`;
}
export function groupedAnswerHTML(q, value, { id, title, hint }) {
  const data = answerObject(value),
    rows = q.type === 'repeat' ? (data.items?.length ? data.items : [{}]) : [data];
  return `<input type="hidden" id="${id}" value="${esc(JSON.stringify(data))}"><div class="ff-fields" role="group" aria-labelledby="${title}" aria-describedby="${hint}"><div class="ff-owner-list">${rows.map((r, i) => rowHTML(q, r, i, id)).join('')}</div>${q.type === 'repeat' ? `<button type="button" class="ff-owner-add" id="ff-owner-add">${esc(q.addLabel || (/propriet|sóci/i.test(q.label) ? '+ Adicionar outro proprietário' : '+ Adicionar outro item'))}</button>` : ''}</div>`;
}
export function bindGroupedAnswer(root, q, input, changed) {
  const wrapper = root.querySelector('.ff-fields');
  let data = answerObject(input.value),
    rows = q.type === 'repeat' ? (data.items?.length ? data.items : [{}]) : [data];
  const save = () => {
    input.value = JSON.stringify(q.type === 'repeat' ? { items: rows } : rows[0]);
    changed();
  };
  function bind() {
    wrapper.querySelectorAll('[data-group-field]').forEach((el) =>
      el.type === 'file'
        ? bindFileControl(el, (value) => {
            const row = rows[Number(el.dataset.row)];
            if (!row) return;
            row[el.dataset.groupField] = value;
            save();
            paint();
          })
        : el.addEventListener('input', () => {
            rows[Number(el.dataset.row)][el.dataset.groupField] = el.value;
            save();
          }),
    );
    wrapper.querySelectorAll('[data-owner-remove]').forEach(
      (el) =>
        (el.onclick = () => {
          rows.splice(Number(el.dataset.ownerRemove), 1);
          save();
          paint();
        }),
    );
  }
  function paint() {
    wrapper.querySelector('.ff-owner-list').innerHTML = rows
      .map((r, i) => rowHTML(q, r, i, input.id))
      .join('');
    const add = wrapper.querySelector('#ff-owner-add');
    if (add) add.disabled = rows.length >= 10;
    bind();
  }
  wrapper.querySelector('#ff-owner-add')?.addEventListener('click', () => {
    if (rows.length >= 10) return;
    rows.push({});
    save();
    paint();
    wrapper.querySelector(`[data-row="${rows.length - 1}"][data-group-field]`)?.focus();
  });
  bind();
}
export function readFormAnswer(q, input) {
  if (q.type === 'file') {
    try {
      return JSON.parse(input.value) || '';
    } catch {
      return '';
    }
  }
  return ['group', 'repeat'].includes(q.type) ? answerObject(input.value) : input.value;
}
