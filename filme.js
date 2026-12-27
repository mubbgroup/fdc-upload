// A loja em movimento: uma churrascaria inventada, desenhada em 3D por código próprio, sem biblioteca, foto ou vídeo.
// Este arquivo é público: não há nome, número nem marca de ninguém. As pessoas são inventadas e não têm rosto de ninguém.
window.FILME = (() => {
'use strict';
const TAU = Math.PI * 2, lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), suave = x => (x = lim(x), x * x * (3 - 2 * x)), entre = (a, b, t) => suave((t - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k;
const sorteio = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
const cor = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

// ---------- contas: matrizes de 3 linhas por 4 colunas ----------
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], NADA = new Array(12).fill(0);
const mul = (a, b) => { const r = new Array(12); for (let i = 0; i < 12; i += 4) { for (let j = 0; j < 4; j++) r[i + j] = a[i] * b[j] + a[i + 1] * b[4 + j] + a[i + 2] * b[8 + j]; r[i + 3] += a[i + 3] } return r };
const vai = (...m) => m.reduce(mul), T = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z], Z = (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
const RX = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0] }, RY = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0] }, RZ = a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0] };
const ponto = (m, p) => [0, 4, 8].map(i => m[i] * p[0] + m[i + 1] * p[1] + m[i + 2] * p[2] + m[i + 3]);
const m4 = (a, b) => { const r = new Float32Array(16); for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) r[c * 4 + l] = a[l] * b[c * 4] + a[4 + l] * b[c * 4 + 1] + a[8 + l] * b[c * 4 + 2] + a[12 + l] * b[c * 4 + 3]; return r };
const menos = (a, b) => a.map((v, i) => v - b[i]), cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norma = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l) }, esc = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const olha = (o, p) => { const z = norma(menos(o, p)), x = norma(cruz([0, 1, 0], z)), y = cruz(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -esc(x, o), -esc(y, o), -esc(z, o), 1]) };

// ---------- peças: tudo sai de caixas e de perfis girados ----------
// Material: 0 comum, 1 aceso, 2 piso de madeira, 3 mármore, 4 fogo, 5 tela do computador, 6 brilhante (louça, metal), 7 ripado, 8 painel vazado com luz atrás, 9 porcelanato
const PASSO = 12;
const parte = () => ({ v: [], i: [], n: 0 });
let M = parte();
const vert = (m, p, n, c, mat, o) => { const q = ponto(m, p), w = norma([0, 4, 8].map(i => m[i] * n[0] + m[i + 1] * n[1] + m[i + 2] * n[2])); M.v.push(...q, ...w, ...c, mat, o, 0); return M.n++ };
function caixa(m, [w, h, d], c, mat = 0, o = 0, cha = 0) { // com quina quebrada quando cha > 0
  const x = w / 2, y = h / 2, z = d / 2, F = [[[1, 0, 0], [0, 1, 0], [0, 0, 1], x, y, z], [[-1, 0, 0], [0, 1, 0], [0, 0, -1], x, y, z], [[0, 1, 0], [0, 0, 1], [1, 0, 0], y, z, x], [[0, -1, 0], [0, 0, -1], [1, 0, 0], y, z, x], [[0, 0, 1], [1, 0, 0], [0, 1, 0], z, x, y], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], z, x, y]];
  for (const [n, u, v, a, b, e] of F) { const b1 = b - cha, e1 = e - cha, k = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => vert(m, [0, 1, 2].map(i => n[i] * a + u[i] * b1 * s + v[i] * e1 * t), n, mat === 5 ? [(s + 1) / 2, (t + 1) / 2, 0] : c, mat, o)); M.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    if (cha) for (const [s, t, s2, t2] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { // chanfro de cada borda, com a normal inclinada
      const lado = s === s2 ? u.map(q => q * s) : v.map(q => q * t), nn = norma(n.map((q, i) => q + lado[i])), P = (S, R, f) => [0, 1, 2].map(i => n[i] * (f ? a - cha * .3 : a) + u[i] * (b1 + (f && s === s2 ? cha * .7 : 0)) * S + v[i] * (e1 + (f && t === t2 ? cha * .7 : 0)) * R);
      const q = [P(s, t, 0), P(s, t, 1), P(s2, t2, 1), P(s2, t2, 0)].map(p => vert(m, p, nn, c, mat, o)); M.i.push(q[0], q[1], q[2], q[0], q[2], q[3]) } }
}
function gira(m, perfil, c, { mat = 0, o = 0, n = 12, sx = 1, sz = 1, cs, arco = 1, de = 0 } = {}) { // perfil: [altura, raio], de baixo para cima
  const L = perfil.length, k0 = M.n; for (let j = 0; j < L; j++) { const a = perfil[Math.max(0, j - 1)], b = perfil[Math.min(L - 1, j + 1)], dy = b[0] - a[0], dr = b[1] - a[1], q = Math.hypot(dy, dr) || 1; for (let i = 0; i <= n; i++) { const t = de + TAU * arco * i / n, x = Math.cos(t), z = Math.sin(t); vert(m, [x * perfil[j][1] * sx, perfil[j][0], z * perfil[j][1] * sz], [x * dy / q / sx, -dr / q, z * dy / q / sz], cs ? cs[j] : c, mat, o) } }
  for (let j = 0; j < L - 1; j++) for (let i = 0; i < n; i++) { const a = k0 + j * (n + 1) + i, b = a + n + 1; M.i.push(a, b, a + 1, a + 1, b, b + 1) }
}
const bola = (m, r, c, o = {}) => { const k = o.k || 7, p = []; for (let i = 0; i <= k; i++) { const a = -Math.PI / 2 + Math.PI * i / k; p.push([Math.sin(a) * r * (o.sy || 1), Math.max(1e-4, Math.cos(a) * r)]) } gira(m, p, c, o) };
const cil = (m, r, h, c, o = {}) => gira(m, [[0, 1e-4], [0, r], [0, r], [h, o.r2 ?? r], [h, o.r2 ?? r], [h, 1e-4]], c, o);
const osso = (m, r1, r2, l, c, o = {}) => gira(m, [[-l - r2, 1e-4], [-l - r2 * .7, r2 * .72], [-l, r2], [-l * .5, (r1 + r2) / 2 * 1.03], [0, r1], [r1 * .7, r1 * .72], [r1, 1e-4]], c, { n: 9, ...o });

// ---------- o salão ----------
// O jeito do lugar vem de churrascarias modernas: coifa de bronze, grelha de inox, mármore, madeira ripada, linhas de luz e vidro.
const C = { made: cor('#5c3e2a'), madeE: cor('#3b2417'), madeC: cor('#86603f'), couro: cor('#9b5a2c'), verdeV: cor('#1f4f43'), cinza: cor('#8d857a'), louca: cor('#f3ece0'), aco: cor('#b9b3a8'), latao: cor('#b3925c'), bronze: cor('#66543a'), par: cor('#2c2724'), parE: cor('#1f1b19'), marm: cor('#e9e4db'), marmE: cor('#2f211b'), verde: cor('#5f7d3a'), verdeE: cor('#33502a'), verm: cor('#b8321f'), luz: [1, .74, .42], brasa: [1, .36, .08], preto: cor('#1a1614'), carne: cor('#7a3a22'), gord: cor('#d9a25e'), creme: cor('#e9dcc0'), pedra: cor('#cbbfae') };
const MESA = { a: [.4, 2.35], b: [-3.9, 3.05], c: [-1.75, -.75], d: [2.75, -1.15] }, LAMP = [[.4, 2.6, 2.35], [-3.9, 2.6, 3.05], [-1.75, 2.6, -.75], [2.75, 2.6, -1.15], [-5, 2.5, -1.0]], FOGO = [.1, 1.25, -3.95], PC = [4.7, 1.32, -3.55], CER = [.2, 5.0, -1.4];
const ang = g => g * Math.PI / 180, roda = ([x, z], g, r) => [x + Math.cos(ang(g)) * r, z + Math.sin(ang(g)) * r];
// Mesas retas: tamanho e onde fica cada lugar. A frente fica livre para a câmera
const PLANO = { a: [1.8, .96, [[-1.1, 0], [-.43, -.74], [.43, -.74], [1.1, 0]]], b: [1.0, 1.0, [[-.74, 0], [0, -.76], [.74, 0]]], c: [1.2, .96, [[-.92, 0], [0, -.74], [.84, 0]]], d: [1.0, 1.0, [[-.74, 0], [0, -.76], [.74, 0]]] };
const lugar = (k, i) => { const [x, z] = PLANO[k][2][i]; return [[MESA[k][0] + x, MESA[k][1] + z], z ? 0 : x < 0 ? Math.PI / 2 : -Math.PI / 2] };
// Pontos de luz solta das fitas de LED: x, y, z, tamanho, força
const LED = [[-1.2, 3.2, -3.4, 1.6, .16], [.1, 3.2, -3.4, 1.6, .16], [1.4, 3.2, -3.4, 1.6, .16], [-5.9, 1.9, -4.5, 2.0, .16], [-4.5, 1.9, -4.5, 2.0, .16], [3.6, 1.8, -4.6, 1.8, .10], [5.6, 1.8, -4.6, 1.8, .10], [6.8, 1.6, -2.4, 1.6, .12]];
const fita = (x, y, z, w, h, d) => caixa(T(x, y, z), [w, h, d], C.luz, 1);
function poltrona([x, z], a, c) { const m = vai(T(x, 0, z), RY(a)), de = -Math.PI / 2 - Math.PI * .56;
  gira(m, [[.33, .2], [.4, .245], [.45, .245], [.46, .22], [.46, 1e-4]], c, { n: 16, sz: .95 }); gira(m, [[.4, .235], [.56, .28], [.76, .292], [.805, .278], [.8, .25], [.62, .238], [.45, .215]], c, { n: 14, arco: .56, de, sz: .95 });
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) caixa(vai(m, T(i * .17, .18, k * .16), RZ(i * .1), RX(-k * .1)), [.03, .36, .03], C.madeE) }
function banco(x, z, a, c) { const m = vai(T(x, 0, z), RY(a)), de = -Math.PI / 2 - Math.PI * .5; gira(m, [[.66, .15], [.71, .2], [.76, .2], [.77, 1e-4]], c, { n: 14 }); gira(m, [[.72, .195], [.86, .225], [1.0, .22], [1.02, .2], [.86, .195], [.76, .18]], c, { n: 12, arco: .5, de });
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) caixa(vai(m, T(i * .15, .34, k * .15), RZ(i * .12), RX(-k * .12)), [.028, .7, .028], C.madeE); gira(m, [[.235, .19], [.25, .2], [.265, .19]], C.latao, { mat: 6, n: 16 }) }
function mesa(k, c) { const [x, z] = MESA[k], [w, d, L] = PLANO[k], m = T(x, 0, z);
  caixa(vai(m, T(0, .02, 0)), [w * .5, .04, d * .5], C.preto, 0, 0, .012); caixa(vai(m, T(0, .36, 0)), [.09, .68, .09], C.preto); caixa(vai(m, T(0, .725, 0)), [w, .05, d], C.made, 0, 0, .012); caixa(vai(m, T(0, .7505, 0)), [w - .16, .004, d - .16], C.marm, 3);
  L.forEach(([px, pz], i) => { const e = pz ? [px, -d / 2 + .2] : [Math.sign(px) * (w / 2 - .22), 0], q = vai(m, T(e[0], .755, e[1]), RY(pz ? 0 : Math.PI / 2)); caixa(q, [.42, .005, .3], C.marmE); gira(q, [[.003, .08], [.014, .125], [.018, .12], [.01, .085], [.01, 1e-4]], C.louca, { mat: 6, n: 14 }); for (const s of [-1, 1]) caixa(vai(q, T(s * .17, .006, 0)), [.012, .004, .17], C.aco, 6);
    gira(vai(q, T(.2, 0, pz ? .17 : .13)), [[0, .036], [.005, .03], [.01, .006], [.1, .006], [.12, .036], [.18, .046], [.22, .036]], i % 2 ? cor('#6d1a1e') : cor('#d8d0c2'), { mat: 6, n: 9 }); if (!(k === 'c' && !i)) poltrona([x + px, z + pz], pz ? 0 : -Math.sign(px) * Math.PI / 2 + Math.PI * 0, c) });
  cil(vai(m, T(0, .753, .1)), .045, .015, C.latao, { mat: 6, n: 10 }); cil(vai(m, T(0, .765, .1)), .008, .14, C.latao, { mat: 6, n: 6 }); gira(vai(m, T(0, .89, .1)), [[0, .055], [.09, .038], [.092, 1e-4]], C.luz, { mat: 1, n: 12 }) }
