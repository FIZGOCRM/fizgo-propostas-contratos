"""Ficha pública isolada do estado interno. Token de envio e segredo de leitura distintos."""
from contextlib import contextmanager
import datetime
import hashlib
import json
import os
import re
import secrets
import sqlite3
import threading
import time
import urllib.parse
from pathlib import Path
import briefing_mail
import mail_settings
from briefing_files import clean_file, upgrade_logo_questions


def clean_branding(value):
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError('Identidade do formulário inválida.')
    result = {}
    for key in ('empresa', 'tituloBoasVindas', 'textoBoasVindas', 'botaoInicio', 'tituloConclusao', 'textoConclusao', 'rodape'):
        item = value.get(key, '')
        if not isinstance(item, str) or len(item) > 3000:
            raise ValueError('Texto da identidade inválido.')
        result[key] = item
    for key in ('cor', 'fundo'):
        item = value.get(key, '')
        if not isinstance(item, str) or (item and not re.fullmatch(r'#[0-9A-Fa-f]{6}', item)):
            raise ValueError('Cor inválida.')
        result[key] = item
    font = value.get('fonte', 'Nunito')
    if font not in ('Nunito', 'Plus Jakarta Sans', 'Poppins', 'Arial'):
        raise ValueError('Fonte inválida.')
    result['fonte'] = font
    logo = value.get('logo', '')
    if not isinstance(logo, str) or len(logo) > 2100000 or (logo and not re.fullmatch(r'data:image/(?:png|jpeg|webp|gif|svg\+xml);base64,[a-zA-Z0-9+/=\s]+', logo)):
        raise ValueError('Logo inválido.')
    result['logo'] = logo
    return result


@contextmanager
def db():
    folder = Path(os.environ.get('FIZGO_PRIVATE_DIR', Path(__file__).parent / '.private'))
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    conn = sqlite3.connect(folder / 'briefings.sqlite3', timeout=10)
    conn.execute('CREATE TABLE IF NOT EXISTS briefings (token TEXT PRIMARY KEY, secret TEXT, payload TEXT, answers TEXT, created REAL, submitted REAL, updated REAL)')
    if 'updated' not in [row[1] for row in conn.execute('PRAGMA table_info(briefings)')]:
        conn.execute('ALTER TABLE briefings ADD COLUMN updated REAL')
    conn.execute('CREATE TABLE IF NOT EXISTS briefing_mail (id TEXT PRIMARY KEY, token TEXT, title TEXT, recipient TEXT, state TEXT, created REAL, updated REAL, attempts INTEGER, error TEXT)')
    briefing_mail.ensure_schema(conn)
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def local_agency(handler):
    try:
        host = urllib.parse.urlparse('http://' + handler.headers.get('Host', '')).hostname
    except ValueError:
        return False
    return handler.client_address[0] in ('127.0.0.1', '::1') and host in ('localhost', '127.0.0.1', '::1')


def valid_id(value):
    return isinstance(value, str) and bool(re.fullmatch(r'[a-zA-Z0-9_]{1,80}', value)) and value not in ('__proto__', 'constructor', 'prototype')


