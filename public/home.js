/* bycarlo.es — home
   1. Mapa del inicio: coloca los servicios, dibuja las líneas hacia la foto y les da un poco de profundidad.
   2. AiCarlo: abre el panel del chat al escribir o al pulsar una sugerencia, y lo cierra con la X o Escape. */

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

    const lines = nodes.map((node) => {
      const x = Number(node.dataset.x);
      const y = Number(node.dataset.y);
      node.style.left = x + "%";
      node.style.top = y + "%";
      const line = document.createElementNS(NS, "line");
      line.setAttribute("x1", x); line.setAttribute("y1", y);
      line.setAttribute("x2", 50); line.setAttribute("y2", 50);
      svg.appendChild(line);
      node.addEventListener("mouseenter", () => line.classList.add("hot"));
      node.addEventListener("mouseleave", () => line.classList.remove("hot"));
      return line;
    });

    // En pantallas estrechas, que ninguna etiqueta se salga por los lados
    const fit = () => {
      const m = map.getBoundingClientRect();
      const margin = 4;
      nodes.forEach((node) => {
        node.style.marginLeft = "0px";
        const half = node.offsetWidth / 2;
        const cx = m.left + (Number(node.dataset.x) / 100) * m.width;
        const min = Math.max(margin, 0) + half;
        const max = document.documentElement.clientWidth - margin - half;
        const shift = cx < min ? min - cx : cx > max ? max - cx : 0;
        node.style.marginLeft = shift + "px";
      });
    };
    fit();
    window.addEventListener("resize", fit);

    // Aparecen uno a uno: se unen los puntos con ella en el centro
    nodes.forEach((node, i) => {
      const show = () => { node.classList.add("on"); lines[i].classList.add("on"); };
      if (reduce) show(); else setTimeout(show, 250 + i * 180);
    });

    // Profundidad sutil: la foto se inclina un poco con el ratón
    if (!reduce && window.matchMedia("(pointer: fine)").matches) {
      map.addEventListener("mousemove", (e) => {
        const r = map.getBoundingClientRect();
        const dx = (e.clientX - r.left) / r.width - 0.5;
        const dy = (e.clientY - r.top) / r.height - 0.5;
        photo.style.setProperty("--ry", (dx * 10).toFixed(2) + "deg");
        photo.style.setProperty("--rx", (-dy * 10).toFixed(2) + "deg");
      });
      map.addEventListener("mouseleave", () => {
        photo.style.setProperty("--ry", "0deg");
        photo.style.setProperty("--rx", "0deg");
      });
    }
  }

  /* ===== 2. AiCarlo: barra flotante ===== */
  const bar = document.getElementById("chat");
  const panel = document.getElementById("aicarlo-panel");
  if (bar && panel) {
    const input = document.getElementById("msg");
    const open = () => { panel.hidden = false; };
    const close = () => { panel.hidden = true; };

    input.addEventListener("focus", open);
    bar.querySelector(".composer").addEventListener("submit", open, true);
    bar.querySelector(".aicarlo-close").addEventListener("click", close);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) close(); });
    document.querySelectorAll("[data-aicarlo-open]").forEach((b) => b.addEventListener("click", () => { open(); input.focus(); }));
  }
})();