function lustre([x, y, z]) { for (const s of [-1, 1]) cil(T(x + s * .3, y + .06, z), .005, 1.5, C.preto, { n: 4 }); gira(T(x, y, z), [[-.012, .4], [0, .415], [.012, .4], [0, .388], [-.012, .4]], C.bronze, { mat: 6, n: 26 }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8, m = T(x + Math.cos(a) * .4, y - .05, z + Math.sin(a) * .4); cil(m, .036, .17, C.luz, { mat: 1, n: 8 }); cil(vai(m, T(0, -.02, 0)), .04, .03, C.bronze, { mat: 6, n: 8 }) } }
function aneis([x, y, z]) { [[.5, .16, 0, 0], [.36, -.22, .06, .1], [.24, .3, -.04, -.12]].forEach(([r, q, dx, dy]) => { gira(vai(T(x + dx, y + dy, z), RX(q), RZ(q * .7)), [[-.014, r], [0, r + .016], [.014, r], [0, r - .016], [-.014, r]], C.luz, { mat: 1, n: 34 }) }); for (const [a, b] of [[-.3, -.2], [.3, .2], [0, .35]]) cil(T(x + a, y + .1, z + b), .004, 1.4, C.preto, { n: 4 }) }
function planta(x, z, h = 1) { gira(T(x, 0, z), [[0, .19], [.42, .22], [.45, .22], [.4, .18], [.4, 1e-4]], C.parE, { n: 16 }); const R = sorteio(x * 91 + z * 17 | 0); for (let i = 0; i < 16; i++) { const a = TAU * R(), q = .35 + .55 * R(); gira(vai(T(x, .42, z), RY(a), RX(q), Z(1, h, 1)), [[0, .01], [.35, .06], [.7, .07], [.95, .03], [1.05, 1e-4]], i % 3 ? C.verdeE : C.verde, { n: 5, sz: .25 }) } }
const VIDRO = [cor('#6e3114'), cor('#94672a'), cor('#1b2f20'), cor('#b09a70'), cor('#3f1213'), cor('#74766f')];
const garrafa = (x, y, z, c, h = 1) => gira(T(x, y, z), [[0, .042], [.19 * h, .042], [.24 * h, .015], [.31 * h, .015], [.31 * h, 1e-4]], c, { mat: 6, n: 6 });
function facetas(x, y, z, w, h, c) { // a pedra clara em ponta de diamante, com luz rasante de cima
  const n = Math.round(w / .42), a = w / n, m = Math.round(h / .4), b = h / m; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const X = x - w / 2 + a * i, Y = y - h / 2 + b * j, q = [[X, Y], [X + a, Y], [X + a, Y + b], [X, Y + b]], o = [X + a * (.35 + .3 * ((i + j) % 2)), Y + b * .5, z + .075]; for (let e = 0; e < 4; e++) { const p = [...q[e], z], r = [...q[(e + 1) % 4], z], nn = norma(cruz(menos(r, p), menos(o, p))), k = [p, r, o].map(v => vert(ID, v, nn, c, 0, 0)); M.i.push(...k) } } }
