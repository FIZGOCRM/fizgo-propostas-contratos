// Dados cadastrais estruturados, compartilhados pelo cadastro, painel e relatórios.
import { attachmentError, attachmentText } from './form-files.js';
import { visibleQuestions } from './onboarding-schema.js';
import { today } from './util.js';
export const isGrouped = (q) => ['group', 'repeat'].includes(q.type);
export function answerObject(value, fallback = {}) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return fallback;
}
export function filled(value) {
  if (Array.isArray(value)) return value.some(filled);
  if (value && typeof value === 'object') return Object.values(value).some(filled);
  return String(value ?? '').trim().length > 0;
}
export function fieldError(field, value) {
  if (field.type === 'file') return attachmentError(value, field.required);
  const v = String(value ?? '').trim();
  if (!v) return field.required ? 'Preencha ' + field.label + '.' : '';
  if (v.length > 4000) return 'Resposta muito longa.';
  if (field.type === 'email' && (v.length > 254 || !/^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\]+$/.test(v)))
    return 'Confira o e-mail de ' + field.label + '.';
  if (field.type === 'tel' && v.replace(/\D/g, '').length < 10)
    return 'Informe DDD e telefone em ' + field.label + '.';
  if (field.type === 'date') {
    const date = new Date(v + 'T12:00:00Z');
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(v) ||
      isNaN(date) ||
      date.toISOString().slice(0, 10) !== v ||
      v > today()
    )
      return 'Confira a data em ' + field.label + '.';
  }
  if (field.type === 'cnpj') {
    const digits = v.replace(/[^\da-z]/gi, '').toUpperCase();
    // Formato aceita também o CNPJ alfanumérico; a conferência cadastral fica com a equipe.
    if (!/^[A-Z0-9]{12}\d{2}$/.test(digits)) return 'Informe um CNPJ com 14 posições.';
  }
  return '';
}
export function answerError(q, value, { partial = false } = {}) {
  if (q.type === 'file') return attachmentError(value, !partial && q.required);
  if (!q.required && !filled(value)) return '';
  if (q.required && !partial && !filled(value)) return 'Responda esta pergunta para continuar.';
  if (!isGrouped(q)) {
    if (!filled(value))
      return q.required && !partial ? 'Responda esta pergunta para continuar.' : '';
    if (typeof value !== 'string' || value.length > 4000) return 'Resposta inválida.';
    if (q.type === 'select' && !q.options.includes(value)) return 'Escolha uma das opções.';
    return '';
  }
  const data = answerObject(value);
  const rows = q.type === 'repeat' ? (Array.isArray(data.items) ? data.items : []) : [data];
  if (!rows.length) return q.required && !partial ? 'Adicione pelo menos um proprietário.' : '';
  if (rows.length > 10) return 'Use até 10 proprietários.';
  if (q.required && !partial && !rows.some(row => row && q.fields.some(f => filled(row[f.id]))))
    return 'Responda esta pergunta para continuar.';
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return 'Revise os dados desta etapa.';
    for (const f of q.fields) {
      const error = fieldError({ ...f, required: partial ? false : f.required }, row[f.id]);
      if (error) return error;
    }
  }
  return '';
}
export const answered = (q, value) => filled(value) && !answerError(q, value);
export function answerText(q, value) {
  if (q.type === 'file') return attachmentText(value);
  if (!isGrouped(q)) return typeof value === 'string' ? value : '';
  const data = answerObject(value),
    rows = q.type === 'repeat' ? data.items || [] : [data];
  return rows
    .map((row, i) =>
      [
        q.type === 'repeat' ? `Proprietário ${i + 1}` : '',
        ...q.fields
          .filter((f) => filled(row[f.id]))
          .map((f) => `${f.label}: ${f.type === 'file' ? attachmentText(row[f.id]) : row[f.id]}`),
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n\n');
}
export function intakeProgress(e) {
  const questions = visibleQuestions(e?.perguntas, e?.respostas);
  const answers = e?.respostas || {};
  const count = questions.filter((q) => answered(q, answers[q.id])).length;
  const required = questions.filter((q) => q.required);
  const ready = questions.length > 0 && required.every((q) => answered(q, answers[q.id]));
  const complete = ready && Boolean(e?.recebidoEm || e?.concluidoEm);
  return {
    questions,
    count,
    total: questions.length,
    percent: complete ? 100 : questions.length ? Math.round((count / questions.length) * 100) : 0,
    requiredDone: required.filter((q) => answered(q, answers[q.id])).length,
    requiredTotal: required.length,
    ready,
    complete,
  };
}
export const STAGE_GROUPS = [
  ['empresa', 'Empresa', 'building'],
  ['responsavel', 'Responsável', 'user'],
  ['financeiro', 'Financeiro', 'wallet'],
  ['proprietarios', 'Proprietários', 'users'],
  ['operacao', 'Operação', 'briefcase'],
  ['canais', 'Canais & materiais', 'link'],
];
export function intakeStages(e) {
  const p = intakeProgress(e);
  const groups = STAGE_GROUPS.map(([id, label, icon]) => ({
    id,
    label,
    icon,
    questions: p.questions.filter((q) => q.stage === id),
  })).filter((g) => g.questions.length);
  const extra = p.questions.filter((q) => !STAGE_GROUPS.some(([id]) => q.stage === id));
  if (extra.length)
    groups.push({
      id: 'complemento',
      label: 'Perguntas iniciais',
      icon: 'message',
      questions: extra,
    });
  return groups.map((g) => ({
    ...g,
    done: g.questions.every((q) => answered(q, e.respostas?.[q.id])),
    started: g.questions.some((q) => filled(e.respostas?.[q.id])),
  }));
}
export function contactData(s) {
  const a = s.entrada?.respostas || {};
  return {
    empresa: answerObject(a.cadastro_empresa),
    responsavel: answerObject(a.cadastro_responsavel),
    financeiro: answerObject(a.cadastro_financeiro),
    proprietarios: answerObject(a.cadastro_proprietarios).items || [],
    operacao: answerObject(a.cadastro_operacao),
    canais: answerObject(a.cadastro_canais),
  };
}
