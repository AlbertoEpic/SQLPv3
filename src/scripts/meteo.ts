export type Fuente = "aemet" | "open-meteo";

export interface DiaPrevision {
  fecha: string;
  tMax: number | null;
  tMin: number | null;
  cielo: { codigo: string; descripcion: string } | null;
  probPrecipitacion: number | null;
  cotaNieve: number | null;
  isocero: { metros: number; fuente: Fuente } | null;
}

export interface PuntoPrevision {
  id: string;
  nombre: string;
  dias: DiaPrevision[];
}

export interface Aludes {
  estado: "activa" | "finalizada" | "desconocido";
  elaborado: string | null;
  obsoleto: boolean;
  boletinUrl: string;
  fuente: "AEMET";
}

export interface ZonaPrevision {
  zona: string;
  nombre: string;
  altaMontana: boolean;
  actualizado: string;
  puntos: PuntoPrevision[];
  aludes: Aludes | null;
  atribucion: string;
}

const params = new URLSearchParams(window.location.search);
let zonaActual = params.get('zona') || '';
let puntoActual = params.get('punto') || '';

const selectZona = document.getElementById('zona-select') as HTMLSelectElement;
const selectPunto = document.getElementById('punto-select') as HTMLSelectElement;
const estadoCarga = document.getElementById('estado-carga')!;
const estadoError = document.getElementById('estado-error')!;
const contenedorDias = document.getElementById('contenedor-dias')!;
const contenedorAludes = document.getElementById('contenedor-aludes')!;
const seccionAludes = document.getElementById('seccion-aludes')!;
const atribucion = document.getElementById('atribucion')!;
const avisoActualizacion = document.getElementById('aviso-actualizacion')!;

let zonasData: Array<{ zona: string; nombre: string }> = [];
let zonaActualData: ZonaPrevision | null = null;

function escaparHtml(texto: string): string {
  const div = document.createElement('div');
  div.textContent = texto;
  return div.innerHTML;
}

function mostrarCarga(mensaje: string) {
  estadoCarga.textContent = mensaje;
  estadoError.textContent = '';
}

function mostrarError(mensaje: string) {
  estadoError.textContent = mensaje;
  estadoCarga.textContent = '';
}

function sincronizarUrl() {
  const params = new URLSearchParams();
  if (zonaActual) params.set('zona', zonaActual);
  if (puntoActual) params.set('punto', puntoActual);
  const nuevaUrl = params.toString() ? `?${params.toString()}` : '/';
  window.history.replaceState(null, '', nuevaUrl);
}

async function cargarZonas() {
  try {
    mostrarCarga('Cargando zonas...');
    const res = await fetch('/api/meteo/zonas');
    if (!res.ok) throw new Error(`Error ${res.status}`);
    
    const zonas: Array<{ zona: string; nombre: string }> = await res.json();
    zonasData = zonas;
    
    selectZona.innerHTML = '<option value="">Selecciona una zona</option>';
    for (const z of zonas) {
      const option = document.createElement('option');
      option.value = z.zona;
      option.textContent = z.nombre;
      selectZona.appendChild(option);
    }
    
    if (zonaActual) {
      selectZona.value = zonaActual;
      await cargarPuntos(zonaActual);
    } else {
      estadoCarga.textContent = '';
    }
  } catch (err) {
    mostrarError(`Error al cargar zonas: ${err instanceof Error ? err.message : 'Error desconocido'}`);
  }
}

