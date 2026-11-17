import { esc, uid, fmtDate, imagemReduzida, setPath, toast, excerpt } from './util.js';
import { activeSLAs, activeChecklist, completionCriteria, completionIssues, agreementIssues, SERVICE_LABELS, syncCommercialHandoff, PROCESS_SOURCE, ensureOperationsSlides } from './onboarding-operations.js';

const text = value => esc(value || '').replace(/\n/g, '<br>');
const input = (path, label, value, type = 'text') => `<label class="ops-field"><span>${label}</span>${type === 'textarea' ? `<textarea rows="3" data-ops="${path}">${esc(value || '')}</textarea>` : `<input type="${type}" ${type === 'number' ? 'min="0" step="1"' : ''} data-ops="${path}" value="${esc(value ?? '')}">`}</label>`;
const cell = (list, index, key, value, type = 'text') => `<input type="${type}" ${type === 'number' ? 'min="0" step="1"' : ''} data-list="${list}" data-index="${index}" data-key="${key}" value="${esc(value ?? '')}" aria-label="${esc(key)}">`;
const avatar = p => /^(data:image\/(png|jpeg|webp);base64,)/.test(p.foto || '') ? `<img src="${esc(p.foto)}" alt="${esc(p.nome)}">` : `<span>${esc((p.nome || p.cargo || '?').split(/\s+/).slice(0, 2).map(v => v[0]).join(''))}</span>`;
const options = (values, selected) => values.map(value => `<option ${selected === value ? 'selected' : ''}>${esc(value)}</option>`).join('');