def validate_schema(questions):
    if not isinstance(questions, list) or not 1 <= len(questions) <= 60:
        raise ValueError('Use entre 1 e 60 perguntas ativas.')
    ids = set()
    for q in questions:
        if not isinstance(q, dict) or not valid_id(q.get('id')) or q['id'] in ids or not isinstance(q.get('label'), str) or not q['label'].strip() or len(q['label']) > 2000 or q.get('type') not in ('textarea', 'select', 'group', 'repeat', 'file'):
            raise ValueError('Pergunta inválida ou identificador repetido.')
        if q['type'] == 'select' and (not isinstance(q.get('options'), list) or not 1 <= len(q['options']) <= 26 or not all(isinstance(o, str) and 0 < len(o) <= 500 for o in q['options'])):
            raise ValueError('Opções inválidas.')
        if q['type'] in ('group', 'repeat'):
            fields = q.get('fields')
            if not isinstance(fields, list) or not 1 <= len(fields) <= 20:
                raise ValueError('Campos agrupados inválidos.')
            field_ids = set()
            for field in fields:
                if not isinstance(field, dict) or not valid_id(field.get('id')) or field['id'] in field_ids or not isinstance(field.get('label'), str) or not field['label'] or field.get('type') not in ('text', 'email', 'tel', 'date', 'cnpj', 'file'):
                    raise ValueError('Campo inválido.')
                field_ids.add(field['id'])
                if 'required' in field and not isinstance(field['required'], bool):
                    raise ValueError('Obrigatoriedade do campo inválida.')
        ids.add(q['id'])
    for q in questions:
        if 'required' in q and not isinstance(q['required'], bool):
            raise ValueError('Obrigatoriedade da pergunta inválida.')
        if 'enabled' in q and not isinstance(q['enabled'], bool):
            raise ValueError('Estado da pergunta inválido.')
        if q.get('when') is not None and (not isinstance(q['when'], dict) or q['when'].get('id') not in ids or not isinstance(q['when'].get('equals'), str)):
            raise ValueError('Condição inválida.')
    for q in questions:
        seen, parent = {q['id']}, q
        while parent.get('when'):
            parent_id = parent['when']['id']
            if parent_id in seen:
                raise ValueError('As condições não podem formar um ciclo.')
            seen.add(parent_id)
            parent = next(item for item in questions if item['id'] == parent_id)


def visible_questions(questions, answers):
    by_id = {q['id']: q for q in questions}
    def visible(q, seen):
        if q.get('enabled') is False or q['id'] in seen:
            return False
        condition = q.get('when')
        if not condition:
            return True
        parent = by_id.get(condition['id'])
        return bool(parent and answers.get(parent['id']) == condition['equals'] and visible(parent, seen | {q['id']}))
    return [q for q in questions if visible(q, set())]


def clean_field(field, value, partial):
    if field.get('type') == 'file':
        return clean_file(value, field.get('required') and not partial)
    if not isinstance(value, str) or len(value) > 4000:
        raise ValueError('Valor inválido: ' + field['label'])
    value = value.strip()
    if not partial:
        if field.get('required') and not value:
            raise ValueError('Preencha: ' + field['label'])
        if value:
            kind = field.get('type')
            if kind == 'email' and not briefing_mail.valid_email(value):
                raise ValueError('Confira o e-mail: ' + field['label'])
            if kind == 'tel' and len(re.sub(r'\D', '', value)) < 10:
                raise ValueError('Confira o telefone: ' + field['label'])
            if kind == 'cnpj' and not re.fullmatch(r'[A-Z0-9]{12}\d{2}', re.sub(r'[^a-zA-Z0-9]', '', value).upper()):
                raise ValueError('Confira o CNPJ.')
            if kind == 'date':
                date = datetime.date.fromisoformat(value)
                if date.isoformat() != value or date > datetime.date.today():
                    raise ValueError('Confira a data: ' + field['label'])
    return value


def clean_answers(questions, answers, partial=False):
    if not isinstance(answers, dict):
        raise ValueError('Respostas inválidas.')
    answers = {key: value.strip() if isinstance(value, str) else value for key, value in answers.items()}
    clean = {}
    for q in visible_questions(questions, answers):
        value = answers.get(q['id'], {} if q['type'] in ('group', 'repeat') else '')
        if q['type'] in ('group', 'repeat'):
            if value in ('', None):
                value = {}
            if not isinstance(value, dict):
                raise ValueError('Revise: ' + q['label'])
            rows = value.get('items', []) if q['type'] == 'repeat' else [value]
            if not isinstance(rows, list) or len(rows) > 10 or any(not isinstance(row, dict) for row in rows):
                raise ValueError('Proprietários inválidos.')
            present = any(bool(row.get(f['id'])) and str(row[f['id']]).strip() for row in rows for f in q['fields'])
            # Blocos opcionais podem ser inteiramente ignorados, mas devem ser válidos se iniciados.
            must_validate = not partial and (q.get('required') or present)
            if q.get('required') and not partial and not rows:
                raise ValueError('Adicione um proprietário.')
            if q.get('required') and not partial and not present:
                raise ValueError('Preencha: ' + q['label'])
            result = [{f['id']: clean_field(f, row.get(f['id'], ''), not must_validate) for f in q['fields']} for row in rows]
            clean[q['id']] = {'items': result} if q['type'] == 'repeat' else result[0]
        else:
            value = clean_field({'label': q['label'], 'required': q.get('required'), 'type': q['type']}, value, partial)
            if q['type'] == 'select' and value and value not in q['options']:
                raise ValueError('Escolha uma das opções: ' + q['label'])
            clean[q['id']] = value
    return clean


