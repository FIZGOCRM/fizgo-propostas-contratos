"""Configuração de e-mail privada do servidor; chaves não integram o estado do navegador."""
import base64
import copy
import json
import os
import re
import tempfile
import threading
from email.utils import parseaddr
from pathlib import Path
from urllib.parse import urlparse

LOCK = threading.RLock()
DEFAULT_FLOWS = [
    {'id': 'internal_completed', 'name': 'Avisar a equipe', 'audience': 'internal', 'delayMinutes': 0, 'enabled': True,
     'subject': 'Cadastro concluído · {cliente}',
     'text': 'O formulário de entrada de {cliente} foi concluído.\n\nPróximo passo: revisar o cadastro e agendar o onboarding. Consulte as respostas em Entrada de clientes.\n\n{empresa}'},
    {'id': 'client_confirmation', 'name': 'Confirmar ao cliente', 'audience': 'client', 'delayMinutes': 0, 'enabled': False,
     'subject': 'Recebemos seu cadastro · {empresa}',
     'text': 'Olá, {cliente}!\n\nRecebemos seu formulário. Nossa equipe vai revisar as informações e entrar em contato para combinar o onboarding.\n\nObrigado por compartilhar seu contexto.\n{empresa}'},
]


def valid_email(value):
    return isinstance(value, str) and len(value) <= 254 and bool(re.fullmatch(r'[^\s@<>,;:"()\[\]\\\r\n]+@[^\s@<>,;:"()\[\]\\\r\n]+\.[^\s@<>,;:"()\[\]\\\r\n]+', value))


def valid_sender(value):
    return isinstance(value, str) and len(value) <= 320 and not re.search(r'[\r\n]', value) and valid_email(parseaddr(value)[1]) and value.count('@') == 1


def private_path():
    return Path(os.environ.get('FIZGO_PRIVATE_DIR', Path(__file__).parent / '.private')) / 'mail-settings.json'


def load():
    legacy = bool(os.environ.get('FIZGO_SMTP_HOST') and valid_sender(os.environ.get('FIZGO_SMTP_FROM', '')))
    config = {
        'provider': os.environ.get('FIZGO_MAIL_PROVIDER') or ('smtp' if legacy else 'resend'),
        'enabled': os.environ.get('FIZGO_MAIL_ENABLED', 'true' if legacy else 'false').lower() == 'true',
        'apiKey': os.environ.get('RESEND_API_KEY', ''),
        'webhookSecret': os.environ.get('RESEND_WEBHOOK_SECRET', ''),
        'from': os.environ.get('RESEND_FROM', '') or os.environ.get('FIZGO_SMTP_FROM', ''),
        'replyTo': os.environ.get('FIZGO_MAIL_REPLY_TO', ''),
        'notifyTo': os.environ.get('FIZGO_NOTIFY_TO', 'suporte@fizgodigital.com.br'),
        'brandName': os.environ.get('FIZGO_MAIL_BRAND', 'Fizgo Digital'),
        'accent': '#233C42', 'appUrl': os.environ.get('FIZGO_APP_URL', ''),
        'flows': copy.deepcopy(DEFAULT_FLOWS),
    }
    defaults = copy.deepcopy(config)
    with LOCK:
        try:
            saved = json.loads(private_path().read_text())
            if not isinstance(saved, dict):
                raise ValueError('Configuração de e-mail inválida.')
            config.update(saved)
            if config['provider'] not in ('resend', 'smtp') or not isinstance(config['enabled'], bool):
                raise ValueError('Configuração de e-mail inválida.')
            for key in ('apiKey', 'webhookSecret', 'from', 'replyTo', 'notifyTo', 'brandName', 'accent', 'appUrl'):
                if not isinstance(config[key], str):
                    raise ValueError('Configuração de e-mail inválida.')
            config['flows'] = clean_flows(config['flows'])
        except FileNotFoundError:
            pass
        except (ValueError, OSError):
            config = defaults
            config['enabled'] = False
            config['configurationError'] = True
    return config


def ready(config, active=True):
    if active and not config.get('enabled'):
        return False
    if not valid_sender(config.get('from', '')):
        return False
    if config.get('provider') == 'smtp':
        return bool(os.environ.get('FIZGO_SMTP_HOST'))
    return config.get('provider') == 'resend' and bool(re.fullmatch(r're_[A-Za-z0-9_-]{8,196}', config.get('apiKey', '')))


def public(config=None):
    config = config or load()
    visible = {key: copy.deepcopy(config[key]) for key in ('provider', 'enabled', 'from', 'replyTo', 'notifyTo', 'brandName', 'accent', 'appUrl', 'flows')}
    visible.update({'apiKeyConfigured': bool(config.get('apiKey')), 'webhookConfigured': bool(config.get('webhookSecret')), 'ready': ready(config, False), 'active': ready(config), 'configurationError': bool(config.get('configurationError')), 'webhookPath': '/api/email/resend/webhook'})
    return visible


