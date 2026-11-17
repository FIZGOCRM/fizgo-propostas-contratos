#!/usr/bin/env python3
"""Servidor local do sistema Fizgo.

Serve os arquivos do app e repassa as chamadas para a API do Autentique, que não
aceita requisições vindas direto do navegador (CORS). Só usa a biblioteca padrão.

Uso:  python3 server.py [porta]      (padrão: 3000)
"""
import briefing_api
import mail_api
import access_control
import http.server
import json
import os
import re
import socket
import sys
import urllib.error
import urllib.parse
import urllib.request
from resend_client import NoRedirect

# Carrega arquivo .env se existir na raiz do projeto
_env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env')
if os.path.exists(_env_path):
    with open(_env_path, encoding='utf-8') as _f:
        for _line in _f:
            _line = _line.strip()
            if _line and not _line.startswith('#') and '=' in _line:
                _k, _v = _line.split('=', 1)
                os.environ.setdefault(_k.strip(), _v.strip())

AUTENTIQUE = os.environ.get('AUTENTIQUE_URL', 'https://api.autentique.com.br/v2/graphql')
# Arquivos assinados só podem ser baixados destes endereços
HOSTS_ARQUIVOS = ('autentique.com.br', 'storage.googleapis.com')
LIMITE_UPLOAD = 25 * 1024 * 1024


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Sempre revalidar: evita o navegador misturar arquivos antigos e novos do app
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'SAMEORIGIN')
        self.send_header('Referrer-Policy', 'same-origin')
        super().end_headers()

    def log_message(self, fmt, *args):
        if args and '/api/' in str(args[0]):
            super().log_message(fmt, *args)

    def responder(self, status, corpo, tipo='application/json'):
        if isinstance(corpo, (dict, list)):
            corpo = json.dumps(corpo).encode()
        self.send_response(status)
        self.send_header('Content-Type', tipo)
        self.send_header('Content-Length', str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def do_HEAD(self):
        path = urllib.parse.unquote(urllib.parse.urlparse(self.path).path)
        if any(part.startswith('.') for part in path.split('/') if part):
            self.send_error(404)
            return
        if not access_control.guard(self, 'HEAD'):
            return
        super().do_HEAD()

    def list_directory(self, path):
        self.send_error(403)
        return None

    def token(self):
        return self.headers.get('X-Autentique-Token', '').strip() or os.environ.get('AUTENTIQUE_TOKEN', '').strip()

    def private_api_allowed(self, write=False):
        if not briefing_api.local_agency(self):
            self.responder(403, {'erro': 'Esta operação exige o acesso local da empresa.'})
            return False
        origin = self.headers.get('Origin')
        try:
            invalid_origin = write and origin and urllib.parse.urlparse(origin).netloc != self.headers.get('Host')
        except ValueError:
            invalid_origin = True
        if invalid_origin:
            self.responder(403, {'erro': 'Origem não autorizada.'})
            return False
        return True

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        if any(part.startswith('.') for part in urllib.parse.unquote(url.path).split('/') if part):
            return self.responder(404, {'erro': 'Não encontrado.'})
        if access_control.handle(self, 'GET', briefing_api.local_agency):
            return
        if not access_control.guard(self, 'GET'):
            return
        if mail_api.handle(self, 'GET', briefing_api.db, briefing_api.local_agency):
            return
        if briefing_api.handle(self, 'GET'):
            return
        if url.path == '/api/ping':
            return self.responder(200, {'ok': True, 'autentique': True})
        if url.path == '/api/autentique/arquivo':
            if not self.private_api_allowed():
                return
            return self.baixar_arquivo(urllib.parse.parse_qs(url.query).get('url', [''])[0])
        if url.path == '/api/google-slides/pdf':
            if not self.private_api_allowed():
                return
            return self.google_slides_pdf(urllib.parse.parse_qs(url.query).get('id', [''])[0])
        return super().do_GET()

    def do_POST(self):
        if access_control.handle(self, 'POST', briefing_api.local_agency):
            return
        if not access_control.guard(self, 'POST'):
            return
        if mail_api.handle(self, 'POST', briefing_api.db, briefing_api.local_agency):
            return
        if briefing_api.handle(self, 'POST'):
            return
        if self.path != '/api/autentique/graphql':
            return self.responder(404, {'erro': 'rota inexistente'})
        if not self.private_api_allowed(write=True):
            return
        if not self.token():
            return self.responder(400, {'errors': [{'message': 'Token do Autentique não configurado.'}]})
        try:
            tamanho = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            return self.responder(400, {'erro': 'Tamanho do envio inválido.'})
        if tamanho <= 0 or tamanho > LIMITE_UPLOAD:
            return self.responder(413, {'errors': [{'message': 'Arquivo grande demais para o Autentique.'}]})
        corpo = self.rfile.read(tamanho)
        req = urllib.request.Request(AUTENTIQUE, data=corpo, method='POST', headers={
            'Authorization': f'Bearer {self.token()}',
            'Content-Type': self.headers.get('Content-Type', 'application/json'),
            'User-Agent': 'FizgoContratos/1.0',
        })
        try:
            with ABRIR_API.open(req, timeout=90) as r:
                return self.responder(r.status, r.read(), r.headers.get('Content-Type', 'application/json'))
        except urllib.error.HTTPError as e:
            return self.responder(e.code, e.read() or json.dumps({'errors': [{'message': str(e)}]}).encode())
        except Exception as e:  # sem internet, timeout...
            return self.responder(502, {'errors': [{'message': f'Sem conexão com o Autentique: {e}'}]})

    def google_slides_pdf(self, doc_id):
        """Baixa um Google Apresentações compartilhado ("qualquer pessoa com o link") como PDF."""
        if not re.fullmatch(r'[A-Za-z0-9_-]{20,128}', doc_id or ''):
            return self.responder(400, {'erro': 'Link do Google Apresentações inválido.'})
        alvo = f'https://docs.google.com/presentation/d/{doc_id}/export/pdf'
        try:
            with urllib.request.urlopen(urllib.request.Request(alvo, headers={'User-Agent': 'FizgoContratos/1.0'}), timeout=90) as r:
                tipo = r.headers.get('Content-Type', '')
                corpo = r.read()
        except urllib.error.HTTPError as e:
            return self.responder(e.code, {'erro': 'O Google recusou o acesso. Compartilhe como "Qualquer pessoa com o link".'})
        except Exception as e:
            return self.responder(502, {'erro': f'Sem conexão com o Google: {e}'})
        # Apresentação privada: o Google devolve a página de login em vez do PDF
        if 'pdf' not in tipo:
            return self.responder(403, {'erro': 'A apresentação não está pública. No Google, clique em Compartilhar → "Qualquer pessoa com o link".'})
        return self.responder(200, corpo, 'application/pdf')

    def baixar_arquivo(self, alvo):
        try:
            parsed = urllib.parse.urlparse(alvo)
            host = parsed.hostname or ''
            invalid = parsed.scheme != 'https' or parsed.username or parsed.password or parsed.port not in (None, 443)
        except ValueError:
            invalid, host = True, ''
        if invalid or not any(host == h or host.endswith('.' + h) for h in HOSTS_ARQUIVOS):
            return self.responder(400, {'erro': 'endereço não permitido'})
        cab = {'User-Agent': 'FizgoContratos/1.0'}
        # O token só vai para o Autentique; o Google Storage recusa (401) quem manda token
        if eh_autentique(host):
            cab['Authorization'] = f'Bearer {self.token()}'
        try:
            with ABRIR_ARQUIVO.open(urllib.request.Request(alvo, headers=cab), timeout=90) as r:
                return self.responder(200, r.read(), r.headers.get('Content-Type', 'application/pdf'))
        except Exception as e:
            return self.responder(502, {'erro': str(e)})


def eh_autentique(host):
    return host == 'autentique.com.br' or host.endswith('.autentique.com.br')


class SemTokenForaDoAutentique(urllib.request.HTTPRedirectHandler):
    """A via assinada redireciona para o Google Storage: segue sem levar o token."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parsed = urllib.parse.urlparse(newurl)
        if parsed.scheme != 'https' or parsed.username or parsed.password or not any((parsed.hostname or '') == h or (parsed.hostname or '').endswith('.' + h) for h in HOSTS_ARQUIVOS):
            raise urllib.error.URLError('Redirecionamento para endereço não permitido.')
        novo = super().redirect_request(req, fp, code, msg, headers, newurl)
        if novo is not None and not eh_autentique(urllib.parse.urlparse(newurl).hostname or ''):
            novo.remove_header('Authorization')
        return novo


ABRIR_ARQUIVO = urllib.request.build_opener(SemTokenForaDoAutentique)
ABRIR_API = urllib.request.build_opener(NoRedirect)


class ServidorIPv6(http.server.ThreadingHTTPServer):
    address_family = socket.AF_INET6

    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
        super().server_bind()


if __name__ == '__main__':
    import threading
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get('PORT', 3005))
    # Escuta tanto em IPv4 (127.0.0.1) quanto em IPv6 (::1) para evitar ERR_CONNECTION_REFUSED
    servidores = []
    for cls, host in ((http.server.ThreadingHTTPServer, '127.0.0.1'), (ServidorIPv6, '::1')):
        try:
            servidores.append(cls((host, porta), Handler))
        except OSError:
            pass
    if not servidores:
        sys.exit(f'A porta {porta} já está em uso. Feche o outro servidor ou use: python3 server.py 3030')
    for s in servidores[1:]:
        threading.Thread(target=s.serve_forever, daemon=True).start()
    print(f'Fizgo · Propostas & Contratos em http://localhost:{porta}')
    briefing_api.start_worker()
    servidores[0].serve_forever()
