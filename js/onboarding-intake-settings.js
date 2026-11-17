import { intakeWizardHTML } from './onboarding-intake.js';
import { esc } from './util.js';
import { answerText } from './intake-data.js';
import { groupedFieldSettingsHTML } from './form-builder.js';
import { questionAttachmentsHTML } from './form-files.js';
import { visibleQuestions } from './onboarding-schema.js';
export const field = (label, attr, value = '', placeholder = '') =>
  `<label class="onb-lp-field"><span>${esc(label)}</span><textarea rows="3" ${attr} placeholder="${esc(placeholder)}">${esc(value)}</textarea></label>`;
function answerField(q, answers) {
  if (['group', 'repeat'].includes(q.type))
    return `<article class="onb-lp-card"><h3>${esc(q.label)}</h3><p style="white-space:pre-wrap">${esc(answerText(q, answers[q.id]) || 'Ainda não preenchido')}</p>${questionAttachmentsHTML(q, answers[q.id])}</article>`;
  if (q.type === 'file')
    return `<article class="onb-lp-card"><h3>${esc(q.label)}</h3>${questionAttachmentsHTML(q, answers[q.id]) || '<p>Ainda não enviado</p>'}</article>`;
  const label = q.label + (q.required ? ' *' : '');
  if (q.type !== 'select') return field(label, `data-answer="${esc(q.id)}"`, answers[q.id]);
  return `<label class="onb-lp-field"><span>${esc(label)}</span><select data-answer="${esc(q.id)}"><option value="">Selecione…</option>${q.options.map((option) => `<option value="${esc(option)}" ${answers[q.id] === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select></label>`;
}

export function intakeSectionHTML(s, ro, { entradaOnly = false } = {}) {
  const e = s.entrada,
    edit = !ro;
  let existingLink = '';
  try {
    const base = new URL(e.publicBase || location.origin);
    if (['http:', 'https:'].includes(base.protocol)) {
      const url = new URL('/briefing.html', base);
      url.hash = e.token || '';
      if (e.token)
        existingLink = `<a href="${esc(url.href)}" target="_blank" rel="noopener">Abrir formulário de entrada gerado</a>`;
    }
  } catch {}
  return `<section class="onb-lp-sec onb-intake" id="lp-entrada">${entradaOnly ? '' : '<span class="onb-pill">02 / ESCUTA ESTRATÉGICA</span><h2>Antes de começar, queremos ouvir você.</h2><p>Uma pergunta por vez para conhecer o negócio e preparar sua estratégia.</p>'}
    ${
      edit
        ? `<div id="intake-wizard" class="intake-wizard fizgo-form">${intakeWizardHTML(e)}</div>`
        : `<div class="onb-lp-qgrid">${visibleQuestions(e.perguntas, e.respostas)
            .map((q) => answerField(q, e.respostas))
            .join('')}</div>`
    }
    ${
      edit
        ? `<details class="onb-lp-card intake-settings"><summary>Personalizar ficha e configurar envio</summary><p class="small">O modelo do nicho pode ser aplicado sem apagar respostas já recebidas. Respostas e links existentes são preservados.</p><button class="btn btn-sm" id="intake-template">Usar ficha cadastral do nicho</button><button class="btn btn-sm" id="strategy-save-model">Salvar modelo deste nicho</button><button class="btn btn-sm" id="strategy-load-model">Usar meu modelo salvo</button>${field('Finalidade, responsável pelo uso e contato de privacidade (obrigatório para gerar link)', 'data-intake="aviso"', e.aviso, 'Explique como sua empresa e o cliente utilizarão as respostas e informe um contato para solicitações.')}${field('E-mail interno para avisos de conclusão', 'data-intake="notifyEmail"', e.notifyEmail || '', 'equipe@suaagencia.com.br')}${field('Google Forms existente (opcional, apenas referência externa)', 'data-intake="formsUrl"', e.formsUrl, 'https://docs.google.com/forms/...')}${field('Endereço público do sistema (HTTPS para acesso externo)', 'data-intake="publicBase"', e.publicBase || '', 'https://seu-dominio.com')}
      ${e.perguntas.map((q, i) => `<div class="intake-question">${q.reservada ? `<span class="onb-pill">ESPAÇO RESERVADO · PERGUNTA ${e.perguntas.filter((p) => p.reservada).indexOf(q) + 1}</span>` : ''}${field('Pergunta', `data-question="${i}"`, q.label, q.reservada ? 'Cole aqui uma das cinco perguntas iniciais' : '')}${field('Descrição / ajuda', `data-question-description="${i}"`, q.description || '')}<button class="btn btn-sm" data-move-question="${i}" data-direction="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="btn btn-sm" data-move-question="${i}" data-direction="1" ${i === e.perguntas.length - 1 ? 'disabled' : ''}>↓</button>${q.reservada ? `<label><input type="checkbox" data-enabled="${i}" ${q.enabled ? 'checked' : ''}> Incluir no formulário do cliente</label>` : ''}${!['group', 'repeat'].includes(q.type) ? `<label class="onb-lp-field"><span>Tipo de resposta</span><select data-question-type="${i}"><option value="textarea" ${q.type === 'textarea' ? 'selected' : ''}>Texto livre</option><option value="select" ${q.type === 'select' ? 'selected' : ''}>Escolha única em cartões</option><option value="file" ${q.type === 'file' ? 'selected' : ''}>Arquivo (logo)</option></select></label>` : groupedFieldSettingsHTML(q, i)}${q.type === 'select' ? field('Opções (uma por linha)', `data-question-options="${i}"`, (q.options || []).join('\n')) : ''}<label><input type="checkbox" data-required="${i}" ${q.required ? 'checked' : ''}> Obrigatória</label><button class="btn btn-sm" data-remove-question="${i}">Remover</button>${q.when ? `<small>Exibida quando ${esc(q.when.id)} = ${esc(q.when.equals)}</small>` : ''}</div>`).join('')}<button class="btn btn-sm" id="intake-add">+ Pergunta aberta</button><button class="btn btn-sm" data-add-question-group="group">+ Campos agrupados</button><button class="btn btn-sm" data-add-question-group="repeat">+ Grupo repetível</button></details><div class="strategy-tags"><button class="btn btn-go" id="intake-publish">Gerar novo link de entrada</button><button class="btn" id="intake-sync" ${e.token ? '' : 'disabled'}>Buscar respostas recebidas</button></div><p class="small">Cada link aceita um envio e expira em 30 dias. Gerar novamente cria outra versão.</p><div id="intake-result" role="status">${existingLink}</div>`
        : ''
    }
    </section>`;
}
