// Página de envio. Este arquivo é público: nunca coloque aqui senha, chave secreta, nome, e-mail ou número.
(() => {
"use strict";
// Dentro da página de outro site, o envio não abre.
if (window.top !== window.self) { document.body.textContent = ""; return; }

// ===== Configuração (valores públicos) =====
const SUPABASE_URL = "https://rdlwlixpeblzgncelgbt.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_bluJWZgQQs9kngHpHAwMdg_9AQYdZFq";
const BUCKET = "fdc-uploads";
const MAX_BYTES = 50 * 1024 * 1024;
// ===========================================

const TYPES = {
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  pdf: "application/pdf",
  zip: "application/zip",
  json: "application/json",
  parquet: "application/vnd.apache.parquet",
};

// Erro vindo de link antigo/expirado (ex.: #error=access_denied&error_code=otp_expired)
const URL_ERROR = (() => {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, "") + "&" + window.location.search.replace(/^\?/, ""));
  const err = params.get("error"), code = params.get("error_code");
  if (!err && !code) return null;
  return code || err;
})();

// A sessão fica só nesta aba e some quando ela fecha.
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { storage: sessionStorage, storageKey: "envio-sessao", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

// Até dez/2026 a sessão ficava guardada no navegador, sem prazo. Se ainda houver uma, encerra no servidor e apaga.
async function encerraSessaoAntiga() {
  const chave = "sb-rdlwlixpeblzgncelgbt-auth-token";
  try {
    if (!localStorage.getItem(chave)) return;
    const antigo = supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { storage: localStorage, storageKey: chave, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
    });
    await antigo.auth.signOut({ scope: "local" });
  } catch { /* sem rede: a cópia deste navegador sai de qualquer jeito */ }
  try { localStorage.removeItem(chave); } catch { }
}
encerraSessaoAntiga();

const $ = (id) => document.getElementById(id);
const show = (id) => ["login", "app", "denied"].forEach(s => $(s).classList.toggle("hidden", s !== id));
let user = null;

function setMsg(el, text, kind) { el.textContent = text; el.className = "msg " + (kind || ""); }

function safeName(name) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
             .replace(/[^A-Za-z0-9._-]+/g, "_").replace(/_+/g, "_").slice(0, 150);
}
function stamp() {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
function fmtSize(b) { return b > 1048576 ? (b/1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(b/1024)) + " KB"; }

async function render(session) {
  user = session?.user || null;
  if (!user) { show("login"); return; }
  // Confere se o e-mail está na allowlist (RLS só devolve a própria linha).
  const { data, error } = await sb.from("upload_allowlist").select("email").maybeSingle();
  if (error || !data) { show("denied"); return; }
  $("who").textContent = user.email;
  show("app");
  listFiles();
}

// ===== Login por código (OTP) =====
// Links mágicos são "consumidos" por scanners de e-mail corporativo (ex.: Microsoft 365),
// então o login usa o código digitado. Links antigos ainda funcionam (detectSessionInUrl).
let pendingEmail = "";

function showEmailStep() {
  $("codeForm").classList.add("hidden");
  $("emailForm").classList.remove("hidden");
  $("code").value = "";
}
function showCodeStep(email) {
  $("sentTo").textContent = email;
  $("emailForm").classList.add("hidden");
  $("codeForm").classList.remove("hidden");
  FOCA_CODIGO($("code"));
}

function friendlySendError(error) {
  const msg = (error && (error.message || "")).toLowerCase();
  const code = (error && error.code) || "";
  const status = error && error.status;
  if (status === 429 || code.includes("rate_limit") || msg.includes("rate limit") || msg.includes("security purposes"))
    return "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";
  if (status === 403 || status === 422 || msg.includes("não autorizado") || msg.includes("not allowed") || msg.includes("signups not allowed") || code.includes("hook"))
    return "Este e-mail não está autorizado. Confira se digitou o e-mail certo ou fale com o responsável pelo projeto.";
  if (msg.includes("invalid") && msg.includes("email"))
    return "E-mail inválido. Confira e tente de novo.";
  return "Não foi possível enviar o código agora. Tente de novo em alguns minutos.";
}

async function sendCode(email) {
  $("sendBtn").disabled = true; $("resend").disabled = true;
  setMsg($("loginMsg"), "Enviando código…");
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      // inofensivo: se o e-mail ainda tiver link, ele volta para esta página
      emailRedirectTo: window.location.origin + window.location.pathname,
    },
  });
  $("sendBtn").disabled = false; $("resend").disabled = false;
  if (error) { console.warn(error); setMsg($("loginMsg"), friendlySendError(error), "err"); return false; }
  pendingEmail = email;
  showCodeStep(email);
  setMsg($("loginMsg"), "Código enviado! Confira sua caixa de entrada (e o spam).", "ok");
  return true;
}

