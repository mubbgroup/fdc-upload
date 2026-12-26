// Painel de gestão. Este arquivo é público: nenhum número, nome, e-mail ou telefone pode entrar aqui.
// Os dados vêm das funções painel_* do banco, que conferem sessão e permissão em cada pedido.
(() => {
'use strict';
// Dentro da página de outro site, o painel não abre.
if (window.top !== window.self) { document.body.textContent = ''; return }
const URL_SB = 'https://rdlwlixpeblzgncelgbt.supabase.co', CHAVE_PUBLICA = 'sb_publishable_bluJWZgQQs9kngHpHAwMdg_9AQYdZFq';
const BUCKET = 'fdc-uploads', MAX = 50 * 1024 * 1024, PARADO = 15 * 60e3, AVISO = 14 * 60e3, DAY = 864e5;
const TYPES = { csv: 'text/csv', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', pdf: 'application/pdf', zip: 'application/zip', json: 'application/json', parquet: 'application/vnd.apache.parquet' };
// A sessão fica só nesta aba e some quando ela fecha. Os números ficam só na memória da página.
const sb = supabase.createClient(URL_SB, CHAVE_PUBLICA, { auth: { storage: sessionStorage, storageKey: 'painel-sessao', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });

const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => '&#' + c.charCodeAt(0) + ';');
const br = (n, d = 0) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const sg = (n, d = 1, u = '%') => { const t = br(Math.abs(n), d); return (+t.replace(/\./g, '').replace(',', '.') === 0 ? '' : n > 0 ? '+' : '−') + t + u };
const mi = n => 'R$ ' + br(n / 1e6, 2) + ' mi', vs = (a, b) => 100 * (a / b - 1), sum = (a, f = x => x) => a.reduce((t, x) => t + f(x), 0);
const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`, list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a.at(-1);
const NUM = ['Nenhuma', 'Uma', 'Duas', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove'];
const day0 = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }, today = () => day0(Date.now());
const iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
const fromIso = s => { const [y, m, d] = s.split('-'); return new Date(y, m - 1, d).getTime() };
const dm = t => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const hm = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const rel = t => { const n = Math.round((day0(t) - today()) / DAY); return n === 0 ? 'hoje' : n === -1 ? 'ontem' : n === 1 ? 'amanhã' : n < 0 ? `há ${-n} dias` : dm(t) };
const who = e => e === D.eu ? 'você' : e;

// ---------- estado (só na memória) ----------
let D = null, ST = [], BR = null, byId = {}, uid = '', tab = 'rede', shop = '', timer = 0, busy = false;
let lastUse = Date.now(), lastCall = 0, warned = false;
const vazio = () => ({ off: [], calc: false, f: 'abertas', pf: 'todos', conf: '', src: '', q: '', fila: [], draft: null, p: { n: '', f: '', r: 'g', s: '', pl: false } });
let S = vazio();

function use(d) {
  D = d; ST = d.lojas; BR = d.brasil; byId = Object.fromEntries(ST.map(s => [s.id, s]));
  // A sugestão de Net Sales diz o que mais faltou: Traffic ou PPA.
  for (const s of ST) for (const x of s.sig) if (x[1] === 'Net Sales') x[5] = vs(s.p[3], s.p[4]) / vs(s.p[0], s.p[1]) >= .5 ? 'O buraco é mais de Traffic que de PPA. Ataque os dias e horários mais fracos e confirme as reservas da semana.' : 'O buraco é mais de PPA que de Traffic. Trabalhe bebida, vinho e sobremesa na mesa.';
}

// ---------- pedidos ao servidor ----------
const ERR = { texto_invalido: 'Escreva o que a loja deve fazer, em até 280 letras.', prazo_invalido: 'Escolha um prazo de hoje em diante.', loja_invalida: 'Escolha a loja.', nome_invalido: 'Escreva o nome.', fone_invalido: 'O celular precisa de DDD e 9 dígitos, começando por 9.', fone_repetido: 'Esse número já está na lista.', ultimo_manager: 'Este é o último Manager com acesso ao Brain, então não dá para suspender.', muitas_mudancas: 'Foram muitas mudanças seguidas. Espere alguns minutos.' };
async function rpc(fn, args) {
  lastCall = Date.now();
  const { data, error } = await sb.rpc(fn, args || {});
  if (!error) return data;
  if (error.code === 'PT403') { await fechar(); show('g-no'); throw new Error('fim') }
  if (error.code === 'PT401' || error.code === 'PGRST301' || error.code === 'PGRST303' || error.code === '42501') { await sair(error.message === 'sessao_vencida' ? 'Sua sessão venceu. Entre de novo.' : 'Entre de novo para continuar.'); throw new Error('fim') }
  throw new Error(ERR[error.message] || 'Não deu certo agora. Tente de novo em instantes.');
}
async function carregar() {
  try { use(await rpc('painel_dados')) }
  catch (e) { if (e.message === 'fim') throw e; await new Promise(r => setTimeout(r, 1500)); use(await rpc('painel_dados')) } // o banco pode demorar no primeiro pedido do dia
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
  D = BR = null; ST = []; byId = {}; S = vazio(); uid = ''; clearTimeout(timer);
  $('main').innerHTML = ''; $('nav').innerHTML = ''; $('who').textContent = ''; $('brand').textContent = ''; $('toast').hidden = true; $('toast').textContent = '';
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
  try { await carregar() } catch (e) { if (e.message !== 'fim') { show('g-email'); gmsg(e.message, 1) } return }
  lastUse = Date.now(); warned = false;
  $('who').textContent = D.eu; $('brand').textContent = D.marca; document.title = D.marca; shop = shop || ST[0].id;
  $('gate').hidden = true; $('app').hidden = false; route();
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
const low = s => { const w = s.rv.slice(-4); return 100 * sum(w, x => x[0]) / sum(w, x => x[1]) };
const LV = { c: 'Crítica', a: 'Atenção', e: 'Estável' }, ROLE = { g: 'Gerente de loja', x: 'Manager' };
const sigs = s => s.sig.filter(x => x[1] !== 'Experiência' && !S.off.includes(x[1])).sort((a, b) => b[0] - a[0]);
const score = s => sum(sigs(s).slice(0, 3), x => x[0]) / 3, lvl = n => n >= 75 ? 'c' : n >= 50 ? 'a' : 'e';
const rank = () => ST.map(s => ({ s, n: score(s) })).sort((a, b) => b.n - a.n).map(x => ({ ...x, l: lvl(x.n) }));
const sigT = x => x[3].replace(/^Agua/, 'Água').replace('Manutenção (Occup.)', 'Manutenção do imóvel').replace('das reviews', 'das avaliações');
const sigE = x => x[4].replace(/ Dezembro projetado.*/, '').replace('Maior desvio: Carnes', 'Maior desvio: Meat');
const src = id => D.fontes.find(f => f.id === id), ate = id => { const f = src(id); return f && f.ate ? dm(fromIso(f.ate)) : 'data não informada' };
const age = f => f.ate ? Math.max(0, Math.round((today() - fromIso(f.ate)) / DAY)) : null, stale = f => f.ate && age(f) > f.lim;
const open = a => a.st === 'aberta', late = a => open(a) && fromIso(a.p) < today();
const updown = (v, a = 'acima', b = 'abaixo') => `${br(Math.abs(v), 1)}% ${v < 0 ? b : a}`;

// ---------- peças ----------
const real = x => `<p class="tag"><b>Dado real</b> ${esc(x)}</p>`;
const btn = (a, i, x, c = '', more = '') => `<button type="button" class="b ${c}" data-a="${a}" data-i="${esc(i)}" ${more}>${esc(x)}</button>`;
const hero = (h, p, x = '') => `<div class="hero"><h1>${esc(h)}</h1><p>${esc(p)}</p>${x}</div>`;
const kpis = a => `<div class="kpis">${a.map(k => `<div><b>${esc(k[0])}</b><span class="fig">${esc(k[1])}</span><p>${esc(k[2])}</p></div>`).join('')}</div>`;
const disc = (n, l) => `<div class="disc ${l}" aria-hidden="true"><span class="fig">${Math.round(n)}</span></div>`;
function toast(x) { clearTimeout(timer); $('toast').hidden = false; $('toast').innerHTML = `<span>${esc(x)}</span>`; timer = setTimeout(() => { $('toast').hidden = true }, 8000) }
function dbar(rows, fmt) {
  const mx = Math.max(0, ...rows.map(r => r.v)), mn = Math.min(0, ...rows.map(r => r.v)), w = mx - mn || 1, z = -mn / w * 100;
  return `<div class="bars">${rows.map(r => `<div class="bar"><span>${esc(r.n)}<small>${esc(r.k || '')}</small></span><div class="ax" style="--z:${z}%"><i class="${r.v < 0 ? 'dn' : 'up'}" style="left:${r.v < 0 ? z + r.v / w * 100 : z}%;width:${Math.abs(r.v) / w * 100}%"></i></div><em>${esc(fmt(r.v))}</em></div>`).join('')}</div>`;
}
const cols = (a, h = 110) => { const m = Math.max(...a.map(x => x.v)) || 1; return `<div class="cols">${a.map(x => `<div><b>${esc(x.l)}</b><i style="height:${Math.max(x.v ? 3 : 0, x.v / m * h)}px"></i><span>${esc(x.k)}</span></div>`).join('')}</div>` };
const by = (f, k) => ST.map(s => ({ n: s.n, v: f(s), k: k(s) })).sort((a, b) => b.v - a.v);

// ---------- Rede ----------
function queue() {
  const q = [], r = rank().filter(x => x.l === 'c' && !D.acoes.some(a => a.s === x.s.id && open(a)));
  if (r.length) q.push(['', `${list(r.map(x => x.s.n))}: ${r.length > 1 ? 'críticas' : 'crítica'} e sem ação aberta`, 'Registrar ação', 'direct', r[0].s.id + '|0']);
  const lt = D.acoes.filter(late); if (lt.length) q.push(['a', `${list([...new Set(lt.map(a => byId[a.s].n))])}: ação passou do prazo`, 'Ver a ação', 'filter', 'abertas']);
  const st = D.fontes.filter(stale); if (st.length) q.push(['a', `${list(st.map(s => s.n))}: ${st.length > 1 ? 'dados atrasados' : 'dado atrasado'}`, 'Subir arquivo', 'tab', 'dados']);
  const no = ST.filter(s => !D.pessoas.some(p => p.on && p.r === 'g' && p.s === s.id)); if (no.length) q.push(['a', no.length === ST.length ? 'Nenhuma loja tem gerente liberado no Brain' : no.length > 3 ? `${no.length} lojas sem gerente liberado no Brain` : `Sem gerente liberado no Brain: ${list(no.map(s => s.n))}`, 'Ver acessos', 'tab', 'acessos']);
  return q;
}
function rede() {
  const q = queue(), r = rank(), c = r.filter(x => x.l === 'c'), cl = sum(ST, s => s.b.clientes[0]), cb = sum(ST, s => s.b.clientes[1]), da = sum(ST, s => s.dez[0]), db = sum(ST, s => s.dez[2]);
  const v = vs(BR.p[0], BR.p[1]), up = ST.filter(s => s.p[0] >= s.p[1]), y = vs(BR.ano[0], BR.ano[1]), dz = vs(da, db), rt = ST.filter(s => s.ret[0] < D.meta_ret).length;
  const wk = D.semanas.map((w, i) => { const a = sum(ST, s => s.rv[i][0]), b = sum(ST, s => s.rv[i][1]); return { v: 100 * a / b, l: br(100 * a / b, 1) + '%', k: 'S' + w } }), pk = wk.reduce((a, b) => b.v > a.v ? b : a);
  const cut = ST.filter(s => s.dez[1] !== ST.map(x => x.dez[1]).sort().at(-1));
  return hero(`Net Sales do ${D.per} ficou ${updown(v)} do Budget, e ${up.length === 0 ? 'nenhuma loja passou' : up.length === 1 ? 'só uma loja passou: ' + up[0].n : up.length + ' lojas passaram'}`, `BR Consolidated, as 9 lojas no período fechado em ${ate('res')}. No YTD, a rede está ${updown(y)} do Budget.`,
    kpis([['Net Sales', mi(BR.p[0]), `${sg(v)} vs Budget, ${sg(vs(BR.p[0], BR.p[2]))} vs 2025`], ['Traffic', br(BR.p[3]), `${sg(vs(BR.p[3], BR.p[4]))} vs Budget, ${sg(vs(BR.p[3], BR.p[5]))} vs 2025`], ['COGS', br(pc(BR, 6), 1) + '%', `de Net Sales. Budget ${br(pc(BR, 7), 1)}%`], ['EBITDAR Margin YTD', br(BR.mg[0], 1) + '%', `Budget ${br(BR.mg[1], 1)}%, 2025 ${br(BR.mg[2], 1)}%`]])) +
    `<section><h2>${q.length ? pl(q.length, 'ponto espera', 'pontos esperam') + ' uma decisão' : 'Nada espera uma decisão'}</h2>${q.length ? `<ul class="q">${q.map(x => `<li><i class="dot ${x[0]}"></i><b>${esc(x[1])}</b>${btn(x[3], x[4], x[2])}</li>`).join('')}</ul>` : '<p>Quando uma loja, uma ação ou um dado precisar de decisão, aparece aqui.</p>'}</section>
 <section class="tint"><h2>${esc(c.length ? `${list(c.map(x => x.s.n))} ${c.length > 1 ? 'pedem' : 'pede'} atenção primeiro` : 'Nenhuma loja crítica com esta conta')}</h2><ul>${(c.length ? c : r.slice(0, 3)).map(row).join('')}</ul><div class="acts">${btn('tab', 'lojas', 'Ver as 9 lojas e a conta')}</div></section>
 <section class="two"><section><h2>Net Sales vs Budget</h2>${real(`${D.per}, até ${ate('res')}`)}${dbar(by(s => vs(s.p[0], s.p[1]), s => mi(s.p[0])), sg)}</section>
 <section><h2>Traffic PTD: ${br(cl)} guests, ${updown(vs(cl, cb))} do Budget</h2>${real(`BOLT, In Dining, até ${ate('bolt')}`)}${dbar(by(s => vs(s.b.clientes[0], s.b.clientes[1]), s => br(s.b.clientes[0])), sg)}</section>
 <section><h2>Reservas de dezembro ${Math.abs(dz) < 2 ? 'empatam com 2025' : `${updown(dz)} de 2025`}: ${br(da)} contra ${br(db)}</h2>${real(`Tagme, atendidas até ${ate('tag')} contra os mesmos dias de 2025`)}${dbar(by(s => vs(s.dez[0], s.dez[2]), s => `${br(s.dez[0])} contra ${br(s.dez[2])}`), sg)}<p class="meta">${esc(cut.map(s => `${s.n} vai até ${s.dez[1]} nos dois anos. `).join(''))}Não inclui os pacotes de fim de ano.</p></section>
 <section><h2>${NUM[rt]} ${rt === 1 ? 'loja retém' : 'lojas retêm'} menos da metade da equipe</h2>${real(`retenção em 12 meses, ${D.per}. O traço marca a meta de ${D.meta_ret}%`)}<div class="bars">${by(s => s.ret[0], s => `${s.ret[1]} saídas`).map(x => `<div class="bar"><span>${esc(x.n)}<small>${esc(x.k)}</small></span><div class="ax"><i class="${x.v < D.meta_ret ? 'dn' : 'up'}" style="left:0;width:${+x.v}%"></i><u style="left:${+D.meta_ret}%"></u></div><em>${br(x.v, 0)}%</em></div>`).join('')}</div></section>
 <section><h2>EBITDAR Margin YTD vs Budget</h2>${real(`acumulado até o ${D.per}, diferença em p.p.`)}${dbar(by(s => s.mg[0] - s.mg[1], s => br(s.mg[0], 1) + '%'), v => sg(v, 1, ''))}</section>
 <section><h2>O pico de notas baixas foi na semana ${esc(pk.k.slice(1))}</h2>${real(`parte das avaliações com 1 a 3 estrelas, até ${ate('rev')}`)}${cols(wk)}<p class="meta">S${esc(D.semanas[0])} a S${esc(D.semanas.at(-1))} são as semanas do ano.</p></section></section>`;
}

// ---------- Lojas ----------
function row({ s, n, l }) {
  const o = D.acoes.filter(a => a.s === s.id && open(a)).length, g = sigs(s).slice(0, 3);
  return `<li class="store">${disc(n, l)}<div><h3><button type="button" data-a="shop" data-i="${esc(s.id)}">${esc(s.n)}</button></h3><p><span class="lv ${l}">${LV[l]}</span></p><ul class="sig">${g.map(x => `<li><span class="fig">${Math.round(x[0])}</span><span>${esc(sigT(x))}</span></li>`).join('') || '<li><span></span><span>Nenhum tema fora do limite.</span></li>'}</ul></div>
 <div class="side2"><p class="meta">${o ? pl(o, 'ação aberta', 'ações abertas') : 'Sem ação aberta'}</p><div class="acts" style="margin-top:6px">${btn('direct', s.id + '|0', 'Registrar ação', '', `aria-label="Registrar ação para ${esc(s.n)}"`)}</div></div></li>`;
}
const cell = (t, good, bad) => `<td class="${good ? 'g' : bad ? 'r' : ''}">${t}</td>`;
function lojas() {
  const r = rank(), c = r.filter(x => x.l === 'c'), w = ST.map(s => ({ s, v: -vs(s.ano[0], s.ano[1]) })).sort((a, b) => b.v - a.v).find(x => x.v > 10 && !x.s.sig.some(z => z[1] === 'Net Sales'));
  return hero(c.length ? `${pl(c.length, 'loja precisa', 'lojas precisam')} de atenção primeiro` : 'Nenhuma loja crítica com esta conta', 'A nota vai de 0 a 100 e é a média dos três maiores problemas de cada loja. Toque na loja para ver o resumo.') +
    `<section>${real(`resultado até ${ate('res')}, avaliações até ${ate('rev')}, reservas de novembro e iFood de outubro`)}<ul>${r.map(row).join('')}</ul></section>
 <section class="tint"><details id="calc" ${S.calc ? 'open' : ''}><summary>Como a conta é feita, e como discordar dela</summary><div><p>O Brain dá uma nota a cada problema para montar as três prioridades do gerente. Aqui, a criticidade é a média das três maiores notas da loja. Se só há um ou dois problemas, os que faltam contam zero.</p><p style="margin-top:8px"><b class="bad">Crítica</b> a partir de 75, <b class="mid">atenção</b> de 50 a 74 e <b class="good">estável</b> abaixo de 50. A média e os cortes são uma proposta. Desmarque um tema para ver a ordem sem ele, só na sua tela.</p>
 <div class="calc">${D.conta.map((t, i) => `<label for="t${i}"><input type="checkbox" id="t${i}" data-t="${esc(t[0])}" ${S.off.includes(t[0]) ? '' : 'checked'}><span>${esc(t[0])}<small>${esc(t[1])}</small></span></label>`).join('')}</div>
 <p style="margin-top:10px"><b>O que a conta não vê:</b> ela olha só o último período.${w ? ` ${esc(w.s.n)} está ${br(w.v, 1)}% abaixo do Budget no YTD, e isso não entra.` : ''} Os comentários dos clientes aparecem no resumo da loja, mas ficam fora da média.</p></div></details></section>
 <section><h2>As 9 lojas lado a lado</h2>${real('a data de cada coluna está no título')}<div class="scroll" tabindex="0" aria-label="Tabela das 9 lojas"><table><thead><tr><th class="name">Loja</th><th>Net Sales vs Budget<br>${esc(D.per)}</th><th>Traffic vs Budget<br>até ${ate('bolt')}</th><th>COGS, p.p.<br>${esc(D.per)}</th><th>Labor, p.p.<br>${esc(D.per)}</th><th>EBITDAR Margin, p.p.<br>YTD</th><th>Retenção<br>12 meses</th><th>Notas 1 a 3<br>4 semanas</th><th>Reservas vs 2025<br>dezembro</th></tr></thead><tbody>${r.map(({ s }) => { const a = vs(s.p[0], s.p[1]), b = vs(s.b.clientes[0], s.b.clientes[1]), c = pp(s, 6), d = pp(s, 9), e = s.mg[0] - s.mg[1], f = s.ret[0], g = low(s), h = vs(s.dez[0], s.dez[2]); return `<tr><td class="name">${esc(s.n)}</td>${cell(sg(a), a >= 0, a < -3)}${cell(sg(b), b >= 0, b < -3)}${cell(sg(c, 1, ''), c <= 0, c > .7)}${cell(sg(d, 1, ''), d <= 0, d > .7)}${cell(sg(e, 1, ''), e >= 0, e < -1)}${cell(br(f) + '%', f >= D.meta_ret, f < D.meta_ret)}${cell(br(g, 1) + '%', g < 4, g >= 4)}${cell(sg(h), h >= 0, h < -5)}</tr>` }).join('')}</tbody></table></div><p class="meta">As colunas em p.p. são a diferença contra o Budget. Verde está dentro do Budget ou da meta, vermelho passou do limite e o fundo neutro fica entre os dois.</p></section>`;
}
function loja() {
  const s = byId[shop], n = score(s), l = lvl(n), b = s.b, a = vs(s.p[0], s.p[1]), g = vs(s.p[3], s.p[4]), q = vs(b.clientes[0], b.clientes[1]), h = vs(s.dez[0], s.dez[2]), ac = D.acoes.filter(x => x.s === s.id), gm = D.pessoas.filter(p => p.r === 'g' && p.on && p.s === s.id), u = D.uso.lojas[s.id];
  const li = [[`COGS, ${D.per}`, br(pc(s, 6), 1) + '%', 'Budget ' + br(pc(s, 7), 1) + '%', pp(s, 6) > .7], [`Labor, ${D.per}`, br(pc(s, 9), 1) + '%', 'Budget ' + br(pc(s, 10), 1) + '%', pp(s, 9) > .7], ['Meat, R$/kg', 'R$ ' + br(b.carne_custo_kg[0], 2), 'Budget R$ ' + br(b.carne_custo_kg[1], 2), vs(...b.carne_custo_kg) > 2], ['Merchant Centric YTD', br(b.merchant_centric[0], 2), 'Target ' + br(b.merchant_centric[1], 2), b.merchant_centric[0] < b.merchant_centric[1]], ['Ecosure', br(b.ecosure[0], 1) + '%', 'Target ' + br(b.ecosure[1]) + '%', b.ecosure[0] < b.ecosure[1]], ['Retenção em 12 meses', br(s.ret[0], 0) + '%', `${s.ret[1]} saídas, limite do ano ${s.ret[2]}`, s.ret[0] < D.meta_ret], ['Reservas de dezembro', br(s.dez[0]), `${sg(h)} vs 2025, até ${s.dez[1]}`, h < -5]];
  return hero(s.n, `${s.c}. ${LV[l]}, nota ${Math.round(n)}. Net Sales do ${D.per} ficou ${updown(a)} do Budget, e Traffic, ${updown(g)}. As reservas de dezembro estão ${updown(h)} de 2025.`,
    `<div class="acts"><button type="button" class="b" data-a="tab" data-i="lojas">Voltar às lojas</button><label for="pick" style="flex:0 1 230px"><span style="position:absolute;clip-path:inset(50%)">Trocar de loja</span><select id="pick" style="margin:0">${ST.map(x => `<option value="${esc(x.id)}"${x === s ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</select></label></div>` +
    kpis([[`Net Sales no ${D.per}`, mi(s.p[0]), sg(a) + ' vs Budget'], [`Traffic PTD, até ${ate('bolt')}`, br(b.clientes[0]), `${sg(q)} vs Budget, ${sg(vs(b.clientes[0], b.clientes[2]))} vs 2025`], ['PPA PTD', 'R$ ' + br(b.ticket_medio[0], 2), sg(vs(b.ticket_medio[0], b.ticket_medio[1])) + ' vs Budget'], ['EBITDAR Margin YTD', br(s.mg[0], 1) + '%', `Budget ${br(s.mg[1], 1)}%, 2025 ${br(s.mg[2], 1)}%`]])) +
    `<section><h2>O que pesa na nota</h2><ul class="list">${s.sig.map((x, i) => `<li class="split"><div><h3>${esc(sigT(x))}</h3><p>${esc(sigE(x))}</p><p><b>${esc(x[5])}</b></p><p class="meta">${x[1] === 'Experiência' ? 'Fora da média' : S.off.includes(x[1]) ? 'Tema desmarcado' : 'Nota ' + Math.round(x[0])} · ${esc(x[6].replace(/ \(dezembro.*/, ''))}</p></div><div class="acts" style="margin-top:8px">${btn('direct', s.id + '|' + i, 'Registrar ação')}</div></li>`).join('')}</ul></section>
 <section class="two"><section><h2>Indicadores da loja</h2>${real(`${D.per} até ${ate('res')}, BOLT até ${ate('bolt')}`)}<ul class="list">${li.map(x => `<li style="display:flex;gap:12px;align-items:baseline;padding:9px 0"><span style="flex:1">${esc(x[0])}<br><span class="meta">${esc(x[2])}</span></span><b class="fig ${x[3] ? 'bad' : ''}" style="font-size:22px">${esc(x[1])}</b></li>`).join('')}</ul></section>
 <section><h2>Notas de 1 a 3 estrelas por semana</h2>${real(`avaliações até ${ate('rev')}`)}${cols(s.rv.map((w, i) => ({ v: w[0], l: br(w[0]), k: 'S' + D.semanas[i] })), 90)}<p class="meta">São ${br(sum(s.rv, w => w[0]))} de ${br(sum(s.rv, w => w[1]))} avaliações em ${s.rv.length} semanas.</p>
 <h2 style="margin-top:28px">Uso do Brain e ações</h2><p>${gm.length ? `Gerente liberado: ${esc(list(gm.map(p => p.n)))}. Usos em 7 dias: ${br(sum(u || []))}.` : 'Nenhum gerente desta loja está liberado no Brain.'}</p><ul class="list">${ac.map(actRow).join('') || '<li>Nenhuma ação registrada para esta loja.</li>'}</ul></section></section>`;
}

// ---------- Ações ----------
const STN = { aberta: ['Aberta', 'a'], feita: ['Feita', 'e'], cancelada: ['Cancelada', 'o'] };
const texto = a => `Oi! Um pedido para ${byId[a.s].n}: ${a.x}${/[.!?]$/.test(a.x) ? '' : '.'} Prazo: ${dm(fromIso(a.p))}. Consegue? Me responde por aqui.`;
function actRow(a) {
  const s = STN[a.st], lt = late(a);
  return `<li><h3>${esc(byId[a.s].n)}</h3><p>${esc(a.x)}</p><p class="meta"><i class="dot ${s[1]}" style="width:11px;height:11px;margin-right:5px"></i><b style="color:var(--ink)">${s[0]}</b> · ${a.st !== 'aberta' && a.m ? rel(a.m) : lt ? `<span class="bad">o prazo era ${dm(fromIso(a.p))}</span>` : 'prazo ' + rel(fromIso(a.p))} · registrada por ${esc(who(a.by))}, ${rel(a.t)}</p><div class="acts" style="margin-top:8px">${open(a) ? btn('copy', a.id, 'Copiar mensagem') + btn('st', a.id + '|feita', 'Marcar como feita') + btn('st', a.id + '|cancelada', 'Cancelar') : btn('st', a.id + '|aberta', 'Reabrir')}</div></li>`;
}
const DR = () => S.draft || (S.draft = { s: [], x: '', due: iso(today() + 3 * DAY) });
function acoes() {
  const d = DR(), o = D.acoes.filter(open), lt = D.acoes.filter(late).length, F = { abertas: open, feitas: a => a.st === 'feita', todas: () => true }, ls = D.acoes.filter(F[S.f]);
  return hero('Direcione as lojas', 'Uma ação é um pedido com prazo para uma ou mais lojas. A lista é a mesma para todos os Managers.') +
    `<section class="two"><section><h2>Nova ação</h2><div class="card"><p><b>O painel ainda não manda mensagem para o gerente.</b> Registre aqui, copie o texto pronto e mande pelo seu WhatsApp. Quando a loja responder, marque como feita.</p></div><form class="form" id="fa" style="margin-top:18px" novalidate><fieldset><legend class="lb">Para quais lojas</legend><div class="acts" style="margin-top:6px">${btn('pickS', 'todas', 'Todas')}${btn('pickS', 'criticas', 'Só as críticas')}${btn('pickS', '', 'Limpar')}</div><div class="chips">${ST.map(s => `<label class="chip" for="s-${esc(s.id)}"><input type="checkbox" id="s-${esc(s.id)}" data-s="${esc(s.id)}" ${d.s.includes(s.id) ? 'checked' : ''}>${esc(s.n)}</label>`).join('')}</div></fieldset>
 <label for="ax">O que fazer<textarea id="ax" maxlength="280">${esc(d.x)}</textarea></label><label for="ad">Prazo<input type="date" id="ad" value="${esc(d.due)}" min="${iso(today())}"></label><p class="err" id="ae" role="alert"></p><div class="acts" style="margin:0"><button class="b go">Registrar ação</button></div></form></section>
 <section><h2>${pl(o.length, 'ação aberta', 'ações abertas')}</h2>${lt ? `<p class="lead">${pl(lt, 'passou', 'passaram')} do prazo.</p>` : ''}<div class="acts" role="group" aria-label="Filtrar ações">${Object.keys(F).map(k => btn('f', k, { abertas: 'Abertas', feitas: 'Feitas', todas: 'Todas' }[k], '', `aria-pressed="${S.f === k}"`)).join('')}</div><ul class="list" style="margin-top:8px">${ls.map(actRow).join('') || '<li>Nada aqui agora.</li>'}</ul></section></section>
 <section class="tint"><h2>Regras do Brain</h2><p class="lead">${D.regras.length ? 'Toda resposta do Brain segue ' + (D.regras.length === 1 ? 'esta regra' : `estas ${D.regras.length} regras`) + '.' : 'Nenhuma regra ativa.'} Para mudar, mande no chat do Brain: “regra:” e a frase, ou “regras” para ver e apagar.</p><ul class="list" style="margin-top:6px">${D.regras.map(r => `<li><p>${esc(r.x)}</p><p class="meta">${r.s ? 'Só ' + esc(r.s) : 'Todas as lojas'}</p></li>`).join('')}</ul></section>`;
}

// ---------- Uso ----------
function uso() {
  const u = D.uso, w = sum(u.dias.slice(7), x => x[1]), pw = sum(u.dias.slice(0, 7), x => x[1]), gm = D.pessoas.filter(p => p.r === 'g' && p.on), at = Object.values(u.lojas).filter(a => sum(a) > 0).length, t0 = u.temas[0];
  return hero('Uso do Brain', 'Quanto e para quê o Brain é usado. O texto das conversas não aparece aqui.', kpis([['Usos em 7 dias', br(w), pw ? `${sg(w - pw, 0, '')} que nos 7 dias anteriores` : 'nenhum nos 7 dias anteriores'], ['Pessoas', br(u.pessoas30), 'usaram em 30 dias'], ['Lojas com uso', `${at} de ${ST.length}`, 'pelo gerente, em 7 dias'], ['Tema mais usado', t0 ? t0[0] : 'Nenhum', t0 ? `${t0[1]} de ${u.total30} usos em 30 dias` : 'sem uso em 30 dias']])) +
    `<section>${real('contagem das mensagens, fotos e botões mandados ao Brain, sem os testes automáticos')}${gm.length ? '' : `<div class="card"><p><b>O uso pelos gerentes ainda não começou.</b> Nenhum gerente de loja está liberado, então o que aparece aqui são os testes dos Managers.</p><div class="acts">${btn('tab', 'acessos', 'Liberar um gerente')}</div></div>`}</section>
 <section class="two"><section><h2>Uso por dia</h2><p class="lead">Últimos 14 dias, no horário de Brasília.</p>${w + pw ? cols(u.dias.map((x, i) => ({ v: x[1], l: x[1] || '', k: i % 2 ? +x[0].slice(8) : '' })), 120) : '<p>Nenhum uso nesses dias.</p>'}<p class="meta">Dia do mês, terminando hoje.</p></section>
 <section><h2>Uso por tema</h2><p class="lead">Últimos 30 dias, pelo assunto principal de cada mensagem.</p>${u.temas.length ? `<div class="bars">${u.temas.map(x => `<div class="bar"><span>${esc(x[0])}</span><div class="ax"><i style="left:0;width:${x[1] / Math.max(...u.temas.map(t => t[1])) * 100}%"></i></div><em>${br(x[1])}</em></div>`).join('')}</div>` : '<p>Nenhum uso nesses dias.</p>'}</section>
 <section><h2>Uso por loja</h2><p class="lead">Cada disco cheio é um dia com uso pelo gerente, nos últimos 7 dias.</p><ul class="list">${ST.map(s => { const a = u.lojas[s.id] || [0, 0, 0, 0, 0, 0, 0], g = gm.some(p => p.s === s.id); return `<li style="padding:10px 0"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b style="flex:1 1 130px">${esc(s.n)}</b>${g ? `<span class="days" role="img" aria-label="${a.filter(Boolean).length} de 7 dias com uso">${a.map(v => `<i class="dot ${v ? '' : 'o'}"></i>`).join('')}</span><b class="fig" style="font-size:22px;flex:none;width:1.8em;text-align:right">${br(sum(a))}</b>` : '<span class="meta">sem gerente liberado</span>'}</div></li>` }).join('')}</ul></section></section>`;
}

// ---------- Acessos ----------
function people() {
  const k = S.q.toLowerCase(), ls = D.pessoas.filter(p => (S.pf === 'todos' || S.pf === p.r || S.pf === 'off' && !p.on) && (!k || (p.n + ' ' + (byId[p.s]?.n || '') + ' ' + p.f).toLowerCase().includes(k)));
  return ls.map(p => `<li${S.conf === p.id ? '' : ' class="split"'}><div><h3>${esc(p.n)}</h3><p>${ROLE[p.r]}${p.s ? ', ' + esc(byId[p.s]?.n) : ', vê as 9 lojas'}</p><p class="meta">Celular ${esc(p.f)} · <i class="dot ${!p.on ? '' : p.in ? 'e' : 'a'}" style="width:11px;height:11px;margin:0 3px"></i>${!p.on ? 'Suspenso' : p.in ? 'Com acesso' : 'Liberado, ainda não entrou'} · ${p.pl ? 'vê o financeiro' : 'não vê o financeiro'}</p></div>
 ${S.conf === p.id ? `<div class="card"><p><b>Suspender ${esc(p.n)}?</b> O Brain para de responder a esse número na próxima mensagem. Dá para reativar depois.</p><div class="acts">${btn('on', p.id + '|0', 'Sim, suspender', 'no')}${btn('conf', '', 'Manter')}</div></div>` : `<div class="acts" style="margin-top:8px">${p.r === 'g' ? btn('pl', p.id + '|' + (p.pl ? 0 : 1), p.pl ? 'Esconder financeiro' : 'Mostrar financeiro') : ''}${p.on ? btn('conf', p.id, 'Suspender') : btn('on', p.id + '|1', 'Reativar')}</div>`}</li>`).join('') || '<li>Ninguém com esse filtro.</li>';
}
function acessos() {
  const on = D.pessoas.filter(p => p.on), noG = ST.filter(s => !on.some(p => p.r === 'g' && p.s === s.id)), P = S.p, x = P.r === 'x';
  const M = [['Ver resultados', 'As 9 lojas', 'Só a dele'], ['Falar com o Brain', 'Sim', 'Sim'], ['Entrar neste painel', 'Por e-mail liberado', 'Não'], ['Registrar ações', 'Sim', 'Não'], ['Mudar regras do Brain', 'Sim, no chat', 'Não'], ['Liberar e suspender pessoas', 'Sim', 'Não'], ['Subir dados', 'Sim', 'Não'], ['Ler conversas dos outros', 'Não', 'Não']];
  return hero('Quem pode falar com o Brain', `${pl(on.length, 'número liberado', 'números liberados')}. Quem não está na lista não recebe resposta.${noG.length === ST.length ? ' Nenhuma loja tem gerente liberado ainda.' : noG.length > 4 ? ` ${noG.length} lojas ainda não têm gerente liberado.` : noG.length ? ` Sem gerente liberado: ${list(noG.map(s => s.n))}.` : ' As 9 lojas têm gerente liberado.'}`) +
    `<section class="two"><section><h2>Liberar um número</h2><p class="lead">Vale na hora, no Brain de verdade. Nenhuma mensagem é enviada: a pessoa entra quando abrir o Brain e confirmar o próprio número.</p><form class="form" id="fp" style="margin-top:14px" novalidate><label for="pn">Nome<input id="pn" autocomplete="off" maxlength="60" value="${esc(P.n)}"></label><label for="pp">Celular com DDD<input id="pp" inputmode="tel" autocomplete="off" maxlength="20" placeholder="DDD e 9 dígitos" value="${esc(P.f)}"></label><div class="row2"><label for="pr">Nível<select id="pr"><option value="g">Gerente de loja</option><option value="x"${x ? ' selected' : ''}>Manager</option></select></label><label for="pl">Loja<select id="pl" ${x ? 'disabled' : ''}><option value="">Escolha a loja</option>${ST.map(s => `<option value="${esc(s.id)}"${P.s === s.id ? ' selected' : ''}>${esc(s.n)}</option>`).join('')}</select></label></div><label class="ck" for="pf"><input type="checkbox" id="pf" ${x || P.pl ? 'checked' : ''} ${x ? 'disabled' : ''}><span>Pode ver Net Sales, COGS, Labor e EBITDAR</span></label><p class="err" id="pe" role="alert"></p><div class="acts" style="margin:0"><button class="b go">Liberar número</button></div></form></section>
 <section><h2>O que cada nível pode</h2><p class="lead">O financeiro do gerente de loja se liga e desliga por pessoa.</p><div class="scroll"><table><thead><tr><th style="text-align:left">Pode</th><th>Manager</th><th>Gerente de loja</th></tr></thead><tbody>${M.map(m => `<tr><td style="text-align:left;white-space:normal">${m[0]}</td><td class="${m[1] !== 'Não' ? 'g' : ''}" style="white-space:normal">${m[1]}</td><td class="${m[2] === 'Sim' ? 'g' : ''}">${m[2]}</td></tr>`).join('')}</tbody></table></div></section></section>
 <section class="tint"><h2>Pessoas no Brain</h2><div class="acts" role="group" aria-label="Filtrar pessoas">${[['todos', 'Todos'], ['g', 'Gerentes'], ['x', 'Managers'], ['off', 'Suspensos']].map(([k, n]) => btn('pf', k, n, '', `aria-pressed="${S.pf === k}"`)).join('')}</div><label for="ps" style="margin-top:12px;max-width:420px">Buscar por nome, loja ou final do celular<input id="ps" type="search" autocomplete="off" value="${esc(S.q)}"></label><ul class="list" id="pp-list" style="margin-top:8px">${people()}</ul></section>
 <section class="two"><section><h2>Quem entra neste painel</h2><p class="lead">Só estes e-mails, com um código a cada entrada. Para incluir ou tirar alguém, fale com a MUBB.</p><ul class="list" style="margin-top:6px">${D.painel.map(p => `<li style="padding:10px 0"><b style="overflow-wrap:anywhere">${esc(p.e)}</b><p class="meta">${p.u ? `último uso ${rel(p.u)}, ${hm(p.u)}` : 'ainda não entrou'}</p></li>`).join('')}</ul></section>
 <section><h2>Registro</h2><p class="lead">Quem entrou, viu, subiu ou mudou, e quando. Ninguém edita nem apaga.</p><ul class="list" style="margin-top:6px">${D.registro.map(l => `<li style="padding:9px 0;overflow-wrap:anywhere"><b>${esc(who(l.e))}</b> ${esc(l.x)} <span class="meta">${rel(l.t)}, ${hm(l.t)}</span></li>`).join('') || '<li>Nada registrado ainda.</li>'}</ul></section></section>`;
}

// ---------- Dados ----------
const FS = a => a.ok ? ['e', 'No Brain'] : a.sub ? ['o', 'Trocado por um envio mais novo'] : ['a', 'Recebido, ainda fora do Brain'];
function dados() {
  const st = D.fontes.filter(stale), f = src(S.src);
  return hero(st.length ? `${pl(st.length, 'fonte está atrasada', 'fontes estão atrasadas')}` : 'As fontes estão em dia', 'Até as conexões automáticas existirem, os arquivos entram por aqui.') +
    `<section id="upz"><h2>Subir arquivos</h2><div class="card"><p><b>Subir não atualiza os números na hora.</b> O arquivo chega em uma área privada, a MUBB confere e carrega. Só então ele muda este painel e as respostas do Brain. Abaixo você vê em que ponto cada um está.</p></div>
 <div class="acts" role="group" aria-label="Tipo de arquivo" style="margin-top:18px">${D.fontes.map(s => btn('src', s.id, s.n, '', `aria-pressed="${S.src === s.id}"`)).join('')}${btn('src', 'outro', 'Outro', '', `aria-pressed="${S.src === 'outro'}"`)}</div>
 ${S.src ? `<p class="meta" style="margin-top:8px">${f ? `Formato esperado: ${esc(f.f)}.` : 'Qualquer outro relatório que ajude o Brain.'}</p><button type="button" class="drop" id="drop" data-a="file"><b>Escolher arquivos${f ? ' de ' + esc(f.n) : ''}</b><span class="meta">ou arraste para cá. CSV, Excel, PDF, ZIP, JSON ou Parquet, até 50 MB cada</span></button>` : '<p style="margin-top:12px">Escolha primeiro o tipo do arquivo.</p>'}
 <ul class="list files" id="fila">${fila()}</ul><p class="meta" style="margin-top:12px">Não suba nome, e-mail nem telefone de clientes.</p></section>
 <section class="tint"><h2>O que o Brain sabe hoje</h2><div class="src">${D.fontes.map(s => { const l = stale(s), n = age(s); return `<div class="card"><h3>${esc(s.n)}</h3><p class="fig">${s.ate ? 'até ' + dm(fromIso(s.ate)) : 'data não informada'}</p>${n === null ? '' : `<p><i class="dot ${l ? '' : 'e'}" style="margin-right:6px;width:11px;height:11px"></i><b class="${l ? 'bad' : 'good'}">${l ? 'Atrasado' : 'No prazo'}</b>, ${pl(n, 'dia', 'dias')} de idade</p>`}<p class="meta">${esc(s.q)}. Alimenta ${esc(s.u)}.</p></div>` }).join('')}</div></section>
 <section><h2>Arquivos recebidos</h2>${D.arquivos.length ? `<ul class="list files">${D.arquivos.map(a => { const s = FS(a); return `<li><b>${esc(a.n)}</b><span class="meta"><i class="dot ${s[0]}" style="width:11px;height:11px;margin-right:5px"></i>${s[1]} · ${dm(a.t)} · ${a.kb > 1023 ? br(a.kb / 1024, 1) + ' MB' : br(a.kb) + ' KB'}</span></li>` }).join('')}</ul>` : '<p>Nenhum arquivo ainda.</p>'}</section>`;
}
const fila = () => S.fila.map(x => `<li><b>${esc(x.n)}</b><span class="meta ${x.c || ''}">${esc(x.t)}</span></li>`).join('');
const pinta = () => { if ($('fila')) $('fila').innerHTML = fila() };
const safe = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').slice(-150);
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}` };
async function subir(files) {
  const s = S.src; if (!D || !s || busy) return; busy = true; let ok = 0;
  for (const f of Array.from(files)) {
    const it = { n: f.name, t: 'enviando…' }; S.fila.unshift(it); pinta(); lastUse = Date.now();
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (!TYPES[ext]) { it.t = 'tipo não aceito'; it.c = 'bad'; pinta(); continue }
    if (!f.size || f.size > MAX) { it.t = f.size ? 'passa de 50 MB: divida ou mande em ZIP' : 'arquivo vazio'; it.c = 'bad'; pinta(); continue }
    const name = `${stamp()}_${s}__${safe(f.name)}`, { error } = await sb.storage.from(BUCKET).upload(`${uid}/${name}`, f, { contentType: TYPES[ext], upsert: false });
    if (!D) return void (busy = false);
    if (error) { it.t = 'não foi enviado, tente de novo'; it.c = 'bad' } else { it.t = 'recebido'; it.c = 'good'; ok++; try { await rpc('painel_envio', { nome: name, fonte: s }) } catch (e) { if (e.message === 'fim') return void (busy = false) } }
    pinta();
  }
  busy = false; if (ok) { try { await carregar(); draw() } catch { } toast(`${pl(ok, 'arquivo recebido', 'arquivos recebidos')}. Entra no Brain depois da conferência.`) }
}

// ---------- telas e toques ----------
const TABS = { rede: ['Rede', rede], lojas: ['Lojas', lojas], acoes: ['Ações', acoes], uso: ['Uso<u> do Brain</u>', uso], acessos: ['Acessos', acessos], dados: ['Dados', dados] };
function draw(top) {
  if (!D) return;
  const f = document.activeElement, k = f && f.dataset && f.dataset.a ? `[data-a="${f.dataset.a}"][data-i="${CSS.escape(f.dataset.i || '')}"]` : f && f.id && $('main').contains(f) ? '#' + CSS.escape(f.id) : '';
  $('nav').innerHTML = Object.keys(TABS).map(t => `<button type="button" data-a="tab" data-i="${t}" ${t === (tab === 'loja' ? 'lojas' : tab) ? 'aria-current="page"' : ''}>${TABS[t][0]}</button>`).join('');
  $('main').innerHTML = tab === 'loja' ? loja() : TABS[tab][1]();
  if (top) { scrollTo(0, 0); $('main').focus({ preventScroll: true }) } else if (k) document.querySelector(k)?.focus({ preventScroll: true });
}
function go(t) { const h = '#' + t; if (location.hash === h) route(); else location.hash = h }
function route() { if (!D) return; const h = location.hash.slice(1), m = h.match(/^loja-([a-z-]+)$/), id = m && m[1].replace(/-/g, '_'); S.conf = ''; if (id && Object.hasOwn(byId, id)) { tab = 'loja'; shop = id } else tab = Object.hasOwn(TABS, h) ? h : 'rede'; draw(1) }
const act = id => D.acoes.find(a => a.id === +id);
const ACT = {
  out: () => sair('Você saiu.'), tab: go, shop: i => go('loja-' + i.replace(/_/g, '-')), novaAcao: () => { go('acoes') },
  direct: i => { const [s, n] = i.split('|'), l = +n || tab === 'loja' ? byId[s].sig[+n] : sigs(byId[s])[0] || byId[s].sig[0]; S.draft = { s: [s], x: l[5], due: iso(today() + 3 * DAY) }; go('acoes') },
  filter: f => { S.f = f; go('acoes') }, f: k => { S.f = k; draw() }, pf: k => { S.pf = k; draw() },
  pickS: k => { DR().s = k === 'todas' ? ST.map(s => s.id) : k ? rank().filter(x => x.l === 'c').map(x => x.s.id) : []; draw() },
  copy: i => { const t = texto(act(i)); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Mensagem copiada. Cole no WhatsApp do gerente.'), () => toast(t)) },
  st: async i => { const [a, st] = i.split('|'); if (await gravar('painel_acao_muda', { id: +a, situacao: st }, { feita: 'Ação marcada como feita.', cancelada: 'Ação cancelada.', aberta: 'Ação reaberta.' }[st])) draw() },
  conf: i => { S.conf = i; draw() },
  on: async i => { const [p, v] = i.split('|'); S.conf = ''; await gravar('painel_pessoa_muda', { id: p, campo: 'on', valor: v === '1' }, v === '1' ? 'Acesso reativado.' : 'Acesso suspenso.'); draw() },
  pl: async i => { const [p, v] = i.split('|'); await gravar('painel_pessoa_muda', { id: p, campo: 'pl', valor: v === '1' }, v === '1' ? 'Essa pessoa passa a ver o financeiro.' : 'Essa pessoa deixa de ver o financeiro.'); draw() },
  src: i => { S.src = i; draw() }, file: () => $('file').click()
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && Object.hasOwn(ACT, b.dataset.a) && (D || b.dataset.a === 'out')) ACT[b.dataset.a](b.dataset.i) });
document.addEventListener('toggle', e => { if (e.target.id === 'calc') S.calc = e.target.open }, true);
document.addEventListener('input', e => { const t = e.target; if (!D) return; if (t.id === 'ax') DR().x = t.value; else if (t.id === 'ad') DR().due = t.value; else if (t.id === 'ps') { S.q = t.value; $('pp-list').innerHTML = people() } else if (t.id === 'pn') S.p.n = t.value; else if (t.id === 'pp') S.p.f = t.value });
document.addEventListener('change', e => {
  const t = e.target; if (!D) return;
  if (t.id === 'file') { subir(t.files); t.value = '' }
  else if (t.dataset.s) { const d = DR(); d.s = t.checked ? [...d.s, t.dataset.s] : d.s.filter(x => x !== t.dataset.s) }
  else if (t.dataset.t) { S.off = t.checked ? S.off.filter(x => x !== t.dataset.t) : [...S.off, t.dataset.t]; S.calc = true; draw() }
  else if (t.id === 'pick') ACT.shop(t.value); else if (t.id === 'pl') S.p.s = t.value; else if (t.id === 'pf') S.p.pl = t.checked; else if (t.id === 'pr') { S.p.r = t.value; draw() }
});
document.addEventListener('submit', async e => {
  if (!D) return; e.preventDefault();
  if (e.target.id === 'fa') { const d = DR(); if (!d.s.length) return void ($('ae').textContent = 'Escolha pelo menos uma loja.'); if (await gravar('painel_acao_nova', { lojas: d.s, texto: d.x, prazo: d.due || null }, `Ação registrada para ${pl(d.s.length, 'loja', 'lojas')}. Copie a mensagem e mande ao gerente.`, 'ae')) { S.draft = null; S.f = 'abertas'; draw() } }
  else if (e.target.id === 'fp') { const p = S.p; if (await gravar('painel_pessoa_nova', { nome: p.n, fone: p.f, nivel: p.r, loja: p.r === 'g' ? p.s || null : null, financeiro: p.r === 'x' || p.pl }, `${p.n.trim()} já pode falar com o Brain.`, 'pe')) { S.p = vazio().p; draw() } }
});
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(t => document.addEventListener(t, e => { const z = $('drop'); e.preventDefault(); if (!z) return; z.classList.toggle('over', (t === 'dragenter' || t === 'dragover') && z.contains(e.target)); if (t === 'drop' && z.contains(e.target)) subir(e.dataTransfer.files) }));
addEventListener('hashchange', route);
abrir();
})();