function caixilho(x, z0, z1, y0, y1, n) { for (let i = 0; i <= n; i++) caixa(T(x, (y0 + y1) / 2, mix(z0, z1, i / n)), [.07, y1 - y0, .045], C.bronze, 6); for (const y of [y0, y0 + (y1 - y0) * .3, y1]) caixa(T(x, y, (z0 + z1) / 2), [.07, .045, Math.abs(z1 - z0)], C.bronze, 6) }
function casa() { // piso, paredes, fachada de vidro e teto
  caixa(T(-.5, -.06, .9), [17, .12, 12.4], cor('#634837'), 2); caixa(T(-2.1, .004, -3.3), [9.2, .012, 1.4], cor('#c9beae'), 9); caixa(T(9.2, -.07, .9), [4.4, .12, 12.4], cor('#77706a'), 9);
  caixa(T(-.5, 1.75, -5.2), [15.2, 3.5, .2], C.par); caixa(T(7.1, 1.75, -3.1), [.2, 3.5, 4.2], C.par); caixa(T(7.1, 3.1, 2.4), [.24, .8, 7.0], C.parE); caixa(T(7.1, 2.74, 2.4), [.3, .05, 7.0], C.bronze, 6); fita(6.95, 2.7, 2.4, .03, .02, 6.9);
  caixilho(7.1, -1.0, 1.06, .04, 2.7, 3); caixilho(7.1, 3.54, 5.9, .04, 2.7, 3); for (const z of [1.1, 3.5]) caixa(T(7.08, 1.36, z), [.2, 2.72, .1], C.bronze, 6);
  // madeira ripada com linhas de luz na vertical, dos dois lados da grelha
  for (const [x, w] of [[-2.85, 1.3], [2.85, .9]]) { caixa(T(x, 1.75, -5.07), [w, 3.5, .06], C.made, 7); for (const s of [-1, 1]) fita(x + s * (w / 2 + .03), 1.75, -5.05, .03, 3.3, .03) }
  // painel vazado com luz atrás, na parede da direita, e a vitrine de carne maturada
  caixa(T(6.98, 1.75, -4.45), [.05, 3.3, 1.1], C.bronze, 8); caixa(T(6.9, 1.2, -2.5), [.36, 2.3, 1.7], C.parE); caixa(T(6.715, 1.28, -2.5), [.01, 1.94, 1.5], cor('#a37a55'), 1); for (const z of [-3.27, -2.5, -1.73]) caixa(T(6.68, 1.28, z), [.05, 2.05, .05], C.bronze, 6); for (const y of [.3, 1.0, 1.65, 2.28]) caixa(T(6.68, y, -2.5), [.06, .03, 1.58], C.bronze, 6);
  for (let i = 0; i < 8; i++) for (const y of [.44, 1.12, 1.78]) { const z = -3.12 + i * .178, h = 1.25 + .35 * ((i * 3 + y * 7 | 0) % 3) / 2; caixa(vai(T(6.67, y + .13, z), RX(.08 * ((i % 3) - 1))), [.05, .24 * h, .135], cor('#e0c9a4'), 0, 0, .02); caixa(vai(T(6.655, y + .12, z + .012), RX(.08 * ((i % 3) - 1))), [.05, .19 * h, .1], i % 3 ? cor('#5e1f1a') : cor('#7a3026'), 0, 0, .02) };
  // teto: trilhos com spots e uma ilha de madeira ripada sobre o bar
  for (const z of [-2.4, 1.0]) { caixa(T(-.3, 3.45, z), [12.8, .03, .03], C.preto); for (let i = 0; i < 6; i++) { const m = vai(T(-5.6 + i * 2.1, 3.35, z), RX(.4)); cil(m, .05, .13, C.preto, { n: 8 }); cil(vai(m, T(0, -.004, 0)), .038, .006, C.luz, { mat: 1, n: 8 }) } }
  for (let i = 0; i < 13; i++) caixa(T(-5.15, 3.3, -4.95 + i * .13), [3.2, .1, .04], C.madeC); fita(-5.15, 3.24, -3.36, 3.2, .02, .03);
}
function salao() {
  // a grelha: balcão de mármore escuro e pedra clara, prateleiras de inox e a coifa de bronze suspensa
  const [gx] = FOGO; caixa(T(gx, .45, -3.95), [4.0, .9, .8], C.pedra); facetas(gx, .44, -3.55, 4.0, .84, cor('#d9cdb9')); caixa(T(gx, .93, -3.92), [4.3, .09, 1.0], C.marmE, 3, 0, .015); for (const s of [-1, 1]) caixa(T(gx + s * 2.1, .45, -3.92), [.1, .9, 1.0], C.marmE, 3); fita(gx, .875, -3.45, 4.0, .018, .03); caixa(T(gx, .12, -3.36), [4.0, .035, .035], C.latao, 6);
  caixa(T(gx, .985, -4.05), [3.5, .03, .56], C.brasa, 4); caixa(T(gx, 1.12, -4.2), [3.4, .3, .01], C.brasa, 4); for (const x of [-1.8, 0, 1.8]) for (const z of [-3.72, -4.36]) caixa(T(gx + x, 1.5, z), [.05, 1.1, .05], C.aco, 6); for (const y of [1.2, 1.54, 1.88]) for (const z of [-3.72, -4.36]) caixa(T(gx, y, z), [3.65, .045, .02], C.aco, 6);
  caixa(T(gx, 2.72, -4.0), [4.2, 1.16, 1.1], C.bronze, 6); for (let i = 0; i < 5; i++) caixa(T(gx - 2.1 + i * 1.05, 2.72, -3.44), [.05, 1.2, .04], C.latao, 6); for (const y of [2.13, 3.3]) caixa(T(gx, y, -4.0), [4.32, .06, 1.22], C.latao, 6); fita(gx, 3.25, -3.42, 4.1, .02, .02); fita(gx, 2.09, -3.95, 3.8, .012, .5);
  // o bar: garrafas com luz atrás, balcão de mármore claro e bancos verdes
  caixa(T(-5.15, 1.75, -5.05), [3.1, 2.7, .08], C.madeE); caixa(T(-5.15, 1.95, -5.0), [2.8, 1.75, .02], cor('#c98f52'), 1); for (const s of [-1, 0, 1]) caixa(T(-5.15 + s * 1.42, 1.95, -4.88), [.05, 1.85, .28], C.madeC); for (let i = 0; i < 4; i++) { caixa(T(-5.15, 1.1 + i * .47, -4.86), [2.9, .035, .3], C.madeC); for (let j = 0; j < 18; j++) if (i < 4 && j !== 8 && j !== 9) garrafa(-6.48 + j * .156, 1.12 + i * .47, -4.84, VIDRO[(i * 5 + j * 7 + (j * j) % 3) % 6], .85 + .3 * ((i + j * 3) % 4) / 3) }
  caixa(T(-5.15, .52, -3.98), [2.7, 1.04, .5], C.madeE, 7); caixa(T(-5.15, 1.07, -3.95), [2.9, .08, .66], C.marm, 3, 0, .015); for (const s of [-1, 1]) caixa(T(-5.15 + s * 1.41, .52, -3.95), [.08, 1.04, .66], C.marm, 3); fita(-5.15, 1.02, -3.71, 2.7, .015, .02); for (const x of [-6.1, -5.47, -4.84, -4.2]) banco(x, -3.35, Math.PI, C.verdeV); for (const x of [-5.6, -4.9]) gira(T(x, 1.11, -3.95), [[0, .045], [.16, .05], [.16, .04]], C.latao, { mat: 6, n: 10 });
  // a ilha de saladas: mármore claro, tigelas escuras, frutas no alto e a proteção de vidro
  const [sx, sy, sz] = [-5, .86, -1.0]; caixa(T(sx, .41, sz), [1.2, .82, 2.7], C.marm, 3); caixa(T(sx, .05, sz), [1.1, .1, 2.6], C.preto); caixa(T(sx, sy, sz), [1.5, .08, 2.95], C.marm, 3, 0, .015); fita(sx, .81, sz, 1.24, .012, 2.74); const R = sorteio(5), sal = [C.verde, C.verm, C.creme, C.gord, cor('#8aa04a'), cor('#d8782c'), cor('#6b1f3a'), C.verdeE];
  for (let i = 0; i < 10; i++) { const x = sx + (i % 2 ? .5 : -.5), z = sz - 1.16 + (i >> 1) * .58; gira(T(x, sy + .04, z), [[0, .09], [.02, .15], [.11, .2], [.12, .19], [.07, .16], [.07, 1e-4]], C.preto, { mat: 6, n: 14 }); for (let j = 0; j < 10; j++) { const a = TAU * R(), q = .15 * Math.sqrt(R()); bola(vai(T(x + Math.cos(a) * q, sy + .12 + .04 * (1 - q / .15) + .015 * R(), z + Math.sin(a) * q), RY(a), RZ(R() * .8)), .046, R() < .82 ? sal[i % 8] : sal[(i + 3) % 8], { sy: .6, n: 6, k: 4 }) } }
  caixa(T(sx, sy + .1, sz), [.46, .14, 2.5], C.marm, 3); const fruta = [cor('#e08a1e'), cor('#c8281e'), cor('#e6c23a'), cor('#7fa03a')]; for (let i = 0; i < 34; i++) bola(T(sx - .15 + .3 * R(), sy + .22 + .1 * R(), sz - 1.1 + i * .066), .062, fruta[(i >> 3) % 4], { n: 7, k: 5 }); for (const z of [-.75, .05, .8]) { bola(T(sx, sy + .34, sz + z), .1, cor('#c9922e'), { n: 9, k: 6, sy: 1.35 }); for (let i = 0; i < 6; i++) gira(vai(T(sx, sy + .45, sz + z), RY(i * 1.05), RX(.45)), [[0, .02], [.12, .018], [.22, 1e-4]], C.verdeE, { n: 4, sz: .4 }) }
  for (const z of [-1.35, 0, 1.35]) for (const s of [-1, 1]) caixa(T(sx + s * .3, sy + .3, sz + z), [.025, .52, .025], C.aco, 6); for (const s of [-1, 1]) { caixa(T(sx + s * .42, sy + .56, sz), [.24, .012, 2.8], C.aco, 6); fita(sx + s * .42, sy + .548, sz, .02, .01, 2.7) }
  // recepção e o balcão da gerência, com a adega de vidro atrás
  caixa(vai(T(5.1, .55, .35), RY(-.5)), [.7, 1.1, .4], C.made, 7); caixa(vai(T(5.1, 1.12, .35), RY(-.5)), [.8, .05, .5], C.marm, 3, 0, .012); caixa(vai(T(5.1, 1.075, .35), RY(-.5)), [.74, .015, .44], C.luz, 1); caixa(vai(T(5.0, 1.17, .5), RY(-.5), RX(.3)), [.28, .02, .2], C.creme, 1);
  caixa(T(4.75, .5, -3.6), [2.3, 1.0, .62], C.made, 7); caixa(T(4.75, 1.02, -3.6), [2.46, .07, .78], C.marm, 3, 0, .015); fita(4.75, .975, -3.27, 2.3, .015, .02); cil(T(PC[0], 1.055, PC[2] - .12), .12, .02, C.preto, { n: 12 }); cil(T(PC[0], 1.07, PC[2] - .12), .025, .14, C.preto, { n: 6 });
  caixa(vai(T(PC[0], PC[1] + .12, PC[2] - .1), RX(-.08)), [.92, .56, .04], C.preto, 6, 0, .01); caixa(vai(T(PC[0], PC[1] + .12, PC[2] - .076), RX(-.08)), [.86, .5, .006], C.luz, 5); caixa(T(PC[0], 1.065, PC[2] + .2), [.46, .02, .15], C.preto); gira(T(5.65, 1.055, -3.5), [[0, .04], [.1, .05], [.1, .04], [.03, 1e-4]], C.louca, { mat: 6, n: 10 });
}
function adega() { // garrafas deitadas atrás do vidro
  caixa(T(5.05, 1.5, -5.07), [3.2, 2.9, .05], C.madeE); caixa(T(5.05, 1.5, -5.04), [3.0, 2.7, .02], cor('#6a4526'), 1); for (let i = 0; i <= 6; i++) caixa(T(3.55 + i * .5, 1.5, -4.9), [.035, 2.8, .26], C.madeC); for (let j = 0; j < 8; j++) { caixa(T(5.05, .18 + j * .37, -4.9), [3.05, .025, .26], C.madeC); for (let i = 0; i < 18; i++) if (j < 7) { const x = 3.63 + i * .1675; if ((i * 5 + j * 3) % 11) gira(vai(T(x, .25 + j * .37, -4.98), RX(Math.PI / 2)), [[0, .05], [.2, .05], [.24, .018], [.3, .018], [.3, 1e-4]], VIDRO[[2, 4, 4, 2, 5][(i + j * 2) % 5]], { mat: 6, n: 6 }) } }
  for (const x of [3.5, 4.53, 5.57, 6.6]) caixa(T(x, 1.55, -4.72), [.05, 3.0, .05], C.bronze, 6); for (const y of [.08, 3.02]) caixa(T(5.05, y, -4.72), [3.15, .05, .05], C.bronze, 6); fita(5.05, 2.98, -4.78, 3.0, .015, .03);
  mesa('a', C.couro); mesa('b', C.verdeV); mesa('c', C.couro); mesa('d', C.verdeV); LAMP.forEach((l, i) => i === 4 ? aneis(l) : lustre(l)); planta(6.35, -.55, 1.1); planta(-7.2, -3.9, 1.3); planta(6.4, 4.6, 1.2); planta(-3.2, -4.6, 1.1);
  for (let i = 0; i < 9; i++) { const z = -.8 + i * .22; if (i < 8) bola(T(7.55, .5, z), .2, i % 2 ? C.verdeE : C.verde, { n: 7, k: 5 }) } caixa(T(7.55, .18, 0), [.36, .36, 1.9], C.parE);
}

