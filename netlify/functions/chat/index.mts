// Función del chat de AiCarlo. Se sirve en /api/chat.
// Habla con Gemini usando la clave guardada en Netlify como GEMINI_API_KEY:
// la clave nunca viaja al navegador.

import type { Config, Context } from "@netlify/functions";
import { SYSTEM_PROMPT } from "./instrucciones.mts";
import { findUrl, inspectWeb } from "./web.mts";
import { cieloDeHoy } from "./cielo.mts";

// Se prueban en orden: si el primero está saturado o sin cupo, se pasa al siguiente.
const MODELS = ["gemini-3.6-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite"];
const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const TRY_TIMEOUT_MS = 9000; // espera máxima por intento
const FIRST_TRY_MS = 8000; // el primer modelo tiene menos: si se atasca, se pasa pronto al rápido
// Tiempo total desde que llega la petición. Netlify corta a los 26 s contando también el arranque en frío
// (unos 2 s), así que hay que dejar margen: con 25 s la función moría antes de poder contestar.
const TOTAL_BUDGET_MS = 19000;
// Que el modelo piense poco: pensar mucho hacía que cada respuesta tardara más de 12 s.
const THINKING = { thinkingLevel: "low" };
const MIN_TRY_MS = 4000; // si queda menos que esto, no se empieza otro intento
const MAX_MESSAGES = 24; // mensajes de historial que se aceptan
const MAX_CHARS = 800; // caracteres por mensaje
const MAX_USER_TURNS = 12; // mensajes del visitante por conversación
// Techo de cada respuesta. Es alto a propósito: el "pensamiento" del modelo gasta de este mismo cupo,
// y con 1200 las revisiones de webs se cortaban a mitad de frase. La brevedad la piden las instrucciones.
const MAX_OUTPUT_TOKENS = 8192;
const CARD_KEYS = ["web", "tienda", "mensual", "auto", "auditoria"];
const CARD_TAG = /\[\[\s*paquete\s*:\s*([a-z]+)\s*\]\]/gi;
const CARLO_TAG = /\[\[\s*a-carlo\s*\]\]/gi; // en una propuesta: la duda se le pasa a Carlo

type Msg = { role: "user" | "assistant"; content: string };
type Attempt = { modelo: string; estado: number; detalle: string; texto: string };

function sanitize(raw: unknown): Msg[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) return null;
  const out: Msg[] = [];
  for (const m of raw) {
    if (!m || typeof m !== "object") return null;
    const { role, content } = m as { role?: unknown; content?: unknown };
    if (role !== "user" && role !== "assistant") return null;
    if (typeof content !== "string") return null;
    const text = content.trim().slice(0, MAX_CHARS);
    if (!text) return null;
    out.push({ role, content: text });
  }
  // La conversación tiene que empezar y terminar con el visitante.
  while (out.length && out[0].role !== "user") out.shift();
  if (!out.length || out[out.length - 1].role !== "user") return null;
  return out;
}

function modelList(): string[] {
  const preferred = Netlify.env.get("AICARLO_MODEL");
  return Array.from(new Set([preferred, ...MODELS].filter(Boolean) as string[]));
}

function systemText(): string {
  const hoy = new Intl.DateTimeFormat("es-ES", { dateStyle: "full", timeZone: "Europe/Madrid" }).format(new Date());
  // El cielo es un adorno del horóscopo: si el cálculo fallara, el chat sigue sin él.
  let cielo = "";
  try {
    cielo = `\n\n# El cielo de hoy (datos astronómicos reales)\n${cieloDeHoy()}`;
  } catch (err) {
    console.error("AiCarlo: no se pudo calcular el cielo", String(err));
  }
  return `${SYSTEM_PROMPT}\n\n# Hoy\nHoy es ${hoy}.${cielo}`;
}

