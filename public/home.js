/* bycarlo.es — home
   1. Presentación: el párrafo grande se enciende palabra a palabra con el scroll.
   2. Cabecera: toma fondo al bajar.
   3. AiCarlo: abre el panel del chat al escribir o al pulsar «Hablar con AiCarlo», y lo cierra con la X, Escape o un clic fuera. */

(() => {
  "use strict";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ===== 1. Presentación ===== */
  const reveal = document.querySelector("[data-reveal]");
  if (reveal && !reduce) {
    const words = reveal.textContent.trim().split(/\s+/);
    reveal.textContent = "";
    const spans = words.map((w, i) => {
      const s = document.createElement("span");
      s.className = "w";
      s.textContent = w;
      reveal.appendChild(s);
      if (i < words.length - 1) reveal.appendChild(document.createTextNode(" "));
      return s;
    });

    // Se enciende entre que el párrafo entra por abajo y llega al tercio superior
    let lit = -1, ticking = false;
    const update = () => {
      ticking = false;
      const r = reveal.getBoundingClientRect();
      const vh = window.innerHeight;
      const start = vh * 0.85, end = vh * 0.3;
      const p = Math.min(1, Math.max(0, (start - r.top) / (start - end + r.height * 0.5)));
      const n = Math.round(p * spans.length);
      if (n === lit) return;
      spans.forEach((s, i) => s.classList.toggle("on", i < n));
      lit = n;
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
  }

  /* ===== 2. Cabecera: toma fondo al bajar ===== */
  const header = document.querySelector(".h-header");
  if (header) {
    const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ===== 3. AiCarlo: barra flotante ===== */
  const bar = document.getElementById("chat");
  const panel = document.getElementById("aicarlo-panel");
  if (bar && panel) {
    const input = document.getElementById("msg");
    const setOpen = (open) => {
      panel.classList.toggle("is-open", open);
      input.setAttribute("aria-expanded", String(open));
    };
    input.setAttribute("aria-controls", "aicarlo-panel");
    setOpen(false);

    // Abre al entrar en la barra y también al pulsarla otra vez si ya tenía el foco (por ejemplo, tras Escape)
    input.addEventListener("focus", () => setOpen(true));
    input.addEventListener("pointerdown", () => setOpen(true));
    input.addEventListener("input", () => setOpen(true));
    bar.querySelector(".composer").addEventListener("submit", () => setOpen(true), true);
    bar.querySelector(".aicarlo-close").addEventListener("click", () => setOpen(false));

    // Escape es teclado: se cierra al instante, sin animación
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !panel.classList.contains("is-open")) return;
      panel.style.transition = "none";
      setOpen(false);
      requestAnimationFrame(() => { panel.style.transition = ""; });
    });

    // Clic fuera de la barra: se cierra
    document.addEventListener("pointerdown", (e) => {
      if (!bar.contains(e.target) && !e.target.closest("[data-aicarlo-open], dialog")) setOpen(false);
    });
    document.querySelectorAll("[data-aicarlo-open]").forEach((b) => b.addEventListener("click", () => { setOpen(true); input.focus(); }));
  }
})();
