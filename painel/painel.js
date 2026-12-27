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
const { NA, ok, br, rs, rs0, rs2, mi, curto, escala, pct: pc1, nota: est, sg, sgm, marcas, eixo, tom, POLARIDADE } = window.PAINEL_FORMATO;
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
const vazio = () => ({ off: [], calc: false, f: 'abertas', pf: 'todos', conf: '', src: '', q: '', fila: [], p: { n: '', f: '', r: 'g', s: '', pl: false }, abre: {}, op: null, cols: false, ord: ['ns', 1], hz: '0', chat: [], pensa: '', todosAl: false, txt: '', ex: [], met: 'ns', vis: 'res', cm: { res: 'nb', cus: 'ed', cli: 'nt' }, cl: {}, aba: '', tela: '', ctx: '', fo: null, fr: '' });
let S = vazio();

function use(d, v) {
  D = d; V = v; ST = d.lojas; BR = d.brasil; byId = Object.fromEntries(ST.map(s => [s.id, s]));
  IX = {}; V.pl.l.forEach((l, i) => { if (l[3] === 0) IX[l[2]] = i });
  // A sugestão de Net Sales diz o que mais faltou: Traffic ou PPA.
  for (const s of ST) for (const x of s.sig) if (x[1] === 'Retenção') x[4] = String(x[4] ?? '').replace(/limite de (\d+)\.$/, (t, n) => `teto de ${br(tetoP([0, 0, 0, +n]))} até o ${D.per} (${n} no ano).`);
  for (const s of ST) for (const x of s.sig) if (x[1] === 'Net Sales') x[5] = pesoTraffic(s) >= .5 ? 'O buraco é mais de Traffic que de PPA. Ataque os dias e horários mais fracos e confirme as reservas da semana.' : 'O buraco é mais de PPA que de Traffic. Trabalhe bebida, vinho e sobremesa na mesa.';
}
const pesoTraffic = s => vs(s.p[3], s.p[4]) / vs(s.p[0], s.p[1]);

// ---------- pedidos ao servidor ----------
const ERR = { texto_invalido: 'Escreva o que a loja deve fazer, em até 280 letras.', prazo_invalido: 'Escolha um prazo de hoje em diante.', loja_invalida: 'Escolha a loja.', nome_invalido: 'Escreva o nome.', fone_invalido: 'O celular precisa de DDD e 9 dígitos, começando por 9.', fone_repetido: 'Esse número já está na lista.', ultimo_manager: 'Este é o último Manager com acesso ao Brain, então não dá para suspender.', muitas_mudancas: 'Foram muitas mudanças seguidas. Espere alguns minutos.', ia_desligada: 'As respostas ainda estão desligadas.', ia_limite_pessoa: 'Você chegou ao limite de perguntas das últimas 24 horas.', ia_limite_total: 'O painel chegou ao limite de perguntas das últimas 24 horas.' };
async function negado(code, msg) {
  if (msg === 'cadastro_fechado') { show('g-esp'); await fechar(); throw new Error('fim') }
  if (code === 'PT403') { show('g-no'); await fechar(); throw new Error('fim') }
  if (msg === 'falta_segundo') { await fechar(true); await segundo(); throw new Error('fim') }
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
const PARTS = ['g-wait', 'g-email', 'g-code', 'g-app', 'g-cad', 'g-esp', 'g-no'];
function show(id) { $('gate').classList.toggle('cod', id === 'g-code' || id === 'g-app'); $('app').hidden = true; $('gate').hidden = false; PARTS.forEach(p => { $(p).hidden = p !== id; $(p).querySelectorAll('[data-cod]').forEach(c => { c.autocomplete = p === id ? 'one-time-code' : 'off' }) }) } // só o campo à vista pede o código ao celular
const gmsg = (t, bad) => { $('g-msg').textContent = t || ''; $('g-msg').className = 'msg' + (bad ? ' err' : '') };
async function fechar(fica) {
  D = V = BR = null; ST = []; byId = {}; IX = {}; TB = {}; CH = {}; S = vazio(); uid = ''; desenhaFolha(); trava(false); clearTimeout(timer);
  for (const i of ['main', 'nav', 'filtros', 'ia', 'pop', 'tip', 'toast', 'who', 'ini', 'bt-ia', 'extras', 'tn']) $(i).textContent = '';
  for (const i of ['ia', 'pop', 'tip', 'toast', 'veu']) $(i).hidden = true;
  document.querySelectorAll('.abre,.tour').forEach(e => e.dispatchEvent(new Event('fecha-ja'))); document.body.className = ''; delete document.documentElement.dataset.theme;
  document.title = 'Painel de gestão'; $('code').value = $('acode').value = $('ccode').value = ''; limpaQr();
  if (fica) return; // falta só o segundo código: a tela esvazia e a sessão continua
  try { await sb.auth.signOut({ scope: 'local' }) } catch { }
  try { sessionStorage.removeItem('painel-sessao') } catch { }
}
async function sair(msg) { show('g-email'); gmsg(msg); await fechar(); if (location.hash) history.replaceState(null, '', location.pathname) }
async function abrir() {
  show('g-wait'); gmsg('');
  const { data } = await sb.auth.getSession();
  if (!data.session) return show('g-email');
  await segundo();
}
async function entra() {
  const { data } = await sb.auth.getSession(); if (!data.session) return show('g-email');
  uid = data.session.user.id; gmsg('');
  pintaTema(temaEscuro()); $('gate').hidden = true; $('app').hidden = false; $('filtros').textContent = ''; $('main').innerHTML = esqueleto();
  try { await carregar() } catch (e) { if (e.message !== 'fim') falhou(e.message); return }
  lastUse = Date.now(); warned = false;
  $('who').textContent = D.eu; $('ini').textContent = D.eu.slice(0, 1).toUpperCase(); document.title = D.marca;
  $('bt-ia').innerHTML = `<i class="sbl"></i><span><u>${esc(D.marca)} </u>IA</span>`; $('bt-ia').setAttribute('aria-label', D.marca + ' IA');
  route(); extras(); if (window.JA_VIU && !JA_VIU(VIU)) abertura();
}
// ---------- primeiro acesso: abertura e tour. Só textos: nenhum número aparece aqui, e o que está ligado ou em breve vem do servidor ----------
const VIU = 'painel-abertura-1';
async function abertura() {
  const M = D.marca, q = ST.length, tg = !!canal('tg')?.on, wa = !!canal('wa')?.on, on = ligados(), G = [0, 1.62, 0], T = [-.7, -.98, 0], W = [.7, -.98, 0], cima = [0, .5, 0], baixo = [0, -.48, 0];
  const lj = ST.map((_, i) => { const x = -1.2 + 2.4 * i / Math.max(1, q - 1); return [x, -1.62 - .2 * (1 - (x / 1.2) ** 2), 0] }), fontes = [['Resultado', -1.02, .98], ['Reservas', 0, 1.42], ['Avaliações', 1.02, .98], ['iFood', -1.05, -.92], ['Equipe', 0, -1.3], ['Site e mídia', 1.05, -.92]];
  const meio = (a, b, dx = 0, dy = 0) => [(a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2 + dy, .25], vias = [];
  fontes.forEach(([, x, y], i) => vias.push([[x, y, 0], meio([x, y], [0, 0], y * .35, -x * .25), [x * .3, y * .3, 0], 0, 3, i / 9]));
  for (const [C, lig, s] of [[T, tg, -1], [W, wa, 1]]) { lj.forEach((l, i) => vias.push([l, meio(l, C, 0, -.12), C, lig ? 1 : 5, lig ? 1 : 0, i / q], ...(lig ? [[C, meio(l, C, 0, -.12), l, 2, 1, i / q + .4]] : []))); vias.push([C, meio(C, baixo, s * .12, -.12), baixo, lig ? 1 : 5, lig ? 4 : 0], ...(lig ? [[baixo, meio(C, baixo, s * .12, -.12), C, 2, 4, .5]] : [])) }
  vias.push([G, [-.22, 1, .2], cima, 3, 3], [cima, [.22, 1, .2], G, 4, 3]);
  const r = await ABERTURA({
    nome: 'Conheça o ' + M, vias, nos: [
      ...fontes.map(([t, x, y]) => ({ x, y, t, c: y > 0 ? 'cima' : '', em: [1] })), { x: G[0], y: G[1], t: 'Você', c: 'gr cima', em: [3] },
      { x: T[0], y: T[1], t: 'Telegram', s: tg ? 'Ligado' : 'Em breve', c: 'esq gr' + (tg ? '' : ' off'), em: [2, 3] }, { x: W[0], y: W[1], t: 'WhatsApp', s: wa ? 'Ligado' : 'Em breve', c: 'dir gr' + (wa ? '' : ' off'), em: [2, 3] },
      ...lj.map(([x, y], i) => ({ x, y, t: i === q >> 1 ? 'Gerentes das lojas' : '', c: 'pq', em: [2, 3] }))],
    cenas: [
      { t: `Este é o ${M}.`, p: `O segundo cérebro da empresa. Ele junta os dados das ${q} lojas e ajuda cada pessoa a decidir o próximo passo.`, z: 1.42 },
      { t: 'Tudo o que a rede sabe, em um lugar só.', p: 'Todo número mostra de onde veio e até que dia vai.', z: 1.02, b: .8, g: [0], y: .06, extra: () => { const d = document.createElement('div'); for (const [a, b] of [['Fase 1, hoje', 'Arquivos enviados à mão.'], ['Próximas fases', 'Tudo automático, em tempo real.']]) { const x = document.createElement('div'), n = document.createElement('b'), t = document.createElement('span'); x.className = 'ab-h'; n.textContent = a; t.textContent = b; x.append(n, t); d.append(x) } return d } },
      { t: 'Cada gerente conversa com ele pelo celular.', p: `Pergunta como falaria com um colega e vê só a própria loja. ${on.length ? `Hoje a conversa é pelo ${list(on)}.` : 'A conversa no chat chega em breve.'}${on.length && !wa ? ' O WhatsApp chega em breve.' : ''}`, y: -.72, z: 1.12, b: .72, g: [1, 2, 5] },
      { filme: true, aviso: 'Cena ilustrativa', y: -1.7, z: 5, b: .72, br: .3, g: [], t: 'Um dia na loja, com a IA ao lado do gerente.', p: 'Com a loja fechada, a IA separa as prioridades. No turno, o aviso chega, o gerente decide, orienta o time e o cliente é bem atendido. Os avisos automáticos chegam em breve.', batidas: [
        { em: 'noite', t: 'A loja fecha. A IA continua.', p: 'Ela lê o dia que passou e separa o que importa para amanhã.', c: { k: 'lista', t: 'Prioridades de amanhã', l: ['Reservas do almoço', 'Avaliações da semana', 'Equipe do pico'] } },
        { em: 'abre', t: 'A casa abre com o foco do dia pronto.', p: 'Os clientes chegam, e o gerente já sabe onde olhar primeiro.' },
        { em: 'pulso', t: 'O aviso chega no pulso.', p: 'O relógio mostra a mesma mensagem do celular. Os avisos automáticos chegam em breve.', c: { k: 'pulso', em: 'pulso', alto: 1, de: M, t: 'O salão vai encher', x: 'Reforce os passadores na entrada.' } },
        { em: 'fone', t: 'O insight já vem com o que fazer.', p: 'O motivo, a ação sugerida e um toque para assumir a tarefa.', c: { k: 'fone', em: 'fone', alto: 1, de: 'Exemplo de conversa', x: 'Clientes pediram mais atenção no pico.', a: 'Sugestão: mais um passador nas mesas da entrada.', ok: 'Vou fazer' } },
        { em: 'pc', t: 'No computador, a visão completa.', p: 'Vendas, reservas, avaliações e equipe da loja, lado a lado.', c: { k: 'tela', em: 'pc', baixo: 1, lado: 'dir', t: 'A loja no caminho da meta', x: 'Exemplo, sem dados reais' } },
        { em: 'orienta', t: 'A gestão volta para o salão.', p: 'O gerente orienta o time com a prioridade clara.', c: { k: 'fala', em: 'cab', x: 'Vamos reforçar as mesas da entrada?' } },
        { em: 'serve', t: 'O cliente é bem atendido.', p: 'Carne na hora, mesa cuidada e o gerente por perto.' },
        { em: 'meta', t: 'E a meta fica mais perto.', p: 'Um funcionário de IA ao lado de cada gerente, 24 horas por dia.', c: { k: 'meta', lado: 'dir', t: 'Meta do dia', x: 'Exemplo' } }] },
      { t: 'E você comanda tudo daqui.', p: 'Veja onde agir, mande a tarefa para a loja e acompanhe a resposta. O Brain sugere, a decisão é sua.', y: -.1, z: .98, b: .72, g: [1, 2, 3, 4, 5] }],
    fim: [['tour', 'Conhecer as funções'], ['painel', 'Ir direto ao painel']]
  });
  if (!D || r === 'sair') return; JA_VIU(VIU, 1); if (r === 'tour') setTimeout(tour, 700); else toast(`Para rever a abertura ou o tour, ${noGuia()}.`);
}
const noGuia = () => IAC.matches ? 'toque no botão de play, no alto, ao lado do fundo claro e escuro' : 'use o botão Guia, no alto';
async function tour() {
  if (!D) return; const volta = { ...F }; if (F.v !== 'visao' || F.loja !== 'brasil_total' || S.tela) { S.tela = ''; vai({ v: 'visao', loja: 'brasil_total' }); await new Promise(r => setTimeout(r, 80)) } S.abre.ia = false; desenhaIA(); fechaTudo();
  const g = Object.keys(D.recebe || {}).length, cel = IAC.matches;
  await TOUR([
    { q: '#main .ab0 h1', t: 'A resposta vem primeiro', p: 'Toda tela abre com uma frase que já diz o resultado. O detalhe fica logo abaixo.' },
    { q: '#aten', t: 'O que pede você hoje', p: 'As lojas mais críticas ficam no alto. Toque na loja para ver a conta e o que fazer.' },
    { q: cel ? '#filtros .rec' : '#filtros', t: 'Escolha o que quer ver', p: 'Rede ou uma loja, período e comparação. A tela inteira acompanha.' },
    { q: '#bt-ia', t: `Pergunte ao ${D.marca}`, p: 'Escreva como falaria. A resposta traz os números usados, a fonte e as ressalvas.' },
    { q: `#nav [data-i="acoes"]`, t: 'Mande tarefas para as lojas', p: g ? 'A tarefa chega ao gerente pelo Telegram, e a resposta dele volta para cá.' : 'A tarefa vai para o gerente pelo Telegram, e a resposta volta para cá. Falta liberar o primeiro gerente, em Acessos.' },
    { q: cel ? '#bt-mais' : '#nav [data-i="uso"]', t: cel ? 'O resto mora em Mais' : 'Acompanhe e administre', p: `${cel ? 'Reservas, Equipe, ' : ''}Uso do Brain, Acessos e Arquivos. Para rever este tour, ${noGuia()}.` }]);
  if (D && (volta.v !== F.v || volta.loja !== F.loja)) vai(volta); // quem revê o tour volta para a tela e a loja em que estava
}

// Fundo claro ou escuro, à escolha de quem usa. Começa claro. Só esta escolha fica guardada, e só neste aparelho.
const FUNDO = 'painel-fundo', temaEscuro = () => { try { return localStorage.getItem(FUNDO) === 'escuro' } catch { return document.documentElement.dataset.theme === 'dark' } };
function pintaTema(e) {
  if (e) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
  const b = $('bt-tema'), n = e ? 'Fundo claro' : 'Fundo escuro'; b.innerHTML = `${ico(e ? 'sol' : 'lua')}<span>${n}</span>`; b.setAttribute('aria-label', 'Mudar para ' + n.toLowerCase()); b.title = 'Mudar para ' + n.toLowerCase();
}
// Segundo código. Quem decide é o servidor, em cada pedido: esta tela só pergunta qual é o próximo passo.
let fator = '', erra = 0;
function limpaQr() { fator = ''; $('qr').removeAttribute('src'); $('qr-a').removeAttribute('href'); $('qr-k').textContent = ''; $('qr-c').textContent = 'Copiar a chave' }
async function segundo() {
  show('g-wait'); gmsg(''); let r;
  try { r = await rpc('painel_passo') } catch (e) { if (e.message !== 'fim') { show('g-email'); gmsg(e.message, 1) } return }
  erra = 0;
  if (r.p === 'ok') return entra();
  if (r.p === 'codigo') { limpaQr(); fator = r.f; $('lost-t').hidden = true; show('g-app'); FOCA_CODIGO($('acode')); return }
  if (r.p === 'cadastrar') return cadastra();
  if (r.p === 'aprovar') return aprova();
  show('g-esp');
}
async function aprova() { try { await rpc('painel_aparelho') } catch (e) { if (e.message !== 'fim') { show('g-email'); gmsg('O cadastro não terminou. Entre de novo para continuar de onde parou.', 1) } return } limpaQr(); await segundo() }
async function cadastra() {
  // Um cadastro começado e não terminado fica para trás: sai antes de começar outro.
  const l = await sb.auth.mfa.listFactors(); for (const f of l.data?.all || []) if (f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'Painel de gestão', friendlyName: 'painel' });
  if (error) { show('g-email'); return gmsg('O cadastro do aplicativo não abriu agora. Entre de novo em alguns minutos ou fale com a MUBB.', 1) }
  fator = data.id; $('qr').src = data.totp.qr_code; $('qr-k').textContent = data.totp.secret.replace(/(.{4})(?=.)/g, '$1 ');
  if (/^otpauth:\/\/totp\//.test(data.totp.uri)) $('qr-a').href = data.totp.uri;
  // Quem entra pelo próprio celular não tem como apontar a câmera para ele: ali o caminho direto vem primeiro, e a imagem fica para outro aparelho.
  const cel = matchMedia('(pointer:coarse) and (max-width:767px)').matches; $(cel ? 'q-out' : 'q-cam').append($('qr')); $('q-cam').hidden = cel; $('q-cel').hidden = false; $('q-cel').open = true; $('q-o').hidden = !cel; if (!cel) $('q-cel').open = false; $('q-s').textContent = cel ? 'Neste celular' : 'Estou com o painel aberto no próprio celular';
  show('g-cad');
}
$('qr-c').onclick = async () => { try { await navigator.clipboard.writeText($('qr-k').textContent.replace(/\s/g, '')); $('qr-c').textContent = 'Chave copiada' } catch { getSelection().selectAllChildren($('qr-k')) } };
const confere = (campo, botao, depois) => async e => {
  e.preventDefault(); const code = $(campo).value.replace(/\D/g, '');
  if (code.length !== 6) return gmsg('Digite os 6 números do aplicativo.', 1);
  if (erra >= 5) return sair('Muitas tentativas. Entre de novo.');
  $(botao).disabled = true; gmsg('Conferindo…');
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: fator, code });
  $(botao).disabled = false; $(campo).value = '';
  if (error) { erra++; return gmsg(error.status === 429 ? 'Muitas tentativas. Espere alguns minutos.' : !error.status || error.status >= 500 ? 'Não deu certo agora. Tente de novo em instantes.' : 'Código errado ou vencido. Espere o próximo aparecer no aplicativo.', 1) }
  await depois();
};
$('g-app').addEventListener('submit', confere('acode', 'aenter', segundo));
$('g-cad').addEventListener('submit', confere('ccode', 'center', aprova));
$('lost').onclick = () => { $('lost-t').hidden = !$('lost-t').hidden };
document.querySelectorAll('[data-sai]').forEach(b => b.onclick = () => sair(''));
let mail = '', wait = 0, errs = 0;
async function pedir(e) {
  if (Date.now() < wait) return gmsg(`Espere ${Math.ceil((wait - Date.now()) / 1000)} segundos para pedir outro código.`, 1);
  $('send').disabled = $('again').disabled = true; gmsg('Enviando…');
  const { error } = await sb.auth.signInWithOtp({ email: e, options: { shouldCreateUser: true, emailRedirectTo: new URL('../', location.href).href } });
  $('send').disabled = $('again').disabled = false;
  if (error && error.status === 429) return gmsg('Muitos pedidos seguidos. Espere alguns minutos e tente de novo.', 1);
  if (error && (!error.status || error.status >= 500)) return gmsg('Não foi possível enviar agora. Tente de novo em alguns minutos.', 1);
  // A resposta é a mesma para e-mail liberado ou não, para a tela não revelar quem tem acesso.
  mail = e; errs = 0; wait = Date.now() + 60e3; $('to').textContent = e; show('g-code'); gmsg(''); $('code').value = ''; FOCA_CODIGO($('code'));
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
  CODIGO_USADO(token); abrir();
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
document.addEventListener('visibilitychange', () => { if (!document.hidden) { vigia(); atual() } });
// Em Tarefas, as respostas dos gerentes entram sozinhas enquanto a pessoa está usando a tela, sem mexer no que ela escreve
const atual = async () => { if (!D || busy || document.hidden || F.v !== 'acoes' || Date.now() - lastUse > 5 * 60e3 || Date.now() - lastCall < 40e3 || S.fo?.t === 'nova' || ['TEXTAREA', 'INPUT'].includes(document.activeElement?.tagName)) return; const s = S; try { await carregar(); if (S === s) draw() } catch { } };
setInterval(atual, 60e3);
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
const updown = (v, a = 'acima', b = 'abaixo') => `${sg(Math.abs(v)).slice(1)} ${v < 0 ? b : a}`;
const loc = s => /^(Barra|Rede)/.test(s) ? 'na ' + s : 'em ' + s;

// ---------- filtros, no endereço da página (só loja, período e comparação) ----------
const RES = () => [D.per, 'YTD'], ANO = () => V.tag.m.at(-1).slice(0, 4), AGG = ['brasil_total', 'comps', 'non_comps'];
let F = {};
const padrao = () => ({ v: 'visao', loja: 'brasil_total', p: D.per, w: V.rev.w.at(-1), m: V.tag.m.at(-2), cmp: 'ambos', un: 'rs', linha: null, d: 'rs', mg: 'nota', g: '' });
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
  if (['pct', 'pp'].includes(u.get('d'))) f.d = u.get('d');
  if (u.get('mg') === 'margem') f.mg = 'margem';
  if (/^[a-z]{3,8}$/.test(u.get('g') || '')) f.g = u.get('g');
  const l = u.get('linha'); if (l !== null && /^\d{1,3}$/.test(l) && V.pl.l[+l]) f.linha = +l;
  return f;
}
function url(f) {
  const d = padrao(), u = new URLSearchParams();
  for (const k of ['loja', 'p', 'w', 'm', 'cmp', 'un', 'd', 'mg', 'linha', 'g']) if (f[k] !== null && f[k] !== d[k]) u.set(k, f[k]);
  return '#/' + f.v + (u.size ? '?' + u : '');
}
function vai(x) { const f = { ...F, ...x }; if (x.v && x.v !== 'pl' && !('linha' in x)) f.linha = null; if (x.v && x.v !== F.v && !('g' in x)) f.g = ''; const h = url(f); fechaTudo(); if (location.hash === h) route(); else location.hash = h }
// O que cada tela aceita. O resto fica visível e desligado, com o motivo.
const ACEITA = { visao: ['p', 'cmp'], pl: ['p', 'cmp', 'un'], reservas: ['m'], reputacao: ['w'], equipe: [], acoes: [] };

function filtros() {
  const a = ACEITA[F.v]; if (!a) return '';
  const o = (v, t, s) => `<option value="${esc(v)}"${String(s) === String(v) ? ' selected' : ''}>${esc(t)}</option>`, sel = (id, lb, html, c = '') => `<label class="pil ${c}" for="${id}"><span class="sr">${lb}</span><select id="${id}">${html}</select></label>`;
  const cmpN = { ambos: 'vs. Budget e ' + (ANO() - 1), orc: 'vs. Budget', ant: 'vs. ' + (ANO() - 1) }, at = { visao: 'res', pl: 'res', reservas: 'tag', reputacao: 'rev', equipe: 'ret' }[F.v];
  const per = a.includes('p') ? RES().map(p => o(p, perN(p), F.p)).join('') : a.includes('m') ? V.tag.m.filter(m => m >= ANO()).map(m => o(m, mn(m) + (m === V.tag.m.at(-1) ? ' (Forecast)' : ''), F.m)).join('') : a.includes('w') ? V.rev.w.map(w => o(w, `Semana W${w}`, F.w)).reverse().join('') : '';
  // Só aparece o filtro que muda alguma coisa nesta tela. No celular, um botão só diz o recorte e abre a folha.
  return `<button type="button" class="rec only-m" data-a="rec" data-i="" id="bt-rec"><span class="sr">Mudar o que aparece: </span><b>${esc(nomeLoja(F.loja))}</b><span>${esc([a.includes('p') ? perN(F.p) : a.includes('m') ? mn(F.m) : a.includes('w') ? `Semana W${F.w}` : '', a.includes('cmp') ? cmpN[F.cmp] : '', a.includes('un') && F.un === 'pct' ? 'em %' : ''].filter(Boolean).join(' · '))}</span>${setaP}</button>` + sel('f-loja', 'Loja', `<optgroup label="Rede">${o('brasil_total', 'Brasil', F.loja)}${o('comps', 'BR Comps', F.loja)}${o('non_comps', 'BR Non Comps (só ' + byId[V.nc].n + ')', F.loja)}</optgroup><optgroup label="Lojas">${ST.map(s => o(s.id, s.n, F.loja)).join('')}</optgroup>`, 'lj0') + (per ? sel('f-per', 'Período', per) : '') + (a.includes('cmp') ? sel('f-cmp', 'Comparar com', Object.entries(cmpN).map(([k, t]) => o(k, t, F.cmp)).join('')) : '') + (a.includes('un') ? sel('f-un', 'Valores', o('rs', 'Em R$', F.un) + o('pct', 'Em % de Net Sales', F.un)) : '') +
    (at ? `<p class="atual">Dados até <b>${esc(ate(at))}</b>${stale(src(at)) ? ' <span class="bdg warn">atrasado</span>' : ''}</p>` : '');
}

// ---------- P&L: linhas, valores e sentido ----------
const DN = { 'Receita Líquida': 'Net Sales', 'Custos das Mercadorias Vendidas': 'COGS', 'Funcionários': 'Labor', 'Guests (in + off)': 'Traffic', 'Agua': 'Água', 'Gas': 'Gás', 'Carvao': 'Carvão', 'Manutenção (Occup.)': 'Manutenção do imóvel', 'Seguro Saude': 'Seguro saúde', 'Bebidas Não Alcóolicas': 'Bebidas não alcoólicas' };
const linN = i => { const l = V.pl.l[i]; return l[0].startsWith('Custos') && l[2] === 'Carnes' ? 'Meat' : DN[l[2]] || l[2] };
// Custo e dedução entram negativos no P&L e aparecem em valor absoluto. Um crédito dentro do custo aparece com sinal de menos.
const CUSTO = ['Custos das Mercadorias Vendidas', 'Funcionários', 'Outras despesas', 'Marketing', 'Gerais e Administrativas'];
const polL = i => { const l = V.pl.l[i]; return i === GU() ? 'traffic' : l[0] === 'Marketing' ? 'marketing' : CUSTO.includes(l[0]) ? 'custo' : /^\(-\)/.test(l[2]) ? 'deducao' : l[0] === 'Receita Líquida' ? 'receita' : 'resultado' };
const lente = i => ['custo', 'marketing', 'deducao'].includes(polL(i)) ? -1 : 1, mostra = (i, v) => ok(v) ? v * lente(i) || 0 : null;
// [Real 2025, Real 2026, Budget 2026]. BR Comps é a soma das 8 lojas; Traffic YTD não se soma, porque não fecha com o total.
function val(id, per, i) {
  if (id === 'comps') { if (i === GU() && per === 'YTD') return null; const a = comps().map(s => V.pl.v[per][s.id][i]); return a.every(Boolean) ? [0, 1, 2].map(k => sum(a, x => x[k])) : null }
  return V.pl.v[per]?.[real(id)]?.[i] || null;
}
const NS = () => IX['Receita Líquida'], GU = () => IX['Guests (in + off)'];
// Diferença contra Budget (k = 2) ou 2025 (k = 0), sempre sobre o valor que aparece na tela. A cor sai do mapa de polaridade.
function cmpL(id, per, i, k, un = 'rs') {
  const v = val(id, per, i); if (!v || !ok(v[1]) || !ok(v[k])) return null;
  const a = mostra(i, v[1]), b = mostra(i, v[k]), n = val(id, per, NS()), p = polL(i), s = POLARIDADE[p], pp = i !== GU() && n[1] && n[k] ? 100 * (a / n[1] - b / n[k]) : null;
  if (un === 'pct' && i !== GU()) return { d: pp, abs: a - b, pp, bom: pp * s, u: ' p.p.', p };
  return { d: b > 0 && a >= 0 ? 100 * (a / b - 1) : null, abs: a - b, pp, bom: (a - b) * s, u: '%', p };
}
const pctNS = (id, per, i, k = 1) => { const v = val(id, per, i), n = val(id, per, NS()); return v && n && ok(v[k]) && n[k] ? 100 * mostra(i, v[k]) / n[k] : null };
const refK = () => F.cmp === 'ant' ? 0 : 2, refN = k => k === 2 ? 'Budget' : String(ANO() - 1);
const CEN = () => [LY(), RE(), BU()], RE = () => 'Real ' + ANO(), BU = () => 'Budget ' + ANO(), LY = () => 'Real ' + (ANO() - 1);

// ---------- peças ----------
const ICO = { lua: '<path d="M16 11.500A6.500 6.500 0 0 1 8.500 4a6.500 6.500 0 1 0 7.500 7.500z"/>', sol: '<circle cx="10" cy="10" r="3.300"/><path d="M10 2.500v2M10 15.500v2M2.500 10h2M15.500 10h2M4.700 4.700l1.400 1.400M13.900 13.900l1.400 1.400M15.300 4.700l-1.400 1.400M6.100 13.900l-1.400 1.400"/>', mais: '<path d="M4 4h12v12H4zM7 13v-2M10 13V7M13 13V9"/>', visao: '<path d="M3 11l7-6 7 6v6H3z"/>', pl: '<path d="M3 17V9h3v8M8.500 17V4h3v13M14 17v-6h3v6"/>', reservas: '<path d="M3 5h14v12H3zM3 9h14M7 3v4M13 3v4"/>', reputacao: '<path d="M10 3l2.200 4.500 4.800.700-3.500 3.400.800 4.900-4.300-2.300-4.300 2.300.800-4.900L3 8.200l4.800-.700z"/>', equipe: '<circle cx="7.500" cy="7" r="2.700"/><path d="M2.500 17c0-3 2-5 5-5s5 2 5 5M13 5a2.500 2.500 0 010 5M14 12c2.200.300 3.500 2.200 3.500 5"/>', acoes: '<path d="M4 10l3.500 3.500L16 5"/>', uso: '<path d="M5 3.500h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-4.500l-4 3.500v-3.500H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM7 8.500h.01M10 8.500h.01M13 8.500h.01"/>', acessos: '<circle cx="7" cy="10" r="3.500"/><path d="M10.500 10H18M15 10v3"/>', dados: '<path d="M10 14V4M6 8l4-4 4 4M3 14v3h14v-3"/>', ia: '<path d="M10 2l1.800 5.200L17 9l-5.200 1.800L10 16l-1.800-5.200L3 9l5.200-1.800z"/>', menu: '<path d="M3 5h14M3 10h14M3 15h14"/>', filtro: '<path d="M3 5h14M6 10h8M8.500 15h3"/>', x: '<path d="M5 5l10 10M15 5L5 15"/>', ok: '<path d="M4 10.500l4 4 8-9"/>' };
const ico = n => `<svg class="ic" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n]}</svg>`;
const btn = (a, i, x, c = '', more = '') => `<button type="button" class="b ${c}" data-a="${a}" data-i="${esc(i)}" ${more}>${esc(x)}</button>`;
const hero = (h, p, x = '', i = '') => `<div class="ph">${F.linha !== null ? trilha() : ''}<h1>${i && ico(i)}${esc(h)}</h1>${p ? `<p class="lead">${esc(p)}</p>` : ''}</div>${x}`;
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
// Variação: seta, sinal, cor e a base escrita. A seta é a direção da conta; a cor vem do mapa de polaridade.
const seta = t => t.startsWith('+') ? '▲' : t.startsWith(NA) || !t.startsWith('−') ? '' : '▼';
function delta(k, d, u = '%', lb = '', o = {}) {
  const b = lb ? ` <span>${esc(lb)}</span>` : '';
  if (!ok(d)) return `<span class="d neu" ${dica0(o.sem || 'Base de comparação ausente ou zero')}>${NA}${b}</span>`;
  const t = sg(d, o.c ?? 1, u);
  return `<span class="d ${tom(k, d)}">${d === 0 ? '' : `<i aria-hidden="true">${seta(t)}</i>`}${t}${d === 0 && lb ? ' em linha' : ''}${b}</span>`;
}
const doisD = f => (F.cmp !== 'ant' ? f(2, 'vs. Budget') : '') + (F.cmp !== 'orc' ? f(0, 'vs. ' + (ANO() - 1)) : '');
const bdg = (n, t) => `<span class="bdg ${{ c: 'crit', a: 'warn', e: 'ok', i: 'info' }[n]}">${{ c: '▲ ', a: '● ', e: '✓ ', i: '' }[n]}${esc(t)}</span>`;
const nivelDe = (v, l, inv) => !ok(v) ? null : inv ? (v >= l.critico ? 'c' : v >= l.atencao ? 'a' : 'e') : v <= l.critico ? 'c' : v <= l.atencao ? 'a' : 'e';
const ST_N = { c: 'Crítico', a: 'Atenção', e: 'Dentro do esperado' }, ST_M = { ...ST_N, e: 'Dentro da meta' };
const info = (k, t = 'Sobre este número') => `<button type="button" class="inf" data-a="info" data-i="${esc(k)}" aria-label="${esc(t)}">i</button>`;
const fc = '<span class="bdg warn">Forecast</span>', parc = '<span class="bdg warn">Parcial</span>';
// Notas da própria tela, sem número. As outras vêm do servidor.
const TXL = {
  wf: () => ['Ponte do resultado', 'Ponte do Real: de Net Sales até EBITDAR, tirando cada custo. Ponte do desvio: de quanto o Budget previa de EBITDAR até o que aconteceu, somando a diferença de cada linha.', '“Volta do aluguel” é a diferença entre Restaurant EBITDA e EBITDAR no P&L. A base não detalha tudo o que entra nela.'],
  rank: () => ['Desvio por loja', 'Diferença entre o Real e a referência escolhida. A cor segue o negócio: custo acima do Budget é desfavorável.', 'Primeiro vêm as lojas que mais prejudicam o resultado. Em negrito, as que concentram o desvio.'],
  bala: () => ['Linhas principais', 'Barra escura: Real. Traço vertical: Budget. Barra cinza, atrás: ano anterior.', 'P&L.'],
  sc: () => ['Lojas em quadrantes', 'Cada ponto é uma loja. As linhas pontilhadas marcam a média da rede em cada eixo.', 'Correlação não implica causa. São só 9 pontos.'],
  vo: () => ['Nome da loja na fonte', ((V.txt.ifd || []).join(' ').match(/[^.]*inferido\./) || ['Nesta fonte a loja aparece com outro nome.'])[0].trim(), 'Ligar esse nome a esta loja é uma inferência.'],
  ast: () => ['Asterisco na fonte', 'O relatório original marca esta loja com um asterisco e não explica o motivo.', 'Os dados de retenção foram transcritos à mão de um PDF em imagem.']
};
const notaDe = k => Object.hasOwn(TXL, k) ? TXL[k]() : V.txt[k];
const comNota = (s, k) => k === 'inf' ? V.inf.includes(s) ? info('vo', 'Sobre o nome desta loja nesta fonte') : '' : s === V.nc ? info('ast', 'Sobre o asterisco desta loja') : '';

