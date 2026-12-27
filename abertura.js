// Abertura do Fogo Brain. Serve ao painel e à página da loja.
// Este arquivo é público: nenhum número, nome, loja ou telefone entra aqui. Os textos chegam de quem chama, depois da entrada.
// Desenho próprio em WebGL, sem biblioteca. Sem WebGL, ou para quem pede menos movimento, fica uma cena parada com os mesmos textos.
window.ABERTURA = (() => {
'use strict';
const TAU = Math.PI * 2, CAM = 6, PARADO = matchMedia('(prefers-reduced-motion:reduce)');
const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), suave = x => x * x * (3 - 2 * x);
// Sorteio com semente: o cérebro sai igual em todo aparelho
const sorteio = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };

// ---------- o cérebro, ponto a ponto ----------
// Eixos: x vai da testa à nuca, y é a altura, z é a largura. Cada ponto leva o brilho da dobra em que está.
function cerebro(n) {
  const R = sorteio(7), P = [], dobra = (x, y, z) => Math.sin(13.5 * x + 3.1 * Math.sin(5.6 * y + 2.1 * z) + 2.2 * Math.sin(6.3 * z + 2.9 * x) + 4 * y);
  const dir = () => { const u = 2 * R() - 1, a = TAU * R(), s = Math.sqrt(1 - u * u); return [s * Math.cos(a), u, s * Math.sin(a)] };
  while (P.length < n) {
    const k = R();
    if (k < .74) { // os dois hemisférios
      const [a, b, c] = dir(), g = Math.abs(dobra(a, b, c)); if (g < .84 && R() < .955) continue;
      let r = .9 + .12 * suave(lim(g * 1.6 - .6)); if (b > -.2) r *= 1 - .2 * Math.exp(-((c / .1) ** 2));
      const x = a * .98 * r * (a < 0 ? 1 - .06 * b : 1), y = b * .74 * r * (b < 0 ? .7 : 1) + .04 * (1 - a * a), z = c * .66 * r; P.push([x, y, z + Math.sign(c) * .02, g < .84 ? .16 : .95, 0]);
    } else if (k < .85) { // lobo de baixo, dos dois lados
      const [a, b, c] = dir(), g = Math.abs(Math.sin(9 * a + 2 * Math.sin(5 * b))); if (g < .35 && R() < .8) continue;
      P.push([-.14 + a * .56, -.36 + b * .2 + a * .07, (R() < .5 ? -1 : 1) * (.34 + Math.abs(c) * .24), .3 + .6 * g, 0]);
    } else if (k < .955) { // cerebelo, em listras
      const [a, b, c] = dir(); if (Math.sin(b * 17 + a * 2) < .1) continue; P.push([.62 + a * .31, -.45 + b * .2, c * .42, .75, 0]);
    } else { const t = R(), a = TAU * R(); P.push([.3 + t * .1 + Math.cos(a) * .08, -.46 - t * .34, Math.sin(a) * .08, .6 * (1 - t * .8), 0]) }
  }
  return P;
}
// A chama do logotipo, no meio. O desenho sobe e se refaz dentro do shader.
function chama(n) { const R = sorteio(31), P = []; for (let i = 0; i < n; i++) { const a = TAU * R(), r = Math.sqrt(R()); P.push([Math.cos(a) * r, R(), Math.sin(a) * r, .5 + .5 * R(), 1]) } return P }
function poeira(n) { const R = sorteio(99), P = []; for (let i = 0; i < n; i++) P.push([(R() - .5) * 9, (R() - .5) * 11, -1 - R() * 5, .2 + .6 * R(), 2]); return P }