/** Contexto de una propuesta de cliente (/<cliente>/propuesta): AiCarlo contesta dudas solo sobre ella. */
async function propuestaContexto(slug: unknown, reqUrl: string): Promise<string> {
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,60}$/.test(slug)) return "";
  try {
    const res = await fetch(new URL(`/propuestas/${slug}.json`, reqUrl), { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return "";
    const datos = await res.json();
    return `\n\n# Modo propuesta
Ahora no estás en la home: estás dentro de la propuesta que Carlo ha preparado para ${datos.cliente}. Quien te escribe es el cliente.
- Contesta solo dudas sobre esta propuesta, con tu tono de siempre, corto y al grano. Trátalos de "${datos.trato === "tu" ? "tú" : "vosotros"}".
- Usa solo los datos de abajo. No inventes precios, plazos, condiciones ni trabajos que no estén ahí.
- Las cuotas se redondean al euro hacia abajo y la última cuota ajusta el total.
- Si preguntan algo que los datos no responden, o quieren cambiar algo de la propuesta, no lo inventes: di que se lo pasas a Carlo para que les conteste ella, y termina la respuesta con la etiqueta [[a-carlo]] (sin nada después).
- No recomiendes paquetes de la web ni uses etiquetas [[paquete:...]].
- Para aceptar, se elige opción y cuotas en el bloque "¿Os encaja?" de la misma página.

[DATOS DE LA PROPUESTA]
${JSON.stringify(datos)}
[FIN DE LOS DATOS]`;
  } catch (err) {
    console.error("AiCarlo: no se pudo leer la propuesta", String(err));
    return "";
  }
}

/** Una llamada a un modelo concreto. No lanza errores: devuelve qué pasó. */
async function callModel(apiKey: string, model: string, payload: unknown, timeoutMs = TRY_TIMEOUT_MS): Promise<Attempt> {
  try {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const raw = await res.text();
    let data: {
      error?: { status?: string; message?: string };
      candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    } = {};
    try {
      data = JSON.parse(raw);
    } catch {
      return { modelo: model, estado: res.status, detalle: raw.slice(0, 200), texto: "" };
    }
    if (!res.ok || data.error) {
      const detalle = `${data.error?.status ?? ""}: ${String(data.error?.message ?? "").slice(0, 200)}`;
      return { modelo: model, estado: res.status, detalle, texto: "" };
    }
    const candidate = data.candidates?.[0];
    const texto = (candidate?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    const motivo = candidate?.finishReason ?? "";
    // Si aun así se queda sin espacio, se recorta hasta la última frase completa: mejor corta que a medias.
    if (motivo === "MAX_TOKENS" && texto) {
      console.error("AiCarlo: respuesta cortada por longitud", model);
      // Último final de frase que no sea el número de una lista ("1.").
      let fin = -1;
      for (const m of texto.matchAll(/[^\d\s][.!?…](?=\s|$)/g)) fin = (m.index ?? 0) + m[0].length;
      const recortado = fin > 40 ? texto.slice(0, fin).trim() : "";
      return { modelo: model, estado: res.status, detalle: motivo, texto: recortado };
    }
    return { modelo: model, estado: res.status, detalle: motivo, texto };
  } catch (err) {
    return { modelo: model, estado: 0, detalle: String(err).slice(0, 200), texto: "" };
  }
}

/** Prueba los modelos en orden hasta que uno conteste con texto. */
async function ask(apiKey: string, payload: unknown, startedAt = Date.now(), rapido = false): Promise<{ texto: string; intentos: Attempt[] }> {
  const intentos: Attempt[] = [];
  // Si el primero se atasca, el siguiente es el ligero (contesta en 1–3 s), no otro igual de lento.
  // En "rápido" (el segundo intento del navegador) se empieza directamente por el ligero.
  const all = modelList();
  const lite = all.find((m) => /lite/.test(m)) ?? all[all.length - 1];
  const models = Array.from(new Set(rapido ? [lite, all[0]] : [all[0], lite, ...all]));
  const deadline = startedAt + TOTAL_BUDGET_MS;
  // Se pide pensar poco; si un modelo no admite ese ajuste, se repite sin él.
  const base = payload as { generationConfig?: Record<string, unknown> };
  const withThinking = { ...base, generationConfig: { ...base.generationConfig, thinkingConfig: THINKING } };
  let current: unknown = withThinking;
  for (const [i, model] of models.entries()) {
    const left = deadline - Date.now();
    if (left < MIN_TRY_MS) break;
    const t0 = Date.now();
    let attempt = await callModel(apiKey, model, current, Math.min(i === 0 && !rapido ? FIRST_TRY_MS : TRY_TIMEOUT_MS, left));
    if (attempt.estado === 400 && /thinking/i.test(attempt.detalle) && current !== payload) {
      current = payload;
      const again = deadline - Date.now();
      if (again >= MIN_TRY_MS) attempt = await callModel(apiKey, model, current, Math.min(TRY_TIMEOUT_MS, again));
    }
    console.log(`AiCarlo: ${model} → ${attempt.estado} ${attempt.texto ? "ok" : attempt.detalle.slice(0, 80)} (${Date.now() - t0} ms)`);
    intentos.push(attempt);
    if (attempt.texto) return { texto: attempt.texto, intentos };
    // Una clave mala o una petición mal formada fallarán igual en todos: no se insiste.
    if (attempt.estado === 400 || attempt.estado === 401 || attempt.estado === 403) break;
  }
  return { texto: "", intentos };
}

export default async (req: Request, _context: Context) => {
  const startedAt = Date.now();
  const apiKey = Netlify.env.get("GEMINI_API_KEY");

  if (req.method === "GET") {
    const headers = { "cache-control": "no-store" };
    // /api/chat?diagnostico=1 hace una llamada mínima y dice qué responde cada modelo.
    if (apiKey && new URL(req.url).searchParams.has("diagnostico")) {
      const { intentos } = await ask(apiKey, {
        contents: [{ role: "user", parts: [{ text: "Di hola en dos palabras." }] }],
        generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS },
      });
      return Response.json({ intentos: intentos.map((i) => ({ ...i, texto: i.texto.slice(0, 60) })) }, { headers });
    }
    // /api/chat a secas dice si hay clave configurada, sin enseñarla.
    return Response.json({ ok: true, configurado: Boolean(apiKey), proveedor: "gemini", modelos: modelList() }, { headers });
  }

  let body: { messages?: unknown; rapido?: unknown; propuesta?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad-json" }, { status: 400 });
  }

  const messages = sanitize(body?.messages);
  if (!messages) return Response.json({ error: "bad-request" }, { status: 400 });

  const userTurns = messages.filter((m) => m.role === "user").length;
  if (userTurns > MAX_USER_TURNS) {
    return Response.json({
      reply: "Hasta aquí llego yo: para seguir hace falta la Carlo de verdad. Escríbele por correo y te contesta ella.",
      cards: [],
      limit: true,
    });
  }

  if (!apiKey) return Response.json({ error: "not-configured" }, { status: 503 });

  // Si el visitante ha pegado una dirección web, se lee y se le pasa al modelo como datos.
  const last = messages[messages.length - 1];
  const url = findUrl(last.content);
  if (url) {
    const ficha = await Promise.race([
      inspectWeb(url),
      new Promise<string>((r) => setTimeout(() => r("No se pudo leer la web a tiempo."), 8000)),
    ]);
    last.content += `\n\n[DATOS DE LA WEB DEL VISITANTE]\n${ficha}\n[FIN DE LOS DATOS]`;
  }

  const contexto = await propuestaContexto(body?.propuesta, req.url);

  const { texto, intentos } = await ask(apiKey, {
    systemInstruction: { parts: [{ text: systemText() + contexto }] },
    contents: messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    })),
    generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS, temperature: 0.7 },
  }, startedAt, body?.rapido === true);

  if (!texto) {
    console.error("AiCarlo: ningún modelo contestó", JSON.stringify(intentos));
    return Response.json({ error: "upstream" }, { status: 502 });
  }

  const cards: string[] = [];
  for (const match of contexto ? [] : texto.matchAll(CARD_TAG)) {
    const key = match[1].toLowerCase();
    if (CARD_KEYS.includes(key) && !cards.includes(key)) cards.push(key);
  }
  const escalar = Boolean(contexto) && /\[\[\s*a-carlo\s*\]\]/i.test(texto);
  const reply = texto.replace(CARD_TAG, "").replace(CARLO_TAG, "").replace(/\n{3,}/g, "\n\n").trim();

  if (!reply) return Response.json({ error: "empty" }, { status: 502 });
  return Response.json({ reply, cards: cards.slice(0, 1), ...(escalar ? { aCarlo: true } : {}) });
};

export const config: Config = {
  path: "/api/chat",
  method: ["GET", "POST"],
  // Freno contra abusos: 10 mensajes por minuto desde una misma IP.
  rateLimit: {
    action: "rate_limit",
    aggregateBy: ["ip", "domain"],
    windowSize: 60,
    windowLimit: 10,
  },
};