// ---------- tooltip: contexto, valor exato, comparação e fonte ----------
let TT = [];
const dica0 = t => `data-t="${esc(t)}"`, semDado = 'Sem dado para este período ou fonte';
// o: {h: título, r: [[rótulo, valor]], d: [[rótulo, valor, variação, tom]], b: [selos], n: nota, f: fonte}
const tipTxt = o => [o.h, ...(o.r || []).map(x => `${x[0]} ${x[1]}`), ...(o.d || []).map(x => `${x[0]} ${[x[1], x[2]].filter(Boolean).join(', ')}`), ...(o.b || []), o.n, o.f && 'Fonte: ' + o.f].filter(Boolean).join('. ');
const tip = (o, mudo) => { TT.push(o); return `data-tt="${TT.length - 1}" tabindex="0"${mudo ? '' : ` role="img" aria-label="${esc(tipTxt(o))}"`}` };
const tipHtml = o => `<p class="tt-h">${esc(o.h)}</p>${o.b?.length ? `<p class="tt-b">${o.b.map(b => `<span class="bdg warn">${esc(b)}</span>`).join('')}</p>` : ''}<dl>${(o.r || []).map(x => `<div><dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd></div>`).join('')}${(o.d || []).map((x, i) => `<div${i ? '' : ' class="ln1"'}><dt>${esc(x[0])}</dt><dd>${esc(x[1] || '')}${x[2] ? `<b class="d ${x[3]}">${seta(x[2]) ? `<i aria-hidden="true">${seta(x[2])}</i>` : ''}${esc(x[2])}</b>` : ''}</dd></div>`).join('')}</dl>${o.n ? `<p class="tt-n">${esc(o.n)}</p>` : ''}${o.f ? `<p class="tt-n">Fonte: ${esc(o.f)}</p>` : ''}`;
const dif = (k, lb, a, d, u = '%', c = 1) => [lb, a || '', ok(d) ? sg(d, c, u) : NA, tom(k, d)];
const exato = (i, v) => i === GU() ? ok(v) ? br(v) + ' guests' : NA : rs(v);
function tipPL(id, per, i) {
  const v = val(id, per, i), h = `${nomeLoja(id)} · ${linN(i)} · ${perN(per)}`, f = `P&L ${perN(per)}, ${nomeLoja(id)}`; if (!v) return { h, r: [[RE(), NA]], n: semDado, f };
  const c = [2, 0].map(k => cmpL(id, per, i, k)), p = pctNS(id, per, i), n = [lente(i) < 0 ? 'Custo exibido em valor absoluto.' : '', i === GU() && per === 'YTD' && id === 'brasil_total' ? 'O total é o consolidado da fonte; a soma das lojas não fecha com ele.' : '', id === 'comps' ? 'Soma das 8 lojas.' : ''].filter(Boolean).join(' ');
  return { h, r: [[RE(), exato(i, mostra(i, v[1]))], [BU(), exato(i, mostra(i, v[2]))], [LY(), exato(i, mostra(i, v[0]))]],
    d: [...c.map((x, j) => dif(x.p, 'vs. ' + refN([2, 0][j]), i === GU() ? sgm(x.abs, br) : sgm(x.abs, rs), x.d)), ...(i !== GU() && i !== NS() && ok(p) ? [dif(polL(i), '% de Net Sales', pct1(p), c[0].pp, ' p.p. vs. Budget')] : [])], n, f };
}
const pct1 = v => pc1(v, 1);

