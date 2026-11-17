// Distribui blocos HTML em páginas A4 medindo o conteúdo real no navegador.
// Cada bloco: { html, keep } — keep=true mantém o bloco junto do próximo (ex.: títulos).

let fontsReady = null;
export function ensureFonts() {
  fontsReady ||= Promise.all([
    '400 16px Nunito', '600 16px Nunito', '700 16px Nunito', '800 16px Nunito', '400 italic 16px Nunito',
    '400 16px Poppins', '500 16px Poppins', '600 16px Poppins', '700 16px Poppins', '400 16px Allison',
    '400 16px "Plus Jakarta Sans"', '500 16px "Plus Jakarta Sans"', '600 16px "Plus Jakarta Sans"', '700 16px "Plus Jakarta Sans"', '800 16px "Plus Jakarta Sans"',
    'italic 400 16px "Instrument Serif"', '400 16px "Instrument Serif"',
  ].map((f) => document.fonts.load(f).catch(() => null))).then(() => document.fonts.ready);
  return fontsReady;
}

export function paginate(blocks, shell) {
  const host = document.createElement('div');
  host.className = 'fz-doc';
  host.style.cssText = 'position:absolute;left:-20000px;top:0;visibility:hidden;';
  document.body.appendChild(host);

  const pages = [];
  let cur, body;
  const newPage = () => {
    host.innerHTML = shell();
    body = host.querySelector('.page-body');
    cur = [];
    pages.push(cur);
  };
  const overflow = () => body.clientHeight > 0 && body.scrollHeight > body.clientHeight + 1;
  const toEl = (html) => { const t = document.createElement('div'); t.innerHTML = html; return t.firstElementChild || t; };
  const fits = (el) => {
    body.appendChild(el);
    const ok = !overflow();
    el.remove();
    return ok;
  };

  newPage();
  for (const b of blocks) {
    let el = toEl(b.html);
    if (!fits(el) && cur.length) {
      // Leva junto títulos que ficariam sozinhos no pé da página
      let carry = 0;
      while (carry < cur.length && cur[cur.length - 1 - carry].keep) carry++;
      if (carry === cur.length) carry = 0;
      const moved = carry ? cur.splice(cur.length - carry, carry) : [];
      newPage();
      for (const m of moved) { body.appendChild(toEl(m.html)); cur.push(m); }
    }
    // Um plano, parágrafo ou tabela também pode ser maior que uma página inteira.
    // Divide seu conteúdo mantendo as mesmas caixas, colunas e cabeçalhos.
    while (!fits(el)) {
      const parts = splitElement(el, fits);
      if (!parts) {
        host.remove();
        throw Error('Um bloco do documento excede a página. Reduza a imagem ou o conteúdo indivisível.');
      }
      const [head, tail] = parts;
      body.appendChild(head);
      cur.push({ html: head.outerHTML, keep: false });
      newPage();
      el = tail;
    }
    body.appendChild(el);
    cur.push({ ...b, html: el.outerHTML });
  }
  host.remove();
  return pages.filter((p) => p.length).map((p) => p.map((b) => b.html).join(''));
}

// Retorna o maior prefixo que cabe, sem eliminar conteúdo do restante.
function splitElement(el, fits) {
  if (el.matches?.('svg, img, canvas, .ct-sigs')) return null;
  if ((el.matches?.('.plan') && el.children.length === 2) || el.tagName === 'TR') {
    const head = el.cloneNode(false), tail = el.cloneNode(false);
    const columns = [...el.children];
    for (const column of columns) {
      head.appendChild(column.cloneNode(false));
      tail.appendChild(column.cloneNode(false));
    }
    let remaining = false, added = false;
    for (const [i, column] of columns.entries()) {
      const target = head.children[i];
      const next = column.cloneNode(true);
      const test = part => {
        target.replaceWith(part);
        const ok = fits(head);
        part.replaceWith(target);
        return ok;
      };
      if (test(next)) { target.replaceWith(next); added ||= !!next.textContent.trim(); }
      else {
        const parts = splitElement(column, test);
        if (!parts) return null;
        target.replaceWith(parts[0]); tail.children[i].replaceWith(parts[1]);
        remaining = true; added = true;
      }
    }
    return remaining && added && fits(head) ? [head, tail] : null;
  }
  const head = el.cloneNode(false), tail = el.cloneNode(false);
  const nodes = [...el.childNodes].filter(node => el.tagName !== 'TABLE' || node.nodeType !== 3 || node.textContent.trim());
  // Repete o cabeçalho da tabela em todas as páginas, sem repetir os valores do rodapé.
  if (el.tagName === 'TABLE' && nodes[0]?.nodeName === 'THEAD') {
    const heading = nodes.shift();
    head.appendChild(heading.cloneNode(true)); tail.appendChild(heading.cloneNode(true));
  }
  let content = false;
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i], copy = node.cloneNode(true);
    head.appendChild(copy);
    if (fits(head)) { content ||= !!copy.textContent?.trim(); continue; }
    copy.remove();
    let parts = null;
    if (node.nodeType === 3) {
      const text = node.textContent;
      let low = 0, high = text.length;
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        head.appendChild(document.createTextNode(text.slice(0, mid)));
        const ok = fits(head);
        head.lastChild.remove();
        if (ok) low = mid; else high = mid - 1;
      }
      // Prefere não separar palavras; textos sem espaços continuam podendo quebrar.
      const boundary = text.lastIndexOf(' ', low);
      const cut = boundary > low * 0.6 ? boundary + 1 : low;
      if (cut > 0 && cut < text.length) parts = [document.createTextNode(text.slice(0, cut)), document.createTextNode(text.slice(cut))];
    } else if (node.nodeType === 1 && !(content && node.matches('li, tr, p, .bonus'))) {
      parts = splitElement(node, part => {
        head.appendChild(part);
        const ok = fits(head);
        part.remove();
        return ok;
      });
    }
    if (parts) { head.appendChild(parts[0]); tail.appendChild(parts[1]); content = true; }
    else tail.appendChild(node.cloneNode(true));
    for (const rest of nodes.slice(i + 1)) tail.appendChild(rest.cloneNode(true));
    return content ? [head, tail] : null;
  }
  return null;
}

export function paginateRenderedPage(html) {
  const template = document.createElement('div');
  template.innerHTML = html;
  const body = template.querySelector('.page-body');
  if (!body) return [html];
  const blocks = [...body.children].filter(el => !el.classList.contains('spacer')).map(el => ({
    html: el.outerHTML, keep: el.matches('.eyebrow, h2, h3, .plan-head'),
  }));
  body.innerHTML = '';
  const shell = () => template.innerHTML;
  return paginate(blocks, shell).map(content => {
    body.innerHTML = content;
    return template.innerHTML;
  });
}