const GLSL = {
  base: 'precision highp float;uniform vec4 uTela;uniform vec4 uCam;uniform float uT;', // uTela: largura, altura, pontos por unidade, densidade. uCam: centro x, y na tela, ponto do mundo no centro (y), aproximação
  proj: 'vec4 proj(vec3 p,out float k){k=' + CAM.toFixed(1) + '/max(.25,' + CAM.toFixed(1) + '-p.z);vec2 s=uCam.xy+vec2(p.x,-(p.y-uCam.z))*uTela.z*uCam.w*k;return vec4(s.x/uTela.x*2.-1.,1.-s.y/uTela.y*2.,0.,1.);}',
  ponto: `attribute vec4 aP;attribute vec4 aS;attribute float aK;uniform float uForma;uniform float uBr;uniform vec4 uCer;uniform vec2 uGiro;uniform float uMergulho;varying vec4 vC;
  vec3 gira(vec3 p){float c=cos(uGiro.x),s=sin(uGiro.x);p=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);c=cos(uGiro.y);s=sin(uGiro.y);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}
  void main(){vec3 p=aP.xyz;float b=aP.w,tam=1.,f=1.;vec3 cor;
  if(aK<.5){f=clamp(uForma*1.7-aS.x*.7,0.,1.);f=f*f*(3.-2.*f);
    float onda=pow(max(0.,sin(p.x*3.1+p.y*2.3+p.z*1.7-uT*1.6)),14.)+.8*pow(max(0.,sin(p.z*4.-p.y*3.7+uT*1.1+aS.y)),22.);
    float raio=smoothstep(.9975,1.,sin(uT*(.7+aS.z*1.6)+aS.w*40.));
    vec3 alvo=gira(p*(1.+.012*sin(uT*1.4+aS.y*6.)));float prof=smoothstep(-.7,.75,alvo.z);
    float an=(1.-f)*(2.5+aS.z*3.)+aS.y*6.28;vec3 solto=vec3(cos(an)*(1.4+aS.x*3.2),(aS.w-.5)*7.,sin(an)*(1.2+aS.z*2.5)-1.);
    p=mix(solto,alvo*uCer.w+uCer.xyz,f);
    cor=mix(vec3(.90,.60,.34),vec3(1.,.50,.17),clamp(onda*.9,0.,1.));cor=mix(cor,vec3(1.,.90,.72),clamp(raio+onda*.35,0.,1.));
    b=(.05+b*.8)*mix(.14,1.,prof)+onda*(.25+b*.6)*mix(.35,1.,prof)+raio*.8;b*=mix(.5,1.,f)*uBr;tam=1.5+b*1.3+raio*2.2;
    p+=normalize(p-uCer.xyz+.001)*uMergulho*(1.2+aS.x*3.5);
  }else if(aK<1.5){float v=fract(p.y+uT*(.22+.2*aS.x));float w=.2*pow(sin(3.1416*pow(v,.62)),1.15)*(1.-.25*v);
    vec3 q=vec3(p.x*w+.03*sin(uT*2.6+v*7.)*v,-.3+v*.8,p.z*w);f=smoothstep(.45,1.,uForma);p=q*uCer.w+uCer.xyz;
    cor=mix(vec3(1.,.70,.30),vec3(1.,.24,.05),smoothstep(.0,.8,v));b=(1.-v)*.5*f*b*uBr;tam=7.*(1.-v*.6);p+=normalize(p-uCer.xyz+.001)*uMergulho*2.;
  }else{cor=vec3(.75,.55,.38);b*=.34*(.6+.4*sin(uT*.8+aS.w*30.));p.y=mod(p.y+uT*.05+5.5,11.)-5.5;p.z+=uMergulho*5.;tam=1.5;}
  float k;gl_Position=proj(p,k);gl_PointSize=clamp(tam*k*uTela.w*mix(1.,uCam.w,.45),1.,46.);vC=vec4(cor,b);}`,
  grao: 'varying vec4 vC;void main(){vec2 d=gl_PointCoord-.5;float r=length(d)*2.;float a=smoothstep(1.,.0,r);a=a*a*vC.a;gl_FragColor=vec4(vC.rgb*a,a);}',
  // Os caminhos: cada ponto anda numa curva de A até B. aU: posição, atraso na cauda, grupo, tipo (0 trilho, 1 dado)
  fluxo: `attribute vec3 aA;attribute vec3 aC;attribute vec3 aB;attribute vec4 aU;uniform float uG[8];uniform float uMergulho;varying vec4 vC;
  void main(){float g=0.;for(int i=0;i<8;i++)if(abs(float(i)-aU.z)<.5)g=uG[i];
  float u,b,t;vec3 cor;if(aU.w<.5){u=aU.x;b=.34*smoothstep(aU.x-.02,aU.x+.1,g*1.15);t=1.7;cor=vec3(.80,.62,.40);}
  else{float ciclo=fract(aU.x+uT*.23);u=clamp(ciclo*1.3-aU.y*.2,0.,1.);b=pow(1.-aU.y,1.4)*smoothstep(0.,.06,u)*smoothstep(1.,.93,u)*smoothstep(.75,1.,g);t=mix(9.,2.4,pow(aU.y,.7));cor=mix(vec3(1.,.93,.78),vec3(1.,.46,.13),smoothstep(0.,.5,aU.y));b*=.9;}
  vec3 p=mix(mix(aA,aC,u),mix(aC,aB,u),u);p*=1.+uMergulho*2.;float k;gl_Position=proj(p,k);gl_PointSize=clamp(t*k*uTela.w,1.,30.);vC=vec4(cor,b*(1.-uMergulho));}`,
  // Ligações finas entre pontos vizinhos do cérebro
  fio: `attribute vec4 aP;attribute float aF;uniform float uForma;uniform float uBr;uniform vec4 uCer;uniform vec2 uGiro;uniform float uMergulho;varying vec4 vC;
  vec3 gira(vec3 p){float c=cos(uGiro.x),s=sin(uGiro.x);p=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);c=cos(uGiro.y);s=sin(uGiro.y);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}
  void main(){vec3 q=gira(aP.xyz);float pr=smoothstep(-.5,.7,q.z);float on=pow(max(0.,sin(aP.x*3.1+aP.y*2.3+aP.z*1.7-uT*1.6)),10.);float k;gl_Position=proj(q*uCer.w+uCer.xyz,k);
  float a=(.05+.16*pr+.5*on*pr)*smoothstep(.72,1.,uForma)*uBr*(1.-uMergulho);vC=vec4(mix(vec3(.72,.50,.30),vec3(1.,.55,.22),on),a);}`,
  liso: 'varying vec4 vC;void main(){gl_FragColor=vec4(vC.rgb*vC.a,vC.a);}'
};

