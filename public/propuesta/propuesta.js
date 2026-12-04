/* Propuesta web de bycarlo.
   Lee los datos del cliente de /propuestas/<cliente>.json (la URL es /<cliente>/propuesta)
   y pinta la propuesta. El cliente elige opción y extras, acepta o deja dudas:
   ambos van a formularios de Netlify ("propuesta-aceptada" y "propuesta-dudas").
   "Descargar PDF" imprime la página con su hoja de estilos de impresión. */

(() => {
  "use strict";

  /* ---------- Utilidades ---------- */
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const euros = (n) => (typeof n === "number" ? n.toLocaleString("es-ES", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }) + " €" : "___ €");
  const fecha = (iso) => {
    const [y, m, d] = String(iso || "").split("-").map(Number);
    if (!y) return "";
    return new Date(y, m - 1, d).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
  };

  // Textos que cambian según se trate al cliente de tú o de vosotros
  const TXT = {
    vosotros: {
      intro: "Elegid hasta dónde llegar. La opción 2 lleva todo lo de la 1, así que podéis empezar por una y ampliar cuando queráis.",
      elegir: "Elegir esta opción", elegida: "Elegida",
      aceptarTitulo: "¿Os encaja?", aceptarTexto: "Elegid opción y en cuántas cuotas la pagáis, dejad vuestro nombre y aceptad. Me llega al momento y os escribo para empezar.",
      acepto: "Acepto la propuesta con la opción elegida y sus condiciones.",
      aceptar: "Aceptar la propuesta",
      ok: "¡Hecho! Me ha llegado vuestra aceptación. Os escribo en breve para empezar.",
      aiTitulo: "Preguntadle a AiCarlo", aiTexto: "Mi versión IA se sabe esta propuesta de memoria y os contesta al momento. Lo que no sepa, me lo manda a mí y os contesto yo por email.", aiEmail: "¿A qué email os contesto?", aiEnviado: "Hecho. Os contesto por email en cuanto pueda.", aiPlaceholder: "¿Qué incluye el formulario por pasos?", aiError: "Ahora mismo no puedo contestar. Escribidme a carloby@gmail.com y os respondo yo.",
      
      falta: "Elegid opción y cuotas, poned nombre y email y marcad la casilla.",
      sinElegir: "Todavía no habéis elegido opción.",
    },
    tu: {
      intro: "Elige hasta dónde llegar. La opción 2 lleva todo lo de la 1, así que puedes empezar por una y ampliar cuando quieras.",
      elegir: "Elegir esta opción", elegida: "Elegida",
      aceptarTitulo: "¿Te encaja?", aceptarTexto: "Elige opción y en cuántas cuotas la pagas, deja tu nombre y acepta. Me llega al momento y te escribo para empezar.",
      acepto: "Acepto la propuesta con la opción elegida y sus condiciones.",
      aceptar: "Aceptar la propuesta",
      ok: "¡Hecho! Me ha llegado tu aceptación. Te escribo en breve para empezar.",
      aiTitulo: "Pregúntale a AiCarlo", aiTexto: "Mi versión IA se sabe esta propuesta de memoria y te contesta al momento. Lo que no sepa, me lo manda a mí y te contesto yo por email.", aiEmail: "¿A qué email te contesto?", aiEnviado: "Hecho. Te contesto por email en cuanto pueda.", aiPlaceholder: "¿Qué incluye el formulario por pasos?", aiError: "Ahora mismo no puedo contestar. Escríbeme a carloby@gmail.com y te respondo yo.",
      
      falta: "Elige opción y cuotas, pon nombre y email y marca la casilla.",
      sinElegir: "Todavía no has elegido opción.",
    },
  };

  /* ---------- Estado ---------- */
  let P = null, T = TXT.vosotros;
  let elegida = null;
  let cuotas = null;
  const extras = new Set();

  /* ---------- Carga ---------- */
  async function cargar() {
    if (window.PROPUESTA) return window.PROPUESTA; // vista previa con los datos en la página
    // URL: /<cliente>/propuesta (p. ej. /tamboura/propuesta)
    const m = location.pathname.match(/^\/([a-z0-9-]+)\/propuesta\/?$/);
    const slug = m ? m[1] : "";
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("sin-slug");
    const r = await fetch(`/propuestas/${slug}.json`, { cache: "no-store" });
    if (!r.ok) throw new Error("no-existe");
    return r.json();
  }

  /* ---------- Pintar ---------- */
  function pintar() {
    T = TXT[P.trato] || TXT.vosotros;
    document.title = `Propuesta para ${P.cliente} · bycarlo`;
    $("#meta-fecha").textContent = `PROPUESTA · ${fecha(P.fecha).toUpperCase()}`;

    const opciones = P.opciones.map((o, i) => `
      <article class="op${o.destacada ? " is-destacada" : ""}" data-op="${esc(o.id)}">
        <div>
          <div class="op-head">${o.destacada ? '<span class="dot" aria-hidden="true"></span>' : ""}<span class="label">OPCIÓN ${i + 1}</span></div>
          <h3>${esc(o.nombre)}</h3>
          <p class="op-resumen">${esc(o.resumen)}</p>
        </div>
        <div class="op-precio"><strong>${euros(o.precio)}</strong><span class="label">${maxCuotas(o) > 1 ? `HASTA ${maxCuotas(o)} CUOTAS` : "UN PAGO"}</span></div>
        <ul>${o.items.map((it) => `<li><span><b>${esc(it.titulo)}.</b> ${esc(it.texto)}</span></li>`).join("")}</ul>
        <div class="op-foot"><button class="btn btn-neon" type="button" data-elegir="${esc(o.id)}">${T.elegir}</button></div>
      </article>`).join("");

    const opcionales = (P.opcionales || []).map((x) => `
      <label class="extra"><input type="checkbox" data-extra="${esc(x.id)}">
        <span><b>${esc(x.nombre)}.</b> <span class="muted">${esc(x.texto)}</span></span>
        <span class="precio">${euros(x.precio)} ${esc(x.periodo || "")}</span></label>`).join("");

    const ids = P.opciones.map((o) => o.id);
    const tabla = `
      <div class="tabla-scroll"><table class="tabla">
        <thead><tr><th>QUÉ INCLUYE</th>${ids.map((_, i) => `<th>OPCIÓN ${i + 1}</th>`).join("")}</tr></thead>
        <tbody>
          ${P.tabla.map((f) => `<tr><td>${esc(f.texto)}</td>${ids.map((id) => `<td><span class="${f.en.includes(id) ? "si" : "no"}" aria-label="${f.en.includes(id) ? "Incluido" : "No incluido"}"></span></td>`).join("")}</tr>`).join("")}
          <tr class="total"><td>Precio</td>${P.opciones.map((o) => `<td>${euros(o.precio)}</td>`).join("")}</tr>
        </tbody>
      </table></div>`;

    const validez = P.validez_dias ? `<p><b>Validez</b><br>${esc(P.validez_dias)} días desde el ${esc(fecha(P.fecha))}.</p>` : "";

    $("#propuesta").innerHTML = `
      <section class="wrap hero">
        <p class="label">PARA ${esc(P.cliente).toUpperCase()}</p>
        <h1>${esc(P.proyecto)}.<br><span>${esc(P.titular || "Dos formas de hacerlo.")}</span>${P.sticker ? ` <em class="sticker">${esc(P.sticker)}</em>` : ""}</h1>
        <p class="lead">${T.intro}</p>
      </section>

      <section class="wrap sec">
        <div class="sec-head"><p class="label">01</p><h2>Punto de partida</h2></div>
        <div class="sec-body">${P.partida.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
      </section>

      <section class="wrap sec">
        <div class="sec-head"><p class="label">02</p><h2>Las opciones</h2></div>
        <div class="ops">${opciones}</div>
      </section>

      ${opcionales ? `<section class="wrap sec"><div class="sec-head"><p class="label">OPCIONAL</p><h2>Extras</h2></div><div>${opcionales}</div></section>` : ""}

      <section class="wrap sec">
        <div class="sec-head"><p class="label">03</p><h2>De un vistazo</h2></div>
        <div>${tabla}</div>
      </section>

      <section class="wrap sec">
        <div class="sec-head"><p class="label">04</p><h2>Condiciones</h2></div>
        <div class="cond">${P.condiciones.map((c) => `<p><b>${esc(c.t)}</b><br>${esc(c.v)}</p>`).join("")}${validez}</div>
      </section>

      <section class="wrap sec">
        <div class="sec-head"><p class="label">05</p><h2>Próximos pasos</h2></div>
        <ol class="pasos">${P.pasos.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
      </section>

      <section class="wrap">
        <div class="accion" id="aceptar">
          <div><h2>${T.aceptarTitulo}</h2><p class="muted" style="margin-top:10px">${T.aceptarTexto}</p></div>
          <div class="resumen" id="resumen"></div>
          <div id="cuotas"></div>
          <form id="f-aceptar" novalidate>
            <div class="campos">
              <div class="campo"><label for="a-nombre">Nombre</label><input id="a-nombre" name="nombre" autocomplete="name" required></div>
              <div class="campo"><label for="a-email">Email</label><input id="a-email" name="email" type="email" autocomplete="email" required></div>
              <label class="check full"><input type="checkbox" id="a-acepto"><span>${T.acepto}</span></label>
              <div class="full"><button class="btn btn-neon" type="submit">${T.aceptar}</button></div>
              <p class="aviso full" id="a-aviso" hidden></p>
            </div>
          </form>
          <div class="firmada" id="firmada" hidden></div>
        </div>
      </section>

      <section class="wrap sec" id="aicarlo">
        <div class="sec-head"><p class="label">06</p><h2>¿Dudas?</h2></div>
        <div class="ai">
          <div><h3>${T.aiTitulo}</h3><p class="muted" style="margin-top:6px">${T.aiTexto}</p></div>
          <div class="ai-hilo" id="ai-hilo" role="log" aria-live="polite"></div>
          <form class="ai-form" id="ai-form" autocomplete="off">
            <label class="sr-only" for="ai-msg">Tu pregunta para AiCarlo</label>
            <input id="ai-msg" maxlength="600" placeholder="${T.aiPlaceholder}" enterkeyhint="send">
            <button class="btn btn-neon" type="submit">Preguntar</button>
          </form>
          <p class="label">AICARLO ES UNA IA Y PUEDE EQUIVOCARSE. LO QUE CUENTA ES LO QUE PONE LA PROPUESTA.</p>
        </div>
      </section>

      <footer class="wrap pie">
        <div><a class="brand" href="/"><span class="dot" aria-hidden="true"></span>bycarlo</a><p class="muted">bycarlo.es</p></div>
        <p class="label">${esc(P.cliente).toUpperCase()} · ${esc(fecha(P.fecha)).toUpperCase()}</p>
      </footer>`;

    enlazar();
    resumen();
  }

  /* ---------- Cuotas ---------- */
  // Máximo de cuotas para que ninguna baje del mínimo que fija la propuesta
  // Cada opción fija su máximo (max_cuotas); si no, se calcula con cuota_minima
  function maxCuotas(o) {
    if (o.max_cuotas) return o.max_cuotas;
    if (typeof o.precio !== "number" || !P.cuota_minima) return 1;
    return Math.max(1, Math.floor(o.precio / P.cuota_minima));
  }

  // Cuota redondeada al euro hacia abajo; la última ajusta para que cuadre el total
  function plan(o, n) {
    const cuota = Math.floor(o.precio / n);
    const ultima = o.precio - cuota * (n - 1);
    return { cuota, ultima };
  }
  function textoPlan(o, n) {
    if (n === 1) return "en un pago";
    const { cuota, ultima } = plan(o, n);
    return ultima === cuota ? `en ${n} cuotas de ${euros(cuota)}` : `en ${n} cuotas de ${euros(cuota)} (la última de ${euros(ultima)})`;
  }

  function pintarCuotas() {
    const o = P.opciones.find((x) => x.id === elegida);
    const el = $("#cuotas");
    if (!o) { el.innerHTML = ""; return; }
    const max = maxCuotas(o);
    if (cuotas === null || cuotas > max) cuotas = null;
    el.innerHTML = `<p class="campo-titulo">¿En cuántas cuotas?</p><div class="chips">${Array.from({ length: max }, (_, i) => i + 1).map((n) =>
      `<button type="button" class="chip${cuotas === n ? " is-on" : ""}" data-cuotas="${n}">${n === 1 ? "1 pago" : `${n} cuotas`}<small>${euros(n === 1 ? o.precio : plan(o, n).cuota)}${n > 1 ? " al mes" : ""}</small></button>`).join("")}</div>`;
    el.querySelectorAll("[data-cuotas]").forEach((b) => b.addEventListener("click", () => { cuotas = Number(b.dataset.cuotas); pintarCuotas(); resumen(); }));
  }

  /* ---------- Interacción ---------- */
  function resumen() {
    const o = P.opciones.find((x) => x.id === elegida);
    const ex = (P.opcionales || []).filter((x) => extras.has(x.id));
    const el = $("#resumen");
    if (!o) { el.innerHTML = `<span class="muted">${T.sinElegir}</span>`; return; }
    el.innerHTML = `<span><span class="label">OPCIÓN ELEGIDA</span><br><strong>${esc(o.nombre)}</strong>${ex.length ? `<br><span class="muted">+ ${ex.map((x) => esc(x.nombre)).join(", ")}</span>` : ""}</span>
      <span style="text-align:right"><strong>${euros(o.precio)}</strong>${cuotas ? `<br><span class="muted">${textoPlan(o, cuotas)}</span>` : ""}${ex.map((x) => `<br><span class="muted">+ ${euros(x.precio)} ${esc(x.periodo || "")}</span>`).join("")}</span>`;
  }

  function textoTotal() {
    const o = P.opciones.find((x) => x.id === elegida);
    const ex = (P.opcionales || []).filter((x) => extras.has(x.id));
    return [`${o.nombre}: ${euros(o.precio)} ${textoPlan(o, cuotas)}`, ...ex.map((x) => `${x.nombre}: ${euros(x.precio)} ${x.periodo || ""}`)].join(" · ");
  }

  function enlazar() {
    document.querySelectorAll("[data-elegir]").forEach((b) => b.addEventListener("click", () => {
      elegida = b.dataset.elegir;
      document.querySelectorAll(".op").forEach((op) => {
        const on = op.dataset.op === elegida;
        op.classList.toggle("is-elegida", on);
        const btn = op.querySelector("[data-elegir]");
        btn.textContent = on ? T.elegida : T.elegir;
        btn.classList.toggle("is-on", on);
      });
      pintarCuotas();
      resumen();
    }));
    document.querySelectorAll("[data-extra]").forEach((c) => c.addEventListener("change", () => {
      c.checked ? extras.add(c.dataset.extra) : extras.delete(c.dataset.extra);
      resumen();
    }));

    $("#f-aceptar").addEventListener("submit", async (e) => {
      e.preventDefault();
      const aviso = $("#a-aviso");
      const nombre = $("#a-nombre").value.trim(), email = $("#a-email").value.trim();
      if (!elegida || !cuotas || !nombre || !/^\S+@\S+\.\S+$/.test(email) || !$("#a-acepto").checked) {
        aviso.hidden = false; aviso.className = "aviso full"; aviso.textContent = T.falta; return;
      }
      const ok = await enviar("propuesta-aceptada", {
        propuesta: P.slug, cliente: P.cliente, opcion: P.opciones.find((x) => x.id === elegida).nombre,
        opcionales: [...extras].join(", "), cuotas: String(cuotas), total: textoTotal(), nombre, email,
        acepto: `Sí · ${new Date().toLocaleString("es-ES")}`,
      }, e.submitter);
      aviso.hidden = false;
      aviso.className = ok ? "aviso full ok" : "aviso full";
      aviso.textContent = ok ? T.ok : "No se ha podido enviar. Escríbeme a carloby@gmail.com con la opción que elegís.";
      if (ok) firmada(nombre);
    });

    $("#ai-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("#ai-msg");
      const texto = input.value.trim();
      if (!texto || $("#ai-form button").disabled) return;
      input.value = "";
      preguntar(texto);
    });

  }

  /* ---------- AiCarlo ---------- */
  const historial = [];
  function burbuja(texto, quien) {
    const b = document.createElement("p");
    b.className = `ai-burbuja ai-${quien}`;
    b.textContent = texto;
    $("#ai-hilo").append(b);
    b.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return b;
  }
  async function preguntar(texto) {
    historial.push({ role: "user", content: texto });
    burbuja(texto, "yo");
    const pensando = burbuja("…", "bot");
    pensando.classList.add("is-pensando");
    const btn = $("#ai-form button");
    btn.disabled = true;
    let respuesta = "";
    let aCarlo = false;
    for (const rapido of [false, true]) {
      try {
        const r = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: historial.slice(-12), propuesta: P.slug, rapido }),
        });
        const data = await r.json().catch(() => ({}));
        if (r.ok && data.reply) { respuesta = data.reply; aCarlo = data.aCarlo === true; break; }
      } catch { /* se reintenta con el modelo rápido */ }
    }
    btn.disabled = false;
    pensando.classList.remove("is-pensando");
    if (respuesta) {
      pensando.textContent = respuesta;
      historial.push({ role: "assistant", content: respuesta });
      if (aCarlo) pedirEmail(texto);
    } else {
      historial.pop();
      pensando.textContent = T.aiError;
    }
  }

  // Cuando AiCarlo no sabe algo: se pide el email y la duda le llega a Carlo (formulario "propuesta-dudas")
  function pedirEmail(duda) {
    const f = document.createElement("form");
    f.className = "ai-email";
    f.noValidate = true;
    f.innerHTML = `<label for="ai-email-${historial.length}">${T.aiEmail}</label>
      <div class="ai-form"><input type="email" id="ai-email-${historial.length}" autocomplete="email" placeholder="tu@email.com"><button class="btn btn-neon" type="submit">Enviar a Carlo</button></div>`;
    $("#ai-hilo").append(f);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = f.querySelector("input").value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) { f.querySelector("input").focus(); return; }
      const conversacion = historial.map((m) => `${m.role === "user" ? "Cliente" : "AiCarlo"}: ${m.content}`).join("\n\n");
      const ok = await enviar("propuesta-dudas", { propuesta: P.slug, cliente: P.cliente, nombre: "", email, duda: `${duda}\n\n--- Conversación ---\n${conversacion}` }, f.querySelector("button"));
      const nota = document.createElement("p");
      nota.className = "ai-burbuja ai-bot";
      nota.textContent = ok ? T.aiEnviado : T.aiError;
      f.replaceWith(nota);
    });
  }

  // Tras aceptar: se oculta el formulario y queda la propuesta firmada, con su PDF
  function firmada(nombre) {
    const o = P.opciones.find((x) => x.id === elegida);
    const el = $("#firmada");
    el.innerHTML = `<p class="label">PROPUESTA ACEPTADA</p>
      <p><b>${esc(o.nombre)}</b> · ${euros(o.precio)} ${textoPlan(o, cuotas)}</p>
      <p class="muted">Aceptada por ${esc(nombre)} el ${new Date().toLocaleString("es-ES", { dateStyle: "long", timeStyle: "short" })}.</p>
      <button class="btn btn-neon" type="button" id="pdf-firmada">Descargar PDF</button>`;
    el.hidden = false;
    $("#f-aceptar").hidden = true;
    $("#cuotas").hidden = true;
    document.querySelectorAll("[data-elegir]").forEach((b) => { b.disabled = true; });
    $("#pdf-firmada").addEventListener("click", (e) => descargarPDF(e.currentTarget));
  }

  async function enviar(form, datos, btn) {
    if (btn) btn.disabled = true;
    try {
      const r = await fetch("/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ "form-name": form, apodo: "", ...datos }).toString(),
      });
      return r.ok;
    } catch { return false; }
    finally { if (btn) btn.disabled = false; }
  }

  /* ---------- PDF ---------- */
  // Se descarga el archivo directamente (html2pdf, que se carga solo al pulsar). Si no carga, se abre la impresión.
  const HTML2PDF = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
  function cargarScript(src) {
    return new Promise((ok, ko) => {
      if (window.html2pdf) return ok();
      const sc = document.createElement("script");
      sc.src = src; sc.onload = ok; sc.onerror = ko;
      document.head.append(sc);
    });
  }
  async function descargarPDF(btn) {
    if (!P) return;
    const texto = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Preparando PDF…";
    try {
      await cargarScript(HTML2PDF);
      document.documentElement.classList.add("modo-pdf");
      const nombre = `Propuesta ${P.cliente} · bycarlo.pdf`.replace(/[\\/:*?"<>|]/g, "");
      await window.html2pdf().set({
        margin: [12, 10, 12, 10],
        filename: nombre,
        image: { type: "jpeg", quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: "#FFFFFF" },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        pagebreak: { mode: ["css", "legacy"], avoid: [".op", ".sec-head", "tr", ".firmada", ".pie", ".cond p"] },
      }).from(document.body).save();
    } catch (err) {
      console.error("PDF:", err);
      window.print();
    } finally {
      document.documentElement.classList.remove("modo-pdf");
      btn.disabled = false;
      btn.textContent = texto;
    }
  }

  /* ---------- Arranque ---------- */
  $("#pdf").addEventListener("click", (e) => descargarPDF(e.currentTarget));
  cargar()
    .then((data) => { P = data; pintar(); })
    .catch(() => { $("#estado").textContent = "No encuentro esta propuesta. Revisa el enlace o escríbeme a carloby@gmail.com."; });
})();