def clean_flows(flows):
    if not isinstance(flows, list) or not 1 <= len(flows) <= 12:
        raise ValueError('Use entre 1 e 12 etapas no fluxo.')
    result, ids = [], set()
    for item in flows:
        if not isinstance(item, dict) or not isinstance(item.get('id'), str) or not re.fullmatch(r'[a-zA-Z0-9_-]{1,60}', item['id']) or item['id'] in ids:
            raise ValueError('Etapa inválida ou repetida.')
        ids.add(item['id'])
        if item.get('audience') not in ('internal', 'client'):
            raise ValueError('Escolha equipe ou cliente como destinatário.')
        if not isinstance(item.get('enabled'), bool):
            raise ValueError('Informe se a etapa está ativa.')
        delay = item.get('delayMinutes', 0)
        if isinstance(delay, bool) or not isinstance(delay, (int, float)) or not 0 <= delay <= 20160:
            raise ValueError('A espera deve ser entre zero e 14 dias.')
        row = {'id': item['id'], 'audience': item['audience'], 'delayMinutes': int(delay), 'enabled': bool(item.get('enabled'))}
        for key, limit in (('name', 120), ('subject', 300), ('text', 12000)):
            value = item.get(key, '')
            if not isinstance(value, str) or not value.strip() or len(value) > limit or (key != 'text' and re.search(r'[\r\n]', value)):
                raise ValueError('Preencha nome, assunto e texto válidos para cada etapa.')
            if any(name not in ('cliente', 'empresa') for name in re.findall(r'\{(\w+)\}', value)):
                raise ValueError('As variáveis disponíveis são {cliente} e {empresa}.')
            row[key] = value.strip()
        result.append(row)
    return result


def save(changes):
    if not isinstance(changes, dict):
        raise ValueError('Configuração inválida.')
    with LOCK:
        config = load()
        for key in ('provider', 'enabled', 'from', 'replyTo', 'notifyTo', 'brandName', 'accent', 'appUrl'):
            if key in changes:
                config[key] = changes[key]
        for key, prefix in (('apiKey', 're_'), ('webhookSecret', 'whsec_')):
            if changes.get(key):
                value = changes[key]
                if not isinstance(value, str) or not value.startswith(prefix) or len(value) > 256 or re.search(r'\s', value):
                    raise ValueError('Chave inválida: ' + key)
                if key == 'apiKey' and not re.fullmatch(r're_[A-Za-z0-9_-]{8,196}', value):
                    raise ValueError('Chave da API Resend inválida.')
                if key == 'webhookSecret':
                    try:
                        decoded = base64.b64decode(value[6:] + '=' * (-len(value[6:]) % 4), validate=True)
                        if len(decoded) < 16:
                            raise ValueError()
                    except ValueError:
                        raise ValueError('Segredo de assinatura do webhook inválido.') from None
                config[key] = value
        if config['provider'] not in ('resend', 'smtp') or not isinstance(config['enabled'], bool):
            raise ValueError('Selecione o provedor e o estado da automação.')
        for key in ('from', 'replyTo', 'notifyTo', 'brandName', 'accent', 'appUrl'):
            if not isinstance(config[key], str) or len(config[key]) > 500 or re.search(r'[\r\n]', config[key]):
                raise ValueError('Configuração inválida: ' + key)
            config[key] = config[key].strip()
        if config['from'] and not valid_sender(config['from']):
            raise ValueError('Informe um remetente válido, como Equipe <email@dominio.com.br>.')
        for key in ('replyTo', 'notifyTo'):
            if config[key] and not valid_email(config[key]):
                raise ValueError('E-mail inválido: ' + key)
        if not config['brandName'] or not re.fullmatch(r'#[0-9a-fA-F]{6}', config['accent']):
            raise ValueError('Informe o nome da empresa e uma cor hexadecimal.')
        if config['appUrl']:
            url = urlparse(config['appUrl'])
            if not url.hostname or url.username or url.password or (url.scheme != 'https' and not (url.scheme == 'http' and url.hostname in ('localhost', '127.0.0.1', '::1'))):
                raise ValueError('Use HTTPS no endereço do sistema, ou localhost para desenvolvimento.')
        if 'flows' in changes:
            config['flows'] = clean_flows(changes['flows'])
        if config['enabled'] and not ready(config, False):
            raise ValueError('Cadastre a chave da API e o remetente antes de ativar o envio.')
        config.pop('configurationError', None)
        path = private_path()
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        fd, temporary = tempfile.mkstemp(prefix='mail-', suffix='.tmp', dir=path.parent)
        try:
            with os.fdopen(fd, 'w') as file:
                json.dump(config, file, ensure_ascii=False)
            os.chmod(temporary, 0o600)
            os.replace(temporary, path)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)
        return public(config)
