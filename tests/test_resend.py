"""Fluxo Resend com transporte simulado: nenhum envio real nem credencial de produção."""
import base64
import copy
import hashlib
import hmac
import io
import json
import os
import stat
import tempfile
import time
import unittest
import urllib.error
from unittest.mock import patch

import briefing_api
import briefing_mail
import mail_api
import mail_settings
import mail_webhooks
import resend_client


KEY = 're_fake_key_for_automated_test'
SECRET = 'whsec_' + base64.b64encode(b'fake-secret-with-at-least-16-bytes').decode()
PROVIDER_ID = '8d5cca7a-4dd4-4d39-b0f4-60c29451f452'


class Handler:
    client_address = ('127.0.0.1', 1234)

    def __init__(self, path, body=None, host='localhost:3005', raw=None, headers=None):
        self.path = path
        data = raw if raw is not None else json.dumps(body).encode() if body is not None else b''
        self.rfile = io.BytesIO(data)
        self.headers = {'Host': host, 'Content-Length': str(len(data)), 'Origin': 'http://' + host}
        self.headers.update(headers or {})

    def responder(self, code, body):
        self.status, self.body = code, body


class ResendWorkflowTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {
            'FIZGO_PRIVATE_DIR': self.folder.name,
            'FIZGO_SMTP_HOST': '', 'FIZGO_SMTP_FROM': '',
            'FIZGO_MAIL_PROVIDER': 'resend', 'FIZGO_MAIL_ENABLED': 'false',
            'RESEND_API_KEY': '', 'RESEND_FROM': '', 'RESEND_WEBHOOK_SECRET': '',
            'FIZGO_NOTIFY_TO': 'team@example.invalid', 'FIZGO_APP_URL': '',
        })
        self.env.start()

    def tearDown(self):
        self.env.stop()
        self.folder.cleanup()

    def configure(self, enabled=True, **changes):
        return mail_settings.save({
            'apiKey': KEY, 'from': 'Equipe <no-reply@example.test>',
            'brandName': 'Agência de teste', 'enabled': enabled, **changes,
        })

    def queue(self, event='qa:completed', **kwargs):
        with briefing_api.db() as conn:
            return briefing_mail.queue(conn, event, 'Cliente de teste', **kwargs)

    def job(self, event='qa:completed'):
        with briefing_api.db() as conn:
            conn.row_factory = __import__('sqlite3').Row
            row = conn.execute('SELECT * FROM briefing_mail WHERE id=?', (event,)).fetchone()
            return dict(row) if row else None

    def due(self, event=None):
        with briefing_api.db() as conn:
            if event:
                conn.execute('UPDATE briefing_mail SET next_attempt=0,updated=0 WHERE id=?', (event,))
            else:
                conn.execute('UPDATE briefing_mail SET next_attempt=0,updated=0')

    def api(self, path, body=None, method='POST', **kwargs):
        handler = Handler('/api/email/' + path, body, **kwargs)
        self.assertTrue(mail_api.handle(handler, method, briefing_api.db, briefing_api.local_agency))
        return handler

    def test_private_settings_do_not_leak_secrets(self):
        response = self.configure(False, webhookSecret=SECRET)
        self.assertTrue(response['apiKeyConfigured'])
        self.assertTrue(response['webhookConfigured'])
        self.assertTrue(response['ready'])
        self.assertFalse(response['active'])
        public = json.dumps(self.api('status', method='GET').body)
        self.assertNotIn(KEY, public)
        self.assertNotIn(SECRET, public)
        self.assertNotIn('"apiKey":', public)
        self.assertEqual(stat.S_IMODE(mail_settings.private_path().stat().st_mode), 0o600)
        mail_settings.save({'apiKey': '', 'webhookSecret': '', 'brandName': 'Nova marca'})
        self.assertEqual(mail_settings.load()['apiKey'], KEY)
        self.assertEqual(mail_settings.load()['webhookSecret'], SECRET)

    def test_disabled_steps_do_not_starve_active_messages(self):
        flows = [copy.deepcopy(mail_settings.DEFAULT_FLOWS[0])]
        flows.append({**flows[0], 'id': 'active_later'})
        self.configure(flows=flows)
        for index in range(12):
            self.queue('qa:' + str(index))
        flows[0]['enabled'] = False
        mail_settings.save({'flows': flows})
        self.due()
        with patch.object(briefing_mail, 'send', return_value=PROVIDER_ID) as send:
            briefing_mail.drain(briefing_api.db)
            briefing_mail.drain(briefing_api.db)
        self.assertEqual(send.call_count, 12)
        with briefing_api.db() as conn:
            self.assertEqual(dict(conn.execute('SELECT state,COUNT(*) FROM briefing_mail GROUP BY state')), {'paused': 12, 'sent': 12})

    def test_global_pause_between_messages_stops_the_batch(self):
        self.configure()
        self.queue('qa:first')
        self.queue('qa:second')
        self.due()
        def pause(*args, **kwargs):
            mail_settings.save({'enabled': False})
            return PROVIDER_ID
        with patch.object(briefing_mail, 'send', side_effect=pause) as send:
            briefing_mail.drain(briefing_api.db)
        self.assertEqual(send.call_count, 1)
        self.assertEqual(self.job('qa:second')['attempts'], 0)

    def test_unprocessed_test_jobs_do_not_block_regular_queue(self):
        self.configure()
        with briefing_api.db() as conn:
            for _ in range(12):
                briefing_mail.queue_test(conn, 'qa@example.invalid', mail_settings.load())
        self.queue()
        self.due()
        with patch.object(briefing_mail, 'send', return_value=PROVIDER_ID) as send:
            briefing_mail.drain(briefing_api.db)
        self.assertEqual(send.call_count, 1)
        self.assertEqual(self.job()['state'], 'sent')

    def test_cancel_is_preserved_when_flow_is_disabled_during_batch(self):
        flows = [copy.deepcopy(mail_settings.DEFAULT_FLOWS[0])]
        flows.append({**flows[0], 'id': 'second_notice'})
        self.configure(flows=flows)
        self.queue()
        self.due()
        def cancel(*args, **kwargs):
            flows[1]['enabled'] = False
            mail_settings.save({'flows': flows})
            with briefing_api.db() as conn:
                conn.execute("UPDATE briefing_mail SET state='cancelled' WHERE id='qa:completed:second_notice'")
            return PROVIDER_ID
        with patch.object(briefing_mail, 'send', side_effect=cancel):
            briefing_mail.drain(briefing_api.db)
        self.assertEqual(self.job('qa:completed:second_notice')['state'], 'cancelled')

    def test_activation_and_header_validation(self):
        with self.assertRaises(ValueError):
            mail_settings.save({'enabled': True})
        for changes in (
            {'from': 'a@example.test\r\nBcc: b@example.test'},
            {'notifyTo': 'a@example.test,b@example.test'},
            {'replyTo': 'sem-email'},
            {'appUrl': 'javascript:alert(1)'},
            {'appUrl': 'https://user:secret@example.test'},
            {'accent': '#fff;display:none'},
            {'apiKey': 're_short'},
            {'webhookSecret': 'whsec_invalid'},
        ):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.configure(False, **changes)
        self.assertFalse(mail_settings.private_path().exists())

    def test_corrupted_configuration_pauses_instead_of_using_fallback(self):
        self.configure(True)
        mail_settings.private_path().write_text('{invalid')
        with patch.dict(os.environ, {'FIZGO_MAIL_ENABLED': 'true', 'RESEND_API_KEY': KEY, 'RESEND_FROM': 'ok@example.test'}):
            config = mail_settings.load()
            self.assertFalse(config['enabled'])
            self.assertTrue(mail_settings.public(config)['configurationError'])
        self.configure(False)
        self.assertFalse(mail_settings.public()['configurationError'])

    def test_structurally_broken_email_settings_do_not_block_completion(self):
        self.configure()
        mail_settings.private_path().write_text(json.dumps({'enabled': True, 'flows': None, 'apiKey': []}))
        self.assertTrue(mail_settings.public()['configurationError'])
        self.assertFalse(mail_settings.public()['active'])
        self.assertEqual(self.queue()['state'], 'awaiting_configuration')

    def test_flow_rejects_ambiguous_ids_delays_and_variables(self):
        base = copy.deepcopy(mail_settings.DEFAULT_FLOWS[0])
        for changes in (
            {'id': 10}, {'delayMinutes': -1}, {'delayMinutes': 20161},
            {'delayMinutes': True}, {'enabled': 'true'}, {'audience': 'all'},
            {'subject': 'Assunto\nBcc: bad'}, {'text': 'Segredo: {cnpj}'},
        ):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                mail_settings.clean_flows([{**base, **changes}])
        with self.assertRaises(ValueError):
            mail_settings.clean_flows([base, base])

    def test_one_completion_one_job_and_one_accepted_message(self):
        self.configure()
        self.queue()
        self.queue()
        self.due()
        with patch.object(briefing_mail, 'send', return_value=PROVIDER_ID) as send:
            briefing_mail.drain(briefing_api.db)
            briefing_mail.drain(briefing_api.db)
        self.assertEqual(send.call_count, 1)
        row = self.job()
        self.assertEqual((row['state'], row['delivery'], row['attempts']), ('sent', 'sent', 1))
        with briefing_api.db() as conn:
            self.assertEqual(conn.execute('SELECT COUNT(*) FROM briefing_mail').fetchone()[0], 1)
        payload = send.call_args.kwargs['payload']
        self.assertEqual(payload['to'], ['team@example.invalid'])
        self.assertNotIn('delivered', row['state'])
        self.assertNotIn(KEY, json.dumps(payload))

    def test_client_confirmation_is_opt_in_and_uses_responsible_email(self):
        self.configure()
        self.queue('qa:default', customer_email='client@example.invalid')
        self.assertIsNone(self.job('qa:default:client_confirmation'))
        flows = copy.deepcopy(mail_settings.DEFAULT_FLOWS)
        flows[1]['enabled'] = True
        mail_settings.save({'flows': flows})
        self.queue('qa:enabled', customer_email='client@example.invalid')
        self.assertEqual(self.job('qa:enabled:client_confirmation')['recipient'], 'client@example.invalid')
        self.queue('qa:missing', customer_email='inválido')
        self.assertEqual(self.job('qa:missing:client_confirmation')['state'], 'skipped')
        self.assertEqual(self.job('qa:missing')['recipient'], 'team@example.invalid')

    def test_repeated_event_does_not_grow_after_reordering_flow(self):
        flows = [copy.deepcopy(mail_settings.DEFAULT_FLOWS[0])]
        flows.append({**flows[0], 'id': 'second_notice', 'name': 'Segunda etapa'})
        self.configure(flows=flows)
        self.queue()
        mail_settings.save({'flows': list(reversed(flows)) + [{**flows[0], 'id': 'new_notice'}]})
        self.queue()
        with briefing_api.db() as conn:
            self.assertEqual(conn.execute('SELECT COUNT(*) FROM briefing_mail').fetchone()[0], 2)
        self.assertEqual(self.job()['flow_id'], 'internal_completed')
        self.assertIsNone(self.job('qa:completed:new_notice'))

    def test_scheduled_steps_wait_from_completion(self):
        flows = copy.deepcopy(mail_settings.DEFAULT_FLOWS)
        flows[1].update({'enabled': True, 'delayMinutes': 60})
        self.configure(flows=flows)
        with patch.object(time, 'time', return_value=100000):
            self.queue(customer_email='client@example.invalid')
        with patch.object(time, 'time', return_value=100010), patch.object(briefing_mail, 'send', return_value=PROVIDER_ID) as send:
            briefing_mail.drain(briefing_api.db)
            self.assertEqual(send.call_count, 1)
            self.assertEqual(self.job('qa:completed:client_confirmation')['next_attempt'], 103600)
            self.assertEqual(self.job('qa:completed:client_confirmation')['state'], 'pending')
        with patch.object(time, 'time', return_value=103601), patch.object(briefing_mail, 'send', return_value='second-id') as send:
            briefing_mail.drain(briefing_api.db)
            self.assertEqual(send.call_count, 1)

    def test_pause_stops_processing_and_disabled_step_can_be_cancelled(self):
        self.configure(False)
        self.assertEqual(self.queue()['state'], 'paused')
        self.due()
        with patch.object(briefing_mail, 'send') as send:
            briefing_mail.drain(briefing_api.db)
            send.assert_not_called()
        mail_settings.save({'enabled': True, 'flows': [{**mail_settings.DEFAULT_FLOWS[0], 'enabled': False}]})
        with patch.object(briefing_mail, 'send') as send:
            briefing_mail.drain(briefing_api.db)
            send.assert_not_called()
        self.assertEqual(self.job()['state'], 'paused')
        self.assertEqual(self.api('cancel', {'id': 'qa:completed'}).status, 200)
        self.assertEqual(self.job()['state'], 'cancelled')

    def test_retry_keeps_exact_message_and_backs_off(self):
        self.configure(replyTo='reply@example.invalid')
        self.queue()
        self.due()
        error = resend_client.DeliveryError('Falha temporária simulada.', 'temporary_error', True, 120)
        with patch.object(briefing_mail, 'send', side_effect=error) as first_send:
            before = time.time()
            briefing_mail.drain(briefing_api.db)
        first_payload = copy.deepcopy(first_send.call_args.kwargs['payload'])
        self.assertEqual(self.job()['state'], 'error')
        self.assertGreaterEqual(self.job()['next_attempt'], before + 120)
        self.configure(**{'from': 'different@example.invalid', 'replyTo': 'other@example.invalid'})
        with patch.object(briefing_mail, 'send', return_value=PROVIDER_ID) as send:
            briefing_mail.drain(briefing_api.db)
            send.assert_not_called()
            self.due()
            briefing_mail.drain(briefing_api.db)
        self.assertEqual(send.call_args.kwargs['payload'], first_payload)
        self.assertEqual(self.job()['attempts'], 2)
        self.assertEqual(send.call_args.args[2], 'qa:completed')

    def test_permanent_error_and_retry_limit_stop_sending(self):
        self.configure()
        self.queue('qa:permanent')
        self.due()
        with patch.object(briefing_mail, 'send', side_effect=resend_client.DeliveryError('Domínio não verificado.', 'authorization_error')) as send:
            briefing_mail.drain(briefing_api.db)
            self.due()
            briefing_mail.drain(briefing_api.db)
        self.assertEqual(send.call_count, 1)
        self.assertEqual(self.job('qa:permanent')['state'], 'failed')
        self.assertEqual(self.api('retry', {'id': 'qa:permanent'}).status, 409)
        self.queue('qa:transient')
        with patch.object(briefing_mail, 'send', side_effect=resend_client.DeliveryError('Temporário.', 'temporary_error', True)) as send:
            for _ in range(6):
                self.due('qa:transient')
                briefing_mail.drain(briefing_api.db)
        self.assertEqual(send.call_count, 5)
        self.assertEqual(self.job('qa:transient')['state'], 'failed')

    def test_expired_idempotency_window_requires_review(self):
        self.configure()
        self.queue()
        self.due()
        with briefing_api.db() as conn:
            conn.execute("UPDATE briefing_mail SET provider='resend',first_attempt=? WHERE id=?", (time.time() - 23 * 3600, 'qa:completed'))
        with patch.object(briefing_mail, 'send') as send:
            briefing_mail.drain(briefing_api.db)
            send.assert_not_called()
        self.assertEqual(self.job()['state'], 'needs_review')

    def test_provider_change_requires_review(self):
        self.configure()
        self.queue()
        self.due()
        with briefing_api.db() as conn:
            conn.execute("UPDATE briefing_mail SET provider='smtp',first_attempt=? WHERE id=?", (time.time(), 'qa:completed'))
        with patch.object(briefing_mail, 'send') as send:
            briefing_mail.drain(briefing_api.db)
            send.assert_not_called()
        self.assertEqual(self.job()['error_code'], 'provider_changed')

    def test_interrupted_send_is_recovered_only_inside_safe_window(self):
        self.configure()
        for name in ('recent', 'expired', 'exhausted', 'smtp'):
            self.queue('qa:' + name)
        now = time.time()
        with briefing_api.db() as conn:
            conn.execute("UPDATE briefing_mail SET state='sending',provider='resend',first_attempt=?,updated=?,attempts=1", (now - 500, now - 200))
            conn.execute("UPDATE briefing_mail SET first_attempt=? WHERE id='qa:expired'", (now - 24 * 3600,))
            conn.execute("UPDATE briefing_mail SET attempts=5 WHERE id='qa:exhausted'")
            conn.execute("UPDATE briefing_mail SET provider='smtp' WHERE id='qa:smtp'")
            briefing_mail.recover(conn)
        self.assertEqual(self.job('qa:recent')['state'], 'pending')
        for name in ('expired', 'exhausted', 'smtp'):
            self.assertEqual(self.job('qa:' + name)['state'], 'needs_review')

    def test_admin_access_and_origin_are_required(self):
        self.assertEqual(self.api('status', method='GET', host='external.example').status, 403)
        self.assertEqual(self.api('config', {}, headers={'Origin': 'https://other.example'}).status, 403)
        h = Handler('/api/email/status')
        h.client_address = ('192.0.2.1', 1)
        mail_api.handle(h, 'GET', briefing_api.db, briefing_api.local_agency)
        self.assertEqual(h.status, 403)

    def test_preview_escapes_html_and_never_sends(self):
        self.configure(False, brandName='<img src=x onerror=bad()>', appUrl='https://agency.example.test')
        with patch.object(resend_client, 'send') as send:
            response = self.api('preview', {'flow': {**mail_settings.DEFAULT_FLOWS[0], 'text': 'Texto <script>bad()</script> {cliente}'}})
            send.assert_not_called()
        self.assertEqual(response.status, 200)
        self.assertIn('&lt;script&gt;', response.body['html'])
        self.assertNotIn('<img src=x', response.body['html'])
        self.assertIn('Cliente de exemplo', response.body['text'])
        self.assertIn('https://agency.example.test/#/entrada', response.body['text'])

    def test_explicit_test_does_not_activate_or_release_existing_queue(self):
        self.configure(False)
        self.queue()
        self.due()
        with patch.object(briefing_mail, 'send', return_value=PROVIDER_ID) as send:
            response = self.api('test', {'to': 'test@example.invalid'})
            self.assertEqual(response.status, 200)
            self.assertEqual(response.body['notification']['state'], 'sent')
            self.assertEqual(send.call_count, 1)
            self.assertEqual(send.call_args.args[1], 'test@example.invalid')
            briefing_mail.drain(briefing_api.db)
            self.assertEqual(send.call_count, 1)
        self.assertFalse(mail_settings.load()['enabled'])
        self.assertEqual(self.job()['state'], 'paused')

    def test_manual_sync_records_delivery_and_cannot_cancel_accepted(self):
        self.configure()
        self.queue()
        self.due()
        with patch.object(briefing_mail, 'send', return_value=PROVIDER_ID):
            briefing_mail.drain(briefing_api.db)
        with patch.object(resend_client, 'retrieve', return_value={'last_event': 'delivered'}) as retrieve:
            result = self.api('sync', {'id': 'qa:completed'})
            retrieve.assert_called_once_with(PROVIDER_ID, KEY)
        self.assertEqual(result.body['notification']['state'], 'delivered')
        self.assertEqual(self.api('cancel', {'id': 'qa:completed'}).status, 409)

    def signed(self, event, message_id='msg_test'):
        raw = json.dumps(event, separators=(',', ':')).encode()
        stamp = str(int(time.time()))
        data = (message_id + '.' + stamp + '.').encode() + raw
        signature = base64.b64encode(hmac.new(base64.b64decode(SECRET[6:]), data, hashlib.sha256).digest()).decode()
        return raw, {'svix-id': message_id, 'svix-timestamp': stamp, 'svix-signature': 'v1,' + signature}

    def test_webhook_is_public_but_requires_signature_and_deduplicates(self):
        self.configure(webhookSecret=SECRET)
        self.queue()
        self.due()
        with patch.object(briefing_mail, 'send', return_value=PROVIDER_ID):
            briefing_mail.drain(briefing_api.db)
        event = {'type': 'email.delivered', 'created_at': '2026-11-13T18:00:00Z', 'data': {'email_id': PROVIDER_ID}}
        raw, headers = self.signed(event)
        response = self.api('resend/webhook', host='public.example', raw=raw, headers=headers)
        self.assertEqual(response.status, 200)
        self.assertTrue(response.body['processed'])
        self.assertEqual(self.job()['state'], 'delivered')
        self.assertFalse(self.api('resend/webhook', host='public.example', raw=raw, headers=headers).body['processed'])
        self.assertEqual(self.api('resend/webhook', host='public.example', raw=raw + b' ', headers=headers).status, 400)
        self.assertEqual(self.api('resend/webhook', host='public.example', raw=raw).status, 400)
        with briefing_api.db() as conn:
            self.assertEqual(conn.execute('SELECT COUNT(*) FROM mail_events').fetchone()[0], 1)

    def test_webhook_before_send_response_is_reconciled(self):
        self.configure()
        self.queue()
        self.due()
        event = {'type': 'email.delivered', 'created_at': '2026-11-13T18:00:00Z', 'data': {'email_id': PROVIDER_ID}}
        def race(*args, **kwargs):
            with briefing_api.db() as conn:
                mail_webhooks.consume(conn, 'msg_arrived_first', event)
            return PROVIDER_ID
        with patch.object(briefing_mail, 'send', side_effect=race):
            briefing_mail.drain(briefing_api.db)
        self.assertEqual(self.job()['state'], 'delivered')

    def test_delivery_events_do_not_regress_and_bounce_stops_queued_steps(self):
        flows = copy.deepcopy(mail_settings.DEFAULT_FLOWS)
        flows.append({**flows[0], 'id': 'later_internal', 'delayMinutes': 60})
        self.configure(flows=flows)
        self.queue()
        self.due('qa:completed')
        with patch.object(briefing_mail, 'send', return_value=PROVIDER_ID):
            briefing_mail.drain(briefing_api.db)
        with briefing_api.db() as conn:
            briefing_mail.apply_delivery(conn, PROVIDER_ID, 'email.delivered', 100)
            briefing_mail.apply_delivery(conn, PROVIDER_ID, 'email.sent', 200)
        self.assertEqual(self.job()['state'], 'delivered')
        with briefing_api.db() as conn:
            briefing_mail.apply_delivery(conn, PROVIDER_ID, 'email.bounced', 300)
            briefing_mail.apply_delivery(conn, PROVIDER_ID, 'email.delivered', 400)
        self.assertEqual(self.job()['state'], 'bounced')
        self.assertEqual(self.job('qa:completed:later_internal')['state'], 'suppressed')

    def test_public_form_completion_queues_client_confirmation_without_answers(self):
        flows = copy.deepcopy(mail_settings.DEFAULT_FLOWS)
        flows[1]['enabled'] = True
        self.configure(flows=flows)
        form = Handler('/api/briefings', {'title': 'Cliente QA', 'notice': 'Uso no projeto', 'notifyTo': 'team@example.invalid', 'questions': [
            {'id': 'cadastro_responsavel', 'type': 'group', 'label': 'Responsável', 'fields': [
                {'id': 'email', 'type': 'email', 'label': 'E-mail', 'required': True},
                {'id': 'nome', 'type': 'text', 'label': 'Nome'},
            ]},
        ]})
        briefing_api.handle(form, 'POST')
        self.assertEqual(form.status, 201)
        token = form.body['token']
        body = {'answers': {'cadastro_responsavel': {'email': 'client@example.invalid', 'nome': 'Dado privado'}}, 'consent': True}
        draft = Handler('/api/briefings/' + token, {**body, 'action': 'draft'})
        briefing_api.handle(draft, 'POST')
        self.assertIsNone(self.job('submitted:' + token))
        final = Handler('/api/briefings/' + token, body)
        briefing_api.handle(final, 'POST')
        self.assertEqual(final.status, 200)
        client = self.job('submitted:' + token + ':client_confirmation')
        self.assertEqual(client['recipient'], 'client@example.invalid')
        self.assertNotIn('Dado privado', client['payload'])
        self.assertNotIn('answers', client['payload'])


