/**
 * <weather-island>: tarjeta de previsión para los posts de SQLP.
 *
 * Es un custom element a propósito: el navegador llama a connectedCallback cada vez que
 * Swup inserta uno en el DOM, así que no hace falta enganchar nada a los hooks de Swup.
 * Importa este archivo UNA vez desde el layout base (no desde el componente), para que
 * el elemento esté definido aunque se llegue al post navegando desde otra página.
 *
 * Si la API falla, el punto no existe o no hay días vigentes, la isla no aparece.
 */

// Makes this file a module so its names don't clash with public/weather-island.js
export {};

interface Dia {
  fecha: string;
  tMax: number | null;
  tMin: number | null;
  cielo: { codigo: number; descripcion: string; icono: string } | null;
  probPrecipitacion: number | null;
  cotaNieve: number | null;
  isocero: { metros: number; fuente: "open-meteo" } | null;
  precipitacion: number;
  nieve: number;
  vientoMax: number | null;
}
interface Punto {
  id: string;
  nombre: string;
  dias: Dia[];
}
interface Aludes {
  estado: "activa" | "finalizada" | "desconocido";
  elaborado: string | null;
  obsoleto: boolean;
  boletinUrl: string;
  peligroMax?: number | null;
  fuente: string;
}
interface Zona {
  zona: string;
  nombre: string;
  altaMontana: boolean;
  actualizado: string;
  puntos: Punto[];
  aludes: Aludes | null;
  atribucion: string;
}

const API_POR_DEFECTO = "https://meteo.soloquedalopeor.com";
const HORAS_DATO_ANTIGUO = 12;
/* Sin data-abierta, la tarjeta arranca desplegada solo en pantallas altas (en la barra lateral sticky, junto al índice). */
const ALTURA_MIN_ABIERTA = 900;

/* Mismas clases que la tarjeta de "Contenidos" para que ambas casen. */
const CLS_TARJETA =
  "p-4 pr-5 bg-white dark:bg-primary-900 rounded-xl border border-primary-200 dark:border-primary-700 shadow-lg backdrop-blur-sm bg-opacity-95 dark:bg-opacity-95";
const CLS_BOTON =
  "w-full font-semibold text-primary-900 dark:text-primary-50 flex items-center justify-between text-sm hover:text-highlight-600 dark:hover:text-highlight-400 transition-colors";
const CLS_ENLACE = "font-medium text-highlight-600 dark:text-highlight-400 hover:underline";
const CLS_APAGADO = "text-xs text-primary-600 dark:text-primary-300";

const NIVELES = ["", "débil", "limitado", "notable", "fuerte", "muy fuerte"];
const ICONO_META =
  '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4 mr-2" aria-hidden="true"><path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/></svg>';
const ICONO_CHEVRON =
  '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4 wi-chevron transition-transform duration-200" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESCAPES[c]);
const num = (v: number): string => v.toLocaleString("es-ES");
const grados = (v: number): string => `${Math.round(v)}°`;

const hoyMadrid = (): string => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
const diasEntre = (a: string, b: string): number =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

