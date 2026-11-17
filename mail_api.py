"""Painel local de e-mail e endpoint público assinado do Resend."""
import json
import sqlite3
import time
from urllib.parse import urlparse
import briefing_mail
import mail_settings
import mail_webhooks
import resend_client


def handle(handler, method, db, local_agency):
    path = urlparse(handler.path).path
    if not path.startswith('/api/email/'):
        return False
    def respond(code, data):
        handler.responder(code, data)
        return True
    try:
        webhook = path == '/api/email/resend/webhook'
        if not webhook and not local_agency(handler):
            return respond(403, {'erro': 'A configuração de e-mail exige o acesso local da empresa.'})
        body, raw = {}, b''
        if method == 'POST':
            origin = handler.headers.get('Origin')
            if not webhook and origin and urlparse(origin).netloc != handler.headers.get('Host'):
                return respond(403, {'erro': 'Origem não autorizada.'})
            size = int(handler.headers.get('Content-Length', 0))
            if size <= 0 or size > (262144 if webhook else 250000):
                return respond(413, {'erro': 'Envio excede o limite.'})
            raw = handler.rfile.read(size)
            if not webhook:
                body = json.loads(raw)
                if not isinstance(body, dict):
                    raise ValueError('Formato inválido.')
        if webhook:
            if method != 'POST':
                return respond(405, {'erro': 'Método não permitido.'})
            secret = mail_settings.load().get('webhookSecret', '')
            if not secret:
                return respond(503, {'erro': 'Webhook ainda não configurado.'})
            message_id, event = mail_webhooks.verify(raw, handler.headers, secret)
            with db() as conn:
                accepted = mail_webhooks.consume(conn, message_id, event)
            return respond(200, {'ok': True, 'processed': accepted})
        if path == '/api/email/status' and method == 'GET':
            config = mail_settings.public()
            with db() as conn:
                stats = dict(conn.execute('SELECT state,COUNT(*) FROM briefing_mail GROUP BY state').fetchall())
                rows = briefing_mail.outbox(conn)
            return respond(200, {'config': config, 'stats': stats, 'outbox': rows})
        if path == '/api/email/config' and method == 'POST':
            return respond(200, {'config': mail_settings.save(body)})
        if path == '/api/email/preview' and method == 'POST':
            config = mail_settings.load()
            flow = mail_settings.clean_flows([body.get('flow')])[0]
            if isinstance(body.get('brandName'), str) and 0 < len(body['brandName']) <= 500:
                config['brandName'] = body['brandName']
            return respond(200, briefing_mail.message('Cliente de exemplo', flow, config))
        if path == '/api/email/test' and method == 'POST':
            config = mail_settings.load()
            with db() as conn:
                event_id = briefing_mail.queue_test(conn, body.get('to', ''), config)
            briefing_mail.drain(db, only_event=event_id, test=True)
            with db() as conn:
                return respond(200, {'notification': briefing_mail.status(conn, event_id)})
        if path in ('/api/email/retry', '/api/email/cancel', '/api/email/sync') and method == 'POST':
            event_id = body.get('id', '')
            if not isinstance(event_id, str) or len(event_id) > 400:
                raise ValueError('Identificador inválido.')
            with db() as conn:
                row = conn.execute('SELECT state,first_attempt,attempts,flow_id,provider,provider_id FROM briefing_mail WHERE id=?', (event_id,)).fetchone()
                if not row:
                    return respond(404, {'erro': 'Envio não encontrado.'})
                if path.endswith('/cancel'):
                    changed = conn.execute("UPDATE briefing_mail SET state='cancelled',updated=? WHERE id=? AND state IN ('pending','error','awaiting_configuration','paused')", (time.time(), event_id)).rowcount
                    if not changed:
                        return respond(409, {'erro': 'Somente mensagens ainda na fila podem ser canceladas.'})
                elif path.endswith('/retry'):
                    if row[0] != 'error' or row[2] >= 5 or (row[1] and time.time() - row[1] >= 23 * 3600):
                        return respond(409, {'erro': 'Este envio precisa de conferência, não de nova tentativa automática.'})
                    conn.execute("UPDATE briefing_mail SET state='pending',next_attempt=0,updated=0 WHERE id=?", (event_id,))
                else:
                    if row[4] != 'resend' or not row[5]:
                        return respond(409, {'erro': 'Este envio ainda não tem um identificador Resend.'})
                    result = resend_client.retrieve(row[5], mail_settings.load()['apiKey'])
                    kind = 'email.' + str(result.get('last_event', '')).removeprefix('email.')
                    briefing_mail.apply_delivery(conn, row[5], kind, time.time())
            if path.endswith('/retry'):
                briefing_mail.drain(db, only_event=event_id, test=row[3] == '__test__')
            with db() as conn:
                return respond(200, {'notification': briefing_mail.status(conn, event_id)})
        return respond(404, {'erro': 'Rota de e-mail inexistente.'})
    except resend_client.DeliveryError as error:
        return respond(502, {'erro': str(error), 'code': error.code})
    except json.JSONDecodeError:
        return respond(400, {'erro': 'Formato JSON inválido.'})
    except ValueError as error:
        return respond(400, {'erro': str(error)})
    except (KeyError, TypeError, UnicodeError):
        return respond(400, {'erro': 'Confira os dados informados e a assinatura, quando aplicável.'})
    except (OSError, sqlite3.Error):
        return respond(503, {'erro': 'Não foi possível atualizar o e-mail agora. Tente novamente.'})