// ---------- tabelas: a fonte de "ver em tabela" ----------
let TB = {}, CH = {};
const tx = c => c && typeof c === 'object' ? c.t : c, vl = c => c && typeof c === 'object' ? c.v : c;
const cel = c => c && typeof c === 'object' ? c.h ?? esc(c.t) : c === NA || c === null || c === undefined ? `<span ${dica0(semDado)}>${NA}</span>` : esc(c);
// Peças de loja: nome, estado e uma medida por vez no celular
const NC = ' <small class="nc">non-comp</small>', marca = (n, t) => `<small class="mrc ${{ c: 'crit', a: 'warn', e: 'ok' }[n]}">${{ c: '▲ ', a: '● ', e: '✓ ' }[n]}${esc(t)}</small>`;
const escolhe = (k, i, ops, at) => `<label class="esc0"><span>Comparar</span><select data-${k}="${esc(i)}">${ops.map(([v, n]) => `<option value="${esc(v)}" ${String(v) === String(at) ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="" ${at ? '' : 'selected'}>Todos os números</option></select></label>`;
const MEDE = ['Saldo até o teto', '% de 1 a 3 ★', 'Com atraso', 'vs. Budget', 'Diferença'];
function tabHtml(id, cap) {
  const t = TB[id], um = t.k === 1 && t.c.length > 3 && t.r.length > 3, m = um ? S.cl[id] ?? Math.max(1, t.c.indexOf(MEDE.find(x => t.c.includes(x)))) : 0, mx = i => Math.max(...t.r.map(r => Math.abs(+vl(r[i]) || 0)), .01), g = um && m && !/★|^Nota/.test(t.c[m].replace('% de 1 a 3 ★', '')) && t.r.every(r => !/<svg|class="d /.test(cel(r[m])) && !(+vl(r[m]) < 0)) ? mx(m) : 0;
  return `${um ? `<div class="so-c">${escolhe('cl', id, t.c.slice(1).map((c, i) => [i + 1, c]), m)}</div>` : ''}<div class="scroll${t.r.length > 12 ? ' alta' : ''}" tabindex="0" role="region" aria-label="${esc(cap || t.n)}"><table${t.k ? ` class="tcard${t.k === 2 ? ' larga' : ''}${m ? ' uma' : ''}"` : ''}><thead><tr>${t.c.map((c, i) => `<th scope="col"${i ? '' : ' class="name"'}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${t.r.map(r => `<tr${r.cls ? ` class="${r.cls}"` : ''}${r.lj ? ` data-lj="${esc(r.lj)}"` : ''}>${r.map((c, i) => i ? `<td data-l="${esc(t.c[i])}"${m === i ? ' class="on"' : ''}>${cel(c)}${m === i && g && ok(vl(c)) ? `<span class="mbx" aria-hidden="true"><i style="width:${Math.abs(+vl(c) || 0) / g * 100}%"></i></span>` : ''}</td>` : `<th scope="row" class="name">${cel(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const num = (v, d = 0, u = '') => ok(v) ? { t: br(v, d) + u, v } : { t: NA, v: null, h: `<span ${dica0(semDado)}>${NA}</span>` };
const pct = (v, d = 1) => num(v, d, '%'), din = v => ok(v) ? { t: rs0(v), v } : num(null);
const cd = (k, d, u = '%', c = 1) => ok(d) ? { t: sg(d, c, u), v: d, h: delta(k, d, u, '', { c }) } : { t: NA, v: null, h: delta(k, null) };
const lin = (lj, a, cls) => Object.assign(a, { lj, cls });
const nmL = (s, k) => ({ t: s.n, h: IR({ loja: s.id }, s.n) + (s.id === V.nc ? NC : '') + (k ? comNota(s.id, k) : '') });
function menu(id, perg, fonte) { return `<details class="mn"><summary aria-label="Mais opções">⋯</summary><div>${perg ? btn('ia', perg, `Perguntar ao ${D.marca}`) : ''}${TB[id] ? btn('tv', id, S.abre['t-' + id] ? 'Ver em gráfico' : 'Ver em tabela') : ''}${fonte ? btn('info', fonte, 'Ver fonte') : ''}</div></details>` }
function fig(id, h, body, o = {}) {
  if (o.t) TB[id] = { n: h, c: o.t[0], r: o.t[1], e: o.e || nomeLoja(F.loja), k: o.k };
  const tv = o.so || S.abre['t-' + id] && TB[id];
  return `<section class="card ${o.c || ''}" id="x-${id}"><div class="ch-h"><div><h2>${esc(h)}</h2>${o.s ? `<p class="meta">${o.s}</p>` : ''}</div>${o.i ? info(o.i) : ''}${menu(o.so ? '' : id, o.p, o.i)}</div>${o.tg && !tv ? `<div class="tgs">${o.tg}</div>` : ''}${tv ? tabHtml(id) : typeof body === 'function' ? body() : body}${o.f ? `<p class="meta nt">${o.f}</p>` : ''}</section>`;
}
// Botões de troca. ops: [[valor, texto, motivo se estiver desligado]]
const troca = (a, lb, at, ops) => `<div class="tg" role="group" aria-label="${esc(lb)}">${ops.map(([v, t, no]) => `<button type="button" data-a="${a}" data-i="${esc(v)}" aria-pressed="${String(at) === String(v)}" ${no ? `aria-disabled="true" ${dica0(no)}` : ''}>${esc(t)}</button>`).join('')}</div>`;
const vazioT = (t, a = '') => `<div class="vz"><p>${esc(t)}</p>${a}</div>`;

// ---------- gráficos ----------
// Cenário se distingue por preenchimento: 2025 cinza, Real cheio, Budget só contorno, Forecast hachurado.
const AM = (c, t) => `<span><i class="am ${c}"></i>${esc(t)}</span>`;
const legC = (a = [0, 1, 2]) => `<p class="leg">${a.map(k => AM(['c25', 'c26', 'corc'][k], CEN()[k])).join('')}</p>`;
const irA = x => x ? ` data-ir="${esc(JSON.stringify(x))}"` : '', lj = id => id ? ` data-lj="${esc(id)}"` : '';
// Barras horizontais a partir do zero, com o rótulo no fim de cada uma.
// r: {n, id, v, rot, k, c: cor, forte, t: tooltip, a: destino, h: nome já montado}. o: {max, ref: [valor, texto], q: gráfico sem nome longo}
function barras(rows, o = {}) {
  const x = rows.filter(r => ok(r.v)).map(r => r.v), mx = Math.max(0, ...x, o.max || 0), mn = Math.min(0, ...x), w = mx - mn || 1, z = -mn / w * 100, larg = f => Math.max(0, ...rows.filter(r => ok(r.v) && f(r.v)).map(r => Math.max(r.rot.length * 7, (r.rot2 || '').length * 6.3))) + 14;
  return `<div class="dv${o.c ? ' ' + o.c : ''}" data-nav style="--z:${z}%;--pl:${mn < 0 ? larg(v => v < 0) : 0}px;--pr:${mx > 0 ? larg(v => v >= 0) : 0}px">${o.ref ? `<div class="dv-r dv-ref" aria-hidden="true"><div class="dv-n"></div><div class="dv-p"><span class="dv-a"><em style="left:${(o.ref[0] - mn) / w * 100}%">${esc(o.ref[1])}</em></span></div></div>` : ''}${rows.map(r => {
    const e = ok(r.v) ? r.v < 0 ? z + r.v / w * 100 : z : 0, g = ok(r.v) ? Math.max(.3, Math.abs(r.v) / w * 100) : 0;
    return `<div class="dv-r${r.id && r.id === real(F.loja) ? ' sel' : ''}${r.forte ? ' forte' : ''}"${lj(r.id)}${irA(r.a)}><div class="dv-n"><span>${r.h || (r.a ? `<button type="button" class="lnk" data-a="ir" data-i="${esc(JSON.stringify(r.a))}">${esc(r.n)}</button>` : esc(r.n))}</span>${r.k ? `<small>${esc(r.k)}</small>` : ''}${r.m || ''}<b class="only-m">${ok(r.v) ? esc(r.rot) + (r.rot2 ? ` · ${esc(r.rot2)}` : '') : NA}</b></div><div class="dv-p" ${tip(r.t || { h: r.n, r: [['Valor', ok(r.v) ? r.rot : NA]], n: ok(r.v) ? '' : semDado })}><span class="dv-a">${ok(r.v) ? `<i class="${r.c || 'c26'}" style="left:${e}%;width:${g}%"></i>` : ''}${o.ref ? `<s style="left:${(o.ref[0] - mn) / w * 100}%"></s>` : ''}<em style="${!ok(r.v) || r.v >= 0 ? `left:calc(${e + g}% + 7px)` : `right:calc(${100 - e}% + 7px)`}">${ok(r.v) ? esc(r.rot) + (r.rot2 ? `<small>${esc(r.rot2)}</small>` : '') : NA}</em></span></div></div>`;
  }).join('')}</div>`;
}
// Barras agrupadas por cenário. r: {n, id, k, h, g: [[classe, valor, rótulo]], t, a, f: selo no fim}
function grupos(rows, o = {}) {
  const m = Math.max(...rows.flatMap(r => r.g.map(q => q[1] || 0))) || 1, pr = Math.max(...rows.flatMap(r => r.g.map(q => q[2].length))) * 7 + 12;
  return `<div class="dv gp${o.c ? ' ' + o.c : ''}" data-nav style="--z:0%;--pl:0px;--pr:${pr}px">${rows.map(r => `<div class="dv-r${r.id && r.id === real(F.loja) ? ' sel' : ''}"${lj(r.id)}${irA(r.a)}><div class="dv-n"><span>${r.h || (r.a ? `<button type="button" class="lnk" data-a="ir" data-i="${esc(JSON.stringify(r.a))}">${esc(r.n)}</button>` : esc(r.n))}</span>${r.k || ''}</div><div class="dv-p" ${tip(r.t)}>${r.g.map(([c, v, t]) => `<span class="dv-a">${ok(v) ? `<i class="${c}" style="left:0;width:${Math.max(.3, v / m * 100)}%"></i>` : ''}<em style="left:calc(${ok(v) ? v / m * 100 : 0}% + 7px)">${esc(t)}</em></span>`).join('')}</div></div>`).join('')}</div>`;
}
// Real contra Budget e ano anterior na mesma régua. v: [2025, Real, Budget]
const bala = (v, p) => { const a = v.map(x => ok(x) ? Math.max(0, x) : null), m = Math.max(...a.filter(ok)) * 1.04 || 1; return `<span class="bl${p ? ' p' : ''}">${ok(a[0]) ? `<i class="c25" style="width:${a[0] / m * 100}%"></i>` : ''}<i class="c26" style="width:${a[1] / m * 100}%"></i>${ok(a[2]) ? `<s style="left:${a[2] / m * 100}%"></s>` : ''}</span>` };
const dvi = (d, m, c) => `<span class="mb" aria-hidden="true">${ok(d) && d ? `<i class="${c}" style="${d < 0 ? 'right' : 'left'}:50%;width:${Math.min(50, Math.max(1, Math.abs(d) / m * 50))}%"></i>` : ''}</span>`;

const graf = (id, h, f, c = '') => { CH[id] = f; return `<div class="gr ${c}" data-g="${id}" style="min-height:${typeof h === 'function' ? h(innerWidth) : h}px"></div>` };
const ALT = w => innerWidth >= 1280 ? 340 : innerWidth >= 768 ? 300 : 260;
function pinta() { document.querySelectorAll('[data-g]').forEach(e => { const w = Math.floor(e.clientWidth); if (w > 60 && CH[e.dataset.g]) e.innerHTML = CH[e.dataset.g](w) }); navega() }
const passo = (lo, hi, mini, zero) => { const t = marcas(lo, hi, mini ? 3 : 4), s = t.length > 1 ? t[1] - t[0] : hi - lo || 1; return [zero ? 0 : Math.floor(lo / s + 1e-9) * s, Math.ceil(hi / s - 1e-9) * s, s] };
const DOM = (it, zero) => { const a = it.flatMap(x => x.se.flatMap(s => s.v.filter(ok))); return [zero ? 0 : Math.min(...a), Math.max(...a)] };
const aju = it => passo(...DOM(it), 1)[0] > 0 ? ', ajustada: não começa em zero' : ', a partir do zero';
// Linhas. se: [{n, v, c: c26 | c25 | ref | fundo, lb: rótulo no fim, fc: índice em que começa o Forecast}]. Falta de dado interrompe a linha.
function linhas(w, h, xs, se, o) {
  const all = se.flatMap(s => s.v.filter(ok)), mini = o.mini; let [lo, hi] = o.dom || [Math.min(...all), Math.max(...all)]; if (o.zero) lo = 0;
  let st; [lo, hi, st] = passo(lo, hi, mini, o.zero); const tk = marcas(lo, hi, Math.round((hi - lo) / st));
  const fy = o.fy || eixo(tk, o.u), L = o.l || Math.max(...tk.map(t => fy(t).length)) * 8 + 11, R = o.r ?? (mini ? 8 : 104), aj = lo > 0 && !mini, T = mini ? 8 : aj ? 28 : 14, B = mini ? 20 : 26, X = i => L + (w - L - R) * (xs.length < 2 ? .5 : i / (xs.length - 1)), Y = v => T + (h - T - B) * (1 - (v - lo) / (hi - lo || 1));
  const path = (v, de = 0, a = v.length) => { let d = '', pen = 0; for (let i = de; i < a; i++) { if (!ok(v[i])) { pen = 0; continue } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v[i]).toFixed(1); pen = 1 } return d };
  const cada = Math.ceil(xs.length / Math.max(2, Math.floor((w - L - R) / (mini ? 60 : 46)))), ult = xs.length - 1;
  let g = tk.map(t => `<line class="gd${t === 0 ? ' z' : ''}" x1="${L}" x2="${w - R}" y1="${Y(t)}" y2="${Y(t)}"/><text class="at" x="${L - 7}" y="${Y(t) + 4}" text-anchor="end">${esc(fy(t))}</text>`).join('') + xs.map((x, i) => i % cada === 0 && ult - i >= cada * .6 || i === ult ? `<text class="at" x="${X(i)}" y="${h - 5}" text-anchor="${mini && i === ult ? 'end' : mini && i === 0 ? 'start' : 'middle'}">${esc(x)}</text>` : '').join('');
  if (aj) g += `<text class="at" x="0" y="11">Escala ajustada: não começa em zero</text>`;
  if (ok(o.sel)) g += `<line class="sl" x1="${X(o.sel)}" x2="${X(o.sel)}" y1="${T}" y2="${h - B}"/>`;
  const od = { fundo: 0, c25: 1, ref: 2, c26: 3 }, ends = [];
  for (const s of [...se].sort((a, b) => od[a.c] - od[b.c])) {
    const n = s.v.length, f = s.fc ?? n; g += `<path class="ln ${s.c}"${lj(s.id)} d="${path(s.v, 0, f)}"/>`; if (f < n) g += `<path class="ln fc" d="${path(s.v, f - 1)}"/>`;
    let k = n - 1; while (k > 0 && !ok(s.v[k])) k--;
    s.v.forEach((v, i) => { if (ok(v) && (i >= f || s.c === 'c26' && i === k || !ok(s.v[i - 1]) && !ok(s.v[i + 1]))) g += `<circle class="dt ${i >= f ? 'fc' : s.c}" cx="${X(i)}" cy="${Y(v)}" r="${mini ? 3 : 4}"/>` });
    if (s.lb && ok(s.v[k])) ends.push({ y: Y(s.v[k]), x: X(k) + 9, t: s.lb, hi: s.c === 'c26' });
  }
  ends.sort((a, b) => a.y - b.y); ends.forEach((e, i) => { if (i && e.y - ends[i - 1].y < 15) e.y = ends[i - 1].y + 15 }); g += ends.map(e => `<text class="lb${e.hi ? ' hi' : ''}" x="${e.x}" y="${e.y + 4}">${esc(e.t)}</text>`).join('');
  const bw = xs.length > 1 ? (w - L - R) / (xs.length - 1) : w; g += xs.map((x, i) => `<rect class="hv" x="${X(i) - bw / 2}" y="${T}" width="${bw}" height="${h - T - B}" ${tip(o.tip(i))}/>`).join('');
  return `<svg data-nav viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(o.al)}">${g}</svg>`;
}
// Uma janela por loja, todas na mesma escala. it: {id, n, val, dl: variação, se: séries}
function janelas(id, it, o) {
  const dom = DOM(it, o.zero);
  const tds = S.abre['jn-' + id], cel = IAC.matches && it.length > 4; // no celular, três lojas e o botão para as outras
  return `<div class="jn">${(cel && !tds ? it.slice(0, 3) : it).map(x => `<article class="${x.id === real(F.loja) ? 'sel' : ''}"${lj(x.id)}${irA({ loja: x.id })}><header><h3>${IR({ loja: x.id }, x.n)}${x.i ? comNota(x.id, x.i) : ''}</h3><p><b>${x.val}</b> ${x.dl || ''}</p></header>${x.se[0].v.some(ok) ? graf(id + '-' + x.id, 150, w => linhas(w, 150, o.xs, x.se, { ...o, mini: 1, dom, tip: i => o.tip(x, i), al: `${x.n}: ${o.al(x)}` })) : `<p class="vz">${NA} Sem dado</p>`}</article>`).join('')}</div>${cel ? btn('jnT', id, tds ? 'Mostrar só 3 lojas' : `Ver as outras ${it.length - 3} lojas`, 'cheio') : ''}`;
}
function colunas(w, h, xs, v, o) {
  const m = Math.max(0, ...v.filter(ok)) || 1, L = o.l ?? 44, R = o.r ?? 104, T = 20, B = 24, st = (w - L - R) / (xs.length - 1 || 1), bw = Math.min(36, st * .6), cada = Math.ceil(xs.length / Math.max(3, Math.floor((w - L - R) / 40)));
  return `<svg data-nav viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(o.al)}"><line class="gd z" x1="${L - bw / 2 - 4}" x2="${w - R + bw / 2 + 4}" y1="${h - B}" y2="${h - B}"/>${v.map((x, i) => { const y = ok(x) ? (h - T - B) * x / m : 0, X = L + st * i, t = o.tip(i); return `<rect class="cl${o.fc && o.fc <= i ? ' fc' : ''}" x="${X - bw / 2}" y="${h - B - y}" width="${bw}" height="${y}" rx="2"/><rect class="hv" x="${X - st / 2}" y="${T - 14}" width="${st}" height="${h - B - T + 14}" ${tip(typeof t === 'string' ? { h: t } : t)}/>${i % cada === 0 && !(ok(o.sel) && Math.abs(i - o.sel) * st < 34) || o.sel === i ? `<text class="at${o.sel === i ? ' hi' : ''}" x="${X}" y="${h - 7}" text-anchor="middle">${esc(xs[i])}</text>` : ''}${ok(x) && (o.sel === i || xs.length < 14 && st > 38 || x === m) ? `<text class="lb${o.sel === i ? ' hi' : ''}" x="${X}" y="${h - B - y - 5}" text-anchor="middle">${esc(o.f(x))}</text>` : ''}` }).join('')}</svg>`;
}
// Ponte: totais saem do zero, variações flutuam. c: [{n, tot, de, ate, cor, rot, bud, t, a}]
function ponte(w, c, o) {
  const vs0 = c.flatMap(x => [x.de, x.ate, x.bud ?? 0]), pe = w < 700;
  if (pe) { // sem espaço para nome na horizontal: a ponte deita
    const lo = Math.min(0, ...vs0), m = Math.max(...vs0) - lo || 1, p = v => (v - lo) / m * 100;
    return `<div class="wf" data-nav>${c.map(x => `<div class="wr"${irA(x.a)}><p><span${x.tot ? ' class="b6"' : ''}>${esc(x.n)}</span><b class="${x.tot ? '' : x.cor}">${esc(x.rot)}</b></p><div class="wx" ${tip(x.t)}><i class="${x.cor}" style="left:${p(Math.min(x.de, x.ate))}%;width:${Math.max(.6, Math.abs(x.ate - x.de) / m * 100)}%"></i>${ok(x.bud) ? `<s style="left:${p(x.bud)}%"></s>` : ''}</div></div>`).join('')}</div>`;
  }
  const h = ALT(), T = 30, B = 40, n = c.length, L = 8, st = (w - L * 2) / n, bw = Math.min(78, st * .5), lo = Math.min(0, ...vs0), hi = Math.max(...vs0), Y = v => T + (h - T - B) * (1 - (v - lo) / (hi - lo || 1)), X = i => L + st * i + st / 2, meio = i => X(i) - bw / 2;
  const quebra = t => { const p = t.split(' '); if (t.length * 6.6 < st - 6 || p.length < 2) return [t]; const k = Math.ceil(p.length / 2); return [p.slice(0, k).join(' '), p.slice(k).join(' ')] };
  return `<svg data-nav viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(o.al)}"><line class="gd z" x1="${L}" x2="${w - L}" y1="${Y(0)}" y2="${Y(0)}"/>${c.slice(0, -1).map((x, i) => `<line class="cn" x1="${meio(i) + bw}" x2="${meio(i + 1)}" y1="${Y(x.ate)}" y2="${Y(x.ate)}"/>`).join('')}${c.map((x, i) => {
    const a = Math.min(Y(x.de), Y(x.ate)), b = Math.max(Y(x.de), Y(x.ate)), cima = x.tot || x.ate >= x.de, ly = cima ? Math.min(a, ok(x.bud) ? Y(x.bud) : a) - 8 : b + 15;
    return `<rect class="wc ${x.cor}" x="${meio(i)}" y="${a}" width="${bw}" height="${Math.max(1.5, b - a)}"/>${ok(x.bud) ? `<line class="bd" x1="${meio(i) - 9}" x2="${meio(i) + bw + 9}" y1="${Y(x.bud)}" y2="${Y(x.bud)}"/><text class="at" x="${meio(i) + bw + 11}" y="${Y(x.bud) + 4}">${i === 0 || i === n - 1 && st - bw > 100 ? 'Budget' : ''}</text>` : ''}<text class="lb hi ${x.tot ? '' : x.cor}" x="${X(i)}" y="${ly}" text-anchor="middle">${esc(x.rot)}</text>${quebra(x.n).map((t, k) => `<text class="at${x.tot ? ' hi' : ''}" x="${X(i)}" y="${h - B + 17 + k * 14}" text-anchor="middle">${esc(t)}</text>`).join('')}<rect class="hv" x="${X(i) - st / 2}" y="${T - 22}" width="${st}" height="${h - T + 22}"${irA(x.a)} ${tip(x.t)}/>`;
  }).join('')}</svg>`;
}
// Pontos em quadrantes. p: {id, n, x, y}. o: {mx, my: média da rede, meta, fx, fy}
function quadrantes(w, h, p, o) {
  const pad = (a, f = .12) => { const lo = Math.min(...a), hi = Math.max(...a), d = (hi - lo) * f || 1; return [lo - d, hi + d] }, [xa, xb] = pad([...p.map(q => q.x), o.mx, ...(ok(o.meta) ? [o.meta] : [])]), [ya, yb] = pad([...p.map(q => q.y), o.my]), xl = Math.max(0, xa), xh = Math.min(100, xb);
  const L = 50, R = 18, T = 34, B = 46, X = v => L + (w - L - R) * (v - xl) / (xh - xl), Y = v => T + (h - T - B) * (1 - (v - ya) / (yb - ya)), tx0 = marcas(xl, xh, w < 500 ? 4 : 6), ty = marcas(ya, yb, 5), fy = eixo(ty, o.uy), livre = x0 => !p.some(q => X(q.x) > x0 - 8 && X(q.x) < x0 + 76 && Y(q.y) > Y(o.my) - 26 && Y(q.y) < Y(o.my) + 6), ml = livre(w - R - 72) ? w - R - 72 : livre(L + 4) ? L + 4 : L + (w - L - R) * .3, us = [[X(o.mx) - 75, T + 10, 160], [ml, Y(o.my) - 6, 72]];
  const rot = q => { const cx = X(q.x), cy = Y(q.y), lw = q.n.length * 6.8, op = [[cx + 10, cy + 4, 'start'], [cx - 10, cy + 4, 'end'], [cx, cy - 11, 'middle'], [cx, cy + 20, 'middle'], [cx + 8, cy - 8, 'start'], [cx + 8, cy + 17, 'start'], [cx - 8, cy - 8, 'end'], [cx - 8, cy + 17, 'end'], [cx + 8, cy - 18, 'start'], [cx + 8, cy + 27, 'start'], [cx - 8, cy - 18, 'end'], [cx - 8, cy + 27, 'end']]; for (const [x, y, a] of op) { const x0 = a === 'start' ? x : a === 'end' ? x - lw : x - lw / 2; if (x0 < L || x0 + lw > w - 4 || y < T + 4) continue; if (us.some(u => Math.abs(u[1] - y) < 14 && x0 < u[0] + (u[2] || 74) && x0 + lw > u[0]) || p.some(z => z !== q && Math.abs(Y(z.y) - y + 4) < 11 && X(z.x) > x0 - 7 && X(z.x) < x0 + lw + 7)) continue; us.push([x0, y, lw]); return `<text class="lb${q.id === real(F.loja) ? ' hi' : ''}" x="${x}" y="${y}" text-anchor="${a}">${esc(q.n)}</text>` } for (let k = 34; k < 130; k += 8) for (const y of [cy - k, cy + k]) for (const x0 of [cx + 8, cx - 8 - lw, cx - lw / 2]) { if (x0 < L || x0 + lw > w - 4 || y < T + 14 || y > h - B - 4 || us.some(u => Math.abs(u[1] - y) < 14 && x0 < u[0] + (u[2] || 74) && x0 + lw > u[0]) || p.some(z => Math.abs(Y(z.y) - y + 4) < 11 && X(z.x) > x0 - 7 && X(z.x) < x0 + lw + 7)) continue; us.push([x0, y, lw]); return `<line class="gu" x1="${cx}" y1="${cy + (y < cy ? -7 : 7)}" x2="${x0 + lw / 2}" y2="${y < cy ? y + 3 : y - 11}"/><text class="lb" x="${x0}" y="${y}">${esc(q.n)}</text>` } return '' };
  return `<svg class="qd" data-nav viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="group" aria-label="${esc(o.al)}"><text class="at" x="0" y="11">${esc(o.ny)}, escala ajustada</text>${ty.map(v => `<line class="gd" x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="at" x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${esc(fy(v))}</text>`).join('')}${tx0.map(v => `<text class="at" x="${X(v)}" y="${h - 25}" text-anchor="middle">${esc(br(v))}%</text>`).join('')}<text class="at" x="${w - R}" y="${h - 6}" text-anchor="end">${esc(o.nx)}, escala ajustada</text>
 <line class="rf" x1="${X(o.mx)}" x2="${X(o.mx)}" y1="${T}" y2="${h - B}"/><text class="at" x="${X(o.mx) - 5}" y="${T + 10}" text-anchor="end">Média rede</text><line class="rf" x1="${L}" x2="${w - R}" y1="${Y(o.my)}" y2="${Y(o.my)}"/><text class="at" x="${ml}" y="${Y(o.my) - 6}">Média rede</text>${ok(o.meta) ? `<line class="mt" x1="${X(o.meta)}" x2="${X(o.meta)}" y1="${T}" y2="${h - B}"/><text class="at" x="${X(o.meta) + 5}" y="${T + 10}">Meta ${br(o.meta)}%</text>` : ''}
 ${p.map(q => `<g${lj(q.id)}${irA({ loja: q.id })}><circle class="pto${q.id === real(F.loja) ? ' sel' : ''}" cx="${X(q.x)}" cy="${Y(q.y)}" r="6.500"/>${rot(q)}<circle class="hv" cx="${X(q.x)}" cy="${Y(q.y)}" r="22" ${tip(q.t)}/></g>`).join('')}</svg>`;
}
const spark = (v, k, o = {}) => { const a = v.map((x, i) => [i, x]).filter(x => ok(x[1])); if (a.length < 3) return ''; const y = a.map(x => x[1]), lo = Math.min(...y), hi = Math.max(...y), W = o.w || 88, X = i => (i / (v.length - 1) * (W - 6) + 2).toFixed(1), Y = x => (20 - (x - lo) / (hi - lo || 1) * 16).toFixed(1); let d = '', f = '', pen = 0; v.forEach((x, i) => { if (!ok(x)) { pen = 0; return } if (o.fc && i >= o.fc) f += `M${X(i - 1)} ${Y(v[i - 1])}L${X(i)} ${Y(x)}`; else d += (pen ? 'L' : 'M') + X(i) + ' ' + Y(x); pen = 1 }); const u = a.at(-1); return `<svg class="sp" viewBox="0 0 ${W} 24" width="${W}" height="24" role="img" aria-label="${esc(k)}"><path d="${d}"/>${f ? `<path class="fc" d="${f}"/>` : ''}<circle cx="${X(u[0])}" cy="${Y(u[1])}" r="3"/></svg>` };
// Mapa de calor: um tom só, do mais claro ao mais escuro. O texto troca de cor pelo contraste medido.
const CAL = [[251, 249, 240], [133, 10, 15]], LUM = c => { const f = c.map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4 }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2] };
function calor(t) {
  for (t = Math.max(0, Math.min(1, t)); ; t = Math.min(1, t + .02)) { const c = CAL[0].map((a, k) => Math.round(a + (CAL[1][k] - a) * t)), l = LUM(c), cl = 1.05 / (l + .05), es = (l + .05) / (LUM([28, 23, 20]) + .05); if (Math.max(cl, es) >= 4.5 || t === 1) return `background:rgb(${c.join()});color:var(${es >= cl ? '--fogo-charcoal' : '--text-on-dark'})` }
}
const regua = (a, b, t) => `<p class="leg"><span>${esc(a)}</span><span class="esc" aria-hidden="true"></span><span>${esc(b)}</span><span class="meta">${esc(t)}</span></p>`;
// Uma linha só de mapa de calor. c: [[nome, valor ou null, tooltip]]
function faixa(c, f) { const m = Math.max(...c.map(x => x[1] || 0), 1); return `<div class="scroll nb"><table class="heat um"><thead><tr>${c.map(x => `<th scope="col">${esc(x[0])}</th>`).join('')}</tr></thead><tbody data-nav><tr>${c.map(x => ok(x[1]) ? `<td style="${calor(x[1] / m)}" ${tip(x[2], 1)}>${esc(f(x[1]))}</td>` : `<td class="nd" ${tip(x[2], 1)}>${NA}</td>`).join('')}</tr></tbody></table></div>${regua('0', f(m), 'Traço: a fonte não trouxe valor')}` }

const esqueleto = () => `<div class="ph capa" role="status"><p class="abrindo"><i class="sbl pulsa"></i>Abrindo os números das lojas…</p></div><div class="card"><div class="sk" style="width:92%"></div><div class="sk" style="width:80%"></div><div class="sk" style="width:86%"></div></div><div class="kpis">${'<div class="kpi"><div class="sk" style="width:60%"></div><div class="sk" style="height:32px;width:75%"></div><div class="sk"></div></div>'.repeat(6)}</div><div class="card">${'<div class="sk"></div>'.repeat(7)}</div>`;
function falhou(m) { $('main').innerHTML = `<div class="card vz" role="alert"><h2>Os dados não abriram</h2><p>${esc(m)}</p><div class="acts">${btn('denovo', '', 'Tentar novamente', 'go')}${btn('out', '', 'Sair')}</div></div>` }
function toast(x, bs = '') { clearTimeout(timer); $('toast').hidden = false; $('toast').innerHTML = `<span>${esc(x)}</span>${bs}`; timer = setTimeout(() => { $('toast').hidden = true }, 8000) }

const VN = { visao: 'Início', pl: 'P&L e Margem', reservas: 'Reservas, Funil e Marketing', reputacao: 'Reputação e iFood', equipe: 'Equipe e Operação' };
const IR = (o, t, c = 'lnk') => btn('ir', JSON.stringify(o), t, c);

// ---------- Visão Executiva ----------
const KP = () => [['ns', 'Net Sales', NS()], ['g', 'Traffic', GU()], ['gp', 'Lucro Bruto', IX['Lucro Bruto']], ['mkt', 'Marketing', IX.Marketing], ['re', 'Restaurant EBITDA', IX['Restaurant EBITDA']], ['er', 'EBITDAR Margin', IX.EBITDAR]];
function statusKpi(k, i) {
  const c = cmpL(F.loja, F.p, i, 2, k === 'ns' || k === 'g' ? 'rs' : 'pct'); if (!c || !ok(c.d)) return null;
  return k === 'ns' || k === 'g' ? nivelDe(c.d, LIM.volume) : k === 'mkt' ? nivelDe(c.d, LIM.marketing, 1) : nivelDe(c.d, LIM.margem);
}
// Valor grande com unidade pequena, para caber sem perder a leitura
const big = t => { const m = String(t).match(/^(−?)(R\$\u00a0)?([\d.,]+)(.*)$/); return m ? `${m[1]}${m[2] ? `<small>${m[2].trim()}</small>` : ''}${m[3]}${m[4].trim() ? `<small class="u${m[4] === '%' ? ' pc' : ''}">${esc(m[4].trim())}</small>` : ''}` : esc(t) };
// Cartão em quatro camadas: rótulo e período, valor, variações, linha do tempo ou régua com o status
function cartao(o) {
  return `<article class="kpi"><div class="kh"><p class="ov">${esc(o.n)}<span>${esc(o.p)}</span></p><span class="ki">${o.i ? info(o.i) : ''}${o.m || ''}</span></div>
 <div class="kv">${o.a ? `<button type="button" data-a="ir" data-i="${esc(JSON.stringify(o.a))}" ${tip(o.t, 1)} aria-label="${esc(tipTxt(o.t))}. Abrir detalhe"><span class="kpi-value">${big(o.v)}</span></button>` : `<span class="kpi-value" ${o.t ? tip(o.t) : ''}>${big(o.v)}</span>`}${o.s ? `<p class="meta">${o.s}</p>` : ''}</div>
 <p class="ds">${o.d || ''}</p><div class="kf">${o.g || ''}${o.b || ''}</div></article>`;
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
  const m = cmpL(id, p, IX.EBITDAR, 2, 'pct'); if (m) L.push([`EBITDAR Margin em <b>${br(pctNS(id, p, IX.EBITDAR), 1)}%</b>, ${m.d ? `${sg(Math.abs(m.d), 1, ' p.p.').slice(1)} ${m.d < 0 ? 'abaixo' : 'acima'} do Budget` : 'igual ao Budget'}.`, fonte, { v: 'pl', linha: IX.EBITDAR }]);
  if (isLoja(real(id))) { const d = pioresLinhas(real(id), p)[0]; if (d) L.push([`O maior estouro de custo é <b>${esc(linN(d.i))}</b>: ${rs(d.x)} acima do Budget.`, fonte, { v: 'pl', linha: d.i }]) }
  const ids = escopo().map(s => s.id), f = V.rev.w.at(-1), x = semanas4(ids, f), y = semanas4(ids, f - 4);
  if (x && y) { const w = escopo().map(s => ({ s, q: semanas4([s.id], f) })).filter(z => z.q).sort((q, z) => z.q.p - q.q.p)[0]; L.push([`Avaliações de 1 a 3 estrelas: <b>${br(x.p, 1)}%</b> nas últimas 4 semanas, contra ${br(y.p, 1)}% nas 4 anteriores${ids.length > 1 ? `. ${esc(w.s.n)} tem a maior parte, ${br(w.q.p, 1)}%` : ''}.`, `Avaliações, W${f - 3} a W${f}`, { v: 'reputacao' }]) }
  const da = sum(escopo(), s => s.dez[0]), db = sum(escopo(), s => s.dez[2]); L.push([`Reservas de dezembro até ${esc(ids.length > 1 ? ate('tag') : escopo()[0].dez[1])}: <b>${br(da)}</b> contra ${br(db)} nos mesmos dias de ${ANO() - 1}.`, 'Tagme, sem pacotes', { v: 'reservas', m: V.tag.m.at(-1) }]);
  return `<ul class="brf">${L.slice(0, 5).map(l => `<li><p>${l[0]}</p><p class="meta">${esc(l[1])} · ${IR(l[2], 'Ver de onde vem')}</p></li>`).join('')}</ul>`;
}
function pioresLinhas(id, p) { return V.pl.l.map((l, i) => ({ l, i, v: val(id, p, i) })).filter(x => x.v && (x.l[3] === 2 || x.l[3] === 1 && !V.pl.l.some(z => z[3] === 2 && z[1] === x.l[2])) && x.v[2] < 0 && !/^\(-\)/.test(x.l[2])).map(x => ({ i: x.i, x: x.v[2] - x.v[1] })).filter(x => x.x > 0).sort((a, b) => b.x - a.x) }

const chv = (t, s, a) => `${t}:${s}:${a}`, adiado = k => !!V.adiados[k];
const IRA = { Reservas: { v: 'reservas' }, 'Avaliações': { v: 'reputacao' }, iFood: { v: 'reputacao', g: 'ifood' }, 'Retenção': { v: 'equipe' }, 'Experiência': { v: 'reputacao', g: 'fazer' } };
function destino(s, x) {
  if (IRA[x[1]]) return { ...IRA[x[1]], loja: s.id };
  const li = x[1] === 'Despesas' ? V.pl.l.findIndex(l => l[3] === 2 && x[3].startsWith(l[2])) : x[1] === 'Labor' ? IX['Funcionários'] : x[1] === 'COGS' ? IX['Custos das Mercadorias Vendidas'] : NS();
  return { v: 'pl', loja: s.id, p: D.per, linha: li < 0 ? null : li };
}
function queue() {
  const q = [], r = rank().filter(x => x.l === 'c' && !D.acoes.some(a => a.s === x.s.id && open(a)));
  if (r.length) q.push(['c', `${list(r.map(x => x.s.n))}: ${r.length > 1 ? 'críticas' : 'crítica'} e sem tarefa aberta`, 'Mandar tarefa', 'tab', 'acoes']);
  const lt = D.acoes.filter(late); if (lt.length) q.push(['a', `${list([...new Set(lt.map(a => byId[a.s].n))])}: tarefa passou do prazo`, 'Ver tarefas', 'tab', 'acoes']);
  const st = D.fontes.filter(stale); if (st.length) q.push(['a', `${list(st.map(s => s.n))}: ${st.length > 1 ? 'dados atrasados' : 'dado atrasado'}`, 'Subir arquivo', 'tab', 'dados']);
  const no = ST.filter(s => !D.pessoas.some(p => p.on && p.r === 'g' && p.s === s.id)); if (no.length) q.push(['a', no.length === ST.length ? 'Nenhuma loja tem gerente liberado no Brain' : no.length > 3 ? `${no.length} lojas sem gerente liberado no Brain` : `Sem gerente liberado no Brain: ${list(no.map(s => s.n))}`, 'Ver acessos', 'tab', 'acessos']);
  return q.length ? `<section class="card fina"><details class="mais so" data-k="pend" ${S.abre.pend ? 'open' : ''}><summary>${pl(q.length, 'pendência de gestão espera', 'pendências de gestão esperam')} uma decisão</summary><ul class="list">${q.map(x => `<li class="split"><p><i class="dot ${x[0]}"></i>${esc(x[1])}</p>${btn(x[3], x[4], x[2])}</li>`).join('')}</ul></details></section>` : '';
}
const COLS = () => {
  const f = V.rev.w.at(-1), m = i => s => cmpL(s, F.p, i, 2, 'pct');
  return [['st', 'Status', s => isLoja(s) ? score(byId[s]) : null], ['ns', 'Net Sales', s => val(s, F.p, NS())?.[1]], ['nb', 'Net Sales vs. Budget', s => cmpL(s, F.p, NS(), 2)], ['ny', 'Net Sales vs. ' + (ANO() - 1), s => cmpL(s, F.p, NS(), 0)], ['tb', 'Traffic vs. Budget', s => cmpL(s, F.p, GU(), 2)], ['cg', 'COGS vs. Budget', m(IX['Custos das Mercadorias Vendidas'])], ['lb', 'Labor vs. Budget', m(IX['Funcionários'])], ['em', 'EBITDAR Margin', s => pctNS(s, F.p, IX.EBITDAR)], ['ed', 'EBITDAR Margin vs. Budget', m(IX.EBITDAR)],
    ['dz', 'Reservas dez vs. ' + (ANO() - 1), s => { const z = isLoja(s) ? [byId[s]] : ST, v = vs(sum(z, x => x.dez[0]), sum(z, x => x.dez[2])); return { d: v, u: '%', p: 'reservas' } }], ['nt', 'Nota, 4 semanas', s => semanas4(isLoja(s) ? [s] : ST.map(x => x.id), f)?.nota], ['lo', 'De 1 a 3 ★', s => semanas4(isLoja(s) ? [s] : ST.map(x => x.id), f)?.p], ['rt', `Retenção 12m, meta ${D.meta_ret}%`, s => V.ret[s] ? 100 * V.ret[s][0] : null]];
};
const nv = { nb: LIM.volume, ny: null, tb: LIM.volume, dz: LIM.reservas, ed: LIM.margem };
const serie = { em: s => [V.eb[s].p.map(x => 100 * x), {}, pc1, `P01 a ${D.per}`], nt: s => [V.rev.w.map(w => semanas4(isLoja(s) ? [s] : ST.map(x => x.id), w, 1)?.nota ?? null), {}, est, `W${V.rev.w[0]} a W${V.rev.w.at(-1)}`], dz: s => [V.tag.v[s].slice(12), { fc: 11 }, br, `jan a dez/${String(ANO()).slice(2)}, dezembro é Forecast`] };
function celula(k, x, s, mx, sp) {
  if (x === null || x === undefined) return `<span ${dica0(k === 'st' ? 'O status é por loja' : semDado)}>${NA}</span>`;
  const g = sp && serie[k] && s ? (([v, o, f, t]) => spark(v, `Tendência, ${t}: de ${f(v.find(ok))} a ${f(v.filter(ok).at(-1))}`, { w: 72, ...o }))(serie[k](s)) : '';
  if (k === 'ns') return mi(x); if (k === 'em') return pc1(x) + g; if (k === 'nt') return est(x) + g;
  if (k === 'st') { const l = lvl(x); return bdg(l, LV[l]) }
  if (k === 'lo') { const l = nivelDe(x, LIM.notas, 1); return `<span class="${l === 'e' ? '' : 'tneg'}">${pc1(x)}${l === 'e' ? '' : `<small>${ST_N[l].toLowerCase()}</small>`}</span>` }
  if (k === 'rt') return `<span class="${x < D.meta_ret ? 'tneg' : ''}">${pc1(x)}${x < D.meta_ret ? '<small>abaixo</small>' : ''}</span>`;
  return delta(x.p, x.d, x.u) + (mx ? dvi(x.d, mx, tom(x.p, x.d)) : g);
}
// O que o tooltip de cada coluna mostra
function tipNove(k, s) {
  const f4 = V.rev.w.at(-1), i = { ns: NS(), nb: NS(), ny: NS(), tb: GU(), cg: IX['Custos das Mercadorias Vendidas'], lb: IX['Funcionários'], em: IX.EBITDAR, ed: IX.EBITDAR }[k]; if (i !== undefined) return tipPL(s, F.p, i);
  if (k === 'dz') return tipDez(isLoja(s) ? [byId[s]] : ST, nomeLoja(s));
  if (k === 'nt' || k === 'lo') { const q = semanas4(isLoja(s) ? [s] : ST.map(x => x.id), f4); return { h: `${nomeLoja(s)} · Avaliações · W${f4 - 3} a W${f4}`, r: q ? [['Nota média', est(q.nota)], ['Avaliações', br(q.n)], ['De 1 a 3 ★', `${br(q.lo)} (${pc1(q.p)})`]] : [], n: q ? '' : semDado, f: 'Avaliações por semana' } }
  if (k === 'rt') { const q = V.ret[s]; return { h: `${nomeLoja(s)} · Retenção em 12 meses · ${D.per}`, r: q ? [['Retenção', pc1(100 * q[0])], ['Meta', br(D.meta_ret) + '%'], ...(ok(q[2]) ? [['Saídas no ano', `${br(q[2])}, teto até o ${D.per} de ${br(tetoP(q))}`]] : [])] : [], d: q ? [dif('retencao', 'vs. meta', '', 100 * q[0] - D.meta_ret, ' p.p.')] : [], n: q ? s === V.nc ? 'O relatório marca esta loja com um asterisco sem explicação.' : '' : semDado, f: `Retenção ${D.per}` } }
  return null;
}
// Saídas até o período fechado se comparam com a parte do teto do ano que já correu
const tetoP = q => ok(q?.[3]) ? Math.round(q[3] * +D.per.slice(1) / 12) : null, saldoP = q => ok(tetoP(q)) ? tetoP(q) - q[2] : null, notaT = q => `Teto até o ${D.per}: ${D.per.slice(1)} de 12 períodos do teto do ano, de ${br(q[3])}.`;
const tipDez = (z, n) => { const a = sum(z, x => x.dez[0]), b = sum(z, x => x.dez[2]); return { h: `${n} · Reservas de dezembro`, b: ['Parcial'], r: [['Real ' + ANO() + ' até agora', br(a)], ['Mesmos dias de ' + (ANO() - 1), br(b)]], d: [dif('reservas', 'vs. ' + (ANO() - 1), sgm(a - b, br), vs(a, b))], n: 'Sem os pacotes de fim de ano.', f: `Tagme, até ${z.length > 1 ? ate('tag') : z[0].dez[1]}` } };
const fundo = (k, x) => x && (k === 'st' ? lvl(x) === 'c' : k === 'cg' ? nivelDe(x.d, LIM.cogs, 1) === 'c' : k === 'lb' ? nivelDe(x.d, LIM.labor, 1) === 'c' : k === 'lo' ? nivelDe(x, LIM.notas, 1) === 'c' : k === 'rt' ? x - D.meta_ret <= LIM.retencao.critico : nv[k] && nivelDe(x.d, nv[k]) === 'c');
// ---------- Início e loja ----------
// A tela abre com uma frase, segue com o que pede decisão e só depois mostra os números. Um número escolhido comanda o gráfico abaixo dele.
const setaP = '<svg class="ch" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.500 5l5 5-5 5"/></svg>';
const forte = (d, t) => `<strong class="${d < 0 ? 'neg' : 'pos'}">${t}</strong>`;
// Posição de uma loja entre todas, da melhor para a pior, na coluna pedida da tabela
function posicao(k) {
  const c = COLS().find(x => x[0] === k), n = v => v === null || v === undefined ? null : typeof v === 'object' ? ok(v.d) ? v.d * POLARIDADE[v.p] : null : k === 'lo' ? -v : v;
  return ST.map(s => ({ s, v: n(c[2](s.id)) })).filter(x => ok(x.v)).sort((a, b) => b.v - a.v);
}
function frase() {
  const id = F.loja, um = isLoja(real(id)), k = refK(), rf = refN(k), v = val(id, F.p, NS()), c = cmpL(id, F.p, NS(), k), g = cmpL(id, F.p, GU(), k), m = cmpL(id, F.p, IX.EBITDAR, k, 'pct'), s = um && byId[real(id)], de = rf === 'Budget' ? 'do Budget' : 'de ' + rf;
  const cr = rank().filter(x => x.l === 'c' && escopo().includes(x.s)), tm = um ? sigs(s).filter(x => x[0] >= LIM.nivel.atencao).length : 0;
  const quem = um ? nomeLoja(id) : id === 'brasil_total' ? 'A rede' : nomeLoja(id), t1 = !v ? 'Sem Net Sales neste recorte.' : `${esc(quem)} ${F.p === 'YTD' ? 'soma' : 'fechou o ' + D.per + ' em'} ${mi(v[1])}${F.p === 'YTD' ? ' no ano' : ''}, ${forte(c.d, updown(c.d))} ${de}.`;
  const t2 = um ? tm ? `${btn('vaiA', '', pl(tm, 'tema pede', 'temas pedem') + ' atenção', 'lnk')}.` : 'Nenhum tema passou do limite.' : cr.length ? `${btn('vaiA', '', pl(cr.length, 'loja precisa', 'lojas precisam') + ' de você', 'lnk')}.` : 'Nenhuma loja em nível crítico.';
  const L = []; if (c && g && ok(g.d)) L.push(c.d < 0 && g.d < 0 ? `${g.d / c.d >= .5 ? 'O que mais pesou foi o Traffic' : 'O que mais pesou foi o PPA, com o Traffic'}, ${updown(g.d)}.` : `Traffic ${updown(g.d)}.`);
  if (m && ok(m.d)) L.push(`EBITDAR Margin em ${pc1(pctNS(id, F.p, IX.EBITDAR))}, ${sg(Math.abs(m.d), 1, ' p.p.').slice(1)} ${m.d < 0 ? 'abaixo' : 'acima'} ${de}.`);
  const r = rank().map(x => x.s.id), i = um ? r.indexOf(s.id) : -1, viz = (n, d) => { const z = r[(i + n + r.length) % r.length]; return `<button type="button" class="ico bd0" data-a="ir" data-i="${esc(JSON.stringify({ loja: z }))}" aria-label="${n < 0 ? 'Loja anterior' : 'Próxima loja'}: ${esc(byId[z].n)}" title="${esc(byId[z].n)}">${d}</button>` };
  return `<header class="ab0"><div class="ab-l"><p class="ab-o">${um ? `${IR({ loja: 'brasil_total' }, 'Brasil')}<i aria-hidden="true">/</i><b>${esc(nomeLoja(id))}</b><span>${esc(s.c)}</span>${bdg(lvl(score(s)), LV[lvl(score(s))])}<em>nota ${Math.round(score(s))} de 100</em>` : `<b>${esc(nomeLoja(id))}</b><span>${esc(perN(F.p))}, fechado em ${esc(ate('res'))}</span>`}</p>
 <h1>${t1} <span>${t2}</span></h1><p class="lead">${L.map(esc).join(' ')}</p>
 <details class="mais fina0" data-k="brf" ${S.abre.brf ? 'open' : ''}><summary>Resumo completo, com as fontes</summary>${briefing()}</details></div>
 ${um ? `<div class="ab-r">${viz(-1, setaP.replace('class="ch"', 'class="ch vira"'))}${viz(1, setaP)}${btn('nova', s.id, 'Nova tarefa', 'go')}</div>` : ''}</header>`;
}
// Um alerta por linha: quem, o quê e o botão. O porquê abre embaixo.
const causa = (s, x) => x[1] === 'Net Sales' ? pesoTraffic(s) >= .5 ? 'puxado por Traffic' : 'puxado por PPA' : '';
function alertaLi(a) {
  const { s, x, i } = a, um = isLoja(real(F.loja)), h = x[1] === 'Experiência', n = h ? 'i' : lvl(x[0]) === 'e' ? 'i' : lvl(x[0]), k = chv('sig', s.id, x[1]), kk = `av-${s.id}-${i}`, tj = doSinal(s, i), c = causa(s, x), mt = sigs(s).filter(z => z !== x && z[0] >= LIM.nivel.atencao).length;
  return `<li class="av ${n}"><details data-k="${kk}" ${S.abre[kk] ? 'open' : ''}><summary>${setaP}<span class="av-t"><b>${esc(um ? h ? 'Avaliações' : x[1] : s.n)}</b><span>${esc(sigT(x))}${c ? `<i>, ${c}</i>` : ''}</span></span>${bdg(n, { c: um ? 'Crítico' : 'Crítica', a: 'Atenção', i: 'Info' }[n])}</summary>
 <div class="av-c"><p>${esc(sigE(x))}</p><p><b>O que fazer:</b> ${esc(x[5])}</p><p class="meta">${esc(x[6].replace(/ \(dezembro.*/, ''))}${h ? ' · hipótese, fora da nota' : ` · nota ${Math.round(x[0])} de 100`}</p>
 <div class="acts">${IR(destino(s, x), 'Ver a conta', ' ')}${um ? '' : IR({ loja: s.id }, mt ? `Abrir ${s.n}, mais ${pl(mt, 'tema', 'temas')}` : 'Abrir ' + s.n, ' ')}${btn('ia', `${s.n}: ${sigT(x)}`, `Perguntar ao ${D.marca}`)}<details class="mn"><summary aria-label="Esconder este alerta">⋯</summary><div>${LIM.adiar.map(d => btn('adia', k + '|' + d, `Esconder por ${d} dias`)).join('')}</div></details></div></div></details>
 <div class="av-b">${tj ? btn('verT', tj.id, TS[sitT(tj)][1], '', `aria-label="Ver tarefa de ${esc(s.n)}"`) : btn('direct', s.id + '|' + i, 'Mandar tarefa', '', `aria-label="Mandar tarefa para ${esc(s.n)}: ${esc(sigT(x))}"`)}</div></li>`;
}
function alertas() {
  const um = isLoja(real(F.loja)), all = escopo().flatMap(s => { const c = s.sig.map((x, i) => ({ s, x, i })).filter(a => !S.off.includes(a.x[1]) && !adiado(chv('sig', s.id, a.x[1]))).sort((a, b) => (a.x[1] === 'Experiência') - (b.x[1] === 'Experiência') || b.x[0] - a.x[0]); return um ? c : c.filter(a => a.x[1] !== 'Experiência').slice(0, 1) }).sort((a, b) => um ? 0 : b.x[0] - a.x[0]);
  const top = all.filter(a => a.x[1] !== 'Experiência' && a.x[0] >= LIM.nivel.atencao).slice(0, um ? 5 : LIM.alertas), rest = all.filter(a => !top.includes(a)), esc0 = Object.keys(V.adiados).filter(k => k.startsWith('sig:') && escopo().some(s => k.split(':')[1] === s.id));
  return `<section class="card lst" id="aten" tabindex="-1"><div class="ch-h"><div><h2>${um ? 'O que pesa nesta loja' : 'Precisa de você'}</h2><p class="meta">${um ? 'Do mais grave para o menos grave' : 'O tema mais grave de cada loja'}</p></div>${info('al')}</div>
 ${top.length ? `<ul class="avs">${top.map(alertaLi).join('')}</ul>` : `<div class="vz okz">${ico('ok')}<p><b>Tudo dentro do esperado.</b> Nenhum tema passou do limite de atenção.</p></div>`}
 ${rest.length ? `<details class="mais pe" data-k="al" ${S.abre.al ? 'open' : ''}><summary>${um ? `Ver mais ${pl(rest.length, 'tema', 'temas')}` : `Ver as outras ${rest.length} lojas`}</summary><ul class="avs">${rest.map(alertaLi).join('')}</ul></details>` : ''}
 ${esc0.length ? `<details class="mais pe" data-k="esc" ${S.abre.esc ? 'open' : ''}><summary>Escondidos por você (${esc0.length})</summary><ul class="list">${esc0.map(k => { const [, s, a] = k.split(':'); return `<li class="split"><p>${esc(byId[s].n)}, ${esc(a)} <span class="meta">até ${dm(fromIso(V.adiados[k]))}</span></p>${btn('adia', k + '|0', 'Trazer de volta')}</li>` }).join('')}</ul></details>` : ''}</section>`;
}
// Resultado: seis números em uma faixa só. O número tocado escolhe o gráfico de baixo.
function resultado() {
  const id = F.loja, K = KP(), cel = IAC.matches, [ak, , ai] = K.find(x => x[0] === S.met) || K[0];
  const faixaK = K.map(([k, n, i]) => {
    const v = val(id, F.p, i), r = k !== 'ns' && k !== 'g', st = statusKpi(k, i);
    return `<button type="button" class="mt0" data-a="met" data-i="${k}" ${cel ? 'aria-haspopup="dialog"' : `aria-pressed="${k === ak}"`} ${v ? tip(tipPL(id, F.p, i), 1) : ''}><span class="mt-n">${esc(n)}${st && st !== 'e' ? `<i class="nv ${st}" title="${ST_N[st]}"></i><span class="sr">${ST_N[st]}</span>` : ''}</span><span class="kpi-value">${big(!v ? NA : k === 'g' ? br(v[1]) : r ? pc1(pctNS(id, F.p, i)) : mi(v[1]))}</span><span class="ds">${doisD((q, l) => { const c = cmpL(id, F.p, i, q, r ? 'pct' : 'rs'); return delta(polL(i), c && c.d, c ? c.u : '%', l) })}</span></button>`;
  }).join('');
  return `<section class="card res" id="x-res"><div class="ch-h"><div><h2>Resultado</h2><p class="meta">${esc(perN(F.p))}. Toque em um número para ver a conta por loja.</p></div>${IR({ v: 'pl', linha: ai }, 'Abrir no P&L', ' ')}</div>
 <div class="mts" role="group" aria-label="Escolha o número">${faixaK}</div>
 ${cel ? '' : `<div class="res-b">${contaNum()}</div>`}</section>`;
}
// A conta do número escolhido. No computador fica embaixo da faixa; no celular abre em uma folha.
function contaNum() {
  const id = F.loja, um = isLoja(real(id)), K = KP(), at = K.find(x => x[0] === S.met) || K[0], [ak, an, ai] = at, ra = !['ns', 'g'].includes(ak);
  const v = val(id, F.p, ai), f = x => ak === 'g' ? br(x) : mi(x), guarda = F.linha; F.linha = ai; const rk = desvio(); F.linha = guarda;
  const cen = v ? grupos([{ n: um ? nomeLoja(id) : nomeLoja(id), k: ra ? `<small>${esc(pc1(pctNS(id, F.p, ai)))} de Net Sales</small>` : '', g: [['c25', mostra(ai, v[0]), `${ANO() - 1}: ${f(mostra(ai, v[0]))}`], ['c26', mostra(ai, v[1]), `Real: ${f(mostra(ai, v[1]))}`], ['corc', mostra(ai, v[2]), `Budget: ${f(mostra(ai, v[2]))}`]], t: tipPL(id, F.p, ai) }]) : vazioT('Sem dado para este recorte.');
  return `${rk}<section class="card" id="x-cen"><div class="ch-h"><div><h2>${esc(an)}, ${esc(nomeLoja(id))}</h2><p class="meta">${lente(ai) < 0 ? 'Custo em valor absoluto' : ak === 'g' ? 'Guests, in + off' : 'Em R$'}</p></div>${info(ak)}</div>${cen}${um ? '' : somam(ai)}${um || !['g', 'ns'].includes(ak) ? linhaEr(id) : recente()}</section>`;
}
function folhaNum() {
  const id = F.loja, [ak, an, ai] = KP().find(x => x[0] === S.met) || KP()[0], v = val(id, F.p, ai), rz = !['ns', 'g'].includes(ak); if (F.v !== 'visao') return null;
  return [an, `<div class="n-cab"><p class="kpi-value">${big(!v ? NA : ak === 'g' ? br(v[1]) : rz ? pc1(pctNS(id, F.p, ai)) : mi(v[1]))}</p><p class="ds">${doisD((q, l) => { const c = cmpL(id, F.p, ai, q, rz ? 'pct' : 'rs'); return delta(polL(ai), c && c.d, c ? c.u : '%', l) })}</p><p class="meta">${esc(nomeLoja(id))}, ${esc(perN(F.p))}</p></div>${contaNum()}`, IR({ v: 'pl', linha: ai }, 'Abrir no P&L', ' ')];
}
function linhaEr(id) {
  const e = V.eb[id]; if (!e) return ''; const xs = e.p.map((_, i) => 'P' + String(i + 1).padStart(2, '0')), y = e.p.map(x => 100 * x), z = y.length - 1;
  return `<h3 class="sb0">EBITDAR Margin de ${xs[0]} a ${xs[z]}</h3>` + graf('erl', 170, w => linhas(w, 170, xs, [{ v: y, c: 'c26', id }], { u: '%', r: 14, al: `EBITDAR Margin de ${nomeLoja(id)}: de ${pc1(y[0])} em ${xs[0]} a ${pc1(y[z])} em ${xs[z]}`, tip: i => ({ h: `${nomeLoja(id)} · EBITDAR Margin · ${xs[i]}/${ANO()}`, r: [[RE(), br(y[i], 2) + '%']], d: i ? [dif('resultado', 'vs. ' + xs[i - 1], '', y[i] - y[i - 1], ' p.p.')] : [], f: `BOLT, P01 a ${D.per}` }) }));
}
// Traffic mais novo que o P&L: o BOLT da última semana
function recente() {
  const r = escopo().map(s => ({ s, v: vs(s.b.clientes[0], s.b.clientes[1]) })).sort((a, b) => a.v - b.v);
  return `<h3 class="sb0">Mais recente: BOLT até ${esc(ate('bolt'))}</h3><p class="meta">Traffic PTD vs. Budget, In Dining. Ao lado, a diferença em guests.</p><ul class="mini0">${r.map(x => `<li><span>${IR({ loja: x.s.id }, x.s.n)}</span><span>${br(x.s.b.clientes[0])} <small>${sgm(x.s.b.clientes[0] - x.s.b.clientes[1], br)}</small></span>${delta('traffic', x.v)}</li>`).join('')}</ul>`;
}
function somam(i) {
  const k = refK(), s = POLARIDADE[polL(i)], f = escopo().map(z => ({ z, d: (cmpL(z.id, F.p, i, k)?.abs ?? 0) * s })), neg = f.filter(x => x.d < 0).sort((a, b) => a.d - b.d), t = sum(neg, x => x.d); if (neg.length < 4) return '';
  return `<p class="nota0"><b>${esc(list(neg.slice(0, 3).map(x => x.z.n)))}</b> respondem por ${br(100 * sum(neg.slice(0, 3), x => x.d) / t)}% do desvio desfavorável das ${neg.length} lojas fora ${k === 2 ? 'do Budget' : 'de ' + refN(k)}.</p>`;
}
// As lojas lado a lado, em três recortes, para caber sem rolar para o lado
const VIS = { res: ['Resultado', ['st', 'ns', 'nb', 'ny', 'tb', 'em']], cus: ['Custos e margem', ['st', 'cg', 'lb', 'ed', 'em']], cli: ['Clientes e equipe', ['st', 'dz', 'nt', 'lo', 'rt']] };
function nove() {
  const C = COLS().filter(c => VIS[S.vis][1].includes(c[0]) && (F.cmp === 'ambos' || c[0] !== (F.cmp === 'orc' ? 'ny' : 'nb'))), vo = x => x && typeof x === 'object' ? x.d : x, ord = S.ord, oc = C.find(c => c[0] === ord[0]) || C[0], livre = S.ord[2] && C.some(c => c[0] === ord[0]);
  const k0 = livre ? oc : ['', '', s => isLoja(s) ? -score(byId[s]) : 0], dir = livre ? ord[1] : 1, ls = escopo().map(s => s.id).sort((a, b) => dir * ((vo(k0[2](a)) ?? 1e9) - (vo(k0[2](b)) ?? 1e9))), row = s => C.map(c => [c[0], c[2](s)]), rede = F.loja === 'brasil_total' ? ['brasil_total'] : [];
  const BAR = ['nb', 'ny', 'tb', 'cg', 'lb', 'ed', 'dz'], mx = Object.fromEntries(C.filter(c => BAR.includes(c[0])).map(c => [c[0], Math.max(...[...rede, ...ls].map(s => Math.abs(vo(c[2](s)) ?? 0)), .01)]));
  const nome = s => `${IR({ loja: s }, nomeLoja(s))}${s === V.nc ? NC : ''}`, td = (s, k, x) => { const t = tipNove(k, s); return `<td ${t && x !== null && x !== undefined ? tip(t, 1) : ''}>${celula(k, x, s, mx[k], 1)}</td>` };
  const cc = C.filter(c => c[0] !== 'st').map(c => c[0]), cm = S.cm[S.vis] && (cc.includes(S.cm[S.vis]) ? S.cm[S.vis] : cc[0]);
  const N = { ns: 'Net Sales', em: 'EBITDAR Margin' }, nt = { res: '', cus: 'Diferenças em p.p. de Net Sales. Custo acima do Budget é desfavorável.', cli: `Reservas de dezembro até ${ate('tag')}, ${parc}. Avaliações até ${ate('rev')}.` }[S.vis];
  return `<section class="card" id="x-nove"><div class="ch-h"><div><h2>${ls.length === 9 ? 'As 9 lojas' : ls.length > 1 ? `As ${ls.length} lojas` : 'A loja'}</h2><p class="meta">${livre ? `Ordem: ${esc(oc[1])}` : 'Da que mais precisa de atenção para a que menos precisa'}. Toque na loja para abrir.</p></div>${info('crit')}</div>
 ${troca('vis', 'O que comparar', S.vis, Object.entries(VIS).map(([k, v]) => [k, v[0]]))}
 <div class="scroll nb only-d" tabindex="0" role="region" aria-label="Tabela das lojas"><table class="t9"><thead><tr><th scope="col" class="name">Loja</th>${C.map(c => `<th scope="col" aria-sort="${livre && c[0] === ord[0] ? ord[1] > 0 ? 'ascending' : 'descending' : 'none'}"><button type="button" data-a="ord" data-i="${c[0]}">${esc(c[1])}${livre && c[0] === ord[0] ? ord[1] > 0 ? ' ▲' : ' ▼' : ''}</button></th>`).join('')}</tr></thead><tbody data-nav="${C.length}">${rede.map(s => `<tr class="ref"><th scope="row" class="name">Brasil</th>${row(s).map(([k, x]) => td(s, k, x)).join('')}</tr>`).join('')}${ls.map(s => `<tr${lj(s)}${irA({ loja: s })}><th scope="row" class="name">${nome(s)}</th>${row(s).map(([k, x]) => td(s, k, x)).join('')}</tr>`).join('')}</tbody></table></div>
 <div class="only-m um">${escolhe('cm', S.vis, C.filter(c => c[0] !== 'st').map(c => [c[0], c[1]]), cm)}${cm ? `<ul class="um9">${[...rede, ...ls].map(s => { const r = Object.fromEntries(row(s)), b = s === 'brasil_total'; return `<li${b ? ' class="ref"' : lj(s) + irA({ loja: s })}><div>${b ? '<b>Brasil</b>' : nome(s)}${b ? '' : marca(lvl(r.st), LV[lvl(r.st)])}</div><div class="u-v">${celula(cm, r[cm], s, mx[cm], 1)}</div></li>` }).join('')}</ul>` : `<ul class="cards9">${[...rede, ...ls].map(s => { const r = Object.fromEntries(row(s)); return `<li${s === 'brasil_total' ? ' class="ref"' : ''}><div class="c9h">${s === 'brasil_total' ? '<b>Brasil</b>' : nome(s)}${s === 'brasil_total' ? '' : celula('st', r.st)}</div><dl>${C.filter(c => c[0] !== 'st').map(c => `<div><dt>${esc(N[c[0]] || c[1].replace('Net Sales vs.', 'vs.'))}</dt><dd>${celula(c[0], r[c[0]])}</dd></div>`).join('')}</dl></li>` }).join('')}</ul>`}</div>
 ${nt ? `<p class="meta nt">${nt}</p>` : ''}
 <details class="mais pe" data-k="calc" id="calc" ${S.abre.calc ? 'open' : ''}><summary>Como o status é calculado</summary><div><p>O Brain dá uma nota a cada problema. O status é a média das três maiores notas da loja, e o que falta conta zero. <b>Crítica</b> a partir de ${LIM.nivel.critico}, <b>atenção</b> de ${LIM.nivel.atencao} a ${LIM.nivel.critico - 1}. Os cortes são hipótese, a validar com a operação. Desmarque um tema para ver a ordem sem ele, só na sua tela.</p>
 <div class="calc">${D.conta.map((t, i) => `<label for="t${i}"><input type="checkbox" id="t${i}" data-t0="${esc(t[0])}" ${S.off.includes(t[0]) ? '' : 'checked'}><span>${esc(t[0])}<small>${esc(t[1])}</small></span></label>`).join('')}</div></div></details></section>`;
}
// Onde a loja está entre as 9, tema por tema
function lugar() {
  const id = real(F.loja), rf = refN(refK()), L = [[refK() === 2 ? 'nb' : 'ny', 'Net Sales vs. ' + rf], ['tb', 'Traffic vs. Budget'], ['cg', 'COGS vs. Budget'], ['lb', 'Labor vs. Budget'], ['ed', 'EBITDAR Margin vs. Budget'], ['nt', 'Nota, 4 semanas'], ['rt', 'Retenção 12 meses']];
  return `<section class="card"><div class="ch-h"><div><h2>Lugar entre as lojas</h2><p class="meta">1º é o melhor resultado. A marca cheia é ${esc(nomeLoja(id))}.</p></div></div><ul class="lug">${L.map(([k, n]) => { const p = posicao(k), i = p.findIndex(x => x.s.id === id), x = COLS().find(c => c[0] === k)[2](id); if (i < 0) return `<li><span>${esc(n)}</span><b>${NA}</b></li>`; const t = i < p.length / 3 ? 'pos' : i >= p.length * 2 / 3 ? 'neg' : 'neu'; return `<li><span>${esc(n)}</span><span class="lv">${celula(k, x, null)}</span><span class="pts" role="img" aria-label="${i + 1}º de ${p.length}">${p.map((z, j) => `<i class="${j === i ? 'eu ' + t : ''}" title="${j + 1}º ${esc(z.s.n)}"></i>`).join('')}</span><b>${i + 1}º</b></li>` }).join('')}</ul></section>`;
}
function daLoja() {
  const s = byId[real(F.loja)], b = s.b, h = vs(s.dez[0], s.dez[2]);
  const li = [['Traffic PTD', br(b.clientes[0]), `Budget ${br(b.clientes[1])}`, b.clientes[0] < b.clientes[1] * .97, ['traffic', vs(b.clientes[0], b.clientes[1])]], ['PPA PTD', rs2(b.ticket_medio[0]), `Budget ${rs2(b.ticket_medio[1])}`, b.ticket_medio[0] < b.ticket_medio[1] * .97, ['ppa', vs(b.ticket_medio[0], b.ticket_medio[1])]], ['Meat, R$/kg', rs2(b.carne_custo_kg[0]), 'Budget ' + rs2(b.carne_custo_kg[1]), vs(...b.carne_custo_kg) > 2, ['custo', vs(...b.carne_custo_kg)]], ['Merchant Centric YTD', est(b.merchant_centric[0]), 'Target ' + est(b.merchant_centric[1]), b.merchant_centric[0] < b.merchant_centric[1]], ['Ecosure', br(b.ecosure[0], 1) + '%', 'Target ' + br(b.ecosure[1]) + '%', b.ecosure[0] < b.ecosure[1]], ['Retenção em 12 meses', br(s.ret[0], 1) + '%', `Meta ${br(D.meta_ret)}%, ${s.ret[1]} saídas no ano`, s.ret[0] < D.meta_ret], ['Reservas de dezembro', br(s.dez[0]), `Até ${s.dez[1]}, contra ${ANO() - 1}`, h < -5, ['reservas', h]]];
  return `<section class="card"><div class="ch-h"><div><h2>Indicadores mais recentes</h2><p class="meta">BOLT até ${ate('bolt')}, In Dining</p></div>${info('bolt')}</div><ul class="ind">${li.map(x => `<li class="${x[3] ? 'fora' : ''}"><span>${esc(x[0])}</span><b>${esc(x[1])}</b><small>${esc(x[2])}</small>${x[4] ? delta(x[4][0], x[4][1]) : `<span class="d ${x[3] ? 'neg' : 'pos'}">${x[3] ? 'Fora da meta' : 'Na meta'}</span>`}</li>`).join('')}</ul></section>`;
}
function gerenteLoja() {
  const s = byId[real(F.loja)], gm = D.pessoas.filter(p => p.r === 'g' && p.on && p.s === s.id), u = D.uso.lojas[s.id], ac = D.acoes.filter(x => x.s === s.id && x.st !== 'cancelada');
  return `<section class="card"><div class="ch-h"><div><h2>Tarefas da loja</h2><p class="meta">${gm.length ? `Gerente liberado: ${esc(list(gm.map(p => p.n)))}. ${br(sum(u || []))} usos em 7 dias.` : 'Nenhum gerente desta loja está liberado no Brain.'}</p></div></div>${ac.length ? `<ul class="tls est">${ac.map(a => cartaoT([a])).join('')}</ul>` : `<div class="nada0"><p>Nenhuma tarefa ainda. Mande a primeira a partir de um tema acima.</p></div>`}${gm.length ? '' : `<div class="acts">${btn('tab', 'acessos', 'Liberar gerente')}</div>`}</section>`;
}
// Até que dia vai cada fonte, à vista na primeira tela. A lista e as datas vêm do servidor.
const datas = () => `<section class="card" id="datas"><div class="ch-h"><div><h2>Até que dia vão os dados</h2><p class="meta">As comparações com ${ANO() - 1} e Budget param no último dado recebido. Previsão aparece marcada.</p></div></div><ul class="dts">${D.fontes.map(f => `<li><span>${esc(f.n)}</span><b>${esc(ate(f.id))}</b></li>`).join('')}</ul></section>`;
// As fases do projeto: hoje os arquivos entram à mão; depois, integração automática
const fases = () => '<section class="card" id="fases"><div class="ch-h"><h2>Como os dados chegam</h2></div><ol class="fz"><li class="on"><b>Fase 1, agora</b><p>Envio manual. Os números vão até a data do último arquivo recebido.</p></li><li><b>Próximas fases</b><p>Integração automática de todos os dados, em tempo real, sem envio manual.</p></li></ol></section>';
function visao() {
  if (isLoja(real(F.loja))) return frase() + `<div class="duo"><div class="col0">${alertas()}${gerenteLoja()}</div>${lugar()}</div>` + resultado() + daLoja() + sugeridas() + datas();
  return frase() + tira() + alertas() + resultado() + nove() + queue() + datas();
}
const HZ = ['0 a 30 dias', '31 a 90 dias', '3 a 12 meses'], HD = [30, 90, 270];
const jaTem = a => D.acoes.some(x => x.s === a[0] && (x.o?.k === 'voc' + a[1] || x.x === a[3].slice(0, 280)) && x.st !== 'cancelada');
function acaoLi(a, det) {
  const i = V.acoes.indexOf(a), k = chv('voc', a[0], 'h' + a[1]);
  return `<li class="ac"><div><p>${isLoja(real(F.loja)) ? `<b>${esc(byId[a[0]].n)}</b>` : IR({ loja: a[0] }, byId[a[0]].n)} · ${HZ[a[1]]} <span class="bdg info">hipótese</span></p><p>${esc(a[2])}</p><p class="cau"><b>Ação:</b> ${esc(a[3])}</p><p class="meta">KPI proposto: ${esc(a[4])}</p>${det ? `<details class="mais"><summary>Pontos fortes e fricções</summary><p><b>Pontos fortes:</b> ${esc(a[5])}</p><p><b>Fricções:</b> ${esc(a[6])}</p></details>` : ''}</div>
 ${jaTem(a) ? `<p class="meta">${ico('ok')} Já virou tarefa</p>` : adiado(k) ? `<div class="acts"><span class="meta">Dispensada até ${dm(fromIso(V.adiados[k]))}</span>${btn('adia', k + '|0', 'Trazer de volta')}</div>` : `<div class="acts">${btn('aprova', i, 'Mandar tarefa', '', `aria-label="Mandar tarefa para ${esc(byId[a[0]].n)}"`)}${btn('adia', k + '|90', 'Dispensar')}</div>`}</li>`;
}
function sugeridas(det) {
  const um = isLoja(real(F.loja)), r = rank().map(x => x.s.id), all = V.acoes.filter(a => escopo().some(s => s.id === a[0]) && a[1] === +S.hz).sort((a, b) => r.indexOf(a[0]) - r.indexOf(b[0])), viva = all.filter(a => !adiado(chv('voc', a[0], 'h' + a[1])) || det), ls = det || um ? viva : viva.slice(0, 3);
  return `<section class="card" id="sug"><div class="ch-h"><div><h2>Ações sugeridas ${um ? '' : 'por loja'}</h2><p class="meta">Saem das avaliações. São hipóteses, não resultado medido. Você confere o texto antes de mandar.</p></div></div>${troca('hz', 'Horizonte', S.hz, HZ.map((h, i) => [i, h]))}
 <ul class="acl">${ls.map(a => acaoLi(a, det)).join('') || '<li>Nada neste horizonte.</li>'}</ul>${!det && !um && viva.length > 3 ? '' : ''}</section>`;
}
const ptd = () => {
  const r = escopo().map(s => { const c = s.b.clientes, v = vs(c[0], c[1]); return { n: s.n, id: s.id, v, d: c[0] - c[1], c: tom('traffic', v), a: { loja: s.id }, k: `${br(c[0])} guests`, rot: sg(v), rot2: sgm(c[0] - c[1], br), t: { h: `${s.n} · Traffic PTD · In Dining`, r: [[RE(), br(c[0]) + ' guests'], [BU(), br(c[1]) + ' guests'], [LY(), br(c[2]) + ' guests']], d: [dif('traffic', 'vs. Budget', sgm(c[0] - c[1], br), v), dif('traffic', 'vs. ' + (ANO() - 1), sgm(c[0] - c[2], br), vs(c[0], c[2]))], f: `BOLT, até ${ate('bolt')}` } } }).sort((a, b) => a.v - b.v);
  return fig('ptd', 'Traffic PTD: desvio vs. Budget por loja', barras(concentra(r, x => x.d)), { s: `BOLT, In Dining, até ${ate('bolt')}. Do pior para o melhor.`, i: 'bolt', p: 'Traffic PTD por loja', k: 1, t: [['Loja', LY(), RE(), BU(), 'vs. Budget', 'vs. ' + (ANO() - 1)], r.map(x => { const c = byId[x.id].b.clientes; return lin(x.id, [nmL(byId[x.id]), num(c[2]), num(c[0]), num(c[1]), cd('traffic', x.v), cd('traffic', vs(c[0], c[2]))]) })] });
};
// Marca em negrito as lojas que, juntas, explicam 60% do que faltou
function concentra(r, f) { const neg = r.filter(x => f(x) < 0).sort((a, b) => f(a) - f(b)), t = sum(neg, f); let q = 0; for (const x of neg) { if (q >= .6 * -t) break; x.forte = 1; q -= f(x) } return r }
// ---------- P&L e Margem ----------
const PASSOS = () => [NS(), IX['Custos das Mercadorias Vendidas'], IX['Lucro Bruto'], IX['Funcionários'], IX['Outras despesas'], IX.Marketing, IX['Restaurant EBITDA'], 'v', IX.EBITDAR];
function pontePL() {
  const id = F.loja, p = F.p, un = F.un === 'pct', re = IX['Restaurant EBITDA'], er = IX.EBITDAR, desv = S.abre.pt === 'desvio'; if (!val(id, p, NS())) return vazioT('Sem P&L para este recorte.');
  const g = (i, k) => i === 'v' ? g(er, k) - g(re, k) : val(id, p, i)[k], q = (i, k) => un ? 100 * g(i, k) / g(NS(), k) : g(i, k), nm = i => i === 'v' ? 'Volta do aluguel' : linN(i), tot = i => [NS(), IX['Lucro Bruto'], re, er].includes(i), ct = v => un ? pc1(v) : mi(v), dl = v => un ? sg(v, 1, ' p.p.') : sgm(v, mi);
  const T = i => i === 'v' ? { h: `${nomeLoja(id)} · Volta do aluguel · ${perN(p)}`, r: [1, 2, 0].map(k => [CEN()[k], rs(g('v', k))]), n: 'EBITDAR menos Restaurant EBITDA', f: `P&L ${perN(p)}, ${nomeLoja(id)}` } : tipPL(id, p, i);
  let c = 0, col;
  if (desv) {
    col = [{ n: 'EBITDAR no Budget', tot: 1, de: 0, ate: q(er, 2), cor: 'corc', rot: ct(q(er, 2)), t: T(er) }]; c = q(er, 2);
    for (const i of PASSOS()) { if (tot(i) && i !== NS() || un && i === NS()) continue; const d = q(i, 1) - q(i, 2), m = i === 'v' ? 'resultado' : 'resultado'; col.push({ n: nm(i), de: c, ate: c + d, cor: tom(m, d), rot: dl(d), t: { ...T(i), n: `${d < 0 ? 'Tirou' : 'Somou'} ${un ? sg(Math.abs(d), 1, ' p.p.').slice(1) : rs(Math.abs(d))} ${d < 0 ? 'do' : 'ao'} EBITDAR contra o Budget.` }, a: i === 'v' ? null : { linha: i } }); c += d }
    col.push({ n: 'EBITDAR Real', tot: 1, de: 0, ate: q(er, 1), cor: 'c26', rot: ct(q(er, 1)), t: T(er) });
  } else col = PASSOS().map(i => { const v = q(i, 1), t = tot(i), de = t ? 0 : c; c = t ? v : c + v; return { n: nm(i), tot: t, de, ate: c, cor: t ? 'c26' : tom('resultado', v), rot: t ? ct(v) : un ? sg(v, 1, '%') : sgm(v, mi), bud: t ? q(i, 2) : null, t: T(i), a: i === 'v' ? null : { linha: i } } });
  const e = cmpL(id, p, er, 2, F.un);
  return graf('wf', ALT(), w => ponte(w, col, { al: `${desv ? 'Do EBITDAR do Budget ao Real' : 'De Net Sales a EBITDAR'}, ${nomeLoja(id)}, ${perN(p)}. EBITDAR ${sg(e.d, 1, e.u)} vs. Budget` })) + `<p class="leg">${desv ? AM('corc', BU()) + AM('c26', RE()) + AM('pos', 'Ajudou o resultado') + AM('neg', 'Tirou do resultado') : AM('c26', 'Total, Real') + AM('neg', 'Custo, tira do resultado') + AM('pos', 'Soma ao resultado') + AM('tr', 'Budget no mesmo total')}</p>`;
}
const pontePLfig = () => { const id = F.loja, p = F.p, e = cmpL(id, p, IX.EBITDAR, 2); return fig('wf', `De Net Sales a EBITDAR${e ? `: ${e.abs === 0 ? 'igual ao Budget' : `${mi(Math.abs(e.abs))} ${e.abs < 0 ? 'abaixo' : 'acima'} do Budget`}` : ''}`, pontePL, { s: `${esc(nomeLoja(id))}, ${esc(perN(p))}${F.un === 'pct' ? ', em % de Net Sales' : ''}. Toque em uma coluna para ver a conta por loja.`, i: 'wf', p: 'Composição do EBITDAR', tg: troca('pt', 'Tipo de ponte', S.abre.pt || 'real', [['real', 'Ponte do Real'], ['desvio', 'Ponte do desvio vs. Budget']]),
  t: [['Etapa', LY(), RE(), BU(), 'Efeito vs. Budget (R$)'], val(id, p, NS()) ? PASSOS().map(i => { const g = k => i === 'v' ? val(id, p, IX.EBITDAR)[k] - val(id, p, IX['Restaurant EBITDA'])[k] : val(id, p, i)[k], z = i === 'v' ? 1 : lente(i); return [i === 'v' ? 'Volta do aluguel' : linN(i), din(g(0) * z), din(g(1) * z), din(g(2) * z), { t: sgm(g(1) - g(2), rs0), h: `<span class="d ${tom('resultado', g(1) - g(2))}">${sgm(g(1) - g(2), rs0)}</span>`, v: 0 }] }) : []] }) };
function balas() {
  const id = F.loja, p = F.p, L = [NS(), IX['Lucro Bruto'], IX.Marketing, IX.EBITDAR]; if (!val(id, p, NS())) return '';
  return fig('bala', 'Linhas principais: Real vs. Budget', `<div class="bls" data-nav>${L.map(i => { const v = [0, 1, 2].map(k => mostra(i, val(id, p, i)[k])); return `<div class="blr"${irA({ linha: i })}><p><b>${esc(linN(i))}</b><span>${mi(v[1])}${lente(i) < 0 ? ' <small>de custo</small>' : ''}</span></p><div ${tip(tipPL(id, p, i))}>${bala(v)}</div><p class="ds">${doisD((k, l) => { const c = cmpL(id, p, i, k); return delta(polL(i), c.d, '%', l) })}</p></div>` }).join('')}</div><p class="leg">${AM('c26', RE())}${AM('mk', BU())}${AM('c25', LY())}</p>`, { s: 'Cada linha tem régua própria, a partir do zero.', i: 'bala', p: 'Linhas principais do P&L', t: [['Linha', ...CEN(), 'vs. Budget', 'vs. ' + (ANO() - 1)], L.map(i => [linN(i), ...[0, 1, 2].map(k => din(mostra(i, val(id, p, i)[k]))), ...[2, 0].map(k => { const c = cmpL(id, p, i, k); return cd(polL(i), c.d) })])] });
}
const MARGEM = () => ({ [IX['Lucro Bruto']]: 'Margem bruta', [IX['Restaurant EBITDA']]: 'Restaurant EBITDA Margin', [IX.EBITDAR]: 'EBITDAR Margin', [IX.EBITDA]: 'EBITDA Margin' });
function tabelaPL() {
  const id = F.loja, p = F.p, un = F.un, op = S.op || (S.op = new Set(F.linha !== null ? paisDe(F.linha) : [])), L = V.pl.l, pai = i => paisDe(i), ga = id !== 'brasil_total', x2 = un === 'rs', MG = MARGEM();
  if (F.linha !== null) pai(F.linha).forEach(i => op.add(i));
  const filho = i => L[i][3] === 0 ? L.some(z => z[3] === 1 && z[0] === L[i][0]) : L[i][3] === 1 && L.some(z => z[3] === 2 && z[0] === L[i][0] && z[1] === L[i][2]);
  const tem = i => { const v = val(id, p, i); return v && v.some(x => x) }, vis = i => tem(i) && pai(i).every(x => op.has(x)) || L[i][3] === 0 && !(ga && !val(id, p, i) && L[i][0] !== L[GU()][0]);
  const f = (i, k) => { const v = val(id, p, i); return !v || !ok(v[k]) ? NA : i === GU() ? br(v[k]) : x2 ? rs0(mostra(i, v[k])) : pc1(pctNS(id, p, i, k)) };
  const dr = (i, k) => { const c = cmpL(id, p, i, k); return c && ok(c.abs) ? `<span class="${{ pos: 'tpos', neg: 'tneg', neu: '' }[tom(c.p, c.abs)]}">${sgm(c.abs, i === GU() ? br : rs0)}</span>` : NA }, dp = (i, k) => { const c = cmpL(id, p, i, k, un); return delta(polL(i), c && c.d, c ? c.u : '%') };
  const dm1 = (i, k) => { const c = cmpL(id, p, i, k, 'pct'); return delta(polL(i), c && c.d, ' p.p.') };
  const B = F.cmp !== 'ant', Y = F.cmp !== 'orc', y0 = String(ANO() - 1);
  // [título, classe, célula da linha, célula da margem]. Ordem fixa: 2025, Real, Budget.
  const C = [...(Y ? [[LY(), 'sec', i => f(i, 0), i => pc1(pctNS(id, p, i, 0))]] : []), [RE(), '', i => f(i, 1), i => pc1(pctNS(id, p, i, 1))], ...(B ? [[BU(), 'sec', i => f(i, 2), i => pc1(pctNS(id, p, i, 2))], ...(x2 ? [['Δ vs. Budget (R$)', 'sec', i => dr(i, 2), () => NA]] : []), [x2 ? 'Δ vs. Budget' : 'Δ vs. Budget (p.p.)', '', i => dp(i, 2), i => dm1(i, 2)]] : []), ...(Y ? [...(x2 ? [[`Δ vs. ${y0} (R$)`, 'sec', i => dr(i, 0), () => NA]] : []), [x2 ? `Δ vs. ${y0}` : `Δ vs. ${y0} (p.p.)`, '', i => dp(i, 0), i => dm1(i, 0)]] : []), ...(x2 ? [['% de Net Sales', 'sec', i => i === GU() ? NA : ok(pctNS(id, p, i)) ? pc1(pctNS(id, p, i)) : NA, () => NA]] : [])];
  const linhasT = L.map((l, i) => i).filter(vis);
  return `<div class="scroll alta ${S.cols ? 'todas' : ''}" tabindex="0" role="region" aria-label="Tabela do P&L"><table class="tpl"><thead><tr><th scope="col" class="name">Linha</th>${C.map(c => `<th scope="col" class="${c[1]}">${esc(c[0])}</th>`).join('')}</tr></thead><tbody data-nav="${C.length}">${linhasT.map(i => {
    const lv = L[i][3], a = op.has(i), kid = filho(i), t = tip(tipPL(id, p, i), 1), nada = !val(id, p, i);
    return `<tr class="n${lv}${MG[i] ? ' mar' : ''}${F.linha === i ? ' sel' : ''}"><th scope="row" class="name"><span class="ln-n">${kid ? `<button type="button" class="ab" data-a="abre" data-i="${i}" aria-expanded="${a}" aria-label="${a ? 'Fechar' : 'Abrir'} ${esc(linN(i))}">${a ? '−' : '+'}</button>` : '<i class="ab"></i>'}${i < IX['Gerais e Administrativas'] ? IR({ linha: i }, linN(i)) : esc(linN(i))}</span></th>${C.map(c => `<td class="${c[1]}" ${nada ? dica0(semDado) : t}>${c[2](i)}</td>`).join('')}</tr>${MG[i] && x2 && !nada ? `<tr class="raz"><th scope="row" class="name"><span class="ln-n"><i class="ab"></i>${MG[i]}</span></th>${C.map(c => `<td class="${c[1]}" ${t}>${c[3](i)}</td>`).join('')}</tr>` : ''}`;
  }).join('')}</tbody></table></div>`;
}
// Quem explica o desvio: uma barra por loja, do pior para o melhor
function desvio() {
  const i = F.linha ?? NS(), k = refK(), g = i === GU(), semPP = g || i === NS(), d = F.d === 'pp' && semPP ? 'rs' : F.d, s = POLARIDADE[polL(i)], abs1 = g ? br : mi, pol = polL(i);
  const r = (F.loja === 'comps' ? comps() : ST).map(z => { const c = cmpL(z.id, F.p, i, k), v = c && (d === 'rs' ? c.abs : d === 'pct' ? c.d : c.pp), A = c ? sgm(c.abs, abs1) : '', P = c ? sg(c.d) : ''; return { n: z.n, id: z.id, s: z, v, o: ok(v) ? v * s : 0, i: c ? c.abs * s : 0, c: tom(pol, v), a: { loja: z.id }, rot: !c ? NA : d === 'pp' ? sg(c.pp, 1, ' p.p.') : d === 'rs' ? A : P, rot2: d === 'rs' ? P : A, k: c ? (g ? br(mostra(i, val(z.id, F.p, i)[1])) + ' guests' : mi(mostra(i, val(z.id, F.p, i)[1]))) : '', h: `${IR({ loja: z.id }, z.n)}${z.id === V.nc ? NC : ''}`, t: tipPL(z.id, F.p, i) } }).sort((a, b) => a.o - b.o);
  if (d === 'rs') concentra(r, x => x.i); const q = r.filter(x => x.forte), neg = r.filter(x => x.i < 0);
  return fig('desvio', `${linN(i)}: desvio vs. ${refN(k)} por loja`, barras(r), { s: `${esc(perN(F.p))}. ${d === 'rs' && neg.length > 2 ? `Em negrito, ${q.length > 1 ? `as ${q.length} lojas que concentram` : 'a loja que concentra'} o desvio.` : 'Do pior para o melhor.'}`, i: 'rank', p: linN(i) + ' por loja', k: 1,
    tg: troca('rf', 'Comparar com', k, [[2, 'vs. Budget'], [0, 'vs. ' + (ANO() - 1)]]) + troca('un', 'Unidade do desvio', d, [['rs', g ? 'Guests' : 'R$'], ['pct', '%'], ['pp', 'p.p.', semPP ? 'p.p. só vale para margens e para custos sobre Net Sales' : '']]),
    t: [['Loja', ...CEN(), 'Diferença', 'Diferença (%)', ...(semPP ? [] : ['Diferença (p.p.)'])], r.map(x => { const v = val(x.id, F.p, i), c = cmpL(x.id, F.p, i, k); return lin(x.id, [nmL(x.s), ...[0, 1, 2].map(q => g ? num(v && v[q]) : din(v && mostra(i, v[q]))), { t: c ? sgm(c.abs, g ? br : rs0) : NA, v: 0, h: c ? `<span class="d ${tom(pol, c.abs)}">${sgm(c.abs, g ? br : rs0)}</span>` : NA }, cd(pol, c && c.d), ...(semPP ? [] : [cd(pol, c && c.pp, ' p.p.')])]) })] });
}
function margens() {
  const xs = V.eb.brasil_total.p.map((_, i) => 'P' + String(i + 1).padStart(2, '0')), z = xs.length - 1, rede = !isLoja(real(F.loja)), hi = real(F.loja), P = id => V.eb[id].p.map(x => 100 * x), rf = F.loja === 'comps' ? 'comps' : 'brasil_total', E = F.loja === 'comps' ? comps() : ST;
  const T = (id, i) => { const v = P(id), b = P(rf); return { h: `${nomeLoja(id)} · EBITDAR Margin · ${xs[i]}/${ANO()}`, r: [[RE(), br(v[i], 2) + '%'], ...(id === rf ? [] : [[nomeLoja(rf), br(b[i], 2) + '%']])], d: [...(i ? [dif('resultado', 'vs. ' + xs[i - 1], '', v[i] - v[i - 1], ' p.p.')] : []), ...(id === rf ? [] : [dif('resultado', 'vs. ' + nomeLoja(rf), '', v[i] - b[i], ' p.p.')])], f: `BOLT, P01 a ${D.per}` } };
  const o = { i: 'er', p: 'EBITDAR Margin por período', f: 'A página do BOLT tem “YTD P10” no título, mas já traz o P11. Budget só existe no acumulado do ano, na tabela.', k: 2, t: [['Loja', ...xs, 'YTD ' + (ANO() - 1), 'YTD ' + ANO(), 'YTD Budget'], ['brasil_total', 'comps', ...ST.map(s => s.id)].map(s => [nomeLoja(s), ...V.eb[s].p.map(x => pct(100 * x)), pct(100 * V.eb[s].a), pct(100 * V.eb[s].y), pct(100 * V.eb[s].b)])] };
  if (rede) {
    const it = E.map(s => ({ id: s.id, n: s.n, v: P(s.id) })).sort((a, b) => (a.v[z] - a.v[z - 1]) - (b.v[z] - b.v[z - 1])).map(x => ({ ...x, val: pc1(x.v[z]), dl: delta('resultado', x.v[z] - x.v[z - 1], ' p.p.', 'vs. ' + xs[z - 1]), se: [{ v: x.v, c: 'c26' }, { v: P(rf), c: 'ref' }] }));
    return fig('mg', 'EBITDAR Margin por período e por loja', () => janelas('mg', it, { xs, u: '%', tip: (x, i) => T(x.id, i), al: x => `EBITDAR Margin de ${pc1(x.v[0])} em ${xs[0]} a ${pc1(x.v[z])} em ${xs[z]}` }) + `<p class="leg">${AM('l26', 'Loja, ' + RE())}${AM('lref', nomeLoja(rf))}</p>`, { ...o, s: `BOLT, P01 a ${esc(D.per)}. Todas na mesma escala${aju(it)}. Primeiro, quem mais caiu no último período.` });
  }
  const se = [...ST.filter(s => s.id !== hi).map(s => ({ n: s.n, id: s.id, v: P(s.id), c: 'fundo' })), { v: P('brasil_total'), c: 'ref', lb: 'Brasil' }, { v: P(hi), c: 'c26', id: hi, lb: nomeLoja(hi) }];
  return fig('mg', 'EBITDAR Margin por período', () => graf('mg', ALT(), w => linhas(w, ALT(), xs, se, { u: '%', r: w < 500 ? 88 : 112, al: `EBITDAR Margin de ${nomeLoja(hi)}: de ${pc1(P(hi)[0])} em ${xs[0]} a ${pc1(P(hi)[z])} em ${xs[z]}`, tip: i => T(hi, i) })) + `<p class="leg">${AM('l26', nomeLoja(hi))}${AM('lref', 'Brasil')}${AM('l25', 'Outras lojas')}</p>`, { ...o, s: `BOLT, P01 a ${esc(D.per)}.` });
}

// ---------- Reservas, Funil e Marketing ----------
const tagV = (id, i) => id === 'comps' ? sum(comps(), s => V.tag.v[s.id][i] || 0) : V.tag.v[real(id)][i] ?? null;
const LMID = { digital_investment: 'Investimento digital', impressions: 'Impressões', clicks: 'Cliques', cpc: 'CPC', site_sessions: 'Sessões do site', tagme_reservations: 'Reservas no Tagme', site_reservations: 'Reservas pelo site', digital_cpa: 'CPA digital', investment: 'Investimento', ads_manager_conversions: 'Conversões, gerenciador', ads_manager_cost_per_conversion: 'Custo por conversão, gerenciador', ga4_last_click_conversions: 'Conversões, GA4', ga4_last_click_cost_per_conversion: 'Custo por conversão, GA4', store_visits: 'Visitas à loja', cost_per_store_visit: 'Custo por visita' };
const POLM = { digital_investment: 'investimento', cpc: 'custo_unitario', digital_cpa: 'custo_unitario', tagme_reservations: 'reservas', site_reservations: 'reservas' };
// Nome de pessoa como fornecedor não aparece: só letras maiúsculas, três ou mais palavras e nenhuma marca de empresa
const forn = n => /^[A-ZÀ-Ý' ]+$/.test(n) && n.trim().split(/\s+/).length > 2 && !/\b(LTDA|SA|ME|EPP|EIRELI|CIA|SERVICOS|SERVIÇOS|CONSULTORIA|COMERCIO|COMÉRCIO|MARKETING|DIGITAL|CARTAO|CARTÃO)\b/.test(n) ? 'Pessoa física (nome oculto)' : n;
function funil(fi, fP) {
  const et = ['Sessões do site', 'Página da unidade', 'Início de reserva', 'Reserva concluída'], tx = (f, k) => 100 * f[k + 1] / f[k], q = [1, 2, 3].map(k => 100 - tx(fi, k)), pior = q.indexOf(Math.max(...q)) + 1, m = mn(fi[0]), pt = 100 * fi[4] / fi[1];
  const T = k => ({ h: `Rede · ${et[k]} · ${m}`, r: [['Volume', br(fi[k + 1])], ['Das sessões', br(100 * fi[k + 1] / fi[1], 2) + '%'], ...(k ? [['Passaram da etapa anterior', br(tx(fi, k), 2) + '%'], ['Perda na etapa', `${br(fi[k] - fi[k + 1])} (${br(q[k - 1], 2)}%)`]] : [])], d: k && fP ? [dif('conversao', 'Taxa vs. ' + mn(fP[0]), '', tx(fi, k) - tx(fP, k), ' p.p.')] : fP ? [dif('alcance', 'vs. ' + mn(fP[0]), sgm(fi[1] - fP[1], br), vs(fi[1], fP[1]))] : [], f: 'Funil do site, nível rede' });
  return `<div class="fun" data-nav>${et.map((e, k) => `${k ? `<div class="fx${k === pior ? ' pior' : ''}"><span><b>${pc1(tx(fi, k))}</b> seguem ${fP ? delta('conversao', tx(fi, k) - tx(fP, k), ' p.p.', 'vs. ' + mn(fP[0])) : ''}</span><span>Perda: ${br(fi[k] - fi[k + 1])} (${pc1(q[k - 1])})</span>${k === pior ? `<strong>${bdg('a', 'Maior perda, em %')} ${et[k - 1]} → ${e}</strong>` : ''}</div>` : ''}<div class="fu" ${tip(T(k))}><p><span>${e}</span><b>${br(fi[k + 1])}</b></p><div class="fb"><i class="c26" style="width:${fi[k + 1] / fi[1] * 100}%"></i></div></div>`).join('')}<p class="pt">Ponta a ponta: <b>${br(pt, 2)}%</b> das sessões viram reserva ${fP ? delta('conversao', pt - 100 * fP[4] / fP[1], ' p.p.', 'vs. ' + mn(fP[0]), { c: 2 }) : ''}</p></div>`;
}
function reservas() {
  const M = V.tag.m, i = M.indexOf(F.m), id = F.loja, a = tagV(id, i), b = tagV(id, i - 12), dz = i === 23, m0 = M.slice(12).map(mn), v26 = M.slice(12).map((_, k) => tagV(id, k + 12)), v25 = M.slice(0, 12).map((_, k) => tagV(id, k)), E = escopo(), dA = sum(E, s => s.dez[0]), dB = sum(E, s => s.dez[2]), ateD = E.length > 1 ? ate('tag') : E[0].dez[1], fim = dz ? 11 : i - 11, acA = sum(v26.slice(0, fim), x => x || 0) + (dz ? dA : 0), acB = sum(v25.slice(0, fim), x => x || 0) + (dz ? dB : 0), y0 = ANO() - 1, vy = 'vs. ' + y0, um = isLoja(real(id));
  const ced = E.filter(s => E.length > 1 && s.dez[1] !== E.map(x => x.dez[1]).sort().at(-1)).map(s => `${s.n} até ${s.dez[1]}`), pAc = `jan a ${dz ? ateD : mn(F.m)}`, fi = V.funil.filter(f => f[0] <= F.m).at(-1), pt = fi[4] / fi[1] * 100, fP = V.funil[V.funil.indexOf(fi) - 1], pa = fP && fP[4] / fP[1] * 100;
  const Tr = (s, k) => { const x = tagV(s, k + 12), y = tagV(s, k), p = k === 11; return { h: `${nomeLoja(s)} · Reservas atendidas · ${mn(M[k + 12])}`, b: p ? ['Forecast'] : [], r: [[p ? 'Forecast ' + ANO() : RE(), ok(x) ? br(x) : NA], [LY(), ok(y) ? br(y) : NA]], d: [dif('reservas', vy, ok(x) && ok(y) ? sgm(x - y, br) : '', vs(x, y))], n: p ? 'Sem os pacotes de fim de ano nos dois anos. Previsão cerca de 1% baixa.' : ok(x) && ok(y) ? '' : semDado, f: 'Tagme' } };
  const K = [{ n: 'Reservas', p: mn(F.m), i: 'tag', v: ok(a) ? br(a) : NA, d: delta('reservas', vs(a, b), '%', 'vs. ' + mn(M[i - 12])), b: dz ? fc : '', t: Tr(id, i - 12), g: spark(v26, `Reservas de janeiro a dezembro de ${ANO()}, dezembro é Forecast`, { fc: 11, w: 110 }) },
    { n: 'Acumulado', p: pAc, i: 'tag', v: br(acA), d: delta('reservas', vs(acA, acB), '%', dz ? 'vs. mesmos dias de ' + y0 : vy), b: dz ? parc : '', t: { h: `${nomeLoja(id)} · Reservas, ${pAc}`, r: [[RE(), br(acA)], [LY(), br(acB)]], d: [dif('reservas', vy, sgm(acA - acB, br), vs(acA, acB))], n: dz ? `Só reservas já atendidas, sem a previsão, nos mesmos dias dos dois anos.${ced.length ? ` ${ced.join(', ')}.` : ''}` : '', f: 'Tagme' }, g: bala([acB, acA, null], 1) },
    { n: 'Dezembro real', p: `até ${ateD}`, i: 'tag', v: br(dA), d: delta('reservas', vs(dA, dB), '%', 'vs. mesmos dias de ' + y0), b: parc, t: tipDez(E, nomeLoja(id)), g: bala([dB, dA, null], 1) },
    { n: 'Conversão do site', p: mn(fi[0]), i: 'fun', v: br(pt, 2) + '%', d: fP ? delta('conversao', pt - pa, ' p.p.', 'vs. ' + mn(fP[0]), { c: 2 }) : '', b: '<span class="bdg info">Nível rede</span>', t: { h: `Rede · Conversão do site · ${mn(fi[0])}`, r: [['Sessões do site', br(fi[1])], ['Reservas concluídas', br(fi[4])], ['Conversão', br(pt, 2) + '%']], d: fP ? [dif('conversao', 'vs. ' + mn(fP[0]), '', pt - pa, ' p.p.', 2)] : [], f: 'Funil do site' }, g: spark(V.funil.map(f => 100 * f[4] / f[1]), 'Conversão do site por mês', { w: 110 }) }];
  const LJ = id === 'comps' ? comps() : ST, lj9 = LJ.map(s => { const x = tagV(s.id, i), y = tagV(s.id, i - 12), v = vs(x, y); return { n: s.n, id: s.id, s, v, d: ok(x) && ok(y) ? x - y : 0, c: tom('reservas', v), a: { loja: s.id }, h: nmL(s, 'inf').h, k: `${br(x)} vs. ${ok(y) ? br(y) : NA}`, rot: ok(v) ? sg(v) : NA, rot2: ok(v) ? sgm(x - y, br) : '', t: Tr(s.id, i - 12) } }).sort((x, y) => x.d - y.d);
  const cut = ST.filter(s => s.dez[1] !== ST.map(x => x.dez[1]).sort().at(-1)), mk = V.mkt, tm = [sum(mk, x => x[1]), sum(mk, x => x[2])], ge = V.midia.filter(x => x[0] === 'geral'), per = [...new Set(V.midia.filter(x => x[0] === 'meta').map(x => x[2]))];
  const un = x => x[3] === 'BRL' ? (x[4] < 1000 ? rs2(x[4]) : mi(x[4])) : curto(x[4] >= 1e6 ? x[4] : NaN) === NA ? br(x[4]) : curto(x[4]), uex = x => x[3] === 'BRL' ? (x[4] < 1000 ? rs2(x[4]) : rs(x[4])) : br(x[4]);
  const varM = t => { const g = r => { const m = (t || '').match(r); return m ? +m[1].replace('−', '-').replace(',', '.') : null }; return [g(/([+-]?\d+,\d)% MoM/), g(/([+-]?\d+,\d)% YoY/)] };
  const canal = (c, n) => { const ls = [...new Set(V.midia.filter(x => x[0] === c).map(x => x[1]))]; TB['m-' + c] = { n, e: 'Rede', c: ['Indicador', ...per.map(mn)], r: ls.map(l => [LMID[l] || l, ...per.map(p => { const x = V.midia.find(z => z[0] === c && z[1] === l && z[2] === p); return x ? { t: un(x), v: x[4] } : NA })]) }; return `<div><div class="ch-h"><h3>${n}</h3></div>${tabHtml('m-' + c, n)}</div>` };
  const jan = LJ.map(s => { const x = M.slice(12).map((_, k) => tagV(s.id, k + 12)), y = M.slice(0, 12).map((_, k) => tagV(s.id, k)), k = i - 12; return { id: s.id, n: s.n, i: 'inf', q: vs(x[k], y[k]) ?? 0, x, val: ok(x[k]) ? br(x[k]) : NA, dl: delta('reservas', vs(x[k], y[k]), '%', vy), se: [{ v: x, c: 'c26', fc: 11 }, { v: y, c: 'c25' }] } }).sort((p, q) => p.q - q.q);
  return fraseRes(a, b, dz, acA, acB, dA, dB, ateD) + faixaK(K) + guias([['res', 'Reservas', () => `${fig('res', 'Reservas atendidas por mês', () => graf('res', ALT(), w => linhas(w, ALT(), M.slice(12).map(m => MES[+m.slice(5) - 1]), [{ v: v25, c: 'c25', lb: String(y0) }, { v: v26, c: 'c26', fc: 11, lb: 'Forecast' }], { zero: 1, sel: i - 12, r: 72, al: `Reservas atendidas de ${nomeLoja(id)} em ${mn(F.m)}: ${ok(a) ? br(a) : 'sem dado'}, ${ok(vs(a, b)) ? sg(vs(a, b)) : 'sem base'} ${vy}`, tip: k => Tr(id, k) })) + `<p class="leg">${AM('l26', RE())}${AM('l25', LY())}${AM('lfc', 'Forecast')}</p>`, { s: `Tagme. A linha vertical marca ${mn(F.m)}.`, i: 'tag', p: 'Reservas por mês', f: `Dezembro sem os pacotes de fim de ano nos dois anos (foram ${br(V.tag.pac)} em ${y0}, na rede).`, t: [['Mês', LY(), RE(), 'Variação'], m0.map((m, k) => [k === 11 ? { t: m, h: esc(m) + ' ' + fc } : m, num(v25[k]), num(v26[k]), cd('reservas', vs(v26[k], v25[k]))])] })}
 ${fig('resl', `Reservas: ${mn(F.m)} vs. ${mn(M[i - 12])} por loja`, barras(concentra(lj9, x => x.d)), { s: `${dz ? fc + ' ' : ''}Reservas atendidas. Primeiro, onde mais faltou reserva.`, i: 'tag', p: 'Reservas por loja', k: 1, f: dz && cut.length ? esc(cut.map(s => `O real de ${s.n} vai até ${s.dez[1]}. `).join('')) : '', t: [['Loja', mn(M[i - 12]), mn(F.m), 'Variação', 'Diferença'], lj9.map(x => lin(x.id, [nmL(x.s, 'inf'), num(tagV(x.id, i - 12)), num(tagV(x.id, i)), cd('reservas', x.v), { t: sgm(x.d, br), v: x.d }]))] })}
 ${um ? '' : fig('resj', 'Reservas de cada loja, mês a mês', () => janelas('resj', jan, { xs: M.slice(12).map(m => MES[+m.slice(5) - 1]), zero: 1, tip: (x, k) => Tr(x.id, k), al: x => `reservas em ${mn(F.m)}: ${x.val}` }) + `<p class="leg">${AM('l26', RE())}${AM('l25', LY())}${AM('lfc', 'Forecast')}</p>`, { s: `Todas na mesma escala. Primeiro, a maior queda em ${mn(F.m)}.`, i: 'tag', p: 'Reservas por loja e mês', k: 2, t: [['Loja', ...m0], jan.map(x => [nmL(byId[x.id], 'inf'), ...x.x.map(q => num(q))])] })}`], ['site', 'Site', () => `
 ${fig('fun', 'Funil do site em ' + mn(fi[0]), funil(fi, fP), { s: `<span class="bdg info">Nível rede</span> não há quebra por loja${fi[0] !== F.m ? '. Último mês com dado' : ''}`, i: 'fun', p: 'Funil do site', t: [['Mês', 'Sessões do site', 'Página da unidade', 'Início de reserva', 'Reserva concluída', 'Ponta a ponta'], V.funil.map(f => [mn(f[0]), ...f.slice(1).map(x => num(x)), pct(100 * f[4] / f[1], 2)])] })}`], ['midia', 'Marketing e mídia', () => `${fig('mkt', `Marketing P12: ${mi(tm[1])} previstos, ${sg(vs(tm[1], tm[0]))} vs. referência`, grupos(mk.map(x => { const d = x[2] - x[1]; return { n: forn(x[0]), k: d ? `<small><span class="d ${tom('marketing', d)}">${sgm(d, rs)}</span></small>` : '<small>igual à referência</small>', g: [['corc', x[1], mi(x[1])], ['c26', x[2], mi(x[2])]], t: { h: `${forn(x[0])} · Marketing P12`, b: ['Forecast'], r: [['Referência', rs(x[1])], ['Revisado em 07/12', rs(x[2])]], d: [dif('marketing', 'Variação', sgm(d, rs), vs(x[2], x[1]))], n: x[3], f: 'Previsão de Marketing P12, rede' } } }), { c: 'lg' }) + `<p class="leg">${AM('corc', 'Referência')}${AM('c26', 'Revisado 07/12')}</p>`, { s: `${fc} Rede, por fornecedor ou componente. Total da referência: ${mi(tm[0])}.`, i: 'mkp', p: 'Previsão de Marketing do P12', f: `Mais ${br(V.mkt0)} itens estão zerados na planilha.`, e: 'Rede', t: [['Fornecedor ou componente', 'Referência', 'Revisado 07/12', 'Variação', 'Classificação'], mk.map(x => [forn(x[0]), din(x[1]), din(x[2]), { t: sgm(x[2] - x[1], rs0), v: x[2] - x[1], h: `<span class="d ${tom('marketing', x[2] - x[1])}">${sgm(x[2] - x[1], rs0)}</span>` }, x[3]])] })}
 <section class="card"><div class="ch-h"><div><h2>KPIs de mídia</h2><p class="meta">Rede, dados até ${mn(ge[0][2])}</p></div>${info('mid')}</div><div class="num sol"><div class="mts q8">${ge.map(x => { const [mo, yo] = varM(x[5]), pk = POLM[x[1]] || 'alcance', ma = MES[(+x[2].slice(5) + 10) % 12]; return quadroK({ n: LMID[x[1]] || x[1], p: mn(x[2]), v: un(x), d: (ok(mo) ? delta(pk, mo, '%', 'vs. ' + ma) : '') + delta(pk, yo, '%', vy, { sem: 'Sem base de ' + y0 }), t: { h: `Rede · ${LMID[x[1]] || x[1]} · ${mn(x[2])}`, r: [['Valor', uex(x)]], d: [...(ok(mo) ? [dif(pk, 'vs. ' + ma, '', mo)] : []), dif(pk, vy, '', yo)], n: ok(yo) ? '' : 'Sem base de ' + y0 + '.', f: 'Report Executivo' } }) }).join('')}</div></div><div class="g2">${canal('google', 'Google Ads, campanhas de conversão')}${canal('meta', 'Meta Ads, campanhas de conversão')}</div></section>`], ['breve', 'Próximas conexões', () => `<section class="card" id="x-breve"><div class="ch-h"><div><h2>Próximas conexões</h2><p class="meta">${bdg('i', 'Em breve')} O painel vai poder receber estas fontes. Hoje, na fase 1, os arquivos são enviados à mão. Nas próximas fases, os dados chegam por integração automática, em tempo real.</p></div></div>${[['Site e mídia', [['Google Analytics'], ['Google Ads', 'com YouTube'], ['Meta Ads', 'Instagram e Facebook'], ['TikTok Ads'], ['LinkedIn Ads'], ['Pinterest Ads'], ['Outras plataformas']]], ['SEO', [['Google Search Console', 'buscas que levam ao site'], ['Google Business Profile', 'a ficha das lojas no Google'], ['Respostas de IA', 'presença nas respostas']]]].map(([h, l]) => `<h3 class="ov">${h}</h3><ul class="breve">${l.map(([x, y]) => `<li><b>${x}</b>${y ? `<span>${y}</span>` : ''}<span>Em breve</span></li>`).join('')}</ul>`).join('')}</section>`]]);
}

// ---------- Reputação e iFood ----------
function reputacao() {
  const W = V.rev.w, i = W.indexOf(F.w), um = isLoja(real(F.loja)), E = escopo(), ids = E.map(s => s.id), x = semanas4(ids, F.w), y = semanas4(ids, F.w - 4), y4 = F.w - 4 >= W[0] + 3 ? y : null, xs = W.map(w => 'W' + w), hiN = nomeLoja(F.loja), TD = ST.map(s => s.id);
  const sem = (a, k) => W.map(w => semanas4(a, w, 1)?.[k] ?? null), nR = sem(TD, 'nota'), nE = sem(ids, 'nota'), vo = sem(ids, 'n'), pr = `W${Math.max(W[0], F.w - 3)} a W${F.w}`, v4 = 'vs. 4 semanas antes', f = 'Avaliações por semana';
  const Tn = (nm, a, k) => { const q = semanas4(a, W[k], 1), p = k ? semanas4(a, W[k - 1], 1) : null; return { h: `${nm} · Avaliações · ${xs[k]}`, r: q ? [['Nota média', est(q.nota)], ['Avaliações', br(q.n)], ['De 1 a 3 ★', `${br(q.lo)} (${pc1(q.p)})`], ...(a.length < 9 && ok(nR[k]) ? [['Média rede', est(nR[k])]] : [])] : [['Nota média', NA]], d: q && p ? [dif('nota', 'Nota vs. ' + xs[k - 1], '', q.nota - p.nota, '', 2), dif('notas_baixas', '1 a 3 ★ vs. ' + xs[k - 1], '', q.p - p.p, ' p.p.')] : [], n: q ? '' : 'Sem avaliação nesta semana.', f } };
  const T4 = { h: `${hiN} · Avaliações · ${pr}`, r: x ? [['Nota média', est(x.nota)], ['Avaliações', br(x.n)], ['De 1 a 3 ★', `${br(x.lo)} (${br(x.p, 2)}%)`]] : [], d: x && y4 ? [dif('nota', 'Nota ' + v4, '', x.nota - y4.nota, '', 2), dif('volume_avaliacoes', 'Volume ' + v4, sgm(x.n - y4.n, br), vs(x.n, y4.n)), dif('notas_baixas', '1 a 3 ★ ' + v4, '', x.p - y4.p, ' p.p.')] : [], n: x ? 'Nota ponderada pelo número de avaliações.' : semDado, f };
  const lo = sem(ids, 'p'), nv3 = x ? nivelDe(x.p, LIM.notas, 1) : null, de4 = (k, a, b, u, o) => x && y4 ? delta(k, u === 'pct' ? vs(a, b) : a - b, u === 'pct' ? '%' : u, v4, o) : delta(k, null, '', v4, { sem: 'Sem 4 semanas anteriores na base' });
  const K = [{ n: 'Nota média', v: x ? est(x.nota) : NA, d: de4('nota', x?.nota, y4?.nota, '', { c: 2 }), g: spark(nE, `Nota por semana, ${xs[0]} a ${xs.at(-1)}`, { w: 130 }) }, { n: 'Avaliações', v: x ? br(x.n) : NA, d: de4('volume_avaliacoes', x?.n, y4?.n, 'pct'), g: spark(vo, `Avaliações por semana, ${xs[0]} a ${xs.at(-1)}`, { w: 130 }) }, { n: 'De 1 a 3 estrelas', v: x ? pc1(x.p) : NA, d: de4('notas_baixas', x?.p, y4?.p, ' p.p.'), g: spark(lo, `Parte com 1 a 3 estrelas por semana, ${xs[0]} a ${xs.at(-1)}`, { w: 130 }), b: nv3 ? bdg(nv3, ST_N[nv3]) : '' }].map(k => ({ ...k, p: pr, i: 'rev', t: T4 }));
  const cp = q => q ? 100 * q[2] / q[1] : null, hs = um ? [byId[real(F.loja)]] : [...E].sort((a, b) => (semanas4([b.id], F.w)?.p || 0) - (semanas4([a.id], F.w)?.p || 0)), cal = V.rev.w.length ? Math.max(...ST.flatMap(s => V.rev.v[s.id].map(q => cp(q) || 0))) : 1, topo = Math.min(cal, 12);
  const heat = `<div class="scroll nb" tabindex="0" role="region" aria-label="Mapa de calor por loja e semana"><table class="heat"><thead><tr><th scope="col" class="name">Loja</th>${xs.map((w, k) => `<th scope="col" class="${k === i ? 'sel' : ''}">${w}</th>`).join('')}</tr></thead><tbody data-nav="${xs.length}">${hs.map(s => `<tr${lj(s.id)}><th scope="row" class="name">${IR({ loja: s.id }, s.n)}</th>${V.rev.v[s.id].map((q, k) => { const p = cp(q), t = tip(Tn(s.n, [s.id], k), 1); return p === null ? `<td class="nd" ${t}>${NA}</td>` : `<td style="${calor(p / topo)}" ${t}>${br(p, 1)}</td>` }).join('')}</tr>`).join('')}</tbody></table></div>${regua('0%', `${br(topo)}%${cal > 12 ? ' ou mais' : ''}`, 'das avaliações da semana com 1 a 3 estrelas. Traço: semana sem avaliação')}`;
  const jan = um ? [] : [...E].map(s => { const v = V.rev.v[s.id].map(q => q && q[0]), a = v[i], b = i ? v[i - 1] : null, A = semanas4([s.id], F.w), B = semanas4([s.id], F.w - 4); return { id: s.id, n: s.n, q: A && B ? A.nota - B.nota : 0, val: est(a), dl: i ? delta('nota', ok(a) && ok(b) ? a - b : null, '', 'vs. ' + xs[i - 1], { c: 2 }) : '', se: [{ v, c: 'c26' }, { v: nR, c: 'ref' }] } }).sort((p, q) => p.q - q.q);
  return fraseRep(x, y4, pr) + faixaK(K) + guias([['nota', 'Avaliações', () => `${fig('nota', 'Nota média por semana', () => graf('nota', ALT(), w => linhas(w, ALT(), xs, [{ v: nE, c: 'c26', lb: hiN }, ...(E.length < 9 ? [{ v: nR, c: 'ref', lb: 'Média rede' }] : [])], { sel: i, r: w < 500 ? 84 : 112, al: `Nota média de ${hiN} em ${xs[i]}: ${est(nE[i])}`, tip: k => Tn(hiN, ids, k) })) + '<h3 class="sub">Número de avaliações</h3>' + graf('vol', 130, w => colunas(w, 130, xs, vo, { sel: i, r: w < 500 ? 84 : 112, f: br, al: `Número de avaliações por semana de ${hiN}`, tip: k => Tn(hiN, ids, k) })), { s: `${esc(hiN)}, ${RE()}. A linha vertical marca a semana escolhida.`, i: 'rev', p: 'Nota média por semana', k: 2, t: [['Loja', ...xs], [...(um ? [] : [[hiN, ...nE.map(q => num(q, 2))]]), ...hs.map(s => [s.n, ...V.rev.v[s.id].map(q => num(q && q[0], 2))])]] })}
 ${um ? '' : fig('notaj', 'Nota de cada loja, semana a semana', () => janelas('notaj', jan, { xs, tip: (z, k) => Tn(z.n, [z.id], k), al: z => `nota em ${xs[i]}: ${z.val}` }) + `<p class="leg">${AM('l26', 'Loja')}${AM('lref', 'Média rede')}</p>`, { s: `Todas na mesma escala${aju(jan)}. Primeiro, quem mais piorou em 4 semanas.`, i: 'rev', p: 'Nota por loja e semana', k: 2, t: [['Loja', ...xs], jan.map(z => [nmL(byId[z.id]), ...z.se[0].v.map(q => num(q, 2))])] })}`], ['baixas', 'Notas baixas', () => `${fig('heat', 'Avaliações de 1 a 3 estrelas, loja por semana', heat, { s: 'Em % das avaliações da semana', i: 'rev', p: 'Notas baixas por loja e semana', k: 2, t: [['Loja', ...xs], hs.map(s => [nmL(s), ...V.rev.v[s.id].map(q => pct(cp(q)))])] })}
 ${fig('voc', 'Perfil das avaliações por loja', '', { s: 'Janela recente: 01/09 a 02/12', i: 'voc', p: 'Perfil das avaliações', so: 1, k: 1, t: [['Loja', 'Total no perfil', 'Recentes', '1 a 3 ★, recentes', '% de 1 a 3 ★'], hs.map(s => { const q = V.voc[s.id]; return lin(s.id, [nmL(s, 'inf'), num(q[0]), num(q[1]), num(q[2]), pct(100 * q[2] / q[1])]) })] })}`], ['fazer', 'O que fazer', () => sugeridas(1)], ['ifood', 'iFood', ifood]]);
}
function ifood() {
  const I = V.ifd, tem = Object.keys(I.v), L = escopo().filter(s => tem.includes(s.id)), cob = `<span class="bdg info">Cobertura: ${tem.length} de ${ST.length} lojas</span>`, k = Math.min(S.abre.ifw ?? I.w.length - 2, I.w.length - 1), wn = z => `${dm(fromIso(z[0]))} a ${dm(fromIso(z[1]))}`, ult = k === I.w.length - 1;
  if (!L.length) return `<section class="card"><div class="ch-h"><h2>iFood</h2>${info('ifd')}</div>${vazioT(`Fora da cobertura: sem dados de iFood para ${nomeLoja(F.loja)}. A fonte cobre ${tem.length} de ${ST.length} lojas.`, IR({ loja: 'brasil_total' }, 'Ver as lojas com dado', 'go2'))}</section>`;
  const ids = L.map(s => s.id), mt = {}, wk = S.abre.ift ? null : k; for (const [s, w, r, v] of I.mot) if (ids.includes(s) && (wk === null || w === wk)) mt[r] = (mt[r] || 0) + v;
  const mo0 = Object.entries(mt).sort((a, b) => b[1] - a[1]), tM = sum(mo0, x => x[1]), mo = mo0.length > 5 ? [...mo0.slice(0, 5), [`Outros (${mo0.length - 5})`, sum(mo0.slice(5), x => x[1])]] : mo0;
  const fx = d => { const r = {}; for (const [s, w, t, n, , v] of I.fx) if (t === d && ids.includes(s) && (wk === null || w === wk)) r[n] = (r[n] || 0) + v; return r }, dias = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'], fd = fx('d'), fh = fx('h'), todas = [...new Map(I.fx.filter(x => x[2] === 'h').sort((a, b) => a[4] - b[4]).map(x => [x[3], x[4]])).keys()], tf = sum(Object.values(fd));
  const c = (s, j) => I.v[s.id][k][j], per = wk === null ? '5 semanas' : wn(I.w[k]), quem = L.length > 1 ? `${L.length} lojas` : L[0].n, Tf = (n, v) => ({ h: `${quem} · ${n} · ${per}`, b: ['Unidade a confirmar'], r: [['Valor da fonte', ok(v) ? br(v) : NA]], n: ok(v) ? 'O glossário do iFood fala em reais, mas os valores parecem contagem.' : 'A fonte não trouxe valor: não é zero.', f: 'iFood, cancelamentos por horário' });
  const ped = s => I.v[s.id].map(q => q[0]), t9 = [['Loja', 'Pedidos', 'Com atraso', 'Cancelamentos', 'Preparo (min)', 'Tempo online', 'Nota', 'Cancelado (R$)'], L.map(s => { const sp = spark(ped(s), `Pedidos em 5 semanas de ${s.n}; a última é parcial`, { fc: I.w.length - 1, w: 64 }); return lin(s.id, [nmL(s, 'inf'), { t: br(c(s, 0)), v: c(s, 0), h: `${br(c(s, 0))}${sp}` }, pct(100 * c(s, 2)), num(c(s, 1)), num(c(s, 3), 1), pct(100 * c(s, 4)), { t: est(c(s, 5)), v: c(s, 5), h: ok(c(s, 5)) ? est(c(s, 5)) : `<span ${dica0('Nenhuma avaliação nesta semana')}>${NA}</span>` }, { t: rs(c(s, 6)), v: c(s, 6) }]) })];
  return `<div class="ph ph2"><h2 class="sr">iFood</h2><p>${cob} ${ult ? parc + ' <span class="meta">Esta semana tem bem menos pedidos que as outras. Não compare com semanas cheias.</span>' : ''}</p>${troca('ifw', 'Semana do iFood', S.abre.ift ? '' : k, I.w.map((w, j) => [j, wn(w)]))}</div>
 ${fig('ifo', 'Operação por loja', '', { s: `${esc(wn(I.w[k]))}${ult ? ' ' + parc : ''}`, i: 'ifd', p: 'Operação do iFood', so: 1, k: 1, t: t9, f: 'A linha fina em Pedidos mostra as 5 semanas; o trecho tracejado é a última, parcial.' })}
 <div class="g2">${fig('mot', 'Motivos de cancelamento', mo.length ? barras(mo.map(x => ({ n: x[0], v: x[1], rot: mi(x[1]), t: { h: `${x[0]} · ${per}`, r: [['Perda', rs2(x[1])], ['Parte do total', pc1(100 * x[1] / tM)]], n: `${quem}. Só pedidos cancelados, sem os cancelamentos por chamado de suporte.`, f: 'iFood, motivos de cancelamento' } })), { c: 'lg' }) : vazioT('Nenhum motivo registrado nesta semana.'), { s: `${cob} Perda em R$, ${per}`, i: 'ifd', p: 'Motivos de cancelamento do iFood', f: 'Soma só os principais motivos que o iFood lista. Cancelamentos por chamado de suporte ficam de fora.', t: [['Motivo', 'Perda'], mo0.map(x => [x[0], { t: rs2(x[1]), v: x[1] }])] })}
 ${fig('fx', 'Cancelamentos por dia e por faixa de 2 horas', tf ? `<h3 class="sub">Dia da semana</h3>${faixa(dias.map(d => [d.slice(0, 3), fd[d] ?? null, Tf(d, fd[d] ?? null)]), br)}<h3 class="sub">Faixa de horário</h3>${faixa(todas.map(h => [h.slice(0, 2) + 'h', fh[h] ?? null, Tf(h, fh[h] ?? null)]), br)}` : vazioT('Sem valor registrado nesta semana.'), { s: `${cob} <span class="bdg warn">Unidade a confirmar</span> ${per}`, i: 'fx', p: 'Cancelamentos por horário', f: 'A fonte não cruza dia com horário, por isso são dois quadros.', t: [['Dia ou faixa', 'Valor da fonte'], [...dias.map(d => [d, num(fd[d] ?? null)]), ...todas.map(h => [h, num(fh[h] ?? null)])]] })}</div>
 <div class="acts">${btn('ift', '', S.abre.ift ? 'Ver só a semana escolhida' : 'Somar as 5 semanas nos motivos e horários')}</div>`;
}

// ---------- Equipe e Operação ----------
function equipe() {
  const um = isLoja(real(F.loja)), E = F.loja === 'comps' ? comps() : ST, R = V.ret, H = V.hc, m = D.meta_ret, id = F.loja === 'non_comps' ? V.nc : F.loja, r = id === 'comps' ? null : R[id], sd = saldoP(r), h = H[id], p = `${D.per}/${ANO()}`, vy = 'vs. ' + (ANO() - 1), f = `Retenção ${p}`;
  const ab = ST.filter(s => 100 * R[s.id][0] < m), st = s => { const d = 100 * R[s][0] - m; return d <= LIM.retencao.critico ? 'c' : d < 0 ? 'a' : 'e' }, STR = { c: um ? 'Crítico' : 'Crítica', a: 'Abaixo da meta', e: 'Dentro da meta' };
  const Tr = s => { const q = R[s.id]; return { h: `${s.n} · Retenção em 12 meses · ${p}`, r: [['Retenção', br(100 * q[0], 2) + '%'], ['Meta', br(m) + '%'], ['Head Count médio', br(q[1])], ['Saídas no ano', br(q[2])], ['Teto até o ' + D.per, br(tetoP(q))], ['Teto do ano', br(q[3])]], d: [dif('retencao', 'vs. meta', '', 100 * q[0] - m, ' p.p.'), ['Saldo até o teto', br(saldoP(q)), saldoP(q) < 0 ? 'passou do teto' : '', saldoP(q) < 0 ? 'neg' : 'neu']], n: notaT(q) + (s.id === V.nc ? ' O relatório marca esta loja com um asterisco sem explicação.' : ''), f } };
  const Th = s => { const q = H[s]; return { h: `${nomeLoja(s)} · Head Count · ${p}`, r: [[RE(), br(q[1])], [BU(), br(q[2])], [LY(), br(q[0])], ['HC P100', `${br(q[4], 2)}%, Budget ${br(q[5], 2)}%, ${ANO() - 1} ${br(q[3], 2)}%`]], d: [dif('pessoas', 'vs. Budget', sgm(q[1] - q[2], br), vs(q[1], q[2])), dif('pessoas', vy, sgm(q[1] - q[0], br), vs(q[1], q[0]))], n: 'Sem cor: mais ou menos gente pode ser bom ou ruim, depende do contexto.', f: `BOLT, ${p}` } };
  const K = [{ n: 'Retenção em 12 meses', i: 'ret', v: r ? pc1(100 * r[0]) : NA, d: r ? delta('retencao', 100 * r[0] - m, ' p.p.', `vs. meta de ${m}%`) : '', s: r ? '' : 'sem dado para BR Comps', b: r ? bdg(...(z => [z, STR[z]])(st(id))) : '', t: um ? Tr(byId[real(F.loja)]) : { h: `${nomeLoja(id)} · Retenção · ${p}`, r: r ? [['Retenção', br(100 * r[0], 2) + '%'], ['Meta', br(m) + '%']] : [], n: r ? '' : semDado, f } },
    um ? { n: 'Saídas no ano', i: 'ret', v: br(r[2]), s: `teto até o ${D.per}: ${br(tetoP(r))}`, d: `<span class="d ${sd < 0 ? 'neg' : 'neu'}">${sd < 0 ? `<i aria-hidden="true">▲</i>${br(-sd)} acima do teto` : sd === 0 ? 'no teto' : `${br(sd)} até o teto`}</span>`, t: Tr(byId[real(F.loja)]) } : { n: 'Lojas abaixo da meta', i: 'ret', v: `${ab.length} de ${ST.length}`, s: esc(list(ab.map(s => s.n))), t: { h: `Retenção abaixo de ${m}%`, r: ab.map(s => [s.n, pc1(100 * R[s.id][0])]), f } },
    { n: 'Head Count', i: 'hc', v: br(h[1]), d: delta('pessoas', vs(h[1], h[2]), '%', 'vs. Budget') + delta('pessoas', vs(h[1], h[0]), '%', vy), g: bala([h[0], h[1], h[2]], 1), t: Th(id) }, { n: 'HC P100', i: 'hc', v: br(h[4], 2) + '%', d: delta('pessoas', h[4] - h[5], ' p.p.', 'vs. Budget', { c: 2 }) + delta('pessoas', h[4] - h[3], ' p.p.', vy, { c: 2 }), g: bala([h[3], h[4], h[5]], 1), t: Th(id) }].map(k => ({ ...k, p }));
  const rr = [...E].sort((a, b) => R[a.id][0] - R[b.id][0]), nt = F.mg === 'nota', f4 = V.rev.w.at(-1), N = a => semanas4(a, f4)?.nota ?? null, yv = s => nt ? N([s.id]) : 100 * V.eb[s.id].y, my = nt ? N(ST.map(s => s.id)) : 100 * V.eb.brasil_total.y, mx = 100 * R.brasil_total[0], fy = v => nt ? est(v) : pc1(v), ny = nt ? 'Nota média, 4 semanas' : 'EBITDAR Margin YTD';
  const pts = E.map(s => ({ id: s.id, n: s.n, x: 100 * R[s.id][0], y: yv(s), t: { h: s.n, r: [['Retenção em 12 meses', pc1(100 * R[s.id][0])], [ny, fy(yv(s))]], d: [dif('retencao', 'Retenção vs. média rede', '', 100 * R[s.id][0] - mx, ' p.p.'), dif(nt ? 'nota' : 'resultado', `${nt ? 'Nota' : 'Margem'} vs. média rede`, '', yv(s) - my, nt ? '' : ' p.p.', nt ? 2 : 1)], f: `${f}; ${nt ? `Avaliações, W${f4 - 3} a W${f4}` : 'BOLT, YTD'}` } })).filter(q => ok(q.y));
  const hr = [...E].sort((a, b) => H[b.id][1] - H[a.id][1]), ASC = () => innerWidth >= 1280 ? 440 : innerWidth >= 768 ? 380 : 340;
  return fraseEq(r, m, ab, perN(D.per)) + faixaK(K) + guias([['ret', 'Retenção', () => `<div class="g2">${fig('ret', 'Retenção em 12 meses por loja', barras(rr.map(s => { const z = st(s.id); return { n: s.n, id: s.id, v: 100 * R[s.id][0], c: 'q' + z, a: { loja: s.id }, h: nmL(s, 'ast').h, m: marca(z, STR[z]), rot: pc1(100 * R[s.id][0]), t: Tr(s) } }), { max: 100, ref: [m, `Meta ${m}%`] }), { s: 'Da menor para a maior.', i: 'ret', p: 'Retenção por loja', k: 1, f: 'Dado transcrito à mão de um PDF em imagem.', t: [['Loja', 'Retenção', 'Head Count médio', 'Saídas no ano', 'Teto até o ' + D.per, 'Teto do ano', 'Saldo até o teto'], rr.map(s => { const q = R[s.id]; return lin(s.id, [nmL(s, 'ast'), pct(100 * q[0]), num(q[1]), num(q[2]), num(tetoP(q)), num(q[3]), num(saldoP(q))]) })] })}
 ${fig('sc', nt ? 'Retenção e nota média' : 'Retenção e EBITDAR Margin', () => graf('sc', ASC(), w => quadrantes(w, ASC(), pts, { mx, my, meta: m, nx: 'Retenção em 12 meses →', ny, uy: nt ? '★' : '%', al: `${ny} e retenção das ${pts.length} lojas, com a média da rede` })), { s: 'Um ponto por loja. Correlação não implica causa.', i: 'sc', p: 'Retenção e ' + (nt ? 'nota' : 'margem'), tg: troca('mg', 'Comparar retenção com', F.mg, [['nota', 'Nota média'], ['margem', 'EBITDAR Margin']]), k: 1, t: [['Loja', 'Retenção', ny], pts.map(q => lin(q.id, [nmL(byId[q.id], 'ast'), pct(q.x), { t: fy(q.y), v: q.y }]))] })}</div>
 ${fig('sai', 'Saídas e saldo até o teto', '', { s: `Teto do ano na proporção de ${D.per.slice(1)} dos 12 períodos. Saldo negativo: já passou do teto até o ${D.per}`, i: 'ret', p: 'Saídas por loja', so: 1, k: 1, t: [['Loja', 'Head Count médio', 'Saídas no ano', 'Teto até o ' + D.per, 'Teto do ano', 'Saldo até o teto'], rr.map(s => { const q = R[s.id], z = saldoP(q); return lin(s.id, [nmL(s, 'ast'), num(q[1]), num(q[2]), num(tetoP(q)), num(q[3]), { t: br(z), v: z, h: z < 0 ? `<span class="tneg">${br(z)}<small>passou do teto</small></span>` : br(z) }]) })] })}`], ['head', 'Head Count', () => `${fig('hc', 'Head Count e HC P100 por loja', `<div class="hc3">${grupos(hr.map(s => { const q = H[s.id]; return { n: s.n, id: s.id, a: { loja: s.id }, k: `<small>HC P100 ${br(q[4], 2)}%<br>Budget ${br(q[5], 2)}% · ${ANO() - 1} ${br(q[3], 2)}%</small>`, g: [['c25', q[0], br(q[0])], ['c26', q[1], br(q[1])], ['corc', q[2], br(q[2])]], t: Th(s.id) } }), { c: 'col' })}</div>${legC()}`, { s: `${perN(D.per)}, da maior equipe para a menor. Sem verde nem vermelho: o sentido depende do contexto.`, i: 'hc', p: 'Head Count por loja', k: 2, t: [['Loja', ...CEN().map(x => 'Head Count ' + x), ...CEN().map(x => 'HC P100 ' + x)], ['brasil_total', 'comps', ...hr.map(s => s.id)].map(s => { const q = H[s]; return [nomeLoja(s), num(q[0]), num(q[1]), num(q[2]), pct(q[3], 2), pct(q[4], 2), pct(q[5], 2)] })] })}`]]);
}

// ---------- Tarefas para os gerentes ----------
// A tarefa nasce no alerta ou em uma frase, vai para o chat do gerente e volta com a resposta. Aqui só se vê quem respondeu o quê.
// Tarefa: { id, s: loja, x: texto, p: prazo, st: aberta | feita | cancelada, g: sem | vou | ajuda | ajuste | nao, t, by, m, lt: lote, o: origem, te: teste, ch: quando chega, fa: não chegou, ev: [{ t, de: g | p | b, tp, x, q: na fila até, f: falhou }] }
Object.assign(ERR, { sem_gerente: 'Essa loja ainda não tem gerente ligado ao Brain. Libere em Acessos.', ja_enviada: 'Já foi entregue. Abra a tarefa para cancelar.', lembrado_agora: 'O último lembrete saiu há menos de 4 horas.', chega_depois: 'Nesse prazo a mensagem chegaria tarde demais. Escolha um prazo maior.', nao_chegou: 'A tarefa ainda não chegou ao gerente.' });
const TS = { falhou: ['c', 'Não chegou'], ajuda: ['c', 'Pediu ajuda'], ajuste: ['a', 'Quer ajustar'], nao: ['a', 'Descartou'], sem: ['a', 'Sem resposta', 'Sem resposta'], vou: ['i', 'Em andamento', 'Em andamento'], feita: ['e', 'Feita', 'Feitas'], cancelada: ['i', 'Cancelada', 'Canceladas'] };
const sitT = a => a.st !== 'aberta' ? a.st : a.fa ? 'falhou' : a.g || 'sem', tar = id => D.acoes.find(a => a.id === +id);
const PRE = ['falhou', 'ajuda', 'ajuste', 'nao'], precisa = a => PRE.includes(sitT(a));
// Fora do almoço e do jantar: enquanto a mensagem espera o horário, o painel diz quando ela chega, sempre no horário de Brasília
const naFila = a => a.ev.find(e => ['pedido', 'reaberta'].includes(e.tp) && e.q)?.q, recebe = i => (D.recebe || {})[i];
const br3 = t => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(x => [x.type, x.value])); return [`${p.year}-${p.month}-${p.day}`, `${p.hour}h${p.minute}`] };
const chegaT = t => { const [d, h] = br3(t), n = Math.round((fromIso(d) - fromIso(br3(Date.now())[0])) / DAY); return new Date(t) - Date.now() < 6e4 ? 'agora' : `${n === 0 ? 'hoje' : n === 1 ? 'amanhã' : DS[new Date(fromIso(d)).getDay()] + ' ' + d.slice(8) + '/' + d.slice(5, 7)}, ${h}${new Date().getTimezoneOffset() === 180 ? '' : ' de Brasília'}` };
const DS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], corta = t => t.length > 280 ? t.slice(0, 277) + '…' : t;
const diaT = t => { const n = Math.round((day0(t) - today()) / DAY); return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : `${DS[new Date(t).getDay()]} ${dm(t)}` };
const prazoT = a => { const t = fromIso(a.p); return a.st !== 'aberta' ? '' : t < today() ? `<b class="tneg">o prazo era ${diaT(t)}</b>` : `até ${diaT(t)}` };
const quando = t => { const m = Math.round((Date.now() - new Date(t)) / 6e4); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : day0(t) === today() ? `hoje, ${hm(t)}` : day0(t) === today() - DAY ? `ontem, ${hm(t)}` : dm(t) };

