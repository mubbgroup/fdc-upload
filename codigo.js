// Campos de código da entrada: aceita digitar, colar e o preenchimento do celular. O código não sai da página nem fica guardado.
(() => {
  "use strict";
  const CAMPO = "input[data-cod]", max = c => +c.dataset.cod || 10, toque = () => matchMedia("(pointer:coarse)").matches;
  // Acha o código no texto copiado, mesmo com espaço, traço, quebra de linha ou a frase do e-mail junto.
  const acha = (t, m) => {
    t = String(t || ""); const so = t.replace(/[^0-9A-Za-zÀ-ÿ]/g, "");
    if (/^\d+$/.test(so) && so.length <= m) return so;
    const n = (t.match(/\d+/g) || []).find(x => x.length >= 6 && x.length <= m); if (n) return n;
    return ((t.match(/(?:^|\D)(\d{3}[^0-9A-Za-zÀ-ÿ]{1,3}\d{3})(?!\d)/) || ["", ""])[1]).replace(/\D/g, "");
  };
  // O recado tem lugar fixo na tela quando a página já traz um, para nada andar durante o toque. Fica até a pessoa mexer no campo.
  let usado = ""; window.CODIGO_USADO = t => { usado = t; }; // o código do e-mail já gasto, só para reconhecer se ele for colado de novo
  const diz = (c, t) => {
    let p = c.form.querySelector("[data-aviso]"); const n = t || p?.dataset.dica || "";
    if (!p) { if (!t) return; p = document.createElement("p"); p.dataset.aviso = ""; p.setAttribute("role", "alert"); (c.closest("label") || c).after(p); }
    if (p.textContent === n) return;
    p.textContent = n; p.hidden = !n; p.classList.toggle("err", !!t); p.classList.toggle("meta", !t);
  };
  const seis = c => max(c) === 6, falta = c => c.id === "acode" || c.id === "ccode" ? "O que você copiou não é um código de 6 números. Copie o código no aplicativo e cole de novo, ou digite aqui." : "Não achei um código no que você copiou. Copie só os números e cole de novo, ou digite aqui.";
  const poe = (c, v) => { c.value = v; c.dispatchEvent(new Event("input", { bubbles: true })); };
  const cola = (c, t) => {
    if (seis(c) && usado && acha(t, 10) === usado) return diz(c, "Este é o código do e-mail, que já foi usado. Copie o código no aplicativo e cole aqui."), false;
    const v = acha(t, max(c)); if (v.length < 6) return diz(c, falta(c)), false;
    poe(c, v); return true;
  };
  document.addEventListener("paste", e => {
    const c = e.target.closest?.(CAMPO); if (!c) return; const t = e.clipboardData?.getData("text"); if (!t) return; // sem texto à mostra, vale a colagem normal
    e.preventDefault(); cola(c, t);
  }, true);
  document.addEventListener("input", e => {
    const c = e.target.closest?.(CAMPO); if (!c || e.isComposing) return; diz(c, "");
    const v = c.value; if (/\D/.test(v) || v.length > max(c)) c.value = acha(v, max(c)) || v.replace(/\D/g, "").slice(0, max(c));
  }, true);
  document.addEventListener("click", async e => {
    const b = e.target.closest?.("[data-colar]"); if (!b) return;
    const c = document.getElementById(b.dataset.colar); // a leitura vem antes de qualquer mudança na tela: o iPhone só mostra o balão no próprio toque
    let t; try { t = await navigator.clipboard.readText(); } catch { return diz(c, "O balão Colar não abriu ou fechou. Toque de novo em Colar código, ou digite os números."); }
    cola(c, t);
  });
  // No celular, o campo que ganha foco sozinho depois da espera da rede pode ficar sem ligação com o teclado: ali quem toca é a pessoa.
  window.FOCA_CODIGO = c => { if (toque()) document.activeElement?.blur?.(); else c.focus(); };
  // O código do aplicativo guarda o foco na ida e na volta, para o menu Colar abrir no primeiro toque.
  document.addEventListener("visibilitychange", () => { const a = document.activeElement; if (document.hidden && toque() && a?.id === "code") a.blur(); });
})();
