// Limiares de alerta e de cor. Ficam só aqui. São HIPÓTESES a validar com a operação, não metas.
// "atencao" é o ponto em que o Brain já passa a listar o tema como prioridade; "critico" é onde a nota desse tema chega a 75.
// Este arquivo é público: só regra de cor, nenhum resultado.
window.PAINEL_LIMITES = Object.freeze({
  volume: { atencao: -3, critico: -8.75 },      // Net Sales e Traffic, % contra o Budget
  cogs: { atencao: .7, critico: 2.33 },         // p.p. de Net Sales acima do Budget
  labor: { atencao: .7, critico: 3.75 },        // p.p. de Net Sales acima do Budget
  margem: { atencao: -.7, critico: -2.33 },     // p.p. abaixo do Budget (Lucro Bruto, Restaurant EBITDA e EBITDAR)
  marketing: { atencao: .7, critico: 2.33 },    // p.p. de Net Sales acima do Budget
  reservas: { atencao: -5, critico: -35 },      // % contra 2025
  notas: { atencao: 4, critico: 7.5 },          // % de avaliações com 1 a 3 estrelas
  retencao: { folga: 0, critico: -30 },         // p.p. contra a meta, que vem da base
  atraso: { atencao: 10, critico: 50 },         // % de pedidos do iFood com atraso
  nivel: { critico: 75, atencao: 50 },          // nota de criticidade da loja
  alertas: 3,                                   // quantos alertas aparecem abertos
  adiar: [7, 30]                                // dias
});
