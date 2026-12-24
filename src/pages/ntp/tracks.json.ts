import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseGPXString, simplifyTrack, toCoordinate } from '@/utils/gpx-parser';

const TOLERANCE_METERS = 5;

// Líneas simplificadas de todas las rutas para el mapa 3D, indexadas por nombre de archivo GPX.
export function GET() {
  const gpxDirectory = join(process.cwd(), 'public', 'gpx');
  const index = JSON.parse(readFileSync(join(gpxDirectory, 'index.json'), 'utf8')) as { file: string }[];

  const tracks = Object.fromEntries(index.map(({ file }) => {
    const { tracks } = parseGPXString(readFileSync(join(gpxDirectory, file), 'utf8'));
    const lines = tracks
      .map((track) => simplifyTrack(track.points, TOLERANCE_METERS).map((point) => {
        const [lat, lon] = toCoordinate(point);
        return [lon, lat];
      }))
      .filter((line) => line.length > 1);
    return [file, lines];
  }));

  return new Response(JSON.stringify(tracks), {
    headers: { 'Content-Type': 'application/json' },
  });
}
