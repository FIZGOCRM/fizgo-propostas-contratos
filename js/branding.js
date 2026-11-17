import { esc } from './util.js';
import { DEFAULT_SETTINGS } from './defaults.js';
import { fillDefaults, validateState } from './data-validation.js';

export const BRAND_AREAS = [
  ['app', 'Sistema'],
  ['contratos', 'Contratos'],
  ['propostas', 'Propostas'],
  ['apresentacoes', 'Apresentações e relatórios'],
  ['formularios', 'Formulários'],
  ['recibos', 'Recibos'],
];
export const BRAND_FONTS = ['Nunito', 'Plus Jakarta Sans', 'Poppins', 'Arial'];
export const BRAND_NAV = [
  ['painel', 'Painel'],
  ['propostas', 'Propostas'],
  ['contratos', 'Contratos'],
  ['recibos', 'Recibos'],
  ['entrada', 'Entrada de clientes'],
  ['onboarding', 'Onboarding & CS'],
  ['clientes', 'Clientes'],
  ['colaboradores', 'Colaboradores & PJ'],
  ['catalogo', 'Serviços & planos'],
  ['extras', 'Tabela de extras'],
  ['portfolio', 'Portfólio'],
  ['calculadoras', 'Calculadoras'],
  ['emails', 'E-mails & automações'],
  ['config', 'Configurações'],
];
export const FORM_COPY = {
  tituloBoasVindas: 'Grandes ideias. Uma conversa de cada vez.',
  textoBoasVindas:
    'Vamos organizar os dados da empresa, os responsáveis e os contatos. Depois, no onboarding, refinamos juntos objetivos e estratégia.',
  botaoInicio: 'Vamos começar',
  tituloConclusao: 'O próximo passo começa com você.',
  textoConclusao:
    'Suas respostas chegaram à equipe {empresa}. Vamos revisar seu cadastro e combinar o onboarding.',
  rodape: '',
  aviso: '',
};
export const validColor = (v, fallback = '') => (/^#[a-f\d]{6}$/i.test(v || '') ? v : fallback);
export function contrastInk(color) {
  const hex = validColor(color, '#000000').slice(1),
    rgb = [0, 2, 4]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 > 0.179 ? '#101510' : '#FFFFFF';
}
export const safeLogoSource = (value) =>
  /^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[a-z\d+/=\s]+$/i.test(value || '') &&
  value.length <= 2100000
    ? value
    : '';
export const companyName = (settings) =>
  settings?.empresa?.nomeFantasia || settings?.empresa?.razaoSocial || 'Sua empresa';
export function initBranding(settings) {
  const b = (settings.personalizacao ||= {});
  b.logos ||= {};
  b.temas ||= {};
  b.navegacao ||= {};
  b.formulario ||= {};
  for (const [area] of BRAND_AREAS) {
    b.logos[area] ||= {};
    b.temas[area] ||= {};
  }
  return b;
}
export function areaTheme(settings, area = 'app') {
  const b = settings?.personalizacao || {},
    t = b.temas?.[area] || {};
  return {
    cor: validColor(t.cor, validColor(b.corDestaque)),
    principal: validColor(b.corPrincipal),
    fundo: validColor(t.fundo),
    fonte: BRAND_FONTS.includes(t.fonte) ? t.fonte : BRAND_FONTS.includes(b.fonte) ? b.fonte : '',
  };
}
export function areaLogo(settings, area = 'app', variant = 'claro') {
  const key = variant === 'claro' ? 'escuro' : 'claro',
    logos = settings?.personalizacao?.logos || {};
  const e = settings?.empresa || {};
  return (
    safeLogoSource(logos[area]?.[key]) ||
    safeLogoSource(logos.app?.[key]) ||
    safeLogoSource(e[variant === 'claro' ? 'logoParaFundoEscuro' : 'logoParaFundoClaro']) ||
    safeLogoSource(logos[area]?.[key === 'claro' ? 'escuro' : 'claro']) ||
    safeLogoSource(e[variant === 'claro' ? 'logoParaFundoClaro' : 'logoParaFundoEscuro'])
  );
}
export function documentStyle(settings, area) {
  const t = areaTheme(settings, area),
    styles = [];
  if (t.cor)
    styles.push(`--brand-document-accent:${t.cor}`, `--green:${t.cor}`, `--green-d:${t.cor}`);
  if (t.principal) styles.push(`--teal:${t.principal}`);
  if (t.fonte) styles.push(`--brand-document-font:'${t.fonte}',sans-serif`);
  return styles.join(';');
}
export function applyBranding(settings, doc = document) {
  const b = initBranding(settings),
    root = doc.documentElement;
  const primary = validColor(b.corPrincipal),
    accent = validColor(b.corDestaque);
  for (const [key, value] of Object.entries({
    '--teal': primary,
    '--teal2': primary,
    '--teal3': primary,
    '--green': accent,
    '--green-d': accent,
    '--brand-accent': accent,
    '--brand-primary': primary,
    '--brand-font': BRAND_FONTS.includes(b.fonte) ? `'${b.fonte}',sans-serif` : '',
  }))
    value ? root.style.setProperty(key, value) : root.style.removeProperty(key);
  root.dataset.customBrand = String(Boolean(primary || accent || b.fonte));
  accent
    ? root.style.setProperty('--accent-ink', contrastInk(accent))
    : root.style.removeProperty('--accent-ink');
  const presentation = areaTheme(settings, 'apresentacoes');
  for (const [key, value] of Object.entries({
    '--presentation-accent': presentation.cor,
    '--presentation-background': presentation.fundo,
    '--presentation-font': presentation.fonte ? `'${presentation.fonte}',sans-serif` : '',
  }))
    value ? root.style.setProperty(key, value) : root.style.removeProperty(key);
  doc.title = b.nomeAplicativo || `${companyName(settings)} · Gestão comercial`;
  const slogan = doc.querySelector('.side-slogan');
  if (slogan) slogan.textContent = settings.empresa?.slogan || '';
  const icon = doc.querySelector('link[rel="icon"]');
  if (icon) {
    const logo = areaLogo(settings, 'app', 'escuro');
    icon.href =
      logo ||
      (/fizgo/i.test(companyName(settings))
        ? 'assets/favicon.svg'
        : 'data:image/svg+xml,' +
          encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${primary || '#233C42'}"/><text x="32" y="43" fill="white" text-anchor="middle" font-size="36" font-family="Arial">${esc(companyName(settings).slice(0, 1).toUpperCase())}</text></svg>`,
          ));
  }
}
export function formBranding(settings) {
  const b = settings?.personalizacao || {},
    theme = areaTheme(settings, 'formularios'),
    name = companyName(settings);
  const copy = Object.fromEntries(
    Object.entries(FORM_COPY).map(([key, value]) => [
      key,
      String(b.formulario?.[key] || value).replaceAll('{empresa}', name),
    ]),
  );
  return {
    empresa: name,
    logo: areaLogo(settings, 'formularios', 'claro'),
    cor: theme.cor || '#ceff66',
    fundo: theme.fundo || '#0b1417',
    fonte: theme.fonte || 'Nunito',
    ...copy,
  };
}
export function formBrandHTML(brand = {}) {
  const name = brand.empresa || 'Equipe responsável',
    source = safeLogoSource(brand.logo);
  return source
    ? `<img class="ff-custom-logo" src="${esc(source)}" alt="${esc(name)}">`
    : `<span class="ff-brand">${esc(name)}</span>`;
}
export function applyFormBranding(brand = {}, doc = document) {
  doc.documentElement.style.setProperty('--form-accent', validColor(brand.cor, '#ceff66'));
  doc.documentElement.style.setProperty('--form-background', validColor(brand.fundo, '#0b1417'));
  doc.documentElement.style.setProperty(
    '--form-font',
    `'${BRAND_FONTS.includes(brand.fonte) ? brand.fonte : 'Nunito'}',sans-serif`,
  );
  doc.documentElement.style.setProperty('--form-accent-ink', contrastInk(brand.cor));
  doc.documentElement.style.setProperty('--form-ink', contrastInk(brand.fundo || '#0b1417'));
  doc.title = `${brand.empresa || 'Cadastro'} · Formulário de entrada`;
  const logo = safeLogoSource(brand.logo);
  if (logo) {
    let icon = doc.querySelector('link[rel="icon"]');
    if (!icon) {
      icon = doc.createElement('link');
      icon.rel = 'icon';
      doc.head.appendChild(icon);
    }
    icon.href = logo;
  }
}

