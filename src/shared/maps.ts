import { ArenaShape, MapDefinition, MapId } from './types';

export const VOID_CELL = -2;

export const MAPS: MapDefinition[] = [
  {
    id: 'ocean',
    name: 'Aqueous Earth',
    subtitle: 'Sunlit turquoise reefs & swirling cloud oceans',
    planetName: 'Aqueous Prime',
    planetType: 'Oceanic World',
    planetDescription:
      'A sapphire waterworld banded by sunlit coral atolls and drifting cumulus storms. Wide open reef currents let territories expand cleanly at full glide.',
    planetGravity: '1.00 g',
    planetTemp: '+22°C',
    planetVisual: {
      biome: 'ocean',
      primary: '#0284C7',
      secondary: '#14B8A6',
      accent: '#BAE6FD',
      atmosphere: '#38BDF8',
      axialTilt: 0.22,
      radius: 1.04,
      hasMoon: true,
    },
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
    name: 'Desert Dunes',
    subtitle: 'Golden Arrakis sand seas & canyon ridges',
    planetName: 'Arrakis Dunes',
    planetType: 'Arid Desert Planet',
    planetDescription:
      'Endless wind-sculpted ochre dunes shimmering beneath twin desert suns. Sharp hexagonal dust bowls reward bold territory loops across open sand.',
    planetGravity: '0.88 g',
    planetTemp: '+46°C',
    planetVisual: {
      biome: 'desert',
      primary: '#D97706',
      secondary: '#F59E0B',
      accent: '#FDE68A',
      atmosphere: '#FB923C',
      axialTilt: 0.15,
      radius: 0.96,
    },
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
    name: 'Ice Europa',
    subtitle: 'Crystalline glacial plains & sapphire fissures',
    planetName: 'Cryo Europa',
    planetType: 'Glacial Ice World',
    planetDescription:
      'A gleaming polar world locked in cobalt glaciers and mirror-smooth frost sheets. High-contrast crystal trenches make enemy trails stand out clearly.',
    planetGravity: '0.76 g',
    planetTemp: '-64°C',
    planetVisual: {
      biome: 'ice',
      primary: '#E0F2FE',
      secondary: '#38BDF8',
      accent: '#FFFFFF',
      atmosphere: '#7DD3FC',
      axialTilt: 0.28,
      radius: 0.94,
      hasMoon: true,
    },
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
    name: 'Saturn Rings',
    subtitle: 'Golden banded gas giant with orbiting ice rings',
    planetName: 'Saturnus IX',
    planetType: 'Ringed Gas Giant',
    planetDescription:
      'A luminous ivory-and-gold gas giant crowned by sweeping crystalline rings. Cloud jet streams frame an airy stadium arena built for fast sweeps.',
    planetGravity: '1.07 g',
    planetTemp: '-138°C',
    planetVisual: {
      biome: 'saturn',
      primary: '#F3D08A',
      secondary: '#C98A42',
      accent: '#FFF3D1',
      atmosphere: '#FBBF24',
      hasRings: true,
      ringColor: '#FDE68A',
      axialTilt: 0.44,
      radius: 1.15,
      hasMoon: true,
    },
    defaultShape: 'stadium',
    baseBgLight: '#F8F5EE',
    baseBgDark: '#16131D',
    gridColorLight: 'rgba(180, 120, 40, 0.09)',
    gridColorDark: 'rgba(251, 191, 36, 0.1)',
    borderColor: '#F59E0B',
  },
  {
    id: 'obsidian',
    name: 'Cyberon Grid',
    subtitle: 'Synthetic orbital world & tactical blueprint',
    planetName: 'Cyberon Core',
    planetType: 'Techno-Orbital Planet',
    planetDescription:
      'An engineered dark basalt megastructure laced with cyan power conduits. Starburst sector lines reward razor-sharp turns and ambushes.',
    planetGravity: '1.12 g',
    planetTemp: '+18°C',
    planetVisual: {
      biome: 'cyber',
      primary: '#0F172A',
      secondary: '#06B6D4',
      accent: '#38BDF8',
      atmosphere: '#22D3EE',
      hasRings: true,
      ringColor: '#38BDF8',
      axialTilt: 0.18,
      radius: 1.0,
    },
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
    name: 'Volcanic Io',
    subtitle: 'Basalt crust fissured with glowing ember rivers',
    planetName: 'Pyro Caldera',
    planetType: 'Volcanic Magma World',
    planetDescription:
      'A volatile obsidian moon crisscrossed by molten magma seams and ash plumes. Irregular lava-carved borders create unpredictable tactical pockets.',
    planetGravity: '1.24 g',
    planetTemp: '+410°C',
    planetVisual: {
      biome: 'lava',
      primary: '#1F1215',
      secondary: '#EA580C',
      accent: '#FACC15',
      atmosphere: '#F97316',
      axialTilt: 0.12,
      radius: 0.98,
    },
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
    name: 'Gaia Verdant',
    subtitle: 'Lush emerald continents & sunlit forest canopies',
    planetName: 'Gaia Verdant',
    planetType: 'Biosphere Planet',
    planetDescription:
      'A living emerald biosphere rich with rainforest basins, mint plateaus, and silver rivers. Balanced sightlines make every skirmish crisp and readable.',
    planetGravity: '0.95 g',
    planetTemp: '+26°C',
    planetVisual: {
      biome: 'forest',
      primary: '#059669',
      secondary: '#34D399',
      accent: '#A7F3D0',
      atmosphere: '#10B981',
      axialTilt: 0.24,
      radius: 1.02,
      hasMoon: true,
    },
    defaultShape: 'circle',
    baseBgLight: '#ECFDF5',
    baseBgDark: '#064E3B',
    gridColorLight: 'rgba(5, 150, 105, 0.11)',
    gridColorDark: 'rgba(167, 243, 208, 0.1)',
    borderColor: '#10B981',
  },
  {
    id: 'cosmos',
    name: 'Nebula Void',
    subtitle: 'Deep indigo exoplanet & violet aurora bands',
    planetName: 'Nebula Cosmos',
    planetType: 'Deep-Space Exoplanet',
    planetDescription:
      'A distant twilight exoplanet bathed in ultraviolet starlight and shimmering aurora ribbons. Built for bold cosmic territory battles across shifting borders.',
    planetGravity: '1.31 g',
    planetTemp: '-185°C',
    planetVisual: {
      biome: 'cosmos',
      primary: '#312E81',
      secondary: '#9333EA',
      accent: '#E9D5FF',
      atmosphere: '#A855F7',
      hasRings: true,
      ringColor: '#C084FC',
      axialTilt: 0.36,
      radius: 1.08,
      hasMoon: true,
    },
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
