"""Verificação dos eventos Resend no formato Svix, sobre o corpo bruto."""
import base64
import datetime
import hashlib
import hmac
import json
import re
import time
import briefing_mail


def verify(raw, headers, secret, now=None):
    message_id = headers.get('svix-id', '')
    timestamp = headers.get('svix-timestamp', '')
    signatures = headers.get('svix-signature', '')
    if not secret.startswith('whsec_') or not re.fullmatch(r'[A-Za-z0-9_-]{1,200}', message_id) or not re.fullmatch(r'\d{1,12}', timestamp) or len(signatures) > 4096:
        raise ValueError('Assinatura inválida.')
    if abs((time.time() if now is None else now) - int(timestamp)) > 300:
        raise ValueError('Assinatura expirada.')
    try:
        key = base64.b64decode(secret[6:] + '=' * (-len(secret[6:]) % 4), validate=True)
    except (ValueError, TypeError):
        raise ValueError('Assinatura inválida.') from None
    if len(key) < 16:
        raise ValueError('Assinatura inválida.')
    expected = base64.b64encode(hmac.new(key, (message_id + '.' + timestamp + '.').encode() + raw, hashlib.sha256).digest()).decode()
    if not any(signature.startswith('v1,') and hmac.compare_digest(signature[3:], expected) for signature in signatures.split()):
        raise ValueError('Assinatura inválida.')
    event = json.loads(raw)
    if not isinstance(event, dict):
        raise ValueError('Evento inválido.')
    return message_id, event


def consume(conn, message_id, event):
    kind = event.get('type')
    if kind not in briefing_mail.EVENT_STATES:
        return False
    data = event.get('data', {})
    email_id = data.get('email_id') if isinstance(data, dict) else None
    if not isinstance(email_id, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,200}', email_id):
        raise ValueError('Evento inválido.')
    created = event.get('created_at')
    if not isinstance(created, str):
        raise ValueError('Data do evento inválida.')
    occurred = datetime.datetime.fromisoformat(created.replace('Z', '+00:00')).timestamp()
    inserted = conn.execute('INSERT OR IGNORE INTO mail_events (id,email_id,type,occurred,received) VALUES (?,?,?,?,?)', (message_id, email_id, kind, occurred, time.time())).rowcount
    if inserted:
        briefing_mail.apply_delivery(conn, email_id, kind, occurred)
    return bool(inserted)
