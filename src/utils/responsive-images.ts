import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type ImageIndex = Record<string, { width: number; variants: number[] }>;

/** Ancho con el que se pinta cada tipo de imagen: el navegador elige la versión a partir de él. */
export const IMAGE_SIZES = {
  content: '(max-width: 1200px) 100vw, 1134px',
  grid: '(max-width: 1200px) 50vw, 567px',
  card: '(max-width: 850px) 100vw, 800px',
  // Miniaturas cuadradas: una foto apaisada recortada a 96px de alto mide más de ancho
  thumbnail: '160px',
} as const;

let index: ImageIndex | undefined;

function getIndex(): ImageIndex {
  if (!index) {
    try {
      index = JSON.parse(readFileSync(join(process.cwd(), 'node_modules/.cache/responsive-images.json'), 'utf8')) as ImageIndex;
    } catch {
      index = {}; // Sin índice se usa la imagen original
    }
  }
  return index;
}

/** srcset con las versiones de scripts/generate-responsive-images.mjs, o undefined si no hay. */
export function getSrcSet(src: string | null | undefined): string | undefined {
  if (!src?.startsWith('/') || src.startsWith('//')) return undefined;

  const base = (import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '');
  const path = src.startsWith(`${base}/`) ? src.slice(base.length + 1) : src.slice(1);
  let file = path;
  try {
    file = decodeURI(path);
  } catch {
    // Nombre con un % literal
  }

  const image = getIndex()[file];
  if (!image?.variants.length) return undefined;

  const toUrl = (name: string) => `${base}/${encodeURI(name).replace(/[,#?]/g, encodeURIComponent)}`;
  const candidates = image.variants.map((width) => `${toUrl(`responsive/${file}-${width}.webp`)} ${width}w`);
  // Las fotos muy grandes se quedan en la versión mayor; el original solo se abre en el visor
  if (!image.variants.includes(1600)) candidates.push(`${toUrl(file)} ${image.width}w`);
  return candidates.join(', ');
}

/** La versión más grande (hasta 1600px), para fondos CSS; si no hay, la original. */
export function getLargestVersion(src: string): string {
  return getSrcSet(src)?.split(', ').at(-1)?.split(' ')[0] ?? src;
}

/** Atributos para <img>. */
export function responsiveImage(src: string | null | undefined, sizes: string) {
  const srcset = getSrcSet(src);
  return srcset ? { srcset, sizes } : {};
}

/** Atributos para <link rel="preload" as="image">: deben coincidir con los de su <img>. */
export function responsivePreload(src: string | null | undefined, sizes: string) {
  const srcset = getSrcSet(src);
  return srcset ? { imagesrcset: srcset, imagesizes: sizes } : {};
}