const PROFILE_KEYS = [
  'empresa',
  'personalizacao',
  'proposta',
  'portfolio',
  'regras',
  'avisos',
  'mensagens',
  'onboarding',
  'onboardingEntrada',
  'modelosOnboarding',
  'nichosPersonalizados',
  'extras',
  'recibos',
];
export function brandingProfile(state) {
  return {
    formato: 'personalizacao-comercial',
    versao: 1,
    settings: Object.fromEntries(
      PROFILE_KEYS.filter((k) => state.settings[k] !== undefined).map((k) => [
        k,
        structuredClone(state.settings[k]),
      ]),
    ),
    catalogo: structuredClone(state.catalogo),
    modelos: structuredClone(state.modelos),
  };
}
export function neutralBrandingProfile(state) {
  const profile = brandingProfile(state);
  for (const key of Object.keys(profile.settings.empresa))
    profile.settings.empresa[key] = key.startsWith('logo') ? null : '';
  profile.settings.empresa.nomeFantasia = 'Sua empresa';
  profile.settings.personalizacao = {};
  profile.settings.onboardingEntrada = {};
  profile.settings.portfolio = {
    quemSomosTitulo: 'Conheça nossa empresa',
    quemSomos: 'Apresente aqui sua empresa, sua experiência e sua forma de trabalhar.',
    manifesto: '',
    numeros: [],
    selos: [],
    equipe: [],
    cases: [],
    depoimentos: [],
    logosClientes: [],
    pilares: [],
    diferenciais: { linhas: [], colunas: [] },
  };
  const replace = (v) =>
    typeof v === 'string'
      ? v.replace(/Fizgo Digital|FIZGO DIGITAL|FizGO|Fizgo|FIZGO/g, 'Sua empresa')
      : Array.isArray(v)
        ? v.map(replace)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([key, item]) => [key, replace(item)]))
          : v;
  return replace(profile);
}
export function parseBrandingProfile(text) {
  if (text.length > 15000000) throw Error('O perfil excede 15 MB.');
  const value = JSON.parse(text);
  if (
    value.formato !== 'personalizacao-comercial' ||
    value.versao !== 1 ||
    !value.settings?.empresa ||
    typeof value.settings.empresa !== 'object'
  )
    throw Error('Arquivo de personalização inválido.');
  const inspect = (v, depth = 0) => {
    if (depth > 30) throw Error('Estrutura inválida.');
    if (v && typeof v === 'object')
      for (const [key, item] of Object.entries(v)) {
        if (
          [
            '__proto__',
            'constructor',
            'prototype',
            'token',
            'secret',
            'answers',
            'respostas',
          ].includes(key)
        )
          throw Error('O perfil contém dados que não pertencem à personalização.');
        inspect(item, depth + 1);
      }
  };
  inspect(value);
  const settings = Object.fromEntries(
    PROFILE_KEYS.filter((k) => value.settings[k] !== undefined).map((k) => [k, value.settings[k]]),
  );
  for (const key of [
    'empresa',
    'personalizacao',
    'proposta',
    'portfolio',
    'regras',
    'mensagens',
    'onboarding',
    'onboardingEntrada',
    'modelosOnboarding',
    'extras',
    'recibos',
  ])
    if (
      settings[key] !== undefined &&
      (!settings[key] || typeof settings[key] !== 'object' || Array.isArray(settings[key]))
    )
      throw Error('Configuração inválida: ' + key);
  if (settings.avisos !== undefined && !Array.isArray(settings.avisos))
    throw Error('Avisos inválidos.');
  if (value.modelos !== undefined && !Array.isArray(value.modelos))
    throw Error('Modelos de contrato inválidos.');
  if (
    value.catalogo !== undefined &&
    (!value.catalogo ||
      !Array.isArray(value.catalogo.itens) ||
      !Array.isArray(value.catalogo.planos))
  )
    throw Error('Catálogo inválido.');
  return { ...value, settings };
}
export function applyBrandingProfile(state, profile) {
  const settings = structuredClone(state.settings);
  for (const [key, value] of Object.entries(profile.settings)) {
    const copy = structuredClone(value), defaults = DEFAULT_SETTINGS[key];
    settings[key] = defaults && typeof defaults === 'object' && !Array.isArray(defaults)
      ? fillDefaults(copy, defaults) : copy;
  }
  const catalogo = profile.catalogo ? fillDefaults(structuredClone(profile.catalogo), { escopos: [], segmentos: [], funcoes: [] }) : state.catalogo;
  const modelos = profile.modelos ? structuredClone(profile.modelos) : state.modelos;
  validateState({ modelos });
  if (!modelos.length) throw Error('Mantenha pelo menos um modelo de contrato.');
  Object.assign(state.settings, settings);
  state.catalogo = catalogo;
  state.modelos = modelos;
  initBranding(state.settings);
}
