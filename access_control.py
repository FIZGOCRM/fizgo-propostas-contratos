"""Acesso administrativo local: senha derivada, sessões e recuperação por código."""
from contextlib import contextmanager
from http.cookies import SimpleCookie, CookieError
from pathlib import Path
import hashlib
import json
import os
import posixpath
import re
import secrets
import sqlite3
import time
from urllib.parse import unquote, urlsplit, quote

COOKIE = 'fizgo_session'
ITERATIONS = 600_000
SESSION_SECONDS = 8 * 3600
IDLE_SECONDS = 2 * 3600
PUBLIC_FILES = {'/login.html', '/briefing.html', '/assets/favicon.svg'}


@contextmanager
def database():
    folder = Path(os.environ.get('FIZGO_PRIVATE_DIR', Path(__file__).parent / '.private'))
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    file = folder / 'access.sqlite3'
    conn = sqlite3.connect(file, timeout=10)
    try:
        os.chmod(file, 0o600)
        conn.execute('CREATE TABLE IF NOT EXISTS account (id INTEGER PRIMARY KEY CHECK(id=1), username TEXT NOT NULL, password TEXT NOT NULL, recovery TEXT NOT NULL, updated REAL NOT NULL)')
        conn.execute('CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, created REAL NOT NULL, seen REAL NOT NULL)')
        conn.execute('CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, updated REAL NOT NULL, blocked REAL NOT NULL)')
        with conn:
            yield conn
    finally:
        conn.close()


def digest(value):
    return hashlib.sha256(value.encode('utf-8')).hexdigest()


def password_hash(password):
    salt = secrets.token_bytes(16)
    derived = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, ITERATIONS)
    return f'pbkdf2_sha256${ITERATIONS}${salt.hex()}${derived.hex()}'


def password_matches(password, encoded):
    try:
        algorithm, iterations, salt, expected = encoded.split('$')
        if algorithm != 'pbkdf2_sha256' or not 100_000 <= int(iterations) <= 2_000_000:
            return False
        actual = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), bytes.fromhex(salt), int(iterations)).hex()
        return secrets.compare_digest(actual, expected)
    except (ValueError, TypeError, AttributeError):
        return False


def validate_password(value):
    if not isinstance(value, str) or not 12 <= len(value) <= 128 or len(value.encode('utf-8')) > 512:
        raise ValueError('Use uma senha de 12 a 128 caracteres. Uma frase é uma boa opção.')
    if not value.strip():
        raise ValueError('Escolha uma senha que não seja composta somente por espaços.')
    return value


def validate_username(value):
    if not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9@._+\-]{3,100}', value.strip()):
        raise ValueError('Use um usuário ou e-mail com 3 a 100 caracteres, sem espaços.')
    return value.strip()


def cookie_token(handler):
    try:
        cookies = SimpleCookie()
        cookies.load(handler.headers.get('Cookie', ''))
        value = cookies[COOKIE].value if COOKIE in cookies else ''
        return value if re.fullmatch(r'[A-Za-z0-9_-]{43}', value) else ''
    except CookieError:
        return ''


def secure_cookie():
    return os.environ.get('FIZGO_SECURE_COOKIES', '').lower() in ('true', '1', 'yes')


def session_cookie(token='', clear=False):
    return f'{COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={0 if clear else SESSION_SECONDS}' + ('; Secure' if secure_cookie() else '')


def session_account(conn, handler, touch=False):
    token = cookie_token(handler)
    if not token:
        return None
    key, now = digest(token), time.time()
    row = conn.execute('SELECT created,seen FROM sessions WHERE token=?', (key,)).fetchone()
    if not row:
        return None
    if row[0] + SESSION_SECONDS <= now or row[1] + IDLE_SECONDS <= now:
        conn.execute('DELETE FROM sessions WHERE token=?', (key,))
        return None
    account = conn.execute('SELECT username FROM account WHERE id=1').fetchone()
    if not account:
        return None
    if touch and now - row[1] >= 30:
        conn.execute('UPDATE sessions SET seen=? WHERE token=?', (now, key))
    return {'username': account[0], 'expiresAt': row[0] + SESSION_SECONDS}


def new_session(conn, handler):
    now = time.time()
    conn.execute('DELETE FROM sessions WHERE created<=? OR seen<=? OR token=?', (now - SESSION_SECONDS, now - IDLE_SECONDS, digest(cookie_token(handler))))
    token = secrets.token_urlsafe(32)
    conn.execute('INSERT INTO sessions VALUES (?,?,?)', (digest(token), now, now))
    return token


def new_recovery():
    raw = secrets.token_hex(16).upper()
    return '-'.join(raw[i:i + 4] for i in range(0, len(raw), 4))


def recovery_digest(value):
    return digest(re.sub(r'[\s-]', '', value).upper())


def retry_after(conn, key):
    row = conn.execute('SELECT blocked FROM attempts WHERE key=?', (key,)).fetchone()
    remaining = row[0] - time.time() if row else 0
    return int(remaining) + 1 if remaining > 0 else 0


