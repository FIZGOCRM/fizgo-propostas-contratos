// Motor único das simulações de marketing; independente da interface.
import { num } from './util.js';

export const SCENARIOS = [
  ['conservador', 'Conservador', 1.3, 0.8],
  ['base', 'Base', 1, 1],
  ['otimista', 'Otimista', 0.8, 1.2],
];
const number = (value) =>
  value === '' || value == null || !Number.isFinite(Number(value)) ? null : Number(value);
const money = (value) => (Number.isFinite(number(value)) ? Math.max(0, number(value)) : 0);
const rate = (value) => (number(value) === null ? null : Math.max(0, Math.min(100, money(value))));
export function scenarioPremises(t, key) {
  const def = SCENARIOS.find(([id]) => id === key) || SCENARIOS[1],
    override = t.cenarios?.[key] || {};
  return {
    cplEstimado:
      key === 'base'
        ? number(t.cplEstimado)
        : number(
            override.cplEstimado ??
              (number(t.cplEstimado) == null ? null : num(t.cplEstimado) * def[2]),
          ),
    taxaConversao:
      key === 'base'
        ? number(t.taxaConversao)
        : number(
            override.taxaConversao ??
              (number(t.taxaConversao) == null
                ? null
                : Math.min(100, num(t.taxaConversao) * def[3])),
          ),
  };
}
export function calculateTraffic(t = {}, overrides = {}) {
  const input = { ...t, ...overrides },
    media = money(t.investimentoMensal),
    fee = money(t.honorarios),
    other = money(t.outrosCustos),
    investment = media + fee + other;
  const costsReady = number(t.honorarios) !== null && number(t.outrosCustos) !== null;
  const cpl = number(input.cplEstimado),
    conversionRate = rate(input.taxaConversao),
    ticket = money(t.ticketMedio),
    margin = rate(t.margemPct);
  const leads = cpl > 0 ? media / cpl : null,
    conversions = leads !== null && conversionRate !== null ? (leads * conversionRate) / 100 : null;
  const revenue = conversions !== null && ticket > 0 ? conversions * ticket : null;
  const contribution = revenue !== null && margin !== null ? (revenue * margin) / 100 : null;
  const net = contribution !== null && costsReady ? contribution - investment : null;
  const unitContribution = margin !== null ? (ticket * margin) / 100 : null;
  const breakEven =
    unitContribution > 0 && costsReady ? Math.ceil(investment / unitContribution) : null;
  const current = money(t.faturamentoAtual),
    target = money(t.expectativaFaturamento),
    gap = Math.max(0, target - current);
  const targetConversions = ticket > 0 && target > 0 ? Math.ceil(gap / ticket) : null;
  const targetLeads =
    targetConversions === 0
      ? 0
      : targetConversions !== null && conversionRate > 0
        ? Math.ceil(targetConversions / (conversionRate / 100))
        : null;
  return {
    media,
    fee,
    other,
    investment,
    costsReady,
    cpl,
    conversionRate,
    ticket,
    margin,
    leads,
    conversions,
    revenue,
    contribution,
    net,
    roas: media > 0 && revenue !== null ? revenue / media : null,
    roi: investment > 0 && net !== null ? (net / investment) * 100 : null,
    cac: conversions > 0 && costsReady ? investment / conversions : null,
    breakEven,
    targetConversions,
    targetLeads,
    gap,
    ready: cpl > 0 && conversionRate !== null && ticket > 0,
  };
}
export const trafficScenarios = (t) =>
  SCENARIOS.map(([id, label]) => ({
    id,
    label,
    premises: scenarioPremises(t, id),
    ...calculateTraffic(t, scenarioPremises(t, id)),
  }));