function motor(tela, forte) {
  const gl = tela.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'high-performance' }); if (!gl) return null;
  const prog = (v, f, at) => {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, GLSL.base + GLSL.proj + v], [gl.FRAGMENT_SHADER, 'precision mediump float;' + f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h) }
    at.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader');
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a) } return { p, u };
  };
  const banco = (dados, partes) => { const b = gl.createBuffer(), passo = partes.reduce((a, x) => a + x, 0); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dados), gl.STATIC_DRAW); return { b, partes, passo, n: dados.length / passo } };
  const liga = m => { gl.bindBuffer(gl.ARRAY_BUFFER, m.b); let o = 0; m.partes.forEach((q, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, q, gl.FLOAT, false, m.passo * 4, o * 4); o += q }) };
  let A, B, C; try { A = prog(GLSL.ponto, GLSL.grao, ['aP', 'aS', 'aK']); B = prog(GLSL.fluxo, GLSL.grao, ['aA', 'aC', 'aB', 'aU']); C = prog(GLSL.fio, GLSL.liso, ['aP', 'aF']) } catch { return null }
  const R = sorteio(3), cer = cerebro(forte ? 17000 : 13000), nuvem = banco([...poeira(240), ...chama(900), ...cer].flatMap(p => [p[0], p[1], p[2], p[3], R(), R(), R(), R(), p[4]]), [4, 4, 1]);
  const nos = cer.filter((_, i) => i % 19 === 0), fs = []; nos.forEach((p, i) => { nos.map((q, j) => [(p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2, j]).filter(x => x[1] > i && x[0] < .032).sort((a, b) => a[0] - b[0]).slice(0, 2).forEach(([, j]) => fs.push(...p.slice(0, 4), 0, ...nos[j].slice(0, 4), 1)) });
  const fios = banco(fs, [4, 1]); let via = null;
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.clearColor(0, 0, 0, 0);
  return {
    gl, caminhos(l) { // l: [a, c, b, grupo, quantos dados, começo]
      const d = []; for (const [a, c, b, g, q, ini = 0] of l) { for (let i = 0; i < 46; i++) d.push(...a, ...c, ...b, i / 45, 0, g, 0); for (let j = 0; j < q; j++) for (let i = 0; i < 26; i++) d.push(...a, ...c, ...b, (ini + j / q) % 1, i / 26, g, 1) }
      via = banco(d, [3, 3, 3, 4]);
    },
    pinta(e) {
      gl.viewport(0, 0, tela.width, tela.height); gl.clear(gl.COLOR_BUFFER_BIT);
      const com = q => { gl.useProgram(q.p); const u = q.u; gl.uniform4f(u.uTela, e.w, e.h, e.s, e.d); gl.uniform4f(u.uCam, e.cx, e.cy, e.y, e.z); gl.uniform1f(u.uT, e.t); gl.uniform1f(u.uMergulho, e.m); if (u.uCer) { gl.uniform4f(u.uCer, 0, 0, 0, e.b); gl.uniform2f(u.uGiro, e.gx, e.gy); gl.uniform1f(u.uForma, e.f); gl.uniform1f(u.uBr, e.br) } if (u.uG) gl.uniform1fv(u.uG, e.g) };
      com(C); liga(fios); gl.drawArrays(gl.LINES, 0, fios.n); com(A); liga(nuvem); gl.drawArrays(gl.POINTS, 0, nuvem.n);
      gl.disableVertexAttribArray(2); if (via) { com(B); liga(via); gl.drawArrays(gl.POINTS, 0, via.n) } gl.disableVertexAttribArray(3);
    },
    fim() { gl.getExtension('WEBGL_lose_context')?.loseContext() }
  };
}

