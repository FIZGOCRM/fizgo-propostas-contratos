import { store } from './store.js';
import { esc, uid, fileToDataURL, download, slug, toast } from './util.js';
import { modal, confirmDialog } from './ui.js';
import { TEMPLATE_FORMAT, TEMPLATE_LIMIT, validateMeetingTemplate, templateFromSession, applyMeetingTemplate, restorePreviousMeetingTemplate } from './meeting-templates.js';

export function openMeetingTemplates(session, { convertPDF, onApplied = () => {}, onNew } = {}) {
  if (document.querySelector('.modal-bg')) return;
  const library = (store.state.settings.modelosReuniao ||= []);
  const m = modal({
    title: 'Biblioteca de modelos de reunião', size: 'lg',
    body: `<div class="ops-template-library"><p>Guarde modelos de onboarding e de alinhamento por nicho. Aplicar um modelo troca os slides e acrescenta perguntas novas ao roteiro, preservando os dados e as respostas do cliente.</p>
      <div class="ops-grid"><label class="ops-field"><span>Nome do modelo</span><input id="mt-name" placeholder="Ex.: Onboarding médico · versão institucional"></label><label class="ops-field"><span>Tipo</span><select id="mt-type"><option value="onboarding">Onboarding</option><option value="alinhamento" ${session?.tipo === 'alinhamento' ? 'selected' : ''}>Reunião de alinhamento</option></select></label><label class="ops-field"><span>Nicho</span><input id="mt-niche" value="${esc(session?.estrategia?.nicho || 'geral')}"></label></div>
      <div class="ops-template-upload"><strong>Subir um novo modelo</strong><p>PDF ou imagens viram slides visuais. O JSON exportado pelo sistema preserva os textos e os layouts editáveis. Para arquivos de Canva ou PowerPoint, exporte primeiro em PDF.</p><input type="file" id="mt-file" multiple accept="application/pdf,application/json,.json,image/png,image/jpeg,image/webp"><div id="mt-progress" role="status"></div></div>
      <div class="ops-actions">${session && ['onboarding','alinhamento'].includes(session.tipo) ? '<button class="btn btn-go" id="mt-save-current">Salvar apresentação atual como modelo</button>' : ''}${session?.historicoApresentacoes?.length ? '<button class="btn" id="mt-restore">Restaurar apresentação anterior</button>' : ''}</div>
      <div id="mt-list"></div></div>`,
    footer: '<button class="btn" data-close>Fechar</button>',
  });
  const name = () => m.el.querySelector('#mt-name').value.trim();
  const kind = () => m.el.querySelector('#mt-type').value;
  const niche = () => m.el.querySelector('#mt-niche').value.trim() || 'geral';
  const persist = async model => { library.push(model); await store.saveNow(); };
  const draw = () => {
    const area = m.el.querySelector('#mt-list');
    area.innerHTML = `<div class="ops-template-grid">${library.map(model => `<article><span class="ops-eyebrow">${model.tipo === 'alinhamento' ? 'ALINHAMENTO' : 'ONBOARDING'} · ${esc(model.nicho || 'geral')}</span><h3>${esc(model.nome)}</h3><p>${model.slides?.length || 0} slides · ${esc(model.fonte || 'Personalizado')}</p><div class="ops-actions">${session?.tipo === model.tipo || (!session && onNew) ? `<button class="btn btn-sm btn-go" data-use="${esc(model.id)}">${session ? 'Aplicar nesta reunião' : 'Usar em nova reunião'}</button>` : ''}<button class="btn btn-sm" data-export="${esc(model.id)}">Baixar modelo</button><button class="btn btn-sm btn-ghost" data-delete="${esc(model.id)}">Excluir</button></div></article>`).join('') || '<p>Nenhum modelo salvo. Suba seu primeiro modelo ou salve o roteiro de uma reunião.</p>'}</div>`;
    area.querySelectorAll('[data-use]').forEach(button => button.onclick = async () => {
      const model = library.find(t => t.id === button.dataset.use);
      if (!model) return;
      if (session && !(await confirmDialog('Aplicar este modelo no lugar dos slides atuais? A apresentação anterior será arquivada, e os dados do cliente serão preservados.', { ok: 'Aplicar modelo' }))) return;
      try {
        if (session) { applyMeetingTemplate(session, model); store.upsert('onboardings', session); await store.saveNow(); }
        else { m.close(); await onNew(model); return; }
        m.close(); onApplied(); toast('Modelo aplicado.');
      } catch (error) { toast(error.message, 'err'); }
    });
    area.querySelectorAll('[data-export]').forEach(button => button.onclick = () => {
      const model = library.find(t => t.id === button.dataset.export);
      if (!model) return;
      download(slug(model.nome) + '.json', JSON.stringify({ formato: TEMPLATE_FORMAT, versao: 1, nome: model.nome, tipo: model.tipo, nicho: model.nicho, fonte: model.fonte, slides: model.slides, perguntas: model.perguntas || [] }, null, 2));
    });
    area.querySelectorAll('[data-delete]').forEach(button => button.onclick = async () => {
      if (!(await confirmDialog('Excluir este modelo da biblioteca? Reuniões que já usam uma cópia dele continuam disponíveis.', { ok: 'Excluir modelo', danger: true }))) return;
      const index = library.findIndex(t => t.id === button.dataset.delete);
      if (index >= 0) library.splice(index, 1);
      try { await store.saveNow(); draw(); } catch (error) { toast(error.message, 'err'); }
    });
  };
  m.el.querySelector('#mt-save-current')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try { if (kind() !== session.tipo) throw Error('O tipo deve corresponder à reunião aberta.'); const model = templateFromSession(session, name(), niche()); await persist(model); draw(); toast('Modelo salvo na biblioteca.'); }
    catch (error) { toast(error.message, 'err'); }
    finally { button.disabled = false; }
  });
  m.el.querySelector('#mt-restore')?.addEventListener('click', async () => {
    if (!(await confirmDialog('Restaurar os slides arquivados antes da última troca de modelo?', { ok: 'Restaurar' }))) return;
    try { restorePreviousMeetingTemplate(session); store.upsert('onboardings', session); await store.saveNow(); m.close(); onApplied(); }
    catch (error) { toast(error.message, 'err'); }
  });
  m.el.querySelector('#mt-file').addEventListener('change', async event => {
    const files = [...(event.target.files || [])], input = event.target, progress = m.el.querySelector('#mt-progress');
    if (!files.length) return;
    input.disabled = true;
    try {
      if (!name()) throw Error('Informe o nome do modelo antes de subir o arquivo.');
      if (files.some(file => file.size > 20 * 1024 * 1024) || files.length > 60) throw Error('Escolha até 60 imagens ou um PDF/JSON de até 20 MB.');
      let data;
      if (files.length === 1 && /\.json$/i.test(files[0].name)) {
        if (files[0].size > TEMPLATE_LIMIT) throw Error('O JSON deve ter até 10 MB.');
        const parsed = JSON.parse(await files[0].text());
        data = validateMeetingTemplate({ ...parsed, nome: name(), nicho: parsed.nicho || niche() });
      } else {
        let slides = [];
        if (files.length === 1 && files[0].type === 'application/pdf') {
          progress.textContent = 'Convertendo as páginas do PDF…';
          const pages = await convertPDF(files[0]);
          slides = pages.map((page, i) => ({ id: uid('slide'), tipo: 'livre', titulo: '', bgImage: page.dataUrl, ativo: true, topicos: '', subtitulo: '', conteudo: '', paginaOriginal: i + 1 }));
        } else {
          if (files.some(file => !['image/png','image/jpeg','image/webp'].includes(file.type))) throw Error('Selecione um PDF, um JSON ou somente imagens PNG/JPG/WebP.');
          for (const [i, file] of files.entries()) {
            progress.textContent = 'Carregando imagem ' + (i + 1) + ' de ' + files.length + '…';
            slides.push({ tipo: 'livre', titulo: '', bgImage: await fileToDataURL(file), ativo: true, topicos: '', subtitulo: '', conteudo: '' });
          }
        }
        data = validateMeetingTemplate({ formato: TEMPLATE_FORMAT, versao: 1, nome: name(), tipo: kind(), nicho: niche(), fonte: files[0].type === 'application/pdf' ? 'PDF importado' : 'Imagens importadas', slides });
      }
      await persist(data);
      progress.textContent = 'Modelo salvo: ' + data.slides.length + ' slides.';
      draw();
    } catch (error) { progress.textContent = error.message; toast(error.message, 'err'); }
    finally { input.disabled = false; input.value = ''; }
  });
  draw();
}