// ---------- as pessoas ----------
const PELE = ['#f0c8a4', '#d9a273', '#b87a4c', '#8a5433', '#5d3822'].map(cor), CAB = { preto: cor('#1b1412'), cast: cor('#4b2a1a'), esc: cor('#2c1b13'), mel: cor('#9a6432'), gris: cor('#b9b2a8'), ruivo: cor('#8e3f1f') };
// Ossos: 0 tronco, 1 cabeça, 2 e 3 braço direito, 4 e 5 braço esquerdo, 6 e 7 perna direita, 8 e 9 perna esquerda, 10 e 11 o que está em cada mão
function corpo(d) {
  const pl = PELE[d.p], rp = cor(d.r), cl = cor(d.c || '#2a2320'), sp = cor(d.s || '#1d1714'), man = d.curta ? pl : rp, g = d.g || 1;
  gira(ID, [[-.1, 1e-4], [-.09, .13], [-.02, .165], [.1, .15], [.28, .165], [.42, .185], [.5, .15], [.545, .07], [.56, 1e-4]].map(([y, r]) => [y, r * g]), rp, { sx: 1.12, sz: .74, n: 14, cs: [cl, cl, cl, rp, rp, rp, rp, rp, rp] });
  if (d.saia) gira(ID, [[-.42, .24], [-.2, .2], [.06, .172]], cl, { sx: 1.1, sz: .85, n: 14 });
  if (d.blazer) { gira(ID, [[-.12, .19], [.08, .163], [.28, .178], [.43, .197], [.52, .15], [.55, .075]].map(([y, r]) => [y, r * g]), cor(d.blazer), { sx: 1.13, sz: .78, n: 16, arco: .86, de: Math.PI / 2 + TAU * .07 }); caixa(vai(T(.1 * g, .36, .148 * g), RY(.35)), [.055, .022, .01], C.latao, 1) }
  if (d.colete) gira(ID, [[-.03, .178], [.08, .163], [.28, .175], [.43, .194], [.47, .17]], cor(d.colete), { sx: 1.13, sz: .78, n: 16, arco: .9, de: Math.PI / 2 + TAU * .05 });
  if (d.avental) { gira(ID, [[-.4, .2], [-.1, .185], [.06, .166]], cor(d.avental), { sx: 1.12, sz: .8, n: 9, arco: .5, de: 0 }); gira(ID, [[.04, .166], [.09, .164]], cor(d.avental), { sx: 1.13, sz: .78, n: 14 }) }
  if (d.gaucho) { gira(ID, [[-.02, .176], [.0, .182], [.07, .176], [.09, .164]], C.preto, { sx: 1.13, sz: .78, n: 14 }); caixa(T(0, .035, .142), [.08, .06, .02], C.latao, 6); gira(ID, [[.47, .135], [.52, .125], [.56, .08]], cor(d.gaucho), { sx: 1.1, sz: .9, n: 12 }); caixa(vai(T(0, .44, .13), RX(-.2), RZ(.785)), [.1, .1, .02], cor(d.gaucho)) }
  if (d.gravata) caixa(vai(T(0, .36, .139), RX(-.06)), [.045, .24, .012], cor(d.gravata));
  cil(T(0, .52, 0), .055 * g, .1, pl, { o: 0, n: 8 });
  const o = 1, hc = CAB[d.h || 'preto']; bola(T(0, .15, 0), .148, pl, { o, sy: 1.1, n: 14, k: 9 }); for (const s of [-1, 1]) { bola(T(s * .05, .155, .137), .0145, C.preto, { o, n: 6, k: 4, sy: 1.3 }); bola(T(s * .147, .145, 0), .03, pl, { o, n: 6, k: 4 }) } bola(T(0, .12, .148), .018, pl, { o, n: 6, k: 4 }); for (const k of [-1, 0, 1]) caixa(vai(T(k * .021, .074 + Math.abs(k) * .006, .1375 - Math.abs(k) * .003), RZ(k * .5)), [.024, .009, .01], cor('#7a3226'), 0, o);
  const cap = (y, e, sz = 1.04) => gira(vai(T(0, y, -.012), RX(-.54)), [[.0, .158], [.06, .15], [.11, .118], [.148, .06], [.16, 1e-4]].map(([a, r]) => [a * e, r * 1.05]), hc, { o, n: 14, sz });
  const nuca = l => gira(T(0, 0, -.01), [[.15 - l, .09], [.16 - l * .7, .145], [.2, .16]], hc, { o, n: 12, arco: .56, de: Math.PI * .94 });
  ({ curto: () => { cap(.15, 1.1); nuca(.14) }, longo: () => { cap(.15, 1.2); nuca(.36) }, coque: () => { cap(.15, 1.12); nuca(.14); bola(T(0, .29, -.13), .068, hc, { o }) }, crespo: () => { bola(T(0, .235, -.045), .182, hc, { o, n: 14, k: 9, sy: .95 }) }, rabo: () => { cap(.15, 1.12); nuca(.12); osso(vai(T(0, .22, -.17), RX(.35)), .05, .025, .26, hc, { o }) }, calvo: () => nuca(.12), touca: () => gira(T(0, .2, -.005), [[0, .155], [.05, .158], [.06, .16], [.16, .19], [.21, .15], [.23, 1e-4]], C.louca, { o, n: 14 }), boina: () => { cap(.15, 1); nuca(.12); gira(vai(T(0, .24, -.01), RX(-.16)), [[0, .15], [.02, .2], [.055, .19], [.075, 1e-4]], C.preto, { o, n: 14 }) } })[d.k || 'curto']();
  if (d.barba) gira(T(0, .02, .012), [[-.03, .05], [.0, .115], [.08, .146]], hc, { o, n: 10, arco: .5, de: 0 });
  if (d.bigode) for (const k of [-1, 1]) { bola(vai(T(k * .03, .098, .143), RZ(-k * .32), Z(1.5, .62, .7)), .025, hc, { o, n: 8, k: 6 }); caixa(vai(T(k * .052, .193, .137), RY(k * .35), RZ(-k * .12)), [.05, .013, .012], hc, 0, o, .003) }
  if (d.oculos) for (const s of [-1, 1]) gira(vai(T(s * .052, .155, .146), RX(Math.PI / 2)), [[0, .036], [.004, .04], [.004, .032]], C.preto, { o, n: 10 });
  for (const [b, e] of [[2, 3], [4, 5]]) { osso(ID, .062 * g, .05, .25, man === pl ? rp : rp, { o: b }); osso(ID, .05, .036, .2, d.curta ? pl : rp, { o: e }); bola(T(0, -.255, 0), .045, pl, { o: e, n: 8, k: 5, sy: 1.15 }) }
  if (d.relogio) { gira(ID, [[-.225, .046], [-.19, .048]], C.preto, { o: 5, n: 10 }); caixa(T(.05, -.208, .0), [.022, .062, .056], C.preto, 0, 5); caixa(T(.063, -.208, .0), [.004, .05, .046], C.luz, 1, 5) }
  for (const [b, e] of [[6, 7], [8, 9]]) { const f = d.bomb ? 1.3 : (1 + g) / 2; osso(ID, .088 * f, .066 * f, .4, cl, { o: b }); osso(ID, .064 * f, d.bomb ? .062 : .046, .36, d.saia ? pl : cl, { o: e }); if (d.bomb) osso(T(0, -.12, 0), .066, .056, .26, sp, { o: e }); bola(vai(T(0, -.405, .045), Z(.062, .05, .125)), 1, sp, { o: e, n: 9, k: 5 }) }
  const mao = 10, esq = 11, A = d.mao || {};
  if (A.espeto) espeto(ID, mao); if (A.faca) { caixa(T(0, -.03, .16), [.006, .035, .26], C.aco, 6, esq); caixa(T(0, -.03, -.01), [.02, .035, .1], C.preto, 0, esq) } if (A.fone) { caixa(T(0, 0, 0), [.085, .17, .012], C.preto, 0, mao); caixa(T(0, 0, .007), [.074, .152, .004], C.luz, 1, mao) } if (A.taca) gira(T(0, -.06, 0), [[0, .035], [.005, .03], [.01, .006], [.08, .006], [.1, .034], [.16, .04], [.185, .033]], cor('#7d1f22'), { mat: 6, n: 8, o: mao });
  if (A.garfo) caixa(T(0, .02, .03), [.012, .01, .16], C.aco, 6, mao); if (A.bandeja) { gira(ID, [[0, 1e-4], [0, .2], [.015, .21], [.012, .19], [.01, 1e-4]], C.aco, { mat: 6, n: 16, o: esq }); for (let i = 0; i < 3; i++) gira(T(.08 * Math.cos(i * 2.1), .015, .08 * Math.sin(i * 2.1)), [[0, .03], [.12, .035], [.12, 1e-4]], i ? cor('#d8782c') : cor('#7d1f22'), { mat: 6, n: 8, o: esq }) } if (A.prato) gira(ID, [[0, .07], [.012, .13], [.016, .125], [.008, 1e-4]], C.louca, { mat: 6, n: 14, o: esq }); if (A.menu) caixa(T(0, .02, .05), [.24, .32, .015], cor('#7c2d1e'), 0, esq);
}
function arcoC(m, R, r, c, o, sz, a0 = .1, a1 = .9) { const L = 9, n = 7, k0 = M.n; for (let j = 0; j <= L; j++) { const a = Math.PI * mix(a0, a1, j / L), e = Math.min(1, .35 + 2.6 * Math.min(j, L - j) / L); for (let i = 0; i <= n; i++) { const b = TAU * i / n, q = Math.cos(b), h = Math.sin(b); vert(m, [Math.sin(a) * (R + r * q * e), Math.cos(a) * (R + r * q * e), h * sz * e], norma([Math.sin(a) * q, Math.cos(a) * q, h * r / sz]), c, 0, o) } }
  for (let j = 0; j < L; j++) for (let i = 0; i < n; i++) { const a = k0 + j * (n + 1) + i, b = a + n + 1; M.i.push(a, a + 1, b, a + 1, b + 1, b) } }
function espeto(m, o) { caixa(vai(m, T(0, .02, 0)), [.022, 1.06, .008], C.aco, 6, o); cil(vai(m, T(0, .5, 0)), .022, .13, C.madeE, { o, n: 8 }); for (let i = 0; i < 3; i++) { const q = vai(m, T(-.055, -.3 + i * .225, 0)); arcoC(q, .068, .046, C.carne, o, .062, .02, .98); arcoC(q, .116, .013, cor('#c08a4c'), o, .058, .06, .94) } }
// Jeitos do corpo. s sentado, l inclina, cx e cy cabeça, d e e: braços [frente, abre, vira para dentro, cotovelo], pd e pe: o que aparece em cada mão
const B0 = [.04, .1, 0, .2], POSE = {
  pe: {}, sent: { s: 1, d: [.55, .08, .2, 1.0], e: [.55, .08, .2, 1.0] }, come: { s: 1, l: .1, cx: .16, d: [.75, .06, .35, 1.2], e: [.55, .1, .3, 1.05], pd: 1 }, brinda: { s: 1, cx: -.06, d: [1.35, .02, .1, .55], e: [.55, .08, .2, 1.0], pd: 1 }, menu: { s: 1, cx: .2, d: [.6, .04, .3, 1.25], e: [.6, .04, .3, 1.25], pe: 1 },
  relogio: { cx: .42, cy: .22, l: .03, e: [.72, .12, .85, 1.62], d: [.25, .1, .35, .95] }, fone: { cx: .36, cy: -.05, d: [.62, .02, .3, 1.42], e: [.45, .06, .75, 1.5], pd: 1 }, pc: { cx: .2, l: .12, d: [.72, .06, .16, .95], e: [.72, .06, .16, .95] }, aponta: { cy: -.25, d: [1.32, .28, 0, .16], e: [.1, .12, .2, .6] }, fala: { cx: .02, d: [.42, .16, .1, 1.35], e: [.35, .14, .2, 1.2] }, sauda: { cx: .1, l: .1, d: [.55, .3, 0, .85], e: [.3, .1, .6, 1.3] }, ouve: { cx: .06, d: [.22, .1, .1, 1.1], e: [.1, .1, .1, .5], pd: 1 },
  bandeja: { d: B0, e: [.5, .2, -.1, 1.72], pe: 1 }, espeto: { d: [.62, .16, .1, 1.05], e: [.1, .1, 0, .3], pd: 1 }, corta: { cx: .34, l: .14, d: [.98, .1, .22, .72], e: [.82, .02, .62, .92], pd: 1, pe: 1 }, serve: { cx: .3, l: .1, d: [.85, .1, .1, .6], e: [.6, .1, .3, 1.15], pe: 1 }, grelha: { cx: .15, l: .06, d: [.95, .12, .1, .5], e: [.8, .1, .2, .7] }, recebe: { cx: .05, d: [.7, .42, -.35, .5], e: [.3, .06, .5, 1.35] }, conv: { s: 1, cy: .3, d: [.6, .1, .1, 1.35], e: [.5, .1, .3, 1.0] }
};
const jeito = n => { const p = POSE[n]; return [p.s || 0, p.l || 0, p.cx || 0, p.cy || 0, ...(p.d || B0), ...(p.e || B0), p.pd || 0, p.pe || 0] };
const J = Object.fromEntries(Object.keys(POSE).map(k => [k, jeito(k)]));
function posa(P, t) { // junta os jeitos ao longo do tempo
  let i = P.length - 1; while (i && P[i][0] > t) i--; const b = J[P[i][1]]; if (!i) return b; const k = entre(0, .55, t - P[i][0]); if (k >= 1) return b; const a = J[P[i - 1][1]]; return a.map((v, j) => mix(v, b[j], k)) }