// Cartões que aparecem sobre a loja em movimento. Os textos chegam prontos de quem chama.
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e };
const CARTAO = {
  lista: b => { const d = el('div', 'fc fc-l'); d.append(el('b', '', b.t)); b.l.forEach(x => d.append(el('span', '', x))); return d },
  pulso: b => { const d = el('div', 'fc fc-r'); d.append(el('small', '', b.de), el('b', '', b.t), el('span', '', b.x)); return d },
  fone: b => { const d = el('div', 'fc fc-f'); d.append(el('small', '', b.de), el('p', '', b.x), el('p', 'ac', b.a), el('i', '', b.ok)); return d },
  tela: b => { const d = el('div', 'fc fc-t'), g = el('div', 'bs'); d.append(el('b', '', b.t)); [.42, .58, .5, .72, .66, .84, .93].forEach(v => { const i = el('i'); i.style.height = v * 100 + '%'; g.append(i) }); d.append(g, el('small', '', b.x)); return d },
  fala: b => { const d = el('div', 'fc fc-b'); d.append(el('span', '', b.x)); return d },
  meta: b => { const d = el('div', 'fc fc-m'); d.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19"/><circle class="v" cx="24" cy="24" r="19" pathLength="100"/></svg>'); const t = el('div'); t.append(el('b', '', b.t), el('small', '', b.x)); d.append(t); return d }
};

// ---------- a abertura ----------
// Cena com filme: true mostra a loja em movimento; batidas: [{ em: marca do tempo, t, p, c: { k: cartão, em: onde se prende, lado, textos } }]
// cenas: { t título, p texto, y ponto do mundo no centro, z aproximação, b tamanho do cérebro, g grupos ligados, extra elemento }
// nos: { x, y, t, s legenda, c classe, em cenas em que aparece }. fim: [[valor, texto]] dos botões da última cena.
return function abre({ cenas, nos = [], vias = [], fim, pular = 'Pular', nome }) {
  return new Promise(sim => {
    const cx = el('section', 'abre'), tela = el('canvas'), rot = el('div', 'ab-n'), txt = el('div', 'ab-t'), h = el('h2'), p = el('p'), pe = el('div', 'ab-p'), pts = el('div', 'ab-d'), bts = el('div', 'ab-b'), pl = el('button', 'ab-x', pular), ex = el('div', 'ab-e');
    cx.setAttribute('role', 'dialog'); cx.setAttribute('aria-modal', 'true'); cx.setAttribute('aria-label', nome); tela.setAttribute('aria-hidden', 'true'); rot.setAttribute('aria-hidden', 'true'); pts.setAttribute('aria-hidden', 'true'); h.tabIndex = -1; h.id = 'ab-h'; pl.type = 'button';
    cenas.forEach(() => pts.append(el('i'))); pe.append(pts, bts); txt.append(h, p, ex, pe); cx.append(tela, rot, txt, pl);
    const tf = el('canvas', 'ab-f3'), cf = el('div', 'ab-c'), ps = el('button', 'ab-y', 'Pausar'), av = el('p', 'ab-i'); ps.type = 'button'; ps.hidden = av.hidden = true; for (const e of [tf, cf]) e.setAttribute('aria-hidden', 'true');
    const temF = !!window.FILME && cenas.some(C => C.filme); let F3 = null, tent = false, fT = 0, fv = 0, bat = -1, tocando = true, dF = 1, lF = 0, card = null, fio = null;
    const antes = document.activeElement, raiz = document.documentElement; document.body.append(cx); raiz.classList.add('com-abre'); if (temF) { tela.after(tf, cf); pl.before(av, ps) }
    const larga = () => innerWidth >= 900 && innerWidth > innerHeight, calmo = PARADO.matches, M = motor(tela, innerWidth >= 900); if (!M) cx.classList.add('sem-gl');
    const N = nos.map(n => { const e = el('div', 'ab-no ' + (n.c || '')); e.append(el('i')); if (n.t) { const s = el('span', '', n.t); if (n.s) s.append(el('small', '', n.s)); e.append(s) } rot.append(e); return { ...n, e, v: 0 } });
    if (M && vias.length) M.caminhos(vias);
    let c = -1, vivo = true, t0 = performance.now(), ult = t0, arr = null, ax = 0, ay = 0, vx = 0, saindo = 0, resto = 1, lentos = 0, quadro = 0, topoT = 0, dens = Math.min(devicePixelRatio || 1, 2);
    const E = { w: 0, h: 0, s: 1, d: 1, cx: 0, cy: 0, y: 0, z: 2.1, t: 0, m: 0, b: 1, gx: 0, gy: .12, f: 0, br: 1, lh: 0, lw: 0, g: new Float32Array(8) }, alvo = { y: 0, z: 1, b: 1, br: 1, cx: 0, cy: 0, lh: 0, lw: 0 };
    const mede = () => {
      const w = cx.clientWidth, a = cx.clientHeight, L = larga(); E.w = w; E.h = a; E.d = dens; tela.width = Math.round(w * dens); tela.height = Math.round(a * dens);
      const r = txt.getBoundingClientRect(); topoT = L ? a : r.top; const liv = topoT - (L ? 40 : 54);
      E.s = L ? Math.min(w * .5 / 3.3, liv / 4.5) : Math.min(w / 3.05, liv / 4.15); alvo.cx = L ? w * .68 : w / 2; alvo.cy = L ? a / 2 : 54 + liv / 2; alvo.lh = L ? a - 90 : liv + 26; alvo.lw = L ? w * .6 : w;
    };
    // A loja em movimento só é montada uma vez, e antes de ser pedida, para a troca não engasgar
    const prepara = () => { if (tent || !temF || !M || !vivo) return; tent = true; F3 = FILME(tf, { cerebro: cerebro(1100) }); if (F3) { tf.addEventListener('webglcontextlost', () => { F3 = null; if (cenas[c]?.filme) vai(c) }); filma(calmo ? FILME.FIM - 2.2 : 0) } };
    const noFilme = () => F3 && cenas[c]?.filme;
    function filma(t) { F3.tamanho({ w: E.w, h: E.h, d: dens * dF, cx: E.cx, cy: E.cy, lw: E.lw, lh: E.lh }); F3.pinta(t, ax * .25) }
    function batida(j) { // troca o texto e o cartão no meio da cena
      const B = cenas[c].batidas, b = B[bat = j]; h.textContent = b.t; p.textContent = b.p; txt.classList.remove('entra'); void txt.offsetWidth; txt.classList.add('entra'); cf.textContent = ''; card = fio = null; if (b.c) { card = CARTAO[b.c.k](b.c); fio = el('i', 'fio'); cf.append(fio, card) } mede();
    }
    function prende() { // o cartão fica preso ao objeto da cena por um fio, sempre dentro do espaço livre
      if (!card) return; const b = cenas[c].batidas[bat].c, L = larga(), w = card.offsetWidth, a = card.offsetHeight, x0 = E.cx - E.lw / 2 + (L ? 0 : 14), x1 = E.cx + E.lw / 2 - 14, y0 = 58, y1 = E.cy + E.lh / 2 - (L ? 0 : 34), o = b.em && F3.acha(b.em), e = b.lado || 'esq';
      let x = e === 'esq' ? x0 : e === 'dir' ? x1 - w : E.cx - w / 2, y = b.alto ? y0 : y1 - a; if (o && L) { x = e === 'esq' ? o[0] - w - 90 : e === 'dir' ? o[0] + 90 : x; if (!b.alto && !b.baixo) y = o[1] - a / 2 } if (b.k === 'fala' && o) { x = o[0] - w * .5; y = o[1] - a - 16 } x = lim(x, x0, x1 - w); y = lim(y, y0, y1 - a);
      card.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; if (!o || b.k === 'fala') { fio.style.opacity = 0; return } const px = o[0] > x + w / 2 ? x + w : x, py = lim(o[1], y + 24, y + a - 24), dx = o[0] - px, dy = o[1] - py; fio.style.opacity = 1; fio.style.width = Math.hypot(dx, dy) + 'px'; fio.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) rotate(${Math.atan2(dy, dx)}rad)`;
    }
    function vai(i) {
      const C = cenas[c = i]; if (C.filme) prepara(); const film = noFilme(); h.textContent = C.t; p.textContent = C.p; bat = -1; cf.textContent = ''; card = fio = null; cx.classList.toggle('em-filme', !!film); ps.hidden = !film || calmo; av.hidden = !film; av.textContent = C.aviso || ''; tocando = true; ps.textContent = 'Pausar'; [...pts.children].forEach(d => d.style.removeProperty('--k')); ex.textContent = ''; if (C.extra) ex.append(C.extra()); cx.dataset.cena = i;
      [...pts.children].forEach((d, j) => { d.className = j === i ? 'on' : j < i ? 'foi' : '' }); bts.textContent = '';
      const bt = (v, x, k) => { const b = el('button', k, x); b.type = 'button'; b.dataset.v = v; bts.append(b) }; if (i < cenas.length - 1) bt('+', C.b1 || 'Continuar', 'go'); else fim.forEach(([v, x], j) => bt(v, x, j ? '' : 'go'));
      pl.hidden = i === cenas.length - 1; txt.classList.remove('entra'); void txt.offsetWidth; txt.classList.add('entra');
      Object.assign(alvo, { y: C.y || 0, z: C.z || 1, b: C.b || 1, br: C.br ?? 1 }); mede(); if (film && !calmo) { fT = 0; batida(0) } if (calmo || !M) { junta(1); desenha(); tf.style.opacity = film ? 1 : 0; tela.style.opacity = film ? 0 : 1; if (film) filma(FILME.FIM - 2.2) } h.focus({ preventScroll: true });
    }
    // Aproxima cada valor do alvo. k = 1 vai direto, para quem pede menos movimento.
    function junta(k) { for (const x of ['y', 'z', 'b', 'br', 'cx', 'cy', 'lh', 'lw']) E[x] += (alvo[x] - E[x]) * k; const g = cenas[c].g || []; for (let i = 0; i < 8; i++) E.g[i] += ((g.includes(i) ? 1 : 0) - E.g[i]) * (k === 1 ? 1 : g.includes(i) ? k * .55 : k); for (const n of N) n.v += ((n.em.includes(c) ? 1 : 0) - n.v) * k }
    function desenha() {
      if (fv < .999) M?.pinta(E); for (const n of N) { const S = E.s * E.z; n.e.style.transform = `translate(${(E.cx + n.x * S).toFixed(1)}px,${(E.cy - (n.y - E.y) * S).toFixed(1)}px)`; n.e.style.opacity = (lim(n.v * 1.3 - .3) * (1 - lim(E.m * 3)) * (1 - lim(fv * 2.5))).toFixed(3); n.e.style.visibility = n.v < .24 ? 'hidden' : 'visible' }
    }
    function anda(t) {
      if (!vivo) return; const dt = Math.min(.05, (t - ult) / 1000); if (fv === 0 && t - ult > 34 && t - ult < 400 && ++lentos > 30 && dens > 1) { dens = Math.max(1, dens - .5); lentos = 0; mede() } ult = t; quadro++;
      E.t += dt; E.f = calmo ? 1 : lim((t - t0) / 2300); const k = 1 - Math.exp(-dt * 3.2); if (c >= 0) junta(k);
      if (!arr) { ax += vx; vx *= .94; ax *= 1 - dt * .25; ay *= 1 - dt * .8 } E.gx = -.42 + .5 * Math.sin(E.t * .3) + ax + (1 - suave(E.f)) * 1.8; E.gy = .13 + .05 * Math.sin(E.t * .43) + ay;
      if (F3) { const on = noFilme(), a = fv; fv = lim(fv + (on ? dt / .9 : -dt / .5)); if (fv !== a) { tf.style.opacity = suave(fv).toFixed(3); tela.style.opacity = (1 - suave(fv) * (on ? 1 : .6)).toFixed(3) }
        if (on || fv > 0) { if (on) { if (tocando) fT += dt; const B = cenas[c].batidas, r = fT % F3.dur; let j = B.length - 1; while (j && F3.H[B[j].em] > r) j--; if (j !== bat) batida(j); pts.children[c].style.setProperty('--k', (r / F3.dur * 100).toFixed(1) + '%') } filma(fT); if (on) prende(); if (dt > .034 ? ++lF > 24 : (lF = Math.max(0, lF - .5), false)) { if (dF > .55) dF -= .15; lF = 0 } } }
      if (saindo) { const q = lim((t - saindo) / 850); E.m = q * q * 1.5; E.z = alvo.z * (1 + q * q * 2.4) } desenha(); requestAnimationFrame(anda);
    }
    function fecha(v) {
      if (saindo || !vivo) return; saindo = performance.now(); cx.classList.add('sai'); const some = () => { vivo = false; removeEventListener('resize', mede); document.removeEventListener('keydown', tecla, true); cx.remove(); raiz.classList.remove('com-abre'); M?.fim(); F3?.fim(); F3 = null; antes?.isConnected && antes.focus?.({ preventScroll: true }) };
      sim(v); setTimeout(some, calmo || !M ? 0 : 900);
    }
    const tecla = e => { e.stopPropagation(); if (e.key === 'Escape') return fecha('pular'); if (e.key === 'ArrowRight' && c < cenas.length - 1) return vai(c + 1); if (e.key === 'ArrowLeft' && c > 0) return vai(c - 1); if (e.key !== 'Tab') return; const l = [...cx.querySelectorAll('button:not([hidden])')], i = l.indexOf(document.activeElement); e.preventDefault(); l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus() };
    document.addEventListener('keydown', tecla, true); addEventListener('resize', mede);
    cx.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('button'); if (!b) return; if (b === pl) fecha('pular'); else if (b === ps) { tocando = !tocando; ps.textContent = tocando ? 'Pausar' : 'Tocar' } else if (b.dataset.v === '+') vai(c + 1); else if (b.dataset.v) fecha(b.dataset.v) });
    // Arrastar gira o cérebro. Passar o dedo depressa para o lado troca de cena.
    cx.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; arr = { x: e.clientX, y: e.clientY, x0: e.clientX, t: performance.now() } });
    cx.addEventListener('pointermove', e => { if (!arr) return; vx = (e.clientX - arr.x) * .006; ax += vx; ay = lim(ay + (e.clientY - arr.y) * .004, -.7, .7); arr.x = e.clientX; arr.y = e.clientY });
    const solta = e => { if (!arr) return; const d = e.clientX - arr.x0, r = performance.now() - arr.t; arr = null; if (e.type === 'pointerup' && r < 320 && Math.abs(d) > 60) { if (d < 0 && c < cenas.length - 1) vai(c + 1); else if (d > 0 && c > 0) vai(c - 1) } }; cx.addEventListener('pointerup', solta); cx.addEventListener('pointercancel', solta); cx.addEventListener('fecha-ja', () => fecha('sair'));
    E.f = calmo ? 1 : 0; vai(0); E.cx = alvo.cx; E.cy = alvo.cy; E.y = alvo.y; if (calmo || !M) { E.gx = -.42; E.t = 3; junta(1); desenha(); if (calmo && M) addEventListener('resize', () => vivo && (mede(), junta(1), desenha())) } else requestAnimationFrame(t => { t0 = ult = t; anda(t) }); if (!calmo) setTimeout(prepara, 2600);
  });
};
})();

// ---------- o tour ----------
// passos: { q: alvo na tela (o primeiro que estiver à vista), t, p, antes: prepara a tela }. Destaca a peça de verdade, sem trocar nada nela.
window.TOUR = (passos, fimTxt = 'Começar') => new Promise(sim => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e }, calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const cx = el('div', 'tour'), luz = el('div', 'tr-l'), cd = el('section', 'tr-c'), n = el('p', 'tr-n'), h = el('h2'), p = el('p'), bs = el('div', 'tr-b'), sai = el('button', 'tr-x', 'Pular'), vol = el('button', 'tr-v', 'Voltar'), ir = el('button', 'tr-g');
  for (const b of [sai, vol, ir]) b.type = 'button'; cd.setAttribute('role', 'dialog'); cd.setAttribute('aria-modal', 'true'); cd.setAttribute('aria-labelledby', 'tr-h'); h.id = 'tr-h'; h.tabIndex = -1;
  const cab = el('div', 'tr-h'); cab.append(n, sai); bs.append(vol, ir); cd.append(cab, h, p, bs); cx.append(luz, cd); document.body.append(cx); let i = 0, vivo = true;
  const acha = q => [...document.querySelectorAll(q)].find(e => e.getClientRects().length);
  function poe() {
    const e = acha(passos[i].q); if (!e) { luz.style.opacity = 0; cd.style.top = 'auto'; cd.style.bottom = '16px'; return }
    const r = e.getBoundingClientRect(), f = 6, H = innerHeight, topo = Math.max(4, r.top - f), alto = Math.min(r.bottom + f, topo + H * .42, H - 4) - topo; luz.style.opacity = 1;
    Object.assign(luz.style, { left: Math.max(4, r.left - f) + 'px', top: topo + 'px', width: Math.min(innerWidth - 8, r.width + 2 * f) + 'px', height: alto + 'px' });
    const c = cd.offsetHeight, w = cd.offsetWidth, sob = H - topo - alto; cd.style.bottom = 'auto'; cd.style.top = (sob > c + 28 ? topo + alto + 14 : topo > c + 28 ? topo - c - 14 : Math.max(12, H - c - 12)) + 'px'; cd.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
  }
  function vai(k) {
    i = k; const s = passos[i]; s.antes?.(); const e = acha(s.q); if (e && getComputedStyle(e.closest('nav,header.top') || e).position !== 'fixed' && !e.closest('.n5,.top')) { const r = e.getBoundingClientRect(); scrollTo({ top: scrollY + r.top - 130, behavior: 'instant' }) }
    n.textContent = `${i + 1} de ${passos.length}`; h.textContent = s.t; p.textContent = s.p; vol.hidden = !i; ir.textContent = i === passos.length - 1 ? fimTxt : 'Próximo'; poe(); h.focus({ preventScroll: true });
  }
  function fecha(v) { if (!vivo) return; vivo = false; removeEventListener('resize', poe); document.removeEventListener('keydown', tecla, true); cx.remove(); scrollTo({ top: 0, behavior: 'instant' }); sim(v) }
  const tecla = e => { e.stopPropagation(); if (e.key === 'Escape') return fecha('pular'); if (e.key === 'ArrowRight' && i < passos.length - 1) return vai(i + 1); if (e.key === 'ArrowLeft' && i) return vai(i - 1); if (e.key !== 'Tab') return; e.preventDefault(); const l = [...cd.querySelectorAll('button:not([hidden])')], k = l.indexOf(document.activeElement); l[(k + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus() };
  cx.addEventListener('click', e => { e.stopPropagation(); if (e.target === sai) fecha('pular'); else if (e.target === vol) vai(i - 1); else if (e.target === ir) i === passos.length - 1 ? fecha('fim') : vai(i + 1) });
  cx.addEventListener('touchmove', e => e.preventDefault(), { passive: false }); cx.addEventListener('wheel', e => e.preventDefault(), { passive: false }); cx.addEventListener('fecha-ja', () => fecha('sair'));
  document.addEventListener('keydown', tecla, true); addEventListener('resize', poe); vai(0); if (!calmo) requestAnimationFrame(() => cx.classList.add('anda'));
});
// Visto ou não, só neste aparelho. Sem memória no navegador, a abertura aparece de novo.
window.JA_VIU = (k, v) => { try { if (v) localStorage.setItem(k, '1'); return localStorage.getItem(k) === '1' } catch { return false } };
