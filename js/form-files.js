import { esc, fileToDataURL } from './util.js';

export const MAX_FORM_FILE_BYTES = 1572864;
export const FORM_FILE_ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml,application/pdf';
const TYPES = FORM_FILE_ACCEPT.split(',');
const EXTENSIONS = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'image/svg+xml': ['.svg'],
  'application/pdf': ['.pdf'],
};
const SVG_TAGS = new Set(
  'svg g path rect circle ellipse line polyline polygon defs linearGradient radialGradient stop clipPath mask title desc text tspan style symbol use pattern filter feGaussianBlur feOffset feBlend feColorMatrix feComposite feFlood feMerge feMergeNode feDropShadow'
    .toLowerCase()
    .split(' '),
);
export function safeSvg(source) {
  if (/<!DOCTYPE|<!ENTITY|\bon[a-z]+\s*=|javascript\s*:|@import/i.test(source)) return false;
  for (const match of source.matchAll(/<\s*\/?\s*([\w:.-]+)/g))
    if (!SVG_TAGS.has(match[1].split(':').at(-1).toLowerCase())) return false;
  for (const match of source.matchAll(/\b(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi))
    if (!match[1].startsWith('#')) return false;
  for (const match of source.matchAll(/url\(\s*["']?([^\s)'";]+)["']?\s*\)/gi))
    if (!match[1].startsWith('#')) return false;
  if (typeof DOMParser !== 'undefined') {
    try {
      if (new DOMParser().parseFromString(source, 'image/svg+xml').querySelector('parsererror'))
        return false;
    } catch {
      return false;
    }
  }
  return /<\s*(?:svg:)?svg\b/i.test(source);
}
function fileData(value) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    typeof value.dataUrl !== 'string' ||
    value.dataUrl.length > 2100000
  )
    return null;
  const match = /^data:([^;,]+);base64,/.exec(value.dataUrl);
  if (!match || !TYPES.includes(match[1])) return null;
  const base64 = value.dataUrl.slice(match[0].length);
  if (!base64 || base64.length % 4 || /[^a-z\d+/=]/i.test(base64) || !/^[^=]*={0,2}$/.test(base64))
    return null;
  return {
    type: match[1],
    base64,
    size: (base64.length / 4) * 3 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0),
  };
}
export function attachmentError(value, required = false) {
  if (!value || (typeof value === 'string' && !value.trim()))
    return required ? 'Envie o arquivo solicitado.' : '';
  const data = fileData(value);
  if (
    !data ||
    value.type !== data.type ||
    !Number.isSafeInteger(value.size) ||
    value.size !== data.size ||
    !value.name ||
    typeof value.name !== 'string' ||
    value.name.length > 180 ||
    !EXTENSIONS[data.type].some((ext) => value.name.toLowerCase().endsWith(ext))
  )
    return 'Arquivo inválido. Escolha o arquivo novamente.';
  if (!data.size || data.size > MAX_FORM_FILE_BYTES) return 'Use um arquivo de até 1,5 MB.';
  let header;
  try {
    header = atob(data.base64.slice(0, 32));
  } catch {
    return 'Arquivo inválido.';
  }
  const valid =
    data.type === 'image/png'
      ? header.startsWith('\x89PNG\r\n\x1a\n')
      : data.type === 'image/jpeg'
        ? header.startsWith('\xff\xd8\xff')
        : data.type === 'image/webp'
          ? header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP'
          : data.type === 'application/pdf'
            ? header.startsWith('%PDF-')
            : safeSvg(atob(data.base64));
  return valid
    ? ''
    : 'O conteúdo não corresponde ao formato informado. Para SVG, use uma arte sem scripts ou recursos externos.';
}
export async function readAttachment(file) {
  if (file.size > MAX_FORM_FILE_BYTES) throw Error('Use um arquivo de até 1,5 MB.');
  const byExt = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    pdf: 'application/pdf',
  };
  const type = file.type || byExt[file.name.split('.').at(-1).toLowerCase()];
  if (!TYPES.includes(type)) throw Error('Use PNG, JPG, WebP, SVG ou PDF.');
  const dataUrl = (await fileToDataURL(file)).replace(
    /^data:[^;,]*;base64,/,
    `data:${type};base64,`,
  );
  let name = file.name
    .replace(/[\u0000-\u001f]/g, '')
    .split(/[\\/]/)
    .at(-1)
    .slice(0, 170);
  if (!EXTENSIONS[type].some((ext) => name.toLowerCase().endsWith(ext)))
    name += EXTENSIONS[type][0];
  const result = { name, type, size: file.size, dataUrl };
  const error = attachmentError(result);
  if (error) throw Error(error);
  return result;
}
export const attachmentText = (value) =>
  value && typeof value === 'object' && !attachmentError(value)
    ? `${value.name} (${Math.max(1, Math.round(value.size / 1024))} KB)`
    : '';
