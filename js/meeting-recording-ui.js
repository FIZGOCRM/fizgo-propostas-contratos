import { createMeetingRecorder } from './meeting-recording.js';
import { modal } from './ui.js';
import { esc, toast } from './util.js';
import { store } from './store.js';

export const recordingButtonHTML = s => `<button class="btn btn-sm meeting-rec-button" data-record-button="${esc(s.id)}"><span data-recording-state="${esc(s.id)}">● Gravação da reunião</span></button>`;
const clock = ms => { const total = Math.floor(ms / 1000); return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0'); };
export function meetingRecordingControls(s, save) {
  let popup = null;
  const update = snapshot => {
    const label = snapshot.pending ? 'Abrindo gravação…' : snapshot.status === 'recording' ? '● Gravando · ' + clock(snapshot.elapsedMs) : snapshot.status === 'paused' ? 'Ⅱ Pausada · ' + clock(snapshot.elapsedMs) : snapshot.status === 'stopping' ? 'Salvando gravação…' : snapshot.status === 'completed' ? '✓ Gravação finalizada' : '● Gravação da reunião';
    document.querySelectorAll('[data-recording-state]').forEach(el => {
      if (el.dataset.recordingState !== s.id) return;
      el.textContent = label;
      el.closest('button')?.classList.toggle('is-recording', ['recording', 'paused'].includes(snapshot.status));
    });
    if (popup?.el.isConnected) {
      const display = popup.el.querySelector('#rec-live');
      if (display) display.textContent = label + (snapshot.sharedAudio ? ' · áudio compartilhado' + (snapshot.microphoneAudio ? ' e microfone' : '') : snapshot.microphoneAudio ? ' · somente microfone local' : ' · sem áudio capturado');
      const pause = popup.el.querySelector('#rec-pause');
      if (pause) pause.textContent = snapshot.status === 'paused' ? 'Retomar gravação' : 'Pausar';
    }
  };
  const recorder = createMeetingRecorder({
    mediaDevices: globalThis.navigator?.mediaDevices, Recorder: window.MediaRecorder, Stream: window.MediaStream,
    AudioContextClass: window.AudioContext || window.webkitAudioContext,
    onChange: update,
    onComplete: record => {
      // Uma gravação que termina após troca de rota/exclusão não recria a sessão.
      if (store.find('onboardings', s.id) !== s) return;
      s.operacao.gravacao.registros.push(record);
      s.operacao.gravacao.consentidoEm = record.confirmadoEm;
      s.operacao.gravacao.informadoPor = record.informadoPor;
      save();
      toast('Gravação pronta. Confira o download; o botão de gravação também permite baixá-la novamente.', 'ok', 7000);
    },
  });
  const open = () => {
    if (document.querySelector('.modal-bg')) return;
    const running = ['recording', 'paused'].includes(recorder.snapshot().status);
    popup = modal({
      title: running ? 'Gravação da reunião' : 'Antes de iniciar a gravação',
      body: running
        ? '<p id="rec-live" role="status"></p><p>Ao parar, o navegador prepara o download do arquivo. Depois, suba o arquivo na pasta do cliente e preencha o link compartilhado em Operação & entrega.</p>'
        : `<div class="meeting-recording-notice"><span class="ops-eyebrow">AVISO AOS PARTICIPANTES</span><p>${esc(s.operacao.gravacao.aviso)}</p></div><label class="ops-field"><span>Quem informou e confirmou com os participantes?</span><input id="rec-person" value="${esc(s.responsavelFizgo || '')}"></label><label class="ops-toggle"><input type="checkbox" id="rec-consent"> Os participantes foram informados e concordaram com este registro.</label><label class="ops-toggle"><input type="checkbox" id="rec-mic" checked> Incluir meu microfone</label><p class="small">Selecione a guia ou janela da reunião no navegador. Quando disponível, marque “Compartilhar áudio” para captar as outras pessoas. O microfone local captura a sua voz. A gravação será salva por download neste computador.</p>`,
      footer: running
        ? '<button class="btn" data-close>Continuar reunião</button><button class="btn" id="rec-pause">Pausar</button><button class="btn btn-danger" id="rec-stop">Parar e salvar</button>'
        : '<button class="btn" data-close>Fechar</button>' + (recorder.snapshot().canDownload ? '<button class="btn" id="rec-download">Baixar gravação novamente</button>' : '') + '<button class="btn btn-go" id="rec-start">Selecionar tela e iniciar</button>',
      onClose: () => { if (recorder.snapshot().pending) recorder.dispose(); popup = null; },
    });
    if (document.fullscreenElement && !document.fullscreenElement.contains(popup.el)) document.fullscreenElement.appendChild(popup.el.closest('.modal-bg'));
    const current = popup;
    current.el.querySelector('#rec-download')?.addEventListener('click', () => { try { recorder.downloadLast(); } catch (error) { toast(error.message, 'err'); } });
    current.el.querySelector('#rec-start')?.addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await recorder.start({ informed: current.el.querySelector('#rec-consent').checked, informedBy: current.el.querySelector('#rec-person').value, microphone: current.el.querySelector('#rec-mic').checked, sessionName: (s.numero || 'REUNIAO') + '_' + (s.clienteNome || s.nomeCliente || 'Cliente'), notice: s.operacao.gravacao.aviso });
        s.operacao.gravacao.consentidoEm = new Date().toISOString();
        s.operacao.gravacao.informadoPor = current.el.querySelector('#rec-person').value.trim();
        save(); current.close(); update(recorder.snapshot());
        if (!recorder.snapshot().hasAudio) toast('A gravação está ativa, mas nenhum áudio foi compartilhado.', 'warn', 7000);
        else if (!recorder.snapshot().sharedAudio) toast('Somente o microfone local foi incluído. Para captar as outras pessoas, selecione a guia da reunião com “Compartilhar áudio”.', 'warn', 9000);
      } catch (error) { toast(error.message, 'warn', 6000); }
      finally { button.disabled = false; }
    });
    current.el.querySelector('#rec-pause')?.addEventListener('click', () => recorder.pause());
    current.el.querySelector('#rec-stop')?.addEventListener('click', () => { recorder.stop(); current.close(); });
    update(recorder.snapshot());
  };
  const click = event => { const button = event.target.closest?.('[data-record-button]'); if (button?.dataset.recordButton === s.id) open(); };
  const beforeUnload = event => { if (recorder.snapshot().pending || ['recording', 'paused', 'stopping'].includes(recorder.snapshot().status)) { event.preventDefault(); event.returnValue = ''; } };
  document.addEventListener('click', click);
  window.addEventListener('beforeunload', beforeUnload);
  return {
    open, refresh: () => update(recorder.snapshot()),
    dispose() { document.removeEventListener('click', click); window.removeEventListener('beforeunload', beforeUnload); recorder.dispose(); popup?.close(); },
  };
}
