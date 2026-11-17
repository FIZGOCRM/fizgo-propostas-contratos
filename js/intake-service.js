export function applyRemoteEntry(s, data) {
  const e = s.entrada;
  if (!e) return false;
  e.notificacao = data.notification || e.notificacao;
  const updated = data.updated || data.submitted || 0;
  if (!data.answers || (e.remoteUpdated && updated <= e.remoteUpdated)) return false;
  const reserved = (e.perguntas || []).filter(
    (q) => q.enabled === false && !data.questions?.some((p) => p.id === q.id),
  );
  e.perguntas = [...(data.questions || e.perguntas), ...reserved];
  const reservedIds = new Set(reserved.map(q => q.id));
  e.respostas = {
    ...Object.fromEntries(Object.entries(e.respostas || {}).filter(([id]) => reservedIds.has(id))),
    ...data.answers,
  };
  e.remoteUpdated = updated;
  e.atualizadoEm = updated;
  if (data.submitted) {
    e.recebidoEm = data.submitted;
    e.concluidoEm = new Date(data.submitted * 1000).toISOString();
  }
  return true;
}
export async function syncEntry(s) {
  if (!s.entrada?.token || !s.entrada?.secret) {
    if (s.entrada?.notificacao?.id) {
      const r = await fetch(
        '/api/briefings/mail-status?event=' + encodeURIComponent(s.entrada.notificacao.id),
        { signal: AbortSignal.timeout(6000) },
      );
      if (r.ok) {
        const d = await r.json();
        s.entrada.notificacao = d.notification || s.entrada.notificacao;
      }
    }
    return false;
  }
  const res = await fetch('/api/briefings/' + encodeURIComponent(s.entrada.token), {
    headers: {
      'X-Briefing-Secret': s.entrada.secret,
      'X-Briefing-Updated': String(s.entrada.remoteUpdated || 0),
    },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) {
    const d = await res.json();
    throw Error(d.erro || 'Não foi possível atualizar.');
  }
  const data = await res.json();
  const changed = applyRemoteEntry(s, data);
  return { changed, received: Boolean(data.submitted), updated: data.updated };
}
export { emailStateLabel as mailLabel } from './email-service.js';
