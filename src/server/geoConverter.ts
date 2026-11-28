import fs from 'node:fs';
import AdmZip from 'adm-zip';
import { parseXmlAst } from './xmlParser';

export interface GeoFeature {
  name: string;
  description: string;
  geometryType: 'Point' | 'LineString' | 'Polygon';
  coordinates: Array<[number, number, number?]>; // [lon, lat, ele?]
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseKmlCoordString(raw: string): Array<[number, number, number?]> {
  const coords: Array<[number, number, number?]> = [];
  for (const token of raw.trim().split(/\s+/)) {
    if (!token) continue;
    const parts = token.split(',').map((n) => parseFloat(n));
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      coords.push(
        parts.length >= 3 && Number.isFinite(parts[2])
          ? [parts[0], parts[1], parts[2]]
          : [parts[0], parts[1]]
      );
    }
  }
  return coords;
}

function findDescendants(node: ReturnType<typeof parseXmlAst>, tag: string): NonNullable<ReturnType<typeof parseXmlAst>>[] {
  if (!node) return [];
  const results: NonNullable<ReturnType<typeof parseXmlAst>>[] = [];
  const visit = (n: NonNullable<ReturnType<typeof parseXmlAst>>) => {
    if (n.tag.toLowerCase() === tag.toLowerCase()) {
      results.push(n);
    }
    for (const c of n.children) visit(c);
  };
  visit(node);
  return results;
}

function firstChildText(node: NonNullable<ReturnType<typeof parseXmlAst>>, tag: string): string {
  const found = findDescendants(node, tag)[0];
  return found ? found.textParts.join(' ').trim() : '';
}

export function parseGeoFeatures(inputPath: string, fromExt: string): GeoFeature[] {
  if (fromExt === 'KMZ') {
    const zip = new AdmZip(inputPath);
    const kmlEntry =
      zip.getEntry('doc.kml') ||
      zip.getEntries().find((e) => !e.isDirectory && /\.kml$/i.test(e.entryName));
    if (!kmlEntry) {
      throw new Error('KMZ archive does not contain a KML document.');
    }
    return parseKmlText(zip.readAsText(kmlEntry));
  }

  const raw = fs.readFileSync(inputPath, 'utf8');
  if (fromExt === 'KML') {
    return parseKmlText(raw);
  }
  if (fromExt === 'GPX') {
    return parseGpxText(raw);
  }
  return parseGeoJsonText(raw);
}

function parseKmlText(xml: string): GeoFeature[] {
  const ast = parseXmlAst(xml);
  if (!ast) return [];
  const placemarks = findDescendants(ast, 'Placemark');
  const features: GeoFeature[] = [];

  for (const pm of placemarks) {
    const name = firstChildText(pm, 'name') || 'Placemark';
    const description = firstChildText(pm, 'description') || '';
    const hasPoly = findDescendants(pm, 'Polygon').length > 0;
    const hasLine = findDescendants(pm, 'LineString').length > 0;
    const coordNode = findDescendants(pm, 'coordinates')[0];
    const coords = coordNode ? parseKmlCoordString(coordNode.textParts.join(' ')) : [];
    if (coords.length === 0) continue;

    features.push({
      name,
      description,
      geometryType: hasPoly ? 'Polygon' : hasLine || coords.length > 1 ? 'LineString' : 'Point',
      coordinates: coords,
    });
  }
  return features;
}

