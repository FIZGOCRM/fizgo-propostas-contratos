import { isMedicalNiche } from './niche-catalog.js';

// Usa a mesma modalidade efetiva de cobrança do cálculo, incluindo os controles manuais.
export function selectContractModel(proposal, option, { temMensal }, models) {
  let selected = temMensal ? 'recorrente' : 'projeto';
  if (isMedicalNiche(proposal.nicho)) {
    selected = temMensal ? 'medico_recorrente' : 'medico_pontual';
  } else {
    const name = (option.nome || '').toLowerCase();
    if (name.includes('tráfego') && !name.includes('completo') && !name.includes('lake'))
      selected = 'contrato_trafego';
    else if (name.includes('growth') || name.includes('v4') || name.includes('assessoria'))
      selected = 'contrato_growth_v4';
    else if (name.includes('audiovisual') || name.includes('captação'))
      selected = temMensal ? 'contrato_audiovisual' : 'audiovisual_pontual';
    else if (name.includes('design full') || name.includes('sem limite'))
      selected = 'contrato_design_full';
  }
  const monthlyOnly = [
    'recorrente',
    'contrato_trafego',
    'contrato_growth_v4',
    'contrato_design_full',
    'contrato_audiovisual',
    'medico_recorrente',
  ];
  const oneOffOnly = ['projeto', 'audiovisual_pontual', 'pacote_evento', 'medico_pontual'];
  const requested = proposal.modeloContrato;
  const compatible = temMensal ? !oneOffOnly.includes(requested) : !monthlyOnly.includes(requested);
  if (requested && compatible && models.some((model) => model.id === requested)) return requested;
  if (!temMensal && monthlyOnly.includes(selected)) selected = 'projeto';
  return selected;
}
