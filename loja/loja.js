// Painel da loja. Este arquivo é público: nenhum número, nome, loja ou telefone pode entrar aqui.
// Não existe senha nem ficha de sessão. O celular cria uma chave que não sai dele e assina cada pedido;
// o servidor sabe de quem é a chave e decide, a cada pedido, a loja e o que a pessoa pode ver.
(() => {
'use strict';
const $ = i => document.getElementById(i);
const PORTA = 'https://rdlwlixpeblzgncelgbt.supabase.co/functions/v1/painel-loja';
// Dentro da página de outro site, o painel não abre.
if (window.top !== window.self) { $('porta').innerHTML = '<h1>Painel da loja</h1><p class="lead">Abra pelo aplicativo, no celular.</p>'; return }
const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => '&#' + c.charCodeAt(0) + ';');
const { ok, br, rs2, mi, pct, nota, sg, marcas, tom } = window.PAINEL_FORMATO;

// ---------- a chave deste celular ----------
const B64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const gaveta = (modo, f) => new Promise((sim, nao) => {
  const a = indexedDB.open('painel-loja', 1); a.onupgradeneeded = () => a.result.createObjectStore('k'); a.onerror = () => nao(a.error);
  a.onsuccess = () => { const t = a.result.transaction('k', modo), r = f(t.objectStore('k')); t.oncomplete = () => { a.result.close(); sim(r && r.result) }; t.onerror = t.onabort = () => { a.result.close(); nao(t.error) } };
});
let chave = null, publica = null, guardou = true, relogio = 0;
async function minhaChave() {
  if (chave) return;
  try { chave = await gaveta('readonly', s => s.get('chave')) } catch { }
  if (!chave) {
    chave = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']); // false: nem esta página consegue ler
    try { await gaveta('readwrite', s => s.put(chave, 'chave')) } catch { guardou = false } // janela anônima: vale só até fechar
  }
  const j = await crypto.subtle.exportKey('jwk', chave.publicKey); publica = { x: j.x, y: j.y };
}
async function pede(op, extra = {}, volta) {
  await minhaChave();
  const p = JSON.stringify({ op, t: Date.now() + relogio, ...(tg ? { init: tg } : {}), ...extra });
  const s = B64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, chave.privateKey, new TextEncoder().encode('painel-loja\n' + p)));
  let r, j;
  try { r = await fetch(PORTA, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ p, s, k: publica }), credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }); j = await r.json() } catch { return { e: 'rede' } }
  if (j.e === 'relogio' && !volta) { relogio = j.agora - Date.now(); return pede(op, extra, 1) } // o relógio do celular está errado
  return j;
}

