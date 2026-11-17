import { esc, download, fileToDataURL } from './util.js';
import { toast } from './ui.js';

export function authorizationStatus(a = {}) {
  return a.revogadoEm
    ? 'Revogação registrada'
    : a.comprovante
      ? 'Documento anexado · conferir assinatura e escopo'
      : 'Rascunho · autorização ainda não comprovada';
}
export function authorizationTerm(a, ct, company = {}) {
  if (
    !a.nome?.trim() ||
    !a.finalidade?.trim() ||
    !a.canais?.trim() ||
    !a.inicio ||
    !a.fim ||
    !a.contato?.trim()
  )
    throw Error('Preencha titular, finalidade, canais, início, término e contato para revogação.');
  if (a.fim < a.inicio) throw Error('O término precisa ser posterior ao início.');
  if (!a.canaisCliente && !a.portfolio)
    throw Error('Escolha ao menos uma finalidade de divulgação para constar no termo.');
  const t = (value) => esc(value).replace(/\n/g, '<br>');
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Termo de autorização de imagem e voz</title><style>body{font:15px/1.65 system-ui,sans-serif;color:#172f27;max-width:760px;margin:48px auto;padding:0 28px}h1{font-size:28px;line-height:1.2}small{color:#66746f}.box{border:1px solid #a2c4b5;padding:20px;margin:22px 0;background:#f0f6f2}.signature{margin-top:60px;border-top:1px solid #23392e;padding-top:8px}@media print{body{margin:0}button{display:none}}</style><body><small>${esc(company.nomeFantasia || 'Fizgo Digital')} · Contrato ${esc(ct.numero || '')}</small><h1>Autorização específica de uso de imagem e voz</h1>
    <p><b>Titular:</b> ${t(a.nome)}${a.email ? '<br><b>Contato do titular:</b> ' + t(a.email) : ''}</p><p><b>Agência:</b> ${esc(company.razaoSocial || company.nomeFantasia || 'Fizgo Digital')}${company.cnpj ? ' · CNPJ ' + esc(company.cnpj) : ''}<br><b>Cliente / projeto:</b> ${esc(ct.contratante?.nomeFantasia || ct.contratante?.nome || '')}</p>
    <div class="box"><b>Autorização facultativa e expressa</b><p>Autorizo o uso da minha própria imagem e voz exclusivamente nas finalidades selecionadas abaixo, nos canais e pelo prazo aqui descritos. Esta autorização é gratuita e não é condição para contratar os serviços da agência.</p><p><b>${a.canaisCliente ? '☑' : '☐'} Comunicação do cliente:</b> ${a.canaisCliente ? 'produção e divulgação das peças do projeto nos canais do cliente especificados neste termo.' : 'não autorizada por este termo.'}</p><p><b>${a.portfolio ? '☑' : '☐'} Portfólio e divulgação da agência:</b> ${a.portfolio ? 'divulgação nas redes, site e apresentações da agência, limitada à finalidade e aos canais abaixo.' : 'não autorizados por este termo.'}</p></div>
    <p><b>Finalidade e materiais abrangidos:</b><br>${t(a.finalidade)}</p><p><b>Canais e perfis autorizados (inclua se haverá anúncios pagos):</b><br>${t(a.canais)}</p><p><b>Prazo:</b> ${esc(a.inicio)} a ${esc(a.fim)}. A divulgação na internet permite acesso de outros países. Não há cessão irrestrita de direitos nem autorização para outras finalidades.</p>
    <p>O material poderá receber ajustes de formato, cortes e legendas que preservem seu contexto, honra e dignidade. Não autorizo a criação de réplica sintética da minha voz ou imagem. Esta autorização não abrange pacientes, empregados, menores ou terceiros, nem permite expor informações de saúde de qualquer pessoa.</p>
    <p><b>Revogação:</b> posso revogar esta autorização a qualquer momento pelo contato <b>${t(a.contato)}</b>. Novos usos serão interrompidos e materiais em canais sob controle da agência serão retirados após o recebimento e processamento da solicitação. A revogação não desfaz tratamentos lícitos anteriores; documentos necessários à comprovação da autorização e ao cumprimento de obrigações legais poderão ser conservados. Cópias e compartilhamentos por terceiros serão objeto das medidas cabíveis, sem garantia de remoção de toda a internet.</p>
    <p>Li as finalidades, canais e prazo, tive oportunidade de esclarecer dúvidas e manifesto minha decisão livremente. Qualquer finalidade adicional exige nova autorização.</p><div class="signature">${t(a.nome)} · Assinatura do titular<br>Local e data: ____________________________________</div><p><small>Conservar a versão assinada com a identificação do titular e a evidência de assinatura. Este termo não autoriza uso de imagem de pacientes.</small></p><button onclick="window.print()">Imprimir / salvar PDF</button></body></html>`;
}

export function renderAuthorizationTab(host, ct, state, save) {
  ct.autorizacaoImagem ||= {
    nome: '',
    email: '',
    finalidade: '',
    canais: '',
    inicio: '',
    fim: '',
    canaisCliente: false,
    portfolio: false,
    contato: 'suporte@fizgodigital.com.br',
  };
  const a = ct.autorizacaoImagem;
  const field = (label, key, type = 'text') =>
    `<label class="field c${['finalidade', 'canais'].includes(key) ? '12' : '6'}"><span>${label}</span>${type === 'textarea' ? `<textarea class="in" data-auth="${key}">${esc(a[key] || '')}</textarea>` : `<input class="in" type="${type}" data-auth="${key}" value="${esc(a[key] || '')}">`}</label>`;
  host.innerHTML = `<div class="sec-h"><div><h3>Imagem, voz e portfólio</h3><p>Termo específico do próprio cliente ou médico. Prepare, apresente ao titular e arquive a versão assinada.</p></div></div><div class="note info" role="status">${esc(authorizationStatus(a))}</div>
    <div class="fgrid" style="margin-top:18px">${field('Nome do titular da imagem', 'nome')}${field('E-mail do titular', 'email', 'email')}${field('Finalidade e materiais (campanha, vídeos, fotos)', 'finalidade', 'textarea')}${field('Canais / perfis e uso em anúncios pagos', 'canais', 'textarea')}${field('Início da autorização', 'inicio', 'date')}${field('Término da autorização', 'fim', 'date')}${field('Contato para revogação', 'contato', 'email')}
      <label class="field c12"><span><input type="checkbox" data-auth="canaisCliente" ${a.canaisCliente ? 'checked' : ''}> Incluir divulgação nos canais do cliente no termo</span></label><label class="field c12"><span><input type="checkbox" data-auth="portfolio" ${a.portfolio ? 'checked' : ''}> Incluir autorização separada para portfólio e redes da agência</span></label></div>
    <p class="small muted">Marcar as opções prepara o texto; a autorização depende da manifestação do titular e da versão assinada. Não inclua dados de pacientes.</p>
    <div class="actions"><button class="btn btn-dark" id="auth-download">Preparar termo para assinatura</button><label class="btn">Anexar termo assinado<input type="file" id="auth-proof" accept="application/pdf,image/png,image/jpeg" hidden></label></div>
    ${a.comprovante ? `<p class="small"><a href="${esc(a.comprovante.data)}" download="${esc(a.comprovante.nome)}">${esc(a.comprovante.nome)}</a> · anexado em ${esc(new Date(a.comprovante.em).toLocaleDateString('pt-BR'))}</p>` : ''}
    ${a.versaoAssinada ? '<p class="small">A versão preparada no momento do anexo foi arquivada para conferência.</p>' : ''}
    <div class="box" style="margin-top:24px"><b>Revogação / histórico</b><p class="small">Registre solicitações e providências de retirada sem alterar o contrato principal.</p><textarea class="in" data-auth="observacoes" placeholder="Data da solicitação, canais e providências...">${esc(a.observacoes || '')}</textarea><button class="btn btn-sm" id="auth-revoke" style="margin-top:10px">Registrar revogação</button>${a.revogadoEm ? `<p class="small">Recebida em ${esc(new Date(a.revogadoEm).toLocaleString('pt-BR'))}</p>` : ''}</div>`;
  host.querySelectorAll('[data-auth]').forEach(
    (el) =>
      (el.oninput = () => {
        a[el.dataset.auth] = el.type === 'checkbox' ? el.checked : el.value;
        save();
      })
  );
  host.querySelector('#auth-download').onclick = () => {
    try {
      download(
        `Autorizacao-imagem-${ct.numero}.html`,
        authorizationTerm(a, ct, state.settings.empresa),
        'text/html'
      );
    } catch (error) {
      toast(error.message, 'warn');
    }
  };
  host.querySelector('#auth-proof').onchange = async (event) => {
    const f = event.target.files[0];
    if (!f) return;
    if (
      !['application/pdf', 'image/png', 'image/jpeg'].includes(f.type) ||
      f.size > 8 * 1024 * 1024
    )
      return toast('Use PDF, PNG ou JPEG de até 8 MB.', 'warn');
    try {
      const version = authorizationTerm(a, ct, state.settings.empresa);
      if (a.comprovante)
        (a.historico ||= []).push({
          comprovante: a.comprovante,
          versao: a.versaoAssinada,
          revogadoEm: a.revogadoEm,
        });
      a.comprovante = { nome: f.name, data: await fileToDataURL(f), em: new Date().toISOString() };
      a.versaoAssinada = version;
      delete a.revogadoEm;
      save();
      renderAuthorizationTab(host, ct, state, save);
    } catch (error) {
      toast(error.message, 'warn');
    }
  };
  host.querySelector('#auth-revoke').onclick = () => {
    if (!a.observacoes?.trim())
      return toast('Registre a solicitação e as providências de retirada.', 'warn');
    a.revogadoEm = new Date().toISOString();
    save();
    renderAuthorizationTab(host, ct, state, save);
  };
}
