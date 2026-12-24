interface GPXPoint {
  lat: number;
  lon: number;
  ele?: number;
}

interface GPXTrack {
  name?: string;
  points: GPXPoint[];
}

interface ParsedGPX {
  tracks: GPXTrack[];
  points: GPXPoint[];
  bounds?: {
    minLat: number;
    maxLat: number;
    minLon: number;
    maxLon: number;
  };
}

function parseGPXString(gpxString: string): ParsedGPX {
  const tracks: GPXTrack[] = [];
  const allPoints: GPXPoint[] = [];

  // Simple regex-based parsing for server-side
  const trkRegex = /<(trk|rte)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g;
  const pointRegex = /<(trkpt|rtept)\s([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
  const latRegex = /\blat=["']([^"']+)["']/;
  const lonRegex = /\blon=["']([^"']+)["']/;
  const eleRegex = /<ele>([^<]+)<\/ele>/;
  const nameRegex = /<name>([^<]+)<\/name>/;

  let trkMatch;
  while ((trkMatch = trkRegex.exec(gpxString)) !== null) {
    const trkContent = trkMatch[2];
    const nameMatch = nameRegex.exec(trkContent);
    const trackName = nameMatch ? nameMatch[1] : 'Track';

    const points: GPXPoint[] = [];
    for (const [, , attributes, pointContent = ''] of trkContent.matchAll(pointRegex)) {
      const lat = parseFloat(latRegex.exec(attributes)?.[1] ?? '');
      const lon = parseFloat(lonRegex.exec(attributes)?.[1] ?? '');
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const eleMatch = eleRegex.exec(pointContent);
      const ele = eleMatch ? parseFloat(eleMatch[1]) : undefined;

      const point: GPXPoint = { lat, lon, ...(ele !== undefined && { ele }) };
      points.push(point);
      allPoints.push(point);
    }

    if (points.length > 0) {
      tracks.push({ name: trackName, points });
    }
  }

  // Calculate bounds
  let bounds: ParsedGPX['bounds'] | undefined;
  if (allPoints.length > 0) {
    const lats = allPoints.map((p) => p.lat);
    const lons = allPoints.map((p) => p.lon);

    bounds = {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLon: Math.min(...lons),
      maxLon: Math.max(...lons),
    };
  }

  return {
    tracks,
    points: allPoints,
    bounds,
  };
}

function calculateCenterAndZoom(bounds: ParsedGPX['bounds']): { center: [number, number]; zoom: number } {
  if (!bounds) {
    return { center: [42.145, -0.401], zoom: 10 };
  }

  const centerLat = (bounds.minLat + bounds.maxLat) / 2;
  const centerLon = (bounds.minLon + bounds.maxLon) / 2;

  // Calculate zoom level based on bounds
  const latDiff = bounds.maxLat - bounds.minLat;
  const lonDiff = bounds.maxLon - bounds.minLon;
  const maxDiff = Math.max(latDiff, lonDiff);

  let zoom = 10;
  if (maxDiff < 0.01) zoom = 15;
  else if (maxDiff < 0.05) zoom = 14;
  else if (maxDiff < 0.1) zoom = 13;
  else if (maxDiff < 0.25) zoom = 12;
  else if (maxDiff < 0.5) zoom = 11;

  return { center: [centerLat, centerLon], zoom };
}

/** Douglas-Peucker: quita los puntos que se desvían menos de `toleranceMeters` de la línea. */
function simplifyTrack(points: GPXPoint[], toleranceMeters: number): GPXPoint[] {
  if (points.length < 3) return points;

  const metersPerDegree = 111_320;
  const lonScale = metersPerDegree * Math.cos((points[0].lat * Math.PI) / 180);
  const xy = points.map((p) => [p.lon * lonScale, p.lat * metersPerDegree]);
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;

  const pending: [number, number][] = [[0, points.length - 1]];
  let range;
  while ((range = pending.pop())) {
    const [first, last] = range;
    const [ax, ay] = xy[first];
    const dx = xy[last][0] - ax;
    const dy = xy[last][1] - ay;
    const lengthSquared = dx * dx + dy * dy;
    let farthest = -1;
    let maxDistance = toleranceMeters;

    for (let i = first + 1; i < last; i += 1) {
      const px = xy[i][0] - ax;
      const py = xy[i][1] - ay;
      // Distancia al segmento, no a la recta: en ida y vuelta el extremo queda fuera de él
      const t = lengthSquared ? Math.max(0, Math.min(1, (px * dx + py * dy) / lengthSquared)) : 0;
      const distance = Math.hypot(px - t * dx, py - t * dy);
      if (distance > maxDistance) {
        maxDistance = distance;
        farthest = i;
      }
    }

    if (farthest !== -1) {
      keep[farthest] = 1;
      pending.push([first, farthest], [farthest, last]);
    }
  }

  return points.filter((_, i) => keep[i]);
}

/** [lat, lon] con 5 decimales (~1 m). */
function toCoordinate({ lat, lon }: GPXPoint): [number, number] {
  return [Number(lat.toFixed(5)), Number(lon.toFixed(5))];
}

export { parseGPXString, calculateCenterAndZoom, simplifyTrack, toCoordinate, type ParsedGPX, type GPXPoint };