function etiquetaDia(fecha: string, hoy: string): string {
  const d = diasEntre(hoy, fecha);
  if (d === 0) return "Hoy";
  if (d === 1) return "Mañana";
  const s = new Date(`${fecha}T12:00:00Z`).toLocaleDateString("es-ES", { weekday: "long", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const fechaCorta = (iso: string): string => {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
};

/* Una sola petición por zona y sesión, aunque se navegue entre varios posts con Swup. */
const cache = new Map<string, Promise<Zona>>();
function cargarZona(api: string, zona: string): Promise<Zona> {
  const key = `${api}|${zona}`;
  let p = cache.get(key);
  if (!p) {
    p = fetch(`${api}/api/meteo?zona=${encodeURIComponent(zona)}`).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<Zona>;
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

function bloqueAludes(a: Aludes | null): string {
  let texto: string;
  if (!a) {
    return `<p class="${CLS_APAGADO}">Esta zona no tiene boletín oficial de aludes.</p>`;
  } else if (a.estado === "finalizada") {
    texto = "Boletín de aludes de Aragón: campaña finalizada.";
  } else if (a.estado === "activa") {
    texto = `Boletín de aludes de Aragón, elaborado el ${a.elaborado ? fechaCorta(a.elaborado) : "(fecha desconocida)"}.`;
    if (a.peligroMax) texto += ` Peligro máximo en la zona: ${a.peligroMax} (${NIVELES[a.peligroMax] ?? ""}).`;
    if (a.obsoleto) texto += " Puede estar desfasado.";
  } else {
    texto = "No se ha podido comprobar el estado del boletín de aludes.";
  }
  return (
    `<p class="text-sm text-primary-900 dark:text-primary-50">${esc(texto)}</p>` +
    `<p class="${CLS_APAGADO}">Consulta siempre el <a class="${CLS_ENLACE}" href="${esc(a.boletinUrl)}" target="_blank" rel="noopener">boletín oficial</a> antes de salir.</p>`
  );
}

class WeatherIsland extends HTMLElement {
  private uid = Math.random().toString(36).slice(2, 8);

  connectedCallback(): void {
    if (this.dataset.estado === "listo") return;
    void this.cargar();
  }

  private async cargar(): Promise<void> {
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
      /* Sin datos: la isla simplemente no aparece. */
    }
  }

  private plantilla(z: Zona, p: Punto, conAludes: boolean, api: string): string | null {
    const hoy = hoyMadrid();
    const dias = p.dias.filter((d) => d.fecha >= hoy).slice(0, 3);
    if (dias.length === 0) return null;

    const filas = dias
      .map((d) => {
        const partes: string[] = [];
        if (d.cielo?.descripcion) partes.push(esc(d.cielo.descripcion));
        if (d.probPrecipitacion !== null) partes.push(`prob. de lluvia ${d.probPrecipitacion} %`);
        if (d.isocero) {
          partes.push(`isocero ${num(d.isocero.metros)} m`);
        }
        const temp = d.tMax !== null && d.tMin !== null ? `${grados(d.tMax)} / ${grados(d.tMin)}` : "";
        return (
          `<li>` +
          `<div class="flex items-baseline justify-between text-sm text-primary-900 dark:text-primary-50">` +
          `<span class="font-medium">${etiquetaDia(d.fecha, hoy)}</span><span>${temp}</span></div>` +
          `<div class="${CLS_APAGADO}">${partes.join(", ")}</div>` +
          `</li>`
        );
      })
      .join("");

    const horas = (Date.now() - Date.parse(z.actualizado)) / 3_600_000;
    const notas: string[] = [z.atribucion];
    if (Number.isFinite(horas) && horas > HORAS_DATO_ANTIGUO) {
      notas.push(`Datos de hace ${Math.round(horas)} h; pueden no estar al día.`);
    }

    const enlace = `${api}/?zona=${encodeURIComponent(z.zona)}&punto=${encodeURIComponent(p.id)}`;
    const idCuerpo = `wi-cuerpo-${this.uid}`;
    const abierta = this.dataset.abierta ? this.dataset.abierta === "true" : window.innerHeight >= ALTURA_MIN_ABIERTA;

    return (
      `<div class="${CLS_TARJETA}">` +
      `<button type="button" class="${CLS_BOTON}" aria-expanded="${abierta}" aria-controls="${idCuerpo}">` +
      `<span class="flex items-center">${ICONO_META}Previsión en ${esc(p.nombre)}</span>${abierta ? ICONO_CHEVRON : ICONO_CHEVRON.replace("wi-chevron", "wi-chevron rotate-90")}` +
      `</button>` +
      `<div id="${idCuerpo}" class="wi-cuerpo mt-3 space-y-3${abierta ? "" : " hidden"}">` +
      `<ul class="space-y-2">${filas}</ul>` +
      (conAludes ? `<div class="space-y-1 border-t border-primary-200 dark:border-primary-700 pt-3">${bloqueAludes(z.aludes)}</div>` : "") +
      `<p class="text-sm"><a class="${CLS_ENLACE}" href="${esc(enlace)}">Ver previsión completa</a></p>` +
      `<p class="${CLS_APAGADO}">${notas.map(esc).join(" ")}</p>` +
      `</div>` +
      `</div>`
    );
  }

  private enlazar(): void {
    const boton = this.querySelector<HTMLButtonElement>("button[aria-expanded]");
    const cuerpo = this.querySelector<HTMLElement>(".wi-cuerpo");
    const chevron = this.querySelector<SVGElement>(".wi-chevron");
    if (!boton || !cuerpo) return;
    boton.addEventListener("click", () => {
      const abierto = boton.getAttribute("aria-expanded") === "true";
      boton.setAttribute("aria-expanded", String(!abierto));
      cuerpo.classList.toggle("hidden", abierto);
      chevron?.classList.toggle("rotate-90", abierto);
    });
  }
}

if (!customElements.get("weather-island")) {
  customElements.define("weather-island", WeatherIsland);
}
