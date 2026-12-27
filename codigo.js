// Campos de código da entrada: aceita digitar, colar e o preenchimento do celular. O código não sai da página nem fica guardado.
(() => {
  "use strict";
  const CAMPO = "input[data-cod]", max = c => +c.dataset.cod || 10, toque = () => matchMedia("(pointer:coarse)").matches;
  // Acha o código no texto copiado, mesmo com espaço, traço, quebra de linha ou a frase do e-mail junto.
  const acha = (t, m) => {
    t = String(t || ""); const so = t.replace(/[^0-9A-Za-zÀ-ÿ]/g, "");
    if (/^\d+$/.test(so) && so.length <= m) return so;
    const n = (t.match(/\d+/g) || []).find(x => x.length >= 6 && x.length <= m); if (n) return n;
    return ((t.match(/\d{3}[ \u00a0-]\d{3}(?!\d)/) || [""])[0]).replace(/\D/g, "");
  };
  const poe = (c, v) => { c.value = v; c.dispatchEvent(new Event("input", { bubbles: true })); };
  document.addEventListener("paste", e => {
    const c = e.target.closest?.(CAMPO), v = c && acha(e.clipboardData?.getData("text"), max(c));
    if (v && v.length >= 6) { e.preventDefault(); poe(c, v); }
  }, true);
  document.addEventListener("input", e => {
    const c = e.target.closest?.(CAMPO); if (!c || e.isComposing) return;
    const v = c.value; if (/\D/.test(v) || v.length > max(c)) c.value = acha(v, max(c)) || v.replace(/\D/g, "").slice(0, max(c));
  }, true);
  document.addEventListener("click", async e => {
    const b = e.target.closest?.("[data-colar]"); if (!b) return;
    const c = document.getElementById(b.dataset.colar), diz = t => { b.textContent = t; clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = "Colar código"; }, 4000); };
    let v = ""; try { v = acha(await navigator.clipboard.readText(), max(c)); } catch { return diz("Toque no campo e cole por lá"); }
    if (v.length < 6) return diz("Não achei um código copiado");
    diz("Código colado"); poe(c, v);
  });
  // No celular, o campo que ganha foco sozinho depois da espera da rede pode ficar sem ligação com o teclado: ali quem toca é a pessoa.
  window.FOCA_CODIGO = c => { if (toque()) document.activeElement?.blur?.(); else c.focus(); };
  document.addEventListener("visibilitychange", () => { const a = document.activeElement; if (document.hidden && toque() && a?.matches?.(CAMPO)) a.blur(); });
})();