def progress(questions, answers):
    active = visible_questions(questions, answers)
    done = 0
    for q in active:
        value = answers.get(q['id'])
        if value:
            try:
                if q['type'] in ('group', 'repeat'):
                    clean_answers([dict(q, required=True, when=None)], {q['id']: value})
                    if not any(str(v).strip() for row in (value.get('items', []) if q['type'] == 'repeat' else [value]) for v in row.values()):
                        continue
                done += 1
            except (ValueError, TypeError):
                pass
    return {'done': done, 'total': len(active), 'percent': round(done / len(active) * 100) if active else 0}


def handle(handler, method):
    path = urllib.parse.urlparse(handler.path).path
    if not path.startswith('/api/briefings'):
        return False
    def respond(code, value):
        handler.responder(code, value)
        return True
    try:
        if method == 'POST':
            origin = handler.headers.get('Origin')
            if origin and urllib.parse.urlparse(origin).netloc != handler.headers.get('Host'):
                return respond(403, {'erro': 'Origem não autorizada.'})
            size = int(handler.headers.get('Content-Length', '0'))
            if size <= 0 or size > 3000000:
                return respond(413, {'erro': 'Envio excede o limite.'})
            body = json.loads(handler.rfile.read(size))
            if not isinstance(body, dict):
                raise ValueError('Formato inválido.')
        with db() as conn:
            if path == '/api/briefings/notify-local' and method == 'POST':
                if not local_agency(handler):
                    return respond(403, {'erro': 'Acesso local da agência necessário.'})
                event_id = body.get('eventId', '')
                if not isinstance(event_id, str) or not 1 <= len(event_id) <= 200:
                    raise ValueError('Evento inválido.')
                notice = briefing_mail.queue(conn, event_id, body.get('title', 'Cliente'), body.get('notifyTo', ''), customer_email=body.get('clientEmail', ''), brand=body.get('brandName', ''))
                return respond(200, {'notification': notice})
            if path == '/api/briefings/mail-status' and method == 'GET':
                if not local_agency(handler):
                    return respond(403, {'erro': 'Acesso local necessário.'})
                event_id = urllib.parse.parse_qs(urllib.parse.urlparse(handler.path).query).get('event', [''])[0]
                return respond(200, {'notification': briefing_mail.status(conn, event_id)})
            if path == '/api/briefings/status' and method == 'GET':
                if not local_agency(handler):
                    return respond(403, {'erro': 'Acesso local necessário.'})
                settings = mail_settings.load()
                return respond(200, {'smtpReady': settings['provider'] == 'smtp' and briefing_mail.configured(), 'emailReady': briefing_mail.configured(), 'provider': settings['provider'], 'recipientConfigured': briefing_mail.valid_email(settings['notifyTo'])})
            if path == '/api/briefings' and method == 'POST':
                if not local_agency(handler):
                    return respond(403, {'erro': 'Crie o link pelo acesso local da agência.'})
                questions = body.get('questions')
                validate_schema(questions)
                recipient = body.get('notifyTo', os.environ.get('FIZGO_NOTIFY_TO', ''))
                if recipient and not briefing_mail.valid_email(recipient):
                    raise ValueError('E-mail interno inválido.')
                payload = {'title': str(body.get('title', 'Ficha de entrada'))[:200], 'questions': questions, 'notice': str(body.get('notice', ''))[:3000], 'notifyTo': recipient, 'branding': clean_branding(body.get('branding'))}
                if not payload['notice'].strip():
                    raise ValueError('Informe a finalidade e o contato de privacidade.')
                token, secret = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
                conn.execute('INSERT INTO briefings (token,secret,payload,answers,created,submitted,updated) VALUES (?,?,?,?,?,?,?)', (token, hashlib.sha256(secret.encode()).hexdigest(), json.dumps(payload), None, time.time(), None, None))
                return respond(201, {'token': token, 'secret': secret})
            parts = path.split('/')
            if len(parts) != 4:
                return respond(404, {'erro': 'Link inválido.'})
            token = parts[3]
            row = conn.execute('SELECT secret,payload,answers,created,submitted,updated FROM briefings WHERE token=?', (token,)).fetchone()
            if not row:
                return respond(404, {'erro': 'Link inexistente.'})
            payload = json.loads(row[1])
            if not row[4] and time.time() - row[3] <= 30 * 86400 and upgrade_logo_questions(payload['questions']):
                conn.execute('UPDATE briefings SET payload=? WHERE token=?', (json.dumps(payload), token))
            if method == 'GET':
                secret = handler.headers.get('X-Briefing-Secret', '')
                if secret:
                    if not secrets.compare_digest(hashlib.sha256(secret.encode()).hexdigest(), row[0]):
                        return respond(403, {'erro': 'Acesso inválido.'})
                    try:
                        after = float(handler.headers.get('X-Briefing-Updated', '0'))
                    except (ValueError, TypeError):
                        after = 0
                    if after > 0 and row[5] and after >= row[5]:
                        return respond(200, {'answers': None, 'unchanged': True, 'submitted': row[4], 'updated': row[5], 'notification': briefing_mail.latest(conn, token)})
                    answers = json.loads(row[2]) if row[2] else None
                    return respond(200, {'answers': answers, 'submitted': row[4], 'updated': row[5], 'questions': payload['questions'], 'progress': progress(payload['questions'], answers or {}), 'notification': briefing_mail.latest(conn, token)})
                if time.time() - row[3] > 30 * 86400:
                    return respond(404, {'erro': 'Link expirado (30 dias).'})
                # O link de preenchimento nunca devolve os dados cadastrais já recebidos.
                return respond(200, {'title': payload['title'], 'questions': payload['questions'], 'notice': payload['notice'], 'submitted': bool(row[4]), 'branding': payload.get('branding', {})})
            if method == 'POST':
                if time.time() - row[3] > 30 * 86400:
                    return respond(404, {'erro': 'Link expirado (30 dias).'})
                if row[4]:
                    return respond(409, {'erro': 'Este formulário já foi enviado.'})
                if body.get('consent') is not True:
                    raise ValueError('Confirme a finalidade do envio.')
                partial = body.get('action') == 'draft'
                clean = clean_answers(payload['questions'], body.get('answers'), partial)
                now = time.time()
                # Revisões por formulário impedem que um rascunho atrasado sobrescreva o envio final.
                changed = conn.execute('UPDATE briefings SET answers=?,submitted=?,updated=? WHERE token=? AND submitted IS NULL', (json.dumps(clean), None if partial else now, now, token)).rowcount
                if not changed:
                    return respond(409, {'erro': 'Este formulário já foi enviado.'})
                contact = clean.get('cadastro_responsavel', {})
                customer_email = contact.get('email', '') if isinstance(contact, dict) else ''
                notice = None if partial else briefing_mail.queue(conn, 'submitted:' + token, payload['title'], payload.get('notifyTo', ''), token, customer_email=customer_email, brand=payload.get('branding', {}).get('empresa', ''))
                return respond(200, {'ok': True, 'progress': progress(payload['questions'], clean), 'notification': notice})
        return respond(405, {'erro': 'Método não permitido.'})
    except (ValueError, KeyError, TypeError) as error:
        return respond(400, {'erro': str(error) if isinstance(error, ValueError) else 'Dados inválidos.'})
    except (sqlite3.Error, OSError):
        return respond(503, {'erro': 'Não foi possível salvar agora. Tente novamente.'})


def start_worker():
    try:
        with db() as conn:
            briefing_mail.recover(conn)
    except (sqlite3.Error, OSError):
        pass  # A API informa indisponibilidade; o servidor do aplicativo continua acessível.
    def work():
        while True:
            try:
                briefing_mail.drain(db)
            except Exception:
                pass  # O próximo ciclo tenta de novo sem expor dados ou credenciais no log.
            time.sleep(30)
    threading.Thread(target=work, daemon=True).start()