// Do alerta para o pedido: o que fazer, sem o diagnóstico, e o motivo sem valor em R$
const contaDe = x => sigT(x).replace(/ \d+% acima.*/, '');
// O texto já nasce como sugestão, na voz de quem conhece a operação. O manager confere e muda antes de mandar.
const PED = { COGS: 'Vale conferir porcionamento, quebra e inventário de carnes nesta semana.', Labor: 'Vale rever a escala dos horários de menor movimento, sem mexer no salão cheio.', Reservas: 'Vale falar com grupos e empresas que reservaram no fim do ano passado e confirmar as reservas abertas.', Avaliações: 'Vale ler as notas baixas uma a uma, responder e levar o tema que mais se repete para o briefing.', Retenção: 'Vale conversar com quem está nos primeiros 90 dias e ver quem pode precisar de apoio.', iFood: 'Vale separar quem monta o delivery no pico e acompanhar o tempo de preparo.' };
const vale = t => corta('Vale ' + t[0].toLowerCase() + t.slice(1));
const pedidoDe = x => x[1] === 'Net Sales' ? /^O buraco é (mais )?de Traffic/.test(x[5]) ? 'Vale escolher os dias e horários mais fracos da semana e confirmar as reservas deles com a equipe.' : 'Vale reforçar bebida, vinho e sobremesa na mesa com a equipe do salão.'
  : x[1] === 'Despesas' ? `Vale olhar a conta de ${contaDe(x)} e ver se foi preço, consumo ou lançamento fora do período.` : x[1] === 'Experiência' ? vale(x[5]) : PED[x[1]] || corta(x[5]);
