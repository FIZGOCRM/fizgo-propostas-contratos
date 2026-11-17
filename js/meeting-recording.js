import { download, slug } from './util.js';

// A captura é iniciada exclusivamente pelo clique do usuário e pelas permissões do navegador.
export function createMeetingRecorder({ mediaDevices, Recorder, Stream, AudioContextClass, onChange = () => {}, onComplete = () => {}, saveFile = download, maxBytes = 512 * 1024 * 1024 }) {
  let recorder = null, streams = [], audioContext = null, chunks = [], bytes = 0;
  let status = 'idle', startedAt = '', activeSince = 0, elapsed = 0, interval = null, closing = false;
  let consent = null, fileName = '', error = '', hasAudio = false, sharedAudio = false, microphoneAudio = false, pending = false;
  let lastFile = null;
  const snapshot = () => ({ status, startedAt, elapsedMs: elapsed + (status === 'recording' ? Date.now() - activeSince : 0), hasAudio, sharedAudio, microphoneAudio, error, pending, canDownload: Boolean(lastFile) });
  const emit = () => onChange(snapshot());
  const release = () => {
    for (const stream of streams) for (const track of stream.getTracks()) track.stop();
    streams = [];
    audioContext?.close?.().catch?.(() => {});
    audioContext = null;
    clearInterval(interval); interval = null;
  };
  const stop = () => {
    if (!recorder || !['recording', 'paused'].includes(status)) return;
    if (status === 'recording') elapsed += Date.now() - activeSince;
    status = 'stopping'; emit(); if (recorder.state !== 'inactive') recorder.stop(); release();
  };
  const start = async ({ informed, informedBy, microphone = true, sessionName = 'Reunião', notice = '' }) => {
    if (pending || ['recording', 'paused', 'stopping'].includes(status)) throw Error('Já existe uma gravação em andamento.');
    if (!informed || !String(informedBy || '').trim()) throw Error('Confirme que os participantes foram informados e identifique quem conduziu a confirmação.');
    if (!mediaDevices?.getDisplayMedia || !Recorder || !Stream) throw Error('Este navegador não oferece gravação de tela. Use um navegador compatível em localhost ou HTTPS.');
    pending = true; closing = false; error = ''; emit();
    try {
      const screen = await mediaDevices.getDisplayMedia({ video: { width: { ideal: 1280 }, frameRate: { ideal: 15, max: 30 } }, audio: true });
      streams.push(screen);
      if (closing) throw Error('A abertura da gravação foi cancelada.');
      let mic = null;
      if (microphone) {
        if (!mediaDevices.getUserMedia) throw Error('O microfone não está disponível neste navegador.');
        mic = await mediaDevices.getUserMedia({ audio: true, video: false });
        streams.push(mic);
        if (closing) throw Error('A abertura da gravação foi cancelada.');
      }
      const audioSources = [screen, mic].filter(stream => stream?.getAudioTracks().length);
      let audioTracks = [];
      if (audioSources.length > 1) {
        if (!AudioContextClass) throw Error('Não foi possível combinar o microfone com o áudio da reunião.');
        audioContext = new AudioContextClass();
        await audioContext.resume?.();
        const destination = audioContext.createMediaStreamDestination();
        for (const stream of audioSources) audioContext.createMediaStreamSource(stream).connect(destination);
        streams.push(destination.stream);
        audioTracks = destination.stream.getAudioTracks();
      } else audioTracks = audioSources[0]?.getAudioTracks() || [];
      const combined = new Stream([...screen.getVideoTracks(), ...audioTracks]);
      if (closing) throw Error('A abertura da gravação foi cancelada.');
      const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(type => Recorder.isTypeSupported?.(type));
      recorder = new Recorder(combined, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 1000000, audioBitsPerSecond: 128000 });
      chunks = []; bytes = 0; elapsed = 0;
      consent = { confirmadoEm: new Date().toISOString(), informadoPor: String(informedBy).trim(), textoAviso: String(notice) };
      fileName = slug(sessionName).slice(0, 90) || 'Reuniao';
      recorder.ondataavailable = event => {
        if (!event.data?.size) return;
        chunks.push(event.data); bytes += event.data.size;
        if (bytes >= maxBytes) { error = 'O limite de tamanho foi atingido. A gravação foi finalizada para salvar o arquivo.'; stop(); }
      };
      recorder.onerror = event => { error = event.error?.message || 'A captura encontrou um erro.'; stop(); };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'video/webm' });
        const filename = fileName + '_' + startedAt.replace(/[:.]/g, '-') + (blob.type.includes('mp4') ? '.mp4' : '.webm');
        release();
        chunks = [];
        status = blob.size ? 'completed' : 'error';
        if (blob.size) {
          lastFile = { filename, blob };
          try { saveFile(filename, blob, blob.type); } catch { error = 'O download não começou. Use o botão para baixar a gravação novamente.'; }
          onComplete({ id: startedAt, inicio: startedAt, fim: new Date().toISOString(), duracaoMs: elapsed, tamanho: blob.size, arquivo: filename, mimeType: blob.type, audio: hasAudio, audioCompartilhado: sharedAudio, microfone: microphoneAudio, ...consent });
        } else error ||= 'Nenhum dado foi recebido. Inicie uma nova gravação.';
        emit();
      };
      for (const track of screen.getVideoTracks()) track.addEventListener('ended', stop, { once: true });
      recorder.start(1000);
      lastFile = null;
      startedAt = new Date().toISOString(); activeSince = Date.now();
      hasAudio = audioTracks.length > 0; sharedAudio = screen.getAudioTracks().length > 0; microphoneAudio = Boolean(mic?.getAudioTracks().length); status = 'recording'; pending = false;
      interval = setInterval(emit, 1000); emit();
    } catch (failure) {
      release(); recorder = null; pending = false; status = 'error';
      error = failure.name === 'NotAllowedError' ? 'A permissão de tela ou microfone não foi concedida.' : failure.message;
      emit(); throw Error(error);
    }
  };
  const pause = () => {
    if (status === 'recording') { recorder.pause(); elapsed += Date.now() - activeSince; status = 'paused'; }
    else if (status === 'paused') { recorder.resume(); activeSince = Date.now(); status = 'recording'; }
    emit();
  };
  const dispose = () => { closing = true; if (['recording', 'paused'].includes(status)) stop(); else release(); };
  const downloadLast = () => { if (!lastFile) throw Error('Nenhuma gravação foi preparada.'); saveFile(lastFile.filename, lastFile.blob, lastFile.blob.type); };
  return { start, stop, pause, dispose, snapshot, downloadLast };
}
