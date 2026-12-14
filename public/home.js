/* bycarlo.es — home
   1. Mapa del inicio: coloca los servicios, traza las líneas hacia la foto y les da un poco de profundidad.
   2. AiCarlo: abre el panel del chat al escribir o al pulsar «Hablar con AiCarlo», y lo cierra con la X o Escape. */

(() => {
  "use strict";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ===== 1. Mapa del inicio ===== */
  const map = document.getElementById("h-map");
  if (map) {
    const svg = map.querySelector(".h-lines");
    const photo = map.querySelector(".h-photo");
    const nodes = Array.from(map.querySelectorAll(".h-node"));
    const NS = "http://www.w3.org/2000/svg";

    // Llegan después de la foto, en sentido horario, con intervalos que se van acortando (no de metrónomo)
    const DELAYS = [420, 520, 600, 665, 720, 765];

    nodes.forEach((node, i) => {
      const x = Number(node.dataset.x);
      const y = Number(node.dataset.y);
      node.style.left = x + "%";
      node.style.top = y + "%";
      const line = document.createElementNS(NS, "line");
      line.setAttribute("x1", 50); line.setAttribute("y1", 50);
      line.setAttribute("x2", x); line.setAttribute("y2", y);
      svg.appendChild(line);
      const d = (DELAYS[i] ?? 800) + "ms";
      line.style.setProperty("--d", d);
      node.style.setProperty("--d", d);
      node.addEventListener("pointerenter", () => line.classList.add("hot"));
      node.addEventListener("pointerleave", () => line.classList.remove("hot"));
    });

    // En pantallas estrechas, que ninguna etiqueta se salga por los lados
    const fit = () => {
      const m = map.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      nodes.forEach((node) => {
        const half = node.offsetWidth / 2;
        const cx = m.left + (Number(node.dataset.x) / 100) * m.width;
        const min = 4 + half;
        const max = vw - 4 - half;
        node.style.marginLeft = (cx < min ? min - cx : cx > max ? max - cx : 0) + "px";
      });
    };
    fit();
    window.addEventListener("resize", fit);

    // Profundidad: la foto se inclina hacia el ratón con un muelle, no pegada a él
    if (!reduce && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      const MAX = 6;                 // grados
      const STIFFNESS = 0.08, DAMPING = 0.78;
      let tx = 0, ty = 0, x = 0, y = 0, vx = 0, vy = 0, raf = 0;

      const step = () => {
        vx = (vx + (tx - x) * STIFFNESS) * DAMPING;
        vy = (vy + (ty - y) * STIFFNESS) * DAMPING;
        x += vx; y += vy;
        photo.style.setProperty("--ry", x.toFixed(3) + "deg");
        photo.style.setProperty("--rx", y.toFixed(3) + "deg");
        const still = Math.abs(tx - x) < 0.01 && Math.abs(ty - y) < 0.01 && Math.abs(vx) < 0.01 && Math.abs(vy) < 0.01;
        raf = still ? 0 : requestAnimationFrame(step);
      };
      const kick = () => { if (!raf) raf = requestAnimationFrame(step); };

      map.addEventListener("pointermove", (e) => {
        const r = map.getBoundingClientRect();
        tx = ((e.clientX - r.left) / r.width - 0.5) * 2 * MAX;
        ty = -((e.clientY - r.top) / r.height - 0.5) * 2 * MAX;
        kick();
      });
      map.addEventListener("pointerleave", () => { tx = 0; ty = 0; kick(); });
    }
  }

  /* ===== 2. AiCarlo: barra flotante ===== */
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
