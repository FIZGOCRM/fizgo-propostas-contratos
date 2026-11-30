import { calcOpcao } from './calc.js';
import { num } from './util.js';

// Checagem de preenchimento e coerência; não é certificação jurídica.
export function contractIssues(ct, settings) {
  if (ct.usarArquivoExterno) return [];
  const issues = [], k = ct.contratante || {}, e = settings.empresa || {};
  if (!k.nome?.trim()) issues.push('Informe o nome ou razão social da outra parte.');
  const doc = String(k.documento || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!(k.tipo === 'PF' ? /^\d{11}$/ : /^[A-Z0-9]{12}\d{2}$/).test(doc)) issues.push('Complete o CPF ou CNPJ da outra parte.');
  if (!k.logradouro || !k.cidade || !k.uf || !k.cep) issues.push('Complete o endereço da outra parte.');
  if (k.tipo !== 'PF' && !k.representante?.nome) issues.push('Identifique o representante da pessoa jurídica.');
  if (!(e.razaoSocial || e.nomeFantasia) || !e.cnpj || !e.representante) issues.push('Complete os dados e o representante da sua empresa em Configurações.');
  if (!ct.dataInicio || !ct.dataAssinatura) issues.push('Informe as datas de início e assinatura.');
  const c = calcOpcao(ct.opcao || {}, ct.params || {});
  if (c.erroParcelamento) issues.push(c.erroParcelamento);
  const comodato = (ct.revisaoJuridica?.baseId || ct.modeloId) === 'sublocacao_ia';
  // Contrato da equipe pode ser só variável: tabela por serviço ou percentual.
  const variavelEquipe = (ct.params?.tabelaPrestador || []).some((l) => num(l.valor) > 0) || num(ct.comissaoPct) > 0;
  if (!comodato && !(c.final > 0 || c.unicoTotal > 0 || c.temComissao || variavelEquipe)) issues.push('Informe a remuneração ou o preço acordado.');
  if (ct.partes === 'emprego') {
    if (!(c.final > 0) || !ct.params?.cargoCLT || !ct.params?.jornadaCLT || !ct.params?.localCLT || !ct.params?.normaCLT) issues.push('Complete salário, função, jornada, local e enquadramento coletivo do empregado.');
  } else if (c.temMensal && num(ct.params?.prazoMeses) > 48) issues.push('Revise a vigência civil superior a quatro anos, conforme o art. 598 do Código Civil.');
  return issues;
}
