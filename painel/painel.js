// Painel de gestão. Este arquivo é público: nenhum número, nome, e-mail ou telefone pode entrar aqui.
// Os dados vêm das funções painel_* do banco, que conferem sessão e permissão em cada pedido.
(() => {
'use strict';
// Dentro da página de outro site, o painel não abre.
if (window.top !== window.self) { document.body.textContent = ''; return }
const URL_SB = 'https://rdlwlixpeblzgncelgbt.supabase.co', CHAVE_PUBLICA = 'sb_publishable_bluJWZgQQs9kngHpHAwMdg_9AQYdZFq';
const BUCKET = 'fdc-uploads', MAX = 50 * 1024 * 1024, PARADO = 15 * 60e3, AVISO = 14 * 60e3, DAY = 864e5;
const TYPES = { csv: 'text/csv', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', pdf: 'application/pdf', zip: 'application/zip', json: 'application/json', parquet: 'application/vnd.apache.parquet' };
const LIM = window.PAINEL_LIMITES;
// A sessão fica só nesta aba e some quando ela fecha. Os números ficam só na memória da página.
const sb = supabase.createClient(URL_SB, CHAVE_PUBLICA, { auth: { storage: sessionStorage, storageKey: 'painel-sessao', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });

const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => '&#' + c.charCodeAt(0) + ';');
const br = (n, d = 0) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const sg = (n, d = 1, u = '%') => { const t = br(Math.abs(n), d); return (+t.replace(/\./g, '').replace(',', '.') === 0 ? '' : n > 0 ? '+' : '−') + t + u };
const NA = '—', ok = n => n !== null && n !== undefined && Number.isFinite(n);
const rs = n => ok(n) ? (n < 0 ? '−' : '') + 'R$ ' + br(Math.abs(n), Math.abs(n) >= 1000 || n === 0 ? 0 : 2) : NA;
const mi = n => !ok(n) ? NA : Math.abs(n) >= 1e6 ? (n < 0 ? '−' : '') + 'R$ ' + br(Math.abs(n) / 1e6, 1) + ' mi' : Math.abs(n) >= 1000 ? (n < 0 ? '−' : '') + 'R$ ' + br(Math.abs(n) / 1e3) + ' mil' : rs(n);
const vs = (a, b) => ok(a) && ok(b) && b !== 0 ? 100 * (a / b - 1) : null, sum = (a, f = x => x) => a.reduce((t, x) => t + f(x), 0);
const pl = (n, a, b) => `${br(n)} ${n === 1 ? a : b}`, list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a.at(-1);
const day0 = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }, today = () => day0(Date.now());
const iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
const fromIso = s => { const [y, m, d] = s.split('-'); return new Date(y, m - 1, d).getTime() };
const dm = t => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const hm = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const rel = t => { const n = Math.round((day0(t) - today()) / DAY); return n === 0 ? 'hoje' : n === -1 ? 'ontem' : n === 1 ? 'amanhã' : n < 0 ? `há ${-n} dias` : dm(t) };
const who = e => e === D.eu ? 'você' : e;

// ---------- estado (só na memória) ----------
let D = null, V = null, ST = [], BR = null, byId = {}, uid = '', timer = 0, busy = false, IX = {};
let lastUse = Date.now(), lastCall = 0, warned = false;
const vazio = () => ({ off: [], calc: false, f: 'abertas', pf: 'todos', conf: '', src: '', q: '', fila: [], draft: null, p: { n: '', f: '', r: 'g', s: '', pl: false }, abre: {}, op: null, cols: false, ord: ['ns', 1], hz: '0', chat: [], pensa: '', todosAl: false, txt: '', ex: [], tela: '' });
let S = vazio();

function use(d, v) {
  D = d; V = v; ST = d.lojas; BR = d.brasil; byId = Object.fromEntries(ST.map(s => [s.id, s]));
  IX = {}; V.pl.l.forEach((l, i) => { if (l[3] === 0) IX[l[2]] = i });
  // A sugestão de Net Sales diz o que mais faltou: Traffic ou PPA.
  for (const s of ST) for (const x of s.sig) if (x[1] === 'Net Sales') x[5] = pesoTraffic(s) >= .5 ? 'O buraco é mais de Traffic que de PPA. Ataque os dias e horários mais fracos e confirme as reservas da semana.' : 'O buraco é mais de PPA que de Traffic. Trabalhe bebida, vinho e sobremesa na mesa.';
}
const pesoTraffic = s => vs(s.p[3], s.p[4]) / vs(s.p[0], s.p[1]);

// ---------- pedidos ao servidor ----------
const ERR = { texto_invalido: 'Escreva o que a loja deve fazer, em até 280 letras.', prazo_invalido: 'Escolha um prazo de hoje em diante.', loja_invalida: 'Escolha a loja.', nome_invalido: 'Escreva o nome.', fone_invalido: 'O celular precisa de DDD e 9 dígitos, começando por 9.', fone_repetido: 'Esse número já está na lista.', ultimo_manager: 'Este é o último Manager com acesso ao Brain, então não dá para suspender.', muitas_mudancas: 'Foram muitas mudanças seguidas. Espere alguns minutos.', ia_desligada: 'As respostas ainda estão desligadas.', ia_limite_pessoa: 'Você chegou ao limite de perguntas das últimas 24 horas.', ia_limite_total: 'O painel chegou ao limite de perguntas das últimas 24 horas.' };
async function negado(code, msg) {
  if (code === 'PT403') { show('g-no'); await fechar(); throw new Error('fim') }
  if (code === 'PT401' || code === 'PGRST301' || code === 'PGRST303' || code === '42501') { await sair(msg === 'sessao_vencida' ? 'Sua sessão venceu. Entre de novo.' : 'Entre de novo para continuar.'); throw new Error('fim') }
  throw new Error(ERR[msg] || 'Não deu certo agora. Tente de novo em instantes.');
}
async function rpc(fn, args) {
  lastCall = Date.now();
  const { data, error } = await sb.rpc(fn, args || {});
  if (!error) return data;
  await negado(error.code, error.message);
}
const ambos = () => Promise.all([rpc('painel_dados'), rpc('painel_visoes')]);
async function carregar() {
  try { use(...await ambos()) }
  catch (e) { if (e.message === 'fim') throw e; await new Promise(r => setTimeout(r, 1500)); use(...await ambos()) } // o banco pode demorar no primeiro pedido do dia
}
async function gravar(fn, args, msg, errId) {
  if (busy) return false; busy = true;
  try { await rpc(fn, args); await carregar(); if (msg) toast(msg); return true }
  catch (e) { if (e.message !== 'fim') { if (errId && $(errId)) $(errId).textContent = e.message; else toast(e.message) } return false }
  finally { busy = false }
}

// ---------- entrada e saída ----------
const PARTS = ['g-wait', 'g-email', 'g-code', 'g-no'];
function show(id) { $('app').hidden = true; $('gate').hidden = false; PARTS.forEach(p => { $(p).hidden = p !== id }) }
const gmsg = (t, bad) => { $('g-msg').textContent = t || ''; $('g-msg').className = 'msg' + (bad ? ' err' : '') };
async function fechar() {
  D = V = BR = null; ST = []; byId = {}; IX = {}; TB = {}; CH = {}; S = vazio(); uid = ''; clearTimeout(timer);
  for (const i of ['main', 'nav', 'filtros', 'ia', 'pop', 'tip', 'toast', 'who', 'ini', 'brand', 'bt-ia', 'extras']) $(i).textContent = '';
  for (const i of ['ia', 'pop', 'tip', 'toast', 'veu']) $(i).hidden = true;
  document.body.className = '';
  document.title = 'Painel de gestão'; $('code').value = '';
  try { await sb.auth.signOut({ scope: 'local' }) } catch { }
  try { sessionStorage.removeItem('painel-sessao') } catch { }
}
async function sair(msg) { show('g-email'); gmsg(msg); await fechar(); if (location.hash) history.replaceState(null, '', location.pathname) }
async function abrir() {
  show('g-wait'); gmsg('');
  const { data } = await sb.auth.getSession();
  if (!data.session) return show('g-email');
  uid = data.session.user.id;
  $('gate').hidden = true; $('app').hidden = false; $('filtros').textContent = ''; $('main').innerHTML = esqueleto();
  try { await carregar() } catch (e) { if (e.message !== 'fim') falhou(e.message); return }
  lastUse = Date.now(); warned = false;
  $('who').textContent = D.eu; $('ini').textContent = D.eu.slice(0, 1).toUpperCase(); $('brand').textContent = D.marca; document.title = D.marca;
  $('bt-ia').innerHTML = `<span>${esc(D.marca)} IA</span>${ico('ia')}`; $('bt-menu').innerHTML = ico('menu');
  route(); extras();
}
let mail = '', wait = 0, errs = 0;
async function pedir(e) {
  if (Date.now() < wait) return gmsg(`Espere ${Math.ceil((wait - Date.now()) / 1000)} segundos para pedir outro código.`, 1);
  $('send').disabled = $('again').disabled = true; gmsg('Enviando…');
  const { error } = await sb.auth.signInWithOtp({ email: e, options: { shouldCreateUser: true, emailRedirectTo: new URL('../', location.href).href } });
  $('send').disabled = $('again').disabled = false;
  if (error && error.status === 429) return gmsg('Muitos pedidos seguidos. Espere alguns minutos e tente de novo.', 1);
  if (error && (!error.status || error.status >= 500)) return gmsg('Não foi possível enviar agora. Tente de novo em alguns minutos.', 1);
  // A resposta é a mesma para e-mail liberado ou não, para a tela não revelar quem tem acesso.
  mail = e; errs = 0; wait = Date.now() + 60e3; $('to').textContent = e; show('g-code'); gmsg(''); $('code').value = ''; $('code').focus();
}
$('g-email').addEventListener('submit', e => { e.preventDefault(); const v = $('email').value.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return gmsg('Escreva o seu e-mail do trabalho.', 1); pedir(v) });
$('g-code').addEventListener('submit', async e => {
  e.preventDefault(); const token = $('code').value.replace(/\D/g, '');
  if (token.length < 6) return gmsg('Digite o código que chegou no e-mail.', 1);
  if (errs >= 5) return gmsg('Muitas tentativas. Peça outro código.', 1);
  $('enter').disabled = true; gmsg('Conferindo…');
  const { error } = await sb.auth.verifyOtp({ email: mail, token, type: 'email' });
  $('enter').disabled = false; $('code').value = '';
  if (error) { errs++; return gmsg(error.status === 429 ? 'Muitas tentativas. Espere alguns minutos.' : 'Código errado ou vencido. Confira ou peça outro.', 1) }
  abrir();
});
$('again').onclick = () => pedir(mail); $('other').onclick = () => { show('g-email'); gmsg(''); $('email').focus() }; $('leave').onclick = () => sair('');

// Sai sozinho depois de 15 minutos sem uso, também quando o celular volta do descanso.
function vigia() {
  if (!D) return; const n = Date.now() - lastUse;
  if (n >= PARADO) sair('Você ficou 15 minutos sem usar, então o painel fechou. Entre de novo.');
  else if (n >= AVISO && !warned) { warned = true; toast('O painel fecha em 1 minuto por falta de uso. Toque em qualquer lugar para continuar.') }
}
setInterval(vigia, 5000);
const usou = () => { if (!D || Date.now() - lastUse >= PARADO) return vigia(); lastUse = Date.now(); warned = false; if (Date.now() - lastCall > 10 * 60e3) rpc('painel_ativo').catch(() => { }) };
['pointerdown', 'keydown', 'scroll'].forEach(t => addEventListener(t, usou, { passive: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden) vigia() });
addEventListener('pageshow', e => { if (e.persisted) { if (D) vigia(); else abrir() } });

// ---------- contas ----------
const pc = (s, i) => 100 * s.p[i] / s.p[i < 9 ? i - 6 : i - 9]; // COGS (6 a 8) e Labor (9 a 11) sobre Net Sales do mesmo cenário
const pp = (s, i) => pc(s, i) - pc(s, i + 1);
const LV = { c: 'Crítica', a: 'Atenção', e: 'Estável' }, ROLE = { g: 'Gerente de loja', x: 'Manager' };
const sigs = s => s.sig.filter(x => x[1] !== 'Experiência' && !S.off.includes(x[1])).sort((a, b) => b[0] - a[0]);
const score = s => sum(sigs(s).slice(0, 3), x => x[0]) / 3, lvl = n => n >= LIM.nivel.critico ? 'c' : n >= LIM.nivel.atencao ? 'a' : 'e';
const rank = () => ST.map(s => ({ s, n: score(s) })).sort((a, b) => b.n - a.n).map(x => ({ ...x, l: lvl(x.n) }));
const sigT = x => x[3].replace(/^Agua/, 'Água').replace('Manutenção (Occup.)', 'Manutenção do imóvel').replace('das reviews', 'das avaliações').replace(/, Target de 50%/, `, meta de ${D.meta_ret}%`);
const sigE = x => x[4].replace(/ Dezembro projetado.*/, '').replace('Maior desvio: Carnes', 'Maior desvio: Meat');
const src = id => D.fontes.find(f => f.id === id), ate = id => { const f = src(id); return f && f.ate ? dm(fromIso(f.ate)) : 'data não informada' };
const age = f => f.ate ? Math.max(0, Math.round((today() - fromIso(f.ate)) / DAY)) : null, stale = f => f.ate && age(f) > f.lim;
const open = a => a.st === 'aberta', late = a => open(a) && fromIso(a.p) < today();
const updown = (v, a = 'acima', b = 'abaixo') => `${br(Math.abs(v), 1)}% ${v < 0 ? b : a}`;
const loc = s => /^(Barra|Rede)/.test(s) ? 'na ' + s : 'em ' + s;

// ---------- filtros, no endereço da página (só loja, período e comparação) ----------
const RES = () => [D.per, 'YTD'], ANO = () => V.tag.m.at(-1).slice(0, 4), AGG = ['brasil_total', 'comps', 'non_comps'];
let F = {};
const padrao = () => ({ v: 'visao', loja: 'brasil_total', p: D.per, w: V.rev.w.at(-1), m: V.tag.m.at(-2), cmp: 'ambos', un: 'rs', linha: null });
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], mn = m => MES[+m.slice(5) - 1] + '/' + m.slice(2, 4);
const nomeLoja = id => id === 'brasil_total' ? 'Brasil' : id === 'comps' ? 'BR Comps' : id === 'non_comps' ? 'BR Non Comps' : byId[id]?.n || id;
const isLoja = id => !!byId[id] && Object.hasOwn(byId, id), real = id => id === 'non_comps' ? V.nc : id, comps = () => ST.filter(s => s.id !== V.nc);
const escopo = () => F.loja === 'comps' ? comps() : isLoja(real(F.loja)) ? [byId[real(F.loja)]] : ST;
const perN = p => (p === 'YTD' ? 'YTD até ' : '') + D.per + '/' + ANO();
function lerUrl() {
  const [h, q] = location.hash.slice(1).replace(/^\//, '').split('?'), u = new URLSearchParams(q || ''), f = padrao(), old = h.match(/^loja-([a-z-]+)$/);
  if (Object.hasOwn(TABS, h)) f.v = h; else if (h === 'lojas' || h === 'rede') f.v = 'visao';
  const lj = old ? old[1].replace(/-/g, '_') : u.get('loja'); if (lj && (AGG.includes(lj) || isLoja(lj))) f.loja = lj;
  if (RES().includes(u.get('p'))) f.p = u.get('p');
  if (V.rev.w.includes(+u.get('w'))) f.w = +u.get('w');
  if (V.tag.m.includes(u.get('m')) && u.get('m') >= ANO()) f.m = u.get('m');
  if (['orc', 'ant', 'ambos'].includes(u.get('cmp'))) f.cmp = u.get('cmp');
  if (u.get('un') === 'pct') f.un = 'pct';
  const l = u.get('linha'); if (l !== null && /^\d{1,3}$/.test(l) && V.pl.l[+l]) f.linha = +l;
  return f;
}
function url(f) {
  const d = padrao(), u = new URLSearchParams();
  for (const k of ['loja', 'p', 'w', 'm', 'cmp', 'un', 'linha']) if (f[k] !== null && f[k] !== d[k]) u.set(k, f[k]);
  return '#/' + f.v + (u.size ? '?' + u : '');
}
function vai(x) { const f = { ...F, ...x }; if (x.v && x.v !== 'pl' && !('linha' in x)) f.linha = null; const h = url(f); fechaTudo(); if (location.hash === h) route(); else location.hash = h }
// O que cada tela aceita. O resto fica visível e desligado, com o motivo.
const ACEITA = { visao: ['p', 'cmp'], pl: ['p', 'cmp', 'un'], reservas: ['m'], reputacao: ['w'], equipe: [] };
function filtros() {
  const a = ACEITA[F.v]; if (!a) return '';
  const o = (v, t, s) => `<option value="${esc(v)}"${String(s) === String(v) ? ' selected' : ''}>${esc(t)}</option>`, sel = (id, lb, on, html, why) => `<label for="${id}"${on ? '' : ' class="dis"'}><span>${lb}</span><select id="${id}" ${on ? '' : `disabled aria-describedby="${id}-n"`}>${html}</select>${on ? '' : `<small id="${id}-n">${esc(why)}</small>`}</label>`;
  const per = a.includes('p') ? RES().map(p => o(p, perN(p), F.p)).join('') + '<option disabled>Semana: só em Reputação</option><option disabled>Mês: só em Reservas</option>'
    : a.includes('m') ? V.tag.m.filter(m => m >= ANO()).map(m => o(m, mn(m) + (m === V.tag.m.at(-1) ? ' (previsão)' : ''), F.m)).join('') + '<option disabled>Período fiscal: só em Visão e P&L</option>'
      : a.includes('w') ? V.rev.w.map(w => o(w, `Semana W${w}`, F.w)).reverse().join('') + '<option disabled>Período fiscal: só em Visão e P&L</option>' : o(D.per, perN(D.per), D.per);
  const cmpN = { ambos: 'Budget e 2025', orc: 'Budget', ant: '2025' }, atual = { visao: 'res', pl: 'res', reservas: 'tag', reputacao: 'rev', equipe: 'ret' }[F.v];
  const perT = a.includes('p') ? perN(F.p) : a.includes('m') ? mn(F.m) : a.includes('w') ? 'W' + F.w : perN(D.per);
  return `<button type="button" class="fsum" data-a="abreF" aria-expanded="${!!S.abre.f}"><span><b>${esc(nomeLoja(F.loja))}</b> · ${esc(perT)}${a.includes('cmp') ? ' · vs ' + cmpN[F.cmp] : ''}</span>${ico('filtro')}</button>
 <div class="fbody${S.abre.f ? ' on' : ''}"><div class="fh"><b>Filtros</b><button type="button" class="b" data-a="abreF">Pronto</button></div>
 ${sel('f-loja', 'Loja', 1, `<optgroup label="Rede">${o('brasil_total', 'Brasil (consolidado)', F.loja)}${o('comps', 'BR Comps', F.loja)}${o('non_comps', 'BR Non Comps (só ' + byId[V.nc].n + ')', F.loja)}</optgroup><optgroup label="Lojas">${ST.map(s => o(s.id, s.n, F.loja)).join('')}</optgroup>`)}
 ${sel('f-per', 'Período', a.length > 0, per, 'Esta tela só tem o último período')}
 ${sel('f-cmp', 'Comparar com', a.includes('cmp'), Object.entries(cmpN).map(([k, t]) => o(k, t, F.cmp)).join(''), F.v === 'equipe' ? 'Aqui vêm os dois juntos' : 'Aqui só há 2025 ou semanas')}
 ${sel('f-un', 'Valores', a.includes('un'), o('rs', 'R$', F.un) + o('pct', '% de Net Sales', F.un), 'Só no P&L')}</div>
 <p class="atual">Dados até <b>${esc(ate(atual))}</b>${stale(src(atual)) ? ' <span class="bdg warn">atrasado</span>' : ''}</p>`;
}

// ---------- P&L: linhas, valores e sentido ----------
const DN = { 'Receita Líquida': 'Net Sales', 'Custos das Mercadorias Vendidas': 'COGS', 'Funcionários': 'Labor', 'Guests (in + off)': 'Traffic', 'Agua': 'Água', 'Gas': 'Gás', 'Carvao': 'Carvão', 'Manutenção (Occup.)': 'Manutenção do imóvel', 'Seguro Saude': 'Seguro saúde', 'Bebidas Não Alcóolicas': 'Bebidas não alcoólicas' };
const linN = i => { const l = V.pl.l[i]; return l[0].startsWith('Custos') && l[2] === 'Carnes' ? 'Meat' : DN[l[2]] || l[2] };
// [Real 2025, Real 2026, Budget 2026]. BR Comps é a soma das 8 lojas; Traffic YTD não se soma, porque não fecha com o total.
function val(id, per, i) {
  if (id === 'comps') { if (i === IX['Guests (in + off)'] && per === 'YTD') return null; const a = comps().map(s => V.pl.v[per][s.id][i]); return a.every(Boolean) ? [0, 1, 2].map(k => sum(a, x => x[k])) : null }
  return V.pl.v[per]?.[real(id)]?.[i] || null;
}
const NS = () => IX['Receita Líquida'], GU = () => IX['Guests (in + off)'];
// Custo entra negativo no P&L. A diferença com sinal já diz se ajuda (positiva) ou atrapalha (negativa).
function cmpL(id, per, i, k, un = 'rs') {
  const v = val(id, per, i); if (!v || !ok(v[1]) || !ok(v[k])) return null;
  const a = v[1], b = v[k], custo = a < 0 || b < 0, n = val(id, per, NS());
  if (un === 'pct' && i !== GU()) { const d = 100 * (a / n[1] - b / n[k]); return { d: custo ? -d : d, bom: d, u: ' p.p.' } }
  return { d: b === 0 || a * b < 0 ? null : 100 * (Math.abs(a) / Math.abs(b) - 1), abs: custo ? b - a : a - b, bom: a - b, u: '%' };
}
const pctNS = (id, per, i, k = 1) => { const v = val(id, per, i), n = val(id, per, NS()); return v && n && ok(v[k]) && n[k] ? 100 * Math.abs(v[k]) / n[k] : null };

// ---------- peças ----------
const ICO = { mais: '<path d="M4 4h12v12H4zM7 13v-2M10 13V7M13 13V9"/>', visao: '<path d="M3 11l7-6 7 6v6H3z"/>', pl: '<path d="M3 17V9h3v8M8.500 17V4h3v13M14 17v-6h3v6"/>', reservas: '<path d="M3 5h14v12H3zM3 9h14M7 3v4M13 3v4"/>', reputacao: '<path d="M10 3l2.200 4.500 4.800.700-3.500 3.400.800 4.900-4.300-2.300-4.300 2.300.800-4.900L3 8.200l4.800-.700z"/>', equipe: '<circle cx="7.500" cy="7" r="2.700"/><path d="M2.500 17c0-3 2-5 5-5s5 2 5 5M13 5a2.500 2.500 0 010 5M14 12c2.200.300 3.500 2.200 3.500 5"/>', acoes: '<path d="M4 10l3.500 3.500L16 5"/>', uso: '<path d="M3 13l4-5 3 3 6-7"/>', acessos: '<circle cx="7" cy="10" r="3.500"/><path d="M10.500 10H18M15 10v3"/>', dados: '<path d="M10 14V4M6 8l4-4 4 4M3 14v3h14v-3"/>', ia: '<path d="M10 2l1.800 5.200L17 9l-5.200 1.800L10 16l-1.800-5.200L3 9l5.200-1.800z"/>', menu: '<path d="M3 5h14M3 10h14M3 15h14"/>', filtro: '<path d="M3 5h14M6 10h8M8.500 15h3"/>', x: '<path d="M5 5l10 10M15 5L5 15"/>', ok: '<path d="M4 10.500l4 4 8-9"/>' };
const ico = n => `<svg class="ic" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n]}</svg>`;
const btn = (a, i, x, c = '', more = '') => `<button type="button" class="b ${c}" data-a="${a}" data-i="${esc(i)}" ${more}>${esc(x)}</button>`;
const hero = (h, p, x = '') => `<div class="ph">${F.loja !== 'brasil_total' || F.linha !== null ? trilha() : ''}<h1>${esc(h)}</h1>${p ? `<p class="lead">${esc(p)}</p>` : ''}${x}</div>`;
const kpis = a => `<div class="kpis">${a.map(k => `<div class="kpi"><p class="ov">${esc(k[0])}</p><p class="kpi-value">${esc(k[1])}</p><p class="meta">${esc(k[2])}</p></div>`).join('')}</div>`;
const realT = x => `<p class="meta">${esc(x)}</p>`;
function trilha() {
  if (!ACEITA[F.v]) return '';
  const p = [btn('ir', JSON.stringify({ v: F.v, loja: 'brasil_total', linha: null }), 'Brasil', 'lnk')];
  if (F.loja !== 'brasil_total') p.push(F.linha !== null || F.v !== 'visao' ? btn('ir', JSON.stringify({ v: 'visao', loja: F.loja }), nomeLoja(F.loja), 'lnk') : esc(nomeLoja(F.loja)));
  if (F.v !== 'visao') p.push(F.linha !== null ? btn('ir', JSON.stringify({ linha: null }), VN[F.v], 'lnk') : VN[F.v]);
  if (F.v === 'pl' && F.linha !== null) p.push(...paisDe(F.linha).map(i => btn('ir', JSON.stringify({ linha: i }), linN(i), 'lnk')), esc(linN(F.linha)));
  return `<nav class="trilha" aria-label="Caminho">${p.join('<i aria-hidden="true">›</i>')}</nav>`;
}
const paisDe = i => { const l = V.pl.l[i], r = []; if (l[3] > 0) r.push(V.pl.l.findIndex(x => x[3] === 0 && x[0] === l[0])); if (l[3] > 1) r.push(V.pl.l.findIndex(x => x[3] === 1 && x[0] === l[0] && x[2] === l[1])); return r.filter(x => x >= 0) };
// Variação: sinal, seta e cor. A cor segue o negócio, não o sinal da conta.
function delta(d, u, bom, lb, small) {
  if (!ok(d)) return `<span class="d neu" data-t="Sem base para comparar">${NA}${lb ? ` <span>${lb}</span>` : ''}</span>`;
  const t = sg(d, 1, u), z = !/^[+−]/.test(t);
  return `<span class="d ${z ? 'neu' : bom > 0 ? 'pos' : 'neg'}"><i aria-hidden="true">${z ? '=' : d > 0 ? '▲' : '▼'}</i>${t}${lb ? ` <span>${lb}</span>` : ''}</span>`;
}
const doisD = f => (F.cmp !== 'ant' ? f(2, 'vs Budget') : '') + (F.cmp !== 'orc' ? f(0, 'vs ' + (ANO() - 1)) : '');
const bdg = (n, t) => `<span class="bdg ${{ c: 'crit', a: 'warn', e: 'ok', i: 'info' }[n]}">${{ c: '▲ ', a: '● ', e: '✓ ', i: '' }[n]}${esc(t)}</span>`;
const nivelDe = (v, l, inv) => !ok(v) ? null : inv ? (v >= l.critico ? 'c' : v >= l.atencao ? 'a' : 'e') : v <= l.critico ? 'c' : v <= l.atencao ? 'a' : 'e';
const ST_N = { c: 'Crítico', a: 'Atenção', e: 'Dentro do esperado' };
const info = k => `<button type="button" class="inf" data-a="info" data-i="${esc(k)}" aria-label="Sobre este número">i</button>`;
const fc = '<span class="bdg info">Forecast</span>';

// ---------- tabelas: a fonte de "ver em tabela" ----------
let TB = {}, CH = {};
const tx = c => c && typeof c === 'object' ? c.t : c, vl = c => c && typeof c === 'object' ? c.v : c;
function tabHtml(id, cap) { const t = TB[id]; return `<div class="scroll" tabindex="0" role="region" aria-label="${esc(cap || t.n)}"><table><thead><tr>${t.c.map((c, i) => `<th scope="col"${i ? '' : ' class="name"'}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${t.r.map(r => `<tr>${r.map((c, i) => i ? `<td>${esc(tx(c) ?? NA)}</td>` : `<th scope="row" class="name">${esc(tx(c))}</th>`).join('')}</tr>`).join('')}</tbody></table></div>` }
const num = (v, d = 0, u = '') => ok(v) ? { t: br(v, d) + u, v } : { t: NA, v: null };
const pct = (v, d = 1) => num(v, d, '%');
function menu(id, perg) { return `<details class="mn"><summary aria-label="Mais opções">⋯</summary><div>${perg ? btn('ia', perg, 'Perguntar sobre isso') : ''}${TB[id] ? btn('tv', id, S.abre['t-' + id] ? 'Ver em gráfico' : 'Ver em tabela') : ''}</div></details>` }
function fig(id, h, body, o = {}) {
  if (o.t) TB[id] = { n: h, c: o.t[0], r: o.t[1], e: o.e || nomeLoja(F.loja) };
  const tv = S.abre['t-' + id] && TB[id] && !o.so;
  return `<section class="card ${o.c || ''}" id="x-${id}"><div class="ch-h"><div><h2>${esc(h)}</h2>${o.s ? `<p class="meta">${o.s}</p>` : ''}</div>${o.i ? info(o.i) : ''}${o.m === false ? '' : menu(id, o.p)}</div>${tv ? tabHtml(id) : body}${o.f ? `<p class="meta nt">${o.f}</p>` : ''}</section>`;
}
const vazioT = (t, a = '') => `<div class="vz"><p>${esc(t)}</p>${a}</div>`;

// ---------- gráficos ----------
const tt = s => `data-t="${esc(s)}" tabindex="0"`;
// Barras horizontais divergentes, já ordenadas por quem chama. r: {n, id, v, k, bom, t}
function dbar(rows, fmt) {
  const x = rows.filter(r => ok(r.v)), mx = Math.max(0, ...x.map(r => r.v)), mnn = Math.min(0, ...x.map(r => r.v)), w = mx - mnn || 1, z = -mnn / w * 100;
  return `<div class="bars">${rows.map(r => `<div class="bar${r.id && r.id === real(F.loja) ? ' sel' : ''}"><span>${r.a ? `<button type="button" class="lnk" data-a="ir" data-i="${esc(JSON.stringify(r.a))}">${esc(r.n)}</button>` : esc(r.n)}<small>${esc(r.k || '')}</small></span><div class="ax" style="--z:${z}%" ${tt(r.t || `${r.n}: ${ok(r.v) ? fmt(r.v) : 'sem dado'}`)}>${ok(r.v) ? `<i class="${(r.bom ?? r.v) < 0 ? 'dn' : 'up'}" style="left:${r.v < 0 ? z + r.v / w * 100 : z}%;width:${Math.max(.4, Math.abs(r.v) / w * 100)}%"></i>` : ''}</div><em>${ok(r.v) ? esc(fmt(r.v)) : NA}</em></div>`).join('')}</div>`;
}
// Barras simples, com linha de referência opcional
function hbar(rows, o = {}) {
  const m = o.max || Math.max(...rows.map(r => Math.max(r.v || 0, r.v2 || 0))) || 1;
  return `<div class="bars${o.c ? ' ' + o.c : ''}">${rows.map(r => `<div class="bar${r.id && r.id === real(F.loja) ? ' sel' : ''}"><span>${esc(r.n)}<small>${esc(r.k || '')}</small></span><div class="ax pl0" ${tt(r.t || `${r.n}: ${o.f(r.v)}`)}>${ok(r.v2) ? `<i class="s2" style="width:${r.v2 / m * 100}%"></i>` : ''}<i class="${r.c || ''}${ok(r.v2) ? ' s1' : ''}" style="width:${(r.v || 0) / m * 100}%"></i>${o.ref ? `<u style="left:${o.ref / m * 100}%"></u>` : ''}</div><em>${ok(r.v) ? esc(o.f(r.v)) : NA}</em></div>`).join('')}</div>`;
}
const graf = (id, h, f) => { CH[id] = f; return `<div class="gr" data-g="${id}" style="min-height:${h}px"></div>` };
function pinta() { document.querySelectorAll('[data-g]').forEach(e => { const w = Math.floor(e.clientWidth); if (w > 60 && CH[e.dataset.g]) e.innerHTML = CH[e.dataset.g](w) }) }
// Linhas. se: [{n, v:[...], c:classe, hi:destaque, pt:[índices pontilhados]}]. Falta de dado é lacuna.
function linhas(w, h, xs, se, o) {
  const all = se.flatMap(s => s.v.filter(ok)); let lo = o.lo ?? Math.min(...all), hi = o.hi ?? Math.max(...all); if (o.lo === undefined) { const p = (hi - lo) * .12 || 1; lo -= p; hi += p }
  const L = o.l || 44, R = o.r ?? 104, T = 14, B = 26, X = i => L + (w - L - R) * (xs.length < 2 ? .5 : i / (xs.length - 1)), Y = v => T + (h - T - B) * (1 - (v - lo) / (hi - lo || 1));
  const path = (v, de = 0, a = v.length) => { let d = '', pen = 0; for (let i = de; i < a; i++) { if (!ok(v[i])) { pen = 0; continue } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v[i]).toFixed(1); pen = 1 } return d };
  const tk = [0, .5, 1].map(k => lo + (hi - lo) * k), cada = Math.ceil(xs.length / Math.max(3, Math.floor((w - L - R) / 46)));
  let g = tk.map(t => `<line class="gd" x1="${L}" x2="${w - R}" y1="${Y(t)}" y2="${Y(t)}"/><text class="at" x="${L - 7}" y="${Y(t) + 4}" text-anchor="end">${esc(o.fy(t))}</text>`).join('') + xs.map((x, i) => i % cada === 0 || i === xs.length - 1 && (xs.length - 1) % cada > cada / 2 ? `<text class="at" x="${X(i)}" y="${h - 7}" text-anchor="middle">${esc(x)}</text>` : '').join('');
  if (ok(o.ref)) g += `<line class="rf" x1="${L}" x2="${w - R}" y1="${Y(o.ref)}" y2="${Y(o.ref)}"/>`;
  const ord = [...se].sort((a, b) => (a.hi ? 1 : 0) - (b.hi ? 1 : 0)); let ends = [];
  for (const s of ord) {
    const n = s.v.length, f = s.pt ?? n; g += `<path class="ln ${s.c || ''}${s.hi ? ' hi' : ''}" d="${path(s.v, 0, f)}"/>`; if (f < n) g += `<path class="ln pt ${s.c || ''}${s.hi ? ' hi' : ''}" d="${path(s.v, f - 1)}"/>`;
    s.v.forEach((v, i) => { if (ok(v) && (s.hi && (i === n - 1 || i >= f) || !ok(s.v[i - 1]) && !ok(s.v[i + 1]))) g += `<circle class="dt ${s.c || ''}${s.hi ? ' hi' : ''}" cx="${X(i)}" cy="${Y(v)}" r="4"/>` });
    if (s.lb) { let k = n - 1; while (k > 0 && !ok(s.v[k])) k--; ends.push({ y: Y(s.v[k]), x: X(k) + 9, t: s.lb, hi: s.hi }) }
  }
  ends.sort((a, b) => a.y - b.y); ends.forEach((e, i) => { if (i && e.y - ends[i - 1].y < 14) e.y = ends[i - 1].y + 14 }); g += ends.map(e => `<text class="lb${e.hi ? ' hi' : ''}" x="${e.x}" y="${e.y + 4}">${esc(e.t)}</text>`).join('');
  const bw = xs.length > 1 ? (w - L - R) / (xs.length - 1) : w; g += xs.map((x, i) => `<rect class="hv" x="${X(i) - bw / 2}" y="${T}" width="${bw}" height="${h - T - B}" ${tt(o.tip(i))}/>`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(o.al)}">${g}</svg>`;
}
function colunas(w, h, xs, v, o) {
  const m = Math.max(...v.filter(ok), 1), L = o.l ?? 44, R = o.r ?? 104, T = 18, B = 24, st = (w - L - R) / (xs.length - 1 || 1), bw = Math.min(26, st * .6), cada = Math.ceil(xs.length / Math.max(3, Math.floor((w - L - R) / 40)));
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(o.al)}"><line class="gd" x1="${L - bw}" x2="${w - R + bw}" y1="${h - B}" y2="${h - B}"/>${v.map((x, i) => { const y = ok(x) ? (h - T - B) * x / m : 0, X = L + st * i; return `<rect class="cl${o.sel === i ? ' hi' : ''}" x="${X - bw / 2}" y="${h - B - y}" width="${bw}" height="${y}" rx="2" ${tt(o.tip(i))}/>${i % cada === 0 || o.sel === i ? `<text class="at" x="${X}" y="${h - 7}" text-anchor="middle">${esc(xs[i])}</text>` : ''}${ok(x) && (o.sel === i || xs.length < 8 || x === m) ? `<text class="lb" x="${X}" y="${h - B - y - 5}" text-anchor="middle">${esc(o.f(x))}</text>` : ''}` }).join('')}</svg>`;
}
const spark = (v, k) => { const lo = Math.min(...v), hi = Math.max(...v), P = v.map((x, i) => `${(i / (v.length - 1) * 96 + 2).toFixed(1)} ${(26 - (x - lo) / (hi - lo || 1) * 22).toFixed(1)}`); return `<svg class="sp" viewBox="0 0 100 30" width="100" height="30" role="img" aria-label="${esc(k)}"><path d="M${P.join('L')}"/><circle cx="${P.at(-1).split(' ')[0]}" cy="${P.at(-1).split(' ')[1]}" r="2.500"/></svg>` };
// Sem série por período, o cartão mostra os três cenários lado a lado
const tres = v => { const m = Math.max(...v.map(Math.abs)) || 1; return `<span class="tr3" role="img" aria-label="Real 2026, Budget e 2025 lado a lado">${[[1, 'sa'], [2, 'sb'], [0, 'sc']].map(([k, c]) => `<i class="${c}" style="width:${Math.abs(v[k]) / m * 100}%"></i>`).join('')}</span>` };
const LEG3 = '<p class="leg"><span><i class="sa"></i>Real 2026</span><span><i class="sb"></i>Budget</span><span><i class="sc"></i>Real 2025</span></p>';
const esqueleto = () => `<div class="ph" role="status" aria-label="Carregando os dados"><div class="sk" style="width:38%;height:30px"></div></div><div class="card"><div class="sk" style="width:92%"></div><div class="sk" style="width:80%"></div><div class="sk" style="width:86%"></div></div><div class="kpis">${'<div class="kpi"><div class="sk" style="width:60%"></div><div class="sk" style="height:32px;width:75%"></div><div class="sk"></div></div>'.repeat(6)}</div><div class="card">${'<div class="sk"></div>'.repeat(7)}</div>`;
function falhou(m) { $('main').innerHTML = `<div class="card vz" role="alert"><h2>Os dados não abriram</h2><p>${esc(m)}</p><div class="acts">${btn('denovo', '', 'Tentar novamente', 'go')}${btn('out', '', 'Sair')}</div></div>` }
function toast(x) { clearTimeout(timer); $('toast').hidden = false; $('toast').innerHTML = `<span>${esc(x)}</span>`; timer = setTimeout(() => { $('toast').hidden = true }, 8000) }

const VN = { visao: 'Visão Executiva', pl: 'P&L e Margem', reservas: 'Reservas, Funil e Marketing', reputacao: 'Reputação e iFood', equipe: 'Equipe e Operação' };
const IR = (o, t, c = 'lnk') => btn('ir', JSON.stringify(o), t, c);

// ---------- Visão Executiva ----------
const KP = () => [['ns', 'Net Sales', NS()], ['g', 'Traffic', GU()], ['gp', 'Lucro Bruto', IX['Lucro Bruto']], ['mkt', 'Marketing', IX.Marketing], ['re', 'Restaurant EBITDA', IX['Restaurant EBITDA']], ['er', 'EBITDAR Margin', IX.EBITDAR]];
function statusKpi(k, i) {
  const c = cmpL(F.loja, F.p, i, 2, k === 'ns' || k === 'g' ? 'rs' : 'pct'); if (!c || !ok(c.d)) return null;
  return k === 'ns' || k === 'g' ? nivelDe(c.d, LIM.volume) : k === 'mkt' ? nivelDe(c.d, LIM.marketing, 1) : nivelDe(c.d, LIM.margem);
}
function cartoes() {
  return `<div class="kpis six">${KP().map(([k, n, i]) => {
    const v = val(F.loja, F.p, i), r = k !== 'ns' && k !== 'g', un = r ? 'pct' : 'rs', st = statusKpi(k, i), e = V.eb[F.loja === 'non_comps' ? 'non_comps' : F.loja];
    const big = !v ? NA : k === 'g' ? br(v[1]) : r ? br(pctNS(F.loja, F.p, i), 1) + '%' : mi(v[1]), cheio = !v ? 'Sem dado para este período ou recorte' : k === 'g' ? br(v[1]) + ' guests' : rs(Math.abs(v[1]));
    TB['k-' + k] = { n: n + ' ' + perN(F.p), e: nomeLoja(F.loja), c: ['Cenário', r ? 'R$' : k === 'g' ? 'guests' : 'R$', ...(r ? ['% de Net Sales'] : [])], r: [['Real ' + ANO(), 1], ['Budget', 2], ['Real ' + (ANO() - 1), 0]].map(([t, q]) => [t, num(v && Math.abs(v[q])), ...(r ? [pct(pctNS(F.loja, F.p, i, q))] : [])]) };
    return `<article class="kpi"><div class="kh"><p class="ov">${esc(n)} · ${esc(F.p === 'YTD' ? 'YTD' : F.p)}</p>${info(k)}${menu('k-' + k, n)}</div>
 <button type="button" class="kv" data-a="ir" data-i="${esc(JSON.stringify({ v: 'pl', linha: i }))}" aria-label="${esc(`${n}: ${cheio}. Abrir por loja`)}"><span class="kpi-value" data-t="${esc(cheio)}">${esc(big)}</span></button>
 <p class="meta">${r ? (v ? esc(mi(Math.abs(v[1]))) + (k === 'mkt' ? ', % de Net Sales' : ' de margem') : '') : k === 'g' ? 'guests, in + off' : 'receita líquida'}</p>
 <p class="ds">${doisD((q, l) => { const c = cmpL(F.loja, F.p, i, q, un); return delta(c && c.d, c ? c.u : '%', c ? c.bom : 0, l) })}</p>
 <div class="kf">${k === 'er' && e ? spark(e.p, `EBITDAR Margin de P01 a ${D.per}, BOLT`) : v ? tres(v) : ''}${st ? bdg(st, ST_N[st]) : ''}</div></article>`;
  }).join('')}</div>${LEG3.replace('</p>', `<span class="meta">Linha em EBITDAR Margin: P01 a ${D.per}</span></p>`)}`;
}
function semanas4(ids, fim, n = 4) { // soma de n semanas até "fim"
  let q = 0, lo = 0, nt = 0; const a = V.rev.w; for (const id of ids) a.forEach((w, i) => { const x = V.rev.v[id]?.[i]; if (w <= fim && w > fim - n && x) { q += x[1]; lo += x[2]; nt += x[0] * x[1] } });
  return q ? { n: q, lo, p: 100 * lo / q, nota: nt / q } : null;
}
function briefing() {
  const id = F.loja, p = F.p, L = [], ns = val(id, p, NS()), c = cmpL(id, p, NS(), 2), a = cmpL(id, p, NS(), 0), g = cmpL(id, p, GU(), 2), fonte = `P&L ${perN(p)}`;
  if (ns) L.push([`Net Sales do ${p} ficou <b>${updown(c.d)}</b> do Budget e ${updown(a.d)} de ${ANO() - 1}${g && c.d < 0 && ok(g.d) ? `. ${g.d / c.d >= .5 ? 'Pesou mais o Traffic' : 'Pesou mais o PPA'}: o Traffic ficou ${updown(g.d)}` : ''}.`, fonte, { v: 'pl', linha: NS() }]);
  if (!isLoja(real(id))) {
    const f = escopo().map(s => ({ s, d: val(s.id, p, NS()) })).map(x => ({ s: x.s, d: x.d[1] - x.d[2] })), neg = f.filter(x => x.d < 0).sort((x, y) => x.d - y.d), t = sum(neg, x => x.d);
    if (neg.length > 3) L.push([`<b>${esc(list(neg.slice(0, 3).map(x => x.s.n)))}</b> somam ${br(100 * sum(neg.slice(0, 3), x => x.d) / t)}% do que faltou nas ${neg.length} lojas abaixo do Budget.`, fonte, { v: 'pl', linha: NS() }]);
  }
  const m = cmpL(id, p, IX.EBITDAR, 2, 'pct'); if (m) L.push([`EBITDAR Margin em <b>${br(pctNS(id, p, IX.EBITDAR), 1)}%</b>, ${/^[+−]/.test(sg(m.d)) ? `${br(Math.abs(m.d), 1)} p.p. ${m.d < 0 ? 'abaixo' : 'acima'} do Budget` : 'igual ao Budget'}.`, fonte, { v: 'pl', linha: IX.EBITDAR }]);
  if (isLoja(real(id))) { const d = pioresLinhas(real(id), p)[0]; if (d) L.push([`O maior estouro de custo é <b>${esc(linN(d.i))}</b>: ${rs(d.x)} acima do Budget.`, fonte, { v: 'pl', linha: d.i }]) }
  const ids = escopo().map(s => s.id), f = V.rev.w.at(-1), x = semanas4(ids, f), y = semanas4(ids, f - 4);
  if (x && y) { const w = escopo().map(s => ({ s, q: semanas4([s.id], f) })).filter(z => z.q).sort((q, z) => z.q.p - q.q.p)[0]; L.push([`Avaliações de 1 a 3 estrelas: <b>${br(x.p, 1)}%</b> nas últimas 4 semanas, contra ${br(y.p, 1)}% nas 4 anteriores${ids.length > 1 ? `. ${esc(w.s.n)} tem a maior parte, ${br(w.q.p, 1)}%` : ''}.`, `Avaliações, W${f - 3} a W${f}`, { v: 'reputacao' }]) }
  const da = sum(escopo(), s => s.dez[0]), db = sum(escopo(), s => s.dez[2]); L.push([`Reservas de dezembro até ${esc(ids.length > 1 ? ate('tag') : escopo()[0].dez[1])}: <b>${br(da)}</b> contra ${br(db)} nos mesmos dias de ${ANO() - 1}.`, 'Tagme, sem pacotes', { v: 'reservas', m: V.tag.m.at(-1) }]);
  return `<section class="card brief"><div class="ch-h"><div><h2>Briefing ${isLoja(id) ? 'da loja' : 'da rede'}</h2><p class="meta">Montado direto dos números, sem IA</p></div>${info('brief')}${btn('denovo', '', 'Atualizar briefing')}</div><ul>${L.slice(0, 5).map(l => `<li><p>${l[0]}</p><p class="meta">${esc(l[1])} · ${IR(l[2], 'Ver de onde vem')}</p></li>`).join('')}</ul></section>`;
}
function pioresLinhas(id, p) { return V.pl.l.map((l, i) => ({ l, i, v: val(id, p, i) })).filter(x => x.v && (x.l[3] === 2 || x.l[3] === 1 && !V.pl.l.some(z => z[3] === 2 && z[1] === x.l[2])) && x.v[2] < 0 && !/^\(-\)/.test(x.l[2])).map(x => ({ i: x.i, x: x.v[2] - x.v[1] })).filter(x => x.x > 0).sort((a, b) => b.x - a.x) }

const chv = (t, s, a) => `${t}:${s}:${a}`, adiado = k => !!V.adiados[k];
const IRA = { Reservas: { v: 'reservas' }, 'Avaliações': { v: 'reputacao' }, iFood: { v: 'reputacao' }, 'Retenção': { v: 'equipe' }, 'Experiência': { v: 'reputacao' } };
function destino(s, x) {
  if (IRA[x[1]]) return { ...IRA[x[1]], loja: s.id };
  const li = x[1] === 'Despesas' ? V.pl.l.findIndex(l => l[3] === 2 && x[3].startsWith(l[2])) : x[1] === 'Labor' ? IX['Funcionários'] : x[1] === 'COGS' ? IX['Custos das Mercadorias Vendidas'] : NS();
  return { v: 'pl', loja: s.id, p: D.per, linha: li < 0 ? null : li };
}
function alertaLi(a) {
  const { s, x, i } = a, n = x[1] === 'Experiência' ? 'i' : lvl(x[0]), k = chv('sig', s.id, x[1]);
  return `<li class="al ${n}"><div><p>${bdg(n === 'e' ? 'i' : n, { c: 'Crítico', a: 'Atenção', e: 'Info', i: 'Info' }[n])} <b>${esc(s.n)}</b> · ${esc(x[1] === 'Experiência' ? 'Avaliações' : x[1])}</p><h3>${esc(sigT(x))}</h3><p>${esc(sigE(x))}</p><p class="cau"><b>O que fazer:</b> ${esc(x[5])}</p><p class="meta">${esc(x[6].replace(/ \(dezembro.*/, ''))}${x[1] === 'Experiência' ? ' · hipótese, fora da nota' : ` · nota ${Math.round(x[0])}`}</p></div>
 <div class="al-b">${IR(destino(s, x), 'Ver detalhe', 'go2')}<details class="mn"><summary aria-label="Mais opções do alerta">⋯</summary><div>${btn('direct', s.id + '|' + i, 'Criar ação para a loja')}${btn('ia', `${s.n}: ${sigT(x)}`, 'Perguntar sobre isso')}${LIM.adiar.map(d => btn('adia', k + '|' + d, `Esconder por ${d} dias`)).join('')}</div></details></div></li>`;
}
function alertas() {
  const um = isLoja(real(F.loja)), all = escopo().flatMap(s => { const c = s.sig.map((x, i) => ({ s, x, i })).filter(a => !S.off.includes(a.x[1]) && !adiado(chv('sig', s.id, a.x[1]))).sort((a, b) => (a.x[1] === 'Experiência') - (b.x[1] === 'Experiência') || b.x[0] - a.x[0]); return um ? c : c.filter(a => a.x[1] !== 'Experiência').slice(0, 1) }).sort((a, b) => um ? 0 : b.x[0] - a.x[0]);
  const top = all.filter(a => a.x[1] !== 'Experiência' && a.x[0] >= LIM.nivel.atencao).slice(0, LIM.alertas), rest = all.filter(a => !top.includes(a)), esc0 = Object.keys(V.adiados).filter(k => k.startsWith('sig:') && escopo().some(s => k.split(':')[1] === s.id));
  return `<section class="card"><div class="ch-h"><div><h2>Precisa de atenção</h2><p class="meta">${um ? 'Os temas que mais pesam na loja' : 'Um alerta por loja, os de maior nota'}</p></div>${info('al')}</div>
 ${top.length ? `<ul class="als">${top.map(alertaLi).join('')}</ul>` : `<div class="vz okz">${ico('ok')}<p><b>Tudo dentro do esperado.</b> Nenhum tema passou do limiar de atenção.</p></div>`}
 ${rest.length ? `<details class="mais" data-k="al" ${S.abre.al ? 'open' : ''}><summary>Ver todos (${all.length})</summary><ul class="als">${rest.map(alertaLi).join('')}</ul></details>` : ''}
 ${esc0.length ? `<details class="mais" data-k="esc" ${S.abre.esc ? 'open' : ''}><summary>Escondidos por você (${esc0.length})</summary><ul class="list">${esc0.map(k => { const [, s, a] = k.split(':'); return `<li class="split"><p>${esc(byId[s].n)}, ${esc(a)} <span class="meta">até ${dm(fromIso(V.adiados[k]))}</span></p>${btn('adia', k + '|0', 'Trazer de volta')}</li>` }).join('')}</ul></details>` : ''}</section>`;
}
function queue() {
  const q = [], r = rank().filter(x => x.l === 'c' && !D.acoes.some(a => a.s === x.s.id && open(a)));
  if (r.length) q.push(['c', `${list(r.map(x => x.s.n))}: ${r.length > 1 ? 'críticas' : 'crítica'} e sem ação aberta`, 'Registrar ação', 'direct', r[0].s.id + '|0']);
  const lt = D.acoes.filter(late); if (lt.length) q.push(['a', `${list([...new Set(lt.map(a => byId[a.s].n))])}: ação passou do prazo`, 'Ver a ação', 'filter', 'abertas']);
  const st = D.fontes.filter(stale); if (st.length) q.push(['a', `${list(st.map(s => s.n))}: ${st.length > 1 ? 'dados atrasados' : 'dado atrasado'}`, 'Subir arquivo', 'tab', 'dados']);
  const no = ST.filter(s => !D.pessoas.some(p => p.on && p.r === 'g' && p.s === s.id)); if (no.length) q.push(['a', no.length === ST.length ? 'Nenhuma loja tem gerente liberado no Brain' : no.length > 3 ? `${no.length} lojas sem gerente liberado no Brain` : `Sem gerente liberado no Brain: ${list(no.map(s => s.n))}`, 'Ver acessos', 'tab', 'acessos']);
  return q.length ? `<section class="card fina"><details class="mais so" data-k="pend" ${S.abre.pend ? 'open' : ''}><summary>${pl(q.length, 'pendência de gestão espera', 'pendências de gestão esperam')} uma decisão</summary><ul class="list">${q.map(x => `<li class="split"><p><i class="dot ${x[0]}"></i>${esc(x[1])}</p>${btn(x[3], x[4], x[2])}</li>`).join('')}</ul></details></section>` : '';
}
const COLS = () => {
  const f = V.rev.w.at(-1), m = i => s => cmpL(s, F.p, i, 2, 'pct');
  return [['st', 'Status', s => isLoja(s) ? score(byId[s]) : null], ['ns', 'Net Sales', s => val(s, F.p, NS())?.[1]], ['nb', 'vs Budget', s => cmpL(s, F.p, NS(), 2)], ['ny', 'vs 2025', s => cmpL(s, F.p, NS(), 0)], ['tb', 'Traffic vs Budget', s => cmpL(s, F.p, GU(), 2)], ['cg', 'COGS vs Budget', m(IX['Custos das Mercadorias Vendidas'])], ['lb', 'Labor vs Budget', m(IX['Funcionários'])], ['em', 'EBITDAR Margin', s => pctNS(s, F.p, IX.EBITDAR)], ['ed', 'EBITDAR vs Budget', m(IX.EBITDAR)],
    ['dz', 'Reservas dez vs 2025', s => { const z = isLoja(s) ? [byId[s]] : ST, v = vs(sum(z, x => x.dez[0]), sum(z, x => x.dez[2])); return { d: v, bom: v, u: '%' } }], ['nt', 'Nota, 4 semanas', s => semanas4(isLoja(s) ? [s] : ST.map(x => x.id), f)?.nota], ['lo', '1 a 3 estrelas', s => semanas4(isLoja(s) ? [s] : ST.map(x => x.id), f)?.p], ['rt', 'Retenção 12m', s => V.ret[s] ? 100 * V.ret[s][0] : null]];
};
const nv = { nb: LIM.volume, ny: null, tb: LIM.volume, dz: LIM.reservas, ed: LIM.margem };
function celula(k, x) {
  if (x === null || x === undefined) return NA;
  if (k === 'ns') return `<span data-t="${esc(rs(x))}">${mi(x)}</span>`; if (k === 'em') return br(x, 1) + '%'; if (k === 'nt') return br(x, 2);
  if (k === 'st') { const l = lvl(x); return bdg(l, LV[l]) }
  if (k === 'lo') { const l = nivelDe(x, LIM.notas, 1); return `<span class="${l === 'e' ? '' : 'tneg'}">${l === 'e' ? '' : '▲ '}${br(x, 1)}%</span>` }
  if (k === 'rt') return `<span class="${x < D.meta_ret ? 'tneg' : ''}">${x < D.meta_ret ? '▼ ' : ''}${br(x, 1)}%</span>`;
  return delta(x.d, x.u, x.bom);
}
const fundo = (k, x) => x && (k === 'st' ? lvl(x) === 'c' : k === 'cg' ? nivelDe(x.d, LIM.cogs, 1) === 'c' : k === 'lb' ? nivelDe(x.d, LIM.labor, 1) === 'c' : k === 'lo' ? nivelDe(x, LIM.notas, 1) === 'c' : k === 'rt' ? x - D.meta_ret <= LIM.retencao.critico : nv[k] && nivelDe(x.d, nv[k]) === 'c');
function nove() {
  const C = COLS().filter(c => F.cmp === 'ambos' || c[0] !== (F.cmp === 'orc' ? 'ny' : 'nb')), vo = x => x && typeof x === 'object' ? x.d : x, ord = S.ord, oc = C.find(c => c[0] === ord[0]) || C[0];
  // Padrão: maior desvio desfavorável de Net Sales primeiro
  const k0 = S.ord[2] ? oc : ['', '', s => cmpL(s, F.p, NS(), F.cmp === 'ant' ? 0 : 2)], dir = S.ord[2] ? ord[1] : 1;
  const ls = escopo().map(s => s.id).sort((a, b) => dir * ((vo(k0[2](a)) ?? 1e9) - (vo(k0[2](b)) ?? 1e9)));
  const row = s => C.map(c => [c[0], c[2](s)]);
  TB.nove = { n: 'Comparativo das lojas ' + perN(F.p), e: nomeLoja(F.loja), c: ['Loja', ...C.map(c => c[1] + (['cg', 'lb', 'ed'].includes(c[0]) ? ' (p.p.)' : ['nb', 'ny', 'tb', 'dz', 'em', 'lo', 'rt'].includes(c[0]) ? ' (%)' : ''))], r: ['brasil_total', ...ls].map(s => [nomeLoja(s), ...row(s).map(([, x]) => ({ t: '', v: ok(vo(x)) ? Math.round(vo(x) * 100) / 100 : null }))]) };
  const nome = s => `${IR({ loja: s }, nomeLoja(s))}${s === V.nc ? ' <span class="bdg info">non-comp</span>' : ''}`;
  return `<section class="card"><div class="ch-h"><div><h2>${ls.length === 9 ? 'As 9 lojas' : `As ${ls.length} lojas`} lado a lado</h2><p class="meta">${esc(perN(F.p))}. ${S.ord[2] ? `Ordem: ${esc(oc[1])}` : 'Primeiro, quem mais ficou abaixo em Net Sales'}. Toque na loja para abrir.</p></div>${info('crit')}<details class="mn"><summary aria-label="Mais opções">⋯</summary><div>${btn('ia', 'Comparação entre as lojas', 'Perguntar sobre isso')}</div></details></div>
 <div class="scroll only-d" tabindex="0" role="region" aria-label="Tabela das lojas"><table class="t9"><thead><tr><th scope="col" class="name">Loja</th>${C.map(c => `<th scope="col" aria-sort="${S.ord[2] && c[0] === ord[0] ? ord[1] > 0 ? 'ascending' : 'descending' : 'none'}"><button type="button" data-a="ord" data-i="${c[0]}">${esc(c[1])}${S.ord[2] && c[0] === ord[0] ? ord[1] > 0 ? ' ▲' : ' ▼' : ''}</button></th>`).join('')}</tr></thead><tbody>${F.loja === 'brasil_total' ? `<tr class="ref"><th scope="row" class="name">Brasil</th>${row('brasil_total').map(([k, x]) => `<td>${celula(k, x)}</td>`).join('')}</tr>` : ''}${ls.map(s => `<tr><th scope="row" class="name">${nome(s)}</th>${row(s).map(([k, x]) => `<td class="${fundo(k, x) ? 'cr' : ''}">${celula(k, x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
 <ul class="cards9 only-m">${ls.map(s => { const r = Object.fromEntries(row(s)); return `<li><div class="c9h">${nome(s)}${celula('st', r.st)}</div><dl><div><dt>Net Sales</dt><dd>${celula('ns', r.ns)}</dd></div><div><dt>${r.nb ? 'vs Budget' : 'vs 2025'}</dt><dd>${celula('nb', r.nb || r.ny)}</dd></div><div><dt>EBITDAR Margin</dt><dd>${celula('em', r.em)}</dd></div><div><dt>1 a 3 estrelas</dt><dd>${celula('lo', r.lo)}</dd></div></dl></li>` }).join('')}</ul>
 <p class="meta nt">COGS, Labor e EBITDAR vs Budget em p.p. de Net Sales. Fundo suave marca o que passou do limiar crítico. Reservas de dezembro até ${ate('tag')}, avaliações até ${ate('rev')}.</p>
 <details class="mais" data-k="calc" id="calc" ${S.abre.calc ? 'open' : ''}><summary>Como a conta do status é feita, e como discordar dela</summary><div><p>O Brain dá uma nota a cada problema para montar as três prioridades do gerente. O status é a média das três maiores notas da loja. Se só há um ou dois problemas, os que faltam contam zero. <b>Crítica</b> a partir de ${LIM.nivel.critico}, <b>atenção</b> de ${LIM.nivel.atencao} a ${LIM.nivel.critico - 1}. Os cortes são hipótese, a validar com a operação. Desmarque um tema para ver a ordem sem ele, só na sua tela.</p>
 <div class="calc">${D.conta.map((t, i) => `<label for="t${i}"><input type="checkbox" id="t${i}" data-t0="${esc(t[0])}" ${S.off.includes(t[0]) ? '' : 'checked'}><span>${esc(t[0])}<small>${esc(t[1])}</small></span></label>`).join('')}</div></div></details></section>`;
}
const HZ = ['0 a 30 dias', '31 a 90 dias', '3 a 12 meses'], HD = [30, 90, 270];
const jaTem = a => D.acoes.some(x => x.s === a[0] && x.x === a[3].slice(0, 280) && x.st !== 'cancelada');
function acaoLi(a, det) {
  const i = V.acoes.indexOf(a), k = chv('voc', a[0], 'h' + a[1]);
  return `<li class="ac"><div><p><b>${esc(byId[a[0]].n)}</b> · ${HZ[a[1]]} <span class="bdg info">hipótese</span></p><p>${esc(a[2])}</p><p class="cau"><b>Ação:</b> ${esc(a[3])}</p><p class="meta">KPI proposto: ${esc(a[4])}</p>${det ? `<details class="mais"><summary>Pontos fortes e fricções</summary><p><b>Pontos fortes:</b> ${esc(a[5])}</p><p><b>Fricções:</b> ${esc(a[6])}</p></details>` : ''}</div>
 ${jaTem(a) ? `<p class="meta">${ico('ok')} Já registrada em Ações</p>` : adiado(k) ? `<div class="acts"><span class="meta">Dispensada até ${dm(fromIso(V.adiados[k]))}</span>${btn('adia', k + '|0', 'Trazer de volta')}</div>` : `<div class="acts">${btn('aprova', i, 'Aprovar', 'go2')}${btn('ajusta', i, 'Ajustar')}${btn('adia', k + '|90', 'Dispensar')}</div>`}</li>`;
}
function sugeridas(det) {
  const um = isLoja(real(F.loja)), r = rank().map(x => x.s.id), all = V.acoes.filter(a => escopo().some(s => s.id === a[0]) && a[1] === +S.hz).sort((a, b) => r.indexOf(a[0]) - r.indexOf(b[0])), viva = all.filter(a => !adiado(chv('voc', a[0], 'h' + a[1])) || det), ls = det || um ? viva : viva.slice(0, 3);
  return `<section class="card" id="sug"><div class="ch-h"><div><h2>Ações sugeridas ${um ? '' : 'por loja'}</h2><p class="meta">Saem das avaliações. São hipóteses, não resultado medido. Aprovar registra em Ações; nada é enviado à loja.</p></div></div><div class="acts" role="group" aria-label="Horizonte">${HZ.map((h, i) => btn('hz', i, h, 'chp', `aria-pressed="${S.hz === String(i)}"`)).join('')}</div>
 <ul class="acl">${ls.map(a => acaoLi(a, det)).join('') || '<li>Nada neste horizonte.</li>'}</ul>${!det && !um && viva.length > 3 ? IR({ v: 'reputacao' }, `Ver as ${viva.length} lojas`) : ''}</section>`;
}
function daLoja() {
  const s = byId[real(F.loja)], b = s.b, h = vs(s.dez[0], s.dez[2]), gm = D.pessoas.filter(p => p.r === 'g' && p.on && p.s === s.id), u = D.uso.lojas[s.id], ac = D.acoes.filter(x => x.s === s.id);
  const li = [['Traffic PTD', br(b.clientes[0]), `Budget ${br(b.clientes[1])}, ${sg(vs(b.clientes[0], b.clientes[1]))}`, b.clientes[0] < b.clientes[1] * .97], ['PPA PTD', 'R$ ' + br(b.ticket_medio[0], 2), `Budget R$ ${br(b.ticket_medio[1], 2)}, ${sg(vs(b.ticket_medio[0], b.ticket_medio[1]))}`, b.ticket_medio[0] < b.ticket_medio[1] * .97], ['Meat, R$/kg', 'R$ ' + br(b.carne_custo_kg[0], 2), 'Budget R$ ' + br(b.carne_custo_kg[1], 2), vs(...b.carne_custo_kg) > 2], ['Merchant Centric YTD', br(b.merchant_centric[0], 2), 'Target ' + br(b.merchant_centric[1], 2), b.merchant_centric[0] < b.merchant_centric[1]], ['Ecosure', br(b.ecosure[0], 1) + '%', 'Target ' + br(b.ecosure[1]) + '%', b.ecosure[0] < b.ecosure[1]], ['Retenção em 12 meses', br(s.ret[0], 1) + '%', `${s.ret[1]} saídas, teto do ano ${s.ret[2]}`, s.ret[0] < D.meta_ret], ['Reservas de dezembro', br(s.dez[0]), `${sg(h)} vs 2025, até ${s.dez[1]}`, h < -5]];
  return `<div class="g2"><section class="card"><div class="ch-h"><div><h2>Indicadores da loja</h2><p class="meta">BOLT até ${ate('bolt')}, In Dining</p></div>${info('bolt')}</div><ul class="list">${li.map(x => `<li class="split"><p>${esc(x[0])}<br><span class="meta">${esc(x[2])}</span></p><b class="num ${x[3] ? 'tneg' : ''}">${x[3] ? '<span class="sr">fora do esperado: </span>! ' : ''}${esc(x[1])}</b></li>`).join('')}</ul></section>
 <section class="card"><div class="ch-h"><h2>Uso do Brain e ações</h2></div><p>${gm.length ? `Gerente liberado: ${esc(list(gm.map(p => p.n)))}. Usos em 7 dias: ${br(sum(u || []))}.` : 'Nenhum gerente desta loja está liberado no Brain.'}</p><ul class="list">${ac.map(actRow).join('') || '<li>Nenhuma ação registrada para esta loja.</li>'}</ul><div class="acts">${btn('direct', s.id + '|0', 'Registrar ação')}</div></section></div>`;
}
function visao() {
  const um = isLoja(real(F.loja));
  const tr = ST.map(s => ({ n: s.n, id: s.id, v: vs(s.b.clientes[0], s.b.clientes[1]), k: `${br(s.b.clientes[0])} guests` })).filter(x => escopo().some(s => s.id === x.id)).sort((a, b) => b.v - a.v);
  return hero(um ? nomeLoja(F.loja) : 'Visão Executiva', um ? `${byId[real(F.loja)].c}. Status: ${LV[lvl(score(byId[real(F.loja)]))].toLowerCase()}, nota ${Math.round(score(byId[real(F.loja)]))} de 100.` : `${nomeLoja(F.loja)}, ${perN(F.p)}, fechado em ${ate('res')}.`) +
    `<div class="vz-o">${briefing()}<div class="o-k">${cartoes()}</div><div class="o-a">${alertas()}</div></div>${um ? '' : queue() + nove()}${sugeridas()}${um ? daLoja() : fig('ptd', 'Traffic PTD vs Budget', dbar(tr, sg), { s: `BOLT, In Dining, até ${ate('bolt')}`, i: 'bolt', p: 'Traffic PTD por loja', t: [['Loja', 'Traffic PTD', 'vs Budget'], tr.map(x => [x.n, num(byId[x.id].b.clientes[0]), pct(x.v)])] })}`;
}
// ---------- P&L e Margem ----------
function cascata() {
  const id = F.loja, p = F.p, g = (i, k) => { const v = val(id, p, i); return v ? v[k] : null }, un = F.un === 'pct', re = IX['Restaurant EBITDA'], er = IX.EBITDAR;
  const passos = [NS(), IX['Custos das Mercadorias Vendidas'], IX['Funcionários'], IX['Outras despesas'], IX.Marketing, re, 'v', er];
  const calc = k => { let c = 0; const n = g(NS(), k); return passos.map(i => { const v = i === 'v' ? g(er, k) - g(re, k) : g(i, k), tot = i === NS() || i === re || i === er, de = tot ? 0 : c; c = tot ? v : c + v; return { v, de, ate: c, tot, n } }) };
  if (!val(id, p, NS())) return vazioT('Sem P&L para este recorte.');
  const a = calc(1), b = calc(2), y = calc(0), fm = (v, n) => un ? br(100 * v / n, 1) + '%' : mi(v), q = x => un ? 100 / x.n : 1, m = Math.max(a[0].v * q(a[0]), b[0].v * q(b[0]));
  const nm = passos.map(i => i === 'v' ? 'Volta do aluguel' : linN(i));
  TB.wf = { n: 'De Net Sales a EBITDAR ' + perN(p), e: nomeLoja(id), c: ['Etapa', 'Real ' + ANO(), 'Budget', 'Real ' + (ANO() - 1)], r: nm.map((n, i) => [n, num(Math.abs(a[i].v)), num(Math.abs(b[i].v)), num(Math.abs(y[i].v))]) };
  return `<div class="wf">${a.map((x, i) => { const s = q(x), l = Math.min(x.de, x.ate) * s / m * 100, w = Math.abs(x.v) * s / m * 100, bx = b[i].ate * q(b[i]) / m * 100; return `<div class="wr"><span>${nm[i]}</span><div class="ax pl0" ${tt(`${nm[i]}: ${fm(Math.abs(x.v), x.n)} contra ${fm(Math.abs(b[i].v), b[i].n)} no Budget`)}><i class="${x.tot ? 'to' : x.v < 0 ? 'me' : 'ma'}" style="left:${l}%;width:${Math.max(w, .4)}%"></i><u style="left:${bx}%"></u></div><em>${x.v < 0 ? '−' : ''}${esc(fm(Math.abs(x.v), x.n))}</em></div>` }).join('')}</div><p class="leg"><span><i class="sa"></i>Resultado</span><span><i class="sc"></i>Custo</span><span><i class="sb fino"></i>Budget no mesmo ponto</span></p>`;
}
function tabelaPL() {
  const id = F.loja, p = F.p, un = F.un, op = S.op || (S.op = new Set(F.linha !== null ? paisDe(F.linha) : [])), L = V.pl.l, pai = i => paisDe(i), ga = id !== 'brasil_total';
  if (F.linha !== null) pai(F.linha).forEach(i => op.add(i));
  const filho = i => L[i][3] === 0 ? L.some(z => z[3] === 1 && z[0] === L[i][0]) : L[i][3] === 1 && L.some(z => z[3] === 2 && z[0] === L[i][0] && z[1] === L[i][2]);
  const tem = i => { const v = val(id, p, i); return v && v.some(x => x) }, vis = i => tem(i) && pai(i).every(x => op.has(x)) || L[i][3] === 0 && !(ga && !val(id, p, i) && L[i][0] !== L[GU()][0]);
  const f = (i, k) => { const v = val(id, p, i); if (!v || !ok(v[k])) return NA; return un === 'pct' && i !== GU() ? br(pctNS(id, p, i, k), 1) + '%' : `<span data-t="${esc(rs(Math.abs(v[k])))}">${br(Math.abs(v[k]))}</span>` };
  const dr = (i, k) => { const c = cmpL(id, p, i, k); return c && ok(c.abs) ? `<span class="${c.bom > 0 ? 'tpos' : c.bom < 0 ? 'tneg' : ''}">${c.abs > 0 ? '+' : c.abs < 0 ? '−' : ''}${br(Math.abs(c.abs))}</span>` : NA };
  const dp = (i, k) => { const c = cmpL(id, p, i, k, un); return c ? delta(c.d, c.u, c.bom) : NA };
  const mostraB = F.cmp !== 'ant', mostraY = F.cmp !== 'orc', x2 = un === 'rs', H = ['Linha', 'Real ' + ANO(), ...(mostraB ? ['Budget', ...(x2 ? ['Δ Budget, R$'] : []), x2 ? 'Δ Budget, %' : 'Δ Budget, p.p.'] : []), ...(mostraY ? ['Real ' + (ANO() - 1), ...(x2 ? ['Δ 2025, R$'] : []), x2 ? 'Δ 2025, %' : 'Δ 2025, p.p.'] : []), ...(x2 ? ['% de Net Sales'] : [])].map(h => h.replace('2025', ANO() - 1));
  const sec = ['Budget', 'Δ Budget, R$', 'Δ ' + (ANO() - 1) + ', R$', 'Real ' + (ANO() - 1), '% de Net Sales'];
  const mar = ['Lucro Bruto', 'Restaurant EBITDA', 'EBITDAR', 'EBITDA'].map(n => IX[n]);
  const T = L.map((l, i) => i).filter(i => tem(i)); TB.pl = { n: 'P&L completo ' + perN(p), e: nomeLoja(id), c: ['Linha', 'Nível', 'Real ' + (ANO() - 1), 'Real ' + ANO(), 'Budget', 'Δ Budget (%)', 'Δ ' + (ANO() - 1) + ' (%)', '% de Net Sales'], r: T.map(i => { const v = val(id, p, i), r = k => { const c = cmpL(id, p, i, k); return num(c && c.d, 1) }; return [linN(i), num(L[i][3]), num(Math.abs(v[0])), num(Math.abs(v[1])), num(Math.abs(v[2])), r(2), r(0), i === GU() ? NA : num(pctNS(id, p, i), 1)] }) };
  return `<div class="scroll ${S.cols ? 'todas' : ''}" tabindex="0" role="region" aria-label="Tabela do P&L"><table class="tpl"><thead><tr>${H.map((h, i) => `<th scope="col" class="${i ? '' : 'name'}${sec.includes(h) ? ' sec' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${L.map((l, i) => i).filter(vis).map(i => {
    const lv = L[i][3], a = op.has(i), kid = filho(i), cel = [f(i, 1), ...(mostraB ? [f(i, 2), ...(x2 ? [dr(i, 2)] : []), dp(i, 2)] : []), ...(mostraY ? [f(i, 0), ...(x2 ? [dr(i, 0)] : []), dp(i, 0)] : []), ...(x2 ? [i === GU() ? NA : ok(pctNS(id, p, i)) ? br(pctNS(id, p, i), 1) + '%' : NA] : [])];
    return `<tr class="n${lv}${mar.includes(i) ? ' mar' : ''}${F.linha === i ? ' sel' : ''}"><th scope="row" class="name"><span class="ln-n">${kid ? `<button type="button" class="ab" data-a="abre" data-i="${i}" aria-expanded="${a}" aria-label="${a ? 'Fechar' : 'Abrir'} ${esc(linN(i))}">${a ? '−' : '+'}</button>` : '<i class="ab"></i>'}${i < IX['Gerais e Administrativas'] ? IR({ linha: i }, linN(i)) : esc(linN(i))}</span></th>${cel.map((c, j) => `<td class="${sec.includes(H[j + 1]) ? 'sec' : ''}">${c}</td>`).join('')}</tr>`;
  }).join('')}</tbody></table></div>`;
}
function desvio() {
  const i = F.linha ?? NS(), k = F.cmp === 'ant' ? 0 : 2, var_ = i === GU() || F.un === 'pct' && i === NS(), un = var_ ? 'rs' : F.un, r = ST.filter(s => F.loja !== 'comps' || s.id !== V.nc).map(s => { const c = cmpL(s.id, F.p, i, k, un), v = val(s.id, F.p, i); return { n: s.n, id: s.id, v: c ? var_ || un === 'pct' ? c.d : c.abs : null, bom: c ? c.bom : 0, c, x: v, k: !v ? '' : i === GU() ? br(v[1]) + ' guests' : un === 'pct' ? br(pctNS(s.id, F.p, i), 1) + '%' : mi(Math.abs(v[1])), a: { loja: s.id } } }).sort((a, b) => (a.bom ?? 0) - (b.bom ?? 0));
  const fm = var_ ? sg : un === 'pct' ? v => sg(v, 1, ' p.p.') : v => (v > 0 ? '+' : v < 0 ? '−' : '') + mi(Math.abs(v)), ref = k === 2 ? 'Budget' : ANO() - 1;
  const rows = r.map(x => ({ ...x, t: x.c ? `${x.n}: ${sg(x.c.d, 1, x.c.u)} vs ${ref}${ok(x.c.abs) && i !== GU() ? ', ' + rs(Math.abs(x.c.abs)) + (x.c.abs < 0 ? ' a menos' : ' a mais') : ''}` : x.n + ': sem dado' }));
  return fig('desvio', `${linN(i)}: desvio vs ${ref} por loja`, dbar(rows, fm), { s: `${esc(perN(F.p))}, do pior para o melhor. Verde ajuda o resultado, bordô atrapalha.`, i: 'rank', p: linN(i) + ' por loja', t: [['Loja', 'Real ' + ANO(), String(ref), 'Diferença', 'Diferença (%)'], rows.map(x => [x.n, num(x.x && Math.abs(x.x[1])), num(x.x && Math.abs(x.x[k])), num(x.x && Math.abs(x.x[1]) - Math.abs(x.x[k])), pct(cmpL(x.id, F.p, i, k)?.d)])] });
}
function margens() {
  const xs = V.eb.brasil_total.p.map((_, i) => 'P' + String(i + 1).padStart(2, '0')), alvo = F.loja, um = isLoja(real(alvo)), hi = um ? real(alvo) : alvo === 'comps' ? 'comps' : 'brasil_total', z = xs.length - 1;
  const o = ST.filter(s => s.id !== hi && (alvo !== 'comps' || s.id !== V.nc)).map(s => ({ n: s.n, v: V.eb[s.id].p.map(x => 100 * x) })).sort((a, b) => b.v[z] - a.v[z]);
  const se = [...o.map((s, i) => ({ ...s, c: 'cinza', lb: !um && (i === 0 || i === o.length - 1) ? s.n : '' })), ...(um ? [{ n: 'Brasil', v: V.eb.brasil_total.p.map(x => 100 * x), c: 'bz', lb: 'Brasil' }] : []), { n: nomeLoja(hi), v: V.eb[hi].p.map(x => 100 * x), hi: 1, lb: nomeLoja(hi) }];
  const all = [...se].reverse();
  return fig('mg', 'EBITDAR Margin por período', graf('mg', 270, w => linhas(w, 270, xs, se, { r: w < 500 ? 84 : 104, fy: v => br(v) + '%', al: 'EBITDAR Margin por período fiscal de ' + ANO(), tip: i => xs[i] + ': ' + all.filter(s => ok(s.v[i])).sort((a, b) => (b.hi ? 1 : 0) - (a.hi ? 1 : 0) || b.v[i] - a.v[i]).slice(0, 11).map(s => `${s.n} ${br(s.v[i], 1)}%`).join(' · ') })), { s: `BOLT, P01 a ${esc(D.per)}. ${esc(nomeLoja(hi))} em destaque, as outras em cinza. O eixo não começa em zero.`, i: 'er', p: 'EBITDAR Margin por período', t: [['Loja', ...xs, 'YTD', 'YTD Budget', 'YTD ' + (ANO() - 1)], ['brasil_total', 'comps', ...ST.map(s => s.id)].map(s => [nomeLoja(s), ...V.eb[s].p.map(x => pct(100 * x)), pct(100 * V.eb[s].y), pct(100 * V.eb[s].b), pct(100 * V.eb[s].a)])] });
}
function plv() {
  const n = nomeLoja(F.loja), l = F.linha;
  return hero('P&L e Margem EBITDAR', `${n}, ${perN(F.p)}.${l !== null ? ` Linha aberta: ${linN(l)}.` : ' Toque em uma linha para ver a conta por loja.'}`) +
    `<section class="card" id="x-pl"><div class="ch-h"><div><h2>P&L ${F.un === 'pct' ? 'em % de Net Sales' : 'em R$'}</h2><p class="meta">Custos em valor absoluto. A cor diz se ajuda ou atrapalha o resultado.</p></div>${info('ns')}<details class="mn"><summary aria-label="Mais opções">⋯</summary><div>${btn('ia', 'P&L de ' + n, 'Perguntar sobre isso')}${btn('tudo', '', 'Abrir todas as linhas')}${btn('nada', '', 'Fechar todas')}</div></details></div><button type="button" class="b only-m" data-a="cols" aria-pressed="${S.cols}">${S.cols ? 'Mostrar menos colunas' : 'Mostrar todas as colunas'}</button>${tabelaPL()}<p class="meta nt">P&L fechado em ${ate('res')}.${F.loja === 'comps' ? ' BR Comps é a soma das 8 lojas; Traffic YTD não se soma.' : F.loja === 'brasil_total' ? '' : ' Gerais e Administrativas só existem no Brasil.'}</p></section>
 <div class="g2">${desvio()}${fig('wf', 'De Net Sales a EBITDAR', cascata(), { s: `Real ${ANO()}, ${esc(perN(F.p))}`, i: 'wf', p: 'Composição do EBITDAR', f: `Budget: traço dourado.` })}</div>${margens()}`;
}

// ---------- Reservas, Funil e Marketing ----------
const tagV = (id, i) => id === 'comps' ? sum(comps(), s => V.tag.v[s.id][i] || 0) : V.tag.v[real(id)][i] ?? null;
const LMID = { digital_investment: 'Investimento digital', impressions: 'Impressões', clicks: 'Cliques', cpc: 'CPC', site_sessions: 'Sessões do site', tagme_reservations: 'Reservas no Tagme', site_reservations: 'Reservas pelo site', digital_cpa: 'CPA digital', investment: 'Investimento', ads_manager_conversions: 'Conversões, gerenciador', ads_manager_cost_per_conversion: 'Custo por conversão, gerenciador', ga4_last_click_conversions: 'Conversões, GA4', ga4_last_click_cost_per_conversion: 'Custo por conversão, GA4', store_visits: 'Visitas à loja', cost_per_store_visit: 'Custo por visita' };
const RUIM = ['cpc', 'digital_cpa'];
function reservas() {
  const M = V.tag.m, i = M.indexOf(F.m), id = F.loja, a = tagV(id, i), b = tagV(id, i - 12), dz = i === 23, m0 = M.slice(12).map(mn), v26 = M.slice(12).map((_, k) => tagV(id, k + 12)), v25 = M.slice(0, 12).map((_, k) => tagV(id, k)), acA = sum(v26.slice(0, i - 11), x => x || 0), acB = sum(v25.slice(0, i - 11), x => x || 0), y0 = ANO() - 1;
  const E = escopo(), dA = sum(E, s => s.dez[0]), dB = sum(E, s => s.dez[2]), fi = V.funil.filter(f => f[0] <= F.m).at(-1), et = ['Sessões do site', 'Página da unidade', 'Início de reserva', 'Reserva concluída'], pt = fi[4] / fi[1] * 100, fA = V.funil.find(f => f[0] === fi[0]), fP = V.funil[V.funil.indexOf(fA) - 1];
  const K = [['Reservas em ' + mn(F.m), br(a), delta(vs(a, b), '%', vs(a, b), 'vs ' + mn(M[i - 12])), dz ? fc : '', dz ? 'tag' : 'tag'], [`Janeiro a ${mn(F.m)}`, br(acA), delta(vs(acA, acB), '%', vs(acA, acB), `vs ${y0}`), dz ? fc : '', 'tag'], ['Dezembro real até agora', br(dA), delta(vs(dA, dB), '%', vs(dA, dB), 'vs mesmos dias de ' + y0), '', 'tag'], ['Conversão do site em ' + mn(fi[0]), br(pt, 2) + '%', fP ? delta(pt - fP[4] / fP[1] * 100, ' p.p.', pt - fP[4] / fP[1] * 100, 'vs ' + mn(fP[0])) : '', '<span class="bdg info">nível rede</span>', 'fun']];
  const lj = (id === 'comps' ? comps() : ST).map(s => ({ n: s.n, id: s.id, v: vs(tagV(s.id, i), tagV(s.id, i - 12)), k: `${br(tagV(s.id, i))} contra ${ok(tagV(s.id, i - 12)) ? br(tagV(s.id, i - 12)) : NA}`, a: { loja: s.id } })).sort((x, y) => (x.v ?? 0) - (y.v ?? 0));
  const cut = ST.filter(s => s.dez[1] !== ST.map(x => x.dez[1]).sort().at(-1)), mk = V.mkt, tm = [sum(mk, x => x[1]), sum(mk, x => x[2])], ge = V.midia.filter(x => x[0] === 'geral'), per = [...new Set(V.midia.filter(x => x[0] === 'meta').map(x => x[2]))];
  const un = x => x[3] === 'BRL' ? (x[4] < 1000 ? 'R$ ' + br(x[4], 2) : mi(x[4])) : x[4] >= 1e6 ? br(x[4] / 1e6, 1) + ' mi' : br(x[4]);
  const nota = (t, k) => { const g = r => { const m = (t || '').match(r); return m ? +m[1].replace('−', '-').replace(',', '.') : null }, mo = g(/([+-]?\d+,\d)% MoM/), yo = g(/([+-]?\d+,\d)% YoY/), s = RUIM.includes(k) ? -1 : 1; return `${ok(mo) ? delta(mo, '%', mo * s, 'vs mês anterior') : ''}${ok(yo) ? delta(yo, '%', yo * s, 'vs ' + y0) : '<span class="d neu">sem base de ' + y0 + '</span>'}` };
  const canal = (c, n) => { const ls = [...new Set(V.midia.filter(x => x[0] === c).map(x => x[1]))]; TB['m-' + c] = { n, e: 'Rede', c: ['Indicador', ...per.map(mn)], r: ls.map(l => [LMID[l] || l, ...per.map(p => { const x = V.midia.find(z => z[0] === c && z[1] === l && z[2] === p); return x ? { t: un(x), v: x[4] } : NA })]) }; return `<div><div class="ch-h"><h3>${n}</h3>${menu('m-' + c, n)}</div>${tabHtml('m-' + c, n)}</div>` };
  return hero('Reservas, Funil e Marketing', `${nomeLoja(id)}, ${mn(F.m)}${dz ? ' (previsão)' : ''}.`) +
    `<div class="kpis four">${K.map(k => `<article class="kpi"><div class="kh"><p class="ov">${esc(k[0])}</p>${info(k[4])}</div><p class="kpi-value">${k[1]}</p><p class="ds">${k[2]}</p>${k[3]}</article>`).join('')}</div>
 ${fig('res', 'Reservas atendidas por mês', graf('res', 270, w => linhas(w, 270, M.slice(12).map(m => MES[+m.slice(5) - 1]), [{ n: String(y0), v: v25, c: 'trc', lb: String(y0) }, { n: String(ANO()), v: v26, hi: 1, pt: 11, lb: 'Previsão' }], { lo: 0, hi: Math.max(...v26, ...v25.filter(ok)) * 1.08, r: 66, fy: v => br(v), al: 'Reservas atendidas por mês', tip: k => `${m0[k]}: ${ok(v26[k]) ? br(v26[k]) : 'sem dado'}${k === 11 ? ' (previsão)' : ''} · ${mn(M[k])}: ${ok(v25[k]) ? br(v25[k]) : 'sem dado'}` })), { s: `Tagme. ${ANO()} em linha cheia, ${y0} tracejado. Dezembro é ${fc}`, i: 'tag', p: 'Reservas por mês', f: `Dezembro sem os pacotes de fim de ano nos dois anos (foram ${br(V.tag.pac)} em ${y0}, na rede).`, t: [['Mês', String(ANO()), String(y0), 'Variação'], m0.map((m, k) => [m + (k === 11 ? ' (previsão)' : ''), num(v26[k]), num(v25[k]), pct(vs(v26[k], v25[k]))])] })}
 <div class="g2">${fig('resl', `Por loja, ${mn(F.m)} vs ${mn(M[i - 12])}`, dbar(lj, sg), { s: 'Reservas atendidas, da maior queda para a maior alta', i: 'tag', p: 'Reservas por loja', f: dz && cut.length ? esc(cut.map(s => `O real de ${s.n} vai até ${s.dez[1]}. `).join('')) : '', t: [['Loja', mn(F.m), mn(M[i - 12]), 'Variação'], lj.map(x => [x.n, num(tagV(x.id, i)), num(tagV(x.id, i - 12)), pct(x.v)])] })}
 ${fig('fun', 'Funil do site em ' + mn(fi[0]), `<div class="fun">${et.map((e, k) => `<div class="fu" ${tt(`${e}: ${br(fi[k + 1])}`)}>${k ? `<p class="tx">${br(100 * fi[k + 1] / fi[k], 1)}% seguem</p>` : ''}<div class="fb"><i style="width:${Math.max(1, Math.sqrt(fi[k + 1] / fi[1]) * 100)}%"></i></div><p><b>${br(fi[k + 1])}</b> ${e}</p></div>`).join('')}<p class="pt">Ponta a ponta: <b>${br(pt, 2)}%</b> das sessões viram reserva</p></div>`, { s: `<span class="bdg info">nível rede</span> não há quebra por loja${fi[0] !== F.m ? `. Último mês com dado` : ''}`, i: 'fun', p: 'Funil do site', f: 'A largura das barras usa escala de raiz, para a última etapa aparecer. As taxas são exatas.', t: [['Mês', ...et, 'Ponta a ponta'], V.funil.map(f => [mn(f[0]), ...f.slice(1).map(x => num(x)), pct(100 * f[4] / f[1], 2)])] })}</div>
 ${fig('mkt', `Marketing P12: ${mi(tm[1])} previstos, ${tm[1] >= tm[0] ? 'acima' : 'abaixo'} da referência de ${mi(tm[0])}`, hbar(mk.map(x => ({ n: x[0], v: x[2], v2: x[1], k: x[2] === x[1] ? 'igual à referência' : `${x[2] > x[1] ? '▲ +' : '▼ −'}${rs(Math.abs(x[2] - x[1]))} vs referência`, t: `${x[0]}: revisado ${rs(x[2])}, referência ${rs(x[1])}` })), { f: mi, c: 'lg' }), { s: `${fc} Rede, por fornecedor ou componente. Barra escura: revisado em 07/12. Barra dourada: referência.`, i: 'mkp', p: 'Previsão de Marketing do P12', f: `Mais ${br(V.mkt0)} itens estão zerados na planilha.`, e: 'Rede', t: [['Fornecedor ou componente', 'Referência (R$)', 'Revisado (R$)', 'Variação (R$)', 'Classificação'], mk.map(x => [x[0], num(x[1]), num(x[2]), num(x[2] - x[1]), x[3]])] })}
 <section class="card"><div class="ch-h"><div><h2>KPIs de mídia</h2><p class="meta">Rede, dados até ${mn(ge[0][2])}</p></div>${info('mid')}</div><div class="kpis four mini">${ge.map(x => `<article class="kpi"><p class="ov">${LMID[x[1]] || esc(x[1])} · ${mn(x[2])}</p><p class="kpi-value">${esc(un(x))}</p><p class="ds">${nota(x[5], x[1])}</p></article>`).join('')}</div><div class="g2">${canal('google', 'Google Ads, campanhas de conversão')}${canal('meta', 'Meta Ads, campanhas de conversão')}</div></section>
 <section class="card" id="x-breve"><div class="ch-h"><div><h2>Próximas conexões</h2><p class="meta">${bdg('i', 'Em breve')} O painel vai poder receber estas fontes. Os dados serão adicionados.</p></div></div>${[['Site e mídia', [['Google Analytics'], ['Google Ads', 'com YouTube'], ['Meta Ads', 'Instagram e Facebook'], ['TikTok Ads'], ['LinkedIn Ads'], ['Pinterest Ads'], ['Outras plataformas']]], ['SEO', [['Google Search Console', 'buscas que levam ao site'], ['Google Business Profile', 'a ficha das lojas no Google'], ['Respostas de IA', 'presença nas respostas']]]].map(([h, l]) => `<h3 class="ov">${h}</h3><ul class="breve">${l.map(([x, y]) => `<li><b>${x}</b>${y ? `<span>${y}</span>` : ''}<span>Em breve</span></li>`).join('')}</ul>`).join('')}</section>`;
}

// ---------- Reputação e iFood ----------
function reputacao() {
  const W = V.rev.w, i = W.indexOf(F.w), um = isLoja(real(F.loja)), E = escopo(), ids = E.map(s => s.id), x = semanas4(ids, F.w), y = semanas4(ids, F.w - 4), y4 = F.w - 4 >= W[0] + 3 ? y : null, xs = W.map(w => 'W' + w);
  const rede = (k) => W.map(w => { const q = semanas4(ids, w, 1); return q ? q[k] : null }), hiN = nomeLoja(F.loja);
  const cz = um ? [{ n: 'Brasil', v: W.map(w => semanas4(ST.map(s => s.id), w, 1)?.nota ?? null), c: 'bz', lb: 'Brasil' }] : E.map(s => ({ n: s.n, v: V.rev.v[s.id].map(q => q && q[0]), c: 'cinza' }));
  const se = [...cz, { n: hiN, v: rede('nota'), hi: 1, lb: um ? hiN : hiN }], vo = rede('n');
  const K = [['Nota média', x ? br(x.nota, 2) : NA, x && y4 ? delta(x.nota - y4.nota, '', x.nota - y4.nota, 'vs 4 semanas antes').replace(/([+−]?\d+,\d)(?=\s*<span>| <)/, m => sg(x.nota - y4.nota, 2, '')) : ''], ['Avaliações', x ? br(x.n) : NA, x && y4 ? delta(vs(x.n, y4.n), '%', vs(x.n, y4.n), 'vs 4 semanas antes') : ''], ['De 1 a 3 estrelas', x ? br(x.p, 1) + '%' : NA, x && y4 ? delta(x.p - y4.p, ' p.p.', y4.p - x.p, 'vs 4 semanas antes') : '', x ? nivelDe(x.p, LIM.notas, 1) : null]];
  const pcor = p => { const t = Math.min(1, p / 12), c = [[251, 249, 240], [133, 10, 15]]; return { bg: `rgb(${c[0].map((a, k) => Math.round(a + (c[1][k] - a) * t)).join()})`, fg: t > .65 ? '#fff' : '#000' } };
  const hs = um ? [byId[real(F.loja)]] : [...E].sort((a, b) => (semanas4([b.id], F.w)?.p || 0) - (semanas4([a.id], F.w)?.p || 0)), cp = q => q ? 100 * q[2] / q[1] : null;
  const heat = `<div class="scroll" tabindex="0" role="region" aria-label="Mapa de calor por loja e semana"><table class="heat"><thead><tr><th scope="col" class="name">Loja</th>${xs.map((w, k) => `<th scope="col" class="${k === i ? 'sel' : ''}">${w}</th>`).join('')}</tr></thead><tbody>${hs.map(s => `<tr><th scope="row" class="name">${IR({ loja: s.id }, s.n)}</th>${V.rev.v[s.id].map((q, k) => { const p = cp(q); return p === null ? `<td data-t="${esc(s.n)}, ${xs[k]}: sem avaliações" tabindex="0">${NA}</td>` : `<td style="background:${pcor(p).bg};color:${pcor(p).fg}" ${tt(`${s.n}, ${xs[k]}: ${br(q[2])} de ${br(q[1])} avaliações (${br(p, 1)}%), nota ${br(q[0], 2)}`)}>${br(p, 1)}</td>` }).join('')}</tr>`).join('')}</tbody></table></div><p class="leg"><span class="esc" aria-hidden="true"></span><span class="meta">0% a 12% ou mais das avaliações com 1 a 3 estrelas</span></p>`;
  return hero('Reputação, Avaliações e iFood', `${nomeLoja(F.loja)}, 4 semanas até a W${F.w}.`) +
    `<div class="kpis three">${K.map(k => `<article class="kpi"><div class="kh"><p class="ov">${k[0]} · W${Math.max(W[0], F.w - 3)} a W${F.w}</p>${info('rev')}</div><p class="kpi-value">${k[1]}</p><p class="ds">${k[2]}</p>${k[3] ? bdg(k[3], ST_N[k[3]]) : ''}</article>`).join('')}</div>
 ${fig('nota', 'Nota média por semana', graf('nota', 230, w => linhas(w, 230, xs, se, { r: 84, fy: v => br(v, 1), al: 'Nota média por semana', tip: k => xs[k] + ': ' + [...se].reverse().filter(s => ok(s.v[k])).map(s => `${s.n} ${br(s.v[k], 2)}`).join(' · ') })) + `<h3 class="sub">Número de avaliações</h3>` + graf('vol', 110, w => colunas(w, 110, xs, vo, { sel: i, r: 84, f: br, al: 'Número de avaliações por semana', tip: k => `${xs[k]}: ${ok(vo[k]) ? br(vo[k]) + ' avaliações' : 'sem avaliações'}` })), { s: `${esc(hiN)} em destaque${um ? '' : ', lojas em cinza'}. O eixo da nota não começa em zero.`, i: 'rev', p: 'Nota média por semana', t: [['Loja', ...xs], [...(um ? [] : [[hiN, ...rede('nota').map(q => num(q, 2))]]), ...hs.map(s => [s.n, ...V.rev.v[s.id].map(q => num(q && q[0], 2))])]] })}
 ${fig('heat', 'Avaliações de 1 a 3 estrelas, loja por semana', heat, { s: 'Em % das avaliações da semana', i: 'rev', p: 'Notas baixas por loja e semana', t: [['Loja', ...xs], hs.map(s => [s.n, ...V.rev.v[s.id].map(q => pct(cp(q)))])] })}
 ${fig('voc', 'Perfil das avaliações por loja', '', { s: 'Janela recente: 01/09 a 02/12', i: 'voc', p: 'Perfil das avaliações', so: 1, t: [['Loja', 'Total no perfil', 'Recentes', '1 a 3 estrelas, recentes', '% de 1 a 3'], hs.map(s => { const q = V.voc[s.id]; return [s.n + (V.inf.includes(s.id) ? ' *' : ''), num(q[0]), num(q[1]), num(q[2]), pct(100 * q[2] / q[1])] })] }).replace('</div></section>', '</div>' + tabHtml('voc') + (hs.some(s => V.inf.includes(s.id)) ? '<p class="meta nt">* Mapeamento inferido, veja o “i”.</p>' : '') + '</section>')}
 ${sugeridas(1)}${ifood()}`;
}
function ifood() {
  const I = V.ifd, tem = Object.keys(I.v), um = isLoja(real(F.loja)), L = escopo().filter(s => tem.includes(s.id)), cob = `<span class="bdg info">Cobertura: ${tem.length} de ${ST.length} lojas</span>`, k = Math.min(S.abre.ifw ?? I.w.length - 2, I.w.length - 1), wn = z => `${dm(fromIso(z[0]))} a ${dm(fromIso(z[1]))}`;
  if (!L.length) return `<section class="card"><div class="ch-h"><h2>iFood</h2>${info('ifd')}</div>${vazioT(`Sem dados de iFood para ${nomeLoja(F.loja)}. Cobertura: ${tem.length} de ${ST.length} lojas.`, IR({ loja: 'brasil_total' }, 'Ver as lojas com dado', 'go2'))}</section>`;
  const ids = L.map(s => s.id), mt = {}, wk = S.abre.ift ? null : k; for (const [s, w, r, v] of I.mot) if (ids.includes(s) && (wk === null || w === wk)) mt[r] = (mt[r] || 0) + v;
  let mo = Object.entries(mt).sort((a, b) => b[1] - a[1]); if (mo.length > 8) mo = [...mo.slice(0, 7), ['Outros', sum(mo.slice(7), x => x[1])]];
  const fx = d => { const r = {}; for (const [s, w, t, n, o, v] of I.fx) if (t === d && ids.includes(s) && (wk === null || w === wk)) r[n] = (r[n] || 0) + v; return r }, dias = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'], fd = fx('d'), fh = fx('h'), hs = Object.keys(fh).sort(), tf = sum(Object.values(fd));
  const c = (s, j) => I.v[s.id][k][j], per = wk === null ? '5 semanas' : wn(I.w[k]);
  const t9 = [['Loja', 'Pedidos', 'Com atraso', 'Cancelamentos', 'Preparo (min)', 'Tempo online', 'Nota', 'Cancelado (R$)'], L.map(s => { const a = I.v[s.id][k - 1]; return [s.n + (V.inf.includes(s.id) ? ' *' : ''), num(c(s, 0)), pct(100 * c(s, 2)), num(c(s, 1)), num(c(s, 3), 1), pct(100 * c(s, 4)), num(c(s, 5), 2), num(c(s, 6))] })];
  return `<div class="ph ph2"><h2>iFood</h2><p>${cob} ${k === I.w.length - 1 ? '<span class="bdg warn">semana parece incompleta</span>' : ''}</p><div class="acts" role="group" aria-label="Semana do iFood">${I.w.map((w, j) => btn('ifw', j, wn(w), 'chp', `aria-pressed="${j === k && !S.abre.ift}"`)).join('')}</div></div>
 ${fig('ifo', 'Operação por loja', '', { s: esc(wn(I.w[k])), i: 'ifd', p: 'Operação do iFood', so: 1, t: t9 }).replace('</div></section>', '</div>' + tabHtml('ifo') + '<p class="meta nt">* Mapeamento inferido, veja o “i”. Nota sem avaliação na semana aparece como —.</p></section>')}
 <div class="g2">${fig('mot', 'Motivos de cancelamento', mo.length ? hbar(mo.map(x => ({ n: x[0], v: x[1] })), { f: v => rs(Math.round(v)), c: 'lg' }) : vazioT('Nenhum motivo registrado nesta semana.'), { s: `Perda em R$, ${per}`, i: 'ifd', p: 'Motivos de cancelamento do iFood', f: 'Soma só os principais motivos que o iFood lista.', t: [['Motivo', 'Perda (R$)'], mo.map(x => [x[0], num(x[1], 2)])] })}
 ${fig('fx', 'Cancelamentos por dia e por faixa de 2 horas', tf ? `<h3 class="sub">Dia da semana</h3>${graf('fd', 120, w => colunas(w, 120, dias.map(d => d.slice(0, 3)), dias.map(d => fd[d] || 0), { l: 24, r: 24, f: v => br(v), al: 'Cancelamentos por dia da semana', tip: j => `${dias[j]}: ${br(fd[dias[j]] || 0)}` }))}<h3 class="sub">Faixa de horário</h3>${graf('fh', 120, w => colunas(w, 120, hs.map(h => h.slice(0, 2) + 'h'), hs.map(h => fh[h]), { l: 24, r: 24, f: v => br(v), al: 'Cancelamentos por faixa de horário', tip: j => `${hs[j]}: ${br(fh[hs[j]])}` }))}` : vazioT('Sem cancelamentos registrados nesta semana.'), { s: `<span class="bdg warn">unidade incerta</span> ${per}`, i: 'fx', p: 'Cancelamentos por horário', t: [['Dia ou faixa', 'Valor'], [...dias.filter(d => fd[d]).map(d => [d, num(fd[d])]), ...hs.map(h => [h, num(fh[h])])]] })}</div>
 <div class="acts">${btn('ift', '', S.abre.ift ? 'Ver só a semana escolhida' : 'Somar as 5 semanas nos motivos e horários')}</div>`;
}

// ---------- Equipe e Operação ----------
function equipe() {
  const um = isLoja(real(F.loja)), E = F.loja === 'comps' ? comps() : ST, R = V.ret, H = V.hc, m = D.meta_ret, id = F.loja === 'non_comps' ? V.nc : F.loja, r = id === 'comps' ? null : R[id], h = H[id];
  const ab = ST.filter(s => 100 * R[s.id][0] < m), st = s => { const d = 100 * R[s][0] - m; return d <= LIM.retencao.critico ? 'c' : d < 0 ? 'a' : 'e' };
  const K = [['Retenção em 12 meses', r ? br(100 * r[0], 1) + '%' : NA, r ? delta(100 * r[0] - m, ' p.p.', 100 * r[0] - m, `vs meta de ${m}%`) : '<span class="d neu">sem dado para BR Comps</span>', 'ret'], um ? ['Saídas no ano', br(r[2]), `<span class="d ${r[4] < 0 ? 'neg' : r[4] === 0 ? 'neu' : 'pos'}">${r[4] < 0 ? `▲ ${br(-r[4])} acima do teto de ${br(r[3])}` : r[4] === 0 ? `= no teto de ${br(r[3])}` : `▼ ${br(r[4])} até o teto de ${br(r[3])}`}</span>`, 'ret'] : ['Lojas abaixo da meta', `${ab.length} de ${ST.length}`, `<span class="d neu">${esc(list(ab.map(s => s.n)))}</span>`, 'ret'],
    ['Head Count', br(h[1]), delta(vs(h[1], h[2]), '%', 0, 'vs Budget').replace(' pos', ' neu').replace(' neg', ' neu') + delta(vs(h[1], h[0]), '%', 0, 'vs 2025').replace(' pos', ' neu').replace(' neg', ' neu'), 'hc'], ['HC P100', br(h[4], 2), delta(vs(h[4], h[5]), '%', 0, 'vs Budget').replace(' pos', ' neu').replace(' neg', ' neu') + delta(vs(h[4], h[3]), '%', 0, 'vs 2025').replace(' pos', ' neu').replace(' neg', ' neu'), 'hc']];
  const rr = [...E].sort((a, b) => R[a.id][0] - R[b.id][0]), nc = s => s.n + (s.id === V.nc ? ' *' : '');
  const pts = E.map(s => ({ n: s.n, id: s.id, x: 100 * R[s.id][0], y: 100 * V.eb[s.id].y }));
  const disp = w => { const h0 = 320, L = 44, Rr = 24, T = 16, B = 40, X = v => L + (w - L - Rr) * v / 100, yl = Math.floor(Math.min(...pts.map(p => p.y)) / 10) * 10, yh = Math.ceil(Math.max(...pts.map(p => p.y)) / 10) * 10, Y = v => T + (h0 - T - B) * (1 - (v - yl) / (yh - yl)); const us = [];
    return `<svg viewBox="0 0 ${w} ${h0}" width="${w}" height="${h0}" role="img" aria-label="Retenção e EBITDAR Margin por loja">${[0, 25, 50, 75, 100].map(v => `<text class="at" x="${X(v)}" y="${h0 - 22}" text-anchor="middle">${v}%</text>`).join('')}${[yl, (yl + yh) / 2, yh].map(v => `<line class="gd" x1="${L}" x2="${w - Rr}" y1="${Y(v)}" y2="${Y(v)}"/><text class="at" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${br(v)}%</text>`).join('')}<line class="rf" x1="${X(m)}" x2="${X(m)}" y1="${T}" y2="${h0 - B}"/><text class="at" x="${X(m) + 5}" y="${T + 9}">meta ${m}%</text><text class="at" x="${w - Rr}" y="${h0 - 5}" text-anchor="end">Retenção em 12 meses →</text>${[...pts].sort((a, b) => a.y - b.y).map(p => { let ly = Y(p.y) - 9; const fim = X(p.x) > w - 110, lx = fim ? X(p.x) - 9 : X(p.x) + 9; ly = Y(p.y) + 4; while (us.some(u => Math.abs(u[1] - ly) < 14 && Math.abs(u[0] - lx) < 110)) ly -= 14; us.push([lx, ly]); return `<circle class="pt${p.id === id ? ' hi' : ''}" cx="${X(p.x)}" cy="${Y(p.y)}" r="6" ${tt(`${p.n}: retenção ${br(p.x, 1)}%, EBITDAR Margin ${br(p.y, 1)}%`)}/><text class="lb${p.id === id ? ' hi' : ''}" x="${lx}" y="${ly}" text-anchor="${fim ? 'end' : 'start'}">${esc(p.n)}</text>` }).join('')}</svg>` };
  const hr = [...E].sort((a, b) => H[b.id][1] - H[a.id][1]);
  return hero('Equipe e Operação', `${nomeLoja(F.loja)}, ${perN(D.per)}, fechado em ${ate('ret')}.`) +
    `<div class="kpis four">${K.map(k => `<article class="kpi"><div class="kh"><p class="ov">${k[0]}</p>${info(k[3])}</div><p class="kpi-value">${k[1]}</p><p class="ds">${k[2]}</p></article>`).join('')}</div>
 <div class="g2">${fig('ret', 'Retenção em 12 meses por loja', hbar(rr.map(s => ({ n: nc(s), id: s.id, v: 100 * R[s.id][0], c: 'q' + st(s.id), k: { c: '▼ muito abaixo da meta', a: '▼ abaixo da meta', e: '✓ na meta' }[st(s.id)] })), { max: 100, ref: m, f: v => br(v, 1) + '%' }), { s: `Da menor para a maior. O traço marca a meta de ${m}%.`, i: 'ret', p: 'Retenção por loja', f: rr.some(s => s.id === V.nc) ? '* Asterisco do relatório original, sem explicação na fonte.' : '', t: [['Loja', 'Retenção', 'Head count médio', 'Saídas no ano', 'Teto do ano', 'Saldo até o teto'], rr.map(s => { const q = R[s.id]; return [nc(s), pct(100 * q[0]), num(q[1]), num(q[2]), num(q[3]), num(q[4])] })] })}
 ${fig('sc', 'Retenção e EBITDAR Margin', graf('sc', 320, disp), { s: `Retenção em 12 meses e EBITDAR Margin YTD, por loja. Correlação não implica causa.`, i: 'sc', p: 'Retenção e margem', t: [['Loja', 'Retenção', 'EBITDAR Margin YTD'], pts.map(p => [p.n, pct(p.x), pct(p.y)])] })}</div>
 ${fig('sai', 'Saídas e saldo até o teto', '', { s: 'Saldo negativo: já passou do teto do ano', i: 'ret', p: 'Saídas por loja', so: 1, t: [['Loja', 'Head count médio', 'Saídas no ano', 'Teto do ano', 'Saldo até o teto'], rr.map(s => { const q = R[s.id]; return [nc(s), num(q[1]), num(q[2]), num(q[3]), { t: q[4] < 0 ? `▲ ${br(q[4]).replace('-', '−')}` : br(q[4]), v: q[4] }] })] }).replace('</div></section>', '</div>' + tabHtml('sai') + '</section>')}
 ${fig('hc', 'Head Count e HC P100 por loja', `<div class="hc3">${hr.map(s => { const q = H[s.id], mx = Math.max(...hr.map(z => Math.max(...H[z.id].slice(0, 3)))); return `<div class="${s.id === id ? 'sel' : ''}"><p><b>${esc(s.n)}</b> <span class="meta">HC P100 ${br(q[4], 2)}, Budget ${br(q[5], 2)}, 2025 ${br(q[3], 2)}</span></p><div class="tr3 g" ${tt(`${s.n}: ${br(q[1])} pessoas, Budget ${br(q[2])}, 2025 ${br(q[0])}`)}>${[[1, 'sa'], [2, 'sb'], [0, 'sc']].map(([k, c]) => `<div><i class="${c}" style="width:${q[k] / mx * 86}%"></i><span>${br(q[k])}</span></div>`).join('')}</div></div>` }).join('')}</div>${LEG3}`, { s: perN(D.per), i: 'hc', p: 'Head Count por loja', t: [['Loja', 'Head Count ' + ANO(), 'Budget', String(ANO() - 1), 'HC P100 ' + ANO(), 'HC P100 Budget', 'HC P100 ' + (ANO() - 1)], ['brasil_total', 'comps', ...hr.map(s => s.id)].map(s => { const q = H[s]; return [nomeLoja(s), num(q[1]), num(q[2]), num(q[0]), num(q[4], 2), num(q[5], 2), num(q[3], 2)] })] })}`;
}

// ---------- Ações ----------
const STN = { aberta: ['Aberta', 'a'], feita: ['Feita', 'e'], cancelada: ['Cancelada', 'o'] };
const texto = a => `Oi! Um pedido para ${byId[a.s].n}: ${a.x}${/[.!?]$/.test(a.x) ? '' : '.'} Prazo: ${dm(fromIso(a.p))}. Consegue? Me responde por aqui.`;
function actRow(a) {
  const s = STN[a.st], lt = late(a);
  return `<li><h3>${esc(byId[a.s].n)}</h3><p>${esc(a.x)}</p><p class="meta"><i class="dot ${s[1]}" ></i><b>${s[0]}</b> · ${a.st !== 'aberta' && a.m ? rel(a.m) : lt ? `<span class="tneg">o prazo era ${dm(fromIso(a.p))}</span>` : 'prazo ' + rel(fromIso(a.p))} · registrada por ${esc(who(a.by))}, ${rel(a.t)}</p><div class="acts" style="margin-top:8px">${open(a) ? btn('copy', a.id, 'Copiar mensagem') + btn('st', a.id + '|feita', 'Marcar como feita') + btn('st', a.id + '|cancelada', 'Cancelar') : btn('st', a.id + '|aberta', 'Reabrir')}</div></li>`;
}
const DR = () => S.draft || (S.draft = { s: [], x: '', due: iso(today() + 3 * DAY) });
function acoes() {
  const d = DR(), o = D.acoes.filter(open), lt = D.acoes.filter(late).length, F = { abertas: open, feitas: a => a.st === 'feita', todas: () => true }, ls = D.acoes.filter(F[S.f]);
  return hero('Direcione as lojas', 'Uma ação é um pedido com prazo para uma ou mais lojas. A lista é a mesma para todos os Managers.') +
    `<div class="g2"><section class="card"><h2>Nova ação</h2><div class="aviso"><p><b>O painel ainda não manda mensagem para o gerente.</b> Registre aqui, copie o texto pronto e mande pelo seu WhatsApp. Quando a loja responder, marque como feita.</p></div><form class="form" id="fa" style="margin-top:18px" novalidate><fieldset><legend class="lb">Para quais lojas</legend><div class="acts" style="margin-top:6px">${btn('pickS', 'todas', 'Todas')}${btn('pickS', 'criticas', 'Só as críticas')}${btn('pickS', '', 'Limpar')}</div><div class="chips">${ST.map(s => `<label class="chip" for="s-${esc(s.id)}"><input type="checkbox" id="s-${esc(s.id)}" data-s="${esc(s.id)}" ${d.s.includes(s.id) ? 'checked' : ''}>${esc(s.n)}</label>`).join('')}</div></fieldset>
 <label for="ax">O que fazer<textarea id="ax" maxlength="280">${esc(d.x)}</textarea></label><label for="ad">Prazo<input type="date" id="ad" value="${esc(d.due)}" min="${iso(today())}"></label><p class="err" id="ae" role="alert"></p><div class="acts" style="margin:0"><button class="b go">Registrar ação</button></div></form></section>
 <section class="card"><h2>${pl(o.length, 'ação aberta', 'ações abertas')}</h2>${lt ? `<p class="lead">${pl(lt, 'passou', 'passaram')} do prazo.</p>` : ''}<div class="acts" role="group" aria-label="Filtrar ações">${Object.keys(F).map(k => btn('f', k, { abertas: 'Abertas', feitas: 'Feitas', todas: 'Todas' }[k], '', `aria-pressed="${S.f === k}"`)).join('')}</div><ul class="list" style="margin-top:8px">${ls.map(actRow).join('') || '<li>Nada aqui agora.</li>'}</ul></section></div>
 <section class="card"><h2>Regras do Brain</h2><p class="lead">${D.regras.length ? 'Toda resposta do Brain segue ' + (D.regras.length === 1 ? 'esta regra' : `estas ${D.regras.length} regras`) + '.' : 'Nenhuma regra ativa.'} Para mudar, mande no chat do Brain: “regra:” e a frase, ou “regras” para ver e apagar.</p><ul class="list" style="margin-top:6px">${D.regras.map(r => `<li><p>${esc(r.x)}</p><p class="meta">${r.s ? 'Só ' + esc(r.s) : 'Todas as lojas'}</p></li>`).join('')}</ul></section>`;
}

// ---------- Uso ----------
function uso() {
  const u = D.uso, w = sum(u.dias.slice(7), x => x[1]), pw = sum(u.dias.slice(0, 7), x => x[1]), gm = D.pessoas.filter(p => p.r === 'g' && p.on), at = Object.values(u.lojas).filter(a => sum(a) > 0).length, t0 = u.temas[0];
  return hero('Uso do Brain', 'Mensagens, fotos e botões mandados ao Brain, sem os testes automáticos. O texto das conversas não aparece aqui.', kpis([['Usos em 7 dias', br(w), pw ? `${sg(w - pw, 0, '')} que nos 7 dias anteriores` : 'nenhum nos 7 dias anteriores'], ['Pessoas', br(u.pessoas30), 'usaram em 30 dias'], ['Lojas com uso', `${at} de ${ST.length}`, 'pelo gerente, em 7 dias'], ['Tema mais usado', t0 ? t0[0] : 'Nenhum', t0 ? `${t0[1]} de ${u.total30} usos em 30 dias` : 'sem uso em 30 dias']])) +
    `${gm.length ? '' : `<section class="card"><div class="aviso"><p><b>O uso pelos gerentes ainda não começou.</b> Nenhum gerente de loja está liberado, então o que aparece aqui são os testes dos Managers.</p><div class="acts">${btn('tab', 'acessos', 'Liberar um gerente')}</div></div></section>`}
 <div class="g2"><section class="card"><h2>Uso por dia</h2><p class="lead">Últimos 14 dias, no horário de Brasília.</p>${w + pw ? graf('uso', 150, z => colunas(z, 150, u.dias.map(x => +x[0].slice(8)), u.dias.map(x => x[1]), { l: 22, r: 22, sel: 13, f: br, al: 'Uso por dia', tip: i => `${dm(fromIso(u.dias[i][0]))}: ${pl(u.dias[i][1], 'uso', 'usos')}` })) : '<p>Nenhum uso nesses dias.</p>'}<p class="meta">Dia do mês, terminando hoje.</p></section>
 <section class="card"><h2>Uso por tema</h2><p class="lead">Últimos 30 dias, pelo assunto principal de cada mensagem.</p>${u.temas.length ? hbar(u.temas.map(x => ({ n: x[0], v: x[1] })), { f: v => br(v) }) : '<p>Nenhum uso nesses dias.</p>'}</section>
 <section class="card"><h2>Uso por loja</h2><p class="lead">Cada ponto cheio é um dia com uso pelo gerente, nos últimos 7 dias.</p><ul class="list">${ST.map(s => { const a = u.lojas[s.id] || [0, 0, 0, 0, 0, 0, 0], g = gm.some(p => p.s === s.id); return `<li style="padding:10px 0"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b style="flex:1 1 130px">${esc(s.n)}</b>${g ? `<span class="days" role="img" aria-label="${a.filter(Boolean).length} de 7 dias com uso">${a.map(v => `<i class="dot ${v ? '' : 'o'}"></i>`).join('')}</span><b class="num">${br(sum(a))}</b>` : '<span class="meta">sem gerente liberado</span>'}</div></li>` }).join('')}</ul></section></div>`;
}

// ---------- Acessos ----------
function people() {
  const k = S.q.toLowerCase(), ls = D.pessoas.filter(p => (S.pf === 'todos' || S.pf === p.r || S.pf === 'off' && !p.on) && (!k || (p.n + ' ' + (byId[p.s]?.n || '') + ' ' + p.f).toLowerCase().includes(k)));
  return ls.map(p => `<li${S.conf === p.id ? '' : ' class="split"'}><div><h3>${esc(p.n)}</h3><p>${ROLE[p.r]}${p.s ? ', ' + esc(byId[p.s]?.n) : ', vê as 9 lojas'}</p><p class="meta">Celular ${esc(p.f)} · <i class="dot ${!p.on ? 'o' : p.in ? 'e' : 'a'}" ></i>${!p.on ? 'Suspenso' : p.in ? 'Com acesso' : 'Liberado, ainda não entrou'} · ${p.pl ? 'vê o financeiro' : 'não vê o financeiro'}</p></div>
 ${S.conf === p.id ? `<div class="aviso"><p><b>Suspender ${esc(p.n)}?</b> O Brain para de responder a esse número na próxima mensagem. Dá para reativar depois.</p><div class="acts">${btn('on', p.id + '|0', 'Sim, suspender', 'no')}${btn('conf', '', 'Manter')}</div></div>` : `<div class="acts" style="margin-top:8px">${p.r === 'g' ? btn('pl', p.id + '|' + (p.pl ? 0 : 1), p.pl ? 'Esconder financeiro' : 'Mostrar financeiro') : ''}${p.on ? btn('conf', p.id, 'Suspender') : btn('on', p.id + '|1', 'Reativar')}</div>`}</li>`).join('') || '<li>Ninguém com esse filtro.</li>';
}
function acessos() {
  const on = D.pessoas.filter(p => p.on), noG = ST.filter(s => !on.some(p => p.r === 'g' && p.s === s.id)), P = S.p, x = P.r === 'x';
  const M = [['Ver resultados', 'As 9 lojas', 'Só a dele'], ['Falar com o Brain', 'Sim', 'Sim'], ['Entrar neste painel', 'Por e-mail liberado', 'Não'], ['Registrar ações', 'Sim', 'Não'], ['Mudar regras do Brain', 'Sim, no chat', 'Não'], ['Liberar e suspender pessoas', 'Sim', 'Não'], ['Subir dados', 'Sim', 'Não'], ['Ler conversas dos outros', 'Não', 'Não']];
  return hero('Quem pode falar com o Brain', `${pl(on.length, 'número liberado', 'números liberados')}. Quem não está na lista não recebe resposta.${noG.length === ST.length ? ' Nenhuma loja tem gerente liberado ainda.' : noG.length > 4 ? ` ${noG.length} lojas ainda não têm gerente liberado.` : noG.length ? ` Sem gerente liberado: ${list(noG.map(s => s.n))}.` : ' As 9 lojas têm gerente liberado.'}`) +
    `<div class="g2"><section class="card"><h2>Liberar um número</h2><p class="lead">Vale na hora, no Brain de verdade. Nenhuma mensagem é enviada: a pessoa entra quando abrir o Brain e confirmar o próprio número.</p><form class="form" id="fp" style="margin-top:14px" novalidate><label for="pn">Nome<input id="pn" autocomplete="off" maxlength="60" value="${esc(P.n)}"></label><label for="pp">Celular com DDD<input id="pp" inputmode="tel" autocomplete="off" maxlength="20" placeholder="DDD e 9 dígitos" value="${esc(P.f)}"></label><div class="row2"><label for="pr">Nível<select id="pr"><option value="g">Gerente de loja</option><option value="x"${x ? ' selected' : ''}>Manager</option></select></label><label for="pl">Loja<select id="pl" ${x ? 'disabled' : ''}><option value="">Escolha a loja</option>${ST.map(s => `<option value="${esc(s.id)}"${P.s === s.id ? ' selected' : ''}>${esc(s.n)}</option>`).join('')}</select></label></div><label class="ck" for="pf"><input type="checkbox" id="pf" ${x || P.pl ? 'checked' : ''} ${x ? 'disabled' : ''}><span>Pode ver Net Sales, COGS, Labor e EBITDAR</span></label><p class="err" id="pe" role="alert"></p><div class="acts" style="margin:0"><button class="b go">Liberar número</button></div></form></section>
 <section class="card"><h2>O que cada nível pode</h2><p class="lead">O financeiro do gerente de loja se liga e desliga por pessoa.</p><div class="scroll"><table><thead><tr><th style="text-align:left">Pode</th><th>Manager</th><th>Gerente de loja</th></tr></thead><tbody>${M.map(m => `<tr><td style="text-align:left;white-space:normal">${m[0]}</td><td class="${m[1] !== 'Não' ? 'tpos' : ''}" style="white-space:normal">${m[1]}</td><td class="${m[2] === 'Sim' ? 'tpos' : ''}">${m[2]}</td></tr>`).join('')}</tbody></table></div></section></div>
 <section class="card"><h2>Pessoas no Brain</h2><div class="acts" role="group" aria-label="Filtrar pessoas">${[['todos', 'Todos'], ['g', 'Gerentes'], ['x', 'Managers'], ['off', 'Suspensos']].map(([k, n]) => btn('pf', k, n, '', `aria-pressed="${S.pf === k}"`)).join('')}</div><label for="ps" style="margin-top:12px;max-width:420px">Buscar por nome, loja ou final do celular<input id="ps" type="search" autocomplete="off" value="${esc(S.q)}"></label><ul class="list" id="pp-list" style="margin-top:8px">${people()}</ul></section>
 <div class="g2"><section class="card"><h2>Quem entra neste painel</h2><p class="lead">Só estes e-mails, com um código a cada entrada. Para incluir ou tirar alguém, fale com a MUBB.</p><ul class="list" style="margin-top:6px">${D.painel.map(p => `<li style="padding:10px 0"><b style="overflow-wrap:anywhere">${esc(p.e)}</b><p class="meta">${p.u ? `último uso ${rel(p.u)}, ${hm(p.u)}` : 'ainda não entrou'}</p></li>`).join('')}</ul></section>
 <section class="card"><h2>Registro</h2><p class="lead">Quem entrou, viu, subiu ou mudou, e quando. Ninguém edita nem apaga.</p><ul class="list" style="margin-top:6px">${D.registro.map(l => `<li style="padding:9px 0;overflow-wrap:anywhere"><b>${esc(who(l.e))}</b> ${esc(l.x)} <span class="meta">${rel(l.t)}, ${hm(l.t)}</span></li>`).join('') || '<li>Nada registrado ainda.</li>'}</ul></section></div>`;
}

// ---------- Dados ----------
const FS = a => a.ok ? ['e', 'No Brain'] : a.sub ? ['o', 'Trocado por um envio mais novo'] : ['a', 'Recebido, ainda fora do Brain'];
function dados() {
  const st = D.fontes.filter(stale), f = src(S.src);
  return hero(st.length ? `${pl(st.length, 'fonte está atrasada', 'fontes estão atrasadas')}` : 'As fontes estão em dia', 'Até as conexões automáticas existirem, os arquivos entram por aqui.') +
    `<section class="card" id="upz"><h2>Subir arquivos</h2><div class="aviso"><p><b>Subir não atualiza os números na hora.</b> O arquivo chega em uma área privada, a MUBB confere e carrega. Só então ele muda este painel e as respostas do Brain. Abaixo você vê em que ponto cada um está.</p></div>
 <div class="acts" role="group" aria-label="Tipo de arquivo" style="margin-top:18px">${D.fontes.map(s => btn('src', s.id, s.n, '', `aria-pressed="${S.src === s.id}"`)).join('')}${btn('src', 'outro', 'Outro', '', `aria-pressed="${S.src === 'outro'}"`)}</div>
 ${S.src ? `<p class="meta" style="margin-top:8px">${f ? `Formato esperado: ${esc(f.f)}.` : 'Qualquer outro relatório que ajude o Brain.'}</p><button type="button" class="drop" id="drop" data-a="file"><b>Escolher arquivos${f ? ' de ' + esc(f.n) : ''}</b><span class="meta">ou arraste para cá. CSV, Excel, PDF, ZIP, JSON ou Parquet, até 50 MB cada</span></button>` : '<p style="margin-top:12px">Escolha primeiro o tipo do arquivo.</p>'}
 <ul class="list files" id="fila">${fila()}</ul><p class="meta" style="margin-top:12px">Não suba nome, e-mail nem telefone de clientes.</p></section>
 <section class="card"><h2>O que o Brain sabe hoje</h2><div class="src">${D.fontes.map(s => { const l = stale(s), n = age(s); return `<div class="fonte"><h3>${esc(s.n)}</h3><p class="num">${s.ate ? 'até ' + dm(fromIso(s.ate)) : 'data não informada'}</p>${n === null ? '' : `<p><i class="dot ${l ? 'a' : 'e'}" ></i><b class="${l ? 'tneg' : 'tpos'}">${l ? 'Atrasado' : 'No prazo'}</b>, ${pl(n, 'dia', 'dias')} de idade</p>`}<p class="meta">${esc(s.q)}. Alimenta ${esc(s.u)}.</p></div>` }).join('')}</div></section>
 <section class="card"><h2>Arquivos recebidos</h2>${D.arquivos.length ? `<ul class="list files">${D.arquivos.map(a => { const s = FS(a); return `<li><b>${esc(a.n)}</b><span class="meta"><i class="dot ${s[0]}" ></i>${s[1]} · ${dm(a.t)} · ${a.kb > 1023 ? br(a.kb / 1024, 1) + ' MB' : br(a.kb) + ' KB'}</span></li>` }).join('')}</ul>` : '<p>Nenhum arquivo ainda.</p>'}</section>`;
}
const fila = () => S.fila.map(x => `<li><b>${esc(x.n)}</b><span class="meta ${x.c || ''}">${esc(x.t)}</span></li>`).join('');
const pintaFila = () => { if ($("fila")) $('fila').innerHTML = fila() };
const safe = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').slice(-150);
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}` };
async function subir(files) {
  const s = S.src; if (!D || !s || busy) return; busy = true; let ok = 0;
  for (const f of Array.from(files)) {
    const it = { n: f.name, t: 'enviando…' }; S.fila.unshift(it); pintaFila(); lastUse = Date.now();
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (!TYPES[ext]) { it.t = 'tipo não aceito'; it.c = 'tneg'; pintaFila(); continue }
    if (!f.size || f.size > MAX) { it.t = f.size ? 'passa de 50 MB: divida ou mande em ZIP' : 'arquivo vazio'; it.c = 'tneg'; pintaFila(); continue }
    const name = `${stamp()}_${s}__${safe(f.name)}`, { error } = await sb.storage.from(BUCKET).upload(`${uid}/${name}`, f, { contentType: TYPES[ext], upsert: false });
    if (!D) return void (busy = false);
    if (error) { it.t = 'não foi enviado, tente de novo'; it.c = 'tneg' } else { it.t = 'recebido'; it.c = 'tpos'; ok++; try { await rpc('painel_envio', { nome: name, fonte: s }) } catch (e) { if (e.message === 'fim') return void (busy = false) } }
    pintaFila();
  }
  busy = false; if (ok) { try { await carregar(); draw() } catch { } toast(`${pl(ok, 'arquivo recebido', 'arquivos recebidos')}. Entra no Brain depois da conferência.`) }
}


