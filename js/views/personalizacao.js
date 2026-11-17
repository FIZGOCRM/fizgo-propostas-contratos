import { store } from '../store.js';
import { esc, fileToDataURL, download, today, toast } from '../util.js';
import { bind, confirmDialog } from '../ui.js';
import { documentLogo } from '../logo.js';
import {
  BRAND_AREAS,
  BRAND_FONTS,
  BRAND_NAV,
  FORM_COPY,
  initBranding,
  brandingProfile,
  neutralBrandingProfile,
  parseBrandingProfile,
  applyBrandingProfile,
  safeLogoSource,
} from '../branding.js';

export function renderPersonalization(root, settings, changed) {
  const b = initBranding(settings);
  const field = (label, path, type = 'text', placeholder = '') =>
    `<label class="field"><span>${esc(label)}</span><input class="in" type="${type}" data-bind="${path}" placeholder="${esc(placeholder)}"></label>`;
  const font = (path) =>
    `<label class="field"><span>Fonte</span><select class="in" data-bind="${path}"><option value="">Usar padrão</option>${BRAND_FONTS.map((name) => `<option>${name}</option>`).join('')}</select></label>`;
  const logoCard = (area, label) =>
    `<article class="brand-area-card"><h3>${esc(label)}</h3><div class="brand-logo-pair">${[
      ['escuro', 'Fundo escuro', 'claro'],
      ['claro', 'Fundo claro', 'escuro'],
    ]
      .map(
        ([key, title, variant]) =>
          `<div><span>${title}</span><div class="brand-logo-preview ${key === 'escuro' ? 'dark' : ''}">${documentLogo(settings, { area, variant, altura: 38 })}</div><label class="btn btn-sm">Enviar logo<input hidden type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-area-logo="${area}" data-logo-variant="${key}"></label>${b.logos[area][key] ? `<button class="btn btn-sm" data-brand-logo-remove="${area}" data-logo-variant="${key}">Herdar logo geral</button>` : ''}</div>`,
      )
      .join(
        '',
      )}</div><p class="small muted">Sem arquivo próprio, usa o logo geral. PNG, JPEG, WebP ou SVG de até 500 KB.</p>${area === 'app' ? '' : `<div class="brand-theme-fields">${field('Cor de destaque', `temas.${area}.cor`, 'text', '#3366FF')}${area === 'apresentacoes' || area === 'formularios' ? field('Cor de fundo', `temas.${area}.fundo`, 'text', '#111827') : ''}${font(`temas.${area}.fonte`)}</div>`}</article>`;
  root.innerHTML = `<div class="brand-intro card"><div><span class="brand-eyebrow">SUA MARCA · SEUS MODELOS</span><h2>Personalização da empresa</h2><p>Defina a identidade geral e ajuste cada área. A estrutura atual da proposta permanece como padrão.</p></div><div class="brand-profile-actions"><button class="btn" id="brand-export">Exportar personalização</button><label class="btn">Importar personalização<input type="file" accept="application/json" id="brand-import" hidden></label><button class="btn" id="brand-neutral">Exportar modelo para outra empresa</button></div></div>
  <div class="card" id="brand-general"><div class="card-h"><h3>Identidade do sistema</h3></div><div class="brand-grid">${field('Nome do sistema', 'nomeAplicativo', 'text', settings.empresa.nomeFantasia)}${field('Cor principal', 'corPrincipal', 'text', '#233C42')}${field('Cor de destaque', 'corDestaque', 'text', '#00F07A')}${font('fonte')}</div><p class="small muted">As cores usam o formato hexadecimal, como #3366FF. Os dados e o logo geral da empresa ficam em Agência & logo.</p><p class="small muted">A personalização vale para esta base de dados. Contas de acesso e bases isoladas para várias empresas ainda não são gerenciadas por este painel.</p></div>
  <div class="brand-area-grid">${BRAND_AREAS.map(([area, label]) => logoCard(area, label)).join('')}</div>
  <div class="card" id="brand-form-copy"><div class="card-h"><h3>Formulário público: textos e identidade</h3></div><p class="small muted">Os links novos recebem uma cópia destes textos e da marca. Links anteriores preservam a versão enviada. Use {empresa} nos textos.</p><div class="brand-grid">${Object.entries(
    {
      tituloBoasVindas: 'Título de abertura',
      textoBoasVindas: 'Mensagem de abertura',
      botaoInicio: 'Texto do botão inicial',
      tituloConclusao: 'Título de conclusão',
      textoConclusao: 'Mensagem após o envio',
      rodape: 'Assinatura no rodapé',
      aviso: 'Finalidade e contato de privacidade padrão',
    },
  )
    .map(
      ([key, label]) =>
        `<label class="field"><span>${label}</span><textarea class="in" rows="3" data-bind="formulario.${key}" placeholder="${esc(FORM_COPY[key])}"></textarea></label>`,
    )
    .join(
      '',
    )}</div><p class="small muted">As perguntas, campos, opções e obrigatoriedade são editados na ficha do cliente ou nos modelos por nicho.</p><a class="btn btn-sm" href="#/entrada">Abrir formulários</a></div>
  <div class="card" id="brand-presentation-copy"><div class="card-h"><h3>Apresentações: abertura</h3></div><div class="brand-grid">${[
    ['tituloOnboarding', 'Título do onboarding'],
    ['subtituloOnboarding', 'Subtítulo do onboarding'],
    ['tituloAlinhamento', 'Título do alinhamento'],
    ['subtituloAlinhamento', 'Subtítulo do alinhamento'],
  ]
    .map(
      ([key, label]) =>
        `<label class="field"><span>${label}</span><textarea class="in" rows="2" data-bind="apresentacoes.${key}" placeholder="Em branco, usa o texto atual. Quebre linhas como preferir."></textarea></label>`,
    )
    .join(
      '',
    )}</div><p class="small muted">Lâminas, ordem, títulos, fundos, caixas de texto e seções continuam editáveis em cada reunião.</p><a class="btn btn-sm" href="#/onboarding">Abrir apresentações</a></div>
  <div class="card" id="brand-receipt-copy"><div class="card-h"><h3>Modelo do recibo</h3></div><div class="brand-grid">${field('Prefixo da numeração', 'prefixo', 'text', 'REC')}${field('Título do documento', 'titulo')}${field('Texto da assinatura', 'assinatura')}${field('Rodapé', 'rodape')}<label class="field brand-span"><span>Declaração de recebimento</span><textarea class="in" rows="4" data-bind="texto"></textarea><small>Variáveis: {pagador}, {documentoPagador}, {valor}, {valorExtenso}, {referencia}, {formaPagamento}, {dataPagamento}, {localPagamento}, {empresa}.</small></label></div><p class="small muted">Alterações valem para rascunhos e próximas emissões. Recibos emitidos preservam a marca e o modelo usados.</p><a class="btn btn-sm" href="#/recibos">Abrir recibos</a></div>
  <div class="card"><div class="card-h"><h3>Menu do sistema</h3></div><p class="small muted">Escolha os nomes e as áreas exibidas no menu. Isso personaliza a navegação; não é controle de acesso.</p><div class="brand-nav-grid">${BRAND_NAV.map(([key, label]) => `<label class="brand-nav-item"><input type="checkbox" data-nav-enabled="${key}" ${b.navegacao[key]?.enabled === false ? '' : 'checked'} ${key === 'config' ? 'disabled' : ''}><input class="in" data-nav-label="${key}" value="${esc(b.navegacao[key]?.label || '')}" placeholder="${esc(label)}" aria-label="Nome de ${esc(label)}"></label>`).join('')}</div></div>
  <div class="brand-links"><a class="card" href="#/config/textos"><b>Propostas</b><span>Textos, cores, etapas e chamadas</span></a><a class="card" href="#/config/modelos"><b>Contratos</b><span>Modelos, cláusulas e variáveis</span></a><a class="card" href="#/catalogo"><b>Serviços e planos</b><span>Itens, valores e pacotes próprios</span></a><a class="card" href="#/portfolio"><b>Portfólio</b><span>Método, provas, cases e equipe</span></a></div>`;
  b.apresentacoes ||= {};
  const save = () => {
    store.save();
    changed();
  };
  for (const id of ['brand-general', 'brand-form-copy', 'brand-presentation-copy'])
    bind(root.querySelector('#' + id), b, save);
  root.querySelectorAll('.brand-area-card').forEach((card) => bind(card, b, save));
  settings.recibos ||= {};
  bind(root.querySelector('#brand-receipt-copy'), settings.recibos, save);
  root.querySelectorAll('[data-area-logo]').forEach(
    (input) =>
      (input.onchange = async () => {
        const file = input.files[0];
        if (!file) return;
        if (
          !['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type) ||
          file.size > 500 * 1024
        )
          return toast('Use PNG, JPEG, WebP ou SVG de até 500 KB.', 'err');
        try {
          const source = await fileToDataURL(file);
          if (!safeLogoSource(source)) throw Error('Formato de logo inválido.');
          b.logos[input.dataset.areaLogo][input.dataset.logoVariant] = source;
          save();
          renderPersonalization(root, settings, changed);
          toast('Logo da área atualizado.');
        } catch (error) {
          toast(error.message || 'Não foi possível abrir a imagem.', 'err');
        }
      }),
  );
  root.querySelectorAll('[data-brand-logo-remove]').forEach(
    (button) =>
      (button.onclick = () => {
        delete b.logos[button.dataset.brandLogoRemove][button.dataset.logoVariant];
        save();
        renderPersonalization(root, settings, changed);
      }),
  );
  root.querySelectorAll('[data-nav-label],[data-nav-enabled]').forEach((input) => {
    const event = input.dataset.navLabel ? 'oninput' : 'onchange';
    input[event] = () => {
      const key = input.dataset.navLabel || input.dataset.navEnabled;
      (b.navegacao[key] ||= {})[input.dataset.navLabel ? 'label' : 'enabled'] = input.dataset
        .navLabel
        ? input.value
        : input.checked;
      save();
    };
  });
  root.querySelector('#brand-export').onclick = () =>
    download(
      `personalizacao-${today()}.json`,
      JSON.stringify(brandingProfile(store.state), null, 2),
    );
  root.querySelector('#brand-neutral').onclick = () => {
    download(
      `modelo-personalizavel-${today()}.json`,
      JSON.stringify(neutralBrandingProfile(store.state), null, 2),
    );
    toast('Modelo sem cadastros, recibos ou credenciais exportado.');
  };
  root.querySelector('#brand-import').onchange = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 15000000) throw Error('Use um arquivo de até 15 MB.');
      const profile = parseBrandingProfile(await file.text());
      if (
        !(await confirmDialog(
          `Aplicar a personalização de <b>${esc(profile.settings.empresa.nomeFantasia || 'outra empresa')}</b>? Isso atualiza identidade, modelos e catálogo. Clientes, contratos, propostas e recibos atuais são preservados.`,
          { ok: 'Aplicar personalização' },
        ))
      )
        return;
      applyBrandingProfile(store.state, profile);
      await store.saveNow();
      changed();
      renderPersonalization(root, store.state.settings, changed);
      toast('Personalização aplicada.');
    } catch (error) {
      toast(error.message || 'Arquivo inválido.', 'err');
    }
  };
}
