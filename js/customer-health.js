export function csatScore(value) {
  if (value == null || value === '') return null;
  const score = Number(value);
  return Number.isFinite(score) && score >= 1 && score <= 10 ? score : null;
}
export function csatAverage(sessions) {
  const scores = sessions.map((s) => csatScore(s.satisfacao?.nota)).filter((n) => n !== null);
  return scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '—';
}
export const csatLabel = (value) =>
  csatScore(value) === null ? 'Não avaliado' : `${csatScore(value)}/10`;
