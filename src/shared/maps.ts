import { ArenaShape, MapDefinition, MapId } from './types';

export const VOID_CELL = -2;

export const MAPS: MapDefinition[] = [
  {
    id: 'ocean',
    name: 'Lagoon Reef',
    subtitle: 'Sunlit turquoise ocean photo skin',
    defaultShape: 'circle',
    photoUrl: '/src/assets/images/map_turquoise_water_1796029372291.jpg',
    baseBgLight: '#0E7490',
    baseBgDark: '#083344',
    gridColorLight: 'rgba(255, 255, 255, 0.13)',
    gridColorDark: 'rgba(255, 255, 255, 0.1)',
    borderColor: '#38BDF8',
  },
  {
    id: 'desert',
    name: 'Sahara Dunes',
    subtitle: 'Golden wind-rippled sand photo skin',
    defaultShape: 'hexagon',
    photoUrl: '/src/assets/images/map_desert_dunes_1796029353124.jpg',
    baseBgLight: '#D97706',
    baseBgDark: '#78350F',
    gridColorLight: 'rgba(120, 53, 15, 0.12)',
    gridColorDark: 'rgba(254, 243, 199, 0.1)',
    borderColor: '#F59E0B',
  },
  {
    id: 'glacier',
    name: 'Arctic Glacier',
    subtitle: 'Crisp snowfield & glacial ice photo skin',
    defaultShape: 'diamond',
    photoUrl: '/src/assets/images/map_alpine_glacier_1796029353699.jpg',
    baseBgLight: '#E0F2FE',
    baseBgDark: '#0C4A6E',
    gridColorLight: 'rgba(14, 116, 144, 0.11)',
    gridColorDark: 'rgba(186, 230, 253, 0.1)',
    borderColor: '#0EA5E9',
  },
  {
    id: 'studio',
    name: 'Drafting Studio',
    subtitle: 'Clean architectural paper & ink arena',
    defaultShape: 'stadium',
    baseBgLight: '#F8FAFC',
    baseBgDark: '#0F172A',
    gridColorLight: 'rgba(15, 23, 42, 0.06)',
    gridColorDark: 'rgba(148, 163, 184, 0.08)',
    borderColor: '#EF4444',
  },
  {
    id: 'obsidian',
    name: 'Cyber Circuit',
    subtitle: 'High-contrast dark tactical blueprint',
    defaultShape: 'star',
    baseBgLight: '#1E293B',
    baseBgDark: '#090D16',
    gridColorLight: 'rgba(56, 189, 248, 0.12)',
    gridColorDark: 'rgba(56, 189, 248, 0.12)',
    borderColor: '#38BDF8',
    isDarkDefault: true,
  },
  {
    id: 'caldera',
    name: 'Crimson Caldera',
    subtitle: 'Volcanic basalt slate with ember border',
    defaultShape: 'random',
    baseBgLight: '#291D1E',
    baseBgDark: '#1A1113',
    gridColorLight: 'rgba(249, 115, 22, 0.11)',
    gridColorDark: 'rgba(249, 115, 22, 0.11)',
    borderColor: '#F97316',
    isDarkDefault: true,
  },
  {
    id: 'meadow',
    name: 'Emerald Meadow',
    subtitle: 'Lush botanical turf drafting field',
    defaultShape: 'circle',
    baseBgLight: '#ECFDF5',
    baseBgDark: '#064E3B',
    gridColorLight: 'rgba(5, 150, 105, 0.11)',
    gridColorDark: 'rgba(167, 243, 208, 0.1)',
    borderColor: '#10B981',
  },
  {
    id: 'cosmos',
    name: 'Twilight Cosmos',
    subtitle: 'Deep indigo astronomical star chart',
    defaultShape: 'random',
    baseBgLight: '#1E1B4B',
    baseBgDark: '#0F0D2E',
    gridColorLight: 'rgba(167, 139, 250, 0.12)',
    gridColorDark: 'rgba(167, 139, 250, 0.12)',
    borderColor: '#A855F7',
    isDarkDefault: true,
  },
];

export const ARENA_SHAPES: Array<{ id: ArenaShape; label: string }> = [
  { id: 'circle', label: 'Circle' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'stadium', label: 'Stadium' },
  { id: 'star', label: 'Starburst' },
  { id: 'random', label: 'Random Shape' },
  { id: 'square', label: 'Square' },
];

export function getMapById(id: string): MapDefinition {
  return MAPS.find((m) => m.id === id) || MAPS[0];
}

export function isPointInsideShape(
  nx: number, // normalized [-1..1]
  ny: number, // normalized [-1..1]
  shape: ArenaShape,
  seed: number
): boolean {
  const margin = 0.94;
  if (Math.abs(nx) > margin || Math.abs(ny) > margin) return false;

  switch (shape) {
    case 'square':
      return true;
    case 'circle':
      return nx * nx + ny * ny <= margin * margin;
    case 'diamond':
      return Math.abs(nx) + Math.abs(ny) <= 1.06;
    case 'hexagon': {
      const ax = Math.abs(nx);
      const ay = Math.abs(ny);
      return ay <= 0.84 && ax * 0.866 + ay * 0.5 <= 0.86;
    }
    case 'stadium': {
      // Pill / oval stadium stretched horizontally
      const rx = 0.94;
      const ry = 0.72;
      const dx = Math.max(0, Math.abs(nx) - (rx - ry));
      return dx * dx + ny * ny <= ry * ry;
    }
    case 'star': {
      const r = Math.hypot(nx, ny);
      const theta = Math.atan2(ny, nx);
      const maxR = 0.77 + 0.17 * Math.cos(6 * theta);
      return r <= maxR;
    }
    case 'random': {
      const r = Math.hypot(nx, ny);
      const theta = Math.atan2(ny, nx);
      const k1 = 3 + (seed % 3); // 3, 4, or 5 lobes
      const k2 = 5 + (seed % 2);
      const p1 = (seed * 1.37) % (Math.PI * 2);
      const p2 = (seed * 2.71) % (Math.PI * 2);
      const maxR = 0.78 + 0.12 * Math.cos(k1 * theta + p1) + 0.06 * Math.sin(k2 * theta + p2);
      return r <= maxR;
    }
  }
}

export function applyArenaShape(
  shape: ArenaShape,
  seed: number,
  territory: Int16Array,
  gridW: number,
  gridH: number
): number {
  let playableCount = 0;
  const halfW = gridW / 2;
  const halfH = gridH / 2;

  for (let gy = 0; gy < gridH; gy++) {
    const ny = (gy + 0.5 - halfH) / halfH;
    for (let gx = 0; gx < gridW; gx++) {
      const nx = (gx + 0.5 - halfW) / halfW;
      const idx = gy * gridW + gx;
      if (isPointInsideShape(nx, ny, shape, seed)) {
        territory[idx] = 0;
        playableCount++;
      } else {
        territory[idx] = VOID_CELL;
      }
    }
  }
  return Math.max(1, playableCount);
}
