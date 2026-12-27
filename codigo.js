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
  // O recado fica embaixo do campo até a pessoa mexer nele. Diz o que houve e o que fazer.
  let usado = ""; window.CODIGO_USADO = t => { usado = t; }; // o código do e-mail já gasto, só para reconhecer se ele for colado de novo
  const diz = (c, t) => { const l = c.closest("label") || c; let p = l.nextElementSibling; if (!p?.matches("[data-aviso]")) { if (!t) return; p = document.createElement("p"); p.className = "err"; p.dataset.aviso = ""; p.setAttribute("role", "alert"); l.after(p); } p.textContent = t; p.hidden = !t; };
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
    const c = document.getElementById(b.dataset.colar); diz(c, "");
    let t; try { t = await navigator.clipboard.readText(); } catch { return diz(c, "O celular não liberou a colagem. Toque no campo, segure e escolha Colar, ou digite os números."); }
    cola(c, t);
  });
  // No celular, o campo que ganha foco sozinho depois da espera da rede pode ficar sem ligação com o teclado: ali quem toca é a pessoa.
  window.FOCA_CODIGO = c => { if (toque()) document.activeElement?.blur?.(); else c.focus(); };
  document.addEventListener("visibilitychange", () => { const a = document.activeElement; if (document.hidden && toque() && a?.matches?.(CAMPO)) a.blur(); });
})();