const motivoDe = x => x[1] === 'Experiência' ? '' : !x[2] ? sigT(x) : x[1] === 'Despesas' ? `${contaDe(x)} acima do Budget` : `${x[1]} ${x[1] === 'Net Sales' ? 'abaixo' : 'acima'} do Budget`;
// O gerente lê o termo da operação, com o nome do BOLT ao lado
const OPE = [['Net Sales', 'receita líquida (Net Sales)'], ['COGS', 'custo da mercadoria (COGS)'], ['Labor', 'custo de equipe (Labor)'], ['Traffic', 'clientes (Traffic)'], ['PPA', 'ticket médio (PPA)'], ['Budget', 'orçamento (Budget)'], ['Meat', 'carnes (Meat)']];
const paraG = t => OPE.reduce((a, [k, v]) => a.replace(new RegExp(`\\b${k}\\b`), v), t), HIP = 'Motivo: hipótese tirada das avaliações, não é resultado medido';
const motG = x => x[1] === 'Experiência' ? HIP : `Motivo: ${paraG(motivoDe(x))}\nDados: ${x[6].replace(/ \((dezembro|dado antigo).*/, '')}`;
const doSinal = (s, i) => D.acoes.find(a => a.s === s.id && a.o?.k === s.sig[i][1] && (open(a) || new Date(a.m || a.t) > Date.now() - 14 * DAY) && a.st !== 'cancelada');
function abreSinal(id, i) {
  const s = byId[id], x = s.sig[i], x0 = pedidoDe(x);
  abreFolha({ t: 'nova', s: [id], x: x0, due: iso(today() + 3 * DAY), o: { k: x[1], fin: x[2], mot: motivoDe(x) || 'hipótese tirada das avaliações', mg: motG(x), base: sigT(x), per: x[6].replace(/ \(.*/, '') },
    ig: x[1] === 'Experiência' ? [] : ST.filter(z => z.id !== id && z.sig.some((y, j) => y[1] === x[1] && pedidoDe(y) === x0 && !doSinal(z, j))).map(z => z.id) });
}
const abreFolha = f => { fechaTudo(); S.fo = f; desenhaFolha(1) };

// Uma frase vira loja, tarefa e prazo. Regra simples, sem IA: a pessoa confere antes de mandar.
const semAc = t => [...t].map(c => { const n = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return n.length === c.length ? n : c }).join('');
function entende(t) {
  const n = semAc(t), nomes = ST.flatMap(s => [[semAc(s.n), s.id], ...(s.n.includes(' ') ? [[semAc(s.n).split(' ')[0], s.id]] : [])]).filter(([a]) => !['beira', 'center'].includes(a)).sort((a, b) => b[0].length - a[0].length);
  const N = nomes.map(x => x[0]).join('|'), W = 'domingo|segunda|terca|quarta|quinta|sexta|sabado', r = { s: [], due: null, x: '' }, corte = [];
  const lj = new RegExp(`(?:\\b(?:para|pra|pro|em|no|na|nas|do|da|de|das|o|a|as lojas?|lojas?|loja)\\s+)*\\b(?:${N})\\b(?:\\s*(?:,|\\be\\b|/)\\s*(?:(?:o|a|em|no|na|para|pra)\\s+)*\\b(?:${N})\\b)*\\s*[,:;-]?`, 'g');
  for (const m of n.matchAll(lj)) { corte.push([m.index, m.index + m[0].length]); for (const q of m[0].matchAll(new RegExp(`\\b(${N})\\b`, 'g'))) { const id = nomes.find(z => z[0] === q[1])[1]; if (!r.s.includes(id)) r.s.push(id) } }
  if (!r.s.length) { const c = n.match(/\b(?:(?:para|pra|em|nas?)\s+)?(?:as\s+)?(?:lojas\s+)?criticas\b\s*[,:;-]?/), k = n.match(/\b(?:(?:para|pra|em)\s+)?(?:todas(?:\s+as\s+lojas)?|(?:a\s+)?rede(?:\s+toda)?|todo mundo)\b\s*[,:;-]?/), m = c || k; if (m) { r.s = c ? rank().filter(x => x.l === 'c').map(x => x.s.id) : ST.map(s => s.id); corte.push([m.index, m.index + m[0].length]) } }
  const P = '(?:\\b(?:ate|para|pra|antes de)\\s+)?(?:\\b(?:o|a|as|no|na)\\s+)?', dias = k => today() + k * DAY;
  const R = [[/depois de amanha/, () => dias(2)], [/amanha/, () => dias(1)], [/hoje/, () => dias(0)], [/em (\d{1,2}) dias/, m => dias(+m[1])], [/(?:fim|final) (?:do|de) mes/, () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getTime() }], [/(?:semana que vem|proxima semana)/, () => dias((8 - new Date().getDay()) % 7 + 4)], [/(\d{1,2})\/(\d{1,2})/, m => { const d = new Date(), y = d.getFullYear(), z = new Date(y, m[2] - 1, +m[1]).getTime(); return z < today() ? new Date(y + 1, m[2] - 1, +m[1]).getTime() : z }], [/dia (\d{1,2})/, m => { const d = new Date(), z = new Date(d.getFullYear(), d.getMonth(), +m[1]).getTime(); return z < today() ? new Date(d.getFullYear(), d.getMonth() + 1, +m[1]).getTime() : z }], [new RegExp(`(${W})(?:-feira)?`), m => dias((W.split('|').indexOf(m[1]) - new Date().getDay() + 7) % 7)]];
  for (const [re, f] of R) { const m = n.match(new RegExp(P + '\\b' + re.source + '\\b')); if (m) { r.due = iso(f(m.slice(0))); corte.push([m.index, m.index + m[0].length]); break } }
  let x = ''; [...t].forEach((c, i) => { if (!corte.some(([a, b]) => i >= a && i < b)) x += c });
  x = x.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/^[\s,.:;-]+|[\s,:;-]+$/g, '').replace(/^(pedir|peça|pede)( para| pra)?\s+/i, ''); r.x = x ? x[0].toUpperCase() + x.slice(1) : ''; return r;
}
const lido = t => { if (!t.trim()) return 'Escreva como falaria, ou dite pelo microfone do teclado. O tom é de sugestão: o gerente pode ajustar ou descartar.'; const r = entende(t); return `<b>${r.s.length === ST.length ? 'As 9 lojas' : r.s.length ? esc(list(r.s.map(i => byId[i].n))) : 'Falta a loja'}</b> · ${r.x ? esc(r.x) : 'falta a tarefa'} · ${r.due ? 'até ' + diaT(fromIso(r.due)) : 'prazo na próxima tela'}` };

