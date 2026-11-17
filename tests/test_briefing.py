"""Validação do contrato público, sem rede nem dados reais."""
import io
import json
import os
import tempfile
import unittest
from unittest.mock import patch
import briefing_api
import base64

class Handler:
    client_address = ('127.0.0.1', 1234)
    def __init__(self, path, body=None, secret=None, host='localhost:3005'):
        self.path=path
        data=json.dumps(body).encode() if body is not None else b''
        self.rfile=io.BytesIO(data)
        self.headers={'Host':host,'Content-Length':str(len(data)), 'Origin':'http://'+host}
        if secret:self.headers['X-Briefing-Secret']=secret
    def responder(self,status,body):self.status,self.body=status,body

class BriefingTest(unittest.TestCase):
    def setUp(self):
        self.folder=tempfile.TemporaryDirectory()
        self.env=patch.dict(os.environ,{'FIZGO_PRIVATE_DIR':self.folder.name,'FIZGO_SMTP_HOST':'','FIZGO_NOTIFY_TO':'qa@example.invalid','FIZGO_MAIL_PROVIDER':'resend','FIZGO_MAIL_ENABLED':'false','RESEND_API_KEY':'','RESEND_FROM':'','RESEND_WEBHOOK_SECRET':''});self.env.start()
    def tearDown(self):self.env.stop();self.folder.cleanup()
    def call(self,path,method='GET',body=None,secret=None,host='localhost:3005'):
        h=Handler(path,body,secret,host);self.assertTrue(briefing_api.handle(h,method));return h
    def create(self):
        return self.call('/api/briefings','POST',{'title':'Teste','notice':'Uso no projeto. Contato: agencia@example.test','questions':[{'id':'foco','label':'Foco?','type':'textarea','required':True},{'id':'video','label':'Vídeo?','type':'select','options':['Sim','Com ajuda']},{'id':'apoio','label':'Qual apoio?','type':'textarea','required':True,'when':{'id':'video','equals':'Com ajuda'}}]}).body
    def test_roundtrip_and_privacy(self):
        auth=self.create();path='/api/briefings/'+auth['token']
        public=self.call(path).body
        self.assertNotIn('secret',public);self.assertNotIn('answers',public)
        self.assertEqual(self.call(path,secret='errada').status,403)
        self.assertEqual(self.call(path,'POST',{'answers':{},'consent':True}).status,400)
        self.assertEqual(self.call(path,'POST',{'answers':{'foco':'Autoridade','video':'Com ajuda'},'consent':True}).status,400)
        self.assertEqual(self.call(path,'POST',{'answers':{'foco':'Autoridade','video':'Sim','apoio':'ignorar'},'consent':True}).status,200)
        read=self.call(path,secret=auth['secret']).body
        self.assertEqual(read['answers'],{'foco':'Autoridade','video':'Sim'})
        self.assertIn('questions',read)
        self.assertNotIn('answers',self.call(path).body)
        self.assertEqual(self.call(path,'POST',{'answers':{'foco':'Outro'},'consent':True}).status,409)
    def test_external_creation_blocked(self):
        self.assertEqual(self.call('/api/briefings','POST',{},host='public.example').status,403)
    def test_missing_and_expired(self):
        self.assertEqual(self.call('/api/briefings/invalido').status,404)
        auth=self.create()
        with briefing_api.db() as conn:conn.execute('UPDATE briefings SET created=0')
        self.assertEqual(self.call('/api/briefings/'+auth['token']).status,404)
    def create_grouped(self):
        questions=[
            {'id':'empresa','label':'Empresa','type':'group','required':True,'fields':[{'id':'nome','label':'Nome','type':'text','required':True},{'id':'cnpj','label':'CNPJ','type':'cnpj'},{'id':'fundacao','label':'Fundação','type':'date'}]},
            {'id':'financeiro','label':'Financeiro','type':'group','required':True,'fields':[{'id':'nome','label':'Nome financeiro','type':'text','required':True},{'id':'email','label':'E-mail financeiro','type':'email','required':True},{'id':'telefone','label':'WhatsApp','type':'tel','required':True}]},
            {'id':'socios','label':'Proprietários','type':'repeat','required':True,'fields':[{'id':'nome','label':'Nome','type':'text','required':True},{'id':'nascimento','label':'Nascimento','type':'date'}]},
        ]
        result=self.call('/api/briefings','POST',{'title':'QA','notice':'Ficha interna de teste','notifyTo':'qa@example.invalid','questions':questions})
        self.assertEqual(result.status,201)
        return result.body

    def test_grouped_drafts_validation_and_completion(self):
        auth=self.create_grouped();path='/api/briefings/'+auth['token']
        draft={'empresa':{'nome':'QA','cnpj':'parcial'}}
        r=self.call(path,'POST',{'action':'draft','answers':draft,'consent':True})
        self.assertEqual(r.status,200)
        private=self.call(path,secret=auth['secret']).body
        self.assertIsNone(private['submitted']);self.assertIsNone(private['notification'])
        self.assertEqual(private['answers']['empresa']['nome'],'QA')
        self.assertNotIn('answers',self.call(path).body)
        self.assertNotIn('notifyTo',self.call(path).body)
        answers={'empresa':{'nome':'QA','cnpj':'12.345.678/0001-90','fundacao':'2000-01-01'},'financeiro':{'nome':'Financeiro QA','email':'qa@example.invalid','telefone':'67999990000'},'socios':{'items':[{'nome':'Sócio A','nascimento':'1980-01-01'},{'nome':'Sócio B','nascimento':'1990-02-01'}]}}
        bad={**answers,'financeiro':{'nome':'QA','email':'invalido','telefone':'123'}}
        self.assertEqual(self.call(path,'POST',{'answers':bad,'consent':True}).status,400)
        result=self.call(path,'POST',{'answers':answers,'consent':True})
        self.assertEqual(result.status,200)
        self.assertEqual(result.body['notification']['state'],'awaiting_configuration')
        read=self.call(path,secret=auth['secret']).body
        self.assertEqual(len(read['answers']['socios']['items']),2)
        self.assertEqual(read['progress']['percent'],100)
        self.assertEqual(self.call(path,'POST',{'action':'draft','answers':draft,'consent':True}).status,409)
        with briefing_api.db() as conn:self.assertEqual(conn.execute('SELECT COUNT(*) FROM briefing_mail').fetchone()[0],1)

    def test_owner_limit_and_hidden_fields(self):
        auth=self.create_grouped();path='/api/briefings/'+auth['token']
        self.assertEqual(self.call(path,'POST',{'action':'draft','answers':{'socios':{'items':[{}]*11}},'consent':True}).status,400)
        r=self.call(path,'POST',{'action':'draft','answers':{'empresa':{'nome':'QA','secret':'drop'}},'consent':True})
        self.assertEqual(r.status,200)
        self.assertNotIn('secret',self.call(path,secret=auth['secret']).body['answers']['empresa'])

    def test_notification_dedup_and_worker(self):
        import briefing_mail
        r=self.call('/api/briefings/notify-local','POST',{'eventId':'qa-1','title':'Cliente QA','notifyTo':'qa@example.invalid'})
        self.assertEqual(r.status,200)
        self.call('/api/briefings/notify-local','POST',{'eventId':'qa-1','title':'Cliente QA','notifyTo':'qa@example.invalid'})
        with briefing_api.db() as conn:
            self.assertEqual(conn.execute('SELECT COUNT(*) FROM briefing_mail').fetchone()[0],1)
            conn.execute('UPDATE briefing_mail SET updated=0')
        with patch.object(briefing_mail,'configured',return_value=True),patch.object(briefing_mail,'send',return_value=None) as send:
            briefing_mail.drain(briefing_api.db)
            self.assertEqual(send.call_count,1)
            briefing_mail.drain(briefing_api.db)
            self.assertEqual(send.call_count,1)
        with briefing_api.db() as conn:self.assertEqual(briefing_mail.status(conn,'qa-1')['state'],'sent')

    def test_bad_recipient_rolls_back_final_send(self):
        # Destinatário inválido é recusado ao publicar, antes de disponibilizar o link.
        r=self.call('/api/briefings','POST',{'questions':[{'id':'q','label':'Pergunta','type':'textarea'}],'notice':'Teste','notifyTo':'a@example.invalid\r\nBcc: b@example.invalid'})
        self.assertEqual(r.status,400)

    def test_admin_reads_expired_submissions(self):
        auth=self.create()
        with briefing_api.db() as conn:conn.execute('UPDATE briefings SET created=0')
        self.assertEqual(self.call('/api/briefings/'+auth['token'],secret=auth['secret']).status,200)

    def test_private_files_blocked(self):
        from server import Handler as ServerHandler
        for path in ('/.private/briefings.sqlite3', '/%2eenv', '/.git/config'):
            h=ServerHandler.__new__(ServerHandler)
            h.path=path
            responses=[]
            h.responder=lambda code, body: responses.append(code)
            h.do_GET()
            self.assertEqual(responses,[404])
            responses.clear()
            h.send_error=lambda code: responses.append(code)
            h.do_HEAD()
            self.assertEqual(responses,[404])

    def test_cross_origin(self):
        h=Handler('/api/briefings',{});h.headers['Origin']='https://outra-origem.test'
        briefing_api.handle(h,'POST');self.assertEqual(h.status,403)

    def test_public_branding_is_safe_and_separate(self):
        brand={'empresa':'Agência Exemplo','logo':'data:image/png;base64,AAAA','cor':'#3366FF','fundo':'#111827','fonte':'Arial','tituloBoasVindas':'Bem-vindo','textoConclusao':'Recebido','token':'não publicar','cnpj':'não publicar'}
        body={'questions':[{'id':'q','label':'Pergunta','type':'textarea'}],'notice':'Uso no projeto','notifyTo':'','branding':brand}
        created=self.call('/api/briefings','POST',body)
        self.assertEqual(created.status,201)
        public=self.call('/api/briefings/'+created.body['token']).body
        self.assertEqual(public['branding']['empresa'],'Agência Exemplo')
        self.assertEqual(public['branding']['logo'],brand['logo'])
        self.assertNotIn('token',public['branding']);self.assertNotIn('cnpj',public['branding'])
        self.assertNotIn('notifyTo',public)
        with briefing_api.db() as conn:
            payload=json.loads(conn.execute('SELECT payload FROM briefings').fetchone()[0])
            self.assertEqual(payload['notifyTo'],'')

    def test_public_branding_rejects_active_urls_and_css(self):
        base={'questions':[{'id':'q','label':'Pergunta','type':'textarea'}],'notice':'Uso no projeto'}
        for bad in ({'logo':'javascript:alert(1)'},{'logo':'https://external.example/track.png'},{'cor':'red;display:none'},{'fundo':{}},{'fonte':'url(https://example.test)'}):
            with self.subTest(branding=bad):
                self.assertEqual(self.call('/api/briefings','POST',{**base,'branding':bad}).status,400)

    def logo_file(self):
        data=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aipkAAAAASUVORK5CYII=')
        return {'name':'logo.png','type':'image/png','size':len(data),'dataUrl':'data:image/png;base64,'+base64.b64encode(data).decode()}

    def test_logo_upload_draft_final_and_privacy(self):
        question={'id':'cadastro_canais','type':'group','label':'Canais','required':False,'fields':[{'id':'logo','type':'file','label':'Logo'},{'id':'materiais','type':'text','label':'Outros materiais'}]}
        auth=self.call('/api/briefings','POST',{'questions':[question],'notice':'Usar a marca no projeto','notifyTo':''}).body
        path='/api/briefings/'+auth['token'];logo=self.logo_file()
        answers={'cadastro_canais':{'logo':logo,'materiais':'https://example.test/pasta'}}
        saved=self.call(path,'POST',{'action':'draft','answers':answers,'consent':True})
        self.assertEqual(saved.status,200)
        private=self.call(path,secret=auth['secret']).body
        self.assertEqual(private['answers']['cadastro_canais']['logo'],logo)
        self.assertNotIn('dataUrl',json.dumps(self.call(path).body))
        h=Handler(path,secret=auth['secret']);h.headers['X-Briefing-Updated']=str(private['updated'])
        briefing_api.handle(h,'GET');self.assertTrue(h.body['unchanged']);self.assertIsNone(h.body['answers'])
        final=self.call(path,'POST',{'answers':answers,'consent':True})
        self.assertEqual(final.status,200)
        self.assertEqual(self.call(path,secret=auth['secret']).body['answers']['cadastro_canais']['logo'],logo)

    def test_logo_files_validate_format_size_and_svg(self):
        from briefing_files import clean_file, MAX_FILE_BYTES
        logo=self.logo_file()
        self.assertEqual(clean_file({**logo,'name':'../logo.html'})['name'],'logo.html.png')
        for bad in ({**logo,'size':MAX_FILE_BYTES+1},{**logo,'dataUrl':'javascript:alert(1)'},{**logo,'type':'text/html'},{**logo,'size':logo['size']+1}):
            with self.subTest(file=bad['type']):
                with self.assertRaises(ValueError):clean_file(bad)
        def svg_file(source):
            data=source.encode();return {'name':'logo.svg','type':'image/svg+xml','size':len(data),'dataUrl':'data:image/svg+xml;base64,'+base64.b64encode(data).decode()}
        self.assertEqual(clean_file(svg_file('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h2"/></svg>'))['name'],'logo.svg')
        for source in ('<svg><script>alert(1)</script></svg>','<svg onload="bad()"/>','<svg><image href="https://example.test/tracker"/></svg>','<!DOCTYPE svg><svg/>','<svg><style>@import url(https://example.test)</style></svg>','<svg><path>'):
            with self.subTest(svg=source):
                with self.assertRaises(ValueError):clean_file(svg_file(source))
        with self.assertRaises(ValueError):clean_file('',True)
        self.assertEqual(clean_file('',False),'')

    def test_existing_logo_link_gains_upload_and_preserves_answers(self):
        legacy={'id':'cadastro_canais','type':'group','label':'Canais','fields':[{'id':'materiais','type':'text','label':'Link de logotipo, fotos ou identidade visual'}]}
        auth=self.call('/api/briefings','POST',{'questions':[legacy],'notice':'Uso no projeto','notifyTo':''}).body
        path='/api/briefings/'+auth['token']
        self.call(path,'POST',{'action':'draft','answers':{'cadastro_canais':{'materiais':'https://example.test/antigo'}},'consent':True})
        public=self.call(path).body
        self.assertEqual(public['questions'][0]['fields'][0]['type'],'file')
        self.assertEqual(self.call(path,secret=auth['secret']).body['answers']['cadastro_canais']['materiais'],'https://example.test/antigo')
        self.assertEqual(len(self.call(path).body['questions'][0]['fields']),2)

    def test_required_file_question(self):
        auth=self.call('/api/briefings','POST',{'questions':[{'id':'logo','type':'file','label':'Logo','required':True}],'notice':'Uso da marca','notifyTo':''}).body
        path='/api/briefings/'+auth['token']
        self.assertEqual(self.call(path,'POST',{'answers':{},'consent':True}).status,400)
        self.assertEqual(self.call(path,'POST',{'answers':{'logo':self.logo_file()},'consent':True}).status,200)

if __name__=='__main__':unittest.main()