function parseGpxText(xml: string): GeoFeature[] {
  const ast = parseXmlAst(xml);
  if (!ast) return [];
  const features: GeoFeature[] = [];

  for (const wpt of findDescendants(ast, 'wpt')) {
    const lat = parseFloat(wpt.attributes.lat);
    const lon = parseFloat(wpt.attributes.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const ele = parseFloat(firstChildText(wpt, 'ele'));
    features.push({
      name: firstChildText(wpt, 'name') || 'Waypoint',
      description: firstChildText(wpt, 'desc') || '',
      geometryType: 'Point',
      coordinates: [Number.isFinite(ele) ? [lon, lat, ele] : [lon, lat]],
    });
  }

  for (const trk of findDescendants(ast, 'trk')) {
    const pts = findDescendants(trk, 'trkpt');
    const coords: Array<[number, number, number?]> = [];
    for (const pt of pts) {
      const lat = parseFloat(pt.attributes.lat);
      const lon = parseFloat(pt.attributes.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const ele = parseFloat(firstChildText(pt, 'ele'));
      coords.push(Number.isFinite(ele) ? [lon, lat, ele] : [lon, lat]);
    }
    if (coords.length > 0) {
      features.push({
        name: firstChildText(trk, 'name') || 'Track',
        description: firstChildText(trk, 'desc') || '',
        geometryType: coords.length === 1 ? 'Point' : 'LineString',
        coordinates: coords,
      });
    }
  }

  for (const rte of findDescendants(ast, 'rte')) {
    const pts = findDescendants(rte, 'rtept');
    const coords: Array<[number, number, number?]> = [];
    for (const pt of pts) {
      const lat = parseFloat(pt.attributes.lat);
      const lon = parseFloat(pt.attributes.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      coords.push([lon, lat]);
    }
    if (coords.length > 0) {
      features.push({
        name: firstChildText(rte, 'name') || 'Route',
        description: firstChildText(rte, 'desc') || '',
        geometryType: coords.length === 1 ? 'Point' : 'LineString',
        coordinates: coords,
      });
    }
  }

  return features;
}

function parseGeoJsonText(raw: string): GeoFeature[] {
  const parsed = JSON.parse(raw) as {
    type?: string;
    features?: Array<{
      properties?: Record<string, unknown>;
      geometry?: { type?: string; coordinates?: unknown };
    }>;
    properties?: Record<string, unknown>;
    geometry?: { type?: string; coordinates?: unknown };
    coordinates?: unknown;
  };

  const rawFeatures =
    parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)
      ? parsed.features
      : parsed.type === 'Feature'
        ? [parsed]
        : [{ properties: {}, geometry: parsed }];

  const out: GeoFeature[] = [];
  for (const feat of rawFeatures) {
    const geom = feat.geometry;
    if (!geom || !geom.coordinates) continue;
    const props = feat.properties || {};
    const name = String(props.name || props.title || props.id || `Feature ${out.length + 1}`);
    const description = String(props.description || '');

    if (geom.type === 'Point' && Array.isArray(geom.coordinates)) {
      const c = geom.coordinates as number[];
      if (Number.isFinite(c[0]) && Number.isFinite(c[1])) {
        out.push({
          name,
          description,
          geometryType: 'Point',
          coordinates: [c.length >= 3 && Number.isFinite(c[2]) ? [c[0], c[1], c[2]] : [c[0], c[1]]],
        });
      }
    } else if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
      const coords = (geom.coordinates as number[][])
        .filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]))
        .map((c): [number, number, number?] =>
          c.length >= 3 && Number.isFinite(c[2]) ? [c[0], c[1], c[2]] : [c[0], c[1]]
        );
      if (coords.length > 0) {
        out.push({ name, description, geometryType: 'LineString', coordinates: coords });
      }
    } else if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      const ring = ((geom.coordinates as number[][][])[0] || [])
        .filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]))
        .map((c): [number, number, number?] =>
          c.length >= 3 && Number.isFinite(c[2]) ? [c[0], c[1], c[2]] : [c[0], c[1]]
        );
      if (ring.length > 0) {
        out.push({ name, description, geometryType: 'Polygon', coordinates: ring });
      }
    }
  }
  return out;
}

export function featuresToGeoJson(features: GeoFeature[]): string {
  return JSON.stringify(
    {
      type: 'FeatureCollection',
      features: features.map((f) => ({
        type: 'Feature',
        properties: { name: f.name, ...(f.description ? { description: f.description } : {}) },
        geometry:
          f.geometryType === 'Point'
            ? { type: 'Point', coordinates: f.coordinates[0] || [0, 0] }
            : f.geometryType === 'Polygon'
              ? { type: 'Polygon', coordinates: [f.coordinates] }
              : { type: 'LineString', coordinates: f.coordinates },
      })),
    },
    null,
    2
  );
}