$("emailForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("email").value.trim().toLowerCase();
  if (email) await sendCode(email);
});

$("codeForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const token = $("code").value.replace(/\D/g, "");
  if (token.length < 6 || token.length > 10) {
    setMsg($("loginMsg"), "Digite o código de 6 dígitos que chegou no e-mail.", "err"); return;
  }
  $("verifyBtn").disabled = true;
  setMsg($("loginMsg"), "Verificando…");
  const { data, error } = await sb.auth.verifyOtp({ email: pendingEmail, token, type: "email" });
  $("verifyBtn").disabled = false;
  if (error) {
    console.warn(error);
    const st = error.status;
    setMsg($("loginMsg"), st === 429
      ? "Muitas tentativas. Aguarde alguns minutos e tente de novo."
      : "Código inválido ou expirado. Confira os números ou clique em “Reenviar código”.", "err");
    return;
  }
  setMsg($("loginMsg"), "");
  render(data.session);
});

$("code").addEventListener("input", () => { $("code").value = $("code").value.replace(/\D/g, "").slice(0, 10); });
$("resend").onclick = () => { if (pendingEmail) sendCode(pendingEmail); };
$("changeEmail").onclick = () => { pendingEmail = ""; setMsg($("loginMsg"), ""); showEmailStep(); $("email").focus(); };

async function logout() { await sb.auth.signOut(); showEmailStep(); setMsg($("loginMsg"), ""); show("login"); }
$("logout").onclick = logout; $("logout2").onclick = logout;

// Drag and drop
const drop = $("drop"), input = $("file");
drop.addEventListener("click", () => input.click());
drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", (e) => uploadAll(e.dataTransfer.files));
input.addEventListener("change", () => { uploadAll(input.files); input.value = ""; });

function queueItem(name) {
  const li = document.createElement("li");
  const n = document.createElement("span"); n.textContent = name;
  const st = document.createElement("span"); st.className = "st"; st.textContent = "na fila";
  li.append(n, st); $("queue").prepend(li);
  return { li, st };
}

async function uploadAll(fileList) {
  if (!user) return;
  for (const f of Array.from(fileList)) {
    const item = queueItem(f.name);
    const ext = (f.name.split(".").pop() || "").toLowerCase();
    if (!TYPES[ext]) { item.li.className = "err"; item.st.textContent = "tipo não aceito"; continue; }
    if (f.size > MAX_BYTES) { item.li.className = "err"; item.st.textContent = "acima de 50 MB (zipar ou dividir)"; continue; }
    item.st.textContent = "enviando… " + fmtSize(f.size);
    const path = `${user.id}/${stamp()}_${safeName(f.name)}`;
    const { error } = await sb.storage.from(BUCKET).upload(path, f, { contentType: TYPES[ext], upsert: false });
    if (error) { item.li.className = "err"; item.st.textContent = "erro: " + (error.message || "falha no envio"); console.warn(error); }
    else { item.li.className = "ok"; item.st.textContent = "enviado ✓"; }
  }
  listFiles();
}

async function listFiles() {
  const ul = $("files"); ul.textContent = "";
  const { data, error } = await sb.rpc("envio_lista"); // só nomes, tamanhos e datas: a página não lê arquivo
  if (error) { const li = document.createElement("li"); li.textContent = "Não foi possível listar os arquivos."; ul.append(li); return; }
  const files = data || [];
  if (!files.length) { const li = document.createElement("li"); li.textContent = "Nenhum arquivo enviado ainda."; ul.append(li); return; }
  for (const o of files) {
    const li = document.createElement("li");
    const n = document.createElement("span"); n.textContent = o.name;
    const s = document.createElement("span"); s.className = "st";
    s.textContent = fmtSize((o.kb || 0) * 1024) + " · " + new Date(o.em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
    li.append(n, s); ul.append(li);
  }
}
$("refresh").onclick = listFiles;

if (URL_ERROR) {
  setMsg($("loginMsg"), URL_ERROR === "otp_expired"
    ? "Esse link de acesso expirou ou já foi usado (alguns e-mails corporativos abrem o link antes de você). Sem problema: digite seu e-mail abaixo para receber um código."
    : "Não foi possível entrar pelo link. Digite seu e-mail abaixo para receber um código de acesso.", "err");
  history.replaceState(null, "", window.location.pathname);
}

sb.auth.onAuthStateChange((_event, session) => { setTimeout(() => render(session), 0); });
sb.auth.getSession().then(({ data }) => render(data.session));
})();
