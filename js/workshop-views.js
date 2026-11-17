import { inline } from './util.js';
import { valueSlideHTML, discoverySlideHTML, contentSlideHTML } from './marketing-workshop.js';
import { trafficSlideHTML } from './traffic-scenarios.js';
import { leadJourneySlideHTML } from './lead-journey.js';
import { alignmentSlideHTML, alignmentPlanSlideHTML } from './alignment-visuals.js';

export function workshopSlideHTML(s, slide, editable = false) {
  let html;
  switch (slide.tipo) {
    case 'proposta_valor':
      html = valueSlideHTML(s);
      break;
    case 'voz_cliente':
      html = discoverySlideHTML(s, slide.parte || 0);
      break;
    case 'pautas_conteudo':
      html = contentSlideHTML(s, slide.parte || 0);
      break;
    case 'trafego_cenarios':
      html = trafficSlideHTML(s, editable);
      break;
    case 'jornada_lead':
      html = leadJourneySlideHTML(s, slide.parte || 0);
      break;
    case 'resultados_ciclo':
    case 'satisfacao':
      html = alignmentSlideHTML(s);
      break;
    case 'metas':
      if (s.tipo === 'alinhamento') return alignmentPlanSlideHTML(s);
      return null;
    default:
      return null;
  }
  if (!slide.titulo) return html;
  const title = inline(
    String(slide.titulo).replace(/\{cliente\}/g, s.clienteNome || s.nomeCliente || 'Cliente'),
  ).replace(/\n/g, '<br>');
  return html.replace(/<h2>[\s\S]*?<\/h2>/, () => `<h2>${title}</h2>`);
}