// ---------- lista ----------
const ultimo = (a, de) => a.ev.findLast(e => e.de === de);
function recado(a) {
  const g = sitT(a), e = a.ev.findLast(z => z.de === 'g' && z.x), l = a.ev.findLast(z => z.tp === 'lembrete'), f = a.ev.some(z => z.tp === 'foto');
  const q = naFila(a); if (g === 'falhou') return 'A mensagem não chegou ao gerente.';
  if (q) return new Date(q) - Date.now() > 6e4 ? `Chega ${chegaT(q)}` : 'Saindo agora';
  if (PRE.includes(g)) return e ? `“${esc(e.x)}”` : { ajuda: 'Ainda não disse o que está travando.', ajuste: 'Ainda não disse o que mudaria.', nao: 'Não disse o motivo.' }[g];
  if (g === 'sem') return l ? `Lembrete mandado ${quando(l.t)}` : `Mandada ${quando(a.t)}`;
  if (g === 'feita') return `${e ? `“${esc(e.x)}” · ` : ''}${f ? 'com foto · ' : ''}${quando(a.m || a.t)}`;
  return e ? `“${esc(e.x)}”` : `Vai fazer, respondeu ${quando(ultimo(a, 'g')?.t || a.t)}`;
}
const TES = '<span class="bdg info">Teste</span>';
function cartaoT(l) {
  const a = l[0], g = sitT(a), um = l.length === 1, p = PRE.includes(g), ids = l.map(z => z.id).join(), q = g === 'sem' && naFila(a);
  return `<li class="tk ${TS[g][0]}">${um ? `<button type="button" class="tkb" data-a="verT" data-i="${a.id}"><span class="tkh"><b>${esc(byId[a.s].n)}</b><span class="meta">${prazoT(a)}</span></span>${p || a.te ? `<span>${p ? bdg(...TS[g].slice(0, 2)) : ''} ${a.te ? TES : ''}</span>` : ''}<span class="tkx">${esc(a.x)}</span><span class="tkr">${recado(a)}</span></button>` : `<div class="tkb"><span class="tkh"><b>${l.length} lojas</b><span class="meta">${prazoT(a)}</span></span>${a.te ? `<span>${TES}</span>` : ''}<span class="tkx">${esc(a.x)}</span>${q ? `<span class="tkr">${recado(a)}</span>` : ''}<span class="acts">${l.map(z => btn('verT', z.id, byId[z.s].n, 'chp')).join('')}</span></div>`}
 ${g === 'falhou' ? `<div class="acts">${btn('reenvia', a.id, 'Mandar de novo', 'go')}</div>` : p ? `<div class="acts">${btn('verT', a.id, 'Responder', 'go')}${g === 'nao' ? btn('stT', a.id + '|cancelada', 'Encerrar') : ''}</div>` : q ? a.ch ? `<div class="acts">${btn('desfaz', ids, 'Desfazer')}</div>` : '' : g === 'sem' ? `<div class="acts">${btn('lembraT', ids, um ? 'Lembrar agora' : `Lembrar as ${l.length}`)}</div>` : ''}</li>`;
}
const esperam = () => { const n = g => D.acoes.filter(a => sitT(a) === g && !(g === 'sem' && naFila(a))).length, h = n('ajuda'), j = n('ajuste'), d = n('nao'), f = n('falhou'), s = n('sem'); return [f ? `${f} não ${f === 1 ? 'chegou' : 'chegaram'}` : '', h ? `${pl(h, 'loja pediu', 'lojas pediram')} ajuda` : '', j ? pl(j, 'loja quer ajustar', 'lojas querem ajustar') : '', d ? pl(d, 'loja descartou', 'lojas descartaram') : '', s ? `${s} sem resposta` : ''].filter(Boolean) };
// Os alertas críticos que ainda não viraram tarefa, um por loja
const prontas = () => rank().flatMap(r => { const l = r.s.sig.map((x, i) => ({ s: r.s, x, i })).filter(a => a.x[1] !== 'Experiência' && !S.off.includes(a.x[1]) && !adiado(chv('sig', a.s.id, a.x[1])) && a.x[0] >= LIM.nivel.critico).sort((a, b) => b.x[0] - a.x[0]); return l.length && !l.some(a => doSinal(a.s, a.i)) ? [l[0]] : [] });
// Uma aba por situação. A aba com alguém esperando abre primeiro.
const juntas = v => { const l = v.flatMap(z => dL().filter(a => sitT(a) === z)), m = new Map(); l.forEach(a => { const s = sitT(a), k = s !== 'sem' && s !== 'vou' ? a.id : (a.lt || a.id) + a.x + (naFila(a) || ''); m.has(k) ? m.get(k).push(a) : m.set(k, [a]) }); return [l.length, [...m.values()]] };
const dL = () => D.acoes.filter(a => escopo().some(s => s.id === a.s));
function acoes() {
  const e = esperam(), p = prontas().filter(a => escopo().includes(a.s)), id = V.acoes.filter(a => escopo().some(s => s.id === a[0]) && a[1] === +S.hz), rede = F.loja === 'brasil_total';
  const A = [['pre', 'Precisam de você', juntas(PRE)[0]], ['pr', 'Prontas para mandar', p.length], ['sem', 'Sem resposta', juntas(['sem'])[0]], ['vou', 'Em andamento', juntas(['vou'])[0]], ['feita', 'Feitas', juntas(['feita'])[0]], ['id', 'Ideias', id.length]].filter(x => x[0] !== 'pre' || x[2]), at = A.some(x => x[0] === S.aba) ? S.aba : A[0][0];
  const VZ = { sem: 'Quando você mandar uma tarefa, ela espera a resposta do gerente aqui.', vou: 'As tarefas que o gerente disse que vai fazer aparecem aqui.', feita: 'O que o gerente terminou aparece aqui, com o que ele contou.' };
  const lista = g => { const [n, l] = juntas(g === 'pre' ? PRE : [g]); return n ? `<ul class="tls">${l.slice(0, g === 'feita' ? 12 : 99).map(cartaoT).join('')}</ul>` : `<div class="nada0">${ico('acoes')}<p><b>Nenhuma agora.</b> ${VZ[g] || ''}</p></div>` };
  const corpo = at === 'pr' ? p.length ? `<ul class="tls">${p.map(a => `<li class="tk"><div class="tkb"><span class="tkh"><b>${esc(a.s.n)}</b><span class="tkm">${esc(sigT(a.x))}</span></span><span class="tkx">${esc(pedidoDe(a.x))}</span></div><div class="acts">${btn('direct', a.s.id + '|' + a.i, 'Mandar tarefa', '', `aria-label="Mandar tarefa para ${esc(a.s.n)}"`)}</div></li>`).join('')}</ul>` : `<div class="nada0">${ico('ok')}<p><b>Tudo mandado.</b> Nenhum alerta crítico está sem tarefa.</p></div>`
    : at === 'id' ? `<p class="meta">Saem das avaliações dos clientes. São hipóteses, não resultado medido. Você confere o texto antes de mandar.</p>${troca('hz', 'Prazo da ideia', S.hz, HZ.map((h, i) => [String(i), h]))}<ul class="acl">${id.sort((a, b) => rank().findIndex(x => x.s.id === a[0]) - rank().findIndex(x => x.s.id === b[0])).map(a => acaoLi(a)).join('')}</ul>` : lista(at);
  // Quem espera resposta vem antes de escrever tarefa nova
  const frs = `<form class="card frase" id="ft" novalidate><label for="tx">O que você quer que a loja faça?</label><div class="fr"><textarea id="tx" rows="1" maxlength="400" placeholder="${esc(list(ST.slice(0, 2).map(z => z.n)))}, reforçar sobremesa até sexta">${esc(S.fr)}</textarea><button class="b go">Conferir</button></div><p class="meta" id="tl" aria-live="polite">${lido(S.fr)}</p></form>`,
    lst = `<section class="card"><div class="abas" role="group" aria-label="Situação das tarefas">${A.map(([k, t, n]) => `<button type="button" data-a="aba" data-i="${k}" aria-pressed="${k === at}">${t} <span${k === 'pre' ? ' class="c"' : ''}>${n}</span></button>`).join('')}</div>${corpo}</section>`;
  return `<header class="ab0"><div class="ab-l"><p class="ab-o"><b>Tarefas</b>${rede ? '' : `<span>${esc(nomeLoja(F.loja))}</span>`}</p><h1>${e.length ? esc(list(e)[0].toUpperCase() + list(e).slice(1)) + '.' : 'Nenhuma loja espera por você agora.'} <span>${p.length ? `${pl(p.length, 'tarefa está pronta', 'tarefas estão prontas')} para mandar.` : ''}</span></h1></div></header>` +
    (!Object.keys(D.recebe || {}).length ? `<div class="aviso fx0"><p><b>Nenhuma loja tem gerente ligado ao Brain ainda.</b> Libere o primeiro para começar a mandar.</p>${btn('libera', '', 'Liberar em Acessos')}</div>` : '') +
    (juntas(PRE)[0] ? lst + frs : frs + lst) + `<section class="card fina"><details class="mais so" data-k="regras" ${S.abre.regras ? 'open' : ''}><summary>Regras do Brain (${D.regras.length})</summary><p class="meta">Toda resposta do Brain segue estas regras. Para mudar, mande no chat do Brain: “regra:” e a frase.</p><ul class="list">${D.regras.map(r => `<li><p>${esc(r.x)}</p><p class="meta">${r.s ? 'Só ' + esc(r.s) : 'Todas as lojas'}</p></li>`).join('')}</ul></details></section>`;
}
const tira = () => { const e = esperam(); return e.length ? `<button type="button" class="tira" data-a="tab" data-i="acoes"><i class="dot ${D.acoes.some(precisa) ? 'c' : 'a'}"></i><span><b>Tarefas:</b> ${list(e)}</span><u>Ver</u></button>` : '' };

