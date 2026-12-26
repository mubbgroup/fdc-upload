// Formatação e sentido dos números, em um lugar só: cartões, tabelas, eixos, rótulos e tooltips usam daqui.
// Este arquivo é público: só regra, nenhum resultado.
window.PAINEL_FORMATO = (() => {
'use strict';
const NA = '—', MENOS = '−', ESP = '\u00a0', C = new Map();
const ok = n => n !== null && n !== undefined && Number.isFinite(n);
const nf = d => { if (!C.has(d)) C.set(d, new Intl.NumberFormat('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })); return C.get(d) };
const abs = (n, d) => nf(d).format(Math.abs(n)), zero = t => !/[1-9]/.test(t);
// Número simples. O sinal de menos é o tipográfico e nunca aparece em zero.
const br = (n, d = 0) => { n = Number(n); const t = abs(n, d); return (n < 0 && !zero(t) ? MENOS : '') + t };
const moeda = (n, d) => ok(n) ? (n < 0 && !zero(abs(n, d)) ? MENOS : '') + 'R$' + ESP + abs(n, d) : NA;
const rs0 = n => moeda(n, 0);                                              // tabela financeira
const rs2 = n => moeda(n, 2);                                              // preço e valor por cliente
const rs = n => ok(n) && Math.abs(n) < 1000 && n % 1 ? rs2(n) : rs0(n);    // valor exato do tooltip
const mil = n => Math.round(Math.abs(n) / 1e3) >= 1000;
const escala = n => { const a = Math.abs(n); return mil(n) ? [1e6, 1, ESP + 'mi'] : Math.round(a) >= 1000 ? [1e3, a < 1e4 ? 1 : 0, ESP + 'mil'] : [1, 0, ''] };
const curto = n => { if (!ok(n)) return NA; const [k, d, u] = escala(n), t = abs(n / k, d).replace(/,0$/, k === 1e3 ? '' : ',0'); return (n < 0 && !zero(t) ? MENOS : '') + t + u };
const mi = n => !ok(n) ? NA : (n < 0 ? MENOS : '') + 'R$' + ESP + curto(Math.abs(n)); // cartão, eixo e rótulo
const pct = (n, d = 1) => ok(n) ? br(n, d) + '%' : NA;
const nota = n => ok(n) ? br(n, 2) + ESP + '★' : NA;
// Variação: sinal sempre. Se o arredondamento daria zero sem ser zero, mostra mais casas.
const sg = (n, d = 1, u = '%') => { if (!ok(n)) return NA; if (n === 0) return abs(0, d) + u; let t = abs(n, d); for (let k = d + 1; zero(t) && k <= d + 2; k++) t = abs(n, k); return (n > 0 ? '+' : MENOS) + (zero(t) ? '<' + ESP + abs(10 ** -d, d) : t) + u };
const sgm = (n, f) => !ok(n) ? NA : n === 0 ? f(0) : (n > 0 ? '+' : MENOS) + f(Math.abs(n));
// Marcas redondas de eixo e um formato só para o eixo inteiro
function marcas(lo, hi, n = 4) {
  const r = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(r)), s = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= r - 1e-9), a = [];
  for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) a.push(Math.abs(v) < s * 1e-6 ? 0 : v);
  return a;
}
function eixo(ts, u = '') {
  const m = Math.max(...ts.map(Math.abs)), k = u === '%' || u === '★' ? 1 : m >= 1e6 ? 1e6 : m >= 1e4 ? 1e3 : 1, s = k === 1e6 ? ESP + 'mi' : k === 1e3 ? ESP + 'mil' : u === '%' ? '%' : '';
  let d = 0; while (d < 2 && ts.some(t => Math.abs(t / k * 10 ** d - Math.round(t / k * 10 ** d)) > 1e-6)) d++;
  return t => t === 0 && !s.includes('%') ? '0' : br(t / k, d) + s;
}
// Para que lado é bom: 1 = maior é melhor, -1 = menor é melhor, 0 = depende, sem cor automática.
const POLARIDADE = Object.freeze({
  receita: 1, resultado: 1, traffic: 1, ppa: 1, reservas: 1, conversao: 1, nota: 1, volume_avaliacoes: 1, retencao: 1, online: 1, pedidos: 1, alcance: 1,
  custo: -1, deducao: -1, marketing: -1, cancelamento: -1, notas_baixas: -1, saidas: -1, perda_funil: -1, espera: -1, atraso: -1, custo_unitario: -1,
  pessoas: 0, investimento: 0, uso: 0
});
const tom = (k, d) => { const s = POLARIDADE[k] * Math.sign(d); return !ok(d) || !s ? 'neu' : s > 0 ? 'pos' : 'neg' };
return Object.freeze({ NA, ok, br, rs, rs0, rs2, mi, curto, escala, pct, nota, sg, sgm, marcas, eixo, POLARIDADE, tom });
})();