function onde(A, t) { // caminho: [tempo, x, z, para onde olha]. Entre dois tempos, anda
  const K = A.c; if (K.length < 2 || t <= K[0][0]) return [K[0][1], K[0][2], K[0][3], 0, 0]; let d = 0; for (let i = 0; i < K.length - 1; i++) { const a = K[i], b = K[i + 1], q = Math.hypot(b[1] - a[1], b[2] - a[2]); if (t < b[0]) { const k = lim((t - a[0]) / (b[0] - a[0])), v = q / (b[0] - a[0]); return [mix(a[1], b[1], k), mix(a[2], b[2], k), q > .04 && a[4] !== 1 ? Math.atan2(b[1] - a[1], b[2] - a[2]) : a[3] ?? b[3] ?? 0, d + q * k, Math.min(1, v)] } d += q } const u = K.at(-1); return [u[1], u[2], u[3], d, 0] }
function esqueleto(A, t) {
  let x = 0, z = 0, sn = 0, cs = 0, v = 0; const N = 5; for (let i = 0; i < N; i++) { const o = onde(A, t + (i - 2) * .11); x += o[0] / N; z += o[1] / N; sn += Math.sin(o[2] || 0); cs += Math.cos(o[2] || 0); v += o[4] / N } const dist = onde(A, t)[3], p = posa(A.j, t), h = A.h || 1, s = p[0], v1 = v * (1 - s), f = dist * 4.4 / h, vivo = A.fase || 0, resp = Math.sin(t * 1.7 + vivo * 7);
  let nasce = A.nasce === undefined ? 1 : lim((t - A.nasce) / .5); nasce = nasce <= 0 ? 0 : nasce >= 1 ? 1 : 1 + 2.2 * (nasce - 1) ** 3 + 1.2 * (nasce - 1) ** 2; if (!nasce) return null;
  const R = vai(T(x, (A.y || 0) + (.87 - s * .37) * h * 1 - (1 - Math.abs(Math.cos(f))) * .035 * v1 + (1 - h) * .46 * s, z), RY(Math.atan2(sn, cs)), Z(h * nasce)), tr = vai(R, RX(p[1] + .05 * v1 + .012 * resp), RY(.07 * Math.sin(f) * v1)), M = [tr];
  M[1] = vai(tr, T(0, .575, 0), RY(p[3] * (A.vira || 1) + .16 * Math.sin(t * .55 + vivo * 11) * (p[2] > .25 ? .2 : 1)), RX(p[2] + .03 * Math.sin(t * 1.3 + vivo * 5)));
  const corta = A.corta && t > A.corta[0] && t < A.corta[1] ? Math.sin(t * 7.5) : 0, come = A.come ? Math.max(0, Math.sin(t * 1.5 + vivo * 9)) ** 3 : 0, gesto = p[7] > 1.2 && !s ? .1 * Math.sin(t * 4 + vivo) : .03 * resp;
  for (const [k, l, i] of [[4, -1, 2], [8, 1, 4]]) { const a = vai(tr, T(l * .185 * (A.larg || 1), .455, 0), RY(-l * p[k + 2]), RX(-(p[k] - l * Math.sin(f) * .42 * v1 * (p[k] < .3 ? 1 : .25) + (i === 2 ? come * .22 : 0))), RZ(l * p[k + 1])); M[i] = a; M[i + 1] = vai(a, T(0, -.25, 0), RX(-(p[k + 3] + .25 * v1 + gesto + (i === 2 ? come * .9 : corta * .16)))) }
  for (const [l, i] of [[-1, 6], [1, 8]]) { const q = Math.sin(f) * l, c = vai(R, T(l * .085, 0, 0), RX(-(s * 1.5 + q * .5 * v1)), RZ(l * .03 + l * s * .1)); M[i] = c; M[i + 1] = vai(c, T(0, -.42, 0), RX(s * 1.48 + v1 * (.12 + .75 * Math.max(0, Math.cos(f + (l > 0 ? 0 : Math.PI)) )))) }
  // o que está na mão: o espeto fica em pé, a bandeja fica reta
  const md = ponto(M[3], [0, -.27, .02]), me = ponto(M[5], [0, -.27, .02]), yw = Math.atan2(sn, cs), reto = (q, m) => vai(T(...q), RY(yw), m, Z(h * nasce));
  M[10] = p[12] < .5 ? NADA : A.espeto ? reto(md, vai(RX(.1 * p[1] * 5), T(0, -.14, .03))) : A.fone ? vai(T(...md), RY(yw + .1), RX(-.75), T(0, .05, .02), Z(h * 1.15)) : reto(md, RX(-.2)); M[11] = p[13] < .5 ? NADA : A.faca ? reto(me, vai(RY(-1.1), RX(.1 + corta * .12), T(0, 0, .02))) : reto(me, T(0, .06, .04)); return M;
}