def fail_attempt(conn, key):
    now = time.time()
    row = conn.execute('SELECT count,updated FROM attempts WHERE key=?', (key,)).fetchone()
    count = row[0] + 1 if row and now - row[1] < 3600 else 1
    block = min(900, 30 * 2 ** min(count - 5, 5)) if count >= 5 else 0
    conn.execute('INSERT OR REPLACE INTO attempts VALUES (?,?,?,?)', (key, count, now, now + block))


def same_origin(handler):
    if handler.headers.get('Sec-Fetch-Site') == 'cross-site':
        return False
    origin = handler.headers.get('Origin')
    if not origin:
        return True
    try:
        parsed = urlsplit(origin)
        return parsed.scheme in ('http', 'https') and parsed.netloc == handler.headers.get('Host')
    except ValueError:
        return False


def respond(handler, code, data, cookie=None, retry=None):
    body = json.dumps(data, ensure_ascii=False).encode('utf-8')
    handler.send_response(code)
    handler.send_header('Content-Type', 'application/json; charset=utf-8')
    handler.send_header('Content-Length', str(len(body)))
    if cookie:
        handler.send_header('Set-Cookie', cookie)
    if retry:
        handler.send_header('Retry-After', str(retry))
    handler.end_headers()
    if getattr(handler, 'command', 'GET') != 'HEAD':
        handler.wfile.write(body)
    return True


