export const EMAIL_STATES = {
  pending: ['Na fila', 'waiting'],
  awaiting_configuration: ['Aguardando configuração', 'waiting'],
  paused: ['Pausado', 'waiting'],
  sending: ['Enviando', 'waiting'],
  sent: ['Aceito pelo provedor', 'info'],
  delivered: ['Entregue ao servidor de destino', 'success'],
  delivery_delayed: ['Entrega atrasada', 'waiting'],
  error: ['Nova tentativa programada', 'error'],
  failed: ['Envio recusado', 'error'],
  bounced: ['Devolvido pelo destino', 'error'],
  complained: ['Reclamação registrada', 'error'],
  suppressed: ['Interrompido pelo provedor', 'error'],
  needs_review: ['Conferência necessária', 'error'],
  cancelled: ['Cancelado', 'muted'],
  skipped: ['Etapa não executada', 'muted'],
  opened: ['Abertura registrada', 'success'],
  clicked: ['Clique registrado', 'success'],
};
export const emailStateLabel = (state) => EMAIL_STATES[state]?.[0] || 'Sem envio registrado';
export async function emailRequest(path, body) {
  let response;
  try {
    response = await fetch('/api/email/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw Error(
      'Não foi possível acessar o serviço de e-mail. Confira se o servidor local está em funcionamento.',
    );
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw Error('O serviço de e-mail não está disponível nesta versão do servidor.');
  }
  if (!response.ok) throw Error(result.erro || 'Não foi possível atualizar o e-mail.');
  return result;
}