// ---------- quem está em cena e o que faz. Tempos em segundos ----------
const FIM = 41, H = { noite: 0, abre: 5.4, pulso: 12, fone: 17, pc: 20.6, orienta: 25, serve: 30, meta: 36 };
const olho = (de, para) => Math.atan2(para[0] - de[0], para[1] - de[1]);
const senta = (k, i) => lugar(k, i);
function elenco() {
  const L = [], fam = (i, t0, dz, d) => { const [s, a] = senta('a', i), via = [[t0, 9.6, 2.3 + dz], [t0 + 1.9, 6.6, 2.3 + dz], [t0 + 3.0, 5.0, 1.75 + dz * .8, -2.2], [t0 + 3.9, 5.0, 1.75 + dz * .8, -2.2], ...d.via.map(([q, x, z]) => [t0 + q, x, z]), [t0 + d.fim, s[0], s[1], a]]; L.push({ ...d, c: via, j: [[0, 'pe'], [t0 + d.fim - .35, d.menu ? 'menu' : 'sent'], [23, 'conv'], [H.serve + 2.6, 'come'], ...(d.brinda ? [[H.meta - .4, 'brinda']] : [])] }) };
  fam(1, 5.7, -.25, { p: 2, r: '#2f6f73', c: '#2a3a44', h: 'cast', k: 'longo', via: [[6.2, 1.8, 1.0], [6.9, .7, .95]], fim: 7.6, menu: 1, mao: { menu: 1, taca: 1 }, brinda: 1, fase: .2 });
  fam(0, 6.0, .35, { p: 3, r: '#d8a13c', c: '#3b3f4a', h: 'preto', k: 'curto', barba: 1, via: [[6.4, 1.6, .85], [7.4, -.5, 1.1]], fim: 8.3, mao: { taca: 1 }, brinda: 1, fase: .5 });
  fam(2, 6.3, -.05, { p: 1, r: '#a8432b', c: '#40566b', h: 'cast', k: 'rabo', curta: 1, via: [[6.0, 2.3, 1.15]], fim: 6.9, e: 1, mao: { garfo: 1 }, fase: .8, tam: .72 });
  fam(3, 6.7, .3, { p: 0, r: '#6d7f5a', c: '#4a4038', h: 'gris', k: 'curto', oculos: 1, via: [[6.0, 2.3, 2.6]], fim: 6.9, mao: { taca: 1 }, brinda: 1, fase: .35 });
  L.forEach(p => { if (p.tam) p.h1 = p.tam });
  // gerente: blazer claro, relógio no pulso e celular
  const nP = [4.15, 1.15], nC = [4.7, -2.95], nG = [1.75, -2.75], nM = [2.0, 3.0];
  L.push({ id: 'ger', p: 1, r: '#3a2420', c: '#2b2a30', blazer: '#e9dcc0', h: 'esc', k: 'curto', barba: 1, bigode: 1, g: 1.2, larg: 1.17, tam: 1.09, relogio: 1, fone: 1, mao: { fone: 1 }, nasce: 4.8, fase: .1, c0: 1, tr: [[0, 4.3, .3, .9], [9.4, 4.3, .3, .9], [10.4, 3.55, -.1, -.5], [H.pc - 1.0, 3.55, -.1, -.5], [H.pc + .7, nC[0], nC[1], Math.PI], [H.orienta - .9, nC[0], nC[1], Math.PI], [H.orienta + 1.0, nG[0], nG[1], -1.2], [H.serve - .1, nG[0], nG[1], -1.2], [H.serve + .7, 1.35, -1.5], [H.serve + 1.7, 1.75, .5], [H.serve + 2.5, 2.35, 2.2], [H.serve + 3, nM[0], nM[1], olho(nM, MESA.a)]], j: [[0, 'pe'], [6.6, 'sauda'], [9.2, 'pe'], [H.pulso - .5, 'relogio'], [H.fone - .4, 'fone'], [H.pc - 1.0, 'pe'], [H.pc + .7, 'pc'], [H.orienta - .9, 'pe'], [H.orienta + 1, 'fala'], [H.orienta + 2.0, 'aponta'], [H.orienta + 4, 'fala'], [H.serve - .1, 'pe'], [H.serve + 2.9, 'sauda'], [H.serve + 4.9, 'fala']] });
  // o passador que recebe a orientação e vai à mesa
  const pM = [MESA.a[0] + .02, 1.02], pG = [.75, -2.5]; L.push({ p: 2, r: '#5f86b3', c: '#23262e', s: '#17130f', avental: '#1d2027', h: 'cast', k: 'curto', barba: 1, espeto: 1, faca: 1, mao: { espeto: 1, faca: 1 }, nasce: 5.1, fase: .4, corta: [H.serve + 1.2, 38], tr: [[0, .9, -3.15, 0], [H.orienta + .2, .9, -3.15, .4], [H.orienta + 1, pG[0], pG[1], 1.9], [H.orienta + 3.4, pG[0], pG[1], 1.9], [H.orienta + 4.6, -.35, -1.9], [H.orienta + 5.6, .05, .1], [H.serve + 1.0, pM[0], pM[1], 0]], j: [[0, 'espeto'], [H.orienta + .8, 'ouve'], [H.orienta + 3.3, 'espeto'], [H.serve + .9, 'corta'], [38, 'espeto']] });
  // outro passador, dando a volta no salão
  L.push({ p: 4, r: '#5f86b3', c: '#23262e', s: '#17130f', avental: '#1d2027', h: 'preto', k: 'curto', espeto: 1, faca: 1, mao: { espeto: 1, faca: 1 }, nasce: 5.3, fase: .9, corta: [13.6, 40], tr: [[0, -.8, -3.1, 0], [8, -.8, -3.1, 0], [11, -3.1, -1.9], [13.3, -3.3, 1.75, .3], [40, -3.3, 1.75, -.35]], j: [[0, 'espeto'], [13.3, 'corta'], [19, 'espeto'], [23, 'corta'], [30, 'espeto'], [34, 'corta']] });
  // recepção, garçons e grelha
  L.push({ p: 1, r: '#22242b', c: '#22242b', saia: 1, h: 'ruivo', k: 'coque', nasce: 4.9, fase: .6, tr: [[0, 5.55, -.25, .5], [9.6, 5.55, -.25, .5], [10.6, 4.2, .85], [12.3, 1.9, .8], [14, -.62, 1.02, .75], [24.4, -.62, 1.02, .75], [26.5, 2.2, .75], [28.6, 5.55, -.25, .7]], j: [[0, 'pe'], [7.6, 'recebe'], [9.6, 'pe'], [14, 'fala'], [17, 'recebe'], [24.4, 'pe'], [29, 'fala']] });
  L.push({ p: 0, r: '#a9c0d8', c: '#1f2229', colete: '#24272f', h: 'cast', k: 'rabo', mao: { bandeja: 1 }, nasce: 5.6, fase: .3, tr: [[0, -3.3, -2.9, 0], [14, -3.3, -2.9], [16.5, .3, -2.1], [19, .75, .3, .3], [22, .75, .3, .3], [25, 1.3, -.1], [28, 4.3, -.2], [31, 4.2, -1.4, -1.5], [40, 4.2, -1.4, -1.5]], j: [[0, 'bandeja'], [19, 'serve'], [21.6, 'bandeja'], [31, 'serve'], [35, 'bandeja']] });
  L.push({ p: 3, r: '#a9c0d8', c: '#1f2229', colete: '#24272f', h: 'preto', k: 'curto', mao: { prato: 1 }, nasce: 5.5, fase: .7, tr: [[0, -3.1, .1, 1.2], [9, -3.1, .1, 1.2], [40, -3.1, .1, 1.2]], j: [[0, 'pe'], [9, 'serve'], [17, 'fala'], [24, 'serve']] });
  L.push({ p: 1, r: '#5f86b3', c: '#23262e', avental: '#1d2027', k: 'curto', h: 'preto', nasce: 5.0, fase: .15, tr: [[0, -.75, -4.72, .15], [16, -.75, -4.72, .15], [18.5, .95, -4.72, -.1], [40, .95, -4.72, -.1]], j: [[0, 'grelha']] });
  // as outras mesas e a mesa de saladas
  const gente = (k, i, n, d) => { const [s, a] = senta(k, i); L.push({ ...d, nasce: n, tr: [[0, s[0], s[1], a]], j: d.j || [[0, 'come'], [18 + n, 'conv'], [25 + n * .5, 'come']] }) };
  gente('b', 0, 9.3, { p: 1, r: '#556b8a', c: '#33302c', h: 'cast', k: 'curto', barba: 1, mao: { garfo: 1 }, come: 1, fase: .15 }); gente('b', 1, 9.6, { p: 4, r: '#c9782f', c: '#33302c', h: 'preto', k: 'crespo', mao: { taca: 1 }, fase: .55, j: [[0, 'conv'], [20, 'brinda'], [23, 'conv']] }); gente('b', 2, 9.9, { p: 0, r: '#7a3b4a', c: '#33302c', h: 'mel', k: 'longo', mao: { garfo: 1 }, come: 1, fase: .85 });
  gente('c', 1, 10.4, { p: 2, r: '#8f9a5b', c: '#2f3540', h: 'preto', k: 'longo', mao: { garfo: 1 }, come: 1, fase: .25 }); gente('c', 2, 10.7, { p: 3, r: '#b9563a', c: '#2f3540', h: 'preto', k: 'calvo', barba: 1, mao: { taca: 1 }, fase: .65, j: [[0, 'conv'], [26, 'brinda'], [29, 'conv']] }); gente('c', 0, 10.1, { p: 0, r: '#3f5f7a', c: '#3a3430', h: 'gris', k: 'coque', oculos: 1, mao: { garfo: 1 }, come: 1, fase: .45, roda: 1 });
  gente('d', 0, 10.9, { p: 2, r: '#6a4a7a', c: '#2f3540', h: 'preto', k: 'rabo', mao: { taca: 1 }, fase: .75, j: [[0, 'conv']] }); gente('d', 1, 11.2, { p: 1, r: '#d9cdb4', c: '#2f3540', h: 'mel', k: 'curto', mao: { garfo: 1 }, come: 1, fase: .05 }); gente('d', 2, 11.5, { p: 4, r: '#2f6b5a', c: '#2f3540', h: 'preto', k: 'curto', mao: { garfo: 1 }, come: 1, fase: .95 });
  L.push({ p: 3, r: '#c65a4a', c: '#37424f', saia: 1, h: 'preto', k: 'coque', mao: { prato: 1 }, nasce: 11.8, fase: .35, tr: [[0, -3.95, -1.5, -Math.PI / 2], [22, -3.95, -1.5, -Math.PI / 2], [23, -3.95, -.6, -Math.PI / 2], [40, -3.95, -.6, -Math.PI / 2]], j: [[0, 'serve']] }); L.push({ p: 0, r: '#4f6a86', c: '#37322c', h: 'ruivo', k: 'curto', mao: { prato: 1 }, nasce: 12.1, fase: .6, tr: [[0, -4.6, .75, Math.PI]], j: [[0, 'serve']] });
  return L.map(d => ({ ...d, c: d.tr || d.c, roupa: d, h: d.tam || d.h1 || (d.k === 'boina' ? 1.03 : .97 + .07 * ((d.fase * 7) % 1)) }));
}

// ---------- câmera: [tempo, olho, alvo, abertura] ----------
const CAM = [
  [0, [-8.4, 7.6, 12.6], [-.55, 1.7, -.9], 47], [4.6, [-6.6, 6.6, 12.2], [-.6, 1.4, -.9], 45],
  [7.4, [.2, 3.3, 8.2], [5.35, .85, 1.5], 40], [11.0, [-2.6, 3.9, 9.2], [1.9, .75, 1.6], 38],
  [12.6, [1.75, 1.95, 3.35], [3.3, 1.18, -.1], 32], [16.6, [1.95, 1.85, 2.95], [3.3, 1.18, -.1], 31],
  [18.0, [1.95, 1.95, 2.7], [3.05, 1.2, -.1], 32.5], [19.6, [2.05, 1.95, 2.6], [3.07, 1.18, -.15], 32.5],
  [21.6, [5.95, 2.2, -1.0], [4.62, 1.16, -3.3], 40], [24.4, [5.85, 2.1, -1.1], [4.66, 1.18, -3.3], 38],
  [26.6, [.35, 2.15, 1.15], [1.2, 1.12, -2.7], 35], [28.8, [.1, 2.3, 1.45], [1.05, 1.08, -2.5], 36],
  [31.4, [-1.85, 2.85, 6.9], [1.05, .8, 1.9], 37], [35.6, [-1.5, 2.5, 6.5], [1.12, .85, 1.95], 36],
  [38.4, [-6.9, 7.1, 12.4], [-.5, 1.6, -.8], 46], [FIM, [-7.6, 7.6, 12.6], [-.5, 1.7, -.8], 47]];
const camera = t => { let i = 0; while (i < CAM.length - 2 && CAM[i + 1][0] <= t) i++; const a = CAM[i], b = CAM[i + 1], k = suave((t - a[0]) / (b[0] - a[0])); return { o: a[1].map((v, j) => mix(v, b[1][j], k)), p: a[2].map((v, j) => mix(v, b[2][j], k)), f: mix(a[3], b[3], k) } };
const luzes = t => t < 5 ? entre(3.9, 5.6, t) : 1 - entre(FIM - .9, FIM, t);

