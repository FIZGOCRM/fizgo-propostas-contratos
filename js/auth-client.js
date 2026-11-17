export async function authRequest(action = 'status', body) {
  const response = await fetch('/api/auth/' + action, {
    method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'X-Fizgo-Request': '1', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  let result;
  try { result = await response.json(); } catch { throw Error('O servidor de acesso não respondeu. Inicie o sistema com npm start.'); }
  if (!response.ok) {
    const error = Error(result.erro || 'Não foi possível conferir o acesso.');
    error.status = response.status; error.code = result.code; error.retryAfter = result.retryAfter;
    throw error;
  }
  return result;
}

export function loginDestination(search = '', hash = '', origin = location.origin) {
  const next = new URLSearchParams(search).get('next') || '/';
  try {
    const url = new URL(next, origin);
    if (url.origin !== origin || url.pathname === '/login.html' || url.username || url.password) return '/' + hash;
    return url.pathname + url.search + (url.hash || hash);
  } catch { return '/' + hash; }
}

export function passwordFieldsValid(password, confirmation) {
  const length = Array.from(password).length;
  if (length < 12 || length > 128 || !password.trim()) throw Error('Use uma senha de 12 a 128 caracteres. Você pode usar uma frase.');
  if (password !== confirmation) throw Error('As duas senhas precisam ser iguais.');
}
