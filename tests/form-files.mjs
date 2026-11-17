import assert from 'node:assert/strict';
import {
  attachmentError,
  attachmentText,
  attachmentPreviewHTML,
  upgradeLogoUpload,
  MAX_FORM_FILE_BYTES,
  safeSvg,
} from '../js/form-files.js';
import { fieldError, answerError, answerText, intakeProgress } from '../js/intake-data.js';
import { perguntasNicho } from '../js/onboarding-schema.js';
import { groupedAnswerHTML, readFormAnswer } from '../js/form-grouped.js';
import { formAnswerHTML } from '../js/form-experience.js';

const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aipkAAAAASUVORK5CYII=';
const logo = {
  name: 'logo.png',
  type: 'image/png',
  size: Buffer.from(png, 'base64').length,
  dataUrl: 'data:image/png;base64,' + png,
};
assert.equal(attachmentError(logo), '');
assert.equal(fieldError({ type: 'file', required: true }, logo), '');
assert(attachmentText(logo).includes('logo.png'));
assert(attachmentPreviewHTML(logo).includes('download="logo.png"'));
assert(attachmentError({ ...logo, type: 'text/html' }));
assert(attachmentError({ ...logo, size: MAX_FORM_FILE_BYTES + 1 }));
assert(attachmentError({ ...logo, dataUrl: 'javascript:alert(1)' }));
assert(attachmentError({ ...logo, size: logo.size + 1 }));
assert.equal(attachmentError('', false), '');
assert(attachmentError('', true));
assert(safeSvg('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h2"/></svg>'));
for (const svg of [
  '<svg><script>alert(1)</script></svg>',
  '<svg onload="bad()"></svg>',
  '<svg><image href="https://example.test/tracker"/></svg>',
  '<!DOCTYPE svg><svg/>',
  '<svg><style>@import url(https://example.test)</style></svg>',
])
  assert(!safeSvg(svg));
const q = perguntasNicho('geral').find((q) => q.id === 'cadastro_canais');
assert(q.fields.some((f) => f.type === 'file' && f.id === 'logo'));
const answers = { logo, materiais: 'https://example.test/materiais' };
assert.equal(answerError(q, answers), '');
assert(answerText(q, answers).includes('logo.png'));
assert(!answerText(q, answers).includes('base64'));
assert.equal(intakeProgress({ perguntas: [q], respostas: { [q.id]: answers } }).percent, 100);
const markup = groupedAnswerHTML(q, answers, { id: 'answer', title: 't', hint: 'h' });
assert(markup.includes('type="file"'));
assert(markup.includes('Trocar arquivo'));
assert(markup.includes('Remover arquivo'));
assert(
  !attachmentPreviewHTML({ ...logo, name: '"><script>alert(1)</script>' }).includes('<script>'),
);
const single = { id: 'upload', type: 'file', label: 'Seu logo', required: false };
assert.equal(readFormAnswer(single, { value: '""' }), '');
assert.equal(answerError(single, ''), '');
assert.equal(readFormAnswer(single, { value: JSON.stringify(logo) }).name, 'logo.png');
assert(formAnswerHTML(single, logo, { id: 'file', title: 't', hint: 'h' }).includes('type="file"'));
const legacy = [
  {
    id: 'cadastro_canais',
    type: 'group',
    fields: [
      { id: 'materiais', type: 'text', label: 'Link de logotipo, fotos ou identidade visual' },
    ],
  },
];
assert(upgradeLogoUpload(legacy));
assert(!upgradeLogoUpload(legacy));
assert.equal(legacy[0].fields.length, 2);
assert.equal(legacy[0].fields[1].id, 'materiais');
assert.equal(answers.materiais, 'https://example.test/materiais');
const custom = [
  {
    id: 'cadastro_canais',
    type: 'group',
    fields: [{ id: 'materiais', type: 'text', label: 'Meu campo personalizado' }],
  },
];
assert(!upgradeLogoUpload(custom));
console.log(
  'Upload do logo: tipos, tamanho, prévia, remoção, progresso, relatório sem base64 e preservação de links: OK',
);
