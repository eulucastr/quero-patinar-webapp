import type { StyleSpecification } from 'maplibre-gl';
import { useEffect, useState } from 'react';
import type { GeometryCollection, Topology } from 'topojson-specification';

// Estilos gratuitos do OpenFreeMap (sem chave). Dá para trocar pelas variáveis VITE_MAP_STYLE_*.
const STYLE_URLS = {
  light: import.meta.env.VITE_MAP_STYLE_LIGHT || 'https://tiles.openfreemap.org/styles/liberty',
  dark: import.meta.env.VITE_MAP_STYLE_DARK || 'https://tiles.openfreemap.org/styles/dark',
};

const cache = new Map<string, Promise<StyleSpecification>>();

/**
 * Mapa simplificado que vem junto com o app (contornos dos países, Natural Earth).
 * Usado quando não há mapa local nem resposta do servidor de mapas.
 */
async function offlineStyle(dark: boolean): Promise<StyleSpecification> {
  const [{ feature, mesh }, { default: topology }] = await Promise.all([
    import('topojson-client'),
    import('world-atlas/countries-50m.json'),
  ]);
  const world = topology as unknown as Topology<{ countries: GeometryCollection }>;
  return {
    version: 8,
    sources: {
      land: {
        type: 'geojson',
        data: feature(world, world.objects.countries),
        attribution: 'Mapa offline · Natural Earth',
      },
      borders: { type: 'geojson', data: mesh(world, world.objects.countries, (a, b) => a !== b) },
    },
    layers: [
      { id: 'water', type: 'background', paint: { 'background-color': dark ? '#1b2533' : '#aad3df' } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': dark ? '#2a2a30' : '#f2efe9' } },
      {
        id: 'borders',
        type: 'line',
        source: 'borders',
        paint: { 'line-color': dark ? '#4a4a55' : '#b9a8b9', 'line-width': 1 },
      },
    ],
  };
}

const LOCAL_ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank">© colaboradores do OpenStreetMap</a> | ' +
  '<a href="https://esa-worldcover.org/" target="_blank">© ESA WorldCover project 2020 / Contains modified Copernicus Sentinel data (2020) processed by ESA WorldCover consortium</a>';

let pmtilesReady: Promise<void> | null = null;

/** Deixa o MapLibre ler endereços pmtiles:// (uma vez só). */
function registerPmtiles() {
  pmtilesReady ??= Promise.all([import('pmtiles'), import('maplibre-gl')]).then(([{ Protocol }, { addProtocol }]) => {
    addProtocol('pmtiles', new Protocol().tile);
  });
  return pmtilesReady;
}

/**
 * Só no desenvolvimento: o mapa completo da pasta .local-map (PMTiles no esquema da Protomaps,
 * como os do Carcará), servido pelo Vite. null se a pasta não tiver nenhum arquivo .pmtiles.
 */
async function localStyle(dark: boolean): Promise<StyleSpecification | null> {
  if (!import.meta.env.DEV) return null;
  try {
    const { tiles } = (await (await fetch('/local-map/manifest.json')).json()) as { tiles: string[] };
    // Um arquivo por vez: o de um estado, se houver; senão o de base.
    const file = tiles.find((name) => !name.includes('base')) ?? tiles[0];
    if (!file) return null;
    const [{ layers, namedFlavor }] = await Promise.all([import('@protomaps/basemaps'), registerPmtiles()]);
    const flavor = dark ? 'dark' : 'light';
    const base = `${window.location.origin}/local-map`;
    return {
      version: 8,
      glyphs: `${base}/fonts/{fontstack}/{range}.pbf`,
      sprite: `${base}/sprites/v4/${flavor}`,
      sources: {
        protomaps: {
          type: 'vector',
          url: `pmtiles://${base}/tiles/${encodeURIComponent(file)}`,
          attribution: LOCAL_ATTRIBUTION,
        },
      },
      layers: layers('protomaps', namedFlavor(flavor), { lang: 'pt' }),
    };
  } catch {
    return null;
  }
}

async function remoteStyle(dark: boolean): Promise<StyleSpecification | null> {
  try {
    const response = await fetch(dark ? STYLE_URLS.dark : STYLE_URLS.light, { signal: AbortSignal.timeout(5000) });
    return response.ok ? ((await response.json()) as StyleSpecification) : null;
  } catch {
    return null;
  }
}

/**
 * Ordem: o mapa online (OpenFreeMap) sempre primeiro; sem internet, o mapa local da pasta .local-map
 * (só no desenvolvimento); sem nenhum dos dois, o mapa simplificado embutido.
 */
function load(dark: boolean) {
  const key = dark ? 'dark' : 'light';
  let style = cache.get(key);
  if (!style) {
    style = (async () => (await remoteStyle(dark)) ?? (await localStyle(dark)) ?? offlineStyle(dark))();
    cache.set(key, style);
  }
  return style;
}

/** Estilo do mapa para o tema atual. null enquanto carrega. */
export function useMapStyle(dark: boolean) {
  const [loaded, setLoaded] = useState<{ dark: boolean; style: StyleSpecification } | null>(null);

  useEffect(() => {
    let active = true;
    load(dark).then((style) => active && setLoaded({ dark, style }));
    return () => {
      active = false;
    };
  }, [dark]);

  return loaded?.dark === dark ? loaded.style : null;
}