// ---------- entrada ----------
let tg = '', D = null, EU = null, tela = 'hoje', aba = 'per', abertas = false, visto = 0, lido = {};
const porta = h => { D = EU = null; document.querySelectorAll('.abre,.tour').forEach(e => e.dispatchEvent(new Event('fecha-ja'))); $('app').hidden = true; for (const i of ['main', 'loja', 'ate', 'marca', 'eu', 'nav', 'faixa', 'folha']) $(i).textContent = ''; $('gate').hidden = false; $('porta').innerHTML = '<h1>Painel da loja</h1>' + h; if ($('folha').open) $('folha').close() };
const chatDe = c => c === 'whatsapp' ? 'WhatsApp' : c === 'telegram' ? 'Telegram' : 'chat';
const T = {
  abrindo: () => porta('<p class="lead">Abrindo…</p>'),
  sem: () => porta('<p class="lead">Esta página abre só pelo link que você recebe no chat. Volte lá e peça o seu.</p>'),
  link: () => porta('<p><b>Este link não vale mais.</b></p><p class="lead">Ele abre uma vez só e vence em poucos minutos. Volte ao chat e peça outro.</p>'),
  velho: () => porta('<p class="lead">Feche esta tela e abra de novo pelo botão do chat.</p>'),
  fim: () => porta(`<p><b>O acesso deste celular terminou.</b></p><p class="lead">${tg ? 'Feche esta tela e abra de novo pelo botão do chat.' : 'Volte ao chat e peça um link novo.'}</p>`),
  loja: () => porta('<p class="lead">Escolha uma loja no chat, em Testar como gerente, e volte aqui.</p><button class="b go" data-a="recarrega">Já escolhi</button>'),
  rede: () => porta('<p class="lead">Não consegui falar com o servidor agora.</p><button class="b go" data-a="recarrega">Tentar de novo</button>'),
  envio: () => porta('<p><b>O código não saiu.</b></p><p class="lead">Volte ao chat e peça outro link.</p>'),
  abrir: () => porta('<p class="lead">Se você pediu este link no chat, toque para continuar. Ele só abre uma vez.</p><button class="b go" data-a="abrir">Abrir meu painel</button>'),
  codigo: (c, msg) => { porta(`<form id="fcod" class="fl" novalidate><p>Mandei um código para você no <b>${chatDe(c)}</b>.</p><label for="cod">Código de 6 números<input id="cod" class="cp cod" inputmode="numeric" autocomplete="one-time-code" data-cod="6" enterkeyhint="go"></label><button class="b" type="button" data-colar="cod">Colar código</button><p class="err" id="ecod" role="alert">${esc(msg || '')}</p><button class="b go">Entrar</button><p class="meta">Só na primeira vez neste celular. Nunca passe o código para ninguém.</p></form>`); canal = c; FOCA_CODIGO($('cod')) },
};
let linkNovo = '', canal = '', ocupado = false;
async function carregar() {
  const r = await pede('dados');
  if (r.r === 'ok') { D = r.d; EU = r; visto = Date.now(); mostra(); if (window.JA_VIU && !JA_VIU(VIU)) abertura(); return }
  if (r.e === 'entrar') return r.canal ? T.codigo(r.canal) : EU ? T.fim() : tg ? T.velho() : T.sem();
  if (r.e === 'sem_loja') return T.loja();
  if (EU && r.e === 'rede') return; // sem internet: fica o que já estava na tela, com a data de cada número
  T.rede();
}
async function abrir(toque) {
  const r = await pede('abre', { link: linkNovo, toque });
  if (r.r === 'toque') return T.abrir();
  if (r.e === 'rede' || r.e === 'falha' || r.e === 'devagar') return T.rede();
  linkNovo = '';
  if (r.r === 'entrou') return carregar();
  if (r.r === 'codigo') return T.codigo(r.canal);
  r.e === 'envio' ? T.envio() : T.link();
}
async function entrar() {
  const c = $('cod').value.replace(/\D/g, ''); if (ocupado) return;
  if (c.length !== 6) { $('ecod').textContent = 'O código tem 6 números.'; return }
  ocupado = true; $('cod').disabled = true; $('ecod').textContent = '';
  const r = await pede('codigo', { codigo: c }); ocupado = false;
  if (r.r === 'entrou') { T.abrindo(); return carregar() }
  if (r.e === 'errado') return T.codigo(canal, r.restam === 1 ? 'Código errado. Resta 1 tentativa.' : `Código errado. Restam ${r.restam} tentativas.`);
  r.e === 'link' ? T.link() : T.codigo(canal, 'Não consegui conferir agora. Tente de novo.');
}
const avisaTg = (n, d = {}) => { try { window.TelegramWebviewProxy?.postEvent(n, JSON.stringify(d)); window.external?.notify?.(JSON.stringify({ eventType: n, eventData: d })) } catch { } };
const corTopo = () => document.documentElement.dataset.theme === 'dark' ? '#161311' : '#ffffff';
document.addEventListener('tema', () => { if (tg) avisaTg('web_app_set_header_color', { color: corTopo() }) });
async function inicio() {
  const h = location.hash; linkNovo = (h.match(/^#k=([\w-]{43})$/) || [])[1] || '';
  try { tg = new URLSearchParams(h.slice(1)).get('tgWebAppData') || sessionStorage.getItem('tg') || '' } catch { }
  if (h) history.replaceState(null, '', location.pathname); // o segredo sai do endereço antes de qualquer outra coisa
  if (!window.crypto?.subtle || !window.indexedDB) return porta('<p class="lead">Este navegador é antigo demais. Abra no Safari ou no Chrome atualizado.</p>');
  if (linkNovo) { tg = ''; return abrir(false) }
  if (!tg) return carregar();
  try { sessionStorage.setItem('tg', tg) } catch { }
  for (const [n, d] of [['web_app_ready'], ['web_app_expand'], ['web_app_set_header_color', { color: corTopo() }], ['web_app_setup_swipe_behavior', { allow_vertical_swipe: false }]]) avisaTg(n, d);
  const r = await pede('telegram');
  if (r.r === 'entrou' || r.e === 'velho') return carregar();
  if (r.e === 'rede' || r.e === 'falha') return T.rede();
  T.sem();
}
// Confere o acesso a cada minuto e sempre que a tela volta. Suspenso em Acessos, os números somem daqui.
async function confere() {
  if (!EU || document.hidden) return;
  if (Date.now() - visto > 10 * 60e3) return carregar();
  const r = await pede('vivo'); if (!EU) return;
  if (r.e === 'entrar') return T.fim(); if (r.e === 'sem_loja') return T.loja();
  if (r.r === 'ok' && (r.loja !== EU.id || r.pl !== D.pl)) { T.abrindo(); carregar() }
}
setInterval(confere, 60e3); document.addEventListener('visibilitychange', confere); addEventListener('pageshow', e => { if (e.persisted) confere() });

// ---------- contas e textos ----------
const vs = (a, b) => ok(a) && ok(b) && b !== 0 ? 100 * (Math.abs(a) / Math.abs(b) - 1) : null;
const dt = s => { const [y, m, d] = s.split('-'); return `${d}/${m}` };
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
// Variação: seta para onde foi, cor se isso é bom ou ruim, e sempre a base
const dl = (d, k, base, u = '%') => { if (!ok(d)) return ''; const z = !/[1-9]/.test(br(d, 1)); return `<small class="${z ? 'neu' : tom(k, d)}">${z ? 'igual' : (d > 0 ? '<i>▲</i>' : '<i>▼</i>') + sg(d, 1, u)} ${base}</small>` };
const tile = (n, v, ...d) => `<div class="tile"><span>${n}</span><b>${v}</b>${d.join('')}</div>`;
// Termo da operação primeiro, sigla da empresa entre parênteses
const NOME = { 'Receita Líquida': 'Receita líquida (Net Sales)', 'Custos das Mercadorias Vendidas': 'Custo da mercadoria (COGS)', 'Funcionários': 'Custo de equipe (Labor)', 'Seguro Saude': 'Seguro saúde', 'Bebidas Não Alcóolicas': 'Bebidas não alcoólicas', 'Utilities': 'Contas de consumo (Utilities)', 'Occupancy': 'Ocupação (Occupancy)', 'Opex': 'Operação (Opex)', 'Restaurant EBITDA': 'EBITDA da loja', 'EBITDAR': 'EBITDAR' };
const nm = s => NOME[s] || s, ORC = 'vs. orçamento', A25 = 'vs. 2025';
const custo = s => ['Custos das Mercadorias Vendidas', 'Funcionários', 'Outras despesas', 'Marketing'].includes(s);
const linha = (per, s) => D.dre?.[per]?.find(x => x[0] === s && x[2] === 0)?.slice(3); // [2025, Realizado, Orçamento]
const pesa = (per, s) => { const a = linha(per, s), b = linha(per, 'Receita Líquida'); return a && b ? a.map((v, i) => 100 * Math.abs(v) / b[i]) : null };
const M = k => D.bolt?.m?.[k]; // [2025, Realizado, Orçamento ou meta, período anterior]
const secao = (t, l, c) => `<section><h2>${t}</h2>${l ? `<p class="lead">${l}</p>` : ''}${c}</section>`;
const tabela = (cab, ls) => `<table><tr>${cab.map(c => `<th scope="col">${c}</th>`).join('')}</tr>${ls.map(l => `<tr>${l.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
const emTabela = t => `<details><summary class="vt">Ver em tabela</summary>${t}</details>`;
const acima = d => `${pct(Math.abs(d))} ${d < 0 ? 'abaixo' : 'acima'}`, zero = d => !/[1-9]/.test(br(d, 1));
// Nota média das últimas 4 semanas contra as 4 anteriores, pelo número de avaliações
const media = l => { const n = l.reduce((t, x) => t + x[2], 0); return n ? l.reduce((t, x) => t + x[1] * x[2], 0) / n : null };
const leitura = () => { const a = media(D.rev.slice(-4)), b = D.rev.length >= 8 ? media(D.rev.slice(-8, -4)) : null, d = ok(a) && ok(b) ? a - b : null; return { a, b, d, t: !ok(d) ? '' : d >= .03 ? 'melhorou' : d <= -.03 ? 'caiu' : 'ficou estável' } };
// Régua: 2025 atrás, Realizado na frente, orçamento é o traço
function regua(n, v, f, k, u = '%') {
  const [a, r, b] = v, mx = Math.max(...v.filter(ok).map(Math.abs)) * 1.04, w = x => (100 * Math.abs(x) / mx).toFixed(1) + '%', dif = (x, y) => u === ' p.p.' ? x - y : vs(x, y);
  return `<div class="reg"><p><span>${n}</span><b>${f(r)}</b></p><span class="bar" aria-hidden="true">${ok(a) ? `<i class="a" style="width:${w(a)}"></i>` : ''}<i class="r" style="width:${w(r)}"></i>${ok(b) ? `<s style="left:${w(b)}"></s>` : ''}</span><p>${ok(b) ? dl(dif(r, b), k, ORC, u) : '<small class="neu">sem orçamento</small>'}${ok(a) ? dl(dif(r, a), k, A25, u) : ''}</p></div>`;
}
const legRegua = '<p class="leg"><span><i></i>Realizado</span><span><i class="a"></i>2025</span><span><i class="m"></i>Orçamento</span></p>';

// Linha com toque: o valor exato aparece escrito em cima do gráfico
function linhas(id, xs, series, f, ler) {
  const W = 340, H = 168, e = 34, d = 6, t = 10, b = 24, vals = series.flatMap(s => s.v).filter(ok), lo0 = Math.min(...vals), hi0 = Math.max(...vals), pad = (hi0 - lo0) * .12 || 1, ts = marcas(Math.max(0, lo0 - pad), hi0 + pad, 3), lo = Math.min(lo0 - pad, ts[0]), hi = Math.max(hi0 + pad, ts.at(-1));
  const x = i => e + (W - e - d) * (xs.length < 2 ? .5 : i / (xs.length - 1)), y = v => t + (H - t - b) * (1 - (v - lo) / (hi - lo)), passo = (W - e - d) / Math.max(1, xs.length - 1), i0 = Math.min(lido[id] ?? xs.length - 1, xs.length - 1), pula = Math.ceil(xs.length / 7);
  const cam = v => { let p = '', a = false; v.forEach((n, i) => { if (!ok(n)) { a = false; return } p += (a ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(n).toFixed(1); a = true }); return p };
  return `<div class="ler" id="ler-${id}" aria-live="polite">${ler(i0)}</div><svg viewBox="0 0 ${W} ${H}" data-g="${id}" role="group" aria-label="Gráfico. Toque em um ponto para ler o valor">${ts.map(v => `<line class="gd" x1="${e}" x2="${W - d}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"></line><text class="at" x="${e - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${f(v)}</text>`).join('')}<line class="sel" x1="${x(i0)}" x2="${x(i0)}" y1="${t}" y2="${H - b}"></line>${series.map(s => `<path class="${s.c}" d="${cam(s.v)}"></path>` + (s.fc ? `<path class="lf" d="M${x(s.fc - 1)} ${y(s.v2[s.fc - 1])}L${x(s.fc)} ${y(s.v2[s.fc])}"></path><circle class="pt v" r="4.5" cx="${x(s.fc)}" cy="${y(s.v2[s.fc])}"></circle>` : '')).join('')}${xs.map((n, i) => (i % pula === (xs.length - 1) % pula ? `<text class="at" x="${x(i)}" y="${H - 6}" text-anchor="${i === xs.length - 1 ? 'end' : i ? 'middle' : 'start'}">${n}</text>` : '') + `<rect class="hit" tabindex="0" role="button" aria-label="${esc(ler(i).replace(/<[^>]+>/g, ' '))}" data-p="${i}" x="${x(i) - passo / 2}" y="0" width="${passo}" height="${H - b}"></rect>`).join('')}</svg>`;
}
const LER = {}, graf = (id, xs, s, f, ler) => { LER[id] = ler; return linhas(id, xs, s, f, ler) };

// ---------- primeiro acesso: abertura e tour. Só textos, nenhum número ----------
const VIU = 'loja-abertura-1', noChat = () => tg ? 'no Telegram' : 'no chat';
async function abertura() {
  const el = (t, c, x) => { const e = document.createElement(t); e.className = c; e.textContent = x; return e }, V = [0, -1.62, 0], C = [0, -.95, 0], G = [0, 1.55, 0], junta = (...l) => { const f = document.createDocumentFragment(); f.append(...l); return f };
  const fontes = [['Vendas', -1, .95], ['Reservas', 0, 1.38], ['Avaliações', 1, .95], ['Clientes', -1.04, -.85], ['Equipe', 0, -1.22], ['iFood', 1.04, -.85]], q = EU.nome && EU.nome !== 'Gerente' ? `Oi, ${EU.nome}.` : 'Oi.';
  const r = await ABERTURA({
    nome: 'Conheça o seu parceiro de IA', vias: [...fontes.map(([, x, y], i) => [[x, y, 0], [x / 2 + y * .3, y / 2 - x * .2, .25], [x * .3, y * .3, 0], 0, 3, i / 9]),
      [[0, -.5, 0], [-.18, -.75, .2], C, 1, 3], [C, [.18, -.75, .2], [0, -.5, 0], 1, 3, .5], [C, [-.1, -1.28, .1], V, 1, 2], [V, [.1, -1.28, .1], C, 1, 2, .5], [G, [-.2, 1, .2], [0, .5, 0], 2, 3], [[0, .5, 0], [.2, 1, .2], G, 2, 2, .3]],
    nos: [...fontes.map(([t, x, y]) => ({ x, y, t, c: y > 0 ? 'cima' : '', em: [1] })), { x: 0, y: G[1], t: 'Gestão', c: 'dir gr', em: [3] }, { x: 0, y: C[1], t: tg ? 'Telegram' : 'Chat', c: 'dir gr', em: [2, 3] }, { x: 0, y: V[1], t: 'Você', c: 'dir gr', em: [2, 3] }],
    cenas: [
      { t: `${q} Eu sou o seu parceiro de IA.`, p: `Trabalho com você na loja ${D.loja}. Eu leio os números, você cuida do salão e do time.`, z: 1.42 },
      { t: 'Eu acompanho tudo da sua loja.', p: 'Vendas, reservas, avaliações, clientes, equipe e iFood viram um resumo curto. Você vê só a sua loja.', z: 1.02, b: .8, g: [0], y: .06 },
      { t: `Fale comigo ${noChat()}, do seu jeito.`, p: 'Respondo pergunta e leio foto do salão, do buffet ou de um relatório.', y: -.5, z: 1.25, b: .78, g: [1], extra: () => junta(el('p', 'ab-f eu', 'Briefing da equipe'), el('p', 'ab-f', 'Preparei um resumo curto para você ler com o time na abertura.'), el('p', 'ab-q', 'Exemplo de conversa')) },
      { filme: true, aviso: 'Cena ilustrativa', y: -1.5, z: 5, b: .78, br: .3, g: [], t: 'Um dia na loja, com a IA ao seu lado.', p: 'Com a loja fechada, eu separo as prioridades. No turno, o aviso chega, você decide, orienta o time e o cliente é bem atendido. Os avisos automáticos chegam em breve.', batidas: [
        { em: 'noite', t: 'A loja fecha. Eu continuo.', p: 'Leio o dia que passou e separo o que importa para amanhã.', c: { k: 'lista', t: 'Prioridades de amanhã', l: ['Reservas do almoço', 'Avaliações da semana', 'Equipe do pico'] } },
        { em: 'abre', t: 'Você abre com o foco do dia pronto.', p: 'Os clientes chegam, e você já sabe onde olhar primeiro.' },
        { em: 'pulso', t: 'O aviso chega no seu pulso.', p: 'O relógio mostra a mesma mensagem do celular. Os avisos automáticos chegam em breve.', c: { k: 'pulso', em: 'pulso', alto: 1, de: D.marca || 'Sua IA', t: 'O salão vai encher', x: 'Reforce os passadores na entrada.' } },
        { em: 'fone', t: 'Eu digo o porquê e o que fazer.', p: 'O motivo, a ação sugerida e um toque para assumir a tarefa.', c: { k: 'fone', em: 'fone', alto: 1, de: 'Exemplo de conversa', x: 'Clientes pediram mais atenção no pico.', a: 'Sugestão: mais um passador nas mesas da entrada.', ok: 'Vou fazer' } },
        { em: 'pc', t: 'No computador, a visão completa.', p: 'Vendas, reservas, avaliações e equipe da sua loja, lado a lado.', c: { k: 'tela', em: 'pc', baixo: 1, lado: 'dir', t: 'A loja no caminho da meta', x: 'Exemplo, sem dados reais' } },
        { em: 'orienta', t: 'Você volta para o salão.', p: 'E orienta o time com a prioridade clara.', c: { k: 'fala', em: 'cab', x: 'Vamos reforçar as mesas da entrada?' } },
        { em: 'serve', t: 'O cliente é bem atendido.', p: 'Carne na hora, mesa cuidada e você por perto.' },
        { em: 'meta', t: 'E a meta fica mais perto.', p: 'Seu funcionário de IA, ao seu lado 24 horas por dia.', c: { k: 'meta', lado: 'dir', t: 'Meta do dia', x: 'Exemplo' } }] },
      { t: 'Do começo ao fim do turno.', p: 'Eu sugiro. Quem conhece a loja e decide é você.', y: -.05, z: 1, b: .72, g: [1, 2], extra: () => { const d = el('div', '', ''); for (const [a, b] of [['Antes de abrir', 'Peça o briefing da equipe.'], ['No turno', 'Tire dúvidas ou mande uma foto.'], ['Da gestão', `As tarefas chegam ${noChat()}, e você responde por lá.`]]) { const x = el('div', 'ab-h', ''); x.append(el('b', '', a), el('span', '', b)); d.append(x) } return d } }],
    fim: [['tour', 'Ver como funciona'], ['painel', 'Ir direto à minha loja']]
  });
  if (!D || r === 'sair') return; JA_VIU(VIU, 1); if (r === 'tour') setTimeout(tour, 700);
}
async function tour() {
  if (!D) return; tela = 'hoje'; mostra(1);
  await TOUR([
    { q: '.ab0 h2', t: 'Seu dia em uma frase', p: 'Abra e já saiba como a loja está. O detalhe fica logo abaixo.' },
    { q: '#parc .card', t: 'O que pedir para mim', p: `Escolha o momento do turno, copie o pedido e mande ${noChat()}.` },
    { q: '.brf', t: 'Pronto para ler com o time', p: 'O texto do briefing sai dos dados da loja. Copie e ajuste do seu jeito.' },
    { q: '#nav', t: 'Os números da sua loja', p: 'Resultado, reservas e avaliações ficam aqui embaixo. Para rever a abertura ou este tour, toque no botão Guia, no alto.' }].filter(p => document.querySelector(p.q)));
}
// O que pedir no chat em cada parte do turno. Os três momentos usam pedidos que o robô já entende.
const PEDE = [['Antes de abrir', [['briefing da equipe', 'Um resumo curto para ler com o time'], ['bom dia', 'O que vai bem e até 3 pontos de atenção']]], ['No turno', [['Como estão minhas reservas?', 'O mês contra o ano passado'], ['O que puxou o custo da mercadoria?', 'A conta que mais pesou']]], ['No fechamento', [['O que mudou nas avaliações?', 'O que os clientes elogiam e o que incomoda'], ['tarefas', 'O que a gestão pediu e está em aberto']]]];
let momento = -1;
function parceiro() {
  const h = new Date().getHours(), m = momento < 0 ? h < 12 ? 0 : h < 21 ? 1 : 2 : momento, l = PEDE[m][1].filter(([x]) => D.pl || !/custo/.test(x));
  return `<section id="parc"><h2>Seu parceiro de IA</h2><p class="lead">Copie um pedido e mande ${noChat()}, ou escreva do seu jeito.</p><div class="card"><div class="seg" role="group" aria-label="Momento do turno">${PEDE.map(([n], i) => `<button data-a="momento" data-i="${i}" aria-pressed="${i === m}">${n}</button>`).join('')}</div><ul class="ped">${l.map(([x, y], i) => `<li><p><b>${esc(x.replace(/^./, c => c.toUpperCase()))}</b><small class="neu">${esc(y)}</small></p><button class="b" data-a="pedido" data-i="${m}-${PEDE[m][1].findIndex(z => z[0] === x)}" aria-label="Copiar: ${esc(x)}">Copiar</button></li>`).join('')}</ul>${m === 1 ? '<p class="meta">Também leio foto do salão, do buffet ou de um relatório. Escreva a pergunta na legenda.</p>' : ''}${tg ? '<button class="b" data-a="chat">Voltar ao chat</button>' : ''}</div></section>`;
}

// ---------- telas ----------
// Só o que os números mostram, sem IA. O texto da equipe não leva resultado financeiro.
function resumo() {
  const f = [], ns = linha('per', 'Receita Líquida'), m = pesa('per', 'EBITDAR'), c = M('clientes'), r = leitura(), d = ns && vs(ns[1], ns[2]);
  if (ns) f.push(`No ${D.per}, a receita líquida ficou ${zero(d) ? 'em linha com o orçamento' : acima(d) + ' do orçamento'}${m ? `, com margem EBITDAR de ${pct(m[1])}` : ''}.`);
  if (c) { const k = vs(c[1], c[2]); f.push(`De ${dt(D.bolt.de)} a ${dt(D.bolt.ate)}, a loja recebeu ${br(c[1])} clientes no salão, ${zero(k) ? 'em linha com o orçamento' : acima(k) + ' do orçamento'}.`) }
  if (!ns && r.t) f.push(`A nota média das últimas 4 semanas ${r.t}: ${br(r.a, 2)}, contra ${br(r.b, 2)} nas 4 anteriores.`);
  f.push(D.sig.length ? `O que mais pede atenção: ${D.sig[0][1].replace(/^(Receita|Custo|Reservas|Permanência)/, x => x.toLowerCase())}.` : 'Tudo dentro do esperado nesta leitura.');
  return f;
}
function briefing() {
  const f = [], c = M('clientes'), r = leitura(), mc = M('merchant_centric'), ec = M('ecosure'), z = D.res.dez, dc = c && vs(c[1], c[2]), d5 = c && vs(c[1], c[0]), u = D.rev.slice(-4), q = u.reduce((t, x) => t + x[2], 0), b = u.reduce((t, x) => t + (x[3] || 0), 0);
  const quando = c ? `de ${dt(D.bolt.de)} a ${dt(D.bolt.ate)}` : '';
  // um ponto positivo, quando existe nos dados
  if (r.t === 'melhorou') f.push(`Nossa nota subiu: ${br(r.a, 2)} nas últimas 4 semanas, contra ${br(r.b, 2)} nas 4 anteriores.`);
  else if (dc >= .5) f.push(`Recebemos mais gente que o previsto: ${br(c[1])} clientes no salão ${quando}, ${pct(dc)} acima do orçamento.`);
  else if (d5 >= .5) f.push(`Recebemos mais gente que no ano passado: ${br(c[1])} clientes no salão ${quando}, ${pct(d5)} acima de 2025.`);
  else if (ec && ec[1] >= ec[2]) f.push(`Fomos bem na auditoria: ${pct(ec[1])}, com meta de ${br(ec[2])}%.`);
  else if (mc && mc[1] >= mc[2]) f.push(`Nossa nota no ano está na meta: ${br(mc[1], 2)}, com meta de ${br(mc[2], 2)}.`);
  if (q) f.push(`${r.t === 'melhorou' || !r.t ? '' : `Nossa nota ${r.t}: ${br(r.a, 2)} nas últimas 4 semanas, contra ${br(r.b, 2)} nas 4 anteriores. `}De ${br(q)} avaliações, ${br(b)} ${b === 1 ? 'foi' : 'foram'} de 1 a 3 estrelas.`);
  if (z && ok(z[1]) && z[0]) f.push(z[1] < z[0] ? `As reservas de dezembro estão abaixo de 2025: ${br(z[1])} até ${dt(z[2])}, contra ${br(z[0])} nos mesmos dias.` : `As reservas de dezembro estão acima de 2025: ${br(z[1])} até ${dt(z[2])}, contra ${br(z[0])} nos mesmos dias.`);
  if (D.voz?.faz?.[0]) f.push(`Para combinarmos hoje: ${D.voz.faz[0][1].replace(/^./, x => x.toLowerCase())}`);
  return f;
}
const ponto1 = s => `<li class="pri"><div><h3>${esc(s[1])}</h3><p>${esc(s[2])}</p><div class="faz"><p class="meta">${s[0] === 'Experiência' ? 'Hipótese, não é resultado medido' : 'Sugestão: avalie com sua equipe'}</p><p>${esc(s[3])}</p></div><p class="meta">${esc(s[4])}</p></div></li>`;
// Na frase de abertura, só o desvio ganha cor
const destaca = s => esc(s).replace(/\d[\d.,]*% (abaixo|acima)/, (m, l) => `<span class="${l === 'abaixo' ? 'neg' : 'pos'}">${m}</span>`);
function hoje() {
  const n = D.sig.length, l = abertas ? D.sig : D.sig.slice(0, 3), ns = linha('per', 'Receita Líquida'), m = pesa('per', 'EBITDAR'), c = M('clientes'), r = leitura(), F = D.ref || {}, bf = briefing(), rs = resumo(), h = new Date().getHours();
  const cmp = [ns && ok(F.ns) && ['Receita líquida vs. orçamento', sg(vs(ns[1], ns[2])), sg(F.ns)], D.traffic && ok(F.traf) && ['Clientes vs. orçamento', sg(vs(D.traffic[1], D.traffic[2])), sg(F.traf)], m && F.mg && ['Margem EBITDAR', pct(m[1]), pct(+F.mg.at(-1)[1])], ok(r.a) && ok(F.nota) && ['Nota média, 4 semanas', br(r.a, 2), br(F.nota, 2)], D.ret && ok(F.ret) && ['Permanência da equipe', pct(D.ret[0]), pct(F.ret)]].filter(Boolean);
  return `<section class="ab0"><p class="oi">${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}, ${esc(EU.nome)}</p><h2>${destaca(rs[0])}</h2>${rs.length > 1 ? `<div class="res">${rs.slice(1).map(x => `<p>${esc(x)}</p>`).join('')}</div>` : ''}</section>
  ${parceiro()}
  ${D.tarefas?.length ? secao('Suas tarefas', '', `<div class="card">${D.tarefas.map(t => `<div class="reg"><p><span>${esc(t.x)}</span></p><small class="neu">${esc(t.quando)}</small>${t.sim ? '<span class="sim">Exemplo simulado</span>' : ''}</div>`).join('')}</div>`) : ''}
  ${bf.length ? secao('Para o briefing da equipe', '', `<div class="card brf"><div id="brf">${bf.map(x => `<p>${esc(x)}</p>`).join('')}</div><button class="b" data-a="copia" id="bcopia">Copiar resumo</button></div>`) : ''}
  ${secao('Pontos de atenção', n ? '' : 'Tudo dentro do esperado nesta leitura.', n ? `<div class="card"><ol>${l.map(ponto1).join('')}</ol>${n > 3 ? `<button class="lnk" data-a="mais">${abertas ? 'Mostrar só os 3 primeiros' : `Ver ${n === 4 ? 'mais 1' : `outros ${n - 3}`}`}</button>` : ''}</div>` : '')}
  ${secao('Minha loja em números', '', `<div class="tiles">${ns ? tile(`Receita líquida, ${esc(D.per)}`, mi(ns[1]), dl(vs(ns[1], ns[2]), 'receita', ORC), dl(vs(ns[1], ns[0]), 'receita', A25)) : ''}${c ? tile(`Clientes, até ${dt(D.bolt.ate)}`, br(c[1]), dl(vs(c[1], c[2]), 'traffic', ORC), dl(vs(c[1], c[0]), 'traffic', A25)) : ''}${m ? tile(`Margem EBITDAR, ${esc(D.per)}`, pct(m[1]), dl(m[1] - m[2], 'resultado', ORC, ' p.p.'), dl(m[1] - m[0], 'resultado', A25, ' p.p.')) : ''}${ok(r.a) ? tile('Nota média, 4 semanas', nota(r.a), `<small class="${r.t === 'melhorou' ? 'pos' : r.t === 'caiu' ? 'neg' : 'neu'}">${r.t ? `${r.t}, era ${br(r.b, 2)}` : ''}</small>`) : ''}</div>`)}
  ${cmp.length ? secao('Minha loja e a média', 'As lojas comparáveis juntas, só como referência', `<div class="card cmp">${tabela(['', 'Minha loja', 'Média'], cmp)}</div>`) : ''}`;
}
function loja() {
  const c = M('clientes'), cat = [['rodizio', 'Rodízio'], ['fogo_gourmet', 'Fogo Gourmet'], ['buffet_salada', 'Buffet de salada'], ['grupos', 'Grupos (Group Sales)']].filter(([k]) => M(k)), sg0 = v => ok(v) ? sg(v) : '—';
  const cor = (v, k) => `<span class="${tom(k, v)}">${sg0(v)}</span>`, kg = M('carne_kg_cliente'), rk = M('carne_custo_kg'), rg = M('carne_custo_cliente'), pp = M('ticket_medio'), ec = M('ecosure');
  let h = '';
  if (D.dre) {
    const p = aba, L = D.dre[p], g = (n, s, k) => { const v = pesa(p, s); return v ? regua(n, v, x => pct(x), k, ' p.p.') : '' }, ns = linha(p, 'Receita Líquida'), d = vs(ns[1], ns[2]);
    const lin = (x, forte) => { const k = custo(x[0]) || /^\(-\)/.test(x[1]) ? 'custo' : 'receita', d = vs(x[4], x[5]); return `<div class="ln${forte ? ' t' : ''}"><span>${esc(nm(x[1]))}</span><span>${br(Math.abs(x[4]))}</span><span class="${tom(k, d)}">${sg0(d)}</span></div>` };
    const blocos = L.filter(x => x[2] === 0).map(x => { const f = L.filter(y => y[0] === x[0] && y[2] === 1); return f.length ? `<details><summary>${lin(x, 1)}</summary><div class="sub">${tabela(['', '2025', 'Realizado', 'Orçamento'], f.map(y => [esc(nm(y[1])), ...[y[3], y[4], y[5]].map(v => br(Math.abs(v)))]))}</div></details>` : lin(x, 1) }).join('');
    // quem mais pesou no resultado, em pontos da receita, entre os três custos
    const pes = [['o custo da mercadoria', 'Custos das Mercadorias Vendidas'], ['o custo de equipe', 'Funcionários'], ['as outras despesas', 'Outras despesas']].map(([n, s]) => { const v = pesa(p, s); return [n, v[1] - v[2]] }).sort((a, b) => b[1] - a[1])[0];
    const frase = `${p === 'per' ? `No ${esc(D.per)}` : `No acumulado até o ${esc(D.per)}`}, a receita líquida ficou ${zero(d) ? 'em linha com o' : acima(d) + ' do'} orçamento.${pes[1] >= .1 ? ` Nos custos, o que mais pesou foi ${pes[0]}: ${br(pes[1], 1)} p.p. da receita acima do previsto.` : ' Os custos ficaram dentro do previsto em relação à receita.'}`;
    h += secao('Resultado da loja', p === 'per' ? `Período ${esc(D.per)}, fechado em ${dt(D.per_ate)}` : `Soma do P01 até o ${esc(D.per)}`, `<div class="seg" role="group" aria-label="Período">${[['per', `Período (${D.per})`], ['ytd', 'No ano (YTD)']].map(([k, n]) => `<button data-a="aba" data-i="${k}" aria-pressed="${k === p}">${esc(n)}</button>`).join('')}</div><p>${frase}</p><div class="card">${regua('Receita líquida (Net Sales)', ns, mi, 'receita')}${g('Custo da mercadoria (COGS), % da receita', 'Custos das Mercadorias Vendidas', 'custo')}${g('Custo de equipe (Labor), % da receita', 'Funcionários', 'custo')}${g('Margem EBITDAR', 'EBITDAR', 'resultado')}${legRegua}</div>
    <div class="card"><h3>Conta a conta, em R$</h3><div class="dre"><div class="ln h"><span>Toque na linha para ver detalhe</span><span>Realizado</span><span>Orçamento</span></div>${blocos}</div><p class="meta">A última coluna é a diferença para o orçamento. Verde é bom para a loja, vermelho pede atenção.</p></div>`);
    if (D.mg?.p?.length > 1) { const xs = D.mg.p.map(x => x[0]), v = D.mg.p.map(x => +x[1]), R = D.ref?.mg && Object.fromEntries(D.ref.mg), w = R && xs.map(x => ok(+R[x]) ? +R[x] : null); h += secao('Margem EBITDAR por período', '', `<div class="card">${graf('mg', xs, [...(w ? [{ v: w, c: 'l25' }] : []), { v, c: 'l26' }], v => br(v) + '%', i => `<b>${pct(v[i])} no ${xs[i]}</b>${w ? `<small class="neu">média das lojas comparáveis: ${pct(w[i])}</small>` : ''}`)}${w ? '<p class="leg"><span><i class="l"></i>Minha loja</span><span><i class="l a"></i>Lojas comparáveis</span></p>' : ''}${emTabela(tabela(['Período', 'Minha loja', ...(w ? ['Média'] : [])], xs.map((x, i) => [x, pct(v[i]), ...(w ? [pct(w[i])] : [])])))}</div>`) }
  }
  if (c) h += secao('Clientes (Traffic)', `No salão, de ${dt(D.bolt.de)} a ${dt(D.bolt.ate)}`, `<div class="card">${regua('Clientes', c, br, 'traffic')}${legRegua}${tabela(['Por tipo', 'Clientes', 'vs. 2025'], cat.map(([k, n]) => [n, br(M(k)[1]), cor(vs(M(k)[1], M(k)[0]), 'traffic')]))}</div>`);
  if (kg || pp) h += secao(D.pl ? 'Ticket médio e carne' : 'Carne', `Até ${dt(D.bolt.ate)}`, `<div class="tiles">${pp ? tile('Ticket médio (PPA)', rs2(pp[1]), dl(vs(pp[1], pp[2]), 'ppa', ORC), dl(vs(pp[1], pp[0]), 'ppa', A25)) : ''}${kg ? tile('Carne por cliente, kg', br(kg[1], 2), dl(vs(kg[1], kg[2]), 'custo_unitario', ORC)) : ''}${rk ? tile('Preço do kg da carne', rs2(rk[1]), dl(vs(rk[1], rk[2]), 'custo_unitario', ORC)) : ''}${rg ? tile('Custo da carne por cliente', rs2(rg[1]), dl(vs(rg[1], rg[2]), 'custo_unitario', ORC)) : ''}</div>`);
  const eq = [D.ret && tile('Permanência em 12 meses', pct(D.ret[0]), `<small class="${D.ret[0] >= 50 ? 'pos' : 'neg'}">meta de 50%</small>`), D.ret && tile('Saídas no ano', br(D.ret[1]), `<small class="neu">limite de ${br(D.ret[2])}</small>`), D.hc && tile('Pessoas na equipe', br(D.hc[1]), `<small class="neu">orçamento ${br(D.hc[2])}, em 2025 eram ${br(D.hc[0])}</small>`), ec && tile('Auditoria (Ecosure)', pct(ec[1]), `<small class="${ec[1] >= ec[2] ? 'pos' : 'neg'}">meta de ${br(ec[2])}%</small>`, ok(ec[3]) ? `<small class="neu">antes, ${pct(ec[3])}</small>` : '')].filter(Boolean);
  return h + (eq.length ? secao('Equipe e auditoria', 'Para acompanhar a permanência da equipe', `<div class="tiles">${eq.join('')}</div>`) : '');
}
function reservas() {
  const at = Object.fromEntries(D.res.m), r = MES.map((_, i) => at[`2026-${String(i + 1).padStart(2, '0')}`] ?? null), a = MES.map((_, i) => at[`2025-${String(i + 1).padStart(2, '0')}`] ?? null), real = r.map((v, i) => i === 11 ? null : v), z = D.res.dez;
  const ler = i => `<b>${ok(r[i]) ? br(r[i]) : 'Sem dado'}${i === 11 && ok(r[i]) ? ' previstas' : ''} em ${MES[i]}/2026</b><small class="neu">${ok(a[i]) ? `${br(a[i])} em ${MES[i]}/2025, ${sg(vs(r[i], a[i]))}` : 'sem 2025 para comparar'}</small>`;
  let h = secao('Reservas', 'Tagme, reservas atendidas da minha loja', `<div class="card">${z && ok(z[1]) ? `<div class="reg"><p><span>Dezembro, até ${dt(z[2])}</span><b>${br(z[1])}</b></p><p><small class="${tom('reservas', z[1] - z[0])}">${z[1] < z[0] ? '<i>▼</i>' : '<i>▲</i>'}${sg(vs(z[1], z[0]))} vs. 2025</small><small class="neu">${br(z[0])} nos mesmos dias</small></p></div>` : ''}${graf('res', MES, [{ v: a, c: 'l25' }, { v: real, v2: r, c: 'l26', fc: ok(r[11]) && ok(r[10]) ? 11 : 0 }], v => br(v), ler)}<p class="leg"><span><i class="l"></i>2026</span><span><i class="l a"></i>2025</span><span><i class="f"></i>Previsão, não realizado</span></p>${emTabela(tabela(['Mês', '2025', '2026', 'Diferença'], MES.map((m, i) => [m, ok(a[i]) ? br(a[i]) : '—', ok(r[i]) ? br(r[i]) + (i === 11 ? '*' : '') : '—', ok(a[i]) && ok(r[i]) ? sg(vs(r[i], a[i])) : '—'])) + '<p class="meta">* Previsão. Os pacotes de fim de ano ficam fora.</p>')}</div>`);
  const f = D.ifd.at(-1), X = D.ifx || {};
  if (f) h += secao('iFood', `Semana de ${dt(f[0])} a ${dt(f[1])}, a última completa que recebi`, `<div class="tiles">${tile('Pedidos', br(f[2]))}${tile('Atraso acima de 5 min', pct(f[4]))}${tile('Nota média', f[7] ? nota(f[8]) : 'Sem dado', `<small class="neu">${f[7] ? `${br(f[7])} avaliações` : 'ninguém avaliou na semana'}</small>`)}${tile('Cancelamentos', br(f[3]))}</div><div class="card">${X.dia?.length ? `<div class="reg"><h3>Quando mais cancelam</h3><p>${esc(X.dia[0][0])}${X.hora?.length ? `, e das ${esc(X.hora[0][0].replace(/(\d\d):00-(\d\d):00/, '$1h às $2h'))}` : ''}</p><small class="neu">soma das últimas ${D.ifd.length} semanas</small></div>` : ''}${X.mot?.length ? `<details><summary class="vt">Ver os motivos</summary><ul class="lis">${X.mot.map(m => `<li>${esc(m)}</li>`).join('')}</ul></details>` : ''}${emTabela(tabela(['Semana', 'Pedidos', 'Atraso', 'Nota'], D.ifd.map(x => [`${dt(x[0])} a ${dt(x[1])}`, br(x[2]), pct(x[4]), x[7] ? br(x[8], 1) : '—'])))}</div>`);
  else h += secao('iFood', `Sem dado de iFood para esta loja.${X.lojas ? ` Essa fonte cobre ${X.lojas} das 9 lojas.` : ''}`, '');
  return h;
}
function clientes() {
  const R = D.rev, v = R.map(x => x[1]), u = R.slice(-4), q = u.reduce((t, x) => t + x[2], 0), b = u.reduce((t, x) => t + (x[3] || 0), 0), mc = M('merchant_centric'), xs = R.map(x => 'W' + x[0]), r = leitura();
  let h = R.length ? secao('Avaliações', r.t ? `A nota ${r.t} nas últimas 4 semanas: ${br(r.a, 2)}, contra ${br(r.b, 2)} nas 4 anteriores.` : `Semanas ${xs[0]} a ${xs.at(-1)} de 2026`, `<div class="tiles">${mc ? tile('Nota média no ano', nota(mc[1]), `<small class="${mc[1] >= mc[2] ? 'pos' : 'neg'}">meta de ${br(mc[2], 2)}</small>`) : ''}${tile('Avaliações 1 a 3 ★', br(b), `<small class="neu">de ${br(q)} nas últimas 4 semanas, ${pct(100 * b / q)}</small>`)}</div><div class="card"><h3>Nota média por semana</h3>${graf('rev', xs, [{ v, c: 'l26' }], v => br(v, 1), i => `<b>${nota(v[i])}</b><small class="neu">${xs[i]}: ${br(R[i][2])} avaliações, ${br(R[i][3])} de 1 a 3 estrelas</small>`)}${emTabela(tabela(['Semana', 'Nota', 'Avaliações', '1 a 3 ★'], R.map(x => ['W' + x[0], br(x[1], 2), br(x[2]), br(x[3])])))}</div>`) : secao('Avaliações', 'Sem dado de avaliações para esta loja.', '');
  if (D.voz) h += secao('O que o cliente conta', 'Relatório de avaliações de 02/12', `<div class="card"><div class="reg"><h3>O que elogia</h3><p class="tx">${esc(D.voz.bom)}</p></div><div class="reg"><h3>O que incomoda</h3><p class="tx">${esc(D.voz.ruim)}</p></div></div><div class="card"><div class="reg"><h3>Ideias para avaliar</h3><small class="neu">Hipótese, não é resultado medido</small></div>${D.voz.faz.map(([k, x]) => `<div class="reg"><b>${esc(k)}</b><p class="tx">${esc(x)}</p></div>`).join('')}</div>`);
  return h;
}
const IC = { hoje: 'M4 12l8-8 8 8M6 10v10h12V10', loja: 'M5 20V10M12 20V4M19 20v-7', reservas: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', clientes: 'M12 4l2.5 5 5.5.8-4 3.9.9 5.5L12 16.600l-4.900 2.600.9-5.500-4-3.900 5.500-.8z' };
const TELAS = { hoje: ['Resumo', hoje], loja: ['Loja', loja], reservas: ['Reservas', reservas], clientes: ['Avaliações', clientes] };
function mostra(topo) {
  $('gate').hidden = true; $('app').hidden = false;
  $('marca').textContent = 'Minha loja'; $('ate').textContent = `Dados até ${[D.per_ate && `${D.per} (${dt(D.per_ate)})`, D.bolt?.ate && `semana W${D.bolt.w} (${dt(D.bolt.ate)})`].filter(Boolean).join(' e ')}`; $('loja').textContent = D.loja; $('eu').textContent = EU.nome.slice(0, 1).toUpperCase(); $('eu').setAttribute('aria-label', 'Seu acesso');
  $('faixa').hidden = !EU.teste; $('faixa').textContent = EU.teste ? 'Você está testando como gerente. É o que o gerente desta loja vê.' : '';
  $('nav').innerHTML = Object.entries(TELAS).map(([k, [n]]) => `<button data-a="tela" data-i="${k}"${k === tela ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[k]}"></path></svg>${n}</button>`).join('');
  $('main').innerHTML = TELAS[tela][1](); if (topo) { scrollTo(0, 0); $('loja').focus({ preventScroll: true }) }
}
function acesso() {
  const v = new Date(EU.vence);
  $('folha').innerHTML = `<div class="fl"><h2>${esc(EU.nome)}</h2><p class="lead">Você vê só os números de ${esc(D.loja)}.</p><p>${tg ? 'Este acesso vem do Telegram.' : guardou ? `Este celular fica conectado até ${v.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}. Não precisa de código até lá.` : 'Esta janela é anônima. O acesso termina quando você fechar.'}</p><p class="meta">Celular emprestado? Saia antes de devolver.</p><button class="b go" data-a="sair">Sair deste celular</button><button class="b" data-a="fecha">Fechar</button></div>`;
  $('folha').setAttribute('aria-label', 'Seu acesso'); $('folha').showModal();
}
function guia() {
  $('folha').innerHTML = '<div class="fl"><h2>Guia</h2><p class="lead">Reveja quando quiser. Nada do que você já fez muda.</p><button class="b" data-a="rever">Ver a abertura</button><button class="b" data-a="retour">Fazer o tour</button><button class="b" data-a="fecha">Fechar</button></div>';
  $('folha').setAttribute('aria-label', 'Guia'); $('folha').showModal();
}
const A = {
  guia,
  copia: async () => { const t = [...$('brf').children].map(p => p.textContent).join('\n'); try { await navigator.clipboard.writeText(t); $('bcopia').textContent = 'Copiado' } catch { const r = document.createRange(); r.selectNodeContents($('brf')); getSelection().removeAllRanges(); getSelection().addRange(r); $('bcopia').textContent = 'Selecionei o texto, agora copie' } setTimeout(() => { if ($('bcopia')) $('bcopia').textContent = 'Copiar resumo' }, 4000) },
  tela: i => { tela = i; mostra(1) }, momento: i => { momento = +i; const y = scrollY; mostra(); scrollTo(0, y); document.querySelector(`[data-a="momento"][data-i="${i}"]`)?.focus({ preventScroll: true }) },
  pedido: async (i, b) => { const [m, n] = i.split('-').map(Number); try { await navigator.clipboard.writeText(PEDE[m][1][n][0]); b.textContent = 'Copiado' } catch { getSelection().selectAllChildren(b.closest('li').querySelector('b')); b.textContent = 'Copie o texto' } setTimeout(() => { if (b.isConnected) b.textContent = 'Copiar' }, 2500) },
  chat: () => avisaTg('web_app_close'), rever: () => { $('folha').close(); abertura() }, retour: () => { $('folha').close(); tour() }, mais: () => { abertas = !abertas; mostra() }, aba: i => { aba = i; const y = scrollY; mostra(); scrollTo(0, y) },
  eu: acesso, fecha: () => $('folha').close(), recarrega: () => { T.abrindo(); linkNovo ? abrir(false) : carregar() },
  abrir: () => { T.abrindo(); abrir(true) },
  sair: async () => { $('folha').close(); await pede('sai'); try { sessionStorage.removeItem('tg') } catch { } T.fim() },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (b) return A[b.dataset.a](b.dataset.i, b);
  const p = e.target.closest('[data-p]'); if (p) ponto(p);
});
function ponto(p) { const s = p.closest('svg'), i = +p.dataset.p; lido[s.dataset.g] = i; $('ler-' + s.dataset.g).innerHTML = LER[s.dataset.g](i); const l = s.querySelector('.sel'), x = +p.getAttribute('x') + p.getAttribute('width') / 2; l.setAttribute('x1', x); l.setAttribute('x2', x) }
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-p]')) { e.preventDefault(); ponto(e.target) } });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'fcod') entrar() });
document.addEventListener('input', e => { if (e.target.id === 'cod' && e.target.value.replace(/\D/g, '').length === 6) entrar() });
inicio();
})();