export function featuresToKml(features: GeoFeature[]): string {
  const placemarks = features
    .map((f) => {
      const coordStr = f.coordinates.map((c) => (c.length >= 3 ? `${c[0]},${c[1]},${c[2]}` : `${c[0]},${c[1]},0`)).join(' ');
      const geomXml =
        f.geometryType === 'Point'
          ? `<Point><coordinates>${coordStr}</coordinates></Point>`
          : f.geometryType === 'Polygon'
            ? `<Polygon><outerBoundaryIs><LinearRing><coordinates>${coordStr}</coordinates></LinearRing></outerBoundaryIs></Polygon>`
            : `<LineString><coordinates>${coordStr}</coordinates></LineString>`;
      return `    <Placemark>
      <name>${escapeXml(f.name)}</name>${f.description ? `\n      <description>${escapeXml(f.description)}</description>` : ''}
      ${geomXml}
    </Placemark>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>Convert Bytes Geo Export</name>
${placemarks}
  </Document>
</kml>`;
}

export function featuresToGpx(features: GeoFeature[]): string {
  const wpts: string[] = [];
  const trks: string[] = [];
  for (const f of features) {
    if (f.geometryType === 'Point' && f.coordinates[0]) {
      const [lon, lat, ele] = f.coordinates[0];
      wpts.push(
        `  <wpt lat="${lat}" lon="${lon}">\n    <name>${escapeXml(f.name)}</name>${ele !== undefined ? `\n    <ele>${ele}</ele>` : ''}\n  </wpt>`
      );
    } else if (f.coordinates.length > 0) {
      const pts = f.coordinates
        .map(([lon, lat, ele]) => `      <trkpt lat="${lat}" lon="${lon}">${ele !== undefined ? `<ele>${ele}</ele>` : ''}</trkpt>`)
        .join('\n');
      trks.push(`  <trk>\n    <name>${escapeXml(f.name)}</name>\n    <trkseg>\n${pts}\n    </trkseg>\n  </trk>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Convert Bytes" xmlns="http://www.topografix.com/GPX/1/1">
${[...wpts, ...trks].join('\n')}
</gpx>`;
}

export function featuresToCsv(features: GeoFeature[]): string {
  const lines = ['name,geometry_type,longitude,latitude,elevation,description'];
  for (const f of features) {
    for (const [lon, lat, ele] of f.coordinates) {
      const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
      lines.push(`${esc(f.name)},${f.geometryType},${lon},${lat},${ele ?? ''},${esc(f.description)}`);
    }
  }
  return lines.join('\n');
}

export function featuresToTextSummary(features: GeoFeature[]): string {
  if (features.length === 0) return 'Empty geographic dataset.';
  return features
    .map(
      (f, i) =>
        `${i + 1}. ${f.name} (${f.geometryType}, ${f.coordinates.length} point${f.coordinates.length === 1 ? '' : 's'}): ` +
        f.coordinates.map(([lon, lat]) => `[${lon.toFixed(5)}, ${lat.toFixed(5)}]`).join(' -> ')
    )
    .join('\n');
}

export function featuresToSvg(features: GeoFeature[]): string {
  const allPts = features.flatMap((f) => f.coordinates);
  if (allPts.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500"><rect width="800" height="500" fill="#ffffff"/></svg>`;
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [lon, lat] of allPts) {
    minX = Math.min(minX, lon);
    maxX = Math.max(maxX, lon);
    minY = Math.min(minY, lat);
    maxY = Math.max(maxY, lat);
  }
  const spanX = Math.max(maxX - minX, 0.01);
  const spanY = Math.max(maxY - minY, 0.01);
  const w = 800;
  const h = 500;
  const pad = 50;
  const mapX = (lon: number) => pad + ((lon - minX) / spanX) * (w - pad * 2);
  const mapY = (lat: number) => h - pad - ((lat - minY) / spanY) * (h - pad * 2);

  const elements: string[] = [];
  for (const f of features) {
    if (f.geometryType === 'Point' && f.coordinates[0]) {
      const cx = mapX(f.coordinates[0][0]);
      const cy = mapY(f.coordinates[0][1]);
      elements.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6" fill="#b5302d" />`);
    } else if (f.coordinates.length > 0) {
      const ptsStr = f.coordinates.map(([lon, lat]) => `${mapX(lon).toFixed(1)},${mapY(lat).toFixed(1)}`).join(' ');
      if (f.geometryType === 'Polygon') {
        elements.push(`<polygon points="${ptsStr}" fill="#b5302d22" stroke="#b5302d" stroke-width="2.5" />`);
      } else {
        elements.push(`<polyline points="${ptsStr}" fill="none" stroke="#1e293b" stroke-width="2.5" />`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#ffffff"/>
  ${elements.join('\n  ')}
</svg>`;
}
