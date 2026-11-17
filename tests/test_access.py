"""Autenticação com armazenamento temporário; nenhuma senha ou conta real é alterada."""
import io
import json
import os
import tempfile
import time
import unittest
from unittest.mock import patch
import access_control as auth
from briefing_api import local_agency
from server import Handler as ServerHandler

PASSWORD = 'Frase privada de teste 123!'
NEW_PASSWORD = 'Outra frase privada de teste 456!'


class Request:
    def __init__(self, path, body=None, cookie='', host='localhost:3005', origin=None, method=None):
        self.path = path
        self.command = method or ('POST' if body is not None else 'GET')
        self.client_address = ('127.0.0.1', 4567)
        raw = json.dumps(body).encode() if body is not None else b''
        self.rfile, self.wfile = io.BytesIO(raw), io.BytesIO()
        self.headers = {'Host': host, 'Content-Length': str(len(raw)), 'Content-Type': 'application/json', 'X-Fizgo-Request': '1', 'Origin': origin or 'http://' + host}
        if cookie:
            self.headers['Cookie'] = cookie
        self.response_headers = {}
        self.status = None

    def send_response(self, status):
        self.status = status

    def send_header(self, key, value):
        self.response_headers[key] = value

    def end_headers(self):
        pass

    @property
    def body(self):
        return json.loads(self.wfile.getvalue()) if self.wfile.getvalue() else {}

    @property
    def cookie(self):
        return self.response_headers.get('Set-Cookie', '').split(';')[0]


class AccessTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {'FIZGO_PRIVATE_DIR': self.folder.name, 'FIZGO_SECURE_COOKIES': 'false'})
        self.env.start()

    def tearDown(self):
        self.env.stop()
        self.folder.cleanup()

    def call(self, action, body=None, cookie='', **kwargs):
        req = Request('/api/auth/' + action, body, cookie, **kwargs)
        self.assertTrue(auth.handle(req, req.command, local_agency))
        return req

    def setup_account(self):
        req = self.call('setup', {'username': 'admin', 'password': PASSWORD})
        self.assertEqual(req.status, 201)
        return req

    def test_first_access_and_no_default_password(self):
        status = self.call('status').body
        self.assertFalse(status['configured'])
        self.assertTrue(status['setupAllowed'])
        self.assertFalse(status['authenticated'])
        self.assertIsNone(status['account'])
        self.assertFalse(self.call('status', host='public.example').body['setupAllowed'])
        self.assertEqual(self.call('setup', {'username': 'admin', 'password': '123456'}).status, 400)
        self.assertEqual(self.call('setup', {'username': 'admin', 'password': PASSWORD}, host='public.example').status, 403)
        setup = self.setup_account()
        self.assertEqual(self.call('setup', {'username': 'other', 'password': NEW_PASSWORD}).status, 409)
        self.assertTrue(self.call('status', cookie=setup.cookie).body['authenticated'])
        self.assertNotIn('recoveryCode', self.call('status', cookie=setup.cookie).body)

    def test_secrets_are_derived_and_cookie_is_inaccessible_to_javascript(self):
        setup = self.setup_account()
        self.assertIn('HttpOnly', setup.response_headers['Set-Cookie'])
        self.assertIn('SameSite=Strict', setup.response_headers['Set-Cookie'])
        token = setup.cookie.split('=', 1)[1]
        with auth.database() as conn:
            row = conn.execute('SELECT password,recovery FROM account').fetchone()
            self.assertTrue(auth.password_matches(PASSWORD, row[0]))
            self.assertNotIn(PASSWORD, row[0])
            self.assertNotIn(setup.body['recoveryCode'], row[1])
            self.assertNotEqual(conn.execute('SELECT token FROM sessions').fetchone()[0], token)
        with patch.dict(os.environ, {'FIZGO_SECURE_COOKIES': 'true'}):
            self.assertIn('; Secure', auth.session_cookie(token))

    def test_login_errors_and_persistent_throttle(self):
        self.setup_account()
        for _ in range(5):
            self.assertEqual(self.call('login', {'username': 'admin', 'password': 'incorreta'}).status, 401)
        blocked = self.call('login', {'username': 'admin', 'password': PASSWORD})
        self.assertEqual(blocked.status, 429)
        self.assertGreater(blocked.body['retryAfter'], 0)
        self.assertIn('Retry-After', blocked.response_headers)
        with auth.database() as conn:
            conn.execute('UPDATE attempts SET blocked=0')
        login = self.call('login', {'username': 'ADMIN', 'password': PASSWORD})
        self.assertEqual(login.status, 200)
        with auth.database() as conn:
            self.assertEqual(conn.execute('SELECT COUNT(*) FROM attempts').fetchone()[0], 0)

    def test_rotation_logout_and_session_expiration(self):
        setup = self.setup_account()
        login = self.call('login', {'username': 'admin', 'password': PASSWORD}, setup.cookie)
        self.assertNotEqual(login.cookie, setup.cookie)
        self.assertFalse(self.call('status', cookie=setup.cookie).body['authenticated'])
        with auth.database() as conn:
            conn.execute('UPDATE sessions SET seen=?', (time.time() - auth.IDLE_SECONDS - 1,))
        self.assertFalse(self.call('status', cookie=login.cookie).body['authenticated'])
        login = self.call('login', {'username': 'admin', 'password': PASSWORD})
        with auth.database() as conn:
            conn.execute('UPDATE sessions SET created=?', (time.time() - auth.SESSION_SECONDS - 1,))
        self.assertFalse(self.call('status', cookie=login.cookie).body['authenticated'])
        login = self.call('login', {'username': 'admin', 'password': PASSWORD})
        logout = self.call('logout', {}, login.cookie)
        self.assertEqual(logout.status, 200)
        self.assertIn('Max-Age=0', logout.response_headers['Set-Cookie'])
        self.assertFalse(self.call('status', cookie=login.cookie).body['authenticated'])

    def test_status_does_not_extend_inactive_session(self):
        setup = self.setup_account()
        stamp = time.time() - 120
        with auth.database() as conn:
            conn.execute('UPDATE sessions SET seen=?', (stamp,))
        self.call('status', cookie=setup.cookie)
        with auth.database() as conn:
            self.assertEqual(conn.execute('SELECT seen FROM sessions').fetchone()[0], stamp)
        self.assertEqual(self.call('session', {}, setup.cookie).status, 200)
        with auth.database() as conn:
            self.assertGreater(conn.execute('SELECT seen FROM sessions').fetchone()[0], stamp)

    def test_password_change_revokes_other_sessions(self):
        setup = self.setup_account()
        other = self.call('login', {'username': 'admin', 'password': PASSWORD})
        self.assertEqual(self.call('password', {'currentPassword': 'errada', 'newPassword': NEW_PASSWORD}, setup.cookie).status, 400)
        self.assertEqual(self.call('password', {'currentPassword': PASSWORD, 'newPassword': PASSWORD}, setup.cookie).status, 400)
        changed = self.call('password', {'currentPassword': PASSWORD, 'newPassword': NEW_PASSWORD}, setup.cookie)
        self.assertEqual(changed.status, 200)
        self.assertTrue(self.call('status', cookie=changed.cookie).body['authenticated'])
        self.assertFalse(self.call('status', cookie=setup.cookie).body['authenticated'])
        self.assertFalse(self.call('status', cookie=other.cookie).body['authenticated'])
        self.assertEqual(self.call('login', {'username': 'admin', 'password': PASSWORD}).status, 401)
        self.assertEqual(self.call('login', {'username': 'admin', 'password': NEW_PASSWORD}).status, 200)

    def test_recovery_is_single_use_and_can_be_rotated(self):
        setup = self.setup_account()
        recovered = self.call('recover', {'username': 'admin', 'recoveryCode': setup.body['recoveryCode'].lower(), 'newPassword': NEW_PASSWORD})
        self.assertEqual(recovered.status, 200)
        self.assertFalse(self.call('status', cookie=setup.cookie).body['authenticated'])
        self.assertNotEqual(recovered.body['recoveryCode'], setup.body['recoveryCode'])
        self.assertEqual(self.call('recover', {'username': 'admin', 'recoveryCode': setup.body['recoveryCode'], 'newPassword': PASSWORD}).status, 401)
        renewed = self.call('recovery-code', {'currentPassword': NEW_PASSWORD}, recovered.cookie)
        self.assertEqual(renewed.status, 200)
        self.assertEqual(self.call('recover', {'username': 'admin', 'recoveryCode': recovered.body['recoveryCode'], 'newPassword': PASSWORD}).status, 401)
        self.assertEqual(self.call('recover', {'username': 'admin', 'recoveryCode': renewed.body['recoveryCode'], 'newPassword': PASSWORD}).status, 200)

    def test_cross_origin_malformed_input_and_missing_request_header(self):
        req = Request('/api/auth/setup', {'username': 'admin', 'password': PASSWORD})
        req.headers.pop('X-Fizgo-Request')
        auth.handle(req, 'POST', local_agency)
        self.assertEqual(req.status, 403)
        self.assertEqual(self.call('setup', {'username': 'admin', 'password': PASSWORD}, origin='https://other.example').status, 403)
        self.assertEqual(self.call('setup', ['formato inválido']).status, 400)
        req = Request('/api/auth/setup', {})
        req.headers['Content-Length'] = '99999'
        auth.handle(req, 'POST', local_agency)
        self.assertEqual(req.status, 413)

    def test_private_routes_and_public_links(self):
        for path in ('/', '/index.html', '/docs/preview-operacao.html'):
            req = Request(path)
            self.assertFalse(auth.guard(req, 'GET'))
            self.assertEqual(req.status, 302)
            self.assertTrue(req.response_headers['Location'].startswith('/login.html?next='))
        for path in ('/api/email/status', '/api/briefings/status', '/api/autentique/graphql', '/api/briefings/' + 'a' * 43):
            req = Request(path)
            req.headers['X-Briefing-Secret'] = 'secret'
            self.assertFalse(auth.guard(req, 'GET'))
            self.assertEqual(req.status, 401)
        for path, method in (('/login.html', 'GET'), ('/briefing.html', 'GET'), ('/js/briefing-publico.js', 'GET'), ('/css/briefing.css', 'HEAD'), ('/api/briefings/' + 'a' * 43, 'POST'), ('/api/email/resend/webhook', 'POST')):
            self.assertTrue(auth.public_request(Request(path), method), path)
        self.assertFalse(auth.public_request(Request('/js/../index.html'), 'GET'))
        self.assertFalse(auth.public_request(Request('/api/email/config'), 'POST'))
        setup = self.setup_account()
        self.assertTrue(auth.guard(Request('/api/email/status', cookie=setup.cookie), 'GET'))
        self.assertFalse(auth.guard(Request('/api/email/config', {}, setup.cookie, origin='https://other.example'), 'POST'))

    def test_actual_server_blocks_before_private_api_execution(self):
        for path, method in (('/api/email/status', 'GET'), ('/api/briefings', 'POST'), ('/api/autentique/graphql', 'POST')):
            req = Request(path, {} if method == 'POST' else None)
            handler = ServerHandler.__new__(ServerHandler)
            handler.__dict__.update(req.__dict__)
            handler.send_response = req.send_response
            handler.send_header = req.send_header
            handler.end_headers = req.end_headers
            with patch('server.mail_api.handle') as email, patch('server.briefing_api.handle') as forms, patch('server.ABRIR_API.open') as outbound:
                (handler.do_POST if method == 'POST' else handler.do_GET)()
                self.assertEqual(req.status, 401)
                email.assert_not_called()
                forms.assert_not_called()
                outbound.assert_not_called()


if __name__ == '__main__':
    unittest.main()