export function operationsProgressHTML(s) {
  const rows = completionCriteria(s), count = rows.filter(([, , ok]) => ok).length;
  return `<div class="ops-progress-head"><strong>${count}/${rows.length} etapas concluídas</strong><span>${rows.length ? Math.round(count / rows.length * 100) : 0}%</span></div><progress max="${rows.length || 1}" value="${count}"></progress><div class="ops-gates">${rows.map(([, label, ok]) => `<span class="${ok ? 'done' : ''}">${ok ? '✓' : '○'} ${esc(label)}</span>`).join('')}</div>`;
}
export function operationsEditorHTML(s, state) {
  const op = s.operacao, c = op.combinados;
  return `<div class="ops-workspace">
    <header class="ops-hero"><div><span class="ops-eyebrow">DO COMBINADO À ENTREGA</span><h2>${s.tipo === 'alinhamento' ? 'Um ciclo revisto. Um próximo passo claro.' : 'Tudo pronto para começar bem.'}</h2><p>Equipe, prazos, aprovações e decisões do projeto em um só lugar.</p></div><div class="ops-actions"><button class="btn btn-go" data-ops-act="guide">Baixar Guia do Cliente</button><button class="btn" data-ops-act="meeting">${op.reuniao.realizadaEm ? '✓ Reunião realizada' : 'Registrar reunião realizada'}</button></div></header>
    <section class="ops-card" id="ops-progress">${operationsProgressHTML(s)}</section>
    ${s.tipo === 'alinhamento' ? alignmentEditor(s) : `<details class="ops-card" open><summary>01 · Passagem do comercial para a operação <small>Uso interno</small></summary><p>Confira o que foi vendido antes de pedir novas informações ao cliente. Promessas e notas internas ficam fora do Guia do Cliente.</p><div class="ops-actions"><button class="btn btn-sm" data-ops-act="import">Atualizar a partir do contrato / proposta aprovada</button><span class="small muted">${esc(op.passagem.fonte || 'Preenchimento manual')}</span></div><div class="ops-grid">
      ${input('passagem.escopo', 'Escopo contratado · uma entrega por linha', op.passagem.escopo, 'textarea')}
      ${input('passagem.objetivo', 'Objetivo principal da contratação', op.passagem.objetivo, 'textarea')}
      ${input('passagem.promessas', 'Promessas e condições negociadas · interno', op.passagem.promessas, 'textarea')}
      ${input('passagem.particularidades', 'Particularidades e alertas para a equipe · interno', op.passagem.particularidades, 'textarea')}
      ${input('passagem.verbaMidia', 'Verba de mídia separada do serviço da agência', op.passagem.verbaMidia)}
    </div><div class="ops-actions"><button class="btn btn-sm" data-ops-act="review-handoff">${op.passagem.revisadoEm ? '✓ Passagem conferida' : 'Conferir passagem comercial'}</button><button class="btn btn-sm" data-ops-act="review-scope">${op.reuniao.escopoConfirmadoEm ? '✓ Escopo alinhado com o cliente' : 'Registrar alinhamento do escopo'}</button><button class="btn btn-sm" data-ops-act="review-form">${op.reuniao.formularioRevisadoEm ? '✓ Formulário revisado' : 'Marcar formulário revisado'}</button></div></details>`}
    <section class="ops-card"><div class="ops-card-head"><h3>Equipe do projeto</h3><button class="btn btn-sm" data-ops-act="add-person">+ Responsável</button></div><div class="ops-team-editor">${op.equipe.map((p, i) => `<article class="ops-person-edit"><div class="ops-avatar">${avatar(p)}</div><label class="ops-upload">Subir foto<input type="file" accept="image/png,image/jpeg,image/webp" data-person-photo="${i}"></label><label>Função${cell('equipe', i, 'cargo', p.cargo)}</label><label>Nome${cell('equipe', i, 'nome', p.nome)}</label><label>Contato profissional${cell('equipe', i, 'contato', p.contato)}</label><select data-team-pick="${i}" aria-label="Selecionar profissional"><option value="">Aproveitar cadastro da equipe…</option>${(state.colaboradores || []).map(col => `<option value="${esc(col.id)}">${esc(col.nome)} · ${esc(col.cargo || col.tipo)}</option>`).join('')}</select><button class="btn btn-sm btn-ghost" data-remove="equipe" data-index="${i}">Remover</button></article>`).join('')}</div></section>
    <section class="ops-card"><h3>Serviços deste projeto</h3><p>Os serviços selecionados definem quais prazos e acessos são aplicáveis.</p><div class="ops-service-picks">${Object.entries(SERVICE_LABELS).map(([id, label]) => `<label><input type="checkbox" data-service="${id}" ${op.servicos.includes(id) ? 'checked' : ''}> ${label}</label>`).join('')}</div></section>
    <section class="ops-card"><div class="ops-card-head"><div><span class="ops-eyebrow">SLA · ACORDO DE NÍVEL DE SERVIÇO</span><h3>Prazos que todos conhecem.</h3></div><button class="btn btn-sm" data-ops-act="add-sla">+ Prazo</button></div><p>Os prazos começam após o marco indicado. Horas úteis seguem o horário de atendimento; o contrato e os combinados específicos do cliente precisam ser conferidos.</p><div class="ops-sla-editor">${op.sla.map((row, i) => `<article><label class="ops-toggle"><input type="checkbox" data-sla-active="${i}" ${row.ativo !== false ? 'checked' : ''}> Incluir</label><label>Entrega${cell('sla', i, 'entrega', row.entrega)}</label><label>Prazo${cell('sla', i, 'prazo', row.prazo, 'number')}</label><label>Unidade${cell('sla', i, 'unidade', row.unidade)}</label><label>Contado a partir de${cell('sla', i, 'inicio', row.inicio)}</label><label>Responsável${cell('sla', i, 'responsavel', row.responsavel)}</label><label>Aplicação<select data-list="sla" data-index="${i}" data-key="servico"><option value="">Todos os projetos</option>${Object.entries(SERVICE_LABELS).map(([id, label]) => `<option value="${id}" ${row.servico === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label><button class="btn btn-sm btn-ghost" data-remove="sla" data-index="${i}">Remover</button></article>`).join('')}</div><p class="small muted">Base inicial: <a href="${PROCESS_SOURCE.url}" target="_blank" rel="noopener">${PROCESS_SOURCE.title}</a>. Primeira resposta e início do tráfego vêm do roteiro de onboarding. São referências editáveis, a confirmar para cada projeto.</p></section>
    <section class="ops-card"><span class="ops-eyebrow">APROVAÇÕES E AJUSTES</span><h3>Um retorno consolidado. Uma decisão clara.</h3><div class="ops-grid">
      ${input('combinados.canal', 'Canal oficial e canal de aprovação', c.canal)}
      ${input('combinados.horario', 'Horário de atendimento e fuso', c.horario)}
      ${input('combinados.aprovador', 'Quem dá a aprovação final?', c.aprovador)}
      ${input('combinados.contatoAprovador', 'Contato do aprovador', c.contatoAprovador)}
      ${input('combinados.aprovacaoHoras', 'Prazo de retorno do cliente · horas', c.aprovacaoHoras, 'number')}
      ${input('combinados.rodadas', 'Rodadas de ajustes incluídas', c.rodadas, 'number')}
      ${input('combinados.revisaoTecnica', 'Revisão técnica · médico / jurídico, quando aplicável', c.revisaoTecnica)}
      ${input('combinados.urgencias', 'Extras, urgências e mudanças de briefing', c.urgencias, 'textarea')}
      ${input('combinados.regra', 'O que acontece quando falta retorno?', c.regra, 'textarea')}
      ${input('combinados.validadoPor', 'Combinados confirmados com', c.validadoPor)}
    </div><p class="ops-note">A publicação exige aprovação expressa. Erros da agência são corrigidos sem consumir as rodadas de mudança de briefing. Estes combinados não alteram automaticamente um contrato assinado.</p><button class="btn btn-go" data-ops-act="validate">${c.validadoEm ? '✓ Combinados validados em ' + fmtDate(c.validadoEm.slice(0, 10)) : 'Registrar validação dos combinados'}</button></section>
    <section class="ops-card"><div class="ops-card-head"><h3>Materiais, acessos e pendências</h3><button class="btn btn-sm" data-ops-act="add-check">+ Item</button></div><p>Conceda acessos por convite nas plataformas. Registre aqui o status, o responsável e o prazo.</p><div class="ops-check-editor">${activeChecklist(s).map(item => { const i = op.checklist.indexOf(item); return `<article><div><label>Item${cell('checklist', i, 'nome', item.nome)}</label><label class="ops-toggle"><input type="checkbox" data-essential="${i}" ${item.essencial ? 'checked' : ''}> Essencial para começar</label></div><label>Status<select data-list="checklist" data-index="${i}" data-key="status">${options(['Pendente', 'Em andamento', 'Concluído', 'Não se aplica'], item.status)}</select></label><label>Responsável${cell('checklist', i, 'responsavel', item.responsavel)}</label><label>Prazo${cell('checklist', i, 'prazo', item.prazo, 'date')}</label><label>Observação / justificativa${cell('checklist', i, 'observacao', item.observacao)}</label><button class="btn btn-sm btn-ghost" data-remove="checklist" data-index="${i}">Remover</button></article>`; }).join('')}</div></section>
    <section class="ops-card"><div class="ops-card-head"><h3>Ferramentas e links para o cliente</h3><button class="btn btn-sm" data-ops-act="add-tool">+ Ferramenta</button></div><p>Inclua o link do ambiente deste cliente, sua finalidade e quem ajudará no acesso.</p><div class="ops-tool-editor">${op.ferramentas.map((t, i) => `<article><label class="ops-toggle"><input type="checkbox" data-tool-active="${i}" ${t.ativo !== false ? 'checked' : ''}> Incluir no guia</label><label>Ferramenta${cell('ferramentas', i, 'nome', t.nome)}</label><label>Para que serve${cell('ferramentas', i, 'finalidade', t.finalidade)}</label><label>Link do cliente${cell('ferramentas', i, 'url', t.url, 'url')}</label><label>Tutorial${cell('ferramentas', i, 'tutorial', t.tutorial, 'url')}</label><label>Responsável${cell('ferramentas', i, 'responsavel', t.responsavel)}</label><label>Status<select data-list="ferramentas" data-index="${i}" data-key="status">${options(['A configurar', 'Convite enviado', 'Acesso confirmado', 'Não se aplica'], t.status)}</select></label><button class="btn btn-sm btn-ghost" data-remove="ferramentas" data-index="${i}">Remover</button></article>`).join('')}</div></section>
    <section class="ops-card"><h3>Documento final do cliente</h3><div class="ops-grid">${input('guia.introducao', 'Mensagem de apresentação da empresa', op.guia.introducao, 'textarea')}${input('guia.observacoes', 'Orientações finais para o cliente', op.guia.observacoes, 'textarea')}${input('gravacao.aviso', 'Aviso lido antes de iniciar uma gravação', op.gravacao.aviso, 'textarea')}${input('gravacao.link', 'Link da gravação compartilhada com o cliente · opcional', op.gravacao.link, 'url')}</div><p>O guia reúne empresa, escopo, responsáveis, SLAs, aprovações, ferramentas e decisões. Notas internas da passagem comercial e dados financeiros pessoais ficam fora.</p><div class="ops-actions"><button class="btn btn-go" data-ops-act="guide">Baixar Guia do Cliente</button><button class="btn" data-ops-act="delivered">${op.guia.entregueEm ? '✓ Entrega registrada' : 'Registrar entrega ao cliente'}</button></div></section>
  </div>`;
}

function alignmentEditor(s) {
  const a = s.operacao.alinhamento;
  return `<section class="ops-card"><span class="ops-eyebrow">ESCUTA, CONTEXTO E EVOLUÇÃO</span><h3>Como foi este ciclo? Para onde vamos?</h3><div class="ops-grid">
    ${input('alinhamento.periodoInicio', 'Início do período analisado', a.periodoInicio, 'date')}${input('alinhamento.periodoFim', 'Fim do período analisado', a.periodoFim, 'date')}
    ${input('alinhamento.percepcao', 'Como você avalia o trabalho? O que fez diferença?', a.percepcao, 'textarea')}
    ${input('alinhamento.melhorias', 'O que precisa melhorar? O que vamos corrigir?', a.melhorias, 'textarea')}
    ${input('alinhamento.planosEmpresa', 'Quais são os próximos planos e prioridades da empresa?', a.planosEmpresa, 'textarea')}
    ${input('alinhamento.oportunidades', 'Que propostas ou oportunidades devemos estudar?', a.oportunidades, 'textarea')}
    ${input('alinhamento.decisao', 'Decisão acordada para o próximo ciclo', a.decisao, 'textarea')}
    ${input('alinhamento.proximaData', 'Próxima reunião', a.proximaData, 'date')}
  </div><h4>Próximas ações</h4><div class="ops-action-editor">${a.acoes.map((row, i) => `<article><label>Ação${cell('alinhamento.acoes', i, 'acao', row.acao)}</label><label>Responsável${cell('alinhamento.acoes', i, 'responsavel', row.responsavel)}</label><label>Prazo${cell('alinhamento.acoes', i, 'prazo', row.prazo, 'date')}</label><label>Status<select data-list="alinhamento.acoes" data-index="${i}" data-key="status">${options(['Pendente', 'Em andamento', 'Concluído'], row.status)}</select></label><button class="btn btn-sm btn-ghost" data-remove="alinhamento.acoes" data-index="${i}">Remover</button></article>`).join('')}</div><div class="ops-actions"><button class="btn" data-ops-act="add-action">+ Ação com responsável e prazo</button><button class="btn" data-ops-act="proposals">Vincular propostas para o futuro</button></div></section>`;
}

export function bindOperations(host, s, state, { save, rerender, guide, proposals }) {
  const op = s.operacao;
  const listFor = name => name === 'alinhamento.acoes' ? op.alinhamento.acoes : op[name];
  const changed = () => {
    if (s.status === 'Concluído' && completionIssues(s).length) s.status = 'Pendente Ação';
    save();
    const progress = host.querySelector('#ops-progress');
    if (progress) progress.innerHTML = operationsProgressHTML(s);
  };
  host.querySelectorAll('[data-ops]').forEach(el => {
    el.addEventListener('input', () => {
      setPath(op, el.dataset.ops, el.type === 'number' ? Number(el.value) : el.value);
      if (el.dataset.ops.startsWith('combinados.')) op.combinados.validadoEm = '';
      if (el.dataset.ops.startsWith('passagem.')) { op.passagem.revisadoEm = ''; op.reuniao.escopoConfirmadoEm = ''; }
      changed();
    });
  });
  host.querySelectorAll('[data-list]').forEach(el => {
    const update = () => {
      const row = listFor(el.dataset.list)?.[Number(el.dataset.index)];
      if (!row) return;
      row[el.dataset.key] = el.type === 'number' ? Number(el.value) : el.value;
      if (el.dataset.list === 'sla') op.combinados.validadoEm = '';
      changed();
    };
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', update);
  });
  host.querySelectorAll('[data-service]').forEach(el => el.addEventListener('change', () => {
    op.servicos = [...host.querySelectorAll('[data-service]:checked')].map(input => input.dataset.service);
    op.combinados.validadoEm = ''; changed(); rerender();
  }));
  for (const [attr, list, key] of [['data-sla-active', 'sla', 'ativo'], ['data-essential', 'checklist', 'essencial'], ['data-tool-active', 'ferramentas', 'ativo']]) {
    host.querySelectorAll('[' + attr + ']').forEach(el => el.addEventListener('change', () => {
      op[list][Number(el.getAttribute(attr))][key] = el.checked;
      if (list === 'sla') op.combinados.validadoEm = '';
      changed();
    }));
  }
  host.querySelectorAll('[data-remove]').forEach(el => el.addEventListener('click', () => {
    listFor(el.dataset.remove).splice(Number(el.dataset.index), 1);
    if (el.dataset.remove === 'sla') op.combinados.validadoEm = '';
    changed(); rerender();
  }));
  host.querySelectorAll('[data-team-pick]').forEach(el => el.addEventListener('change', () => {
    const col = state.colaboradores.find(c => c.id === el.value), person = op.equipe[Number(el.dataset.teamPick)];
    if (!col || !person) return;
    person.nome = col.nome; person.contato = col.email || col.telefone || '';
    changed(); rerender();
  }));
  host.querySelectorAll('[data-person-photo]').forEach(el => el.addEventListener('change', async () => {
    const file = el.files?.[0], person = op.equipe[Number(el.dataset.personPhoto)];
    if (!file || !person) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) return toast('Escolha uma foto PNG, JPG ou WebP de até 5 MB.', 'warn');
    try { const photo = await imagemReduzida(file, 480); if (!op.equipe.includes(person)) return; person.foto = photo; changed(); rerender(); }
    catch { toast('Não foi possível abrir esta foto.', 'err'); }
  }));
  host.querySelectorAll('[data-ops-act]').forEach(button => button.addEventListener('click', async () => {
    const now = new Date().toISOString();
    switch (button.dataset.opsAct) {
      case 'guide': await guide(); return;
      case 'proposals': proposals(); return;
      case 'import': if (!syncCommercialHandoff(s, state)) return toast('Vincule um contrato ou uma proposta com plano aprovado para importar o escopo.', 'warn'); break;
      case 'meeting': op.reuniao.realizadaEm ||= now; break;
      case 'review-handoff': if (!op.passagem.escopo.trim()) return toast('Preencha o escopo contratado.', 'warn'); op.passagem.revisadoEm = now; break;
      case 'review-scope': if (!op.passagem.escopo.trim()) return toast('Preencha o escopo antes de confirmar.', 'warn'); op.reuniao.escopoConfirmadoEm = now; break;
      case 'review-form': op.reuniao.formularioRevisadoEm = now; break;
      case 'validate':
        if (agreementIssues(s).length) return toast(agreementIssues(s).join('; ') + '.', 'warn', 8000);
        op.combinados.validadoEm = now; break;
      case 'add-person': op.equipe.push({ id: uid('resp'), cargo: '', nome: '', contato: '', foto: '' }); break;
      case 'add-sla': op.sla.push({ id: uid('sla'), entrega: '', prazo: 0, unidade: 'dias úteis', inicio: '', responsavel: '', servico: '', ativo: true, origem: 'Personalizado' }); op.combinados.validadoEm = ''; break;
      case 'add-check': op.checklist.push({ id: uid('check'), nome: '', essencial: true, servico: '', status: 'Pendente', responsavel: '', prazo: '', observacao: '' }); break;
      case 'add-tool': op.ferramentas.push({ id: uid('tool'), nome: '', finalidade: '', url: '', tutorial: '', responsavel: '', status: 'A configurar', ativo: true }); break;
      case 'add-action': op.alinhamento.acoes.push({ id: uid('action'), acao: '', responsavel: '', prazo: '', status: 'Pendente' }); break;
      case 'delivered': op.guia.entregueEm = now; break;
      default: return;
    }
    ensureOperationsSlides(s); changed(); rerender();
  }));
}

export function operationsPresentationHTML(s) {
  const op = s.operacao, rows = activeSLAs(s), c = op.combinados;
  return `<section class="ops-public-section" id="lp-operacao"><span class="ops-eyebrow">PESSOAS, PRAZOS E COMBINADOS</span><h2>Você sabe com quem contar.</h2><div class="ops-public-team">${op.equipe.filter(p => p.nome.trim()).map(p => `<article><div class="ops-avatar">${avatar(p)}</div><strong>${esc(p.nome)}</strong><span>${esc(p.cargo)}</span><small>${esc(p.contato)}</small></article>`).join('') || '<p>Os responsáveis pelo projeto serão apresentados aqui.</p>'}</div><div class="ops-public-sla">${rows.map(row => `<article><b>${esc(row.prazo)} <small>${esc(row.unidade)}</small></b><strong>${esc(row.entrega)}</strong><span>${esc(row.inicio)}</span><small>${esc(row.responsavel)}</small></article>`).join('')}</div><div class="ops-public-rules"><div><h3>Como aprovar</h3><p>${text(c.regra)}</p><p><b>Aprovador:</b> ${esc(c.aprovador || 'A definir')} · <b>Prazo de retorno:</b> ${esc(c.aprovacaoHoras)}h · <b>Ajustes:</b> ${esc(c.rodadas)} rodadas</p></div><div><h3>Como falar com a equipe</h3><p>${text(c.canal)}</p><p>${text(c.horario)}</p><small>${c.validadoEm ? 'Combinados validados com ' + esc(c.validadoPor) : 'Prazos e combinados a confirmar com o cliente.'}</small></div></div></section>`;
}

export function operationSlideHTML(s, slide) {
  const op = s.operacao;
  const compact = value => text(excerpt(value, 260));
  if (!op || !slide.tipo.startsWith('operacao_')) return null;
  let body = '', eyebrow = 'COMBINADOS DO PROJETO';
  if (slide.tipo === 'operacao_abertura') {
    eyebrow = 'ANTES DE COMEÇAR';
    const last = op.gravacao.registros.at(-1);
    body = `<div class="ops-record-notice"><span class="ops-record-dot"></span><strong>Vamos registrar as decisões?</strong><p>${compact(op.gravacao.aviso)}</p><small>${last ? 'Último registro: ' + fmtDate(last.inicio?.slice(0, 10)) : 'A gravação só começa depois da confirmação e da seleção da tela no navegador.'}</small></div><div class="ops-step-strip"><span>01 · Apresentar participantes</span><span>02 · Confirmar o registro</span><span>03 · Alinhar a pauta</span></div>`;
  } else if (slide.tipo === 'operacao_equipe') {
    eyebrow = 'EQUIPE DO PROJETO';
    body = `<div class="ops-public-team">${op.equipe.filter(p => p.nome.trim()).slice((slide.parte || 0) * 6, (slide.parte || 0) * 6 + 6).map(p => `<article><div class="ops-avatar">${avatar(p)}</div><strong>${compact(excerpt(p.nome, 80))}</strong><span>${compact(excerpt(p.cargo, 80))}</span><small>${compact(excerpt(p.contato, 80))}</small></article>`).join('') || '<p>Defina os responsáveis na aba Operação & entrega.</p>'}</div><p class="ops-slide-foot">${compact(op.combinados.canal)}</p>`;
  } else if (slide.tipo === 'operacao_sla' && slide.parte !== 1) {
    eyebrow = 'PRAZOS E FLUXO DE PRODUÇÃO';
    const start = slide.parte > 1 ? (slide.parte - 1) * 3 : 0;
    body = `<div class="ops-public-sla">${activeSLAs(s).slice(start, start + 3).map(row => `<article><b>${esc(row.prazo)} <small>${esc(row.unidade)}</small></b><strong>${compact(excerpt(row.entrega, 100))}</strong><span>${compact(excerpt(row.inicio, 120))}</span><small>${compact(excerpt(row.responsavel, 80))}</small></article>`).join('')}</div><p class="ops-slide-foot">Briefing completo → Produção → Revisão interna → Aprovação do cliente → Publicação. Prazos completos no Guia do Cliente.</p>`;
  } else if (slide.tipo === 'operacao_sla') {
    eyebrow = 'APROVAR E AJUSTAR';
    const c = op.combinados;
    body = `<div class="ops-approval-hero"><div><b>${esc(c.aprovacaoHoras)}h</b><span>para retorno do cliente</span></div><div><b>${esc(c.rodadas)}</b><span>rodadas de mudança de briefing</span></div></div><div class="ops-public-rules"><div><h3>Uma pessoa centraliza o retorno</h3><p>${esc(c.aprovador || 'Aprovador a definir')}</p><small>${esc(c.contatoAprovador)}</small></div><div><h3>Uma aprovação explícita</h3><p>${compact(c.regra)}</p></div></div><p class="ops-slide-foot">${compact(c.urgencias)}${c.revisaoTecnica ? '<br>Revisão técnica: ' + compact(c.revisaoTecnica) : ''}</p>`;
  } else if (slide.tipo === 'operacao_escuta') {
    eyebrow = 'ESCUTA E PRÓXIMO CICLO';
    const a = op.alinhamento;
    body = `<div class="ops-public-rules"><div><h3>Como foi trabalhar com a gente?</h3><p>${compact(a.percepcao || 'Qual foi a principal contribuição? O que precisa melhorar?')}</p></div><div><h3>O que vem pela frente?</h3><p>${compact(a.planosEmpresa || 'Quais são os próximos planos e prioridades da empresa?')}</p></div><div><h3>Oportunidades a estudar</h3><p>${compact(a.oportunidades || 'Campanhas, ofertas e novas frentes a avaliar juntos.')}</p></div><div><h3>Decisão do próximo ciclo</h3><p>${compact(a.decisao || 'Definir uma prioridade, os responsáveis e os prazos.')}</p></div></div>`;
  } else return null;
  return `<div class="onb-std-slide ops-slide ${slide.tema === 'claro' ? 'is-light' : ''}"><span class="onb-pill">${eyebrow}</span><h2>${compact(excerpt(slide.titulo, 140)).replace(/\*([^*]+)\*/g, '<em>$1</em>')}</h2>${body}</div>`;
}
