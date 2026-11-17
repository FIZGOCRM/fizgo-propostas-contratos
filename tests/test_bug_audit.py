"""Regressões da revisão de formulários e fronteiras da API, sem rede externa."""
import io
import json
import os
import tempfile
import unittest
import urllib.error
import urllib.request
from unittest.mock import patch
import briefing_api
from test_briefing import Handler
from server import Handler as ServerHandler, SemTokenForaDoAutentique


class AuditTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {
            'FIZGO_PRIVATE_DIR': self.folder.name, 'FIZGO_SMTP_HOST': '',
            'FIZGO_MAIL_PROVIDER': 'resend', 'FIZGO_MAIL_ENABLED': 'false',
            'RESEND_API_KEY': '', 'RESEND_FROM': '', 'RESEND_WEBHOOK_SECRET': '',
        })
        self.env.start()

    def tearDown(self):
        self.env.stop()
        self.folder.cleanup()

    def test_skipped_optional_blocks_can_be_submitted(self):
        questions = [
            {'id': 'group', 'label': 'Dados opcionais', 'type': 'group', 'fields': [{'id': 'nome', 'label': 'Nome', 'type': 'text', 'required': True}]},
            {'id': 'repeat', 'label': 'Sócios opcionais', 'type': 'repeat', 'fields': [{'id': 'nome', 'label': 'Nome', 'type': 'text', 'required': True}]},
        ]
        h = Handler('/api/briefings', {'title': 'QA', 'notice': 'Uso de teste', 'notifyTo': '', 'questions': questions})
        briefing_api.handle(h, 'POST')
        self.assertEqual(h.status, 201)
        token, secret = h.body['token'], h.body['secret']
        h = Handler('/api/briefings/' + token, {'answers': {'group': '', 'repeat': ''}, 'consent': True})
        briefing_api.handle(h, 'POST')
        self.assertEqual(h.status, 200)
        read = Handler('/api/briefings/' + token, secret=secret)
        briefing_api.handle(read, 'GET')
        self.assertEqual(read.body['answers'], {'group': {'nome': ''}, 'repeat': {'items': []}})

    def test_required_block_requires_one_known_nonempty_field(self):
        q = {'id': 'q', 'label': 'Cadastro', 'type': 'group', 'required': True, 'fields': [{'id': 'nome', 'label': 'Nome', 'type': 'text'}]}
        for value in ({}, {'nome': '   '}, {'unknown': 'Não vale como resposta'}):
            with self.subTest(value=value), self.assertRaises(ValueError):
                briefing_api.clean_answers([q], {'q': value})
        self.assertEqual(briefing_api.clean_answers([q], {'q': {'nome': 'QA'}})['q']['nome'], 'QA')

    def test_conditions_do_not_reveal_hidden_descendants(self):
        questions = [
            {'id': 'parent', 'label': 'Pai', 'type': 'select', 'options': ['Sim'], 'enabled': False},
            {'id': 'child', 'label': 'Filho', 'type': 'select', 'options': ['Sim'], 'when': {'id': 'parent', 'equals': 'Sim'}},
            {'id': 'grandchild', 'label': 'Neto', 'type': 'textarea', 'required': True, 'when': {'id': 'child', 'equals': 'Sim'}},
        ]
        briefing_api.validate_schema(questions)
        answers = {'parent': 'Sim', 'child': 'Sim', 'grandchild': 'Resposta antiga'}
        self.assertEqual(briefing_api.clean_answers(questions, answers), {})
        self.assertEqual(briefing_api.progress(questions, answers)['total'], 0)

    def test_invalid_conditions_and_boolean_types_are_rejected(self):
        cycles = [
            [{'id': 'a', 'label': 'A', 'type': 'textarea', 'when': {'id': 'a', 'equals': 'x'}}],
            [{'id': 'a', 'label': 'A', 'type': 'textarea', 'when': {'id': 'b', 'equals': 'x'}}, {'id': 'b', 'label': 'B', 'type': 'textarea', 'when': {'id': 'a', 'equals': 'x'}}],
            [{'id': 'a', 'label': 'A', 'type': 'textarea', 'when': {'id': 'b', 'equals': 'x'}}, {'id': 'b', 'label': 'B', 'type': 'textarea', 'when': {'id': 'missing', 'equals': 'x'}}],
        ]
        for questions in cycles:
            with self.subTest(questions=questions), self.assertRaises(ValueError):
                briefing_api.validate_schema(questions)
        for changes in ({'required': 'false'}, {'enabled': 'true'}):
            with self.assertRaises(ValueError):
                briefing_api.validate_schema([{'id': 'a', 'label': 'A', 'type': 'textarea', **changes}])
        with self.assertRaises(ValueError):
            briefing_api.validate_schema([{'id': 'a', 'label': 'A', 'type': 'textarea', 'when': {}}])

    def test_whitespace_cannot_bypass_required_conditional_answer(self):
        questions = [
            {'id': 'choice', 'label': 'Escolha', 'type': 'select', 'options': ['Sim']},
            {'id': 'detail', 'label': 'Detalhe', 'type': 'textarea', 'required': True, 'when': {'id': 'choice', 'equals': 'Sim'}},
        ]
        with self.assertRaises(ValueError):
            briefing_api.clean_answers(questions, {'choice': ' Sim '})

    def test_storage_failure_returns_retryable_error(self):
        h = Handler('/api/briefings/status')
        with patch.object(briefing_api, 'db', side_effect=OSError('private technical details')):
            briefing_api.handle(h, 'GET')
        self.assertEqual(h.status, 503)
        self.assertNotIn('private technical details', str(h.body))
        with patch.object(briefing_api, 'db', side_effect=OSError('private technical details')):
            # Não inicia um processo real nem espera o ciclo da fila.
            with patch.object(briefing_api.threading.Thread, 'start'):
                briefing_api.start_worker()

    def server(self, path, method='GET', host='public.example', origin=None, length='2'):
        h = ServerHandler.__new__(ServerHandler)
        h.path = path
        h.client_address = ('127.0.0.1', 1234)
        h.headers = {'Host': host, 'Content-Length': length, 'X-Autentique-Token': 'fake-not-a-real-key'}
        if origin:
            h.headers['Origin'] = origin
        h.rfile = io.BytesIO(b'{}')
        def respond(code, body):
            h.status, h.body = code, body
        h.responder = respond
        # Testa o perímetro dos provedores após o login; o bloqueio de sessão é coberto em test_access.py.
        with patch('server.access_control.guard', return_value=True), patch('server.urllib.request.urlopen') as external, patch('server.ABRIR_API.open') as api, patch('server.ABRIR_ARQUIVO.open') as files:
            (h.do_POST if method == 'POST' else h.do_GET)()
            external.assert_not_called()
            api.assert_not_called()
            files.assert_not_called()
        return h

    def test_public_host_cannot_use_private_signature_api(self):
        for path, method in (
            ('/api/autentique/graphql', 'POST'),
            ('/api/autentique/arquivo?url=https://autentique.com.br/file', 'GET'),
            ('/api/google-slides/pdf?id=' + 'a' * 25, 'GET'),
        ):
            with self.subTest(path=path):
                self.assertEqual(self.server(path, method).status, 403)

    def test_private_proxy_rejects_cross_origin_and_bad_lengths(self):
        path = '/api/autentique/graphql'
        self.assertEqual(self.server(path, 'POST', 'localhost:3005', 'https://other.example').status, 403)
        for length in ('-1', 'invalid', '0'):
            with self.subTest(length=length):
                self.assertIn(self.server(path, 'POST', 'localhost:3005', length=length).status, (400, 413))

    def test_file_redirect_rejects_private_host_and_http_and_strips_token(self):
        opener = SemTokenForaDoAutentique()
        request = urllib.request.Request('https://autentique.com.br/file', headers={'Authorization': 'Bearer fake'})
        for url in ('http://autentique.com.br/file', 'https://127.0.0.1/private', 'https://outside.example/file'):
            with self.subTest(url=url), self.assertRaises(urllib.error.URLError):
                opener.redirect_request(request, None, 302, '', {}, url)
        redirected = opener.redirect_request(request, None, 302, '', {}, 'https://storage.googleapis.com/bucket/file')
        self.assertIsNone(redirected.get_header('Authorization'))


if __name__ == '__main__':
    unittest.main()