const VS = `precision highp float;attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;attribute vec3 aM;uniform vec4 uB[36];uniform mat4 uVP;uniform mat4 uS;varying vec3 vP;varying vec3 vN;varying vec3 vC;varying float vM;varying vec3 vS;varying vec3 vL;
void main(){int i=int(aM.y+.5)*3;vec4 p=vec4(aP,1.);vec4 a=uB[i],b=uB[i+1],c=uB[i+2];vec3 w=vec3(dot(a,p),dot(b,p),dot(c,p));vN=vec3(dot(a.xyz,aN),dot(b.xyz,aN),dot(c.xyz,aN));vP=w;vL=aP;vC=aC;vM=aM.x;vS=(uS*vec4(w,1.)).xyz*.5+.5;gl_Position=uVP*vec4(w,1.);}`;
const SFS = `precision highp float;void main(){vec4 e=fract(gl_FragCoord.z*vec4(1.,255.,65025.,16581375.));gl_FragColor=e-e.yzww*vec4(1./255.,1./255.,1./255.,0.);}`;
const FS = `precision highp float;varying vec3 vP;varying vec3 vN;varying vec3 vC;varying float vM;varying vec3 vS;varying vec3 vL;uniform sampler2D uSom;uniform sampler2D uTela;uniform vec3 uO;uniform float uT;uniform float uLu;uniform vec4 uL[7];
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ru(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float le(vec2 u){return dot(texture2D(uSom,u),vec4(1.,1./255.,1./65025.,1./16581375.));}
float sombra(float nl){if(vS.x<0.||vS.x>1.||vS.y<0.||vS.y>1.)return 1.;float b=.0016+.003*(1.-nl),s=0.;float e=1./1024.;for(int i=0;i<9;i++){vec2 o=vec2(mod(float(i),3.)-1.,floor(float(i)/3.)-1.)*1.25*e;s+=step(vS.z-b,le(vS.xy+o));}return s/9.;}
void main(){vec3 n=normalize(vN),v=normalize(uO-vP),al=vC;float m=floor(vM+.5),gl=.08,po=12.;vec3 em=vec3(0.);
if(!gl_FrontFacing)n=-n;
if(m>.5&&m<1.5){float ac=al.r>.98?uLu:.55+.45*uLu;em=al*(al.r>.98?2.1:.9)*ac;al*=.3;}
else if(m>1.5&&m<2.5){float z=floor(vP.z*3.6),x=vP.x*.55+h2(vec2(z,3.))*7.;float t=h2(vec2(z,floor(x)));float ve=ru(vec2(vP.x*2.2+t*40.,vP.z*34.));al*=.62+.42*t+.28*ve;float j=smoothstep(.0,.05,fract(vP.z*3.6))*smoothstep(.0,.012,fract(x));al*=.55+.45*j;gl=.5;po=42.;}
else if(m>2.5&&m<3.5){vec3 w=vP*1.9+vec3(ru(vP.xz*2.3+vP.y),ru(vP.zy*2.1),ru(vP.xy*2.7))*1.5;float q=abs(sin(w.x*1.1+w.y*1.7+w.z*1.4)),e=abs(sin(w.x*2.9-w.z*2.3+w.y*1.3));float k=smoothstep(.10,.0,q)*.75+smoothstep(.06,.0,e)*.35;float cl=step(.3,al.r);al=mix(al,mix(vec3(.62,.46,.34),vec3(.30,.27,.25),cl),k*mix(.55,.5,cl));al*=.9+.2*ru(vP.xz*3.+vP.yy);gl=.75;po=60.;}
else if(m>3.5&&m<4.5){vec2 q=vec2(vP.x*3.2,(vP.y-.95)*4.6);if(n.y>.5){float b=ru(vP.xz*9.+vec2(0.,uT*.4));em=mix(vec3(.25,.03,.0),vec3(1.9,.62,.12),b*b)*(.35+.65*uLu);}else{float a=ru(vec2(q.x*2.,q.y*2.-uT*2.4))*.6+ru(vec2(q.x*5.,q.y*4.-uT*3.7))*.4;float f=smoothstep(.0,.55,a*1.25-q.y*.72);em=mix(vec3(.0),mix(vec3(1.5,.22,.02),vec3(2.2,1.25,.42),f*f),f)*(.12+.88*uLu);}al*=.1;}
else if(m>4.5&&m<5.5){em=texture2D(uTela,vec2(vC.x,1.-vC.y)).rgb;em=pow(em,vec3(2.2))*1.7;al=vec3(.02);}
else if(m>5.5&&m<6.5){gl=.9;po=48.;}
else if(m>7.5&&m<8.5){vec2 q=(abs(n.x)>.5?vP.zy:vP.xy)*4.2;vec2 c0=floor(q);float d1=9.,d2=9.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=c0+vec2(float(i),float(j));vec2 o=g+.15+.7*vec2(h2(g),h2(g+7.7));float d=length(q-o);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}float k=smoothstep(.13,.25,d2-d1);em=vec3(1.,.70,.36)*k*(.75+.35*ru(q*.35))*(.10+.90*uLu);al=mix(al,vec3(.5),k*.3);gl=.3;}
else if(m>8.5){vec2 q=vP.xz*1.15;vec2 f=fract(q);float j=smoothstep(.0,.012,f.x)*smoothstep(.0,.012,f.y);al*=(.92+.12*h2(floor(q))+.1*ru(vP.xz*2.6))*(.72+.28*j);gl=.55;po=50.;}
else if(m>6.5){float q=(abs(n.x)>.5?vP.z:vP.x)*7.;al*=.55+.6*smoothstep(.0,.16,fract(q))*smoothstep(1.,.84,fract(q));gl=.16;}
vec3 K=normalize(vec3(-.46,.8,.5));float nl=max(0.,dot(n,K)),s=nl>0.?sombra(nl):0.;
vec3 c=al*mix(vec3(.10,.105,.16),mix(vec3(.13,.085,.06),vec3(.27,.20,.15),n.y*.5+.5),uLu);
c+=al*nl*s*mix(vec3(.17,.20,.33),vec3(1.02,.90,.75),uLu);c+=gl*pow(max(0.,dot(n,normalize(K+v))),po)*s*.5*mix(vec3(.1,.12,.2),vec3(1.,.85,.65),uLu);
for(int i=0;i<7;i++){vec3 d=uL[i].xyz-vP;float q=dot(d,d);d/=sqrt(q);float a=uL[i].w/(.35+q);float r=max(0.,dot(n,d)*.85+.15);vec3 lc=i==5?vec3(1.,.38,.10):i==6?vec3(1.,.66,.34):vec3(1.,.77,.52);c+=lc*a*(al*r+gl*.55*pow(max(0.,dot(n,normalize(d+v))),po));}
float rim=pow(1.-max(0.,dot(n,v)),3.)*max(0.,.35+n.y*.65);c+=rim*al*vec3(1.,.72,.45)*.55*(.12+uLu);c+=em;c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.9);
c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));
float f=smoothstep(-8.6,-6.4,vP.x)*smoothstep(7.0,5.0,vP.z)*smoothstep(10.6,8.0,vP.x)*(1.-.8*smoothstep(3.1,3.9,vP.y));gl_FragColor=vec4(c*f,f);}`;
const PV = 'precision highp float;attribute vec4 aP;attribute vec4 aC;uniform mat4 uVP;uniform float uF;varying vec4 vC;void main(){gl_Position=uVP*vec4(aP.xyz,1.);gl_PointSize=clamp(aP.w*uF/gl_Position.w,1.,160.);vC=aC;}';
const PF = 'precision mediump float;varying vec4 vC;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,r);a=a*a*vC.a;gl_FragColor=vec4(vC.rgb*a,0.);}';

