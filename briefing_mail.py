"""Fila transacional: Resend, compatibilidade SMTP e histórico privado."""
import hashlib
import html
import json
import os
import smtplib
import sqlite3
import ssl
import time
from email.message import EmailMessage
from email.utils import parseaddr
import mail_settings
import resend_client
from mail_settings import valid_email


def ensure_schema(conn):
    columns = {row[1] for row in conn.execute('PRAGMA table_info(briefing_mail)')}
    additions = {'payload': "TEXT NOT NULL DEFAULT ''", 'provider': "TEXT NOT NULL DEFAULT ''", 'provider_id': "TEXT NOT NULL DEFAULT ''", 'flow_id': "TEXT NOT NULL DEFAULT 'internal_completed'", 'audience': "TEXT NOT NULL DEFAULT 'internal'", 'next_attempt': 'REAL NOT NULL DEFAULT 0', 'first_attempt': 'REAL NOT NULL DEFAULT 0', 'delivery': "TEXT NOT NULL DEFAULT ''", 'event_time': 'REAL NOT NULL DEFAULT 0', 'error_code': "TEXT NOT NULL DEFAULT ''"}
    for name, definition in additions.items():
        if name not in columns:
            try:
                conn.execute('ALTER TABLE briefing_mail ADD COLUMN ' + name + ' ' + definition)
            except sqlite3.OperationalError:
                if name not in {row[1] for row in conn.execute('PRAGMA table_info(briefing_mail)')}:
                    raise
    conn.execute('CREATE INDEX IF NOT EXISTS mail_provider_id ON briefing_mail(provider_id)')
    conn.execute('CREATE TABLE IF NOT EXISTS mail_events (id TEXT PRIMARY KEY, email_id TEXT, type TEXT, occurred REAL, received REAL)')


def configured():
    return mail_settings.ready(mail_settings.load())


def message(title, flow, config, brand=''):
    variables = {'cliente': title, 'empresa': brand[:500] if isinstance(brand, str) and brand else config['brandName']}
    def expand(value):
        for key, content in variables.items():
            value = value.replace('{' + key + '}', content)
        return value
    subject = expand(flow['subject']).replace('\r', ' ').replace('\n', ' ')[:500]
    text = expand(flow['text'])
    cta = ''
    if flow['audience'] == 'internal' and config.get('appUrl'):
        target = config['appUrl'].split('#')[0].rstrip('/') + '/#/entrada'
        cta = '<p style="margin:28px 0"><a style="background:' + config['accent'] + ';color:white;padding:13px 18px;border-radius:6px;text-decoration:none" href="' + html.escape(target, quote=True) + '">Abrir entrada de clientes</a></p>'
        text += '\n\nEntrada de clientes: ' + target
    paragraphs = ''.join('<p style="margin:0 0 18px;line-height:1.7">' + html.escape(part).replace('\n', '<br>') + '</p>' for part in expand(flow['text']).split('\n\n'))
    body = '<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f3f5f4;font-family:Arial,sans-serif;color:#23352e"><table role="presentation" width="100%"><tr><td style="padding:32px 16px"><table role="presentation" width="100%" style="max-width:600px;margin:auto;background:white;border-radius:10px;overflow:hidden"><tr><td style="padding:28px;background:' + config['accent'] + ';color:white;font-size:20px;font-weight:bold">' + html.escape(variables['empresa']) + '</td></tr><tr><td style="padding:32px"><h1 style="font-size:24px;line-height:1.3;margin:0 0 24px">' + html.escape(subject) + '</h1>' + paragraphs + cta + '<hr style="border:0;border-top:1px solid #e0e7e2;margin-top:32px"><p style="font-size:11px;color:#738076">Mensagem automática · ' + html.escape(variables['empresa']) + '</p></td></tr></table></td></tr></table></body></html>'
    return {'subject': subject, 'text': text, 'html': body}


