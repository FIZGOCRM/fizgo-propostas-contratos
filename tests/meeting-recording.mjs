import assert from 'node:assert/strict';
import { createMeetingRecorder } from '../js/meeting-recording.js';

class Track {
  constructor(kind) { this.kind = kind; this.stopped = false; this.listeners = []; }
  stop() { this.stopped = true; }
  addEventListener(event, fn) { if (event === 'ended') this.listeners.push(fn); }
  end() { this.listeners.forEach(fn => fn()); }
}
class Stream {
  constructor(tracks = []) { this.tracks = tracks; }
  getTracks() { return this.tracks; }
  getVideoTracks() { return this.tracks.filter(t => t.kind === 'video'); }
  getAudioTracks() { return this.tracks.filter(t => t.kind === 'audio'); }
}
class Recorder {
  static latest;
  static isTypeSupported(type) { return type.startsWith('video/webm'); }
  constructor(stream, options) { this.stream = stream; this.mimeType = options.mimeType; this.state = 'inactive'; Recorder.latest = this; }
  start() { this.state = 'recording'; }
  pause() { this.state = 'paused'; }
  resume() { this.state = 'recording'; }
  stop() { this.state = 'inactive'; queueMicrotask(() => { this.ondataavailable?.({ data: new Blob(['captura de teste']) }); this.onstop?.(); }); }
}
class AudioContextMock {
  static latest;
  constructor() { this.closed = false; AudioContextMock.latest = this; }
  resume() { return Promise.resolve(); }
  close() { this.closed = true; return Promise.resolve(); }
  createMediaStreamDestination() { return { stream: new Stream([new Track('audio')]) }; }
  createMediaStreamSource() { return { connect() {} }; }
}
const tick = () => new Promise(resolve => setImmediate(resolve));
const request = { informed: true, informedBy: 'Condução QA', microphone: true, sessionName: 'ONB QA / Cliente' };
let prompts = 0;
const screen = new Stream([new Track('video'), new Track('audio')]);
const mic = new Stream([new Track('audio')]);
const files = [], records = [];
const recording = createMeetingRecorder({
  mediaDevices: { async getDisplayMedia() { prompts++; return screen; }, async getUserMedia() { return mic; } },
  Recorder, Stream, AudioContextClass: AudioContextMock,
  saveFile: (filename, blob) => files.push({ filename, blob }),
  onComplete: record => records.push(record),
});
await assert.rejects(() => recording.start({ ...request, informed: false }), /participantes/);
assert.equal(prompts, 0);
await assert.rejects(() => recording.start({ ...request, informedBy: '' }), /identifique/);
assert.equal(prompts, 0);
await recording.start(request);
assert.equal(recording.snapshot().status, 'recording');
assert.equal(recording.snapshot().hasAudio, true);
assert.equal(Recorder.latest.stream.getAudioTracks().length, 1, 'Áudios devem ser misturados em uma faixa');
await assert.rejects(() => recording.start(request), /andamento/);
recording.pause(); assert.equal(recording.snapshot().status, 'paused');
recording.pause(); assert.equal(recording.snapshot().status, 'recording');
screen.getVideoTracks()[0].end();
await tick();
assert.equal(recording.snapshot().status, 'completed');
assert.equal(files.length, 1); assert.equal(records.length, 1);
assert(files[0].filename.endsWith('.webm'));
assert.equal(records[0].informadoPor, 'Condução QA');
assert(records[0].tamanho > 0 && records[0].duracaoMs >= 0);
assert(!JSON.stringify(records).includes('captura de teste'), 'O vídeo não deve ser incluído no estado do sistema');
assert(screen.getTracks().every(t => t.stopped));
assert(mic.getTracks().every(t => t.stopped));
assert(AudioContextMock.latest.closed);
assert(recording.snapshot().canDownload);
recording.downloadLast(); assert.equal(files.length, 2, 'Deve permitir repetir o download por clique');
recording.dispose();

const deniedScreen = new Stream([new Track('video')]);
const denied = createMeetingRecorder({ mediaDevices: { async getDisplayMedia() { return deniedScreen; }, async getUserMedia() { throw new DOMException('Negado', 'NotAllowedError'); } }, Recorder, Stream });
await assert.rejects(() => denied.start(request), /não foi concedida/);
assert(deniedScreen.getTracks().every(t => t.stopped));
assert.equal(denied.snapshot().pending, false); assert.equal(denied.snapshot().status, 'error');

let releasePrompt;
const delayedScreen = new Stream([new Track('video')]);
const pending = createMeetingRecorder({ mediaDevices: { getDisplayMedia: () => new Promise(resolve => { releasePrompt = resolve; }) }, Recorder, Stream });
const start = pending.start({ ...request, microphone: false });
pending.dispose(); releasePrompt(delayedScreen);
await assert.rejects(() => start, /cancelada/);
assert(delayedScreen.getTracks().every(t => t.stopped));
assert.equal(pending.snapshot().status, 'error');

let releaseMic;
const pendingMicScreen = new Stream([new Track('video')]);
const pendingMicStream = new Stream([new Track('audio')]);
const pendingMic = createMeetingRecorder({ mediaDevices: { async getDisplayMedia() { return pendingMicScreen; }, getUserMedia: () => new Promise(resolve => { releaseMic = resolve; }) }, Recorder, Stream });
const startWithMic = pendingMic.start(request);
await tick();
pendingMic.dispose();
assert(pendingMicScreen.getTracks().every(t => t.stopped), 'Sair durante a permissão de microfone deve liberar a tela imediatamente');
releaseMic(pendingMicStream);
await assert.rejects(() => startWithMic, /cancelada/);
assert(pendingMicStream.getTracks().every(t => t.stopped));

const capScreen = new Stream([new Track('video')]);
let cappedFiles = 0;
const capped = createMeetingRecorder({ mediaDevices: { async getDisplayMedia() { return capScreen; } }, Recorder, Stream, maxBytes: 8, saveFile() { cappedFiles++; } });
await capped.start({ ...request, microphone: false });
assert.equal(capped.snapshot().hasAudio, false);
Recorder.latest.ondataavailable({ data: new Blob(['limite de teste alcançado']) });
await tick();
assert.equal(cappedFiles, 1); assert.equal(capped.snapshot().status, 'completed');
assert(capped.snapshot().error.includes('limite'));
assert(capScreen.getTracks().every(t => t.stopped));
capped.dispose();

const unsupported = createMeetingRecorder({ mediaDevices: {}, Recorder, Stream });
await assert.rejects(() => unsupported.start(request), /navegador/);
console.log('Gravação: aviso, permissões, áudio, pausa, encerramento, download repetido e limpeza: OK');