class ResendTransportTest(unittest.TestCase):
    def test_send_uses_https_auth_and_stable_idempotency_key(self):
        payload = {'from': 'a@example.test', 'to': ['b@example.invalid'], 'subject': 'Teste', 'text': 'Olá'}
        requests = []
        def opened(request, timeout):
            requests.append(request)
            self.assertEqual(timeout, 15)
            return io.BytesIO(json.dumps({'id': PROVIDER_ID}).encode())
        with patch.object(resend_client.HTTP, 'open', side_effect=opened):
            self.assertEqual(resend_client.send(payload, KEY, 'event:1'), PROVIDER_ID)
            resend_client.send(payload, KEY, 'event:1')
            resend_client.send(payload, KEY, 'event:2')
        first = requests[0]
        self.assertEqual(first.full_url, 'https://api.resend.com/emails')
        self.assertEqual(first.get_method(), 'POST')
        self.assertEqual(first.get_header('Authorization'), 'Bearer ' + KEY)
        self.assertEqual(first.get_header('Idempotency-key'), requests[1].get_header('Idempotency-key'))
        self.assertNotEqual(first.get_header('Idempotency-key'), requests[2].get_header('Idempotency-key'))
        self.assertEqual(json.loads(first.data), payload)

    def test_provider_errors_are_classified_without_leaking_raw_messages(self):
        cases = [
            (403, 'validation_error', False, 'authorization_error'),
            (429, 'rate_limit_exceeded', True, 'temporary_error'),
            (429, 'daily_quota_exceeded', False, 'quota_exceeded'),
            (409, 'concurrent_idempotent_requests', True, 'temporary_error'),
            (409, 'invalid_idempotent_request', False, 'idempotency_conflict'),
            (503, '', True, 'temporary_error'),
        ]
        for code, name, retryable, expected in cases:
            with self.subTest(code=code, name=name):
                error = urllib.error.HTTPError('https://api.resend.com/emails', code, 'Failure', {'Retry-After': '70'}, io.BytesIO(json.dumps({'name': name, 'message': KEY}).encode()))
                with patch.object(resend_client.HTTP, 'open', side_effect=error), self.assertRaises(resend_client.DeliveryError) as caught:
                    resend_client.send({}, KEY, 'event')
                self.assertEqual(caught.exception.retryable, retryable)
                self.assertEqual(caught.exception.code, expected)
                self.assertNotIn(KEY, str(caught.exception))
                if retryable:
                    self.assertEqual(caught.exception.retry_after, 70)

    def test_timeout_malformed_response_and_redirect_do_not_lose_safety(self):
        with patch.object(resend_client.HTTP, 'open', side_effect=TimeoutError()), self.assertRaises(resend_client.DeliveryError) as caught:
            resend_client.send({}, KEY, 'event')
        self.assertTrue(caught.exception.retryable)
        for result in (b'not-json', b'{"id":null}', b'{"id":123}', b'[]'):
            with self.subTest(result=result), patch.object(resend_client.HTTP, 'open', return_value=io.BytesIO(result)), self.assertRaises(resend_client.DeliveryError):
                resend_client.send({}, KEY, 'event')
        with self.assertRaises(urllib.error.URLError):
            resend_client.NoRedirect().redirect_request(None, None, 302, '', {}, 'https://other.example')

    def test_retrieve_uses_get_and_validates_id(self):
        with patch.object(resend_client.HTTP, 'open', return_value=io.BytesIO(b'{"last_event":"delivered"}')) as opened:
            self.assertEqual(resend_client.retrieve(PROVIDER_ID, KEY)['last_event'], 'delivered')
        self.assertEqual(opened.call_args.args[0].get_method(), 'GET')
        with patch.object(resend_client.HTTP, 'open') as opened, self.assertRaises(ValueError):
            resend_client.retrieve('../private', KEY)
        opened.assert_not_called()


class WebhookSignatureTest(unittest.TestCase):
    def test_official_svix_reference_vector(self):
        raw = b'{"event_type":"ping","data":{"success":true}}'
        headers = {'svix-id': 'msg_loFOjxBNrRLzqYUf', 'svix-timestamp': '1731705121', 'svix-signature': 'v1,rAvfW3dJ/X/qxhsaXPOyyCGmRKsaKWcsNccKXlIktD0='}
        message_id, event = mail_webhooks.verify(raw, headers, 'whsec_plJ3nmyCDGBKInavdOK15jsl', now=1731705121)
        self.assertEqual(message_id, headers['svix-id'])
        self.assertTrue(event['data']['success'])
        for changes in (
            {'now': 1731705422}, {'raw': raw + b' '},
            {'secret': 'whsec_'}, {'headers': {**headers, 'svix-signature': 'v2,bad'}},
        ):
            values = {'raw': raw, 'headers': headers, 'secret': 'whsec_plJ3nmyCDGBKInavdOK15jsl', 'now': 1731705121, **changes}
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                mail_webhooks.verify(**values)


if __name__ == '__main__':
    unittest.main()