async function cargarPuntos(zonaId: string) {
  try {
    if (!zonaId) {
      selectPunto.innerHTML = '<option value="">Selecciona una zona primero</option>';
      selectPunto.disabled = true;
      contenedorDias.innerHTML = '';
      seccionAludes.classList.add('hidden');
      return;
    }

    mostrarCarga('Cargando puntos...');
    zonaActual = zonaId;
    puntoActual = '';
    sincronizarUrl();
    
    selectPunto.disabled = true;
    
    const res = await fetch(`/api/meteo?zona=${encodeURIComponent(zonaId)}`);
    if (!res.ok) throw new Error(`Error ${res.status}`);
    
    const datos: ZonaPrevision = await res.json();
    zonaActualData = datos;
    const { puntos, aludes, actualizado, atribucion: attr } = datos;
    
    selectPunto.innerHTML = '<option value="">Selecciona un punto</option>';
    for (const p of puntos) {
      const option = document.createElement('option');
      option.value = p.id;
      option.textContent = p.nombre;
      selectPunto.appendChild(option);
    }
    
    selectPunto.disabled = false;
    
    if (puntoActual && puntos.some(p => p.id === puntoActual)) {
      selectPunto.value = puntoActual;
      mostrarDias(puntos.find(p => p.id === puntoActual)!);
    } else {
      contenedorDias.innerHTML = '';
      estadoCarga.textContent = '';
    }
    
    if (attr) {
      atribucion.textContent = '';
      atribucion.appendChild(document.createTextNode(`Datos: ${attr}`));
    }
    
    const ahora = new Date().getTime();
    const actualizadoMs = new Date(actualizado).getTime();
    const diferencia = (ahora - actualizadoMs) / (1000 * 60 * 60);
    if (diferencia > 12) {
      avisoActualizacion.classList.remove('hidden');
      avisoActualizacion.textContent = '';
      avisoActualizacion.appendChild(document.createTextNode(`⚠️ Los datos no se actualizaban desde hace ${Math.floor(diferencia)} horas`));
    } else {
      avisoActualizacion.classList.add('hidden');
    }
    
    mostrarAludes(aludes, datos.altaMontana);
    
  } catch (err) {
    mostrarError(`Error al cargar puntos: ${err instanceof Error ? err.message : 'Error desconocido'}`);
  }
}

function mostrarAludes(aludes: Aludes | null, altaMontana: boolean) {
  if (!altaMontana || !aludes) {
    seccionAludes.classList.add('hidden');
    return;
  }
  
  seccionAludes.classList.remove('hidden');
  contenedorAludes.innerHTML = '';
  
  if (aludes.estado === 'finalizada') {
    return;
  }
  
  const tarjeta = document.createElement('div');
  tarjeta.className = 'bg-white dark:bg-primary-900 rounded-xl border border-primary-200 dark:border-primary-700 shadow-lg p-6';
  
  const titulo = document.createElement('h3');
  titulo.className = 'text-lg font-bold text-primary-900 dark:text-primary-50 mb-3';
  titulo.textContent = 'Aludes';
  tarjeta.appendChild(titulo);
  
  if (aludes.estado === 'activa' && aludes.elaborado) {
    const fechaStr = aludes.elaborado.split('-').reverse().join('/');
    const fechaP = document.createElement('p');
    fechaP.className = 'text-primary-600 dark:text-primary-300 mb-2';
    fechaP.textContent = '';
    fechaP.appendChild(document.createTextNode(`Boletín elaborado: ${fechaStr}`));
    tarjeta.appendChild(fechaP);
    
    if (aludes.obsoleto) {
      const avisoObsoleto = document.createElement('p');
      avisoObsoleto.className = 'text-orange-600 dark:text-orange-400 text-sm mb-2';
      avisoObsoleto.textContent = '';
      avisoObsoleto.appendChild(document.createTextNode('⚠️ Este boletín puede estar obsoleto'));
      tarjeta.appendChild(avisoObsoleto);
    }
  } else if (aludes.estado === 'desconocido') {
    const p = document.createElement('p');
    p.className = 'text-primary-600 dark:text-primary-300 mb-2';
    p.textContent = '';
    p.appendChild(document.createTextNode('Estado desconocido'));
    tarjeta.appendChild(p);
  }
  
  const enlace = document.createElement('a');
  enlace.href = aludes.boletinUrl;
  enlace.target = '_blank';
  enlace.className = 'text-highlight-600 dark:text-highlight-400 hover:text-highlight-700 dark:hover:text-highlight-300 underline';
  enlace.textContent = '';
  enlace.appendChild(document.createTextNode('Ver boletín oficial'));
  tarjeta.appendChild(enlace);
  
  contenedorAludes.appendChild(tarjeta);
}