// ---------- Brain IA, ao lado ----------
const SUG = { visao: ['Quais lojas mais explicam o desvio de Net Sales contra o Budget?', 'O que mudou contra ' , 'Onde devo agir primeiro esta semana?'], pl: ['Que linhas de custo mais passaram do Budget?', 'O desvio veio de Traffic ou de PPA?', 'O que segurou a EBITDAR Margin?'], reservas: ['Como estão as reservas de dezembro contra o ano passado?', 'Em que etapa do site mais se perde reserva?', 'Que lojas mais caíram em reservas em novembro?'], reputacao: ['Que loja mais piorou nas avaliações?', 'O que as avaliações sugerem fazer nos próximos 30 dias?', 'Onde o iFood mais atrasa?'], equipe: ['Que lojas estão em risco de perder equipe?', 'Labor acima do Budget anda junto com retenção baixa?', 'Onde o Head Count está abaixo do Budget?'] };
const sugs = () => (SUG[F.v] || SUG.visao).map(x => x.endsWith('contra ') ? x + (ANO() - 1) + '?' : x);
const FT = { pl_rede: 'P&L por loja', pl_loja: 'P&L detalhado', ebitdar: 'EBITDAR Margin, BOLT', tagme: 'Reservas do Tagme', reviews: 'Avaliações por semana', ifood: 'iFood por semana', equipe: 'Retenção e Head Count', funil: 'Funil do site', prioridades: 'Prioridades do Brain', voc: 'Ações sugeridas pelas avaliações' };
function abreIA(q) { S.abre.ia = true; if (q) S.txt = q.length > 60 || /\?$/.test(q) ? q : `O que explica ${q}?`; fechaTudo(1); desenhaIA(); $(V.ia.on ? 'ia-q' : 'ia-x')?.focus() }
function desenhaIA() {
  const on = !!S.abre.ia && D; $('ia').hidden = !on; $('bt-ia').setAttribute('aria-expanded', !!on); document.body.classList.toggle('com-ia', !!on); if (!on) { $('ia').textContent = ''; return }
  const lig = V.ia.on, resta = Math.max(0, V.ia.dia - V.ia.usadas), o = (v, t, s) => `<option value="${esc(v)}"${s === v ? ' selected' : ''}>${esc(t)}</option>`;
  $('ia').innerHTML = `<div class="ia-h"><h2>${esc(D.marca)} IA</h2><button type="button" class="ico" data-a="iaX" id="ia-x" aria-label="Fechar">${ico('x')}</button></div>
 <div class="ia-c"><label for="ia-l"><span class="sr">Loja</span><select id="ia-l">${[...AGG, ...ST.map(s => s.id)].map(i => o(i, nomeLoja(i), F.loja)).join('')}</select></label><label for="ia-p"><span class="sr">Período</span><select id="ia-p">${RES().map(p => o(p, p, F.p)).join('')}</select></label><span class="bdg info">${esc(VN[F.v] || 'Painel')}</span></div>
 <div class="ia-m" id="ia-m">${!lig ? `<div class="aviso"><p><b>As respostas ainda estão desligadas.</b> Elas ligam depois de uma aprovação. O resto do painel funciona sem IA.</p></div>` : ''}
 ${S.chat.length ? S.chat.map(respHtml).join('') : `<p class="lead">Pergunte sobre os números que você está vendo. Cada resposta traz os números usados, a fonte e as ressalvas. O Brain nunca age sozinho.</p><p class="ov">Sugestões</p><div class="ia-s">${sugs().map(q => btn('pergunta', q, q, 'chp', lig ? '' : 'disabled')).join('')}</div>`}
 ${S.pensa ? `<div class="ia-w" role="status"><i class="roda"></i>${esc(S.pensa)}</div>` : ''}</div>
 <form id="fia" class="ia-f" novalidate><label for="ia-q" class="sr">Sua pergunta</label><textarea id="ia-q" rows="2" maxlength="400" placeholder="${lig ? 'Escreva a pergunta' : 'Respostas desligadas'}" ${lig && !S.pensa ? '' : 'disabled'}>${esc(S.txt)}</textarea><button class="b go" ${lig && !S.pensa ? '' : 'disabled'}>Perguntar</button><p class="meta">${lig ? `${pl(resta, 'pergunta', 'perguntas')} até o limite de 24 horas. ` : ''}Só fica registrado que houve uma pergunta, não o texto.</p></form>`;
  const m = $('ia-m'); m.scrollTop = m.scrollHeight;
}
function respHtml(c, i) {
  const a = c.a; if (!a) return `<article class="rp"><p class="rq">${esc(c.q)}</p><p class="tneg">${esc(c.e)}</p><div class="acts">${btn('pergunta', c.q, 'Tentar de novo')}</div></article>`;
  if (a.ev) TB['ia' + i] = { n: 'Resposta do Brain ' + (i + 1), e: nomeLoja(c.loja), c: a.ev.colunas, r: a.ev.linhas };
  return `<article class="rp"><p class="rq">${esc(c.q)}</p><p class="meta">${esc(nomeLoja(c.loja))} · ${esc(c.p)}</p><p class="rr">${esc(a.resposta)}</p>${a.ev ? tabHtml('ia' + i, 'Evidência') : ''}<p class="meta"><b>Fonte:</b> ${esc(a.fontes.map(f => FT[f]).filter(Boolean).join('; ') || 'nenhuma')}</p>
 ${a.acao ? `<div class="aviso"><p><b>Ação sugerida, rascunho</b></p><p>${esc(a.acao)}</p>${c.f ? `<p class="meta">${esc(c.f)}</p>` : `<div class="acts">${isLoja(real(c.loja)) ? btn('iaAp', i, 'Aprovar', 'go2') : ''}${btn('iaAj', i, 'Ajustar')}${btn('iaDe', i, 'Descartar')}</div>`}</div>` : ''}
 ${a.ressalvas.length ? `<ul class="rs">${a.ressalvas.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}${i === S.chat.length - 1 && !S.pensa ? `<div class="ia-s">${a.perguntas.map(q => btn('pergunta', q, q, 'chp')).join('')}</div>` : ''}</article>`;
}
async function pergunta(q) {
  q = q.trim(); if (!q || S.pensa || !V.ia.on) return; const c = { q, loja: F.loja, p: F.p }; S.txt = ''; S.pensa = 'Consultando os dados do painel…'; desenhaIA();
  const st = S, passo = setTimeout(() => { if (S === st && S.pensa) { S.pensa = 'Comparando e escrevendo a resposta…'; desenhaIA() } }, 2500);
  try {
    const { data } = await sb.auth.getSession(); lastCall = lastUse = Date.now();
    const r = await fetch(URL_SB + '/functions/v1/painel-ia', { method: 'POST', headers: { 'content-type': 'application/json', apikey: CHAVE_PUBLICA, authorization: 'Bearer ' + data.session?.access_token }, body: JSON.stringify({ pergunta: q.slice(0, 400), loja: F.loja, periodo: F.p, visao: F.v, antes: S.chat.filter(x => x.a).slice(-2).map(x => ({ q: x.q, r: x.a.resposta })) }), signal: AbortSignal.timeout(90e3) });
    const j = await r.json().catch(() => ({})); if (S !== st) return;
    if (!r.ok) { if (['sem_sessao', 'sessao_vencida', 'sem_acesso'].includes(j.erro)) await negado(j.erro === 'sem_acesso' ? 'PT403' : 'PT401', j.erro); c.e = ERR[j.erro] || 'Não consegui responder agora. Tente de novo em instantes.' } else { c.a = j; V.ia.usadas++ }
  } catch (e) { if (e.message === 'fim') return; c.e = 'Não consegui responder agora. Tente de novo em instantes.' } finally { clearTimeout(passo) }
  if (S !== st) return; S.pensa = ''; S.chat.push(c); if (S.chat.length > 12) S.chat.shift(); desenhaIA();
}

// ---------- telas extras: o servidor diz se existem para esta pessoa, com título e conteúdo. Só na memória, sem endereço, sem registro e sem baixar ----------
async function extras() {
  const s = S; let r = null; try { const { data, error } = await sb.rpc('painel_extra'); if (!error && Array.isArray(data)) r = data } catch { }
  if (S !== s || !D) return; S.ex = r || []; $('extras').innerHTML = S.ex.map((x, i) => btn('extra', i, x.titulo)).join(''); if (S.tela) S.ex.some(x => x.id === S.tela) ? draw() : (S.tela = '', draw());
}
function telaExtra(x) {
  const cor = { ok: 'e', atencao: 'a', critico: 'c' };
  const B = { cartoes: b => `<div class="kpis">${b.itens.map(k => `<div class="kpi"><p class="ov">${esc(k.rotulo)}</p><p class="kpi-value">${esc(k.valor)}</p><p class="meta">${esc(k.nota)}</p>${cor[k.estado] ? `<p>${bdg(cor[k.estado], ST_N[cor[k.estado]])}</p>` : ''}</div>`).join('')}</div>`,
    barras: b => `<section class="card"><h2>${esc(b.titulo)}</h2>${graf('mais', 170, z => colunas(z, 170, b.itens.map(i => i.rotulo), b.itens.map(i => i.valor), { l: 26, r: 26, sel: b.itens.length - 1, f: v => b.itens.find(i => i.valor === v)?.texto.split(',').slice(0, 2).join(',') ?? '', al: b.titulo, tip: i => `${b.itens[i].rotulo}: ${b.itens[i].texto}` }))}</section>`,
    tabela: b => `<section class="card"><h2>${esc(b.titulo)}</h2><div class="scroll" tabindex="0" role="region" aria-label="${esc(b.titulo)}"><table><thead><tr>${b.colunas.map((c, i) => `<th scope="col"${i ? '' : ' class="name"'}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${b.linhas.map(l => `<tr>${l.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th scope="row" class="name">${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div></section>`,
    texto: b => `<section class="card">${b.titulo ? `<h2>${esc(b.titulo)}</h2>` : ''}<p class="${cor[b.estado] ? 'aviso' : 'lead'}">${esc(b.texto)}</p></section>` };
  const h = x.blocos.filter(b => Object.hasOwn(B, b.tipo)), g = h.filter(b => b.tipo === 'tabela'), resto = h.filter(b => b.tipo !== 'tabela'), fim = resto.findLastIndex(b => b.tipo === 'barras') + 1;
  return `<div class="ph"><div class="acts">${btn('exX', '', 'Voltar')}</div><h1>${esc(x.titulo)}</h1><p class="lead">${esc([x.aviso, x.atualizado && 'Atualizado em ' + x.atualizado + '.'].filter(Boolean).join(' '))}</p></div>` + [...resto.slice(0, fim), ...(g.length ? [{ grade: 1 }] : []), ...resto.slice(fim)].map(b => b.grade ? `<div class="g2">${g.map(B.tabela).join('')}</div>` : B[b.tipo](b)).join('');
}

// ---------- telas e toques ----------
const TABS = { visao, pl: plv, reservas, reputacao, equipe, acoes, uso, acessos, dados };
const NAV = [['visao', 'Visão Executiva', 'Visão'], ['pl', 'P&L e Margem', 'P&L'], ['reservas', 'Reservas, Funil e Marketing', 'Reservas'], ['reputacao', 'Reputação e iFood', 'Reputação'], ['equipe', 'Equipe e Operação', 'Equipe']], GES = [['acoes', 'Ações', 'Ações'], ['uso', 'Uso do Brain', 'Uso'], ['acessos', 'Acessos', 'Acessos'], ['dados', 'Arquivos', 'Arquivos']];
function menuLado() {
  const n = D.acoes.filter(late).length, b = ([v, t, c]) => `<button type="button" data-a="tab" data-i="${v}" ${v === F.v && !S.tela ? 'aria-current="page"' : ''}>${ico(v)}<span class="nl">${t}</span><span class="nc">${c}</span>${v === 'acoes' && n ? `<b class="bn">${n}<span class="sr"> fora do prazo</span></b>` : ''}</button>`;
  $('nav').innerHTML = `<div class="n5">${NAV.map(b).join('')}</div><div class="n4${S.abre.menu ? ' on' : ''}"><p class="ov">Gestão</p>${GES.map(b).join('')}</div>`; $('bt-menu').setAttribute('aria-expanded', !!S.abre.menu);
}
function draw(top) {
  if (!D) return;
  const f = document.activeElement, k = f && f.dataset && f.dataset.a ? `[data-a="${f.dataset.a}"][data-i="${CSS.escape(f.dataset.i || '')}"]` : f && f.id && ($('main').contains(f) || $('filtros').contains(f)) ? '#' + CSS.escape(f.id) : '';
  const rol = [...document.querySelectorAll('#main .scroll')].map(e => e.scrollLeft);
  TB = {}; CH = {}; menuLado(); $('filtros').innerHTML = filtros(); $('filtros').hidden = !ACEITA[F.v];
  const ex = S.tela && S.ex.find(x => x.id === S.tela); if (ex) $('filtros').hidden = true;
  try { $('main').innerHTML = ex ? telaExtra(ex) : TABS[F.v]() } catch (e) { console.error(e); $('main').innerHTML = `<div class="card vz" role="alert"><h2>Esta tela não abriu</h2><p>Um dado veio diferente do esperado. As outras telas seguem funcionando.</p><div class="acts">${btn('denovo', '', 'Tentar novamente', 'go')}</div></div>` }
  pinta(); sombra(); document.title = `${VN[F.v] || GES.find(g => g[0] === F.v)?.[1]} · ${D.marca}`; desenhaIA(); $('veu').hidden = !(S.abre.menu || S.abre.f);
  if (top) { scrollTo(0, 0); $('main').focus({ preventScroll: true }) } else { document.querySelectorAll('#main .scroll').forEach((e, i) => { if (rol[i]) e.scrollLeft = rol[i] }); if (k) document.querySelector(k)?.focus({ preventScroll: true }) }
}
const sombra = () => document.querySelectorAll('.scroll').forEach(e => e.classList.toggle('mais-d', e.scrollWidth - e.clientWidth - e.scrollLeft > 4));
function fechaTudo(ia) { $('pop').hidden = $('tip').hidden = true; document.querySelectorAll('.mn[open]').forEach(d => { d.open = false }); if (S.abre.menu || S.abre.f) { S.abre.menu = S.abre.f = false; $('veu').hidden = true; if (D) { menuLado(); $('filtros').querySelector('.fbody')?.classList.remove('on') } } }
function route() { if (!D) return; S.tela = ''; const a = F; F = lerUrl(); S.conf = ''; if (a.loja !== F.loja || a.v !== F.v) S.op = F.v === 'pl' && S.op && a.v === 'pl' ? S.op : null; draw(a.v !== F.v || a.loja !== F.loja); if (F.v === 'pl' && F.linha !== null && a.linha !== F.linha) ($('x-desvio'))?.scrollIntoView({ block: 'nearest' }) }
const act = id => D.acoes.find(a => a.id === +id), corta = t => t.length > 280 ? t.slice(0, 277) + '…' : t;
const ACT = {
  out: () => sair('Você saiu.'), denovo: async () => { const f = !D; $('main').innerHTML = esqueleto(); try { await carregar(); if (f) return abrir(); draw(); toast('Dados atualizados.') } catch (e) { if (e.message !== 'fim') falhou(e.message) } },
  tab: i => { S.tela = ''; vai({ v: i }) }, extra: i => { const x = S.ex[+i]; if (!x) return; fechaTudo(); S.abre.ia = false; S.tela = x.id; draw(1); extras() }, exX: () => { S.tela = ''; draw(1) }, ir: i => vai(JSON.parse(i)), fecha: () => fechaTudo(), menu: () => { const v = !S.abre.menu; fechaTudo(); S.abre.menu = v; menuLado(); $('veu').hidden = !v }, abreF: () => { S.abre.f = !S.abre.f; $('veu').hidden = !S.abre.f; $('filtros').querySelector('.fbody').classList.toggle('on', S.abre.f); if (S.abre.f) $('f-loja').focus() },
  direct: i => { const [s, n] = i.split('|'), l = byId[s].sig[+n] || byId[s].sig[0]; S.draft = { s: [s], x: corta(l[5]), due: iso(today() + 3 * DAY) }; vai({ v: 'acoes' }) },
  filter: f => { S.f = f; vai({ v: 'acoes' }) }, f: k => { S.f = k; draw() }, pf: k => { S.pf = k; draw() },
  pickS: k => { DR().s = k === 'todas' ? ST.map(s => s.id) : k ? rank().filter(x => x.l === 'c').map(x => x.s.id) : []; draw() },
  copy: i => { const t = texto(act(i)); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Mensagem copiada. Cole no WhatsApp do gerente.'), () => toast(t)) },
  st: async i => { const [a, st] = i.split('|'); if (await gravar('painel_acao_muda', { id: +a, situacao: st }, { feita: 'Ação marcada como feita.', cancelada: 'Ação cancelada.', aberta: 'Ação reaberta.' }[st])) draw() },
  conf: i => { S.conf = i; draw() },
  on: async i => { const [p, v] = i.split('|'); S.conf = ''; await gravar('painel_pessoa_muda', { id: p, campo: 'on', valor: v === '1' }, v === '1' ? 'Acesso reativado.' : 'Acesso suspenso.'); draw() },
  pl: async i => { const [p, v] = i.split('|'); await gravar('painel_pessoa_muda', { id: p, campo: 'pl', valor: v === '1' }, v === '1' ? 'Essa pessoa passa a ver o financeiro.' : 'Essa pessoa deixa de ver o financeiro.'); draw() },
  src: i => { S.src = i; draw() }, file: () => $('file').click(),
  adia: async i => { const [k, d] = i.split('|'); if (await gravar('painel_alerta', { chave: k, dias: +d }, +d ? `Escondido por ${d} dias, só para você.` : 'De volta à lista.')) draw() },
  aprova: async i => { const a = V.acoes[+i], p = today() + HD[a[1]] * DAY; if (await gravar('painel_acao_nova', { lojas: [a[0]], texto: corta(a[3]), prazo: iso(p) }, `Registrada em Ações para ${byId[a[0]].n}, prazo ${dm(p)}. Nada foi enviado.`)) draw() },
  ajusta: i => { const a = V.acoes[+i]; S.draft = { s: [a[0]], x: corta(a[3]), due: iso(today() + HD[a[1]] * DAY) }; vai({ v: 'acoes' }) },
  hz: i => { S.hz = i; draw() }, ord: k => { S.ord = S.ord[2] && S.ord[0] === k ? [k, -S.ord[1], 1] : [k, k === 'st' || k === 'lo' ? -1 : 1, 1]; draw() },
  tv: i => { S.abre['t-' + i] = !S.abre['t-' + i]; draw() }, cols: () => { S.cols = !S.cols; draw() },
  abre: i => { S.op.has(+i) ? S.op.delete(+i) : S.op.add(+i); draw() }, tudo: () => { S.op = new Set(V.pl.l.map((_, i) => i)); draw() }, nada: () => { S.op = new Set(); draw() },
  ifw: i => { S.abre.ifw = +i; S.abre.ift = false; draw() }, ift: () => { S.abre.ift = !S.abre.ift; draw() },
  info: (i, b) => { const t = V.txt[i], p = $('pop'); if (!t) return; if (!p.hidden && p.dataset.i === i) { p.hidden = true; return } p.dataset.i = i; p.innerHTML = `<div class="ch-h"><h3>${esc(t[0])}</h3><button type="button" class="ico" data-a="fecha" aria-label="Fechar">${ico('x')}</button></div><p>${esc(t[1])}</p>${t[2] ? `<p class="meta">${esc(t[2])}</p>` : ''}`; p.hidden = false; perto(p, b.getBoundingClientRect(), 1); p.querySelector('button').focus({ preventScroll: true }); p._de = b },
  ia: q => { if (S.abre.ia && !q) { S.abre.ia = false; desenhaIA(); pinta() } else abreIA(q) }, iaX: () => { S.abre.ia = false; desenhaIA(); $('bt-ia').focus() }, pergunta,
  iaAp: async i => { const c = S.chat[+i], l = real(c.loja); if (await gravar('painel_acao_nova', { lojas: [l], texto: corta(c.a.acao), prazo: iso(today() + 7 * DAY) }, 'Registrada em Ações, prazo de 7 dias. Nada foi enviado.')) { c.f = 'Registrada em Ações.'; draw() } },
  iaAj: i => { const c = S.chat[+i], l = real(c.loja); S.draft = { s: isLoja(l) ? [l] : [], x: corta(c.a.acao), due: iso(today() + 7 * DAY) }; S.abre.ia = innerWidth >= 1280; vai({ v: 'acoes' }) }, iaDe: i => { S.chat[+i].f = 'Descartada.'; desenhaIA() }
};
function perto(p, r, fixo) { const w = p.offsetWidth, h = p.offsetHeight; p.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; p.style.top = (r.top - h - 8 > 60 && !fixo ? r.top - h - 8 : Math.min(innerHeight - h - 8, r.bottom + 8)) + 'px' }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'), m = e.target.closest('.mn'); document.querySelectorAll('.mn[open]').forEach(d => { if (d !== m || b) d.open = false });
  if (!$('pop').hidden && !e.target.closest('#pop') && !(b && b.dataset.a === 'info')) $('pop').hidden = true;
  if (b && !b.disabled && Object.hasOwn(ACT, b.dataset.a) && (D || ['out', 'denovo'].includes(b.dataset.a))) ACT[b.dataset.a](b.dataset.i, b);
});
document.addEventListener('keydown', e => { if (e.key !== 'Escape') { if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'ia-q') { e.preventDefault(); $('fia').requestSubmit() } return } const p = $('pop'); if (!p.hidden) { p.hidden = true; p._de?.focus?.() } else if (S.abre.ia) ACT.iaX(); else fechaTudo() });
const dica = e => { const a = e.target.closest?.('[data-t]'), t = $('tip'); if (!a) { t.hidden = true; return } t.textContent = a.dataset.t; t.hidden = false; perto(t, a.getBoundingClientRect()) };
document.addEventListener('pointerover', dica); document.addEventListener('focusin', dica); document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') dica(e) });
document.addEventListener('focusout', () => { $('tip').hidden = true }); addEventListener('scroll', () => { $('tip').hidden = true }, { passive: true }); document.addEventListener('scroll', e => { if (e.target.classList?.contains('scroll')) sombra() }, true);
document.addEventListener('toggle', e => { const k = e.target.dataset?.k; if (k) S.abre[k] = e.target.open }, true);
document.addEventListener('input', e => { const t = e.target; if (!D) return; if (t.id === 'ax') DR().x = t.value; else if (t.id === 'ad') DR().due = t.value; else if (t.id === 'ps') { S.q = t.value; $('pp-list').innerHTML = people() } else if (t.id === 'pn') S.p.n = t.value; else if (t.id === 'pp') S.p.f = t.value; else if (t.id === 'ia-q') S.txt = t.value });
document.addEventListener('change', e => {
  const t = e.target; if (!D) return;
  if (t.id === 'file') { subir(t.files); t.value = '' }
  else if (t.id === 'f-loja' || t.id === 'ia-l') muda({ loja: t.value }); else if (t.id === 'ia-p') muda({ p: t.value });
  else if (t.id === 'f-per') muda({ [ACEITA[F.v][0]]: ACEITA[F.v][0] === 'w' ? +t.value : t.value }); else if (t.id === 'f-cmp') muda({ cmp: t.value }); else if (t.id === 'f-un') muda({ un: t.value });
  else if (t.dataset.s) { const d = DR(); d.s = t.checked ? [...d.s, t.dataset.s] : d.s.filter(x => x !== t.dataset.s) }
  else if (t.dataset.t0) { S.off = t.checked ? S.off.filter(x => x !== t.dataset.t0) : [...S.off, t.dataset.t0]; S.abre.calc = true; draw() }
  else if (t.id === 'pl') S.p.s = t.value; else if (t.id === 'pf') S.p.pl = t.checked; else if (t.id === 'pr') { S.p.r = t.value; draw() }
});
// Filtro mudado não fecha a folha de filtros do celular
function muda(x) { const h = url({ ...F, ...x }), ab = S.abre.f; if (location.hash === h) return; history.pushState(null, '', h); const a = F; F = lerUrl(); if (a.loja !== F.loja) S.op = null; S.abre.f = ab; draw() }
document.addEventListener('submit', async e => {
  if (!D) return; e.preventDefault();
  if (e.target.id === 'fa') { const d = DR(); if (!d.s.length) return void ($('ae').textContent = 'Escolha pelo menos uma loja.'); if (await gravar('painel_acao_nova', { lojas: d.s, texto: d.x, prazo: d.due || null }, `Ação registrada para ${pl(d.s.length, 'loja', 'lojas')}. Copie a mensagem e mande ao gerente.`, 'ae')) { S.draft = null; S.f = 'abertas'; draw() } }
  else if (e.target.id === 'fp') { const p = S.p; if (await gravar('painel_pessoa_nova', { nome: p.n, fone: p.f, nivel: p.r, loja: p.r === 'g' ? p.s || null : null, financeiro: p.r === 'x' || p.pl }, `${p.n.trim()} já pode falar com o Brain.`, 'pe')) { S.p = vazio().p; draw() } }
  else if (e.target.id === 'fia') pergunta($('ia-q').value);
});
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(t => document.addEventListener(t, e => { const z = $('drop'); e.preventDefault(); if (!z) return; z.classList.toggle('over', (t === 'dragenter' || t === 'dragover') && z.contains(e.target)); if (t === 'drop' && z.contains(e.target)) subir(e.dataTransfer.files) }));
let rz = 0, lw = innerWidth; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (D && innerWidth !== lw) { lw = innerWidth; pinta(); sombra() } }, 120) });
addEventListener('hashchange', route); addEventListener('popstate', () => { if (D && url(F) !== location.hash) route() });
abrir();
})();
