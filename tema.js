// Fundo claro ou escuro, a mesma escolha do painel de gestão. Fica guardada só neste aparelho.
(() => {
  const K = "painel-fundo", R = document.documentElement, escuro = () => R.dataset.theme === "dark";
  const SOL = '<circle cx="10" cy="10" r="3.3"/><path d="M10 2.500v2M10 15.500v2M2.500 10h2M15.500 10h2M4.700 4.700l1.400 1.400M13.900 13.900l1.400 1.400M15.300 4.700l-1.400 1.400M6.100 13.900l-1.400 1.400"/>', LUA = '<path d="M16 11.500A6.500 6.500 0 0 1 8.500 4a6.500 6.500 0 1 0 7.500 7.500z"/>';
  function pinta(e) {
    if (e) R.dataset.theme = "dark"; else delete R.dataset.theme;
    document.querySelector("meta[name=theme-color]")?.setAttribute("content", e ? "#161311" : "#ffffff");
    const b = document.getElementById("bt-tema"); if (!b) return;
    const n = "Mudar para fundo " + (e ? "claro" : "escuro"); b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${e ? SOL : LUA}</svg>`; b.setAttribute("aria-label", n); b.title = n;
  }
  let guardado = ""; try { guardado = localStorage.getItem(K) } catch { }
  pinta(guardado === "escuro");
  document.addEventListener("DOMContentLoaded", () => pinta(escuro()));
  document.addEventListener("click", e => {
    if (!e.target.closest?.("#bt-tema")) return;
    const n = !escuro(); try { localStorage.setItem(K, n ? "escuro" : "claro") } catch { }
    pinta(n); document.dispatchEvent(new Event("tema"));
  });
})();