def queue(conn, event_id, title, recipient=None, token='', customer_email='', brand=''):
    config = mail_settings.load()
    recipient = config['notifyTo'] if recipient is None else recipient
    if recipient and not valid_email(recipient):
        raise ValueError('E-mail interno inválido.')
    title = str(title)[:200].replace('\r', ' ').replace('\n', ' ')
    flows = [f for f in config['flows'] if f['enabled']]
    primary = next((f for f in flows if f['audience'] == 'internal'), flows[0] if flows else None)
    if not flows:
        flows = [dict(mail_settings.DEFAULT_FLOWS[0], enabled=False)]
        primary = flows[0]
    # A linha principal é a reivindicação atômica do evento inteiro. Repetir a
    # conclusão após reordenar o fluxo não pode criar etapas extras ou duplicadas.
    flows = [primary] + [flow for flow in flows if flow['id'] != primary['id']]
    now = time.time()
    for flow in flows:
        destination = recipient if flow['audience'] == 'internal' else customer_email
        job_id = event_id if flow['id'] == primary['id'] else event_id + ':' + flow['id']
        state, error, code = ('pending' if configured() and destination else 'awaiting_configuration'), '', ''
        if not flow['enabled']:
            state = 'paused'
        elif not config['enabled'] and mail_settings.ready(config, False):
            state = 'paused'
        if flow['audience'] == 'client' and not valid_email(destination):
            state, error, code = 'skipped', 'O cadastro não contém um e-mail de contato válido para esta etapa.', 'recipient_missing'
            destination = ''
        elif not destination:
            state, error, code = 'skipped', 'O aviso interno não possui destinatário nesta versão do formulário.', 'recipient_missing'
        payload = message(title, flow, config, brand)
        inserted = conn.execute('INSERT OR IGNORE INTO briefing_mail (id,token,title,recipient,state,created,updated,attempts,error,payload,flow_id,audience,next_attempt,error_code) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', (job_id, token, title, destination, state, now, now, 0, error, json.dumps(payload), flow['id'], flow['audience'], now + flow['delayMinutes'] * 60, code)).rowcount
        if flow['id'] == primary['id'] and not inserted:
            return status(conn, event_id)
    return status(conn, event_id)


def queue_test(conn, recipient, config):
    if not valid_email(recipient):
        raise ValueError('Informe um destinatário válido para o teste.')
    if not mail_settings.ready(config, False):
        raise ValueError('Cadastre a chave da API e o remetente antes de testar.')
    import uuid
    job_id, now = 'test:' + uuid.uuid4().hex, time.time()
    flow = {'subject': 'Teste de envio · {empresa}', 'text': 'A conexão de e-mail do sistema foi testada com sucesso.\n\nEste é um envio de teste solicitado no painel.\n{empresa}', 'audience': 'internal'}
    payload = message('Cliente de exemplo', flow, config)
    conn.execute('INSERT INTO briefing_mail (id,token,title,recipient,state,created,updated,attempts,error,payload,flow_id,audience,next_attempt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', (job_id, '', 'Teste de integração', recipient, 'pending', now, now, 0, '', json.dumps(payload), '__test__', 'internal', now))
    return job_id


def status(conn, event_id):
    row = conn.execute('SELECT id,state,updated,provider,delivery,attempts,error,next_attempt FROM briefing_mail WHERE id=?', (event_id,)).fetchone()
    return {'id': row[0], 'state': row[1], 'updated': row[2], 'provider': row[3], 'delivery': row[4], 'attempts': row[5], 'error': row[6], 'nextAttempt': row[7]} if row else None


def latest(conn, token):
    row = conn.execute('SELECT id FROM briefing_mail WHERE token=? ORDER BY CASE WHEN id=? THEN 0 ELSE 1 END,created DESC LIMIT 1', (token, 'submitted:' + token)).fetchone()
    return status(conn, row[0]) if row else None


def send(title, recipient, event_id, payload=None, config=None):
    config = config or mail_settings.load()
    payload = payload or message(title, mail_settings.DEFAULT_FLOWS[0], config)
    payload.setdefault('from', config['from'])
    payload.setdefault('to', [recipient])
    if config['provider'] == 'resend':
        return resend_client.send(payload, config['apiKey'], event_id)
    email = EmailMessage()
    email['From'], email['To'], email['Subject'] = payload['from'], recipient, payload['subject']
    email['Message-ID'] = '<' + hashlib.sha256(event_id.encode()).hexdigest() + '@' + parseaddr(payload['from'])[1].split('@')[-1] + '>'
    if payload.get('reply_to'):
        email['Reply-To'] = payload['reply_to']
    email.set_content(payload['text'])
    email.add_alternative(payload['html'], subtype='html')
    mode = os.environ.get('FIZGO_SMTP_MODE', 'starttls')
    if mode not in ('ssl', 'starttls'):
        raise resend_client.DeliveryError('Use SMTP com SSL ou STARTTLS.', 'smtp_configuration')
    host = os.environ['FIZGO_SMTP_HOST']
    port = int(os.environ.get('FIZGO_SMTP_PORT', '465' if mode == 'ssl' else '587'))
    context = ssl.create_default_context()
    client = smtplib.SMTP_SSL(host, port, timeout=12, context=context) if mode == 'ssl' else smtplib.SMTP(host, port, timeout=12)
    with client:
        if mode == 'starttls':
            client.ehlo()
            client.starttls(context=context)
            client.ehlo()
        if os.environ.get('FIZGO_SMTP_USER'):
            client.login(os.environ['FIZGO_SMTP_USER'], os.environ.get('FIZGO_SMTP_PASSWORD', ''))
        if client.send_message(email):
            raise resend_client.DeliveryError('O servidor SMTP recusou o destinatário.', 'smtp_recipient')
    return ''