export function attachmentPreviewHTML(value) {
  if (!attachmentText(value)) return '';
  return `<div class="ff-upload-preview">${value.type.startsWith('image/') ? `<img src="${esc(value.dataUrl)}" alt="Prévia do logotipo enviado">` : '<span class="ff-upload-pdf" aria-hidden="true">PDF</span>'}<div><b>${esc(value.name)}</b><small>${Math.max(1, Math.round(value.size / 1024))} KB · arquivo anexado</small><a href="${esc(value.dataUrl)}" download="${esc(value.name)}">Baixar arquivo</a></div></div>`;
}
export function fileControlHTML(value, attrs = '') {
  return `<div class="ff-upload">${attachmentPreviewHTML(value)}<label class="ff-upload-select"><span>${attachmentText(value) ? 'Trocar arquivo' : 'Escolher arquivo do dispositivo'}</span><input type="file" accept="${FORM_FILE_ACCEPT}" ${attrs}></label><small class="ff-upload-help">PNG, JPG, WebP, SVG ou PDF · até 1,5 MB.</small>${attachmentText(value) ? '<button type="button" class="ff-upload-remove">Remover arquivo</button>' : ''}<p class="ff-upload-error" role="alert"></p><span class="ff-upload-status" role="status"></span></div>`;
}
export function bindFileControl(el, onChange) {
  const box = el.closest('.ff-upload');
  el.onchange = async () => {
    const file = el.files?.[0];
    if (!file) return;
    const submit = el.closest('form')?.querySelector('button[type="submit"]'),
      wasDisabled = submit?.disabled;
    el.disabled = true;
    if (submit) submit.disabled = true;
    box.querySelector('.ff-upload-error').textContent = '';
    box.querySelector('.ff-upload-status').textContent = 'Preparando arquivo…';
    try {
      const value = await readAttachment(file);
      if (el.isConnected) onChange(value);
    } catch (error) {
      box.querySelector('.ff-upload-error').textContent = error.message;
    } finally {
      el.disabled = false;
      el.value = '';
      box.querySelector('.ff-upload-status').textContent = '';
      if (submit) submit.disabled = wasDisabled;
    }
  };
  box.querySelector('.ff-upload-remove')?.addEventListener('click', () => onChange(''));
}
export function questionAttachmentsHTML(q, value) {
  if (q.type === 'file') return attachmentPreviewHTML(value);
  if (!['group', 'repeat'].includes(q.type) || !value || typeof value !== 'object') return '';
  const rows = q.type === 'repeat' ? value.items || [] : [value];
  return rows
    .flatMap((row) =>
      (q.fields || [])
        .filter((f) => f.type === 'file')
        .map((f) => attachmentPreviewHTML(row[f.id])),
    )
    .join('');
}
export function upgradeLogoUpload(questions) {
  const q = questions?.find((q) => q.id === 'cadastro_canais' && q.type === 'group');
  const legacy = q?.fields?.find(
    (f) => f.id === 'materiais' && f.label === 'Link de logotipo, fotos ou identidade visual',
  );
  if (!legacy || q.fields.length >= 20 || q.fields.some((f) => f.id === 'logo')) return false;
  const at = q.fields.indexOf(legacy);
  q.fields.splice(at, 0, {
    id: 'logo',
    label: 'Envie o logotipo da sua empresa',
    type: 'file',
    required: false,
  });
  legacy.label = 'Link de outros materiais (opcional)';
  return true;
}
