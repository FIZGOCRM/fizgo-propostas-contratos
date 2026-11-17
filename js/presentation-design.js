import { esc, fileToDataURL } from './util.js';
import { toast } from './ui.js';

export function presentationImage(record) {
  if (record.semImagemCapa || record.estiloCapa !== 'personalizada') return '';
  if (/^data:image\/(png|jpeg|webp);base64,/.test(record.capaImagem || ''))
    return record.capaImagem;
  return '';
}
export function abstractGraphicHTML(style = 'pulsar') {
  let drawing;
  if (style === 'orbita') {
    drawing = `<g transform="translate(300 210) rotate(-28)" fill="none" stroke="currentColor">${Array.from({ length: 17 }, (_, i) => `<ellipse rx="${48 + i * 10}" ry="${180 - i * 6}" stroke-width="${i === 16 ? 2.5 : 1.2}" opacity="${0.35 + i * 0.035}"/>`).join('')}<circle r="34" fill="currentColor" stroke="none"/></g>`;
  } else if (style === 'fluxo') {
    drawing = `<g fill="none" stroke="currentColor" stroke-width="30"><path d="M65 338V150h143v188h143V83h143v255"/><path d="m429 142 65-65 65 65" stroke-width="18"/></g><g fill="currentColor"><circle cx="65" cy="338" r="26"/><circle cx="208" cy="150" r="26"/><circle cx="351" cy="338" r="26"/></g>`;
  } else {
    drawing = `<g transform="translate(340 210) rotate(15)" fill="currentColor">${Array.from({ length: 12 }, (_, i) => `<rect x="-30" y="-185" width="60" height="155" rx="4" transform="rotate(${i * 30})"/>`).join('')}<circle r="53"/></g><g fill="none" stroke="currentColor" opacity=".3"><circle cx="340" cy="210" r="220"/><path d="M20 210h540M340 10v400"/></g>`;
  }
  return `<svg class="abstract-graphic" viewBox="0 0 600 420" role="img" aria-label="Ilustração abstrata de estratégia e crescimento">${drawing}</svg>`;
}
export function presentationArtworkHTML(record, className = '') {
  if (record.semImagemCapa) return '';
  const source = presentationImage(record);
  return `<figure class="editorial-art ${source ? 'has-custom-image' : 'is-abstract'} ${esc(className)}">${source ? `<img src="${esc(source)}" alt="Arte de capa personalizada" loading="eager">` : abstractGraphicHTML(record.estiloCapa)}<figcaption>${source ? 'Identidade do projeto' : 'ESTRATÉGIA / CONTEÚDO / CONVERSÃO'}</figcaption></figure>`;
}
export const coverSettingsHTML = (record) =>
  `<div class="cover-settings"><span class="small">Direção visual da capa</span><select data-cover-style aria-label="Estilo da arte de capa">${[['pulsar', 'Pulsar geométrico'], ['orbita', 'Órbitas e conexões'], ['fluxo', 'Fluxo e direção'], ...(record.capaImagem ? [['personalizada', 'Arquivo próprio']] : [])].map(([id, name]) => `<option value="${id}" ${(record.estiloCapa || 'pulsar') === id ? 'selected' : ''}>${name}</option>`).join('')}</select><label class="btn btn-sm">Enviar arte própria<input type="file" data-cover-file accept="image/png,image/jpeg,image/webp" hidden></label><button type="button" class="btn btn-sm" data-cover-reset>Usar arte abstrata</button><label class="small"><input type="checkbox" data-cover-hide ${record.semImagemCapa ? 'checked' : ''}> Capa só com texto</label></div>`;

export function bindCoverSettings(host, record, save, rerender) {
  host.querySelector('[data-cover-file]')?.addEventListener('change', async (event) => {
    const f = event.target.files[0];
    if (!f) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 4 * 1024 * 1024)
      return toast('Use PNG, JPEG ou WebP de até 4 MB.', 'warn');
    try {
      record.capaImagem = await fileToDataURL(f);
      record.estiloCapa = 'personalizada';
      record.semImagemCapa = false;
      save();
      rerender();
    } catch {
      toast('Não foi possível ler essa imagem.', 'err');
    }
  });
  host.querySelector('[data-cover-reset]')?.addEventListener('click', () => {
    record.estiloCapa = 'pulsar';
    record.semImagemCapa = false;
    save();
    rerender();
  });
  host.querySelector('[data-cover-hide]')?.addEventListener('change', (event) => {
    record.semImagemCapa = event.target.checked;
    save();
    rerender();
  });
  host.querySelector('[data-cover-style]')?.addEventListener('change', (event) => {
    record.estiloCapa = event.target.value;
    record.semImagemCapa = false;
    save();
    rerender();
  });
}