EVENT_STATES = {'email.sent': 'sent', 'email.delivered': 'delivered', 'email.delivery_delayed': 'delivery_delayed', 'email.bounced': 'bounced', 'email.complained': 'complained', 'email.failed': 'failed', 'email.suppressed': 'suppressed', 'email.opened': 'opened', 'email.clicked': 'clicked'}
EVENT_RANK = {'sent': 1, 'delivery_delayed': 2, 'delivered': 3, 'opened': 3, 'clicked': 3, 'failed': 4, 'bounced': 5, 'suppressed': 6, 'complained': 7}


def apply_delivery(conn, provider_id, event_type, occurred):
    target = EVENT_STATES.get(event_type)
    if not target:
        return
    rows = conn.execute('SELECT id,delivery,event_time FROM briefing_mail WHERE provider_id=? AND provider=?', (provider_id, 'resend')).fetchall()
    for job_id, previous, previous_time in rows:
        if EVENT_RANK.get(target, 0) < EVENT_RANK.get(previous, 0) or (occurred < previous_time and EVENT_RANK.get(target, 0) <= EVENT_RANK.get(previous, 0)):
            continue
        conn.execute('UPDATE briefing_mail SET state=?,delivery=?,event_time=?,updated=? WHERE id=?', (target, target, occurred, time.time(), job_id))
        if target in ('bounced', 'complained', 'suppressed'):
            conn.execute("UPDATE briefing_mail SET state='suppressed',error='O provedor recusou este endereço ou registrou uma reclamação. Etapas pendentes foram interrompidas.',error_code='recipient_suppressed',updated=? WHERE recipient=(SELECT recipient FROM briefing_mail WHERE id=?) AND state IN ('pending','error','awaiting_configuration','paused')", (time.time(), job_id))


def recover(conn):
    now = time.time()
    conn.execute("UPDATE briefing_mail SET state='pending' WHERE state='sending' AND updated<? AND provider='resend' AND first_attempt>? AND attempts<5", (now - 120, now - 23 * 3600))
    conn.execute("UPDATE briefing_mail SET state='needs_review',error='O envio interrompido precisa de conferência antes de uma nova tentativa.',error_code='uncertain_send' WHERE state='sending' AND updated<?", (now - 120,))


