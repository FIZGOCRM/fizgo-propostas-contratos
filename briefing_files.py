"""Anexos do cadastro, guardados junto das respostas privadas do formulário."""
import base64
import binascii
import re
import xml.etree.ElementTree as ET

MAX_FILE_BYTES = 1572864
TYPES = ('image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'application/pdf')
SVG_TAGS = set('svg g path rect circle ellipse line polyline polygon defs linearGradient radialGradient stop clipPath mask title desc text tspan style symbol use pattern filter feGaussianBlur feOffset feBlend feColorMatrix feComposite feFlood feMerge feMergeNode feDropShadow'.lower().split())


def safe_svg(data):
    try:
        source = data.decode('utf-8-sig')
        if re.search(r'<!DOCTYPE|<!ENTITY|\bon[a-z]+\s*=|javascript\s*:|@import', source, re.I):
            return False
        root = ET.fromstring(source)
        if root.tag.split('}')[-1].lower() != 'svg':
            return False
        for node in root.iter():
            if node.tag.startswith('{') and not node.tag.startswith('{http://www.w3.org/2000/svg}'):
                return False
            if node.tag.split('}')[-1].lower() not in SVG_TAGS:
                return False
            for key, value in node.attrib.items():
                if key.split('}')[-1].lower().startswith('on'):
                    return False
                if key.split('}')[-1].lower() == 'href' and not value.startswith('#'):
                    return False
        return not any(not match.group(1).startswith('#') for match in re.finditer(r'url\(\s*[\"\']?([^\s)\"\';]+)[\"\']?\s*\)', source, re.I))
    except (UnicodeError, ET.ParseError, ValueError):
        return False


def clean_file(value, required=False):
    if value in ('', None):
        if required:
            raise ValueError('Envie o arquivo solicitado.')
        return ''
    if not isinstance(value, dict):
        raise ValueError('Arquivo inválido.')
    name, kind, data_url, size = (value.get(key) for key in ('name', 'type', 'dataUrl', 'size'))
    if not isinstance(name, str) or not name.strip() or len(name) > 180 or kind not in TYPES or not isinstance(data_url, str) or len(data_url) > 2100000 or not isinstance(size, int) or isinstance(size, bool):
        raise ValueError('Arquivo inválido.')
    if not data_url.startswith('data:' + kind + ';base64,'):
        raise ValueError('Formato do arquivo inválido.')
    try:
        data = base64.b64decode(data_url.split(',', 1)[1], validate=True)
    except (ValueError, binascii.Error):
        raise ValueError('Arquivo inválido.')
    if not data or len(data) != size or size > MAX_FILE_BYTES:
        raise ValueError('Use um arquivo de até 1,5 MB.')
    valid = {
        'image/png': lambda: data.startswith(b'\x89PNG\r\n\x1a\n'),
        'image/jpeg': lambda: data.startswith(b'\xff\xd8\xff'),
        'image/webp': lambda: data.startswith(b'RIFF') and data[8:12] == b'WEBP',
        'application/pdf': lambda: data.startswith(b'%PDF-'),
        'image/svg+xml': lambda: safe_svg(data),
    }[kind]()
    if not valid:
        raise ValueError('Conteúdo inválido. Para SVG, use uma arte sem scripts ou recursos externos.')
    name = re.sub(r'[\x00-\x1f]', '', name).replace('\\', '/').split('/')[-1]
    if not name.strip():
        raise ValueError('Nome do arquivo inválido.')
    extensions = {'image/png': ('.png',), 'image/jpeg': ('.jpg', '.jpeg'), 'image/webp': ('.webp',), 'image/svg+xml': ('.svg',), 'application/pdf': ('.pdf',)}[kind]
    if not name.lower().endswith(extensions):
        name = name[:170] + extensions[0]
    return {'name': name, 'type': kind, 'size': size, 'dataUrl': data_url}


def upgrade_logo_questions(questions):
    for q in questions:
        if q.get('id') != 'cadastro_canais' or q.get('type') != 'group':
            continue
        fields = q.get('fields', [])
        if len(fields) >= 20 or any(f.get('id') == 'logo' for f in fields):
            return False
        for i, field in enumerate(fields):
            if field.get('id') == 'materiais' and field.get('label') == 'Link de logotipo, fotos ou identidade visual':
                fields.insert(i, {'id': 'logo', 'label': 'Envie o logotipo da sua empresa', 'type': 'file', 'required': False})
                field['label'] = 'Link de outros materiais (opcional)'
                return True
    return False
