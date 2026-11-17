"""Cliente Resend pela API HTTPS, com mensagens de erro sem credenciais."""
import hashlib
import json
import re
import urllib.error
import urllib.request


class DeliveryError(Exception):
    def __init__(self, message, code='provider_error', retryable=False, retry_after=0):
        super().__init__(message)
        self.code, self.retryable, self.retry_after = code, retryable, retry_after


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise urllib.error.URLError('Redirecionamento recusado.')


HTTP = urllib.request.build_opener(NoRedirect)


def request(path, api_key, payload=None, event_id=None):
    headers = {'Authorization': 'Bearer ' + api_key, 'Content-Type': 'application/json', 'User-Agent': 'GestaoComercial/Resend'}
    if event_id:
        headers['Idempotency-Key'] = 'email-' + hashlib.sha256(event_id.encode()).hexdigest()
    body = json.dumps(payload, ensure_ascii=False).encode() if payload is not None else None
    req = urllib.request.Request('https://api.resend.com' + path, data=body, headers=headers, method='POST' if body is not None else 'GET')
    try:
        with HTTP.open(req, timeout=15) as response:
            return json.loads(response.read(200000))
    except urllib.error.HTTPError as error:
        try:
            detail = json.loads(error.read(8192))
            name = str(detail.get('name', ''))[:100]
        except (ValueError, AttributeError):
            name = ''
        try:
            wait = min(3600, max(0, int(error.headers.get('Retry-After', 0))))
        except (ValueError, TypeError, AttributeError):
            wait = 0
        if error.code in (401, 403):
            raise DeliveryError('Confira a chave da API, suas permissões e o domínio do remetente no Resend.', 'authorization_error') from None
        if error.code == 429 and name in ('daily_quota_exceeded', 'monthly_quota_exceeded', 'email_above_quota'):
            raise DeliveryError('O limite de envio da conta Resend foi atingido. Confira a conta antes de retomar.', 'quota_exceeded') from None
        if error.code == 409 and name == 'invalid_idempotent_request':
            raise DeliveryError('O conteúdo desta tentativa difere do envio original. Revise o histórico no Resend.', 'idempotency_conflict') from None
        retry = error.code in (408, 429) or error.code >= 500 or (error.code == 409 and name == 'concurrent_idempotent_requests')
        raise DeliveryError('O Resend não confirmou o envio. Haverá nova tentativa.' if retry else 'O Resend recusou a mensagem. Confira remetente, destinatário e configuração.', 'temporary_error' if retry else 'validation_error', retry, wait) from None
    except (urllib.error.URLError, TimeoutError, OSError):
        raise DeliveryError('Sem confirmação do Resend. A mesma mensagem será consultada por uma nova tentativa protegida.', 'network_error', True) from None
    except (ValueError, TypeError):
        raise DeliveryError('Resposta inesperada do Resend. A confirmação será tentada novamente.', 'invalid_response', True) from None


def send(payload, api_key, event_id):
    result = request('/emails', api_key, payload, event_id)
    if not isinstance(result, dict) or not isinstance(result.get('id'), str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,200}', result['id']):
        raise DeliveryError('O Resend não devolveu um identificador de envio.', 'invalid_response', True)
    return result['id']


def retrieve(email_id, api_key):
    if not isinstance(email_id, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,200}', email_id):
        raise ValueError('Identificador de e-mail inválido.')
    result = request('/emails/' + email_id, api_key)
    if not isinstance(result, dict):
        raise DeliveryError('O Resend não retornou um estado de entrega válido.', 'invalid_response', True)
    return result