// A tela do computador: gráficos de exemplo, sem número
function telaPC() { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#7c2d1e'; x.fillRect(0, 0, 256, 34); x.fillStyle = '#e9dcc0'; x.fillRect(14, 12, 74, 10); [0, 1, 2].forEach(i => { x.fillStyle = '#efe4cf'; x.fillRect(14 + i * 78, 48, 70, 50); x.fillStyle = '#4a3a30'; x.fillRect(22 + i * 78, 60, 40, 12); x.fillStyle = i === 1 ? '#c4502a' : '#6b8a4a'; x.fillRect(22 + i * 78, 80, 26, 7) }); [.45, .6, .52, .74, .68, .86, .95].forEach((v, i) => { x.fillStyle = i === 5 ? '#c4502a' : '#c6aa76'; x.fillRect(18 + i * 33, 232 - v * 112, 22, v * 112) }); x.fillStyle = '#4a3a30'; x.fillRect(14, 234, 228, 3); return c }

const abre = function filme(tela, { cerebro = [] } = {}) {
  const gl = tela.getContext('webgl', { alpha: true, antialias: true, depth: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); if (!gl) return null;
  const prog = (v, f, at) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h) } at.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('ligação'); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a) } return { p, u } };
  let A, S, G; try { A = prog(VS, FS, ['aP', 'aN', 'aC', 'aM']); S = prog(VS, SFS, ['aP', 'aN', 'aC', 'aM']); G = prog(PV, PF, ['aP', 'aC']) } catch (e) { return null }
  // malhas: o salão em blocos, e cada pessoa com o seu
  const sobe = m => { const v = gl.createBuffer(), i = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, v); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.v), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.i), gl.STATIC_DRAW); return { v, i, n: m.i.length } };
  const faz = f => { M = parte(); f(); const r = sobe(M); r.vert = M.n; return r }, sal = [casa, salao, adega].map(faz), gente = elenco().map(d => ({ ...d, m: faz(() => corpo(d.roupa)) }));
  const roda1 = faz(() => { for (const s of [-1, 1]) { gira(vai(T(s * .27, .3, 0), RZ(Math.PI / 2)), [[-.015, .27], [0, .3], [.015, .27]], C.preto, { n: 20 }); gira(vai(T(s * .27, .3, 0), RZ(Math.PI / 2)), [[-.01, .02], [.01, .02]], C.aco, { mat: 6, n: 8 }); for (let i = 0; i < 6; i++) caixa(vai(T(s * .27, .3, 0), RX(i * Math.PI / 6)), [.006, .55, .006], C.aco, 6); caixa(T(s * .25, .66, .02), [.05, .03, .34], C.preto) } caixa(T(0, .46, .02), [.44, .05, .42], C.preto, 0, 0, .015); caixa(vai(T(0, .74, -.22), RX(-.12)), [.44, .52, .04], C.preto, 0, 0, .015); caixa(T(0, .14, .44), [.36, .02, .16], C.aco, 6) });
  const espetos = faz(() => { for (let i = 0; i < 9; i++) espeto(ID, i) }), portas = faz(() => { for (const [o, s] of [[0, 1], [1, -1]]) { for (const y of [.06, 2.36]) caixa(T(0, y, s * .56), [.05, .1, 1.12], C.bronze, 6, o); for (const z of [.04, 1.08]) caixa(T(0, 1.2, s * z), [.05, 2.3, .09], C.bronze, 6, o); caixa(T(-.05, 1.1, s * .98), [.03, .5, .03], C.latao, 6, o) } });
  const aro = faz(() => gira(ID, [[.012, .36], [.013, .4], [.012, .44]], C.latao, { mat: 1, n: 30 }));
  const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, telaPC()); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const N = 1024, st = gl.createTexture(), fb = gl.createFramebuffer(), rb = gl.createRenderbuffer(); gl.bindTexture(gl.TEXTURE_2D, st); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, st, 0); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, N, N); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const LZ = (() => { const v = olha([-4.6 * 1.6, 8 * 1.6, 5 * 1.6], [.2, 0, 0]), a = 9.2, b = 8.2, n = 2, f = 28; return m4(new Float32Array([1 / a, 0, 0, 0, 0, 1 / b, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]), v) })();
  const bones = new Float32Array(144), um = m => { bones.fill(0); m.forEach((q, i) => bones.set(q, i * 12)); return bones }, gb = gl.createBuffer(), cb = cerebro.length;
  const Rn = sorteio(12), fogo = Array.from({ length: 46 }, () => [Rn(), Rn(), Rn(), Rn()]), po = Array.from({ length: 90 }, () => [Rn() * 14 - 7, Rn() * 3.6, Rn() * 10 - 5, Rn()]);
  const E = { w: 1, h: 1, d: 1, cx: 0, cy: 0, lw: 1, lh: 1, vp: null, giro: 0 }; let cam, mao = {};
  gl.clearColor(0, 0, 0, 0); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  const liga = m => { gl.bindBuffer(gl.ARRAY_BUFFER, m.v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, PASSO * 4, i * 12) } };
  function cena(P, L) { for (const [m, b] of L) { if (P === S && m === aro) continue; gl.uniform4fv(P.u.uB, um(b)); liga(m); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0) } }
  const BF = new Float32Array(8 * (900 + cb)); let nb = 0; const bota = (x, y, z, s, r, g, b, a) => { if (nb + 8 > BF.length) return; BF[nb++] = x; BF[nb++] = y; BF[nb++] = z; BF[nb++] = s; BF[nb++] = r; BF[nb++] = g; BF[nb++] = b; BF[nb++] = a };
  const curva = (a, b, u, alto) => [mix(a[0], b[0], u), mix(a[1], b[1], suave(u)) + alto * Math.sin(Math.PI * u), mix(a[2], b[2], u)];
  return {
    dur: FIM, H, vertices: sal.map(m => m.vert),
    tamanho(o) { Object.assign(E, o); const a = Math.round(E.w * E.d), b = Math.round(E.h * E.d); if (tela.width !== a || tela.height !== b) { tela.width = a; tela.height = b } },
    pinta(t, giro = 0) {
      t = ((t % FIM) + FIM) % FIM; const lu = luzes(t), L = sal.map(m => [m, [ID]]); let gM = null;
      for (const a of gente) { const m = esqueleto(a, t); if (!m) continue; L.push([a.m, m]); if (a.roda) { const [s, r] = senta('c', 0); L.push([roda1, [vai(T(s[0], 0, s[1]), RY(r))]]) } if (a.id) gM = m; }
      const ab = entre(4.9, 6.2, t) * 1.35; L.push([portas, [vai(T(7.08, 0, 1.18), RY(ab)), vai(T(7.08, 0, 3.42), RY(-ab))]], [espetos, Array.from({ length: 9 }, (_, i) => vai(T(FOGO[0] - 1.5 + (i < 5 ? i * .75 : .375 + (i - 5) * .75), i < 5 ? 1.36 : 1.7, i < 5 ? -3.98 : -4.1), RX(-.95), RY(t * (lu > .1 ? .9 : 0) + i), Z(.78)))]);
      if (gM) { L.push([aro, [T(gM[0][3], .004, gM[0][11])]]); mao = { pulso: ponto(gM[5], [.06, -.2, 0]), fone: ponto(gM[3], [0, -.3, .06]), cab: ponto(gM[1], [0, .35, 0]) } }
      // sombra
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, N, N); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.useProgram(S.p); gl.uniformMatrix4fv(S.u.uVP, false, LZ); cena(S, L); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      // câmera, com o centro da cena no espaço livre da tela
      cam = camera(t); const q = menos(cam.o, cam.p), g = giro + .035 * Math.sin(t * .5), cg = Math.cos(g), sg = Math.sin(g); cam.o = [cam.p[0] + q[0] * cg + q[2] * sg, cam.o[1], cam.p[2] - q[0] * sg + q[2] * cg];
      const F = Math.min(E.lh, E.lw * 1.06) / 2 / Math.tan(cam.f * Math.PI / 360), n = .3, f = 60; E.F = F; const pr = new Float32Array([2 * F / E.w, 0, 0, 0, 0, 2 * F / E.h, 0, 0, 1 - 2 * E.cx / E.w, 2 * E.cy / E.h - 1, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]); E.vp = m4(pr, olha(cam.o, cam.p));
      gl.viewport(0, 0, tela.width, tela.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(A.p); const u = A.u; gl.uniformMatrix4fv(u.uVP, false, E.vp); gl.uniformMatrix4fv(u.uS, false, LZ); gl.uniform3fv(u.uO, cam.o); gl.uniform1f(u.uT, t); gl.uniform1f(u.uLu, lu);
      const trem = .85 + .15 * Math.sin(t * 9) * Math.sin(t * 5.3), lz = []; LAMP.forEach(l => lz.push(l[0], l[1] - .12, l[2], 1.75 * lu)); lz.push(FOGO[0], 1.35, -3.75, 2.5 * trem * (.1 + .9 * lu), PC[0], PC[1] + .15, PC[2] + .35, mix(.55, .3, lu)); gl.uniform4fv(u.uL, new Float32Array(lz));
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st); gl.uniform1i(u.uSom, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tx); gl.uniform1i(u.uTela, 1); cena(A, L);
      // luz solta: lustres, velas, brasa, poeira, dados e o cérebro sobre o salão
      nb = 0; LAMP.forEach(l => { bota(l[0], l[1] + .02, l[2], 1.7, 1, .66, .32, .2 * lu) }); LED.forEach(([x, y, z, s, a]) => bota(x, y, z, s, 1, .62, .28, a * lu)); for (const k in MESA) bota(MESA[k][0], .95, MESA[k][1], .5, 1, .6, .25, .5 * lu); bota(FOGO[0], 1.2, -4.0, 3.0, 1, .34, .08, .2 * trem * (.15 + .85 * lu)); bota(PC[0], PC[1] + .12, PC[2], 1.6, 1, .7, .4, mix(.3, .05, lu));
      fogo.forEach(([a, b, c, d]) => { const v = (d + t * (.2 + .25 * c)) % 1; bota(FOGO[0] - 1.6 + a * 3.2 + .1 * Math.sin(t * 3 + d * 20), 1 + v * 1.0, -4.3 + b * .5, .03, 1, .5, .15, (1 - v) * .9 * (.15 + .85 * lu)) }); po.forEach(([a, b, c, d]) => bota(a, (b + t * .05) % 3.6, c, .03, 1, .8, .55, .13 * (.3 + .7 * lu)));
      const cz = Math.max(1 - entre(4.6, 6.4, t), entre(H.meta + .4, H.meta + 1.6, t)); if (cz > .01) {
        const an = t * .35, ca = Math.cos(an), sa = Math.sin(an); for (const p of cerebro) { const on = Math.max(0, Math.sin(p[0] * 3.1 + p[1] * 2.3 + p[2] * 1.7 - t * 2)) ** 12, x = p[0] * ca + p[2] * sa, z = -p[0] * sa + p[2] * ca; bota(CER[0] + x * 1.75, CER[1] + p[1] * 1.75, CER[2] + z * 1.75, .06 + .04 * on, 1, mix(.66, .5, on), mix(.36, .16, on), (.1 + .5 * p[3] + .5 * on) * cz) }
        bota(...CER, 6, 1, .42, .14, .16 * cz); const de = [[MESA.a[0], .9, MESA.a[1]], [MESA.b[0], .9, MESA.b[1]], [MESA.c[0], .9, MESA.c[1]], [MESA.d[0], .9, MESA.d[1]], [-5, 1.1, -1.2], [FOGO[0], 1.7, -3.9], [PC[0], 1.5, PC[2]], [5.1, 1.2, .35]];
        de.forEach((o, i) => { const alv = [CER[0], CER[1] - 1, CER[2]]; for (let k = 0; k < 34; k++) bota(...curva(o, alv, k / 33, .25), .03, .85, .6, .36, .22 * cz); for (let k = 0; k < 2; k++) for (let r = 0; r < 9; r++) { const v = (i * .37 + k / 2 + t * .33) % 1, w = v * 1.15 - r * .014; if (w > 0 && w < 1) bota(...curva(o, alv, w, .25), .1 * (1 - r / 10), 1, mix(.9, .45, r / 9), mix(.7, .12, r / 9), (1 - r / 9) * cz) } }) }
      // o fio de dados entre o gerente e o que está olhando
      const ch = t > H.pulso - .4 && t < H.pulso + 1.4 ? [mao.pulso, t - H.pulso + .4] : null; if (ch && ch[0]) for (let r = 0; r < 26; r++) { const v = ch[1] / 1.1 - r * .012; if (v > 0 && v < 1) bota(...curva([PC[0], 2.9, PC[2]], ch[0], v, .3), .07 * (1 - r / 28), 1, mix(.9, .45, r / 26), mix(.7, .12, r / 26), 1 - r / 26) }
      if (mao.pulso && t > H.pulso && t < H.fone) bota(...mao.pulso, .3 + .12 * Math.sin(t * 6), 1, .6, .25, .55); if (mao.fone && t > H.fone - .2 && t < H.pc - 1) bota(...mao.fone, .5, 1, .65, .32, .3);
      gl.bindBuffer(gl.ARRAY_BUFFER, gb); gl.bufferData(gl.ARRAY_BUFFER, BF.subarray(0, nb), gl.DYNAMIC_DRAW); gl.useProgram(G.p); gl.uniformMatrix4fv(G.u.uVP, false, E.vp); gl.uniform1f(G.u.uF, F * E.d); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.disableVertexAttribArray(3); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.depthMask(false); gl.drawArrays(gl.POINTS, 0, nb / 8); gl.depthMask(true); gl.disable(gl.BLEND);
      return t;
    },
    // Onde fica na tela, em pontos, o pulso, o celular, a cabeça do gerente ou o computador
    acha(k) { const p = k === 'pc' ? [PC[0], PC[1] - .1, PC[2]] : k === 'mesa' ? [MESA.a[0], .9, MESA.a[1]] : mao[k]; if (!p || !E.vp) return null; const v = E.vp, w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15]; return w <= 0 ? null : [((v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w * .5 + .5) * E.w, (.5 - (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w * .5) * E.h] },
    fim() { gl.getExtension('WEBGL_lose_context')?.loseContext() }
  };
};
abre.H = H; abre.FIM = FIM; return abre;
})();