def drain(db, only_event=None, test=False):
    config = mail_settings.load()
    if not (mail_settings.ready(config, False) if test else configured()):
        return
    with db() as conn:
        recover(conn)
        active_ids = [flow['id'] for flow in config['flows'] if flow['enabled']]
        allowed = active_ids + (['__test__'] if test else [])
        if active_ids:
            placeholders = ','.join('?' for _ in active_ids)
            conn.execute("UPDATE briefing_mail SET state='paused' WHERE state IN ('pending','error','awaiting_configuration') AND flow_id!='__test__' AND flow_id NOT IN (" + placeholders + ")", active_ids)
        else:
            conn.execute("UPDATE briefing_mail SET state='paused' WHERE state IN ('pending','error','awaiting_configuration') AND flow_id!='__test__'")
        if not allowed:
            return
        sql = "SELECT id,title,recipient,payload,flow_id,provider,first_attempt,attempts FROM briefing_mail WHERE state IN ('pending','error','awaiting_configuration','paused') AND attempts<5 AND next_attempt<=? AND updated<?"
        params = [time.time(), time.time() if only_event else time.time() - 1]
        sql += ' AND flow_id IN (' + ','.join('?' for _ in allowed) + ')'
        params.extend(allowed)
        if only_event:
            sql += ' AND id=?'
            params.append(only_event)
        rows = conn.execute(sql + ' ORDER BY created LIMIT 10', params).fetchall()
    for event_id, title, recipient, stored, flow_id, provider, started, attempts in rows:
        config = mail_settings.load()
        if not (mail_settings.ready(config, False) if test else configured()):
            break
        flow = next((f for f in config['flows'] if f['id'] == flow_id), None)
        if flow_id == '__test__' and not test:
            continue
        if flow_id != '__test__' and (not flow or not flow['enabled']):
            with db() as conn:
                conn.execute("UPDATE briefing_mail SET state='paused' WHERE id=? AND state IN ('pending','error','awaiting_configuration','paused')", (event_id,))
            continue
        if not valid_email(recipient):
            with db() as conn:
                conn.execute("UPDATE briefing_mail SET state='skipped',error='Destinatário ausente ou inválido.',error_code='recipient_missing' WHERE id=? AND state IN ('pending','error','awaiting_configuration','paused')", (event_id,))
            continue
        if started and time.time() - started >= 23 * 3600:
            with db() as conn:
                conn.execute("UPDATE briefing_mail SET state='needs_review',error='Confira o envio no provedor antes de tentar novamente.',error_code='retry_window_expired' WHERE id=? AND state IN ('pending','error','awaiting_configuration','paused')", (event_id,))
            continue
        if provider and provider != config['provider']:
            with db() as conn:
                conn.execute("UPDATE briefing_mail SET state='needs_review',error='O provedor mudou após a primeira tentativa. Confira o envio original.',error_code='provider_changed' WHERE id=? AND state IN ('pending','error','awaiting_configuration','paused')", (event_id,))
            continue
        payload = json.loads(stored) if stored else message(title, flow or mail_settings.DEFAULT_FLOWS[0], config)
        if not started:
            payload.update({'from': config['from'], 'to': [recipient]})
            if config['replyTo']:
                payload['reply_to'] = config['replyTo']
            if config['provider'] == 'resend':
                payload['tags'] = [{'name': 'event', 'value': hashlib.sha256(event_id.encode()).hexdigest()}]
        now = time.time()
        with db() as conn:
            claimed = conn.execute("UPDATE briefing_mail SET state='sending',updated=?,attempts=attempts+1,payload=?,provider=?,first_attempt=CASE WHEN first_attempt=0 THEN ? ELSE first_attempt END WHERE id=? AND state IN ('pending','error','awaiting_configuration','paused') AND attempts<5", (now, json.dumps(payload), config['provider'], now, event_id)).rowcount
        if not claimed:
            continue
        try:
            provider_id = send(title, recipient, event_id, payload=payload, config=config) or ''
            with db() as conn:
                conn.execute("UPDATE briefing_mail SET state='sent',error='',error_code='',provider_id=?,delivery='sent',updated=? WHERE id=?", (provider_id, time.time(), event_id))
                for kind, occurred in conn.execute('SELECT type,occurred FROM mail_events WHERE email_id=? ORDER BY occurred', (provider_id,)).fetchall():
                    apply_delivery(conn, provider_id, kind, occurred)
        except Exception as error:
            known = isinstance(error, resend_client.DeliveryError)
            retry = error.retryable if known else config['provider'] == 'smtp'
            wait = max(30 * (2 ** attempts), error.retry_after if known else 0)
            state = 'error' if retry and attempts + 1 < 5 else 'failed'
            explanation = str(error) if known else 'O provedor não confirmou o envio. Confira a configuração.'
            code = error.code if known else 'provider_error'
            with db() as conn:
                conn.execute('UPDATE briefing_mail SET state=?,error=?,error_code=?,next_attempt=?,updated=? WHERE id=?', (state, explanation, code, time.time() + wait, time.time(), event_id))


def outbox(conn):
    columns = ['id', 'title', 'recipient', 'state', 'created', 'updated', 'attempts', 'error', 'provider', 'providerId', 'flowId', 'audience', 'nextAttempt', 'delivery', 'subject']
    rows = conn.execute("SELECT id,title,recipient,state,created,updated,attempts,error,provider,provider_id,flow_id,audience,next_attempt,delivery,payload FROM briefing_mail ORDER BY created DESC LIMIT 100").fetchall()
    result = []
    for row in rows:
        values = list(row)
        values[-1] = json.loads(values[-1]).get('subject', '') if values[-1] else ''
        result.append(dict(zip(columns, values)))
    return result