// ---------- folha: a mesma para mandar e para ver ----------
const chip = (a, i, t, on, c = '') => `<button type="button" class="b chp ${c}" data-a="${a}" data-i="${esc(i)}" aria-pressed="${!!on}">${esc(t)}</button>`;
function prazos(a, at, pre = '') {
  const op = [1, 3, 7].map(n => iso(today() + n * DAY)), fora = at && !op.includes(at);
  return `<div class="acts">${op.map(d => chip(a, pre + d, d === op[0] ? 'Amanhã' : `${DS[new Date(fromIso(d)).getDay()]} ${d.slice(8)}`, d === at)).join('')}<label class="b chp dt0${fora ? ' on' : ''}"><span>${fora ? diaT(fromIso(at)) : 'Outro dia'}</span><input type="date" data-dt="${a}" data-pre="${esc(pre)}" value="${esc(at || '')}" min="${iso(today())}" aria-label="Escolher outro dia"></label></div>`;
}
// Quando chega, pelo horário de cada loja. Quem testa recebe na hora.
function chegada(f) {
  const l = f.s.map(recebe), h = l.map(z => +new Date(z.h)), a = Math.min(...h), b = Math.max(...h);
  return l.every(z => z.te) ? 'Teste: chega agora, só para quem está testando essa loja.' : b - Date.now() < 6e4 ? 'Chega agora no chat do gerente.' : `Chega ${chegaT(a)}${b - a > 6e4 ? ' na primeira loja' : ''}, fora do almoço e do jantar.`;
}
const msgDe = f => `${f.x.trim()}${f.o?.mg && !f.sm ? '\n\n' + f.o.mg : ''}\n\nPrazo sugerido: ${diaT(fromIso(f.due))}`;
function folhaNova(f) {
  const n = f.s.length, tit = !n ? 'Nova tarefa' : n === ST.length ? 'Tarefa para as 9 lojas' : n < 3 ? 'Tarefa para ' + list(f.s.map(i => byId[i].n)) : `Tarefa para ${n} lojas`, ig = (f.ig || []).filter(i => !f.s.includes(i)), tds = !n || f.tds;
  const sg0 = f.s.filter(i => !recebe(i)), so = sg0.length, nm = list(sg0.map(i => byId[i].n));
  return [tit, `<div class="cpo"><p class="lb0">Para</p><div class="acts">${f.s.map(i => chip('lojaF', i, byId[i].n, 1)).join('')}${tds ? ST.filter(s => !f.s.includes(s.id)).map(s => chip('lojaF', s.id, s.n, 0)).join('') + (n < ST.length ? chip('todasF', '', 'Todas', 0) : '') : chip('maisL', '', '+ Outra loja', 0)}</div>${ig.length && !tds ? `<p class="meta">Com o mesmo alerta: ${ig.map(i => btn('lojaF', i, '+ ' + byId[i].n, 'lnk')).join('  ')}</p>` : ''}</div>
 <div class="cpo"><label class="lb0" for="fx">O que fazer</label><textarea id="fx" rows="3" maxlength="280">${esc(f.x)}</textarea>${f.o?.mot ? `<p class="meta mot">${f.sm ? 'O motivo não vai junto.' : `Vai junto: ${esc(f.o.mot)}${/\d/.test(f.o.mot) ? '' : ', sem valores'}.`} ${btn('motF', '', f.sm ? 'Pôr de volta' : 'Tirar', 'lnk')}</p>` : ''}</div>
 <div class="cpo"><p class="lb0">Prazo sugerido</p>${prazos('prazoF', f.due)}</div>
 ${so ? `<div class="aviso"><p><b>${so === ST.length ? 'Nenhuma loja tem gerente no Brain ainda.' : `${esc(nm)} ainda não ${so === 1 ? 'tem' : 'têm'} gerente no Brain.`}</b> Libere o gerente, ou copie a mensagem e mande por fora.</p><div class="acts">${so < n ? btn('soCom', '', 'Tirar da lista') : ''}${btn('libera', '', 'Liberar em Acessos')}${btn('copiaT', '', 'Copiar mensagem')}</div></div>` : ''}`, `<p class="err" id="fe" role="alert"></p>${n && !so ? `<p class="meta c0">${chegada(f)}</p>` : ''}<button type="button" class="b go cheio" data-a="mandaT" data-i="" ${n && !so ? '' : 'disabled'}>${!n ? 'Escolha a loja' : so ? 'Falta o gerente' : n === 1 ? `Mandar para ${esc(byId[f.s[0]].n)}` : `Mandar para ${n} lojas`}</button>`];
}
const EVT = { pedido: 'pediu', vou: 'Vou fazer', feito: 'Feito', ajuda: 'Preciso de ajuda', ajuste: 'Quero ajustar', nao: 'Descartei', foto: 'Mandou uma foto (não fica guardada)', lembrete: 'Lembrete enviado', reaberta: 'reabriu a tarefa', fim: 'marcou como feita', cancelada: 'cancelou a tarefa', prazo: 'mudou o prazo' };
function folhaVer(f) {
  const a = tar(f.id); if (!a) return null; const g = sitT(a), ab = open(a), o = a.o, foi = ab && g !== 'falhou' && !naFila(a);
  const li = e => { const q = e.de === 'g' ? 'Gerente' : e.de === 'b' ? 'Brain' : who(a.by) === 'você' ? 'Você' : a.by; return `<li class="bal d-${e.de}"><p class="meta">${esc(q)}, ${quando(e.t)}${e.f ? ' · <b class="tneg">não chegou</b>' : e.q && new Date(e.q) - Date.now() > 6e4 ? ` · chega ${chegaT(e.q)}` : ''}</p><div>${esc(e.de === 'g' && e.x || e.x && ['pedido', 'resposta'].includes(e.tp) ? e.x : (e.tp === 'prazo' ? 'Prazo: ' + e.x : EVT[e.tp] || e.x)[0].toUpperCase() + (e.tp === 'prazo' ? 'Prazo: ' + e.x : EVT[e.tp] || e.x).slice(1))}</div></li>` };
  return [byId[a.s].n, `<p>${bdg(TS[g][0], TS[g][1])} ${a.te ? TES : ''} <span class="meta">${prazoT(a)}</span></p><ul class="conv">${a.ev.map(li).join('')}</ul>
 ${o?.base ? `<div class="aviso"><p><b>Quando a tarefa saiu:</b> ${esc(o.base)} (${esc(o.per)}).</p></div>` : ''}
 ${f.pz ? `<div class="cpo"><p class="lb0">Novo prazo</p>${prazos('novoP', a.p, a.id + '|')}</div>` : ''}<div class="acts mn0">${ab ? (g === 'falhou' ? btn('reenvia', a.id, 'Mandar de novo') : a.ch ? btn('desfaz', a.id, 'Desfazer envio') : foi && !precisa(a) ? btn('lembraT', a.id, 'Lembrar agora') : '') + btn('pzT', '', 'Mudar prazo') + btn('stT', a.id + '|feita', 'Marcar como feita') + btn('stT', a.id + '|cancelada', 'Cancelar tarefa') : btn('stT', a.id + '|aberta', 'Reabrir')}</div>`,
  foi ? `<form id="fr0" class="fr"><label class="sr" for="rx">Responder ao gerente</label><textarea id="rx" rows="1" maxlength="280" placeholder="Responder ao gerente">${esc(f.r || '')}</textarea><button class="b go">Mandar</button></form>` : ''];
}
let deF = null;
const trava = v => { for (const x of [$('col'), $('nav'), document.querySelector('.top'), $('skip')]) x.inert = v }, foca = q => [...document.querySelectorAll(q)].find(e => e.getClientRects().length)?.focus({ preventScroll: true }); // o que ficou atrás não recebe foco
function folhaRec() {
  const a = ACEITA[F.v]; if (!a) return null; const lv = Object.fromEntries(rank().map(x => [x.s.id, x.l])), cp = (t, x) => `<div class="cpo"><p class="ov">${t}</p>${x}</div>`, per = a.includes('p') ? RES().map(p => [p, perN(p)]) : a.includes('m') ? V.tag.m.filter(m => m >= ANO()).map(m => [m, mn(m) + (m === V.tag.m.at(-1) ? ' (Forecast)' : '')]).reverse() : a.includes('w') ? V.rev.w.map(w => [w, `Semana W${w}`]).reverse() : [], at = a.includes('p') ? F.p : a.includes('m') ? F.m : F.w;
  return ['O que você quer ver', cp('Rede', troca('rLj', 'Rede', F.loja, [['brasil_total', 'Brasil'], ['comps', 'BR Comps'], ['non_comps', 'BR Non Comps']])) + cp('Ou uma loja', `<div class="rlj" role="group" aria-label="Lojas">${ST.map(s => `<button type="button" data-a="rLj" data-i="${esc(s.id)}" aria-pressed="${F.loja === s.id}"><span>${esc(s.n)}</span>${marca(lv[s.id], LV[lv[s.id]])}</button>`).join('')}</div>`) +
    (per.length > 3 ? cp('Período', `<label class="pil" for="r-per"><span class="sr">Período</span><select id="r-per">${per.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(at) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`) : per.length ? cp('Período', troca('rPe', 'Período', at, per)) : '') +
    (a.includes('cmp') ? cp('Comparar com', troca('rCm', 'Comparar com', F.cmp, [['ambos', 'Os dois'], ['orc', 'Budget'], ['ant', String(ANO() - 1)]])) : '') + (a.includes('un') ? cp('Valores', troca('rUn', 'Valores', F.un, [['rs', 'Em R$'], ['pct', 'Em % de Net Sales']])) : ''), btn('folhaX', '', 'Ver a tela', 'go cheio')];
}
function desenhaFolha(novo) {
  const f = S.fo, e = $('folha'), h = f && (f.t === 'rec' ? folhaRec() : f.t === 'num' ? folhaNum() : f.t === 'nova' ? folhaNova(f) : folhaVer(f)), rol = e.querySelector('.fm')?.scrollTop || 0;
  if (!h) { if (!e.hidden) { e.hidden = true; e.textContent = ''; document.documentElement.classList.remove('preso'); trava(false); deF?.isConnected && deF.focus({ preventScroll: true }) } S.fo = null; return }
  if (e.hidden) deF = document.activeElement; e.hidden = false; document.documentElement.classList.add('preso'); trava(true);
  const at = !novo && e.contains(document.activeElement) ? document.activeElement : null, k = at && (at.id ? '#' + at.id : at.dataset.a ? `[data-a="${at.dataset.a}"][data-i="${CSS.escape(at.dataset.i || '')}"]` : '');
  e.innerHTML = `<div class="fv" data-a="folhaX"></div><section class="fs${novo ? ' ent' : ''}" role="dialog" aria-modal="true" aria-labelledby="fh"><header><h2 id="fh" tabindex="-1">${esc(h[0])}</h2><button type="button" class="ico" data-a="folhaX" aria-label="Fechar">${ico('x')}</button></header><div class="fm">${h[1]}</div>${h[2] ? `<footer>${h[2]}</footer>` : ''}</section>`;
  const m = e.querySelector('.fm'); if (novo) { $('fh').focus({ preventScroll: true }); if (f.t === 'ver') m.scrollTop = 0 } else { m.scrollTop = rol; (k && e.querySelector(k) || $('fh')).focus({ preventScroll: true }) }
  if (f.t === 'num') pinta();
}
async function fala(fn, args) {
  if (busy) return null; busy = true;
  try { const r = await rpc(fn, args); await carregar(); return r ?? true } catch (e) { if (e.message !== 'fim') { if ($('fe')) $('fe').textContent = e.message; else toast(e.message) } return null } finally { busy = false }
}
const muT = async (id, acao, valor, msg) => { const r = await fala('painel_tarefa_muda', { id: +id, acao, valor: valor ?? null }); if (r) { draw(); if (msg) toast(msg) } return r };
const AT = {
  rec: () => abreFolha({ t: 'rec' }), rLj: i => muda({ loja: i }), rPe: i => muda({ p: i }), rCm: i => muda({ cmp: i }), rUn: i => muda({ un: i }), rever: () => { fechaTudo(); abertura() }, retour: () => { fechaTudo(); tour() },
  libera: () => { S.fo = null; desenhaFolha(); ACT.tab('acessos') },
  direct: i => { const [s, n] = i.split('|'); abreSinal(s, +n || 0) }, maisP: () => { S.abre.pr = true; draw() },
  nova: s => abreFolha({ t: 'nova', s: s ? [s] : [], x: '', due: iso(today() + 3 * DAY) }),
  aprova: i => { const a = V.acoes[+i]; abreFolha({ t: 'nova', s: [a[0]], x: vale(a[3]), due: iso(today() + (a[1] ? HD[a[1]] : 7) * DAY), o: { k: 'voc' + a[1], fin: false, mot: 'hipótese tirada das avaliações', mg: HIP, base: '', per: '' } }) },
  folhaX: () => { S.fo = null; desenhaFolha() }, verT: i => abreFolha({ t: 'ver', id: +i }),
  lojaF: i => { const f = S.fo; f.s = f.s.includes(i) ? f.s.filter(x => x !== i) : [...f.s, i]; desenhaFolha() }, todasF: () => { S.fo.s = ST.map(s => s.id); desenhaFolha() }, maisL: () => { S.fo.tds = true; desenhaFolha() },
  prazoF: d => { S.fo.due = d; desenhaFolha() }, motF: () => { S.fo.sm = !S.fo.sm; desenhaFolha() }, pzT: () => { S.fo.pz = !S.fo.pz; desenhaFolha() },
  mandaT: async () => {
    const f = S.fo; if (!f || f.x.trim().length < 3) return void ($('fe').textContent = ERR.texto_invalido);
    const nm = f.s.length > 2 ? pl(f.s.length, 'loja', 'lojas') : list(f.s.map(i => byId[i].n)), r = await fala('painel_tarefa_nova', { lojas: f.s, texto: f.x.trim(), prazo: f.due, origem: f.o?.k ? { ...f.o, ...(f.sm ? { mot: '', mg: '' } : {}) } : null }); if (!r) return;
    S.fo = null; S.fr = ''; desenhaFolha(); draw(); toast(`${r.chega ? `Pronta para ${nm}, chega ${chegaT(r.chega)}` : `Mandada para ${nm}`}${r.teste ? ', em teste' : ''}.`, btn('desfaz', r.ids.join(), 'Desfazer', 'lnk'));
  },
  desfaz: async i => { const r = await fala('painel_tarefa_desfaz', { ids: i.split(',').map(Number) }); if (r) { draw(); toast('Desfeita. Nada foi entregue.') } },
  reenvia: id => muT(id, 'reenviar', null, 'Mandada de novo.'), soCom: () => { S.fo.s = S.fo.s.filter(recebe); desenhaFolha() },
  copiaT: async () => { try { await navigator.clipboard.writeText(msgDe(S.fo)); toast('Mensagem copiada.') } catch { toast('Não consegui copiar. Selecione o texto e copie.') } },
  lembraT: async i => { let n = 0; for (const id of i.split(',')) if (await fala('painel_tarefa_muda', { id: +id, acao: 'lembrar', valor: null })) n++; if (n) { draw(); toast(n > 1 ? `Lembrete mandado para ${n} lojas.` : 'Lembrete mandado.') } },
  stT: (i) => { const [id, st] = i.split('|'); return muT(id, st, null, { feita: 'Marcada como feita.', cancelada: 'Tarefa cancelada.', aberta: 'Tarefa reaberta. O gerente é avisado.' }[st]) },
  novoP: i => { const [id, d] = i.split('|'); S.fo.pz = false; return muT(id, 'prazo', d, `Prazo mudado para ${diaT(fromIso(d))}.`) }
};
// ---------- Peças das telas de análise e de gestão ----------
// Toda tela abre com uma frase que já traz a resposta. t: título em html, l: texto, o: linha de contexto, x: botões
const topo = (t, l = '', o = '', x = '') => `<header class="ab0"><div class="ab-l">${o ? `<p class="ab-o">${o}</p>` : ''}<h1>${t}</h1>${l ? `<p class="lead">${l}</p>` : ''}</div>${x ? `<div class="ab-r">${x}</div>` : ''}</header>`;
const onde = (q = '') => { const id = F.loja, s = byId[real(id)]; return `${id === 'brasil_total' ? '<b>Brasil</b>' : `${IR({ loja: 'brasil_total' }, 'Brasil')}<i aria-hidden="true">/</i>${isLoja(real(id)) ? IR({ v: 'visao', loja: id }, nomeLoja(id)) : `<b>${esc(nomeLoja(id))}</b>`}`}${q ? `<span>${esc(q)}</span>` : ''}` };
const quemE = () => F.loja === 'brasil_total' ? 'A rede' : esc(nomeLoja(F.loja));
const comSinal = (k, d, t) => { const c = tom(k, d); return c === 'neg' || c === 'pos' ? `<strong class="${c}">${t}</strong>` : `<strong>${t}</strong>` };
// Os números da tela em uma faixa só
const quadroK = o => `<div class="mt0"><span class="mt-n">${esc(o.n)}${o.i ? info(o.i) : ''}</span>${o.p ? `<span class="mt-p">${esc(o.p)}</span>` : ''}<span class="kpi-value" ${o.t ? tip(o.t) : ''}>${big(o.v)}</span>${o.s ? `<span class="mt-p">${o.s}</span>` : ''}${o.d ? `<span class="ds">${o.d}</span>` : ''}${o.g || o.b ? `<span class="mt-g">${o.g || ''}${o.b || ''}</span>` : ''}</div>`;
const faixaK = (K, c = '') => `<section class="card res num"><div class="mts q${K.length} ${c}">${K.map(quadroK).join('')}</div></section>`;
// Abas: cada assunto da tela em um lugar. A aba aberta fica no endereço, para voltar e recarregar no mesmo ponto.
function guias(L) {
  const at = L.find(x => x[0] === F.g) || L[0];
  return `<div class="abas gu" role="group" aria-label="Partes desta tela">${L.map(([k, t]) => `<button type="button" data-a="gu" data-i="${k === L[0][0] ? '' : k}" aria-pressed="${k === at[0]}">${esc(t)}</button>`).join('')}</div>${at[2]()}`;
}
const semRef = () => { const k = refK(), r = refN(k); return [k, r === 'Budget' ? 'do Budget' : 'de ' + r] };
// ---------- frases de abertura ----------
function frasePL() {
  const id = F.loja, p = F.p, l = F.linha, [k, de] = semRef(), er = IX.EBITDAR, f = p === 'YTD' ? 'fechado em ' + ate('res') : 'fechado em ' + ate('res'), o = onde(`${perN(p)}, ${f}`), no = p === 'YTD' ? ' no ano' : ' no ' + D.per, i = l ?? er, v = val(id, p, i), c = cmpL(id, p, i, k);
  if (!v) return topo('Sem P&L neste recorte.', '', o);
  const g = i === GU(), nv = g ? br(v[1]) + ' guests' : mi(mostra(i, v[1])), ns = cmpL(id, p, NS(), k), m = cmpL(id, p, er, k, 'pct'), d = c && ok(c.d) ? `, ${comSinal(polL(i), c.d, updown(c.d))} ${de}` : '';
  if (l !== null) return trilha() + topo(`${esc(linN(l))}: ${nv}${no}${d}.`, 'A conta de cada loja está logo abaixo.', '', btn('ir', JSON.stringify({ linha: null }), 'Fechar esta linha'));
  return topo(`${quemE()} ${p === 'YTD' ? 'soma' : 'entregou'} ${nv} de EBITDAR${no}${d}.`, `${ns && ok(ns.d) ? `Net Sales ficou ${updown(ns.d)}. ` : ''}${m && ok(m.d) ? `EBITDAR Margin em ${pc1(pctNS(id, p, er))}, ${sg(Math.abs(m.d), 1, ' p.p.').slice(1)} ${m.d < 0 ? 'abaixo' : 'acima'} ${de}.` : ''}`, o);
}
function plv() {
  const n = nomeLoja(F.loja), l = F.linha;
  const tab = () => `<section class="card" id="x-pl"><div class="ch-h"><div><h2>P&L ${F.un === 'pct' ? 'em % de Net Sales' : 'em R$'}</h2><p class="meta">Custos em valor absoluto. A cor diz se ajuda ou atrapalha o resultado. Margens variam em p.p. Toque em uma linha para ver a conta por loja.</p></div>${info('ns')}<details class="mn"><summary aria-label="Mais opções">⋯</summary><div>${btn('ia', 'P&L de ' + n, `Perguntar ao ${D.marca}`)}${btn('tudo', '', 'Abrir todas as linhas')}${btn('nada', '', 'Fechar todas')}${btn('info', 'ns', 'Ver fonte')}</div></details></div><button type="button" class="b only-m" data-a="cols" aria-pressed="${S.cols}">${S.cols ? 'Mostrar menos colunas' : 'Mostrar todas as colunas'}</button>${tabelaPL()}<p class="meta nt">P&L fechado em ${ate('res')}.${F.loja === 'comps' ? ' BR Comps é a soma das 8 lojas; Traffic YTD não se soma.' : F.loja === 'brasil_total' ? F.p === 'YTD' ? ' Traffic: o Brasil usa o número próprio da fonte, porque a soma das lojas não fecha com ele.' : '' : ' Gerais e Administrativas só existem no Brasil.'} Um custo com sinal de menos é crédito.</p></section>`;
  return frasePL() + guias([['res', 'Resumo', () => (l !== null ? desvio() : '') + pontePLfig() + (l !== null ? balas() : `<div class="g2">${balas()}${desvio()}</div>`)], ['linhas', 'P&L completo', () => (l !== null ? desvio() : '') + tab()], ['margem', 'EBITDAR Margin', () => margens()]]);
}
function fraseRes(a, b, dz, acA, acB, dA, dB, ateD) {
  const y = ANO() - 1, v = vs(a, b), o = onde(dz ? 'Forecast' : 'Tagme, reservas atendidas');
  return topo(!ok(a) ? `Sem reservas na fonte para ${esc(nomeLoja(F.loja))} em ${mn(F.m)}.` : `${quemE()} ${dz ? 'tem previsão de' : 'atendeu'} ${br(a)} reservas em ${mn(F.m)}${ok(v) ? `, ${comSinal('reservas', v, updown(v))} de ${y}` : ''}.`,
    `${ok(vs(acA, acB)) ? `No ano${dz ? ` até ${ateD}` : ''}, ${br(acA)} reservas, ${updown(vs(acA, acB))} ${dz ? 'dos mesmos dias ' : ''}de ${y}. ` : ''}${ok(vs(dA, dB)) ? `Dezembro real até ${ateD}: ${br(dA)}, ${updown(vs(dA, dB))} dos mesmos dias de ${y}.` : ''}`, o);
}
function fraseRep(x, y, pr) {
  const d = x && y ? x.nota - y.nota : null, o = onde(`4 semanas, ${pr}`);
  if (!x) return topo('Sem avaliação neste recorte.', '', o);
  const dv = ok(d) ? Math.abs(d) < .005 ? ', igual às 4 semanas anteriores' : `, ${comSinal('nota', d, `${br(Math.abs(d), 2)} ${d < 0 ? 'abaixo' : 'acima'}`)} das 4 semanas anteriores` : '';
  return topo(`${quemE()} está com nota ${est(x.nota)}${dv}.`, `${pc1(x.p)} das ${br(x.n)} avaliações têm de 1 a 3 estrelas${y ? `, contra ${pc1(y.p)} antes` : ''}.`, o);
}
function fraseEq(r, m, ab, p) {
  const d = r ? 100 * r[0] - m : null, sd = saldoP(r), um = isLoja(real(F.loja)), o = onde(`${p}, fechado em ${ate('ret')}`);
  return topo(r ? `A retenção ${um ? 'de ' + esc(nomeLoja(F.loja)) : 'da rede'} está em ${pc1(100 * r[0])}, ${comSinal('retencao', d, `${br(Math.abs(d), 1)} p.p. ${d < 0 ? 'abaixo' : 'acima'}`)} da meta.` : 'BR Comps não tem retenção na fonte.',
    um ? `${br(r[2])} saídas até o ${D.per}, ${sd < 0 ? `${br(-sd)} acima do teto` : sd === 0 ? 'no teto' : `${br(sd)} abaixo do teto`} de ${br(tetoP(r))} para o período.` : ab.length ? `${ab.length} de ${ST.length} lojas estão abaixo de ${m}%: ${esc(list(ab.map(s => s.n)))}.` : `As ${ST.length} lojas estão na meta de ${m}%.`, o);
}
// ---------- Uso ----------
// O robô conversa por estes canais. Um canal só aparece como ligado depois da primeira mensagem de verdade.
const CANAIS = [['tg', 'Telegram'], ['wa', 'WhatsApp']], canal = k => D.uso.canais?.[k], ligados = () => CANAIS.filter(([k]) => canal(k)?.on).map(x => x[1]);
const etq = (n, on = true) => `<span class="etq${on ? '' : ' off'}">${ico('uso')}${n}</span>`, etqs = () => `<span class="etqs">${ligados().map(n => etq(n)).join('')}</span>`;
function uso() {
  const u = D.uso, w = sum(u.dias.slice(7), x => x[1]), pw = sum(u.dias.slice(0, 7), x => x[1]), gm = D.pessoas.filter(p => p.r === 'g' && p.on), at = Object.values(u.lojas).filter(a => sum(a) > 0).length, t0 = u.temas[0];
  return topo(w ? `O Brain teve ${pl(w, 'uso', 'usos')} em 7 dias${pw ? `, ${w === pw ? 'igual aos' : `${br(Math.abs(w - pw))} ${w < pw ? 'a menos' : 'a mais'} que nos`} 7 dias anteriores` : ''}.` : 'Ninguém usou o Brain nos últimos 7 dias.', 'As conversas dos gerentes com o robô do Fogo Brain, no chat do celular. O texto das mensagens não aparece aqui.', `<b>Uso do Brain</b>${ligados().length ? etqs() : ''}`, gm.length ? '' : btn('tab', 'acessos', 'Liberar um gerente', 'go')) +
    (gm.length ? '' : `<div class="aviso"><p><b>O uso pelos gerentes ainda não começou.</b> Nenhum gerente de loja está liberado, então o que aparece aqui são os testes dos Managers.</p></div>`) +
    faixaK([{ n: 'Usos em 7 dias', v: br(w), s: pw ? `${sg(w - pw, 0, '')} que nos 7 dias anteriores` : 'nenhum nos 7 dias anteriores' }, { n: 'Pessoas', v: br(u.pessoas30), s: 'usaram em 30 dias' }, { n: 'Lojas com uso', v: `${at} de ${ST.length}`, s: 'pelo gerente, em 7 dias' }, { n: 'Tema mais usado', v: t0 ? t0[0] : 'Nenhum', s: t0 ? `${t0[1]} de ${u.total30} usos em 30 dias` : 'sem uso em 30 dias' }], 'txt') +
    `<section class="card"><div class="ch-h"><div><h2>Por onde o robô conversa</h2><p class="meta">Conta mensagens, fotos e botões, sem os testes automáticos.</p></div></div><ul class="cn0">${CANAIS.map(([k, n]) => { const c = canal(k); return `<li>${etq(n, !!c?.on)}${c?.on ? `${bdg('e', 'Ligado')}<p><b>${br(c.t30)}</b> ${c.t30 === 1 ? 'uso' : 'usos'} em 30 dias<span class="meta"> · ${br(c.d7)} nos últimos 7 dias · ${br(c.p30)} ${c.p30 === 1 ? 'pessoa' : 'pessoas'} em 30 dias</span></p>` : `${bdg('i', 'Em breve')}<p class="meta">Ainda não está ligado. Os números aparecem aqui depois da primeira conversa.</p>`}</li>` }).join('')}</ul><p class="meta nt">As perguntas feitas no botão Fogo Brain IA, dentro deste painel, não entram nestes números.</p></section>
 <div class="duo"><div class="col0"><section class="card"><div class="ch-h"><div><h2>Uso por dia</h2><p class="meta">Últimos 14 dias, no horário de Brasília</p></div></div>${w + pw ? graf('uso', 170, z => colunas(z, 170, u.dias.map(x => +x[0].slice(8)), u.dias.map(x => x[1]), { l: 22, r: 22, sel: 13, f: br, al: 'Uso por dia', tip: i => ({ h: dm(fromIso(u.dias[i][0])), r: [['Usos', br(u.dias[i][1])]] }) })) + '<p class="meta">Dia do mês, terminando hoje.</p>' : '<div class="nada0"><p>Nenhum uso nesses dias.</p></div>'}</section>
 <section class="card"><div class="ch-h"><div><h2>Uso por tema</h2><p class="meta">Últimos 30 dias, pelo assunto principal de cada mensagem</p></div></div>${u.temas.length ? barras(u.temas.map(x => ({ n: x[0], v: x[1], rot: br(x[1]), t: { h: x[0], r: [['Usos em 30 dias', br(x[1])]] } }))) : '<div class="nada0"><p>Nenhum uso nesses dias.</p></div>'}</section></div>
 <section class="card"><div class="ch-h"><div><h2>Uso por loja</h2><p class="meta">Cada ponto cheio é um dia com uso pelo gerente, nos últimos 7 dias</p></div></div><ul class="ul0">${ST.map(s => { const a = u.lojas[s.id] || [0, 0, 0, 0, 0, 0, 0], g = gm.some(p => p.s === s.id); return `<li><b>${esc(s.n)}</b>${g ? `<span class="days" role="img" aria-label="${a.filter(Boolean).length} de 7 dias com uso">${a.map(v => `<i class="dot ${v ? '' : 'o'}"></i>`).join('')}</span><b class="num">${br(sum(a))}</b>` : '<span class="meta">sem gerente liberado</span>'}</li>` }).join('')}</ul></section></div>`;
}
// ---------- Acessos ----------
function acessos() {
  const on = D.pessoas.filter(p => p.on), noG = ST.filter(s => !on.some(p => p.r === 'g' && p.s === s.id)), P = S.p, x = P.r === 'x';
  const M = [['Ver resultados', 'As 9 lojas', 'Só a dele'], ['Falar com o Brain', 'Sim', 'Sim'], ['Entrar neste painel', 'Por e-mail liberado', 'Não'], ['Registrar ações', 'Sim', 'Não'], ['Mudar regras do Brain', 'Sim, no chat', 'Não'], ['Liberar e suspender pessoas', 'Sim', 'Não'], ['Subir dados', 'Sim', 'Não'], ['Ler conversas dos outros', 'Não', 'Não']];
  return topo(`${on.length ? pl(on.length, 'número fala', 'números falam') : 'Nenhum número fala'} com o Brain. <span>${noG.length === ST.length ? 'Nenhuma loja tem gerente liberado ainda.' : noG.length ? `${pl(noG.length, 'loja está', 'lojas estão')} sem gerente liberado.` : `As ${ST.length} lojas têm gerente liberado.`}</span>`, `Quem não está na lista não recebe resposta.${noG.length && noG.length < 5 ? ` Falta gerente em ${esc(list(noG.map(s => s.n)))}.` : ''}`, '<b>Acessos</b>') +
    `<div class="duo ac0"><section class="card"><div class="ch-h"><h2>Pessoas no Brain</h2></div>${troca('pf', 'Filtrar pessoas', S.pf, [['todos', 'Todos'], ['g', 'Gerentes'], ['x', 'Managers'], ['off', 'Suspensos']])}<label for="ps">Buscar por nome, loja ou final do celular<input id="ps" type="search" autocomplete="off" value="${esc(S.q)}"></label><ul class="list" id="pp-list">${people()}</ul></section>
 <section class="card"><div class="ch-h"><div><h2>Liberar um número</h2><p class="meta">Vale na hora, no Brain de verdade. Nenhuma mensagem é enviada: a pessoa entra quando abrir o Brain e confirmar o próprio número.</p></div></div><form class="form" id="fp" novalidate><label for="pn">Nome<input id="pn" autocomplete="off" maxlength="60" value="${esc(P.n)}"></label><label for="pp">Celular com DDD<input id="pp" inputmode="tel" autocomplete="off" maxlength="20" placeholder="DDD e 9 dígitos" value="${esc(P.f)}"></label><div class="row2"><label for="pr">Nível<select id="pr"><option value="g">Gerente de loja</option><option value="x"${x ? ' selected' : ''}>Manager</option></select></label><label for="pl">Loja<select id="pl" ${x ? 'disabled' : ''}><option value="">Escolha a loja</option>${ST.map(s => `<option value="${esc(s.id)}"${P.s === s.id ? ' selected' : ''}>${esc(s.n)}</option>`).join('')}</select></label></div><label class="ck" for="pf"><input type="checkbox" id="pf" ${x || P.pl ? 'checked' : ''} ${x ? 'disabled' : ''}><span>Pode ver Net Sales, COGS, Labor e EBITDAR</span></label><p class="err" id="pe" role="alert"></p><button class="b go">Liberar número</button></form>
 <details class="mais pe" data-k="niv" ${S.abre.niv ? 'open' : ''}><summary>O que cada nível pode</summary><p class="meta">O financeiro do gerente de loja se liga e desliga por pessoa.</p><table class="nv0"><thead><tr><th scope="col">Pode</th><th scope="col">Manager</th><th scope="col">Gerente de loja</th></tr></thead><tbody>${M.map(m => `<tr><th scope="row">${m[0]}</th><td class="${m[1] !== 'Não' ? 'tpos' : ''}">${m[1]}</td><td class="${m[2] === 'Sim' ? 'tpos' : ''}">${m[2]}</td></tr>`).join('')}</tbody></table></details></section></div>
 <div class="g2"><section class="card"><div class="ch-h"><div><h2>Quem entra neste painel</h2><p class="meta">Só estes e-mails, com dois códigos a cada entrada. Para incluir ou tirar alguém, fale com a MUBB.</p></div></div><ul class="ul0">${D.painel.map(p => `<li><b>${esc(p.e)}</b><span class="meta">${p.u ? `último uso ${rel(p.u)}, ${hm(p.u)}` : 'ainda não entrou'}</span></li>`).join('')}</ul></section>
 <section class="card"><div class="ch-h"><div><h2>Registro</h2><p class="meta">Quem entrou, viu, subiu ou mudou, e quando. Ninguém edita nem apaga.</p></div></div><ul class="ul0 rg0">${D.registro.map(l => `<li><span><b>${esc(who(l.e))}</b> ${esc(l.x)}</span><span class="meta">${rel(l.t)}, ${hm(l.t)}</span></li>`).join('') || '<li>Nada registrado ainda.</li>'}</ul></section></div>`;
}
// ---------- Dados ----------
const FS = a => a.ok ? ['e', 'No Brain'] : a.sub ? ['o', 'Trocado por um envio mais novo'] : ['a', 'Recebido, ainda fora do Brain'];
function dados() {
  const st = D.fontes.filter(stale), f = src(S.src), L = [...D.fontes].sort((a, b) => stale(b) - stale(a));
  return topo(st.length ? `${pl(st.length, 'fonte está atrasada', 'fontes estão atrasadas')}: <span>${esc(list(st.map(s => s.n)))}.</span>` : 'As fontes estão em dia.', 'Nesta primeira fase, os arquivos entram por aqui, à mão.', '<b>Arquivos</b>') + fases() +
    `<div class="duo"><section class="card"><div class="ch-h"><div><h2>O que o Brain sabe hoje</h2><p class="meta">Primeiro, o que está atrasado</p></div></div><ul class="fo0">${L.map(s => { const l = stale(s), n = age(s); return `<li><div><p><b>${esc(s.n)}</b>${n === null ? '' : bdg(l ? 'a' : 'e', l ? 'Atrasado' : 'No prazo')}</p><p>${s.ate ? 'Até ' + dm(fromIso(s.ate)) : 'Data não informada'}${n === null ? '' : `, ${pl(n, 'dia', 'dias')} de idade`}</p><p class="meta">${esc(s.q)}. Alimenta ${esc(s.u)}.</p></div>${btn('sobe', s.id, 'Subir', '', `aria-label="Subir arquivo de ${esc(s.n)}"`)}</li>` }).join('')}</ul></section>
 <div class="col0"><section class="card" id="upz" tabindex="-1"><div class="ch-h"><h2>Subir arquivos</h2></div><div class="acts" role="group" aria-label="Tipo de arquivo">${D.fontes.map(s => btn('src', s.id, s.n, 'chp', `aria-pressed="${S.src === s.id}"`)).join('')}${btn('src', 'outro', 'Outro', 'chp', `aria-pressed="${S.src === 'outro'}"`)}</div>
 ${S.src ? `<button type="button" class="drop" id="drop" data-a="file"><b>Escolher arquivos${f ? ' de ' + esc(f.n) : ''}</b><span class="meta">ou arraste para cá. CSV, Excel, PDF, ZIP, JSON ou Parquet, até 50 MB cada</span></button><p class="meta">${f ? `Formato esperado: ${esc(f.f)}.` : 'Qualquer outro relatório que ajude o Brain.'}</p>` : '<div class="nada0"><p>Escolha primeiro o tipo do arquivo.</p></div>'}
 <ul class="list files" id="fila">${fila()}</ul><div class="aviso"><p><b>Subir não atualiza os números na hora.</b> O arquivo chega em uma área privada, a MUBB confere e carrega. Só então ele muda este painel e as respostas do Brain.</p></div><p class="meta">Não suba nome, e-mail nem telefone de clientes.</p></section>
 <section class="card"><div class="ch-h"><h2>Arquivos recebidos</h2></div>${D.arquivos.length ? `<ul class="ul0">${D.arquivos.map(a => { const s = FS(a); return `<li><b>${esc(a.n)}</b><span class="meta"><i class="dot ${s[0]}"></i>${s[1]} · ${dm(a.t)} · ${a.kb > 1023 ? br(a.kb / 1024, 1) + ' MB' : br(a.kb) + ' KB'}</span></li>` }).join('')}</ul>` : '<div class="nada0"><p>Nenhum arquivo ainda.</p></div>'}</section></div></div>`;
}
// ---------- Pessoas ----------
function people() {
  const k = S.q.toLowerCase(), ls = D.pessoas.filter(p => (S.pf === 'todos' || S.pf === p.r || S.pf === 'off' && !p.on) && (!k || (p.n + ' ' + (byId[p.s]?.n || '') + ' ' + p.f).toLowerCase().includes(k)));
  return ls.map(p => `<li${S.conf === p.id ? '' : ' class="split"'}><div><h3>${esc(p.n)}</h3><p>${ROLE[p.r]}${p.s ? ', ' + esc(byId[p.s]?.n) : ', vê as 9 lojas'}</p><p class="meta">Celular ${esc(p.f)} · <i class="dot ${!p.on ? 'o' : p.in ? 'e' : 'a'}" ></i>${!p.on ? 'Suspenso' : p.in ? 'Com acesso' : 'Liberado, ainda não entrou'} · ${p.pl ? 'vê o financeiro' : 'não vê o financeiro'}</p></div>
 ${S.conf === p.id ? `<div class="aviso"><p><b>Suspender ${esc(p.n)}?</b> O Brain para de responder a esse número na próxima mensagem. Dá para reativar depois.</p><div class="acts">${btn('on', p.id + '|0', 'Sim, suspender', 'no')}${btn('conf', '', 'Manter')}</div></div>` : `<div class="acts" style="margin-top:8px">${p.r === 'g' ? btn('pl', p.id + '|' + (p.pl ? 0 : 1), p.pl ? 'Esconder financeiro' : 'Mostrar financeiro') : ''}${p.on ? btn('conf', p.id, 'Suspender') : btn('on', p.id + '|1', 'Reativar')}</div>`}</li>`).join('') || '<li>Ninguém com esse filtro.</li>';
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
const IAC = matchMedia('(max-width:767px)'); IAC.addEventListener('change', () => { if (!S.fo) trava(!!S.abre.ia && IAC.matches); if (D) { if (S.fo?.t === 'num') S.fo = null; draw() } }); // no celular o assistente cobre a tela
function abreIA(q) { S.abre.ia = true; if (q) S.txt = q.length > 60 || /\?$/.test(q) ? q : `O que explica ${q}?`; fechaTudo(1); desenhaIA(); $(V.ia.on ? 'ia-q' : 'ia-x')?.focus() }
function desenhaIA() {
  const on = !!S.abre.ia && D; $('ia').hidden = !on; $('bt-ia').setAttribute('aria-expanded', !!on); document.body.classList.toggle('com-ia', !!on); if (!S.fo) trava(!!on && IAC.matches); if (!on) { $('ia').textContent = ''; return }
  const lig = V.ia.on, resta = Math.max(0, V.ia.dia - V.ia.usadas), o = (v, t, s) => `<option value="${esc(v)}"${s === v ? ' selected' : ''}>${esc(t)}</option>`;
  $('ia').innerHTML = `<div class="ia-h"><i class="sbl"></i><h2>${esc(D.marca)} IA</h2><button type="button" class="ico" data-a="iaX" id="ia-x" aria-label="Fechar">${ico('x')}</button></div>
 <div class="ia-c"><label for="ia-l"><span class="sr">Loja</span><select id="ia-l">${[...AGG, ...ST.map(s => s.id)].map(i => o(i, nomeLoja(i), F.loja)).join('')}</select></label><label for="ia-p"><span class="sr">Período</span><select id="ia-p">${RES().map(p => o(p, p, F.p)).join('')}</select></label><label for="ia-k"><span class="sr">Comparar com</span><select id="ia-k">${[['ambos', 'Budget e ' + (ANO() - 1)], ['orc', 'Budget'], ['ant', String(ANO() - 1)]].map(([k, t]) => o(k, t, F.cmp)).join('')}</select></label><span class="bdg info">${esc(VN[F.v] || 'Painel')}</span>${S.ctx ? `<span class="bdg info">${esc(S.ctx.slice(0, 60))}</span>` : ''}</div>
 <div class="ia-m" id="ia-m">${!lig ? `<div class="aviso"><p><b>As respostas ainda estão desligadas.</b> Elas ligam depois de uma aprovação. O resto do painel funciona sem IA.</p></div>` : ''}
 ${S.chat.length ? S.chat.map(respHtml).join('') : `<i class="sbl gde"></i><p class="lead">Pergunte sobre os números que você está vendo. Cada resposta traz os números usados, a fonte e as ressalvas. O Brain nunca age sozinho.</p><p class="ov">Sugestões</p><div class="ia-s">${sugs().map(q => btn('pergunta', q, q, 'chp', lig ? '' : 'disabled')).join('')}</div>`}
 ${S.pensa ? `<div class="ia-w" role="status"><i class="sbl pulsa"></i>${esc(S.pensa)}</div>` : ''}</div>
 <form id="fia" class="ia-f" novalidate><label for="ia-q" class="sr">Sua pergunta</label><textarea id="ia-q" rows="2" maxlength="400" placeholder="${lig ? 'Escreva a pergunta' : 'Respostas desligadas'}" ${lig && !S.pensa ? '' : 'disabled'}>${esc(S.txt)}</textarea><button class="b go" ${lig && !S.pensa ? '' : 'disabled'}>Perguntar</button><p class="meta">${lig ? `${pl(resta, 'pergunta', 'perguntas')} até o limite de 24 horas. ` : ''}Só fica registrado que houve uma pergunta, não o texto.</p></form>`;
  const m = $('ia-m'); m.scrollTop = m.scrollHeight;
}
function respHtml(c, i) {
  const a = c.a; if (!a) return `<article class="rp"><p class="rq">${esc(c.q)}</p><p class="tneg">${esc(c.e)}</p><div class="acts">${btn('pergunta', c.q, 'Tentar de novo')}</div></article>`;
  if (a.ev) TB['ia' + i] = { n: 'Resposta do Brain ' + (i + 1), e: nomeLoja(c.loja), c: a.ev.colunas, r: a.ev.linhas };
  return `<article class="rp"><p class="rq">${esc(c.q)}</p><p class="meta">${esc(nomeLoja(c.loja))} · ${esc(c.p)}</p><p class="rr">${esc(a.resposta)}</p>${a.ev ? tabHtml('ia' + i, 'Evidência') : ''}<p class="meta"><b>Fonte:</b> ${esc(a.fontes.map(f => FT[f]).filter(Boolean).join('; ') || 'nenhuma')}</p>
 ${a.acao ? `<div class="aviso"><p><b>Ação sugerida, rascunho</b></p><p>${esc(a.acao)}</p>${c.f ? `<p class="meta">${esc(c.f)}</p>` : `<div class="acts">${isLoja(real(c.loja)) ? btn('iaAp', i, 'Mandar tarefa', 'go2') : ''}${btn('iaAj', i, 'Ajustar')}${btn('iaDe', i, 'Descartar')}</div>`}</div>` : ''}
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
  const B = { cartoes: b => faixaK(b.itens.map(k => ({ n: k.rotulo, v: k.valor, s: esc(k.nota), b: cor[k.estado] ? bdg(cor[k.estado], ST_N[cor[k.estado]]) : '' })), 'txt'),
    barras: b => `<section class="card"><h2>${esc(b.titulo)}</h2>${graf('mais', 170, z => colunas(z, 170, b.itens.map(i => i.rotulo), b.itens.map(i => i.valor), { l: 26, r: 26, sel: b.itens.length - 1, f: v => b.itens.find(i => i.valor === v)?.texto.split(',').slice(0, 2).join(',') ?? '', al: b.titulo, tip: i => `${b.itens[i].rotulo}: ${b.itens[i].texto}` }))}</section>`,
    tabela: b => `<section class="card"><h2>${esc(b.titulo)}</h2><div class="scroll" tabindex="0" role="region" aria-label="${esc(b.titulo)}"><table><thead><tr>${b.colunas.map((c, i) => `<th scope="col"${i ? '' : ' class="name"'}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${b.linhas.map(l => `<tr>${l.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th scope="row" class="name">${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div></section>`,
    texto: b => `<section class="card">${b.titulo ? `<h2>${esc(b.titulo)}</h2>` : ''}<p class="${cor[b.estado] ? 'aviso' : 'lead'}">${esc(b.texto)}</p></section>` };
  const h = x.blocos.filter(b => Object.hasOwn(B, b.tipo)), g = h.filter(b => b.tipo === 'tabela'), resto = h.filter(b => b.tipo !== 'tabela'), fim = resto.findLastIndex(b => b.tipo === 'barras') + 1;
  return `${topo(esc(x.titulo), esc([x.aviso, x.atualizado && 'Atualizado em ' + x.atualizado + '.'].filter(Boolean).join(' ')), '', btn('exX', '', 'Voltar'))}` + [...resto.slice(0, fim), ...(g.length ? [{ grade: 1 }] : []), ...resto.slice(fim)].map(b => b.grade ? `<div class="g2">${g.map(B.tabela).join('')}</div>` : B[b.tipo](b)).join('');
}

// ---------- telas e toques ----------
const TABS = { visao, pl: plv, reservas, reputacao, equipe, acoes, uso, acessos, dados };
// Menu: primeiro o que se usa todo dia, depois a análise, depois a gestão do painel
const NAV = [['', [['visao', 'Início', 'Início'], ['acoes', 'Tarefas', 'Tarefas']]], ['Análise', [['pl', 'P&L e Margem', 'P&L'], ['reservas', 'Reservas, Funil e Marketing', 'Reservas'], ['reputacao', 'Reputação e iFood', 'Reputação'], ['equipe', 'Equipe e Operação', 'Equipe']]], ['Gestão', [['uso', 'Uso do Brain', 'Uso'], ['acessos', 'Acessos', 'Acessos'], ['dados', 'Arquivos', 'Arquivos']]]], GES = NAV.flatMap(g => g[1]), BAIXO = ['visao', 'acoes', 'pl', 'reputacao'];
function menuLado() {
  const n = D.acoes.filter(a => precisa(a) || late(a)).length, b = ([v, t, c]) => `<button type="button" data-a="tab" data-i="${v}" ${v === F.v && !S.tela ? 'aria-current="page"' : ''}>${ico(v)}<span class="nl">${t}${v === 'uso' ? `<small>Robô no ${esc(list(ligados()) || 'chat')}</small>` : ''}</span><span class="nc">${c}</span>${v === 'acoes' && n ? `<b class="bn">${n}<span class="sr"> pedem atenção</span></b>` : ''}</button>`;
  const fora = !BAIXO.includes(F.v) || S.tela;
  $('nav').innerHTML = `<div class="mk0" role="img" aria-label="${esc(D.marca)}"></div><div class="n4${S.abre.menu ? ' on' : ''}">${NAV.map(([t, l]) => `${t ? `<p class="ov">${t}</p>` : ''}${l.map(b).join('')}`).join('')}</div><div class="n5">${BAIXO.map(v => b(GES.find(g => g[0] === v))).join('')}<button type="button" data-a="menu" data-i="" id="bt-mais" aria-expanded="${!!S.abre.menu}" ${fora ? 'aria-current="true"' : ''}>${ico('menu')}<span class="nc">Mais</span></button></div>`;
}
function draw(top) {
  if (!D) return;
  const f = document.activeElement, k = f && f.dataset && f.dataset.a ? `[data-a="${f.dataset.a}"][data-i="${CSS.escape(f.dataset.i || '')}"]` : f && f.id && ($('main').contains(f) || $('filtros').contains(f)) ? '#' + CSS.escape(f.id) : '';
  const rol = [...document.querySelectorAll('#main .scroll')].map(e => e.scrollLeft);
  TB = {}; CH = {}; TT = []; $('tip').hidden = true; menuLado(); $('filtros').innerHTML = filtros(); $('filtros').hidden = !ACEITA[F.v];
  const ex = S.tela && S.ex.find(x => x.id === S.tela); if (ex) $('filtros').hidden = true;
  try { $('main').innerHTML = ex ? telaExtra(ex) : TABS[F.v]() } catch (e) { console.error(e); $('main').innerHTML = `<div class="card vz" role="alert"><h2>Esta tela não abriu</h2><p>Um dado veio diferente do esperado. As outras telas seguem funcionando.</p><div class="acts">${btn('denovo', '', 'Tentar novamente', 'go')}</div></div>` }
  pinta(); sombra(); $('tn').textContent = ex ? ex.titulo : GES.find(g => g[0] === F.v)?.[2] || ''; document.title = `${VN[F.v] || GES.find(g => g[0] === F.v)?.[1]} · ${D.marca}`; desenhaIA(); desenhaFolha(); $('veu').hidden = !(S.abre.menu || S.abre.f);
  if (top) { scrollTo(0, 0); $('main').focus({ preventScroll: true }) } else { document.querySelectorAll('#main .scroll').forEach((e, i) => { if (rol[i]) e.scrollLeft = rol[i] }); if (k) document.querySelector(k)?.focus({ preventScroll: true }) }
}
const sombra = () => document.querySelectorAll('.scroll').forEach(e => e.classList.toggle('mais-d', e.scrollWidth - e.clientWidth - e.scrollLeft > 4));
function fechaTudo(ia) { $('pop').hidden = $('tip').hidden = true; document.querySelectorAll('.mn[open]').forEach(d => { d.open = false }); if (S.abre.menu || S.abre.f) { S.abre.menu = S.abre.f = false; $('veu').hidden = true; if (D) { menuLado(); $('filtros').querySelector('.fbody')?.classList.remove('on') } } }
function route() { if (!D) return; S.tela = ''; const a = F; F = lerUrl(); S.conf = ''; if (a.loja !== F.loja || a.v !== F.v) S.op = F.v === 'pl' && S.op && a.v === 'pl' ? S.op : null; draw(a.v !== F.v || a.loja !== F.loja); if (F.v === 'pl' && F.linha !== null && a.linha !== F.linha) ($('x-desvio'))?.scrollIntoView({ block: 'nearest' }) }
const ACT = {
  tema: () => { const e = document.documentElement.dataset.theme !== 'dark'; try { localStorage.setItem(FUNDO, e ? 'escuro' : 'claro') } catch { } pintaTema(e) },
  out: () => sair('Você saiu.'), denovo: async () => { const f = !D; $('main').innerHTML = esqueleto(); try { await carregar(); if (f) return abrir(); draw(); toast('Dados atualizados.') } catch (e) { if (e.message !== 'fim') falhou(e.message) } },
  tab: i => { if (i === F.v && !S.tela && scrollY > 40) { fechaTudo(); return scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }) } S.tela = ''; vai({ v: i }) }, extra: i => { const x = S.ex[+i]; if (!x) return; fechaTudo(); S.abre.ia = false; S.tela = x.id; draw(1); extras() }, exX: () => { S.tela = ''; draw(1) }, ir: i => { if (['num', 'rec'].includes(S.fo?.t)) { S.fo = null; desenhaFolha() } vai(JSON.parse(i)) }, fecha: () => fechaTudo(), menu: () => { const v = !S.abre.menu; fechaTudo(); S.abre.menu = v; menuLado(); $('veu').hidden = !v }, abreF: () => { S.abre.f = !S.abre.f; $('veu').hidden = !S.abre.f; $('filtros').querySelector('.fbody').classList.toggle('on', S.abre.f);  },
  met: k => { S.met = k; if (IAC.matches) return abreFolha({ t: 'num' }); draw() }, vis: k => { S.vis = k; S.ord = ['ns', 1]; draw() }, aba: k => { S.aba = k; draw() }, vaiA: () => { const e = $('aten'); e.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); e.focus({ preventScroll: true }) },
  gu: g => muda({ g }), jnT: i => { S.abre['jn-' + i] = !S.abre['jn-' + i]; draw() }, sobe: i => { S.src = i; draw(); const e = $('upz'); e.scrollIntoView({ block: 'nearest' }); e.focus({ preventScroll: true }) },
  pf: k => { S.pf = k; draw() },
  conf: i => { S.conf = i; draw() },
  on: async i => { const [p, v] = i.split('|'); S.conf = ''; await gravar('painel_pessoa_muda', { id: p, campo: 'on', valor: v === '1' }, v === '1' ? 'Acesso reativado.' : 'Acesso suspenso.'); draw() },
  pl: async i => { const [p, v] = i.split('|'); await gravar('painel_pessoa_muda', { id: p, campo: 'pl', valor: v === '1' }, v === '1' ? 'Essa pessoa passa a ver o financeiro.' : 'Essa pessoa deixa de ver o financeiro.'); draw() },
  src: i => { S.src = i; draw() }, file: () => $('file').click(),
  adia: async i => { const [k, d] = i.split('|'); if (await gravar('painel_alerta', { chave: k, dias: +d }, +d ? `Escondido por ${d} dias, só para você.` : 'De volta à lista.')) draw() },
  hz: i => { S.hz = i; draw() }, ord: k => { S.ord = S.ord[2] && S.ord[0] === k ? [k, -S.ord[1], 1] : [k, k === 'st' || k === 'lo' ? -1 : 1, 1]; draw() },
  rf: v => muda({ cmp: v === '2' ? F.cmp === 'ant' ? 'ambos' : F.cmp : 'ant' }), un: v => muda({ d: v }), mg: v => muda({ mg: v }), pt: v => { S.abre.pt = v; draw() },
  tv: i => { S.abre['t-' + i] = !S.abre['t-' + i]; draw() }, cols: () => { S.cols = !S.cols; draw() },
  abre: i => { S.op.has(+i) ? S.op.delete(+i) : S.op.add(+i); draw() }, tudo: () => { S.op = new Set(V.pl.l.map((_, i) => i)); draw() }, nada: () => { S.op = new Set(); draw() },
  ifw: i => { S.abre.ifw = +i; S.abre.ift = false; draw() }, ift: () => { S.abre.ift = !S.abre.ift; draw() },
  info: (i, b) => { const t = notaDe(i), p = $('pop'); if (!t) return; if (!p.hidden && p.dataset.i === i) { p.hidden = true; return } p.dataset.i = i; p.innerHTML = `<div class="ch-h"><h3>${esc(t[0])}</h3><button type="button" class="ico" data-a="fecha" aria-label="Fechar">${ico('x')}</button></div><p>${esc(t[1])}</p>${t[2] ? `<p class="meta">${esc(t[2])}</p>` : ''}`; p.hidden = false; perto(p, (b.closest('.mn') || b).getBoundingClientRect(), 1); p.querySelector('button').focus({ preventScroll: true }); p._de = b },
  ia: q => { S.ctx = q || ''; if (S.abre.ia && !q) { S.abre.ia = false; desenhaIA(); pinta() } else abreIA(q) }, iaX: () => { S.abre.ia = false; desenhaIA(); $('bt-ia').focus() }, pergunta,
  iaAp: i => ACT.iaAj(i), iaAj: i => { const c = S.chat[+i], l = real(c.loja); abreFolha({ t: 'nova', s: isLoja(l) ? [l] : [], x: corta(c.a.acao), due: iso(today() + 7 * DAY) }) }, iaDe: i => { S.chat[+i].f = 'Descartada.'; desenhaIA() }, ...AT
};
function perto(p, r, fixo) { const w = p.offsetWidth, h = p.offsetHeight; p.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; p.style.top = (r.top - h - 8 > 60 && !fixo ? r.top - h - 8 : Math.min(innerHeight - h - 8, r.bottom + 8)) + 'px' }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'), m = e.target.closest('.mn'); document.querySelectorAll('.mn[open]').forEach(d => { if (d !== m || b) d.open = false });
  if (!$('pop').hidden && !e.target.closest('#pop') && !(b && b.dataset.a === 'info')) $('pop').hidden = true;
  if (!b && D) { const r = e.target.closest('[data-ir]'); if (r && !e.target.closest('button,a,summary,details,.scroll:not(:has([data-ir]))')) return ACT.ir(r.dataset.ir) }
  if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && Object.hasOwn(ACT, b.dataset.a) && (D || ['out', 'denovo'].includes(b.dataset.a))) ACT[b.dataset.a](b.dataset.i, b);
});
document.addEventListener('keydown', e => { if (e.key !== 'Escape') { if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'ia-q') { e.preventDefault(); $('fia').requestSubmit() } else if (e.key === 'Enter' && !e.shiftKey && ['tx', 'rx'].includes(e.target.id)) { e.preventDefault(); e.target.form.requestSubmit() } return } const p = $('pop'); if (!p.hidden) { p.hidden = true; p._de?.focus?.() } else if (S.fo) AT.folhaX(); else if (!$('tip').hidden) mostraDica(null); else if (S.abre.ia) ACT.iaX(); else fechaTudo() });
// No celular, puxar a folha ou o menu para baixo fecha, como nos aplicativos
let pux = null;
document.addEventListener('touchstart', e => { const c = e.target.closest?.('.fs>header,.n4.on'), f = c && (c.closest('.fs') || c); pux = f && IAC.matches && !f.scrollTop && !e.target.closest('.ico') ? { f, y: e.touches[0].clientY, d: 0 } : null }, { passive: true });
document.addEventListener('touchmove', e => { if (!pux) return; pux.d = Math.max(0, e.touches[0].clientY - pux.y); if (pux.d > 6) pux.f.style.transform = `translateY(${pux.d}px)` }, { passive: true });
for (const t of ['touchend', 'touchcancel']) document.addEventListener(t, () => { if (!pux) return; const { f, d } = pux; pux = null; f.style.transform = ''; if (d > 90) f.classList.contains('fs') ? AT.folhaX() : fechaTudo() });
// Tooltip: abre com o mouse (atraso curto), com o toque e com o teclado; fecha ao sair, ao tocar fora e com Esc
let abreT = 0, deT = null;
function mostraDica(a, pe) {
  if (!D) return; // na entrada não há explicação, e mexer na página durante o toque pode fechar o menu Colar do celular
  const t = $('tip'); clearTimeout(abreT); if (deT) deT.removeAttribute('aria-describedby'); deT = null; if (!a || !a.isConnected) { t.hidden = true; return }
  const o = a.dataset.tt !== undefined ? TT[+a.dataset.tt] : null; t.className = o ? 'rico' : ''; if (o) t.innerHTML = tipHtml(o); else t.textContent = a.dataset.t;
  t.hidden = false; t.classList.toggle('pe', !!pe); if (pe) t.style.left = t.style.top = ''; else perto(t, a.getBoundingClientRect()); a.setAttribute('aria-describedby', 'tip'); deT = a;
}
const alvoT = e => e.target.closest?.('[data-tt],[data-t]');
document.addEventListener('pointerover', e => {
  if (e.pointerType === 'touch') return; const a = alvoT(e); realca(e.target.closest?.('[data-lj]')?.dataset.lj); if (a && a === deT) return; clearTimeout(abreT); if (!a) return mostraDica(null);
  abreT = setTimeout(() => mostraDica(a), $('tip').hidden ? 150 : 40);
});
// No toque, passar o dedo nunca abre explicação. Um toque no ponto do gráfico abre, no pé da tela; número que já abre outra coisa só abre essa coisa.
let dedo = false; document.addEventListener('pointerdown', e => { dedo = e.pointerType === 'touch'; if (dedo && !e.target.closest('#tip')) mostraDica(null) }, true); document.addEventListener('keydown', () => { dedo = false }, true);
document.addEventListener('focusin', e => { if (!dedo) mostraDica(alvoT(e)) });
document.addEventListener('click', e => { if (!dedo || !D) return; const a = alvoT(e); if (!a || a.closest('[data-ir]') || a.closest('[data-a]:not([aria-disabled=true])') || a.closest('a,summary')) return; mostraDica(a, 1) });
document.addEventListener('focusout', () => mostraDica(null)); addEventListener('scroll', () => mostraDica(null), { passive: true }); document.addEventListener('scroll', e => { if (e.target.classList?.contains('scroll')) { sombra(); mostraDica(null) } }, true);
// A mesma loja acende em todos os gráficos da tela
let ljA = ''; function realca(id = '') { if (id === ljA) return; ljA = id; document.querySelectorAll('.hl').forEach(e => e.classList.remove('hl')); if (id) document.querySelectorAll(`[data-lj="${CSS.escape(id)}"]`).forEach(e => e.classList.add('hl')) }
// Uma parada de Tab por gráfico ou tabela; dentro, as setas andam ponto a ponto e Enter abre a loja ou a linha
const marcasDe = n => [...n.querySelectorAll('[data-tt]')];
function navega() { document.querySelectorAll('[data-nav]').forEach(n => marcasDe(n).forEach((e, i) => { e.tabIndex = i ? -1 : 0 })) }
document.addEventListener('keydown', e => {
  const t = e.target, n = t.dataset?.tt !== undefined && t.closest('[data-nav]'); if (!n || !D) return;
  if (e.key === 'Enter') { const r = t.closest('[data-ir]'); if (r && t.tagName !== 'BUTTON') { e.preventDefault(); ACT.ir(r.dataset.ir) } return }
  const c = +n.dataset.nav || 1, l = marcasDe(n), i = l.indexOf(t), k = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: c, ArrowUp: -c }[e.key], j = e.key === 'Home' ? 0 : e.key === 'End' ? l.length - 1 : k ? i + k : -1;
  if (k || e.key === 'Home' || e.key === 'End') { e.preventDefault(); if (l[j]) { l.forEach(x => { x.tabIndex = -1 }); l[j].tabIndex = 0; l[j].focus() } }
});
document.addEventListener('toggle', e => { const k = e.target.dataset?.k; if (k) S.abre[k] = e.target.open }, true);
document.addEventListener('input', e => { const t = e.target; if (!D) return; if (t.id === 'tx') { S.fr = t.value; $('tl').innerHTML = lido(S.fr) } else if (t.id === 'fx') { S.fo.x = t.value; $('fe').textContent = '' } else if (t.id === 'rx') S.fo.r = t.value; else if (t.id === 'ps') { S.q = t.value; $('pp-list').innerHTML = people() } else if (t.id === 'pn') S.p.n = t.value; else if (t.id === 'pp') S.p.f = t.value; else if (t.id === 'ia-q') S.txt = t.value });
document.addEventListener('focusin', e => { const a = e.target.closest?.('.abas'); if (a) { const r = e.target.getBoundingClientRect(), q = a.getBoundingClientRect(); if (r.right > q.right || r.left < q.left) a.scrollLeft += r.left - q.left - 24 } }); // a aba com foco fica à vista
document.addEventListener('change', e => {
  const t = e.target; if (!D) return;
  if (t.id === 'file') { subir(t.files); t.value = '' }
  else if (t.id === 'f-loja' || t.id === 'ia-l') muda({ loja: t.value }); else if (t.id === 'ia-p') muda({ p: t.value });
  else if (t.id === 'f-per' || t.id === 'r-per') muda({ [ACEITA[F.v][0]]: ACEITA[F.v][0] === 'w' ? +t.value : t.value }); else if (t.id === 'f-cmp' || t.id === 'ia-k') muda({ cmp: t.value }); else if (t.id === 'f-un') muda({ un: t.value });
  else if (t.dataset.cm) { S.cm[t.dataset.cm] = t.value; draw(); foca(`[data-cm="${t.dataset.cm}"]`) } else if (t.dataset.cl) { S.cl[t.dataset.cl] = +t.value; draw(); foca(`[data-cl="${t.dataset.cl}"]`) }
  else if (t.dataset.dt) { if (t.value && t.value >= iso(today())) AT[t.dataset.dt](t.dataset.pre + t.value) }
  else if (t.dataset.t0) { S.off = t.checked ? S.off.filter(x => x !== t.dataset.t0) : [...S.off, t.dataset.t0]; S.abre.calc = true; draw() }
  else if (t.id === 'pl') S.p.s = t.value; else if (t.id === 'pf') S.p.pl = t.checked; else if (t.id === 'pr') { S.p.r = t.value; draw() }
});
// Filtro mudado não fecha a folha de filtros do celular
function muda(x) { const h = url({ ...F, ...x }), ab = S.abre.f; if (location.hash === h) return; history.pushState(null, '', h); const a = F; F = lerUrl(); if (a.loja !== F.loja) S.op = null; S.abre.f = ab; draw() }
document.addEventListener('submit', async e => {
  if (!D) return; e.preventDefault();
  if (e.target.id === 'ft') { const r = entende(S.fr); if (!r.s.length && !r.x) return void $('tx').focus(); abreFolha({ t: 'nova', s: r.s, x: corta(r.x), due: r.due || iso(today() + 3 * DAY), tds: !r.s.length }) }
  else if (e.target.id === 'fr0') { const x = (S.fo.r || '').trim(), id = S.fo.id; if (x) { S.fo.r = ''; if (!await muT(id, 'responder', x, 'Resposta mandada ao gerente.')) S.fo && (S.fo.r = x) } }
  else if (e.target.id === 'fp') { const p = S.p; if (await gravar('painel_pessoa_nova', { nome: p.n, fone: p.f, nivel: p.r, loja: p.r === 'g' ? p.s || null : null, financeiro: p.r === 'x' || p.pl }, `${p.n.trim()} já pode falar com o Brain.`, 'pe')) { S.p = vazio().p; draw() } }
  else if (e.target.id === 'fia') pergunta($('ia-q').value);
});
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(t => document.addEventListener(t, e => { const z = $('drop'); e.preventDefault(); if (!z) return; z.classList.toggle('over', (t === 'dragenter' || t === 'dragover') && z.contains(e.target)); if (t === 'drop' && z.contains(e.target)) subir(e.dataTransfer.files) }));
let rz = 0, lw = innerWidth; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (D && innerWidth !== lw) { lw = innerWidth; draw() } }, 120) });
addEventListener('hashchange', route); addEventListener('popstate', () => { if (D && url(F) !== location.hash) route() });
// Chegou resposta do gerente: relê e redesenha sem fechar o que está aberto
abrir();
})();