def handle(handler, method, local_agency):
    path = urlsplit(handler.path).path
    if not path.startswith('/api/auth/'):
        return False
    try:
        if method not in ('GET', 'POST'):
            return respond(handler, 405, {'erro': 'Método não permitido.'})
        if not same_origin(handler):
            return respond(handler, 403, {'erro': 'Origem não autorizada.'})
        with database() as conn:
            if path == '/api/auth/status' and method == 'GET':
                account = session_account(conn, handler)
                configured = bool(conn.execute('SELECT 1 FROM account WHERE id=1').fetchone())
                return respond(handler, 200, {'configured': configured, 'authenticated': bool(account), 'setupAllowed': not configured and local_agency(handler), 'account': account, 'sessionHours': SESSION_SECONDS // 3600, 'idleMinutes': IDLE_SECONDS // 60})
            if method != 'POST':
                return respond(handler, 405, {'erro': 'Método não permitido.'})
            if handler.headers.get('X-Fizgo-Request') != '1' or handler.headers.get('Content-Type', '').split(';')[0].strip() != 'application/json':
                return respond(handler, 403, {'erro': 'Use a tela de acesso do sistema.'})
            try:
                size = int(handler.headers.get('Content-Length', 0))
            except ValueError:
                size = 0
            if not 0 < size <= 8192:
                return respond(handler, 413, {'erro': 'Envio inválido ou muito grande.'})
            data = json.loads(handler.rfile.read(size))
            if not isinstance(data, dict):
                raise ValueError('Dados de acesso inválidos.')
            conn.execute('BEGIN IMMEDIATE')
            row = conn.execute('SELECT username,password,recovery FROM account WHERE id=1').fetchone()
            if path == '/api/auth/setup':
                if row:
                    return respond(handler, 409, {'erro': 'O acesso já foi configurado. Entre com sua senha.'})
                if not local_agency(handler):
                    return respond(handler, 403, {'erro': 'Crie o primeiro acesso neste computador, em localhost.'})
                username = validate_username(data.get('username'))
                password = validate_password(data.get('password'))
                recovery = new_recovery()
                conn.execute('INSERT INTO account VALUES (1,?,?,?,?)', (username, password_hash(password), recovery_digest(recovery), time.time()))
                token = new_session(conn, handler)
                return respond(handler, 201, {'ok': True, 'username': username, 'recoveryCode': recovery}, session_cookie(token))
            if path in ('/api/auth/login', '/api/auth/recover'):
                key = ('login:' if path.endswith('/login') else 'recover:') + handler.client_address[0]
                wait = retry_after(conn, key)
                if wait:
                    return respond(handler, 429, {'erro': f'Muitas tentativas. Tente novamente em {wait} segundos.', 'retryAfter': wait}, retry=wait)
                if not row:
                    return respond(handler, 409, {'erro': 'Crie o primeiro acesso antes de entrar.', 'code': 'SETUP_REQUIRED'})
                username = data.get('username', '')
                supplied = data.get('password' if path.endswith('/login') else 'recoveryCode', '')
                if not isinstance(username, str) or not isinstance(supplied, str) or len(username) > 100 or len(supplied) > 512:
                    raise ValueError('Dados de acesso inválidos.')
                valid_secret = password_matches(supplied, row[1]) if path.endswith('/login') else secrets.compare_digest(recovery_digest(supplied), row[2])
                if not valid_secret or not secrets.compare_digest(username.strip().casefold().encode(), row[0].casefold().encode()):
                    fail_attempt(conn, key)
                    return respond(handler, 401, {'erro': 'Usuário ou senha inválidos.' if path.endswith('/login') else 'Usuário ou código de recuperação inválidos.'})
                recovery = None
                if path.endswith('/recover'):
                    recovery = new_recovery()
                    conn.execute('UPDATE account SET password=?,recovery=?,updated=? WHERE id=1', (password_hash(validate_password(data.get('newPassword'))), recovery_digest(recovery), time.time()))
                    conn.execute('DELETE FROM sessions')
                conn.execute('DELETE FROM attempts WHERE key=?', (key,))
                token = new_session(conn, handler)
                return respond(handler, 200, {'ok': True, 'username': row[0], **({'recoveryCode': recovery} if recovery else {})}, session_cookie(token))
            account = session_account(conn, handler, touch=True)
            if not account:
                return respond(handler, 401, {'erro': 'Entre novamente para continuar.', 'code': 'AUTH_REQUIRED'}, session_cookie(clear=True))
            if path == '/api/auth/session':
                return respond(handler, 200, {'ok': True, 'account': account})
            if path == '/api/auth/logout':
                conn.execute('DELETE FROM sessions WHERE token=?', (digest(cookie_token(handler)),))
                return respond(handler, 200, {'ok': True}, session_cookie(clear=True))
            if path in ('/api/auth/password', '/api/auth/recovery-code'):
                key = 'change:' + handler.client_address[0]
                wait = retry_after(conn, key)
                if wait:
                    return respond(handler, 429, {'erro': f'Aguarde {wait} segundos antes de tentar novamente.', 'retryAfter': wait}, retry=wait)
                current = data.get('currentPassword')
                if not isinstance(current, str) or len(current) > 512 or not password_matches(current, row[1]):
                    fail_attempt(conn, key)
                    return respond(handler, 400, {'erro': 'A senha atual está incorreta.'})
                if path.endswith('/password'):
                    password = validate_password(data.get('newPassword'))
                    if password_matches(password, row[1]):
                        raise ValueError('Escolha uma senha diferente da atual.')
                    conn.execute('UPDATE account SET password=?,updated=? WHERE id=1', (password_hash(password), time.time()))
                    conn.execute('DELETE FROM sessions')
                    token = new_session(conn, handler)
                    response, cookie = {'ok': True}, session_cookie(token)
                else:
                    recovery = new_recovery()
                    conn.execute('UPDATE account SET recovery=?,updated=? WHERE id=1', (recovery_digest(recovery), time.time()))
                    response, cookie = {'ok': True, 'recoveryCode': recovery}, None
                conn.execute('DELETE FROM attempts WHERE key=?', (key,))
                return respond(handler, 200, response, cookie)
            return respond(handler, 404, {'erro': 'Rota de acesso inexistente.'})
    except (json.JSONDecodeError, UnicodeError, TypeError):
        return respond(handler, 400, {'erro': 'Confira os campos informados.'})
    except ValueError as error:
        return respond(handler, 400, {'erro': str(error)})
    except (sqlite3.Error, OSError):
        return respond(handler, 503, {'erro': 'Não foi possível conferir o acesso. Tente novamente.'})


def public_request(handler, method):
    raw = unquote(urlsplit(handler.path).path)
    path = posixpath.normpath(raw)
    if method in ('GET', 'HEAD'):
        if path in PUBLIC_FILES or path == '/api/ping':
            return True
        if path.startswith('/css/') and path.endswith('.css') or path.startswith('/js/') and path.endswith('.js'):
            return True
        if path.startswith('/assets/') and Path(path).suffix.lower() in ('.svg', '.png', '.jpg', '.jpeg', '.webp', '.woff', '.woff2'):
            return True
    if re.fullmatch(r'/api/briefings/[A-Za-z0-9_-]{40,80}', path) and not handler.headers.get('X-Briefing-Secret') and method in ('GET', 'POST', 'HEAD'):
        return True
    return path == '/api/email/resend/webhook' and method == 'POST'


def guard(handler, method):
    if public_request(handler, method):
        return True
    try:
        with database() as conn:
            if session_account(conn, handler, touch=True):
                if method == 'POST' and not same_origin(handler):
                    respond(handler, 403, {'erro': 'Origem não autorizada.'})
                    return False
                return True
    except (sqlite3.Error, OSError):
        respond(handler, 503, {'erro': 'Não foi possível conferir o acesso. Tente novamente.'})
        return False
    if urlsplit(handler.path).path.startswith('/api/'):
        respond(handler, 401, {'erro': 'Entre com sua senha para acessar o painel.', 'code': 'AUTH_REQUIRED'}, session_cookie(clear=True))
    else:
        # O fragmento da rota é preservado pelo navegador no redirecionamento.
        handler.send_response(302)
        handler.send_header('Location', '/login.html?next=' + quote(handler.path, safe=''))
        handler.send_header('Content-Length', '0')
        handler.end_headers()
    return False
