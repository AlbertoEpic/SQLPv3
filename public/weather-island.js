var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/scripts/weather-island.ts
var API_POR_DEFECTO = "https://meteo.soloquedalopeor.com";
var HORAS_DATO_ANTIGUO = 12;
var ALTURA_MIN_ABIERTA = 900;
var CLS_TARJETA = "p-4 pr-5 bg-white dark:bg-primary-900 rounded-xl border border-primary-200 dark:border-primary-700 shadow-lg backdrop-blur-sm bg-opacity-95 dark:bg-opacity-95";
var CLS_BOTON = "w-full font-semibold text-primary-900 dark:text-primary-50 flex items-center justify-between text-sm hover:text-highlight-600 dark:hover:text-highlight-400 transition-colors";
var CLS_ENLACE = "font-medium text-highlight-600 dark:text-highlight-400 hover:underline";
var CLS_APAGADO = "text-xs text-primary-600 dark:text-primary-300";
var NIVELES = ["", "d\xE9bil", "limitado", "notable", "fuerte", "muy fuerte"];
var ICONO_META = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4 mr-2" aria-hidden="true"><path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/></svg>';
var ICONO_CHEVRON = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4 wi-chevron transition-transform duration-200" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
var ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
var esc = (s) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]);
var num = (v) => v.toLocaleString("es-ES");
var grados = (v) => `${Math.round(v)}\xB0`;
var hoyMadrid = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(/* @__PURE__ */ new Date());
var diasEntre = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
function etiquetaDia(fecha, hoy) {
  const d = diasEntre(hoy, fecha);
  if (d === 0) return "Hoy";
  if (d === 1) return "Ma\xF1ana";
  const s = (/* @__PURE__ */ new Date(`${fecha}T12:00:00Z`)).toLocaleDateString("es-ES", { weekday: "long", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
var fechaCorta = (iso) => {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
};
var cache = /* @__PURE__ */ new Map();
function cargarZona(api, zona) {
  const key = `${api}|${zona}`;
  let p = cache.get(key);
  if (!p) {
    p = fetch(`${api}/api/meteo?zona=${encodeURIComponent(zona)}`).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}
function bloqueAludes(a) {
  let texto;
  if (!a) {
    return `<p class="${CLS_APAGADO}">Esta zona no tiene bolet\xEDn oficial de aludes.</p>`;
  } else if (a.estado === "finalizada") {
    texto = "Bolet\xEDn de aludes de Arag\xF3n: campa\xF1a finalizada.";
  } else if (a.estado === "activa") {
    texto = `Bolet\xEDn de aludes de Arag\xF3n, elaborado el ${a.elaborado ? fechaCorta(a.elaborado) : "(fecha desconocida)"}.`;
    if (a.peligroMax) texto += ` Peligro m\xE1ximo en la zona: ${a.peligroMax} (${NIVELES[a.peligroMax] ?? ""}).`;
    if (a.obsoleto) texto += " Puede estar desfasado.";
  } else {
    texto = "No se ha podido comprobar el estado del bolet\xEDn de aludes.";
  }
  return `<p class="text-sm text-primary-900 dark:text-primary-50">${esc(texto)}</p><p class="${CLS_APAGADO}">Consulta siempre el <a class="${CLS_ENLACE}" href="${esc(a.boletinUrl)}" target="_blank" rel="noopener">bolet\xEDn oficial</a> antes de salir.</p>`;
}
var WeatherIsland = class extends HTMLElement {
  constructor() {
    super(...arguments);
    __publicField(this, "uid", Math.random().toString(36).slice(2, 8));
  }
  connectedCallback() {
    if (this.dataset.estado === "listo") return;
    void this.cargar();
  }
  async cargar() {
    const { zona, punto, actividad = "", api = API_POR_DEFECTO } = this.dataset;
    if (!zona || !punto) return;
    try {
      const z = await cargarZona(api, zona);
      const p = z.puntos.find((x) => x.id === punto);
      if (!p || !this.isConnected) return;
      const html = this.plantilla(z, p, actividad === "skimo", api);
      if (!html) return;
      this.innerHTML = html;
      this.dataset.estado = "listo";
      this.classList.add("block");
      this.enlazar();
    } catch {
    }
  }
  plantilla(z, p, conAludes, api) {
    const hoy = hoyMadrid();
    const dias = p.dias.filter((d) => d.fecha >= hoy).slice(0, 3);
    if (dias.length === 0) return null;
    const filas = dias.map((d) => {
      const partes = [];
      if (d.cielo?.descripcion) partes.push(esc(d.cielo.descripcion));
      if (d.probPrecipitacion !== null) partes.push(`prob. de lluvia ${d.probPrecipitacion} %`);
      if (d.isocero) {
        partes.push(`isocero ${num(d.isocero.metros)} m`);
      }
      const temp = d.tMax !== null && d.tMin !== null ? `${grados(d.tMax)} / ${grados(d.tMin)}` : "";
      return `<li><div class="flex items-baseline justify-between text-sm text-primary-900 dark:text-primary-50"><span class="font-medium">${etiquetaDia(d.fecha, hoy)}</span><span>${temp}</span></div><div class="${CLS_APAGADO}">${partes.join(", ")}</div></li>`;
    }).join("");
    const horas = (Date.now() - Date.parse(z.actualizado)) / 36e5;
    const notas = [z.atribucion];
    if (Number.isFinite(horas) && horas > HORAS_DATO_ANTIGUO) {
      notas.push(`Datos de hace ${Math.round(horas)} h; pueden no estar al d\xEDa.`);
    }
    const enlace = `${api}/?zona=${encodeURIComponent(z.zona)}&punto=${encodeURIComponent(p.id)}`;
    const idCuerpo = `wi-cuerpo-${this.uid}`;
    const abierta = this.dataset.abierta ? this.dataset.abierta === "true" : window.innerHeight >= ALTURA_MIN_ABIERTA;
    return `<div class="${CLS_TARJETA}"><button type="button" class="${CLS_BOTON}" aria-expanded="${abierta}" aria-controls="${idCuerpo}"><span class="flex items-center">${ICONO_META}Previsi\xF3n en ${esc(p.nombre)}</span>${abierta ? ICONO_CHEVRON : ICONO_CHEVRON.replace("wi-chevron", "wi-chevron rotate-90")}</button><div id="${idCuerpo}" class="wi-cuerpo mt-3 space-y-3${abierta ? "" : " hidden"}"><ul class="space-y-2">${filas}</ul>` + (conAludes ? `<div class="space-y-1 border-t border-primary-200 dark:border-primary-700 pt-3">${bloqueAludes(z.aludes)}</div>` : "") + `<p class="text-sm"><a class="${CLS_ENLACE}" href="${esc(enlace)}">Ver previsi\xF3n completa</a></p><p class="${CLS_APAGADO}">${notas.map(esc).join(" ")}</p></div></div>`;
  }
  enlazar() {
    const boton = this.querySelector("button[aria-expanded]");
    const cuerpo = this.querySelector(".wi-cuerpo");
    const chevron = this.querySelector(".wi-chevron");
    if (!boton || !cuerpo) return;
    boton.addEventListener("click", () => {
      const abierto = boton.getAttribute("aria-expanded") === "true";
      boton.setAttribute("aria-expanded", String(!abierto));
      cuerpo.classList.toggle("hidden", abierto);
      chevron?.classList.toggle("rotate-90", abierto);
    });
  }
};
if (!customElements.get("weather-island")) {
  customElements.define("weather-island", WeatherIsland);
}
