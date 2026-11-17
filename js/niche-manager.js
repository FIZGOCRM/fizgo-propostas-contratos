import { NICHOS, nicheOptions, saveCustomNiche } from './niche-catalog.js';
import { store } from './store.js';
import { esc } from './util.js';
import { modal, toast } from './ui.js';

export function openNicheManager(onSaved = () => {}, current = 'medico') {
  let chosen = NICHOS[current] ? current : 'medico';
  const m = modal('Nichos e roteiros personalizados', '<div id="niche-editor"></div>', '', 'lg');
  function draw() {
    const n = NICHOS[chosen] || NICHOS.medico;
    m.el.querySelector('#niche-editor').innerHTML = `
      <p class="muted">Reutilize focos e perguntas na preparação da reunião. A ficha cadastral permanece curta; as perguntas estratégicas são conduzidas com o cliente.</p>
      <div class="fgrid">
        <label class="field c12"><span>Partir de um modelo</span><select class="in" id="niche-base">${nicheOptions(
          chosen
        )
          .map(
            ([id, item]) =>
              `<option value="${esc(id)}" ${id === chosen ? 'selected' : ''}>${esc(item.nome)}${item.arquivado ? ' (arquivado)' : ''}</option>`
          )
          .join('')}</select></label>
        <label class="field c12"><span>Nome do nicho</span><input class="in" id="niche-name" value="${esc(n.nome)}" maxlength="100"></label>
        <label class="field c12"><span><input type="checkbox" id="niche-medical" ${n.medico ? 'checked' : ''}> Incluir identificação profissional e revisão técnica médica</span></label>
        <label class="field c12"><span>Pergunta de foco</span><textarea class="in" id="niche-focus-question">${esc(n.pergunta)}</textarea></label>
        <label class="field c6"><span>Possíveis focos (um por linha)</span><textarea class="in" id="niche-focus" rows="6">${esc((n.focos || []).join('\n'))}</textarea></label>
        <label class="field c6"><span>Perguntas específicas da reunião (uma por linha)</span><textarea class="in" id="niche-questions" rows="6">${esc((n.perguntas || []).join('\n'))}</textarea></label>
        ${n.personalizado ? `<label class="field c12"><span><input type="checkbox" id="niche-archived" ${n.arquivado ? 'checked' : ''}> Arquivar para novos clientes (preservar sessões existentes)</span></label>` : ''}
      </div>
      <div class="actions" style="margin-top:20px"><button class="btn" id="niche-copy">Salvar como novo nicho</button>${n.personalizado ? '<button class="btn btn-go" id="niche-save">Salvar alterações</button>' : ''}</div>
      <p class="small muted">Formulários já publicados e respostas existentes conservam a versão enviada. Aplique o roteiro na sessão quando desejar.</p>`;
    m.el.querySelector('#niche-base').onchange = (event) => {
      chosen = event.target.value;
      draw();
    };
    const save = (update) => {
      try {
        const value = (id) => m.el.querySelector(id).value;
        const item = saveCustomNiche(store.state.settings, {
          id: update ? chosen : undefined,
          nome: value('#niche-name'),
          pergunta: value('#niche-focus-question'),
          focos: value('#niche-focus'),
          perguntas: value('#niche-questions'),
          medico: m.el.querySelector('#niche-medical').checked,
          arquivado: update && m.el.querySelector('#niche-archived')?.checked,
        });
        store.save();
        m.close();
        onSaved(item.id);
        toast('Nicho salvo e disponível para novas sessões.');
      } catch (error) {
        toast(error.message, 'warn');
      }
    };
    m.el.querySelector('#niche-copy').onclick = () => save(false);
    m.el.querySelector('#niche-save')?.addEventListener('click', () => save(true));
  }
  draw();
}