function mostrarDias(punto: PuntoPrevision) {
  contenedorDias.innerHTML = '';
  estadoCarga.textContent = '';
  estadoError.textContent = '';
  
  const dias = punto.dias.slice(0, 7);
  
  for (const dia of dias) {
    const tarjeta = document.createElement('div');
    tarjeta.className = 'bg-white dark:bg-primary-900 rounded-xl border border-primary-200 dark:border-primary-700 shadow-lg p-4';
    
    const fecha = document.createElement('h3');
    fecha.className = 'text-lg font-bold text-primary-900 dark:text-primary-50 mb-3';
    fecha.textContent = '';
    const fechaFormatada = new Date(dia.fecha + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    fecha.appendChild(document.createTextNode(fechaFormatada));
    tarjeta.appendChild(fecha);
    
    const contenido = document.createElement('div');
    contenido.className = 'space-y-2 text-sm text-primary-600 dark:text-primary-300';
    
    if (dia.tMax !== null || dia.tMin !== null) {
      const temp = document.createElement('p');
      temp.textContent = '';
      const tMaxStr = dia.tMax !== null ? `${dia.tMax}°` : '—';
      const tMinStr = dia.tMin !== null ? `${dia.tMin}°` : '—';
      temp.appendChild(document.createTextNode(`Temperatura: ${tMaxStr} / ${tMinStr}`));
      contenido.appendChild(temp);
    }
    
    if (dia.cielo?.descripcion) {
      const cielo = document.createElement('p');
      cielo.textContent = '';
      cielo.appendChild(document.createTextNode(`Cielo: ${dia.cielo.descripcion}`));
      contenido.appendChild(cielo);
    }
    
    if (dia.probPrecipitacion !== null) {
      const prob = document.createElement('p');
      prob.textContent = '';
      prob.appendChild(document.createTextNode(`Precipitación: ${dia.probPrecipitacion}%`));
      contenido.appendChild(prob);
    }
    
    if (dia.cotaNieve !== null) {
      const cota = document.createElement('p');
      cota.textContent = '';
      cota.appendChild(document.createTextNode(`Cota nieve: ${dia.cotaNieve}m`));
      contenido.appendChild(cota);
    }
    
    if (dia.isocero) {
      const iso = document.createElement('p');
      iso.textContent = '';
      let textoIso = `Isocero: ${dia.isocero.metros}m`;
      if (dia.isocero.fuente === 'open-meteo') {
        textoIso += '*';
      }
      iso.appendChild(document.createTextNode(textoIso));
      contenido.appendChild(iso);
    }
    
    tarjeta.appendChild(contenido);
    contenedorDias.appendChild(tarjeta);
  }
  
  if (dias.some(d => d.isocero?.fuente === 'open-meteo')) {
    const nota = document.createElement('p');
    nota.className = 'col-span-full text-xs text-primary-600 dark:text-primary-300 mt-2';
    nota.textContent = '';
    nota.appendChild(document.createTextNode('* Isocero estimado con Open-Meteo, no oficial'));
    contenedorDias.appendChild(nota);
  }
}

selectZona.addEventListener('change', (e) => {
  const zonaId = (e.target as HTMLSelectElement).value;
  cargarPuntos(zonaId);
});

selectPunto.addEventListener('change', (e) => {
  const puntoId = (e.target as HTMLSelectElement).value;
  if (!puntoId || !zonaActualData) return;
  
  puntoActual = puntoId;
  sincronizarUrl();
  
  const punto = zonaActualData.puntos.find(p => p.id === puntoId);
  if (punto) {
    mostrarDias(punto);
  }
});

export async function inicializarMeteo() {
  await cargarZonas();
}
