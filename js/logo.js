// Logo oficial Fizgo Digital em SVG (vetores de js/logo-paths.js). Se houver logo enviado
// nas Configurações, ele é usado no lugar.
import { store } from './store.js';
import { LOGO } from './logo-paths.js';
import { esc } from './util.js';
import { areaLogo, companyName, areaTheme } from './branding.js';

export const BRAND = {
  teal: '#233C42',
  teal2: '#2C4B52',
  teal3: '#1A2E33',
  green: '#00F07A',
  greenDark: '#00B85C',
};

// layout: 'horizontal' (símbolo + FizgoDigital), 'vertical' (símbolo sobre o nome),
// 'lado' (símbolo + Fizgo/Digital empilhados), 'fizgo' (palavra Fizgo) ou 'simbolo'
export function logoSVG({
  cor = '#FFFFFF',
  verde = BRAND.green,
  altura = 56,
  layout = 'horizontal',
  cls = '',
} = {}) {
  const L = LOGO[layout] || LOGO.horizontal;
  const w = Math.round((altura * L.w) / L.h);
  const paths = L.p
    .map(
      (p) =>
        `<path d="${p.d}" fill="${p.t === 'accent' ? verde : cor}"${p.r === 'evenodd' ? ' fill-rule="evenodd"' : ''}/>`,
    )
    .join('');
  return `<svg class="fz-logo ${cls}" width="${w}" height="${altura}" viewBox="0 0 ${L.w} ${L.h}" xmlns="http://www.w3.org/2000/svg" aria-label="Fizgo Digital" role="img">${paths}</svg>`;
}

// Logo para fundo escuro (versão branca) ou claro (versão teal)
export function documentLogo(
  settings = {},
  { area = 'app', variant = 'claro', altura = 56, layout = 'horizontal', cor, verde } = {},
) {
  const name = companyName(settings),
    custom = areaLogo(settings, area, variant),
    theme = areaTheme(settings, area);
  const ink = cor || (variant === 'claro' ? '#FFFFFF' : theme.principal || BRAND.teal);
  if (custom)
    return `<img class="fz-logo" src="${esc(custom)}" style="height:${altura}px;width:auto;max-width:260px;object-fit:contain" alt="${esc(name)}">`;
  if (/fizgo/i.test(name))
    return logoSVG({ cor: ink, verde: verde || theme.cor || BRAND.green, altura, layout });
  return `<span class="fz-logo brand-wordmark" style="font-size:${Math.max(12, Math.round(altura * 0.45))}px;color:${ink};line-height:1.1;max-width:260px;font-weight:800">${esc(name)}</span>`;
}
export function brandLogo(variant = 'claro', altura = 56, layout = 'horizontal', area = 'app') {
  return documentLogo(store.state?.settings || {}, { variant, altura, layout, area });
}
