// server.ts
import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";

// src/shared/countries.ts
var COUNTRIES = [
  { code: "GLOBAL", name: "International", flag: "\u{1F310}" },
  { code: "US", name: "United States", flag: "\u{1F1FA}\u{1F1F8}" },
  { code: "GB", name: "United Kingdom", flag: "\u{1F1EC}\u{1F1E7}" },
  { code: "CA", name: "Canada", flag: "\u{1F1E8}\u{1F1E6}" },
  { code: "KE", name: "Kenya", flag: "\u{1F1F0}\u{1F1EA}" },
  { code: "NG", name: "Nigeria", flag: "\u{1F1F3}\u{1F1EC}" },
  { code: "ZA", name: "South Africa", flag: "\u{1F1FF}\u{1F1E6}" },
  { code: "GH", name: "Ghana", flag: "\u{1F1EC}\u{1F1ED}" },
  { code: "EG", name: "Egypt", flag: "\u{1F1EA}\u{1F1EC}" },
  { code: "MA", name: "Morocco", flag: "\u{1F1F2}\u{1F1E6}" },
  { code: "DE", name: "Germany", flag: "\u{1F1E9}\u{1F1EA}" },
  { code: "FR", name: "France", flag: "\u{1F1EB}\u{1F1F7}" },
  { code: "ES", name: "Spain", flag: "\u{1F1EA}\u{1F1F8}" },
  { code: "IT", name: "Italy", flag: "\u{1F1EE}\u{1F1F9}" },
  { code: "NL", name: "Netherlands", flag: "\u{1F1F3}\u{1F1F1}" },
  { code: "SE", name: "Sweden", flag: "\u{1F1F8}\u{1F1EA}" },
  { code: "PL", name: "Poland", flag: "\u{1F1F5}\u{1F1F1}" },
  { code: "TR", name: "Turkey", flag: "\u{1F1F9}\u{1F1F7}" },
  { code: "AE", name: "UAE", flag: "\u{1F1E6}\u{1F1EA}" },
  { code: "SA", name: "Saudi Arabia", flag: "\u{1F1F8}\u{1F1E6}" },
  { code: "IN", name: "India", flag: "\u{1F1EE}\u{1F1F3}" },
  { code: "PK", name: "Pakistan", flag: "\u{1F1F5}\u{1F1F0}" },
  { code: "JP", name: "Japan", flag: "\u{1F1EF}\u{1F1F5}" },
  { code: "KR", name: "South Korea", flag: "\u{1F1F0}\u{1F1F7}" },
  { code: "CN", name: "China", flag: "\u{1F1E8}\u{1F1F3}" },
  { code: "SG", name: "Singapore", flag: "\u{1F1F8}\u{1F1EC}" },
  { code: "ID", name: "Indonesia", flag: "\u{1F1EE}\u{1F1E9}" },
  { code: "PH", name: "Philippines", flag: "\u{1F1F5}\u{1F1ED}" },
  { code: "AU", name: "Australia", flag: "\u{1F1E6}\u{1F1FA}" },
  { code: "NZ", name: "New Zealand", flag: "\u{1F1F3}\u{1F1FF}" },
  { code: "BR", name: "Brazil", flag: "\u{1F1E7}\u{1F1F7}" },
  { code: "MX", name: "Mexico", flag: "\u{1F1F2}\u{1F1FD}" },
  { code: "AR", name: "Argentina", flag: "\u{1F1E6}\u{1F1F7}" },
  { code: "CO", name: "Colombia", flag: "\u{1F1E8}\u{1F1F4}" }
];

// src/shared/maps.ts
var VOID_CELL = -2;
var MAPS = [
  {
    id: "ocean",
    name: "Aqueous Earth",
    subtitle: "Sunlit turquoise reefs & swirling cloud oceans",
    planetName: "Aqueous Prime",
    planetType: "Oceanic World",
    planetDescription: "A sapphire waterworld banded by sunlit coral atolls and drifting cumulus storms. Wide open reef currents let territories expand cleanly at full glide.",
    planetGravity: "1.00 g",
    planetTemp: "+22\xB0C",
    planetVisual: {
      biome: "ocean",
      primary: "#0284C7",
      secondary: "#14B8A6",
      accent: "#BAE6FD",
      atmosphere: "#38BDF8",
      axialTilt: 0.22,
      radius: 1.04,
      hasMoon: true
    },
    defaultShape: "circle",
    photoUrl: "/src/assets/images/map_turquoise_water_1796029372291.jpg",
    baseBgLight: "#0E7490",
    baseBgDark: "#083344",
    gridColorLight: "rgba(255, 255, 255, 0.13)",
    gridColorDark: "rgba(255, 255, 255, 0.1)",
    borderColor: "#38BDF8"
  },
  {
    id: "desert",
    name: "Desert Dunes",
    subtitle: "Golden Arrakis sand seas & canyon ridges",
    planetName: "Arrakis Dunes",
    planetType: "Arid Desert Planet",
    planetDescription: "Endless wind-sculpted ochre dunes shimmering beneath twin desert suns. Sharp hexagonal dust bowls reward bold territory loops across open sand.",
    planetGravity: "0.88 g",
    planetTemp: "+46\xB0C",
    planetVisual: {
      biome: "desert",
      primary: "#D97706",
      secondary: "#F59E0B",
      accent: "#FDE68A",
      atmosphere: "#FB923C",
      axialTilt: 0.15,
      radius: 0.96
    },
    defaultShape: "hexagon",
    photoUrl: "/src/assets/images/map_desert_dunes_1796029353124.jpg",
    baseBgLight: "#D97706",
    baseBgDark: "#78350F",
    gridColorLight: "rgba(120, 53, 15, 0.12)",
    gridColorDark: "rgba(254, 243, 199, 0.1)",
    borderColor: "#F59E0B"
  },
  {
    id: "glacier",
    name: "Ice Europa",
    subtitle: "Crystalline glacial plains & sapphire fissures",
    planetName: "Cryo Europa",
    planetType: "Glacial Ice World",
    planetDescription: "A gleaming polar world locked in cobalt glaciers and mirror-smooth frost sheets. High-contrast crystal trenches make enemy trails stand out clearly.",
    planetGravity: "0.76 g",
    planetTemp: "-64\xB0C",
    planetVisual: {
      biome: "ice",
      primary: "#E0F2FE",
      secondary: "#38BDF8",
      accent: "#FFFFFF",
      atmosphere: "#7DD3FC",
      axialTilt: 0.28,
      radius: 0.94,
      hasMoon: true
    },
    defaultShape: "diamond",
    photoUrl: "/src/assets/images/map_alpine_glacier_1796029353699.jpg",
    baseBgLight: "#E0F2FE",
    baseBgDark: "#0C4A6E",
    gridColorLight: "rgba(14, 116, 144, 0.11)",
    gridColorDark: "rgba(186, 230, 253, 0.1)",
    borderColor: "#0EA5E9"
  },
  {
    id: "studio",
    name: "Saturn Rings",
    subtitle: "Golden banded gas giant with orbiting ice rings",
    planetName: "Saturnus IX",
    planetType: "Ringed Gas Giant",
    planetDescription: "A luminous ivory-and-gold gas giant crowned by sweeping crystalline rings. Cloud jet streams frame an airy stadium arena built for fast sweeps.",
    planetGravity: "1.07 g",
    planetTemp: "-138\xB0C",
    planetVisual: {
      biome: "saturn",
      primary: "#F3D08A",
      secondary: "#C98A42",
      accent: "#FFF3D1",
      atmosphere: "#FBBF24",
      hasRings: true,
      ringColor: "#FDE68A",
      axialTilt: 0.44,
      radius: 1.15,
      hasMoon: true
    },
    defaultShape: "stadium",
    baseBgLight: "#F8F5EE",
    baseBgDark: "#16131D",
    gridColorLight: "rgba(180, 120, 40, 0.09)",
    gridColorDark: "rgba(251, 191, 36, 0.1)",
    borderColor: "#F59E0B"
  },
  {
    id: "obsidian",
    name: "Cyberon Grid",
    subtitle: "Synthetic orbital world & tactical blueprint",
    planetName: "Cyberon Core",
    planetType: "Techno-Orbital Planet",
    planetDescription: "An engineered dark basalt megastructure laced with cyan power conduits. Starburst sector lines reward razor-sharp turns and ambushes.",
    planetGravity: "1.12 g",
    planetTemp: "+18\xB0C",
    planetVisual: {
      biome: "cyber",
      primary: "#0F172A",
      secondary: "#06B6D4",
      accent: "#38BDF8",
      atmosphere: "#22D3EE",
      hasRings: true,
      ringColor: "#38BDF8",
      axialTilt: 0.18,
      radius: 1
    },
    defaultShape: "star",
    baseBgLight: "#1E293B",
    baseBgDark: "#090D16",
    gridColorLight: "rgba(56, 189, 248, 0.12)",
    gridColorDark: "rgba(56, 189, 248, 0.12)",
    borderColor: "#38BDF8",
    isDarkDefault: true
  },
  {
    id: "caldera",
    name: "Volcanic Io",
    subtitle: "Basalt crust fissured with glowing ember rivers",
    planetName: "Pyro Caldera",
    planetType: "Volcanic Magma World",
    planetDescription: "A volatile obsidian moon crisscrossed by molten magma seams and ash plumes. Irregular lava-carved borders create unpredictable tactical pockets.",
    planetGravity: "1.24 g",
    planetTemp: "+410\xB0C",
    planetVisual: {
      biome: "lava",
      primary: "#1F1215",
      secondary: "#EA580C",
      accent: "#FACC15",
      atmosphere: "#F97316",
      axialTilt: 0.12,
      radius: 0.98
    },
    defaultShape: "random",
    baseBgLight: "#291D1E",
    baseBgDark: "#1A1113",
    gridColorLight: "rgba(249, 115, 22, 0.11)",
    gridColorDark: "rgba(249, 115, 22, 0.11)",
    borderColor: "#F97316",
    isDarkDefault: true
  },
  {
    id: "meadow",
    name: "Gaia Verdant",
    subtitle: "Lush emerald continents & sunlit forest canopies",
    planetName: "Gaia Verdant",
    planetType: "Biosphere Planet",
    planetDescription: "A living emerald biosphere rich with rainforest basins, mint plateaus, and silver rivers. Balanced sightlines make every skirmish crisp and readable.",
    planetGravity: "0.95 g",
    planetTemp: "+26\xB0C",
    planetVisual: {
      biome: "forest",
      primary: "#059669",
      secondary: "#34D399",
      accent: "#A7F3D0",
      atmosphere: "#10B981",
      axialTilt: 0.24,
      radius: 1.02,
      hasMoon: true
    },
    defaultShape: "circle",
    baseBgLight: "#ECFDF5",
    baseBgDark: "#064E3B",
    gridColorLight: "rgba(5, 150, 105, 0.11)",
    gridColorDark: "rgba(167, 243, 208, 0.1)",
    borderColor: "#10B981"
  },
  {
    id: "cosmos",
    name: "Nebula Void",
    subtitle: "Deep indigo exoplanet & violet aurora bands",
    planetName: "Nebula Cosmos",
    planetType: "Deep-Space Exoplanet",
    planetDescription: "A distant twilight exoplanet bathed in ultraviolet starlight and shimmering aurora ribbons. Built for bold cosmic territory battles across shifting borders.",
    planetGravity: "1.31 g",
    planetTemp: "-185\xB0C",
    planetVisual: {
      biome: "cosmos",
      primary: "#312E81",
      secondary: "#9333EA",
      accent: "#E9D5FF",
      atmosphere: "#A855F7",
      hasRings: true,
      ringColor: "#C084FC",
      axialTilt: 0.36,
      radius: 1.08,
      hasMoon: true
    },
    defaultShape: "random",
    baseBgLight: "#1E1B4B",
    baseBgDark: "#0F0D2E",
    gridColorLight: "rgba(167, 139, 250, 0.12)",
    gridColorDark: "rgba(167, 139, 250, 0.12)",
    borderColor: "#A855F7",
    isDarkDefault: true
  }
];
function getMapById(id) {
  return MAPS.find((m) => m.id === id) || MAPS[0];
}
function isPointInsideShape(nx, ny, shape, seed) {
  const margin = 0.94;
  if (Math.abs(nx) > margin || Math.abs(ny) > margin) return false;
  switch (shape) {
    case "square":
      return true;
    case "circle":
      return nx * nx + ny * ny <= margin * margin;
    case "diamond":
      return Math.abs(nx) + Math.abs(ny) <= 1.06;
    case "hexagon": {
      const ax = Math.abs(nx);
      const ay = Math.abs(ny);
      return ay <= 0.84 && ax * 0.866 + ay * 0.5 <= 0.86;
    }
    case "stadium": {
      const rx = 0.94;
      const ry = 0.72;
      const dx = Math.max(0, Math.abs(nx) - (rx - ry));
      return dx * dx + ny * ny <= ry * ry;
    }
    case "star": {
      const r = Math.hypot(nx, ny);
      const theta = Math.atan2(ny, nx);
      const maxR = 0.77 + 0.17 * Math.cos(6 * theta);
      return r <= maxR;
    }
    case "random": {
      const r = Math.hypot(nx, ny);
      const theta = Math.atan2(ny, nx);
      const k1 = 3 + seed % 3;
      const k2 = 5 + seed % 2;
      const p1 = seed * 1.37 % (Math.PI * 2);
      const p2 = seed * 2.71 % (Math.PI * 2);
      const maxR = 0.78 + 0.12 * Math.cos(k1 * theta + p1) + 0.06 * Math.sin(k2 * theta + p2);
      return r <= maxR;
    }
  }
}
function applyArenaShape(shape, seed, territory, gridW, gridH) {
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

// src/shared/skins.ts
var SKINS = [
  // TIER 1 — STARTER (Weakest / Unlocked Free at Lv.1)
  {
    id: "crimson-crown",
    name: "Crimson Crown",
    category: "Classic",
    fill: "#EF4444",
    lip: "#B91C1C",
    trail: "rgba(239, 68, 68, 0.56)",
    head: "#DC2626",
    accent: "#FDE047",
    pattern: "stripes",
    emblem: "crown",
    powerId: "turbo_dash",
    powerName: "Royal Surge",
    powerDesc: "1.9x blazing dash for 1.8s with ramming force",
    powerCooldown: 6.5,
    powerDuration: 1.8,
    powerTier: 1,
    powerRankLabel: "Starter",
    strengthRating: 45,
    unlockPoints: 0,
    unlockLevel: 1
  },
  {
    id: "cobalt-visor",
    name: "Cobalt Visor",
    category: "Cyber",
    fill: "#2563EB",
    lip: "#1D4ED8",
    trail: "rgba(37, 99, 235, 0.56)",
    head: "#1E40AF",
    accent: "#38BDF8",
    pattern: "grid",
    emblem: "visor",
    powerId: "turbo_dash",
    powerName: "Overdrive Dash",
    powerDesc: "1.9x high-speed cyber surge for 1.8s",
    powerCooldown: 6.5,
    powerDuration: 1.8,
    powerTier: 1,
    powerRankLabel: "Starter",
    strengthRating: 48,
    unlockPoints: 0,
    unlockLevel: 1
  },
  {
    id: "amber-spark",
    name: "Amber Spark",
    category: "Classic",
    fill: "#F59E0B",
    lip: "#B45309",
    trail: "rgba(245, 158, 11, 0.58)",
    head: "#D97706",
    accent: "#FEF9C3",
    pattern: "chevrons",
    emblem: "bolt",
    powerId: "turbo_dash",
    powerName: "Volt Rush",
    powerDesc: "Lightning 1.9x speed burst for 1.8s (faster recharge)",
    powerCooldown: 6,
    powerDuration: 1.8,
    powerTier: 1,
    powerRankLabel: "Starter",
    strengthRating: 52,
    unlockPoints: 120,
    unlockLevel: 1
  },
  // TIER 2 — TACTICAL (Shield Protection / Lv.2+)
  {
    id: "indigo-knight",
    name: "Indigo Knight",
    category: "Classic",
    fill: "#4F46E5",
    lip: "#3730A3",
    trail: "rgba(79, 70, 229, 0.56)",
    head: "#4338CA",
    accent: "#E0E7FF",
    pattern: "grid",
    emblem: "knight",
    powerId: "phase_shield",
    powerName: "Aegis Guard",
    powerDesc: "Shields your trail for 2.2s with 1.38x return boost",
    powerCooldown: 8.5,
    powerDuration: 2.2,
    powerTier: 2,
    powerRankLabel: "Tactical",
    strengthRating: 60,
    unlockPoints: 250,
    unlockLevel: 2
  },
  {
    id: "arctic-frost",
    name: "Arctic Frost",
    category: "Wild",
    fill: "#0EA5E9",
    lip: "#0369A1",
    trail: "rgba(14, 165, 233, 0.56)",
    head: "#0284C7",
    accent: "#FFFFFF",
    pattern: "hex",
    emblem: "frost",
    powerId: "phase_shield",
    powerName: "Ice Barrier",
    powerDesc: "Protects your line for 2.2s while gliding faster",
    powerCooldown: 8.5,
    powerDuration: 2.2,
    powerTier: 2,
    powerRankLabel: "Tactical",
    strengthRating: 64,
    unlockPoints: 340,
    unlockLevel: 2
  },
  // TIER 3 — RARE (Wide-Band Magnet & Cryo Control / Lv.3–4)
  {
    id: "emerald-viper",
    name: "Emerald Viper",
    category: "Wild",
    fill: "#10B981",
    lip: "#047857",
    trail: "rgba(16, 185, 129, 0.56)",
    head: "#059669",
    accent: "#ECFDF5",
    pattern: "chevrons",
    emblem: "fangs",
    powerId: "magnet_claim",
    powerName: "Venom Pull",
    powerDesc: "Widens capture path and pulls nearby turf for 2.4s",
    powerCooldown: 7.5,
    powerDuration: 2.4,
    powerTier: 3,
    powerRankLabel: "Rare",
    strengthRating: 72,
    unlockPoints: 500,
    unlockLevel: 3
  },
  {
    id: "teal-astro",
    name: "Teal Astro",
    category: "Cyber",
    fill: "#06B6D4",
    lip: "#0E7490",
    trail: "rgba(6, 182, 212, 0.56)",
    head: "#0891B2",
    accent: "#E0F2FE",
    pattern: "dots",
    emblem: "astro",
    powerId: "magnet_claim",
    powerName: "Gravity Well",
    powerDesc: "Pulls adjacent cells into your trail for 2.4s",
    powerCooldown: 7.5,
    powerDuration: 2.4,
    powerTier: 3,
    powerRankLabel: "Rare",
    strengthRating: 75,
    unlockPoints: 620,
    unlockLevel: 3
  },
  {
    id: "coral-fox",
    name: "Coral Fox",
    category: "Wild",
    fill: "#F97316",
    lip: "#C2410C",
    trail: "rgba(249, 115, 22, 0.56)",
    head: "#EA580C",
    accent: "#FFF7ED",
    pattern: "dots",
    emblem: "fox",
    powerId: "frost_freeze",
    powerName: "Stasis Howl",
    powerDesc: "Slows nearby rivals by 45% for 2.5s while speeding up",
    powerCooldown: 8,
    powerDuration: 2.5,
    powerTier: 3,
    powerRankLabel: "Rare",
    strengthRating: 78,
    unlockPoints: 760,
    unlockLevel: 4
  },
  {
    id: "lime-pixel",
    name: "Lime Pixel",
    category: "Cyber",
    fill: "#84CC16",
    lip: "#4D7C0F",
    trail: "rgba(132, 204, 22, 0.56)",
    head: "#65A30D",
    accent: "#1A2E05",
    pattern: "checker",
    emblem: "pixel",
    powerId: "frost_freeze",
    powerName: "Glitch Lag",
    powerDesc: "Disrupts and slows nearby opponents by 45% for 2.5s",
    powerCooldown: 8,
    powerDuration: 2.5,
    powerTier: 3,
    powerRankLabel: "Rare",
    strengthRating: 81,
    unlockPoints: 900,
    unlockLevel: 4
  },
  // TIER 4 — EPIC (Quantum Blink Warp / Lv.5)
  {
    id: "obsidian-ninja",
    name: "Obsidian Ninja",
    category: "Cyber",
    fill: "#334155",
    lip: "#0F172A",
    trail: "rgba(51, 65, 85, 0.62)",
    head: "#1E293B",
    accent: "#F43F5E",
    pattern: "stripes",
    emblem: "ninja",
    powerId: "blink_warp",
    powerName: "Shadow Blink",
    powerDesc: "Instant forward warp dash to ambush exposed lines",
    powerCooldown: 5.5,
    powerDuration: 0.4,
    powerTier: 4,
    powerRankLabel: "Epic",
    strengthRating: 86,
    unlockPoints: 1150,
    unlockLevel: 5
  },
  {
    id: "mint-phantom",
    name: "Mint Phantom",
    category: "Mythic",
    fill: "#14B8A6",
    lip: "#0F766E",
    trail: "rgba(20, 184, 166, 0.56)",
    head: "#0D9488",
    accent: "#CCFBF1",
    pattern: "checker",
    emblem: "phantom",
    powerId: "blink_warp",
    powerName: "Phantom Step",
    powerDesc: "Instant spectral blink forward to escape or snipe",
    powerCooldown: 5.5,
    powerDuration: 0.4,
    powerTier: 4,
    powerRankLabel: "Epic",
    strengthRating: 89,
    unlockPoints: 1350,
    unlockLevel: 5
  },
  // TIER 5 — MYTHIC APEX (Strongest Nova Blast Shockwaves / Lv.6)
  {
    id: "violet-prism",
    name: "Violet Prism",
    category: "Mythic",
    fill: "#8B5CF6",
    lip: "#6D28D9",
    trail: "rgba(139, 92, 246, 0.56)",
    head: "#7C3AED",
    accent: "#F5D0FE",
    pattern: "hex",
    emblem: "prism",
    powerId: "nova_blast",
    powerName: "Prism Detonate",
    powerDesc: "Double-tap or skill to explode & claim a ring around you",
    powerCooldown: 8,
    powerDuration: 0.6,
    powerTier: 5,
    powerRankLabel: "Mythic",
    strengthRating: 93,
    unlockPoints: 1550,
    unlockLevel: 6
  },
  {
    id: "sakura-blade",
    name: "Sakura Blade",
    category: "Mythic",
    fill: "#EC4899",
    lip: "#BE185D",
    trail: "rgba(236, 72, 153, 0.56)",
    head: "#DB2777",
    accent: "#FCE7F3",
    pattern: "dots",
    emblem: "sakura",
    powerId: "nova_blast",
    powerName: "Petal Burst",
    powerDesc: "Explosive blast ring that steals turf and cuts enemies",
    powerCooldown: 8,
    powerDuration: 0.6,
    powerTier: 5,
    powerRankLabel: "Mythic",
    strengthRating: 95,
    unlockPoints: 1750,
    unlockLevel: 6
  },
  {
    id: "magma-oni",
    name: "Magma Oni",
    category: "Mythic",
    fill: "#E11D48",
    lip: "#881337",
    trail: "rgba(225, 29, 72, 0.58)",
    head: "#9F1239",
    accent: "#FDBA74",
    pattern: "hex",
    emblem: "oni",
    powerId: "nova_blast",
    powerName: "Inferno Nova",
    powerDesc: "Apex blast wave (fastest 7.5s cooldown) that claims & wipes rivals",
    powerCooldown: 7.5,
    powerDuration: 0.6,
    powerTier: 5,
    powerRankLabel: "Mythic",
    strengthRating: 98,
    unlockPoints: 2e3,
    unlockLevel: 7
  }
];
var DEFAULT_STARTER_SKINS = SKINS.filter((s) => s.unlockPoints === 0).map(
  (s) => s.id
);
function getSkinById(id) {
  return SKINS.find((s) => s.id === id) || SKINS[0];
}
function isSkinUnlockedInRanked(skin, unlockedSkins, playerLevel) {
  if (skin.unlockPoints === 0) return true;
  if (unlockedSkins.includes(skin.id)) return true;
  if (playerLevel >= skin.unlockLevel) return true;
  return false;
}
var BOT_NAMES = [
  "Vortex",
  "Kestrel",
  "Cipher",
  "Mochi",
  "Tango",
  "Zephyr",
  "Bramble",
  "Nova",
  "Blitz",
  "Sable",
  "Echo",
  "Pixel",
  "Riptide",
  "Atlas"
];

// src/shared/engine.ts
var CELL_SIZE = 14;
function getGridDimension(size) {
  switch (size) {
    case "compact":
      return 120;
    case "grand":
      return 196;
    case "standard":
    default:
      return 160;
  }
}
function encodeRle(arr) {
  const out = [];
  if (arr.length === 0) return out;
  let current = arr[0];
  let count = 1;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] === current) {
      count++;
    } else {
      out.push(current, count);
      current = arr[i];
      count = 1;
    }
  }
  out.push(current, count);
  return out;
}
function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function distSq(x1, y1, x2, y2) {
  const dx = x1 - x2;
  const dy = y1 - y2;
  return dx * dx + dy * dy;
}
function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-4) return distSq(px, py, ax, ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const projX = ax + t * abx;
  const projY = ay + t * aby;
  return distSq(px, py, projX, projY);
}
function simplifyTrailForWire(trail) {
  const len = trail.length;
  if (len <= 28) {
    return trail.map((pt) => ({ x: Math.round(pt.x), y: Math.round(pt.y) }));
  }
  const out = [];
  const keepTail = 6;
  const headLimit = len - keepTail;
  const stride = Math.max(1, Math.ceil(headLimit / 22));
  for (let i = 0; i < headLimit; i += stride) {
    out.push({ x: Math.round(trail[i].x), y: Math.round(trail[i].y) });
  }
  for (let i = headLimit; i < len; i++) {
    out.push({ x: Math.round(trail[i].x), y: Math.round(trail[i].y) });
  }
  return out;
}
var TerritoryEngine = class {
  constructor(config) {
    this.cellSize = CELL_SIZE;
    this.players = /* @__PURE__ */ new Map();
    this.blastZones = [];
    this.pickups = [];
    this.nextNumId = 1;
    this.tickCount = 0;
    this.pendingDeltas = [];
    this.pendingEvents = [];
    this.botCounter = 0;
    this.config = { ...config };
    this.mapId = config.mapId || "ocean";
    this.arenaShape = config.arenaShape || "circle";
    this.shapeSeed = typeof config.shapeSeed === "number" ? config.shapeSeed : Math.floor(Math.random() * 1e4) + 1;
    this.gridW = getGridDimension(config.arenaSize);
    this.gridH = this.gridW;
    this.totalCells = this.gridW * this.gridH;
    this.worldW = this.gridW * this.cellSize;
    this.worldH = this.gridH * this.cellSize;
    this.territory = new Int16Array(this.totalCells);
    this.trailGrid = new Int16Array(this.totalCells);
    this.bfsVisited = new Uint8Array(this.totalCells);
    this.bfsQueue = new Int32Array(this.totalCells);
    this.timeLeft = config.matchMode === "timed" ? 180 : -1;
    this.playableCells = applyArenaShape(
      this.arenaShape,
      this.shapeSeed,
      this.territory,
      this.gridW,
      this.gridH
    );
    for (let i = 0; i < 5; i++) {
      const pos = this.findSafePlayablePoint(9);
      this.blastZones.push({
        id: `bz_${i}`,
        x: pos.wx,
        y: pos.wy,
        radius: 44,
        active: true,
        respawnTimer: 0
      });
    }
    for (let i = 0; i < 4; i++) {
      const pos = this.findSafePlayablePoint(7);
      this.pickups.push({
        id: `pk_${i}`,
        kind: i % 2 === 0 ? "overdrive" : "shield",
        x: pos.wx,
        y: pos.wy,
        active: true,
        respawnTimer: 0
      });
    }
  }
  getTimeLeft() {
    return this.timeLeft;
  }
  getSpeedMode() {
    return this.config.speedMode;
  }
  setDynamicSpeedMode(mode) {
    this.config.speedMode = mode;
  }
  adjustTimeLeft(deltaSeconds) {
    if (this.timeLeft < 0) {
      this.timeLeft = Math.max(10, Math.abs(deltaSeconds));
      this.config.matchMode = "timed";
      return;
    }
    this.timeLeft = Math.max(5, this.timeLeft + deltaSeconds);
  }
  setTimeLeftExact(seconds) {
    this.timeLeft = Math.max(5, seconds);
    this.config.matchMode = "timed";
  }
  spawnBlastZoneWave(count = 4) {
    for (let i = 0; i < count; i++) {
      const pos = this.findSafePlayablePoint(8);
      this.blastZones.push({
        id: `bz_adm_${this.tickCount}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        x: pos.wx,
        y: pos.wy,
        radius: 46,
        active: true,
        respawnTimer: 0
      });
    }
    if (this.blastZones.length > 12) {
      this.blastZones = this.blastZones.slice(-12);
    }
  }
  spawnPickupWave(count = 4) {
    for (let i = 0; i < count; i++) {
      const pos = this.findSafePlayablePoint(7);
      this.pickups.push({
        id: `pk_adm_${this.tickCount}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        kind: i % 2 === 0 ? "overdrive" : "shield",
        x: pos.wx,
        y: pos.wy,
        active: true,
        respawnTimer: 0
      });
    }
    if (this.pickups.length > 12) {
      this.pickups = this.pickups.slice(-12);
    }
  }
  adminFreezePlayer(id, seconds = 3.5) {
    const p = this.players.get(id);
    if (!p || !p.alive) return false;
    p.slowedTimer = Math.max(p.slowedTimer, seconds);
    return true;
  }
  adminGiftShield(id, seconds = 6) {
    const p = this.players.get(id);
    if (!p || !p.alive) return false;
    p.shieldTimer = Math.max(p.shieldTimer, seconds);
    return true;
  }
  adminEliminatePlayer(id, reason = "Removed by Room Admin") {
    const p = this.players.get(id);
    if (!p || !p.alive) return false;
    this.eliminatePlayer(p, null, reason);
    return true;
  }
  getPausedPayload(adminNotice) {
    const deltas = this.pendingDeltas;
    const events = this.pendingEvents;
    this.pendingDeltas = [];
    this.pendingEvents = [];
    return {
      tick: this.tickCount,
      mapId: this.mapId,
      arenaShape: this.arenaShape,
      shapeSeed: this.shapeSeed,
      gridW: this.gridW,
      gridH: this.gridH,
      cellSize: this.cellSize,
      timeLeft: this.timeLeft,
      players: this.getSnapshots(),
      blastZones: this.blastZones.filter((bz) => bz.active).map((bz) => ({ id: bz.id, x: bz.x, y: bz.y, radius: bz.radius })),
      pickups: this.pickups.filter((pk) => pk.active).map((pk) => ({ id: pk.id, kind: pk.kind, x: pk.x, y: pk.y })),
      territoryDeltas: deltas.length > 0 ? deltas : void 0,
      events,
      pausedByAdmin: true,
      speedMode: this.config.speedMode,
      adminNotice
    };
  }
  isCellPlayable(gx, gy) {
    if (gx < 1 || gx >= this.gridW - 1 || gy < 1 || gy >= this.gridH - 1) return false;
    return this.territory[gy * this.gridW + gx] !== VOID_CELL;
  }
  findSafePlayablePoint(clearRadiusCells) {
    let bestGx = Math.floor(this.gridW / 2);
    let bestGy = Math.floor(this.gridH / 2);
    let bestScore = -1;
    for (let attempt = 0; attempt < 60; attempt++) {
      const gx = clearRadiusCells + Math.floor(Math.random() * (this.gridW - clearRadiusCells * 2));
      const gy = clearRadiusCells + Math.floor(Math.random() * (this.gridH - clearRadiusCells * 2));
      let valid = true;
      for (let dy = -clearRadiusCells; dy <= clearRadiusCells && valid; dy += 2) {
        for (let dx = -clearRadiusCells; dx <= clearRadiusCells; dx += 2) {
          if (!this.isCellPlayable(gx + dx, gy + dy)) {
            valid = false;
            break;
          }
        }
      }
      if (!valid) continue;
      const wx = (gx + 0.5) * this.cellSize;
      const wy = (gy + 0.5) * this.cellSize;
      let minD = Infinity;
      for (const other of this.players.values()) {
        if (!other.alive) continue;
        const d = Math.hypot(other.x - wx, other.y - wy);
        if (d < minD) minD = d;
      }
      const neutralBonus = this.territory[gy * this.gridW + gx] === 0 ? 180 : 0;
      const score = (minD === Infinity ? 2200 : minD) + neutralBonus;
      if (score > bestScore) {
        bestScore = score;
        bestGx = gx;
        bestGy = gy;
      }
    }
    return {
      gx: bestGx,
      gy: bestGy,
      wx: (bestGx + 0.5) * this.cellSize,
      wy: (bestGy + 0.5) * this.cellSize
    };
  }
  addPlayer(id, name, skinId, isBot, countryCode) {
    const existing = this.players.get(id);
    if (existing) {
      return this.toSnapshot(existing);
    }
    const skin = getSkinById(skinId);
    const numId = this.nextNumId++;
    const player = {
      id,
      numId,
      name: name.trim().slice(0, 16) || "Player",
      countryCode,
      skinId,
      isBot,
      x: this.worldW / 2,
      y: this.worldH / 2,
      angle: 0,
      targetAngle: 0,
      alive: false,
      spawnShield: 0,
      score: 0,
      kills: 0,
      capturedTrophies: [],
      territoryCells: 0,
      territoryPct: 0,
      peakPct: 0,
      boostEnergy: 100,
      boostInput: false,
      isBoosting: false,
      powerId: skin.powerId,
      powerCooldown: 0,
      powerMaxCooldown: skin.powerCooldown,
      powerActive: 0,
      shieldTimer: 0,
      slowedTimer: 0,
      trail: [],
      trailCellSet: /* @__PURE__ */ new Set(),
      lastGridX: 0,
      lastGridY: 0,
      wasOutside: false,
      respawnTimer: 0,
      aiTimer: 0,
      aiTurnDir: Math.random() < 0.5 ? 1 : -1,
      aiStepsOutside: 0
    };
    this.players.set(id, player);
    this.spawnPlayer(player);
    return this.toSnapshot(player);
  }
  addBots(count, excludeSkinId) {
    const usedNames = new Set(Array.from(this.players.values()).map((p) => p.name));
    const availableSkins = SKINS.filter((s) => s.id !== excludeSkinId);
    const botCountries = COUNTRIES.filter((c) => c.code !== "GLOBAL");
    for (let i = 0; i < count; i++) {
      this.botCounter++;
      const nameCandidate = BOT_NAMES.find((n) => !usedNames.has(n)) || `Bot-${this.botCounter}`;
      usedNames.add(nameCandidate);
      const skin = availableSkins[(this.botCounter + i) % availableSkins.length];
      const botCountry = botCountries[(this.botCounter * 3 + i) % botCountries.length]?.code;
      this.addPlayer(`bot_${this.botCounter}`, nameCandidate, skin.id, true, botCountry);
    }
  }
  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.clearPlayerTerritoryAndTrail(p);
    this.players.delete(id);
    this.recomputeCounts();
  }
  setPlayerInput(id, angle, boost, triggerPower = false) {
    const p = this.players.get(id);
    if (!p || !p.alive) return;
    if (angle !== null && Number.isFinite(angle)) {
      p.targetAngle = normalizeAngle(angle);
    }
    p.boostInput = Boolean(boost);
    if (triggerPower) {
      this.activateSkinPower(p);
    }
  }
  respawnPlayer(id) {
    const p = this.players.get(id);
    if (!p || p.alive) return false;
    this.spawnPlayer(p);
    return true;
  }
  spawnPlayer(p) {
    this.clearPlayerTerritoryAndTrail(p);
    const { gx, gy, wx, wy } = this.findSafePlayablePoint(6);
    const r = 4.2;
    const rSq = r * r;
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const cx = gx + dx;
        const cy = gy + dy;
        if (this.isCellPlayable(cx, cy)) {
          const idx = cy * this.gridW + cx;
          this.territory[idx] = p.numId;
          this.pendingDeltas.push(idx, p.numId);
        }
      }
    }
    const skin = getSkinById(p.skinId);
    p.x = wx;
    p.y = wy;
    p.angle = Math.atan2(this.worldH / 2 - wy, this.worldW / 2 - wx);
    p.targetAngle = p.angle;
    p.alive = true;
    p.spawnShield = 1.8;
    p.boostEnergy = 100;
    p.boostInput = false;
    p.isBoosting = false;
    p.powerId = skin.powerId;
    p.powerCooldown = 0;
    p.powerMaxCooldown = skin.powerCooldown;
    p.powerActive = 0;
    p.shieldTimer = 0;
    p.slowedTimer = 0;
    p.capturedTrophies = [];
    p.trail = [];
    p.trailCellSet.clear();
    p.lastGridX = gx;
    p.lastGridY = gy;
    p.wasOutside = false;
    p.deathReason = void 0;
    p.aiStepsOutside = 0;
    this.recomputeCounts();
  }
  clearPlayerTerritoryAndTrail(p) {
    for (const idx of p.trailCellSet) {
      if (this.trailGrid[idx] === p.numId) {
        this.trailGrid[idx] = 0;
      }
    }
    p.trailCellSet.clear();
    p.trail = [];
    for (let i = 0; i < this.totalCells; i++) {
      if (this.territory[i] === p.numId) {
        this.territory[i] = 0;
        this.pendingDeltas.push(i, 0);
      }
    }
  }
  transferPlayerTerritory(victim, killer) {
    let transferred = 0;
    for (const idx of victim.trailCellSet) {
      if (this.trailGrid[idx] === victim.numId) {
        this.trailGrid[idx] = 0;
      }
      if (this.territory[idx] !== VOID_CELL && this.territory[idx] !== killer.numId) {
        this.territory[idx] = killer.numId;
        this.pendingDeltas.push(idx, killer.numId);
        transferred++;
      }
    }
    victim.trailCellSet.clear();
    victim.trail = [];
    for (let i = 0; i < this.totalCells; i++) {
      if (this.territory[i] === victim.numId) {
        this.territory[i] = killer.numId;
        this.pendingDeltas.push(i, killer.numId);
        transferred++;
      }
    }
    return transferred;
  }
  activateSkinPower(p) {
    if (!p.alive || p.powerCooldown > 0) return;
    const skin = getSkinById(p.skinId);
    p.powerCooldown = skin.powerCooldown;
    p.powerActive = skin.powerDuration;
    this.pendingEvents.push({
      id: `pow_${this.tickCount}_${p.numId}`,
      type: "power",
      actorName: p.name,
      actorSkinId: p.skinId,
      powerId: skin.powerId,
      x: p.x,
      y: p.y,
      timestamp: Date.now()
    });
    if (skin.powerId === "phase_shield") {
      p.shieldTimer = Math.max(p.shieldTimer, skin.powerDuration);
    } else if (skin.powerId === "nova_blast") {
      this.triggerExplosion(p, p.x, p.y, 6, 110, `${skin.powerName} by ${p.name}`);
    } else if (skin.powerId === "frost_freeze") {
      const freezeRadiusSq = 230 * 230;
      for (const other of this.players.values()) {
        if (!other.alive || other.id === p.id) continue;
        if (distSq(p.x, p.y, other.x, other.y) <= freezeRadiusSq) {
          other.slowedTimer = 2.6;
        }
      }
    } else if (skin.powerId === "blink_warp") {
      const warpSteps = 6;
      const stepDist = 20;
      for (let s = 0; s < warpSteps; s++) {
        const nx = p.x + Math.cos(p.angle) * stepDist;
        const ny = p.y + Math.sin(p.angle) * stepDist;
        const gx = Math.floor(nx / this.cellSize);
        const gy = Math.floor(ny / this.cellSize);
        if (!this.isCellPlayable(gx, gy)) break;
        p.x = nx;
        p.y = ny;
        const cellIdx = gy * this.gridW + gx;
        if (this.territory[cellIdx] !== p.numId) {
          p.wasOutside = true;
          p.trail.push({ x: p.x, y: p.y });
          this.stampTrailLine(p, p.lastGridX, p.lastGridY, gx, gy);
        } else if (p.wasOutside) {
          this.stampTrailLine(p, p.lastGridX, p.lastGridY, gx, gy);
          this.captureTerritory(p);
        }
        p.lastGridX = gx;
        p.lastGridY = gy;
      }
    }
  }
  triggerExplosion(owner, wx, wy, radiusCells, killWorldRadius, killReason) {
    const cx = Math.floor(wx / this.cellSize);
    const cy = Math.floor(wy / this.cellSize);
    const rSq = radiusCells * radiusCells;
    let claimed = 0;
    const protectedHome = [];
    for (const other of this.players.values()) {
      if (!other.alive || other.id === owner.id) continue;
      if (this.isHomeSafe(other)) {
        protectedHome.push({
          numId: other.numId,
          gx: Math.floor(other.x / this.cellSize),
          gy: Math.floor(other.y / this.cellSize)
        });
      }
    }
    for (let dy = -radiusCells; dy <= radiusCells; dy++) {
      const gy = cy + dy;
      if (gy < 1 || gy >= this.gridH - 1) continue;
      for (let dx = -radiusCells; dx <= radiusCells; dx++) {
        if (dx * dx + dy * dy > rSq) continue;
        const gx = cx + dx;
        if (gx < 1 || gx >= this.gridW - 1) continue;
        const idx = gy * this.gridW + gx;
        const curOwner = this.territory[idx];
        if (curOwner !== VOID_CELL && curOwner !== owner.numId) {
          let isProtected = false;
          for (const ph of protectedHome) {
            if (curOwner === ph.numId) {
              const pdx = gx - ph.gx;
              const pdy = gy - ph.gy;
              if (pdx * pdx + pdy * pdy <= 9) {
                isProtected = true;
                break;
              }
            }
          }
          if (isProtected) continue;
          this.territory[idx] = owner.numId;
          this.pendingDeltas.push(idx, owner.numId);
          claimed++;
        }
      }
    }
    if (claimed > 0) {
      owner.score += claimed * 8;
    }
    const killRSq = killWorldRadius * killWorldRadius;
    const victims = [];
    for (const other of this.players.values()) {
      if (!other.alive || other.id === owner.id) continue;
      if (other.shieldTimer > 0) continue;
      if (this.isHomeSafe(other)) continue;
      if (distSq(wx, wy, other.x, other.y) <= killRSq) {
        victims.push(other);
      } else if (other.wasOutside && other.trail.length > 0) {
        for (let i = 0; i < other.trail.length; i += 2) {
          if (distSq(wx, wy, other.trail[i].x, other.trail[i].y) <= killRSq) {
            victims.push(other);
            break;
          }
        }
      }
    }
    for (const v of victims) {
      this.eliminatePlayer(v, owner, killReason);
    }
    this.pendingEvents.push({
      id: `exp_${this.tickCount}_${owner.numId}_${Math.round(wx)}`,
      type: "explosion",
      actorName: owner.name,
      actorSkinId: owner.skinId,
      cellsClaimed: claimed,
      pctGained: claimed / this.playableCells * 100,
      x: wx,
      y: wy,
      radius: killWorldRadius,
      timestamp: Date.now()
    });
    this.recomputeCounts(owner);
  }
  step(rawDt, forWire = false) {
    const dt = Math.min(rawDt, 0.05);
    this.tickCount++;
    if (this.timeLeft > 0) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
    }
    for (const bz of this.blastZones) {
      if (!bz.active) {
        bz.respawnTimer -= dt;
        if (bz.respawnTimer <= 0) {
          const pos = this.findSafePlayablePoint(9);
          bz.x = pos.wx;
          bz.y = pos.wy;
          bz.active = true;
        }
      }
    }
    for (const pk of this.pickups) {
      if (!pk.active) {
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) {
          const pos = this.findSafePlayablePoint(7);
          pk.x = pos.wx;
          pk.y = pos.wy;
          pk.active = true;
        }
      }
    }
    const baseSpeed = this.config.speedMode === "turbo" ? 275 : 220;
    const turnSpeed = 9.2;
    for (const p of this.players.values()) {
      if (!p.alive) {
        if (p.isBot && this.config.autoRespawnBots) {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) {
            this.spawnPlayer(p);
          }
        }
        continue;
      }
      if (p.spawnShield > 0) p.spawnShield = Math.max(0, p.spawnShield - dt);
      if (p.powerCooldown > 0) p.powerCooldown = Math.max(0, p.powerCooldown - dt);
      if (p.powerActive > 0) p.powerActive = Math.max(0, p.powerActive - dt);
      if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
      if (p.slowedTimer > 0) p.slowedTimer = Math.max(0, p.slowedTimer - dt);
      if (p.isBot) {
        this.updateBotAi(p, dt);
      }
      const diff = normalizeAngle(p.targetAngle - p.angle);
      const maxTurn = turnSpeed * dt;
      if (Math.abs(diff) <= maxTurn) {
        p.angle = p.targetAngle;
      } else {
        p.angle = normalizeAngle(p.angle + Math.sign(diff) * maxTurn);
      }
      const canBoost = p.boostInput && p.boostEnergy > 4;
      p.isBoosting = canBoost;
      if (canBoost) {
        p.boostEnergy = Math.max(0, p.boostEnergy - 44 * dt);
      } else {
        const rechargeRate = p.wasOutside ? 18 : 32;
        p.boostEnergy = Math.min(100, p.boostEnergy + rechargeRate * dt);
      }
      let speedMult = 1;
      if (p.kills >= 2) speedMult *= 1.08;
      if (canBoost) speedMult *= 1.45;
      if (p.powerActive > 0) {
        if (p.powerId === "turbo_dash") speedMult = Math.max(speedMult, 1.88);
        else if (p.powerId === "phase_shield" || p.powerId === "magnet_claim" || p.powerId === "frost_freeze") {
          speedMult = Math.max(speedMult, 1.38);
        }
      }
      if (p.slowedTimer > 0) speedMult *= 0.56;
      const speed = baseSpeed * speedMult;
      const stepDist = speed * dt;
      const nx = p.x + Math.cos(p.angle) * stepDist;
      const ny = p.y + Math.sin(p.angle) * stepDist;
      const ngx = Math.floor(nx / this.cellSize);
      const ngy = Math.floor(ny / this.cellSize);
      if (this.isCellPlayable(ngx, ngy)) {
        p.x = nx;
        p.y = ny;
      } else {
        const slideGx = Math.floor(nx / this.cellSize);
        const curGy = Math.floor(p.y / this.cellSize);
        const curGx = Math.floor(p.x / this.cellSize);
        const slideGy = Math.floor(ny / this.cellSize);
        let moved = false;
        if (this.isCellPlayable(slideGx, curGy)) {
          p.x = nx;
          moved = true;
        } else if (this.isCellPlayable(curGx, slideGy)) {
          p.y = ny;
          moved = true;
        } else {
          const offsets = [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4];
          for (const off of offsets) {
            const testAng = p.angle + off;
            const tx = p.x + Math.cos(testAng) * stepDist * 0.85;
            const ty = p.y + Math.sin(testAng) * stepDist * 0.85;
            const tgx = Math.floor(tx / this.cellSize);
            const tgy = Math.floor(ty / this.cellSize);
            if (this.isCellPlayable(tgx, tgy)) {
              p.x = tx;
              p.y = ty;
              p.angle = normalizeAngle(testAng);
              p.targetAngle = p.angle;
              moved = true;
              break;
            }
          }
        }
        if (!moved) {
          const toCenter = Math.atan2(this.worldH / 2 - p.y, this.worldW / 2 - p.x);
          const cx = p.x + Math.cos(toCenter) * stepDist * 0.6;
          const cy = p.y + Math.sin(toCenter) * stepDist * 0.6;
          if (this.isCellPlayable(Math.floor(cx / this.cellSize), Math.floor(cy / this.cellSize))) {
            p.x = cx;
            p.y = cy;
          }
          p.angle = toCenter;
          p.targetAngle = toCenter;
        }
      }
      const gx = Math.floor(p.x / this.cellSize);
      const gy = Math.floor(p.y / this.cellSize);
      if (!this.isCellPlayable(gx, gy)) {
        continue;
      }
      const cellIdx = gy * this.gridW + gx;
      const ownsCurrent = this.territory[cellIdx] === p.numId;
      if (p.powerActive > 0 && p.powerId === "magnet_claim") {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx2 = gx + dx;
            const ny2 = gy + dy;
            if (this.isCellPlayable(nx2, ny2)) {
              const nIdx = ny2 * this.gridW + nx2;
              if (this.territory[nIdx] !== p.numId && this.territory[nIdx] !== VOID_CELL) {
                this.trailGrid[nIdx] = p.numId;
                p.trailCellSet.add(nIdx);
              }
            }
          }
        }
      }
      for (const pk of this.pickups) {
        if (!pk.active) continue;
        if (distSq(p.x, p.y, pk.x, pk.y) <= 26 * 26) {
          pk.active = false;
          pk.respawnTimer = 10;
          if (pk.kind === "overdrive") {
            p.boostEnergy = 100;
            p.powerCooldown = 0;
            p.score += 120;
          } else {
            p.shieldTimer = Math.max(p.shieldTimer, 4.5);
            p.score += 100;
          }
          this.pendingEvents.push({
            id: `pk_${this.tickCount}_${p.numId}`,
            type: "pickup",
            actorName: p.name,
            actorSkinId: p.skinId,
            x: pk.x,
            y: pk.y,
            timestamp: Date.now()
          });
        }
      }
      if (!ownsCurrent) {
        p.wasOutside = true;
        const lastPt = p.trail[p.trail.length - 1];
        if (!lastPt || distSq(p.x, p.y, lastPt.x, lastPt.y) >= 20) {
          p.trail.push({ x: p.x, y: p.y });
        }
        this.stampTrailLine(p, p.lastGridX, p.lastGridY, gx, gy);
      } else if (p.wasOutside) {
        this.stampTrailLine(p, p.lastGridX, p.lastGridY, gx, gy);
        this.captureTerritory(p);
      }
      p.lastGridX = gx;
      p.lastGridY = gy;
    }
    this.resolveCollisions();
    const deltas = this.pendingDeltas;
    const events = this.pendingEvents;
    this.pendingDeltas = [];
    this.pendingEvents = [];
    return {
      tick: this.tickCount,
      serverMs: Date.now(),
      mapId: this.mapId,
      arenaShape: this.arenaShape,
      shapeSeed: this.shapeSeed,
      gridW: this.gridW,
      gridH: this.gridH,
      cellSize: this.cellSize,
      timeLeft: this.timeLeft,
      players: this.getSnapshots(forWire),
      blastZones: this.blastZones.filter((bz) => bz.active).map((bz) => ({ id: bz.id, x: Math.round(bz.x), y: Math.round(bz.y), radius: bz.radius })),
      pickups: this.pickups.filter((pk) => pk.active).map((pk) => ({ id: pk.id, kind: pk.kind, x: Math.round(pk.x), y: Math.round(pk.y) })),
      territoryDeltas: deltas.length > 0 ? deltas : void 0,
      events,
      pausedByAdmin: false,
      speedMode: this.config.speedMode
    };
  }
  stampTrailLine(p, x0, y0, x1, y1) {
    let cx = x0;
    let cy = y0;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    while (true) {
      if (this.isCellPlayable(cx, cy)) {
        const idx = cy * this.gridW + cx;
        if (this.territory[idx] !== p.numId) {
          this.trailGrid[idx] = p.numId;
          p.trailCellSet.add(idx);
        }
      }
      if (cx === x1 && cy === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy && e2 < dx) {
        const nx = cx + sx;
        if (this.isCellPlayable(nx, cy)) {
          const nIdx = cy * this.gridW + nx;
          if (this.territory[nIdx] !== p.numId) {
            this.trailGrid[nIdx] = p.numId;
            p.trailCellSet.add(nIdx);
          }
        }
      }
      if (e2 > -dy) {
        err -= dy;
        cx += sx;
      }
      if (e2 < dx) {
        err += dx;
        cy += sy;
      }
    }
  }
  captureTerritory(p) {
    p.wasOutside = false;
    let newlyClaimed = 0;
    for (const idx of p.trailCellSet) {
      if (this.trailGrid[idx] === p.numId) {
        this.trailGrid[idx] = 0;
      }
      if (this.territory[idx] !== p.numId && this.territory[idx] !== VOID_CELL) {
        this.territory[idx] = p.numId;
        this.pendingDeltas.push(idx, p.numId);
        newlyClaimed++;
      }
    }
    p.trailCellSet.clear();
    p.trail = [];
    const visited = this.bfsVisited;
    const queue = this.bfsQueue;
    visited.fill(0);
    let qHead = 0;
    let qTail = 0;
    const w = this.gridW;
    const h = this.gridH;
    const terr = this.territory;
    for (let i = 0; i < this.totalCells; i++) {
      const x = i % w;
      const y = (i - x) / w;
      const isEdge = x === 0 || x === w - 1 || y === 0 || y === h - 1;
      if ((isEdge || terr[i] === VOID_CELL) && terr[i] !== p.numId) {
        visited[i] = 1;
        queue[qTail++] = i;
      }
    }
    while (qHead < qTail) {
      const idx = queue[qHead++];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) {
        const n = idx - 1;
        if (!visited[n] && terr[n] !== p.numId) {
          visited[n] = 1;
          queue[qTail++] = n;
        }
      }
      if (x < w - 1) {
        const n = idx + 1;
        if (!visited[n] && terr[n] !== p.numId) {
          visited[n] = 1;
          queue[qTail++] = n;
        }
      }
      if (y > 0) {
        const n = idx - w;
        if (!visited[n] && terr[n] !== p.numId) {
          visited[n] = 1;
          queue[qTail++] = n;
        }
      }
      if (y < h - 1) {
        const n = idx + w;
        if (!visited[n] && terr[n] !== p.numId) {
          visited[n] = 1;
          queue[qTail++] = n;
        }
      }
    }
    for (let i = 0; i < this.totalCells; i++) {
      if (visited[i] === 0 && terr[i] !== p.numId && terr[i] !== VOID_CELL) {
        terr[i] = p.numId;
        this.pendingDeltas.push(i, p.numId);
        newlyClaimed++;
      }
    }
    if (newlyClaimed > 0) {
      p.score += newlyClaimed * 6;
      const pctGained = newlyClaimed / this.playableCells * 100;
      if (newlyClaimed >= 20) {
        this.pendingEvents.push({
          id: `claim_${this.tickCount}_${p.numId}`,
          type: "claim",
          actorName: p.name,
          actorSkinId: p.skinId,
          cellsClaimed: newlyClaimed,
          pctGained,
          x: p.x,
          y: p.y,
          timestamp: Date.now()
        });
      }
    }
    for (const bz of this.blastZones) {
      if (!bz.active) continue;
      const bGx = Math.floor(bz.x / this.cellSize);
      const bGy = Math.floor(bz.y / this.cellSize);
      if (bGx >= 0 && bGx < w && bGy >= 0 && bGy < h) {
        if (terr[bGy * w + bGx] === p.numId) {
          bz.active = false;
          bz.respawnTimer = 7.5;
          this.triggerExplosion(
            p,
            bz.x,
            bz.y,
            12,
            175,
            `Blown up by ${p.name}'s Blast Zone`
          );
        }
      }
    }
    this.recomputeCounts(p);
  }
  isHomeSafe(p) {
    if (!p.alive || p.wasOutside) return false;
    const gx = Math.floor(p.x / this.cellSize);
    const gy = Math.floor(p.y / this.cellSize);
    if (!this.isCellPlayable(gx, gy)) return true;
    return this.territory[gy * this.gridW + gx] === p.numId;
  }
  resolveCollisions() {
    const aliveList = Array.from(this.players.values()).filter((p) => p.alive);
    const toEliminate = [];
    const hitRadiusSq = 16 * 16;
    for (const attacker of aliveList) {
      for (const victim of aliveList) {
        if (victim === attacker) {
          if (attacker.trail.length > 16 && attacker.shieldTimer <= 0) {
            const safeCutoff = attacker.trail.length - 15;
            for (let i = 0; i < safeCutoff - 1; i++) {
              const a = attacker.trail[i];
              const b = attacker.trail[i + 1];
              if (pointToSegmentDistSq(attacker.x, attacker.y, a.x, a.y, b.x, b.y) < 9 * 9) {
                toEliminate.push({
                  victim: attacker,
                  killer: null,
                  reason: "Crossed own trail"
                });
                break;
              }
            }
          }
          continue;
        }
        if (!victim.wasOutside || victim.trail.length === 0) continue;
        if (victim.shieldTimer > 0) continue;
        let cut = false;
        if (victim.trail.length === 1) {
          if (distSq(attacker.x, attacker.y, victim.trail[0].x, victim.trail[0].y) < hitRadiusSq) {
            cut = true;
          }
        } else {
          for (let i = 0; i < victim.trail.length - 1; i++) {
            const a = victim.trail[i];
            const b = victim.trail[i + 1];
            if (pointToSegmentDistSq(attacker.x, attacker.y, a.x, a.y, b.x, b.y) < hitRadiusSq) {
              cut = true;
              break;
            }
          }
          if (!cut) {
            const last = victim.trail[victim.trail.length - 1];
            if (pointToSegmentDistSq(attacker.x, attacker.y, last.x, last.y, victim.x, victim.y) < hitRadiusSq) {
              cut = true;
            }
          }
        }
        if (cut) {
          toEliminate.push({
            victim,
            killer: attacker,
            reason: `Trail cut by ${attacker.name}`
          });
        }
      }
    }
    for (let i = 0; i < aliveList.length; i++) {
      for (let j = i + 1; j < aliveList.length; j++) {
        const a = aliveList[i];
        const b = aliveList[j];
        const dSq = distSq(a.x, a.y, b.x, b.y);
        if (dSq < 22 * 22) {
          const aHome = this.isHomeSafe(a);
          const bHome = this.isHomeSafe(b);
          const aDash = a.isBoosting || a.powerActive > 0 && a.powerId === "turbo_dash";
          const bDash = b.isBoosting || b.powerActive > 0 && b.powerId === "turbo_dash";
          if (aHome && !bHome && b.shieldTimer <= 0) {
            toEliminate.push({ victim: b, killer: a, reason: `Intercepted in ${a.name}'s territory` });
          } else if (bHome && !aHome && a.shieldTimer <= 0) {
            toEliminate.push({ victim: a, killer: b, reason: `Intercepted in ${b.name}'s territory` });
          } else if (!aHome && !bHome) {
            if (aDash && !bDash && b.shieldTimer <= 0) {
              toEliminate.push({ victim: b, killer: a, reason: `Rammed by dashing ${a.name}` });
            } else if (bDash && !aDash && a.shieldTimer <= 0) {
              toEliminate.push({ victim: a, killer: b, reason: `Rammed by dashing ${b.name}` });
            } else {
              const d = Math.max(1e-3, Math.sqrt(dSq));
              const nx = (b.x - a.x) / d;
              const ny = (b.y - a.y) / d;
              const aTowardB = Math.cos(a.angle) * nx + Math.sin(a.angle) * ny;
              const bTowardA = Math.cos(b.angle) * -nx + Math.sin(b.angle) * -ny;
              if (aTowardB > 0.35 && bTowardA < 0.25 && b.shieldTimer <= 0) {
                toEliminate.push({ victim: b, killer: a, reason: `Ambushed by ${a.name}` });
              } else if (bTowardA > 0.35 && aTowardB < 0.25 && a.shieldTimer <= 0) {
                toEliminate.push({ victim: a, killer: b, reason: `Ambushed by ${b.name}` });
              }
            }
          }
        }
      }
    }
    const eliminatedIds = /* @__PURE__ */ new Set();
    for (const item of toEliminate) {
      if (eliminatedIds.has(item.victim.id)) continue;
      if (!item.victim.alive) continue;
      if (this.isHomeSafe(item.victim)) continue;
      if (item.victim.spawnShield > 0 && item.killer && !item.victim.wasOutside) continue;
      eliminatedIds.add(item.victim.id);
      this.eliminatePlayer(item.victim, item.killer, item.reason);
    }
  }
  eliminatePlayer(victim, killer, reason) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.deathReason = reason;
    victim.respawnTimer = 2.6;
    const deathX = victim.x;
    const deathY = victim.y;
    let claimedCells = 0;
    if (killer && killer.id !== victim.id && killer.alive) {
      claimedCells = this.transferPlayerTerritory(victim, killer);
      killer.kills += 1;
      killer.score += 300 + claimedCells * 5;
      killer.capturedTrophies.push(victim.skinId);
      if (killer.capturedTrophies.length > 14) {
        killer.capturedTrophies.shift();
      }
    } else {
      this.clearPlayerTerritoryAndTrail(victim);
    }
    const pctGained = claimedCells / this.playableCells * 100;
    this.pendingEvents.push({
      id: `kill_${this.tickCount}_${victim.numId}`,
      type: "kill",
      actorName: killer ? killer.name : victim.name,
      actorSkinId: killer ? killer.skinId : victim.skinId,
      targetName: killer ? victim.name : void 0,
      targetSkinId: killer ? victim.skinId : void 0,
      cellsClaimed: claimedCells,
      pctGained,
      x: deathX,
      y: deathY,
      timestamp: Date.now()
    });
    this.recomputeCounts();
  }
  recomputeCounts(conqueror) {
    const counts = /* @__PURE__ */ new Map();
    let totalOwned = 0;
    for (let i = 0; i < this.totalCells; i++) {
      const owner = this.territory[i];
      if (owner > 0) {
        counts.set(owner, (counts.get(owner) || 0) + 1);
        totalOwned++;
      }
    }
    let dominantPlayer = null;
    for (const p of this.players.values()) {
      const c = counts.get(p.numId) || 0;
      p.territoryCells = c;
      p.territoryPct = c / this.playableCells * 100;
      if (p.territoryPct > p.peakPct) {
        p.peakPct = p.territoryPct;
      }
      if (p.alive && c === 0 && conqueror && conqueror.id !== p.id) {
        this.eliminatePlayer(p, conqueror, `Territory conquered by ${conqueror.name}`);
      }
      if (p.alive && !dominantPlayer) {
        const otherOwned = totalOwned - c;
        if (p.territoryPct >= 92 || p.territoryPct >= 88 && otherOwned === 0) {
          dominantPlayer = p;
        }
      }
    }
    if (dominantPlayer && dominantPlayer.territoryPct < 99.95) {
      let swept = 0;
      for (let i = 0; i < this.totalCells; i++) {
        const val = this.territory[i];
        if (val !== VOID_CELL && val !== dominantPlayer.numId) {
          this.territory[i] = dominantPlayer.numId;
          this.pendingDeltas.push(i, dominantPlayer.numId);
          swept++;
        }
      }
      if (swept > 0) {
        for (const other of this.players.values()) {
          if (other.id !== dominantPlayer.id) {
            other.territoryCells = 0;
            other.territoryPct = 0;
            if (other.alive) {
              other.alive = false;
              other.deathReason = `Arena conquered by ${dominantPlayer.name}`;
            }
          }
        }
        dominantPlayer.territoryCells = this.playableCells;
        dominantPlayer.territoryPct = 100;
        dominantPlayer.peakPct = 100;
        dominantPlayer.score += swept * 4;
        this.pendingEvents.push({
          id: `vic_${this.tickCount}_${dominantPlayer.numId}`,
          type: "victory",
          actorName: dominantPlayer.name,
          actorSkinId: dominantPlayer.skinId,
          cellsClaimed: swept,
          pctGained: 100,
          x: dominantPlayer.x,
          y: dominantPlayer.y,
          timestamp: Date.now()
        });
      }
    }
  }
  isVoidAhead(bot, angle, lookAheadDist) {
    const steps = 4;
    for (let i = 1; i <= steps; i++) {
      const d = lookAheadDist * i / steps;
      const gx = Math.floor((bot.x + Math.cos(angle) * d) / this.cellSize);
      const gy = Math.floor((bot.y + Math.sin(angle) * d) / this.cellSize);
      if (!this.isCellPlayable(gx, gy)) return true;
    }
    return false;
  }
  updateBotAi(bot, dt) {
    bot.aiTimer -= dt;
    bot.boostInput = false;
    if (this.isVoidAhead(bot, bot.angle, 120)) {
      const toCenter = Math.atan2(this.worldH / 2 - bot.y, this.worldW / 2 - bot.x);
      bot.targetAngle = toCenter;
      return;
    }
    const diffScale = this.config.botDifficulty === "ruthless" ? 1.35 : this.config.botDifficulty === "casual" ? 0.65 : 1;
    let huntTarget = null;
    const huntRadiusSq = 280 * diffScale * (280 * diffScale);
    for (const other of this.players.values()) {
      if (!other.alive || other.id === bot.id || !other.wasOutside || other.trail.length === 0) continue;
      for (let i = 0; i < other.trail.length; i += 2) {
        const pt = other.trail[i];
        const d2 = distSq(bot.x, bot.y, pt.x, pt.y);
        if (d2 < huntRadiusSq && (!huntTarget || d2 < huntTarget.dSq)) {
          huntTarget = { x: pt.x, y: pt.y, dSq: d2 };
        }
      }
    }
    let threatNear = false;
    if (bot.wasOutside && bot.trail.length > 4) {
      for (const other of this.players.values()) {
        if (!other.alive || other.id === bot.id) continue;
        if (distSq(other.x, other.y, bot.x, bot.y) < 300 * 300) {
          threatNear = true;
          break;
        }
      }
    }
    if (bot.wasOutside) {
      bot.aiStepsOutside += dt;
    } else {
      bot.aiStepsOutside = 0;
    }
    if (bot.powerCooldown <= 0 && this.config.botDifficulty !== "casual") {
      if (threatNear && bot.wasOutside || huntTarget && huntTarget.dSq < 150 * 150) {
        this.activateSkinPower(bot);
      }
    }
    const maxOutsideTime = this.config.botDifficulty === "casual" ? 2.1 : 3;
    if (bot.wasOutside && (threatNear || bot.aiStepsOutside > maxOutsideTime)) {
      const home = this.findNearestOwnedCell(bot);
      if (home) {
        bot.targetAngle = Math.atan2(home.y - bot.y, home.x - bot.x);
        if (threatNear && bot.boostEnergy > 30) {
          bot.boostInput = true;
        }
        return;
      }
    }
    if (huntTarget && (!bot.wasOutside || bot.aiStepsOutside < 1.5)) {
      bot.targetAngle = Math.atan2(huntTarget.y - bot.y, huntTarget.x - bot.x);
      if (huntTarget.dSq < 190 * 190 && bot.boostEnergy > 40 && this.config.botDifficulty !== "casual") {
        bot.boostInput = true;
      }
      return;
    }
    if (bot.aiTimer <= 0) {
      bot.aiTimer = 0.45 + Math.random() * 0.7;
      if (Math.random() < 0.25) {
        bot.aiTurnDir *= -1;
      }
      const turnAmt = bot.wasOutside ? 0.6 + Math.random() * 0.55 : (Math.random() - 0.5) * 0.9;
      bot.targetAngle = normalizeAngle(bot.angle + bot.aiTurnDir * turnAmt);
    }
  }
  findNearestOwnedCell(p) {
    const gx = Math.floor(p.x / this.cellSize);
    const gy = Math.floor(p.y / this.cellSize);
    let bestDist = Infinity;
    let bestX = -1;
    let bestY = -1;
    const radius = 38;
    for (let dy = -radius; dy <= radius; dy += 2) {
      const cy = gy + dy;
      if (cy < 0 || cy >= this.gridH) continue;
      for (let dx = -radius; dx <= radius; dx += 2) {
        const cx = gx + dx;
        if (cx < 0 || cx >= this.gridW) continue;
        if (this.territory[cy * this.gridW + cx] === p.numId) {
          const d = dx * dx + dy * dy;
          if (d < bestDist) {
            bestDist = d;
            bestX = (cx + 0.5) * this.cellSize;
            bestY = (cy + 0.5) * this.cellSize;
          }
        }
      }
    }
    if (bestX === -1) return null;
    return { x: bestX, y: bestY };
  }
  getFullStatePayload() {
    this.pendingDeltas = [];
    this.pendingEvents = [];
    return {
      tick: this.tickCount,
      mapId: this.mapId,
      arenaShape: this.arenaShape,
      shapeSeed: this.shapeSeed,
      gridW: this.gridW,
      gridH: this.gridH,
      cellSize: this.cellSize,
      timeLeft: this.timeLeft,
      players: this.getSnapshots(true),
      blastZones: this.blastZones.filter((bz) => bz.active).map((bz) => ({ id: bz.id, x: Math.round(bz.x), y: Math.round(bz.y), radius: bz.radius })),
      pickups: this.pickups.filter((pk) => pk.active).map((pk) => ({ id: pk.id, kind: pk.kind, x: Math.round(pk.x), y: Math.round(pk.y) })),
      territoryRle: encodeRle(this.territory),
      events: []
    };
  }
  getSnapshots(forWire = false) {
    const out = [];
    for (const p of this.players.values()) {
      out.push(this.toSnapshot(p, forWire));
    }
    return out;
  }
  toSnapshot(p, forWire = false) {
    return {
      id: p.id,
      numId: p.numId,
      name: p.name,
      countryCode: p.countryCode,
      skinId: p.skinId,
      isBot: p.isBot,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      angle: Math.round(p.angle * 1e3) / 1e3,
      alive: p.alive,
      spawnShield: Math.round(p.spawnShield * 10) / 10,
      score: p.score,
      kills: p.kills,
      capturedTrophies: [...p.capturedTrophies],
      territoryCells: p.territoryCells,
      territoryPct: Math.round(p.territoryPct * 100) / 100,
      peakPct: Math.round(p.peakPct * 100) / 100,
      boostEnergy: Math.round(p.boostEnergy),
      isBoosting: p.isBoosting,
      powerId: p.powerId,
      powerCooldown: Math.round(p.powerCooldown * 10) / 10,
      powerMaxCooldown: p.powerMaxCooldown,
      powerActive: Math.round(p.powerActive * 10) / 10,
      hasShield: p.shieldTimer > 0,
      slowedTimer: Math.round(p.slowedTimer * 10) / 10,
      trail: forWire ? simplifyTrailForWire(p.trail) : p.trail,
      deathReason: p.deathReason
    };
  }
};

// src/shared/badges.ts
var BADGES_META = [
  {
    id: "first_win",
    label: "First Crown",
    desc: "Win your first match",
    tier: "Bronze",
    color: "#F59E0B",
    rewardCoins: 50
  },
  {
    id: "territory_50",
    label: "Half-World",
    desc: "Capture 50%+ arena territory",
    tier: "Bronze",
    color: "#10B981",
    rewardCoins: 60
  },
  {
    id: "territory_75",
    label: "Dominator",
    desc: "Capture 75%+ arena territory",
    tier: "Silver",
    color: "#22D3EE",
    rewardCoins: 100
  },
  {
    id: "arena_sweep",
    label: "100% Sweep",
    desc: "Conquer 100% of any world",
    tier: "Diamond",
    color: "#38BDF8",
    rewardCoins: 200
  },
  {
    id: "streak_3",
    label: "On Fire",
    desc: "Achieve 3 wins in a row",
    tier: "Silver",
    color: "#F97316",
    rewardCoins: 90
  },
  {
    id: "streak_5",
    label: "Unstoppable",
    desc: "Achieve 5 wins in a row",
    tier: "Gold",
    color: "#FB7185",
    rewardCoins: 180
  },
  {
    id: "veteran_10",
    label: "Veteran",
    desc: "Complete 10 matches",
    tier: "Bronze",
    color: "#A855F7",
    rewardCoins: 75
  },
  {
    id: "veteran_25",
    label: "Legend",
    desc: "Complete 25 matches",
    tier: "Gold",
    color: "#C084FC",
    rewardCoins: 200
  },
  {
    id: "blade_10",
    label: "Trail Cutter",
    desc: "Eliminate 10 rivals total",
    tier: "Bronze",
    color: "#EC4899",
    rewardCoins: 60
  },
  {
    id: "blade_50",
    label: "Reaper",
    desc: "Eliminate 50 rivals total",
    tier: "Gold",
    color: "#F43F5E",
    rewardCoins: 220
  },
  {
    id: "high_scorer",
    label: "Score Titan",
    desc: "Reach 25,000+ score in one game",
    tier: "Silver",
    color: "#FACC15",
    rewardCoins: 120
  },
  {
    id: "skill_collector",
    label: "Armory Pro",
    desc: "Unlock 4+ Ranked fighters",
    tier: "Silver",
    color: "#34D399",
    rewardCoins: 100
  },
  {
    id: "master_arsenal",
    label: "Mythic Master",
    desc: "Unlock all 14 Ranked fighters",
    tier: "Diamond",
    color: "#FDE047",
    rewardCoins: 350
  },
  {
    id: "ad_supporter",
    label: "Arena Patron",
    desc: "Claim a Sponsor Ad Reward",
    tier: "Bronze",
    color: "#60A5FA",
    rewardCoins: 50
  }
];
function evaluateUnlockedBadges(params) {
  const current = new Set(params.existing);
  const checks = [
    ["first_win", params.wins >= 1],
    ["territory_50", params.bestPct >= 50 || params.latestPct >= 50],
    ["territory_75", params.bestPct >= 75 || params.latestPct >= 75],
    ["arena_sweep", params.latestPct >= 99.9 || params.bestPct >= 99.9],
    ["streak_3", params.bestWinStreak >= 3],
    ["streak_5", params.bestWinStreak >= 5],
    ["veteran_10", params.gamesPlayed >= 10],
    ["veteran_25", params.gamesPlayed >= 25],
    ["blade_10", params.totalKills >= 10],
    ["blade_50", params.totalKills >= 50],
    ["high_scorer", params.bestScore >= 25e3],
    ["skill_collector", params.unlockedSkinsCount >= 4],
    ["master_arsenal", params.unlockedSkinsCount >= params.totalSkinsCount],
    ["ad_supporter", params.adRewardsCount >= 1]
  ];
  const newlyEarned = [];
  for (const [id, met] of checks) {
    if (met && !current.has(id)) {
      current.add(id);
      const meta = BADGES_META.find((b) => b.id === id);
      if (meta) newlyEarned.push(meta);
    }
  }
  return {
    badges: Array.from(current),
    newlyEarned
  };
}

// src/shared/types.ts
var MAX_ROOM_PLAYERS = 8;

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var DATA_DIR = path.join(process.cwd(), ".data");
var LEADERBOARD_FILE = path.join(DATA_DIR, "leaderboard.json");
var ACCOUNTS_FILE = path.join(DATA_DIR, "accounts.json");
var SESSIONS_FILE = path.join(DATA_DIR, "sessions.json");
var MAX_TOTAL_ROOMS = 250;
var MAX_WS_PER_IP = 16;
var MAX_CHAT_HISTORY = 40;
var MAX_CHAT_LEN = 160;
var MAX_SIGNAL_BYTES = 32768;
var SESSION_COOKIE_NAME = "chromaloop_sid";
var SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1e3;
function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
  }
}
function readJsonArray(filePath) {
  try {
    ensureDataDir();
    if (!fs.existsSync(filePath)) {
      return [];
    }
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function writeJsonArray(filePath, items) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(items, null, 2), "utf-8");
  } catch {
  }
}
var memoryLeaderboard = readJsonArray(LEADERBOARD_FILE);
var memoryAccounts = readJsonArray(ACCOUNTS_FILE);
var memorySessions = readJsonArray(SESSIONS_FILE).filter(
  (s) => s && typeof s.expiresAt === "number" && s.expiresAt > Date.now()
);
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
function hashSessionToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
function sanitizeUsername(raw) {
  if (typeof raw !== "string") return null;
  const normalized = raw.trim().toLowerCase();
  return /^[a-z0-9_]{3,20}$/.test(normalized) ? normalized : null;
}
function computeLevelFromXp(xp) {
  return Math.max(1, Math.floor(Math.max(0, xp) / 500) + 1);
}
function getNormalizedUnlockedSkins(acc) {
  const level = computeLevelFromXp(acc.xp);
  const owned = new Set(DEFAULT_STARTER_SKINS);
  if (Array.isArray(acc.unlockedSkins)) {
    for (const id of acc.unlockedSkins) {
      if (SKINS.some((s) => s.id === id)) owned.add(id);
    }
  }
  for (const s of SKINS) {
    if (level >= s.unlockLevel) {
      owned.add(s.id);
    }
  }
  return Array.from(owned);
}
function toAccountSummary(acc) {
  const level = computeLevelFromXp(acc.xp);
  return {
    id: acc.id,
    username: acc.username,
    nickname: acc.nickname,
    countryCode: acc.countryCode,
    skinId: acc.skinId,
    xp: acc.xp,
    level,
    coins: acc.coins,
    unlockedSkins: getNormalizedUnlockedSkins(acc),
    adRewardsCount: acc.adRewardsCount || 0,
    adCoinsEarned: acc.adCoinsEarned || 0,
    gamesPlayed: acc.gamesPlayed,
    wins: acc.wins,
    winStreak: acc.winStreak,
    bestWinStreak: acc.bestWinStreak,
    bestPct: acc.bestPct,
    bestScore: acc.bestScore,
    totalKills: acc.totalKills,
    achievements: acc.achievements,
    recentMatches: acc.recentMatches,
    createdAt: acc.createdAt
  };
}
function parseCookies(req) {
  const header = req.headers.cookie;
  const result = {};
  if (!header) return result;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}
function isHttpsRequest(req) {
  const xfProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  return Boolean(req.secure || xfProto === "https");
}
function setSessionCookie(req, res, token) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1e3)}`,
    secure ? "SameSite=None" : "SameSite=Lax"
  ];
  if (secure) {
    parts.push("Secure", "Partitioned");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}
function clearSessionCookie(req, res) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "Max-Age=0",
    secure ? "SameSite=None" : "SameSite=Lax"
  ];
  if (secure) {
    parts.push("Secure", "Partitioned");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}
function createAccountSession(userId) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  memorySessions = memorySessions.filter((s) => s.expiresAt > now);
  memorySessions.push({
    tokenHash: hashSessionToken(rawToken),
    userId,
    expiresAt: now + SESSION_TTL_MS
  });
  if (memorySessions.length > 2e3) {
    memorySessions = memorySessions.slice(-2e3);
  }
  writeJsonArray(SESSIONS_FILE, memorySessions);
  return rawToken;
}
function verifyMutationCsrf(req) {
  if (req.headers["x-requested-with"] === "ChromaLoop") return true;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const targetHost = String(req.headers["x-forwarded-host"] || req.headers.host || "");
    return Boolean(originHost && targetHost && originHost === targetHost);
  } catch {
    return false;
  }
}
function resolveAuthenticatedAccount(req, requireCsrfOnCookie = false) {
  const authHeader = req.headers.authorization;
  let token = "";
  let fromCookie = false;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      fromCookie = true;
    }
  }
  if (!token) return null;
  if (fromCookie && requireCsrfOnCookie && !verifyMutationCsrf(req)) {
    return null;
  }
  const hashed = hashSessionToken(token);
  const session = memorySessions.find((s) => s.tokenHash === hashed && s.expiresAt > Date.now());
  if (!session) return null;
  return memoryAccounts.find((a) => a.id === session.userId) || null;
}
function upsertLeaderboardForEntry(entry) {
  memoryLeaderboard.push(entry);
  memoryLeaderboard.sort((a, b) => b.territoryPct - a.territoryPct || b.score - a.score);
  memoryLeaderboard = memoryLeaderboard.slice(0, 100);
  writeJsonArray(LEADERBOARD_FILE, memoryLeaderboard);
}
var rooms = /* @__PURE__ */ new Map();
var clients = /* @__PURE__ */ new Map();
var ipWsCounts = /* @__PURE__ */ new Map();
var rateBuckets = /* @__PURE__ */ new Map();
var pendingStkCheckouts = /* @__PURE__ */ new Map();
function isDarajaConfigured() {
  return Boolean(
    process.env.MPESA_CONSUMER_KEY?.trim() && process.env.MPESA_CONSUMER_SECRET?.trim() && process.env.MPESA_SHORTCODE?.trim() && process.env.MPESA_PASSKEY?.trim()
  );
}
function getDarajaBaseUrl() {
  return process.env.MPESA_ENV === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke";
}
function formatMpesaTimestamp(date = /* @__PURE__ */ new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate()) + pad(date.getHours()) + pad(date.getMinutes()) + pad(date.getSeconds());
}
async function initiateDarajaStkPush(params) {
  const baseUrl = getDarajaBaseUrl();
  const key = process.env.MPESA_CONSUMER_KEY.trim();
  const secret = process.env.MPESA_CONSUMER_SECRET.trim();
  const shortcode = process.env.MPESA_SHORTCODE.trim();
  const passkey = process.env.MPESA_PASSKEY.trim();
  const authHeader = Buffer.from(`${key}:${secret}`).toString("base64");
  const tokenRes = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${authHeader}` }
  });
  if (!tokenRes.ok) {
    throw new Error("Failed to authenticate with Safaricom Daraja");
  }
  const tokenJson = await tokenRes.json();
  if (!tokenJson.access_token) {
    throw new Error("Missing Daraja access token");
  }
  const timestamp = formatMpesaTimestamp();
  const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");
  const stkRes = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenJson.access_token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.max(1, Math.round(params.amountKes)),
      PartyA: params.phone254,
      PartyB: shortcode,
      PhoneNumber: params.phone254,
      CallBackURL: params.callbackUrl,
      AccountReference: params.accountRef.slice(0, 12),
      TransactionDesc: params.description.slice(0, 20)
    })
  });
  const stkData = await stkRes.json();
  if (!stkRes.ok || stkData.ResponseCode !== "0" || !stkData.CheckoutRequestID) {
    throw new Error(stkData.errorMessage || "M-Pesa STK Push request declined");
  }
  return {
    checkoutRequestId: stkData.CheckoutRequestID,
    customerMessage: stkData.CustomerMessage || "Check your phone to enter your M-Pesa PIN."
  };
}
function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length > 0) {
    return fwd.split(",")[0].trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress || "unknown").slice(0, 64);
}
function checkRateLimit(key, maxRequests, windowMs) {
  const now = Date.now();
  const list = rateBuckets.get(key) || [];
  const filtered = list.filter((ts) => now - ts < windowMs);
  if (filtered.length >= maxRequests) {
    rateBuckets.set(key, filtered);
    return false;
  }
  filtered.push(now);
  rateBuckets.set(key, filtered);
  return true;
}
function stripControlChars(val) {
  return val.replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E]/g, "");
}
function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  do {
    code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  } while (rooms.has(code));
  return code;
}
function sanitizeRoomCode(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = raw.toUpperCase().trim();
  return /^[A-Z0-9]{4,8}$/.test(cleaned) ? cleaned : null;
}
function sanitizeName(name) {
  if (typeof name !== "string") return "Player";
  const trimmed = stripControlChars(name).trim().slice(0, 16);
  return trimmed || "Player";
}
function sanitizeChatText(text) {
  if (typeof text !== "string") return "";
  return stripControlChars(text).replace(/\s+/g, " ").trim().slice(0, MAX_CHAT_LEN);
}
function sanitizeCountryCode(code) {
  if (typeof code === "string") {
    const upper = code.trim().toUpperCase();
    if (COUNTRIES.some((c) => c.code === upper)) {
      return upper;
    }
  }
  return "GLOBAL";
}
function sanitizeSkinId(skinId) {
  if (typeof skinId === "string" && SKINS.some((s) => s.id === skinId)) {
    return skinId;
  }
  return SKINS[0].id;
}
function sanitizeMapId(mapId) {
  if (typeof mapId === "string" && MAPS.some((m) => m.id === mapId)) {
    return mapId;
  }
  return "ocean";
}
function sanitizeShape(shape) {
  const valid = ["circle", "hexagon", "diamond", "stadium", "star", "random", "square"];
  if (typeof shape === "string" && valid.includes(shape)) {
    return shape;
  }
  return "circle";
}
function sanitizeVoiceSignal(raw) {
  if (!raw || typeof raw !== "object") return null;
  const serializedLen = JSON.stringify(raw).length;
  if (serializedLen > MAX_SIGNAL_BYTES) return null;
  const obj = raw;
  if ((obj.type === "offer" || obj.type === "answer") && typeof obj.sdp === "string") {
    if (obj.sdp.length > 24576) return null;
    return { type: obj.type, sdp: obj.sdp };
  }
  if (obj.type === "candidate" && obj.candidate && typeof obj.candidate === "object") {
    const cand = obj.candidate;
    if (typeof cand.candidate !== "string" || cand.candidate.length > 2048) return null;
    return {
      type: "candidate",
      candidate: {
        candidate: cand.candidate,
        sdpMid: typeof cand.sdpMid === "string" ? cand.sdpMid.slice(0, 64) : void 0,
        sdpMLineIndex: typeof cand.sdpMLineIndex === "number" ? cand.sdpMLineIndex : void 0,
        usernameFragment: typeof cand.usernameFragment === "string" ? cand.usernameFragment.slice(0, 64) : void 0
      }
    };
  }
  return null;
}
function sanitizePhoneNumber(raw) {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/[\s\-+()]/g, "");
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`;
  return null;
}
function sanitizeMpesaDisplayPhone(raw) {
  if (typeof raw !== "string") return "";
  return stripControlChars(raw).replace(/[^0-9+\-\s]/g, "").trim().slice(0, 18);
}
function sanitizeMpesaTxCode(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = stripControlChars(raw).toUpperCase().replace(/[^A-Z0-9]/g, "").trim();
  return /^[A-Z0-9]{8,14}$/.test(cleaned) ? cleaned : null;
}
function sanitizeKesAmount(raw, min = 10, max = 1e5) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  if (rounded < min || rounded > max) return null;
  return rounded;
}
function verifyAdminToken(room, client, provided) {
  if (room.hostId !== client.id) return false;
  if (typeof provided !== "string" || !provided) return false;
  const expected = Buffer.from(room.adminToken, "utf8");
  const actual = Buffer.from(provided, "utf8");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}
function sendJson(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}
function pushSystemChat(room, text) {
  const sysMsg = {
    id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    senderId: "system",
    senderName: "Arena Control",
    senderSkinId: "cobalt",
    text: text.slice(0, MAX_CHAT_LEN),
    createdAt: Date.now(),
    system: true
  };
  room.chatHistory.push(sysMsg);
  if (room.chatHistory.length > MAX_CHAT_HISTORY) {
    room.chatHistory.shift();
  }
  broadcastRoom(room, { type: "chat_message", message: sysMsg });
}
function isRoomWagerRequired(room) {
  return (room.settings.roomKind === "wager" || room.settings.wager.enabled) && room.settings.wager.entryFeeKes > 0;
}
function computeTotalPotKes(room) {
  let seatSum = 0;
  for (const c of room.clients.values()) {
    if (c.seatStatus === "paid") {
      seatSum += c.paidAmountKes;
    }
  }
  return seatSum + Math.max(0, room.settings.wager.bonusPotKes || 0);
}
function computeSideBetPotKes(room) {
  return room.sideBets.filter((b) => b.status === "approved").reduce((acc, b) => acc + b.amountKes, 0);
}
function getRoomInfo(room) {
  const wagerRequired = isRoomWagerRequired(room);
  const players = [];
  let num = 1;
  for (const c of room.clients.values()) {
    const isAdmin = c.id === room.hostId;
    const isSpectator = isAdmin && room.settings.wager.enabled && !room.settings.wager.adminPlays || wagerRequired && !isAdmin && c.seatStatus !== "paid";
    players.push({
      id: c.id,
      numId: num++,
      name: c.name,
      countryCode: c.countryCode,
      skinId: c.skinId,
      isHost: isAdmin,
      isAdmin,
      isBot: false,
      ready: !wagerRequired || isAdmin || c.seatStatus === "paid",
      seatStatus: wagerRequired ? isAdmin && c.seatStatus !== "paid" ? "free" : c.seatStatus : "free",
      paidAmountKes: c.paidAmountKes,
      role: isSpectator ? "spectator" : "fighter"
    });
  }
  return {
    code: room.code,
    status: room.status,
    maxPlayers: MAX_ROOM_PLAYERS,
    settings: room.settings,
    players,
    pausedByAdmin: room.pausedByAdmin,
    wagerState: {
      totalPotKes: computeTotalPotKes(room),
      sideBetPotKes: computeSideBetPotKes(room),
      darajaConfigured: isDarajaConfigured(),
      claims: room.claims.slice(-30),
      sideBets: room.sideBets.slice(-40),
      payoutSummary: room.payoutSummary
    }
  };
}
function getRoomVoicePeers(room) {
  const peers = [];
  for (const [playerId, muted] of room.voicePeers.entries()) {
    const c = room.clients.get(playerId);
    if (!c) continue;
    peers.push({
      playerId,
      name: c.name,
      skinId: c.skinId,
      muted
    });
  }
  return peers;
}
function broadcastRoom(room, payload, dropIfCongested = false, hasTerritoryDeltas = false) {
  let raw = null;
  for (const c of room.clients.values()) {
    if (c.ws.readyState !== WebSocket.OPEN) continue;
    if (dropIfCongested && c.ws.bufferedAmount > 48 * 1024) {
      if (hasTerritoryDeltas) {
        c.needsTerritoryResync = true;
      }
      continue;
    }
    if (dropIfCongested && c.needsTerritoryResync && room.engine && c.ws.bufferedAmount < 16 * 1024) {
      c.needsTerritoryResync = false;
      sendJson(c.ws, {
        type: "world_tick",
        world: room.engine.getFullStatePayload()
      });
      continue;
    }
    if (!raw) raw = JSON.stringify(payload);
    c.ws.send(raw);
  }
}
function stopRoomLoop(room) {
  if (room.interval) {
    clearInterval(room.interval);
    room.interval = null;
  }
}
function computePayoutSummary(room, sortedPlayers, settledByAdmin = false) {
  if (!room.settings.wager.enabled && room.settings.roomKind !== "wager") {
    return void 0;
  }
  const totalPotKes = computeTotalPotKes(room);
  const sideBetPotKes = computeSideBetPotKes(room);
  const winner = sortedPlayers[0];
  if (!winner) return void 0;
  const runnerUp = sortedPlayers[1];
  let winnerPayoutKes = totalPotKes;
  let runnerUpPayoutKes = 0;
  let hostFeeKes = 0;
  if (room.settings.wager.payoutSplit === "top_two" && runnerUp) {
    winnerPayoutKes = Math.round(totalPotKes * 0.8);
    runnerUpPayoutKes = Math.max(0, totalPotKes - winnerPayoutKes);
  } else if (room.settings.wager.payoutSplit === "host_cut_10") {
    hostFeeKes = Math.round(totalPotKes * 0.1);
    winnerPayoutKes = Math.max(0, totalPotKes - hostFeeKes);
  }
  const approvedBets = room.sideBets.filter((b) => b.status === "approved");
  const winningBets = approvedBets.filter((b) => b.targetPlayerId === winner.id);
  const winningStakeSum = winningBets.reduce((acc, b) => acc + b.amountKes, 0);
  const sideBetWinners = winningStakeSum > 0 ? winningBets.map((b) => ({
    bettorName: b.bettorName,
    targetPlayerName: b.targetPlayerName,
    stakedKes: b.amountKes,
    wonKes: Math.round(b.amountKes / winningStakeSum * sideBetPotKes)
  })) : [];
  return {
    totalPotKes,
    sideBetPotKes,
    winnerId: winner.id,
    winnerName: winner.name,
    winnerSkinId: winner.skinId,
    winnerCountryCode: winner.countryCode,
    winnerPayoutKes,
    runnerUpName: runnerUp?.name,
    runnerUpPayoutKes: runnerUpPayoutKes > 0 ? runnerUpPayoutKes : void 0,
    hostFeeKes,
    sideBetWinners,
    settledByAdmin
  };
}
function finishRoomMatch(room, players, settledByAdmin = false) {
  if (room.status === "ended") return;
  room.status = "ended";
  room.pausedByAdmin = false;
  stopRoomLoop(room);
  const sorted = [...players].sort((a, b) => {
    if (room.settings.wager.enabled && room.settings.wager.winRule === "last_standing") {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
    }
    return b.territoryPct - a.territoryPct || b.score - a.score;
  });
  const payoutSummary = computePayoutSummary(room, sorted, settledByAdmin);
  room.payoutSummary = payoutSummary;
  broadcastRoom(room, {
    type: "room_updated",
    room: getRoomInfo(room)
  });
  broadcastRoom(room, {
    type: "match_ended",
    winner: sorted[0] || null,
    players: sorted,
    payoutSummary,
    entryFeeKes: room.settings.wager.entryFeeKes
  });
}
function startRoomMatch(room) {
  stopRoomLoop(room);
  room.status = "playing";
  room.pausedByAdmin = false;
  room.payoutSummary = void 0;
  const wagerRequired = isRoomWagerRequired(room);
  const effectiveMatchMode = room.settings.wager.enabled && room.settings.wager.winRule === "timed_highest" ? "timed" : room.settings.wager.enabled && (room.settings.wager.winRule === "target_pct" || room.settings.wager.winRule === "last_standing") ? "endless" : room.settings.matchMode;
  room.engine = new TerritoryEngine({
    mapId: room.settings.mapId,
    arenaShape: room.settings.arenaShape,
    arenaSize: room.settings.arenaSize,
    speedMode: room.settings.speedMode,
    matchMode: effectiveMatchMode,
    botDifficulty: "competitive",
    autoRespawnBots: true
  });
  let spawnedFighters = 0;
  for (const c of room.clients.values()) {
    const isAdmin = c.id === room.hostId;
    if (isAdmin && room.settings.wager.enabled && !room.settings.wager.adminPlays) {
      continue;
    }
    if (wagerRequired && !isAdmin && c.seatStatus !== "paid") {
      continue;
    }
    room.engine.addPlayer(c.id, c.name, c.skinId, false, c.countryCode);
    spawnedFighters++;
  }
  room.startedContenderCount = spawnedFighters;
  if (room.settings.roomKind === "public" && room.settings.isPublic && room.settings.botCount > 0) {
    room.engine.addBots(room.settings.botCount);
  }
  const initialPayload = room.engine.getFullStatePayload();
  broadcastRoom(room, {
    type: "match_started",
    room: getRoomInfo(room),
    world: initialPayload,
    chatHistory: room.chatHistory,
    voicePeers: getRoomVoicePeers(room)
  });
  room.lastTickMs = Date.now();
  room.lastPauseBroadcastMs = 0;
  room.interval = setInterval(() => {
    if (!room.engine || room.status !== "playing") return;
    const now = Date.now();
    const dt = (now - room.lastTickMs) / 1e3;
    room.lastTickMs = now;
    if (room.pausedByAdmin) {
      if (now - room.lastPauseBroadcastMs >= 250) {
        room.lastPauseBroadcastMs = now;
        broadcastRoom(
          room,
          {
            type: "world_tick",
            world: room.engine.getPausedPayload("Match paused by Room Admin")
          },
          true
        );
      }
      return;
    }
    const tickPayload = room.engine.step(dt, true);
    broadcastRoom(
      room,
      {
        type: "world_tick",
        world: tickPayload
      },
      true,
      Boolean(tickPayload.territoryDeltas && tickPayload.territoryDeltas.length > 0)
    );
    if (tickPayload.players.some((p) => p.territoryPct >= 99.9)) {
      finishRoomMatch(room, tickPayload.players, false);
      return;
    }
    if (effectiveMatchMode === "timed" && tickPayload.timeLeft <= 0) {
      finishRoomMatch(room, tickPayload.players, false);
      return;
    }
    if (room.settings.wager.enabled && room.settings.wager.winRule === "target_pct") {
      const target = Math.max(15, Math.min(95, room.settings.wager.targetPct || 40));
      if (tickPayload.players.some((p) => p.territoryPct >= target)) {
        finishRoomMatch(room, tickPayload.players, false);
        return;
      }
    }
    if (room.settings.wager.enabled && room.settings.wager.winRule === "last_standing" && room.startedContenderCount >= 2) {
      const aliveCount = tickPayload.players.filter((p) => p.alive).length;
      if (aliveCount <= 1) {
        finishRoomMatch(room, tickPayload.players, false);
        return;
      }
    }
  }, 33);
}
function leaveCurrentRoom(client) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  client.seatStatus = "free";
  client.paidAmountKes = 0;
  if (!room) return;
  const wasInVoice = room.voicePeers.delete(client.id);
  room.clients.delete(client.id);
  if (room.engine) {
    room.engine.removePlayer(client.id);
  }
  if (room.clients.size === 0) {
    stopRoomLoop(room);
    if (room.persistentPublic) {
      room.status = "lobby";
      room.engine = null;
      room.hostId = "";
      room.pausedByAdmin = false;
      room.voicePeers.clear();
      room.chatHistory = [];
    } else {
      rooms.delete(room.code);
    }
    return;
  }
  if (room.hostId === client.id) {
    const nextHost = room.clients.values().next().value;
    if (nextHost) {
      room.hostId = nextHost.id;
      room.adminToken = crypto.randomBytes(24).toString("hex");
      sendJson(nextHost.ws, {
        type: "admin_promoted",
        adminToken: room.adminToken
      });
    }
  }
  broadcastRoom(room, {
    type: "room_updated",
    room: getRoomInfo(room)
  });
  if (wasInVoice) {
    broadcastRoom(room, {
      type: "voice_peers",
      peers: getRoomVoicePeers(room)
    });
  }
}
function sanitizeWagerSettings(raw, roomKind = "private") {
  const enabled = roomKind === "wager" ? true : Boolean(raw?.enabled);
  const entryFeeKes = typeof raw?.entryFeeKes === "number" && Number.isFinite(raw.entryFeeKes) ? Math.max(0, Math.min(1e5, Math.round(raw.entryFeeKes))) : roomKind === "wager" ? 0 : 0;
  const winRule = raw?.winRule === "target_pct" || raw?.winRule === "last_standing" || raw?.winRule === "timed_highest" ? raw.winRule : "timed_highest";
  const payoutSplit = raw?.payoutSplit === "top_two" || raw?.payoutSplit === "host_cut_10" || raw?.payoutSplit === "winner_all" ? raw.payoutSplit : "winner_all";
  return {
    enabled,
    entryFeeKes: enabled ? entryFeeKes : 0,
    mpesaSendNumber: sanitizeMpesaDisplayPhone(raw?.mpesaSendNumber) || "0712 345 678",
    mpesaRecipientName: sanitizeName(raw?.mpesaRecipientName || "Room Admin"),
    winRule,
    targetPct: typeof raw?.targetPct === "number" && Number.isFinite(raw.targetPct) ? Math.max(15, Math.min(95, Math.round(raw.targetPct))) : 40,
    payoutSplit,
    bettingOpen: raw?.bettingOpen !== false,
    adminPlays: raw?.adminPlays !== false,
    bonusPotKes: typeof raw?.bonusPotKes === "number" && Number.isFinite(raw.bonusPotKes) ? Math.max(0, Math.min(1e5, Math.round(raw.bonusPotKes))) : 0
  };
}
function createRoomObject(code, hostId, settings) {
  const mapId = sanitizeMapId(settings?.mapId || "ocean");
  const mapDef = getMapById(mapId);
  const roomKind = settings?.roomKind === "wager" || settings?.roomKind === "public" || settings?.roomKind === "private" ? settings.roomKind : settings?.isPublic ? "public" : "private";
  const isPublic = roomKind === "public" ? true : roomKind === "wager" ? Boolean(settings?.isPublic) : false;
  const resolvedBots = roomKind === "public" ? typeof settings?.botCount === "number" && Number.isFinite(settings.botCount) ? Math.max(0, Math.min(8, Math.round(settings.botCount))) : 3 : 0;
  return {
    code,
    status: "lobby",
    settings: {
      mapId,
      arenaShape: settings?.arenaShape ? sanitizeShape(settings.arenaShape) : mapDef.defaultShape,
      arenaSize: settings?.arenaSize || "standard",
      speedMode: settings?.speedMode || "normal",
      matchMode: settings?.matchMode || (roomKind === "wager" ? "timed" : "endless"),
      botCount: resolvedBots,
      isPublic,
      roomKind,
      wager: sanitizeWagerSettings(settings?.wager, roomKind)
    },
    clients: /* @__PURE__ */ new Map(),
    hostId,
    adminToken: crypto.randomBytes(24).toString("hex"),
    pausedByAdmin: false,
    lastPauseBroadcastMs: 0,
    startedContenderCount: 0,
    engine: null,
    interval: null,
    lastTickMs: Date.now(),
    createdAtMs: Date.now(),
    chatHistory: [],
    voicePeers: /* @__PURE__ */ new Map(),
    claims: [],
    sideBets: [],
    usedTxCodes: /* @__PURE__ */ new Set()
  };
}
async function bootstrap() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", true);
  app.use(express.json({ limit: "16kb" }));
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "microphone=(self), camera=(), geolocation=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    next();
  });
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size, connectedPlayers: clients.size });
  });
  const defaultPublic = createRoomObject("PUBLIC", "", {
    mapId: "ocean",
    arenaShape: "circle",
    arenaSize: "standard",
    speedMode: "normal",
    matchMode: "endless",
    botCount: 3,
    isPublic: true
  });
  defaultPublic.persistentPublic = true;
  rooms.set("PUBLIC", defaultPublic);
  app.get("/api/rooms", (_req, res) => {
    const publicRooms = [];
    for (const room of rooms.values()) {
      if (room.settings.isPublic && room.clients.size < MAX_ROOM_PLAYERS && room.status !== "ended") {
        publicRooms.push(getRoomInfo(room));
      }
    }
    publicRooms.sort((a, b) => b.players.length - a.players.length);
    res.json({ rooms: publicRooms });
  });
  app.post("/api/rooms", (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`http_room_${ip}`, 12, 6e4)) {
      res.status(429).json({ error: "Too many rooms created. Please wait a minute." });
      return;
    }
    if (rooms.size >= MAX_TOTAL_ROOMS) {
      res.status(503).json({ error: "Server room capacity reached. Try joining an open room." });
      return;
    }
    const body = req.body || {};
    const roomKind = body.roomKind === "wager" ? "wager" : Boolean(body.isPublic) ? "public" : "private";
    const isPublic = roomKind === "public" ? true : roomKind === "wager" ? Boolean(body.isPublic) : false;
    const code = generateRoomCode();
    const room = createRoomObject(code, "", {
      mapId: sanitizeMapId(body.mapId),
      arenaShape: body.arenaShape ? sanitizeShape(body.arenaShape) : void 0,
      isPublic,
      roomKind,
      wager: body.wager,
      botCount: roomKind === "public" ? typeof body.botCount === "number" && Number.isFinite(body.botCount) ? Math.max(0, Math.min(8, Math.round(body.botCount))) : 3 : 0
    });
    rooms.set(code, room);
    const proto = req.headers["x-forwarded-proto"] || req.protocol || "https";
    const host = req.headers["x-forwarded-host"] || req.get("host") || "localhost:3000";
    const joinUrl = `${proto}://${host}/?room=${code}`;
    res.status(201).json({ code, joinUrl, room: getRoomInfo(room) });
  });
  app.post("/api/mpesa/callback", (req, res) => {
    const configuredSecret = process.env.MPESA_CALLBACK_SECRET?.trim();
    if (configuredSecret) {
      const provided = String(req.query.secret || req.headers["x-mpesa-secret"] || "");
      const expectedBuf = Buffer.from(configuredSecret, "utf8");
      const providedBuf = Buffer.from(provided, "utf8");
      if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
        res.status(403).json({ error: "Invalid callback signature" });
        return;
      }
    }
    const stkCallback = req.body?.Body?.stkCallback;
    const checkoutId = typeof stkCallback?.CheckoutRequestID === "string" ? stkCallback.CheckoutRequestID : "";
    const pending = pendingStkCheckouts.get(checkoutId);
    if (!pending) {
      res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });
      return;
    }
    pendingStkCheckouts.delete(checkoutId);
    if (Number(stkCallback?.ResultCode) === 0) {
      const items = stkCallback?.CallbackMetadata?.Item || [];
      const receipt = String(
        items.find((i) => i.Name === "MpesaReceiptNumber")?.Value || checkoutId.slice(-10).toUpperCase()
      ).toUpperCase().slice(0, 14);
      const room = rooms.get(pending.roomCode);
      const payer = room?.clients.get(pending.playerId);
      if (room && payer) {
        room.usedTxCodes.add(receipt);
        if (pending.purpose === "seat") {
          payer.seatStatus = "paid";
          payer.paidAmountKes += pending.amountKes;
          payer.mpesaPhone = pending.phoneNumber;
          room.claims.push({
            id: `stk_${Date.now()}`,
            playerId: payer.id,
            playerName: payer.name,
            phoneNumber: pending.phoneNumber,
            txCode: receipt,
            amountKes: pending.amountKes,
            method: "stk_push",
            status: "approved",
            createdAt: Date.now()
          });
          if (room.status === "playing" && room.engine) {
            room.engine.addPlayer(payer.id, payer.name, payer.skinId, false, payer.countryCode);
          }
          pushSystemChat(room, `${payer.name} paid KES ${pending.amountKes} via M-Pesa STK Push!`);
        } else if (pending.purpose === "side_bet" && pending.targetPlayerId) {
          room.sideBets.push({
            id: `bet_${Date.now()}`,
            bettorId: payer.id,
            bettorName: payer.name,
            targetPlayerId: pending.targetPlayerId,
            targetPlayerName: pending.targetPlayerName || "Contender",
            amountKes: pending.amountKes,
            phoneNumber: pending.phoneNumber,
            txCode: receipt,
            status: "approved",
            createdAt: Date.now()
          });
          pushSystemChat(
            room,
            `${payer.name} backed ${pending.targetPlayerName || "Contender"} for KES ${pending.amountKes}!`
          );
        }
        broadcastRoom(room, { type: "room_updated", room: getRoomInfo(room) });
      }
    }
    res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });
  });
  app.get("/api/rooms/:code", (req, res) => {
    const code = sanitizeRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ error: "Invalid room code" });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: "Room not found" });
      return;
    }
    res.json({ room: getRoomInfo(room) });
  });
  app.get("/api/leaderboard", (req, res) => {
    const mode = req.query.mode;
    let items = [...memoryLeaderboard];
    if (mode === "solo" || mode === "multiplayer") {
      items = items.filter((e) => e.mode === mode);
    }
    items.sort((a, b) => b.territoryPct - a.territoryPct || b.score - a.score);
    res.json({ entries: items.slice(0, 50) });
  });
  app.post("/api/leaderboard", (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`http_lb_${ip}`, 12, 6e4)) {
      res.status(429).json({ error: "Rate limit exceeded for leaderboard submissions" });
      return;
    }
    const body = req.body || {};
    const score = Number(body.score);
    const territoryPct = Number(body.territoryPct);
    const kills = Number(body.kills);
    if (!Number.isFinite(score) || !Number.isFinite(territoryPct) || score <= 0 || score > 5e5 || territoryPct < 0 || territoryPct > 100) {
      res.status(400).json({ error: "Invalid score payload" });
      return;
    }
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: sanitizeName(body.name),
      countryCode: sanitizeCountryCode(body.countryCode),
      skinId: sanitizeSkinId(body.skinId),
      score: Math.round(score),
      territoryPct: Math.round(territoryPct * 100) / 100,
      kills: Math.min(500, Math.max(0, Math.round(Number.isFinite(kills) ? kills : 0))),
      mode: body.mode === "multiplayer" ? "multiplayer" : "solo",
      won: Boolean(body.won),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    memoryLeaderboard.push(entry);
    memoryLeaderboard.sort((a, b) => b.territoryPct - a.territoryPct || b.score - a.score);
    memoryLeaderboard = memoryLeaderboard.slice(0, 100);
    writeJsonArray(LEADERBOARD_FILE, memoryLeaderboard);
    res.status(201).json({ entry });
  });
  app.post("/api/auth/register", (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`auth_reg_${ip}`, 10, 6e4)) {
      res.status(429).json({ error: "Too many sign-up attempts. Please wait a minute." });
      return;
    }
    const body = req.body || {};
    const username = sanitizeUsername(body.username);
    const password = typeof body.password === "string" ? body.password : "";
    if (!username) {
      res.status(400).json({
        error: "Username must be 3\u201320 characters (letters, numbers, or underscores)."
      });
      return;
    }
    if (password.length < 4 || password.length > 100) {
      res.status(400).json({ error: "Password must be at least 4 characters." });
      return;
    }
    if (memoryAccounts.some((a) => a.username === username)) {
      res.status(409).json({ error: "That username is already taken. Try logging in instead." });
      return;
    }
    const account = {
      id: `acc_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
      username,
      passwordHash: hashPassword(password),
      nickname: sanitizeName(body.nickname || username),
      countryCode: sanitizeCountryCode(body.countryCode),
      skinId: sanitizeSkinId(body.skinId),
      xp: 0,
      coins: 150,
      unlockedSkins: [...DEFAULT_STARTER_SKINS],
      adRewardsCount: 0,
      adCoinsEarned: 0,
      gamesPlayed: 0,
      wins: 0,
      winStreak: 0,
      bestWinStreak: 0,
      bestPct: 0,
      bestScore: 0,
      totalKills: 0,
      achievements: [],
      recentMatches: [],
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    memoryAccounts.push(account);
    writeJsonArray(ACCOUNTS_FILE, memoryAccounts);
    const token = createAccountSession(account.id);
    setSessionCookie(req, res, token);
    res.status(201).json({ token, account: toAccountSummary(account) });
  });
  app.post("/api/auth/login", (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`auth_login_${ip}`, 20, 6e4)) {
      res.status(429).json({ error: "Too many login attempts. Please wait a minute." });
      return;
    }
    const body = req.body || {};
    const username = sanitizeUsername(body.username);
    const password = typeof body.password === "string" ? body.password : "";
    if (!username || !password) {
      res.status(400).json({ error: "Enter both username and password." });
      return;
    }
    const account = memoryAccounts.find((a) => a.username === username);
    if (!account || !verifyPassword(password, account.passwordHash)) {
      res.status(401).json({ error: "Invalid username or password." });
      return;
    }
    const token = createAccountSession(account.id);
    setSessionCookie(req, res, token);
    res.json({ token, account: toAccountSummary(account) });
  });
  app.post("/api/auth/logout", (req, res) => {
    const authHeader = req.headers.authorization;
    let token = "";
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    } else {
      const cookieToken = parseCookies(req)[SESSION_COOKIE_NAME] || "";
      if (cookieToken && !verifyMutationCsrf(req)) {
        res.status(403).json({ error: "Invalid request origin" });
        return;
      }
      token = cookieToken;
    }
    if (token) {
      const hashed = hashSessionToken(token);
      memorySessions = memorySessions.filter((s) => s.tokenHash !== hashed);
      writeJsonArray(SESSIONS_FILE, memorySessions);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });
  app.get("/api/auth/me", (req, res) => {
    const account = resolveAuthenticatedAccount(req, false);
    if (!account) {
      res.status(401).json({ error: "Not signed in" });
      return;
    }
    res.json({ account: toAccountSummary(account) });
  });
  app.put("/api/auth/profile", (req, res) => {
    const account = resolveAuthenticatedAccount(req, true);
    if (!account) {
      res.status(401).json({ error: "Sign in required" });
      return;
    }
    const body = req.body || {};
    if (typeof body.nickname === "string" && body.nickname.trim()) {
      account.nickname = sanitizeName(body.nickname);
    }
    if (typeof body.countryCode === "string") {
      account.countryCode = sanitizeCountryCode(body.countryCode);
    }
    if (typeof body.skinId === "string") {
      account.skinId = sanitizeSkinId(body.skinId);
    }
    writeJsonArray(ACCOUNTS_FILE, memoryAccounts);
    res.json({ account: toAccountSummary(account) });
  });
  app.post("/api/auth/record-match", (req, res) => {
    const account = resolveAuthenticatedAccount(req, true);
    if (!account) {
      res.status(401).json({ error: "Sign in required" });
      return;
    }
    const body = req.body || {};
    const score = Math.max(0, Math.min(5e5, Math.round(Number(body.score) || 0)));
    const territoryPct = Math.round(
      Math.max(0, Math.min(100, Number(body.territoryPct) || 0)) * 100
    ) / 100;
    const kills = Math.max(0, Math.min(500, Math.round(Number(body.kills) || 0)));
    const mode = body.mode === "multiplayer" ? "multiplayer" : "solo";
    const won = Boolean(body.won);
    const mapId = body.mapId ? sanitizeMapId(body.mapId) : void 0;
    const xpEarned = Math.max(
      25,
      Math.round(territoryPct * 4 + kills * 35 + (won ? 220 : 40))
    );
    const coinsEarned = Math.max(
      15,
      Math.round(territoryPct * 2 + kills * 20 + (won ? 150 : 20))
    );
    account.gamesPlayed += 1;
    account.xp += xpEarned;
    account.coins += coinsEarned;
    account.totalKills += kills;
    account.bestPct = Math.max(account.bestPct, territoryPct);
    account.bestScore = Math.max(account.bestScore, score);
    if (won) {
      account.wins += 1;
      account.winStreak += 1;
      account.bestWinStreak = Math.max(account.bestWinStreak, account.winStreak);
    } else {
      account.winStreak = 0;
    }
    account.unlockedSkins = getNormalizedUnlockedSkins(account);
    const badgeEval = evaluateUnlockedBadges({
      existing: account.achievements,
      wins: account.wins,
      bestPct: account.bestPct,
      latestPct: territoryPct,
      bestScore: account.bestScore,
      bestWinStreak: account.bestWinStreak,
      gamesPlayed: account.gamesPlayed,
      totalKills: account.totalKills,
      unlockedSkinsCount: account.unlockedSkins.length,
      totalSkinsCount: SKINS.length,
      adRewardsCount: account.adRewardsCount || 0
    });
    account.achievements = badgeEval.badges;
    const badgeBonusCoins = badgeEval.newlyEarned.reduce((sum, b) => sum + b.rewardCoins, 0);
    if (badgeBonusCoins > 0) {
      account.coins += badgeBonusCoins;
    }
    const record = {
      id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mode,
      mapId,
      score,
      territoryPct,
      kills,
      won,
      xpEarned,
      coinsEarned: coinsEarned + badgeBonusCoins,
      playedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    account.recentMatches = [record, ...account.recentMatches].slice(0, 15);
    writeJsonArray(ACCOUNTS_FILE, memoryAccounts);
    if (score > 0) {
      upsertLeaderboardForEntry({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: account.nickname,
        countryCode: account.countryCode,
        skinId: account.skinId,
        score,
        territoryPct,
        kills,
        mode,
        won,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    res.json({
      account: toAccountSummary(account),
      matchRecord: record,
      newBadges: badgeEval.newlyEarned
    });
  });
  app.post("/api/auth/unlock-skill", (req, res) => {
    const account = resolveAuthenticatedAccount(req, true);
    if (!account) {
      res.status(401).json({ error: "Sign in required to purchase ranked skills" });
      return;
    }
    const rawSkinId = typeof req.body?.skinId === "string" ? req.body.skinId.trim() : "";
    const skin = SKINS.find((s) => s.id === rawSkinId);
    if (!skin) {
      res.status(400).json({ error: "Invalid fighter skin or skill" });
      return;
    }
    const unlocked = getNormalizedUnlockedSkins(account);
    const level = computeLevelFromXp(account.xp);
    if (isSkinUnlockedInRanked(skin, unlocked, level)) {
      account.unlockedSkins = unlocked;
      account.skinId = skin.id;
      writeJsonArray(ACCOUNTS_FILE, memoryAccounts);
      res.json({ account: toAccountSummary(account), alreadyUnlocked: true });
      return;
    }
    if (account.coins < skin.unlockPoints) {
      res.status(400).json({
        error: `Need ${skin.unlockPoints} points to unlock ${skin.name} (you have ${account.coins}).`
      });
      return;
    }
    account.coins -= skin.unlockPoints;
    account.unlockedSkins = Array.from(/* @__PURE__ */ new Set([...unlocked, skin.id]));
    account.skinId = skin.id;
    const badgeEval = evaluateUnlockedBadges({
      existing: account.achievements,
      wins: account.wins,
      bestPct: account.bestPct,
      latestPct: account.bestPct,
      bestScore: account.bestScore,
      bestWinStreak: account.bestWinStreak,
      gamesPlayed: account.gamesPlayed,
      totalKills: account.totalKills,
      unlockedSkinsCount: account.unlockedSkins.length,
      totalSkinsCount: SKINS.length,
      adRewardsCount: account.adRewardsCount || 0
    });
    account.achievements = badgeEval.badges;
    const bonus = badgeEval.newlyEarned.reduce((sum, b) => sum + b.rewardCoins, 0);
    if (bonus > 0) account.coins += bonus;
    writeJsonArray(ACCOUNTS_FILE, memoryAccounts);
    res.json({
      account: toAccountSummary(account),
      newBadges: badgeEval.newlyEarned
    });
  });
  app.post("/api/auth/claim-ad-reward", (req, res) => {
    const account = resolveAuthenticatedAccount(req, true);
    if (!account) {
      res.status(401).json({ error: "Sign in required" });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(`ad_reward_${ip}`, 18, 60 * 6e4)) {
      res.status(429).json({ error: "Hourly ad reward limit reached. Try again soon!" });
      return;
    }
    const nowMs = Date.now();
    if (account.lastAdRewardAt && nowMs - account.lastAdRewardAt < 2e4) {
      res.status(429).json({ error: "Please wait a few seconds before claiming another ad bonus." });
      return;
    }
    const coinsEarned = 150;
    account.coins += coinsEarned;
    account.adRewardsCount = (account.adRewardsCount || 0) + 1;
    account.adCoinsEarned = (account.adCoinsEarned || 0) + coinsEarned;
    account.lastAdRewardAt = nowMs;
    account.unlockedSkins = getNormalizedUnlockedSkins(account);
    const badgeEval = evaluateUnlockedBadges({
      existing: account.achievements,
      wins: account.wins,
      bestPct: account.bestPct,
      latestPct: account.bestPct,
      bestScore: account.bestScore,
      bestWinStreak: account.bestWinStreak,
      gamesPlayed: account.gamesPlayed,
      totalKills: account.totalKills,
      unlockedSkinsCount: account.unlockedSkins.length,
      totalSkinsCount: SKINS.length,
      adRewardsCount: account.adRewardsCount
    });
    account.achievements = badgeEval.badges;
    const badgeBonus = badgeEval.newlyEarned.reduce((sum, b) => sum + b.rewardCoins, 0);
    if (badgeBonus > 0) account.coins += badgeBonus;
    writeJsonArray(ACCOUNTS_FILE, memoryAccounts);
    res.json({
      account: toAccountSummary(account),
      coinsEarned: coinsEarned + badgeBonus,
      newBadges: badgeEval.newlyEarned
    });
  });
  const server = http.createServer(app);
  server.on("connection", (socket) => {
    socket.setNoDelay(true);
  });
  const wss = new WebSocketServer({
    server,
    path: "/ws",
    maxPayload: 64 * 1024,
    perMessageDeflate: false
  });
  let connSeq = 1;
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      if (!room.persistentPublic && room.clients.size === 0 && now - room.createdAtMs > 10 * 60 * 1e3) {
        stopRoomLoop(room);
        rooms.delete(code);
      }
    }
    for (const c of clients.values()) {
      if (now - c.lastSeenMs > 95e3) {
        c.ws.terminate();
      }
    }
    for (const [key, list] of rateBuckets.entries()) {
      const fresh = list.filter((ts) => now - ts < 6e4);
      if (fresh.length === 0) rateBuckets.delete(key);
      else rateBuckets.set(key, fresh);
    }
  }, 45 * 1e3);
  wss.on("connection", (ws, req) => {
    const ip = getClientIp(req);
    const activeFromIp = ipWsCounts.get(ip) || 0;
    if (activeFromIp >= MAX_WS_PER_IP) {
      ws.close(1008, "Too many active connections");
      return;
    }
    ipWsCounts.set(ip, activeFromIp + 1);
    const clientId = `p_${connSeq++}_${Math.random().toString(36).slice(2, 6)}`;
    const client = {
      id: clientId,
      ip,
      ws,
      roomCode: null,
      name: "Player",
      countryCode: "GLOBAL",
      skinId: SKINS[0].id,
      lastSeenMs: Date.now(),
      msgWindowStartMs: Date.now(),
      msgCountInWindow: 0,
      chatTimestamps: [],
      seatStatus: "free",
      paidAmountKes: 0
    };
    clients.set(clientId, client);
    sendJson(ws, { type: "connected", playerId: clientId });
    ws.on("message", (raw) => {
      const now = Date.now();
      client.lastSeenMs = now;
      if (now - client.msgWindowStartMs >= 1e3) {
        client.msgWindowStartMs = now;
        client.msgCountInWindow = 0;
      }
      client.msgCountInWindow++;
      if (client.msgCountInWindow > 80) {
        return;
      }
      try {
        const msg = JSON.parse(raw.toString());
        if (!msg || typeof msg.type !== "string") return;
        switch (msg.type) {
          case "ping": {
            const ts = typeof msg.ts === "number" && Number.isFinite(msg.ts) ? msg.ts : now;
            sendJson(ws, { type: "pong", ts });
            break;
          }
          case "create_room": {
            if (!checkRateLimit(`ws_create_${client.ip}`, 10, 6e4)) {
              sendJson(ws, { type: "room_error", message: "Please wait a moment before creating another room." });
              return;
            }
            if (rooms.size >= MAX_TOTAL_ROOMS) {
              sendJson(ws, { type: "room_error", message: "Server room limit reached." });
              return;
            }
            leaveCurrentRoom(client);
            client.name = sanitizeName(msg.name);
            client.countryCode = sanitizeCountryCode(msg.countryCode);
            client.skinId = sanitizeSkinId(msg.skinId);
            const roomKind = msg.roomKind === "wager" ? "wager" : Boolean(msg.isPublic) ? "public" : "private";
            const isPublic = roomKind === "public" ? true : roomKind === "wager" ? Boolean(msg.isPublic) : false;
            const code = generateRoomCode();
            const room = createRoomObject(code, client.id, {
              mapId: sanitizeMapId(msg.mapId),
              arenaShape: msg.arenaShape ? sanitizeShape(msg.arenaShape) : void 0,
              isPublic,
              roomKind,
              wager: msg.wager,
              botCount: roomKind === "public" ? typeof msg.botCount === "number" && Number.isFinite(msg.botCount) ? msg.botCount : 3 : 0
            });
            if (roomKind === "wager" && room.settings.wager.entryFeeKes > 0) {
              client.seatStatus = "free";
              client.paidAmountKes = 0;
            }
            room.clients.set(client.id, client);
            rooms.set(code, room);
            client.roomCode = code;
            sendJson(ws, {
              type: "room_joined",
              playerId: client.id,
              adminToken: room.adminToken,
              room: getRoomInfo(room),
              chatHistory: room.chatHistory,
              voicePeers: getRoomVoicePeers(room)
            });
            break;
          }
          case "quick_match": {
            leaveCurrentRoom(client);
            client.name = sanitizeName(msg.name);
            client.countryCode = sanitizeCountryCode(msg.countryCode);
            client.skinId = sanitizeSkinId(msg.skinId);
            const openPublic = Array.from(rooms.values()).filter(
              (r) => r.settings.roomKind === "public" && r.settings.isPublic && r.clients.size < MAX_ROOM_PLAYERS && r.status !== "ended"
            ).sort((a, b) => b.clients.size - a.clients.size);
            let targetRoom = openPublic[0] || null;
            if (!targetRoom) {
              if (rooms.size >= MAX_TOTAL_ROOMS) {
                sendJson(ws, { type: "room_error", message: "Server room limit reached." });
                return;
              }
              const code = generateRoomCode();
              targetRoom = createRoomObject(code, client.id, {
                mapId: sanitizeMapId(msg.mapId),
                arenaShape: msg.arenaShape ? sanitizeShape(msg.arenaShape) : "circle",
                isPublic: true,
                roomKind: "public",
                botCount: 3
              });
              rooms.set(code, targetRoom);
              targetRoom.clients.set(client.id, client);
              client.roomCode = code;
              sendJson(ws, { type: "admin_promoted", adminToken: targetRoom.adminToken });
              startRoomMatch(targetRoom);
            } else {
              if (!targetRoom.hostId || !targetRoom.clients.has(targetRoom.hostId)) {
                targetRoom.hostId = client.id;
                sendJson(ws, { type: "admin_promoted", adminToken: targetRoom.adminToken });
              }
              targetRoom.clients.set(client.id, client);
              client.roomCode = targetRoom.code;
              if (targetRoom.status === "playing" && targetRoom.engine) {
                targetRoom.engine.addPlayer(
                  client.id,
                  client.name,
                  client.skinId,
                  false,
                  client.countryCode
                );
                sendJson(ws, {
                  type: "match_started",
                  room: getRoomInfo(targetRoom),
                  world: targetRoom.engine.getFullStatePayload(),
                  chatHistory: targetRoom.chatHistory,
                  voicePeers: getRoomVoicePeers(targetRoom)
                });
                broadcastRoom(targetRoom, {
                  type: "room_updated",
                  room: getRoomInfo(targetRoom)
                });
              } else {
                startRoomMatch(targetRoom);
              }
            }
            break;
          }
          case "join_room": {
            const code = sanitizeRoomCode(msg.code);
            if (!code) {
              sendJson(ws, { type: "room_error", message: "Enter a valid 6-character room code." });
              return;
            }
            const room = rooms.get(code);
            if (!room) {
              sendJson(ws, { type: "room_error", message: `Room "${code}" not found.` });
              return;
            }
            if (room.clients.size >= MAX_ROOM_PLAYERS) {
              sendJson(ws, {
                type: "room_error",
                message: `Room is full (${MAX_ROOM_PLAYERS} players max).`
              });
              return;
            }
            leaveCurrentRoom(client);
            client.name = sanitizeName(msg.name);
            client.countryCode = sanitizeCountryCode(msg.countryCode);
            client.skinId = sanitizeSkinId(msg.skinId);
            client.roomCode = code;
            const becameHost = !room.hostId || !room.clients.has(room.hostId);
            if (becameHost) {
              room.hostId = client.id;
            }
            const wagerRequired = isRoomWagerRequired(room);
            client.seatStatus = wagerRequired && !becameHost ? "unpaid" : "free";
            client.paidAmountKes = 0;
            room.clients.set(client.id, client);
            if (room.status === "playing" && room.engine) {
              if (!wagerRequired || becameHost) {
                room.engine.addPlayer(
                  client.id,
                  client.name,
                  client.skinId,
                  false,
                  client.countryCode
                );
              }
              sendJson(ws, {
                type: "match_started",
                adminToken: becameHost ? room.adminToken : void 0,
                room: getRoomInfo(room),
                world: room.engine.getFullStatePayload(),
                chatHistory: room.chatHistory,
                voicePeers: getRoomVoicePeers(room)
              });
              broadcastRoom(room, {
                type: "room_updated",
                room: getRoomInfo(room)
              });
            } else {
              if (room.status === "ended") {
                room.status = "lobby";
              }
              sendJson(ws, {
                type: "room_joined",
                playerId: client.id,
                adminToken: becameHost ? room.adminToken : void 0,
                room: getRoomInfo(room),
                chatHistory: room.chatHistory,
                voicePeers: getRoomVoicePeers(room)
              });
              broadcastRoom(room, {
                type: "room_updated",
                room: getRoomInfo(room)
              });
            }
            break;
          }
          case "update_player": {
            if (client.roomCode) {
              const room = rooms.get(client.roomCode);
              if (room && room.status === "playing") return;
            }
            client.name = sanitizeName(msg.name);
            client.countryCode = sanitizeCountryCode(msg.countryCode);
            client.skinId = sanitizeSkinId(msg.skinId);
            if (client.roomCode) {
              const room = rooms.get(client.roomCode);
              if (room) {
                broadcastRoom(room, {
                  type: "room_updated",
                  room: getRoomInfo(room)
                });
                if (room.voicePeers.has(client.id)) {
                  broadcastRoom(room, {
                    type: "voice_peers",
                    peers: getRoomVoicePeers(room)
                  });
                }
              }
            }
            break;
          }
          case "update_room_settings": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken) || room.status === "playing") {
              return;
            }
            const s = msg.settings || {};
            if (typeof s.mapId === "string" && MAPS.some((m) => m.id === s.mapId)) {
              room.settings.mapId = s.mapId;
            }
            if (s.arenaShape) {
              room.settings.arenaShape = sanitizeShape(s.arenaShape);
            }
            if (s.arenaSize === "compact" || s.arenaSize === "standard" || s.arenaSize === "grand") {
              room.settings.arenaSize = s.arenaSize;
            }
            if (s.speedMode === "normal" || s.speedMode === "turbo") {
              room.settings.speedMode = s.speedMode;
            }
            if (s.matchMode === "endless" || s.matchMode === "timed") {
              room.settings.matchMode = s.matchMode;
            }
            if (!room.persistentPublic && (s.roomKind === "public" || s.roomKind === "private" || s.roomKind === "wager")) {
              room.settings.roomKind = s.roomKind;
            }
            if (!room.persistentPublic && typeof s.isPublic === "boolean") {
              room.settings.isPublic = room.settings.roomKind === "public" ? true : room.settings.roomKind === "private" ? false : s.isPublic;
            }
            if (room.settings.roomKind !== "public") {
              room.settings.botCount = 0;
            } else if (typeof s.botCount === "number" && Number.isFinite(s.botCount)) {
              room.settings.botCount = Math.max(0, Math.min(8, Math.round(s.botCount)));
            }
            if (s.wager && typeof s.wager === "object") {
              const prevRequired = isRoomWagerRequired(room);
              room.settings.wager = sanitizeWagerSettings(
                { ...room.settings.wager, ...s.wager },
                room.settings.roomKind
              );
              const nowRequired = isRoomWagerRequired(room);
              if (prevRequired !== nowRequired) {
                for (const c of room.clients.values()) {
                  if (c.id === room.hostId) continue;
                  if (nowRequired && c.seatStatus === "free") {
                    c.seatStatus = "unpaid";
                  } else if (!nowRequired && c.seatStatus === "unpaid") {
                    c.seatStatus = "free";
                  }
                }
              }
            }
            broadcastRoom(room, {
              type: "room_updated",
              room: getRoomInfo(room)
            });
            break;
          }
          case "chat_message": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room) return;
            client.chatTimestamps = client.chatTimestamps.filter((t) => now - t < 4e3);
            if (client.chatTimestamps.length >= 5) return;
            const text = sanitizeChatText(msg.text);
            if (!text) return;
            client.chatTimestamps.push(now);
            const chatMsg = {
              id: `msg_${now}_${Math.random().toString(36).slice(2, 7)}`,
              senderId: client.id,
              senderName: client.name,
              senderCountry: client.countryCode,
              senderSkinId: client.skinId,
              text,
              createdAt: now
            };
            room.chatHistory.push(chatMsg);
            if (room.chatHistory.length > MAX_CHAT_HISTORY) {
              room.chatHistory.shift();
            }
            broadcastRoom(room, {
              type: "chat_message",
              message: chatMsg
            });
            break;
          }
          case "voice_join": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room) return;
            room.voicePeers.set(client.id, Boolean(msg.muted));
            broadcastRoom(room, {
              type: "voice_peers",
              peers: getRoomVoicePeers(room)
            });
            break;
          }
          case "voice_leave": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room) return;
            if (room.voicePeers.delete(client.id)) {
              broadcastRoom(room, {
                type: "voice_peers",
                peers: getRoomVoicePeers(room)
              });
            }
            break;
          }
          case "voice_mute": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.voicePeers.has(client.id)) return;
            room.voicePeers.set(client.id, Boolean(msg.muted));
            broadcastRoom(room, {
              type: "voice_peers",
              peers: getRoomVoicePeers(room)
            });
            break;
          }
          case "voice_signal": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.voicePeers.has(client.id)) return;
            if (typeof msg.toId !== "string") return;
            const target = room.clients.get(msg.toId);
            if (!target || target.id === client.id || !room.voicePeers.has(target.id)) return;
            const safeSignal = sanitizeVoiceSignal(msg.signal);
            if (!safeSignal) return;
            sendJson(target.ws, {
              type: "voice_signal",
              fromId: client.id,
              signal: safeSignal
            });
            break;
          }
          case "submit_mpesa_claim": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !isRoomWagerRequired(room)) return;
            if (!room.settings.wager.bettingOpen && client.id !== room.hostId) {
              sendJson(ws, { type: "mpesa_error", message: "Room Admin has locked new paid entries." });
              return;
            }
            const phone = sanitizePhoneNumber(msg.phoneNumber);
            const txCode = sanitizeMpesaTxCode(msg.txCode);
            if (!phone) {
              sendJson(ws, { type: "mpesa_error", message: "Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678)." });
              return;
            }
            if (!txCode) {
              sendJson(ws, { type: "mpesa_error", message: "Enter the M-Pesa confirmation code (8-14 alphanumeric chars)." });
              return;
            }
            if (room.usedTxCodes.has(txCode)) {
              sendJson(ws, { type: "mpesa_error", message: `M-Pesa code ${txCode} has already been used in this room.` });
              return;
            }
            room.usedTxCodes.add(txCode);
            const amount = room.settings.wager.entryFeeKes;
            client.mpesaPhone = phone;
            if (client.id === room.hostId) {
              client.seatStatus = "paid";
              client.paidAmountKes += amount;
              room.claims.push({
                id: `clm_${now}_${Math.random().toString(36).slice(2, 6)}`,
                playerId: client.id,
                playerName: client.name,
                phoneNumber: phone,
                txCode,
                amountKes: amount,
                method: "send_money",
                status: "approved",
                createdAt: now
              });
              pushSystemChat(room, `Admin ${client.name} staked KES ${amount} into the Prize Pot.`);
            } else {
              client.seatStatus = "pending_review";
              room.claims.push({
                id: `clm_${now}_${Math.random().toString(36).slice(2, 6)}`,
                playerId: client.id,
                playerName: client.name,
                phoneNumber: phone,
                txCode,
                amountKes: amount,
                method: "send_money",
                status: "pending",
                createdAt: now
              });
              pushSystemChat(room, `${client.name} sent KES ${amount} (Ref: ${txCode}) \u2014 awaiting Admin approval.`);
            }
            broadcastRoom(room, { type: "room_updated", room: getRoomInfo(room) });
            break;
          }
          case "trigger_mpesa_stk": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.settings.wager.enabled) return;
            if (!isDarajaConfigured()) {
              sendJson(ws, {
                type: "mpesa_error",
                message: "Automatic STK Push is not configured on this server yet. Send money via M-Pesa to the Admin number and submit your confirmation code for instant approval."
              });
              return;
            }
            const phone = sanitizePhoneNumber(msg.phoneNumber);
            if (!phone) {
              sendJson(ws, { type: "mpesa_error", message: "Enter a valid M-Pesa phone number (07... or 2547...)." });
              return;
            }
            const purpose = msg.purpose === "side_bet" ? "side_bet" : "seat";
            const amount = purpose === "seat" ? room.settings.wager.entryFeeKes : sanitizeKesAmount(msg.amountKes, 10, 5e4);
            if (!amount) {
              sendJson(ws, { type: "mpesa_error", message: "Invalid KES amount." });
              return;
            }
            const targetPlayer = typeof msg.targetPlayerId === "string" ? room.clients.get(msg.targetPlayerId) : void 0;
            const callbackUrl = process.env.MPESA_CALLBACK_URL?.trim() || `${process.env.APP_URL || ""}/api/mpesa/callback${process.env.MPESA_CALLBACK_SECRET ? `?secret=${encodeURIComponent(process.env.MPESA_CALLBACK_SECRET)}` : ""}`;
            initiateDarajaStkPush({
              phone254: phone,
              amountKes: amount,
              accountRef: room.code,
              description: purpose === "seat" ? `Spot ${room.code}` : `Bet ${room.code}`,
              callbackUrl
            }).then((res) => {
              pendingStkCheckouts.set(res.checkoutRequestId, {
                roomCode: room.code,
                playerId: client.id,
                amountKes: amount,
                phoneNumber: phone,
                purpose,
                targetPlayerId: targetPlayer?.id,
                targetPlayerName: targetPlayer?.name,
                createdAt: Date.now()
              });
              sendJson(ws, { type: "mpesa_stk_sent", message: res.customerMessage });
            }).catch((err) => {
              sendJson(ws, { type: "mpesa_error", message: err.message });
            });
            break;
          }
          case "submit_side_bet": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.settings.wager.enabled) return;
            if (!room.settings.wager.bettingOpen) {
              sendJson(ws, { type: "mpesa_error", message: "Side betting is currently locked by the Admin." });
              return;
            }
            const targetId = typeof msg.targetPlayerId === "string" ? msg.targetPlayerId : "";
            const target = room.clients.get(targetId);
            if (!target) {
              sendJson(ws, { type: "mpesa_error", message: "Select a player currently in the room." });
              return;
            }
            if (room.sideBets.length >= 100) {
              sendJson(ws, { type: "mpesa_error", message: "Betting slip limit reached for this room." });
              return;
            }
            const isFreeBet = room.settings.wager.entryFeeKes === 0 || Number(msg.amountKes) === 0;
            if (isFreeBet) {
              room.sideBets.push({
                id: `bet_${now}_${Math.random().toString(36).slice(2, 6)}`,
                bettorId: client.id,
                bettorName: client.name,
                targetPlayerId: target.id,
                targetPlayerName: target.name,
                amountKes: 0,
                phoneNumber: "FREE",
                txCode: `FREE-${now.toString(36).toUpperCase().slice(-4)}`,
                status: "approved",
                createdAt: now
              });
              pushSystemChat(
                room,
                `${client.name} backed ${target.name} to win (Free Friendly Bet)!`
              );
              broadcastRoom(room, { type: "room_updated", room: getRoomInfo(room) });
              break;
            }
            const amount = sanitizeKesAmount(msg.amountKes, 10, 5e4);
            const phone = sanitizePhoneNumber(msg.phoneNumber);
            const txCode = sanitizeMpesaTxCode(msg.txCode);
            if (!amount) {
              sendJson(ws, { type: "mpesa_error", message: "Side bet must be between KES 10 and 50,000." });
              return;
            }
            if (!phone) {
              sendJson(ws, { type: "mpesa_error", message: "Enter a valid M-Pesa phone number." });
              return;
            }
            if (!txCode) {
              sendJson(ws, { type: "mpesa_error", message: "Enter a valid M-Pesa transaction code." });
              return;
            }
            if (room.usedTxCodes.has(txCode)) {
              sendJson(ws, { type: "mpesa_error", message: `M-Pesa code ${txCode} already submitted.` });
              return;
            }
            room.usedTxCodes.add(txCode);
            const autoApprove = client.id === room.hostId;
            room.sideBets.push({
              id: `bet_${now}_${Math.random().toString(36).slice(2, 6)}`,
              bettorId: client.id,
              bettorName: client.name,
              targetPlayerId: target.id,
              targetPlayerName: target.name,
              amountKes: amount,
              phoneNumber: phone,
              txCode,
              status: autoApprove ? "approved" : "pending",
              createdAt: now
            });
            pushSystemChat(
              room,
              `${client.name} placed KES ${amount} bet on ${target.name}${autoApprove ? "!" : " (pending Admin approval)."}`
            );
            broadcastRoom(room, { type: "room_updated", room: getRoomInfo(room) });
            break;
          }
          case "review_mpesa_claim": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            const claim = room.claims.find((c) => c.id === msg.claimId && c.status === "pending");
            if (!claim) return;
            const approve = msg.decision === "approve";
            claim.status = approve ? "approved" : "rejected";
            const payer = room.clients.get(claim.playerId);
            if (payer) {
              if (approve) {
                const alreadyPaid = payer.seatStatus === "paid";
                payer.seatStatus = "paid";
                if (!alreadyPaid) {
                  payer.paidAmountKes += claim.amountKes;
                }
                if (room.status === "playing" && room.engine) {
                  room.engine.addPlayer(payer.id, payer.name, payer.skinId, false, payer.countryCode);
                  room.startedContenderCount++;
                }
                pushSystemChat(room, `Admin approved ${payer.name}'s spot (KES ${claim.amountKes})!`);
              } else {
                payer.seatStatus = "rejected";
                pushSystemChat(room, `Admin declined M-Pesa receipt ${claim.txCode} for ${payer.name}.`);
              }
            }
            broadcastRoom(room, { type: "room_updated", room: getRoomInfo(room) });
            break;
          }
          case "admin_set_seat_payment": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            const targetId = typeof msg.targetPlayerId === "string" ? msg.targetPlayerId : "";
            const target = room.clients.get(targetId);
            if (!target) return;
            const paid = Boolean(msg.paid);
            const fee = sanitizeKesAmount(msg.amountKes ?? room.settings.wager.entryFeeKes, 1, 1e5) ?? (room.settings.wager.entryFeeKes || 100);
            if (paid) {
              const wasPaid = target.seatStatus === "paid";
              target.seatStatus = "paid";
              target.paidAmountKes = wasPaid ? Math.max(target.paidAmountKes, fee) : fee;
              for (const cl of room.claims) {
                if (cl.playerId === target.id && cl.status === "pending") {
                  cl.status = "approved";
                }
              }
              if (room.status === "playing" && room.engine) {
                room.engine.addPlayer(target.id, target.name, target.skinId, false, target.countryCode);
                room.startedContenderCount++;
              }
              pushSystemChat(room, `Admin confirmed ${target.name} as PAID (KES ${target.paidAmountKes}).`);
            } else {
              target.seatStatus = target.id === room.hostId ? "free" : "unpaid";
              target.paidAmountKes = 0;
              for (const cl of room.claims) {
                if (cl.playerId === target.id && cl.status === "pending") {
                  cl.status = "rejected";
                }
              }
              if (room.status === "playing" && room.engine && isRoomWagerRequired(room) && target.id !== room.hostId) {
                room.engine.removePlayer(target.id);
              }
              pushSystemChat(room, `Admin marked ${target.name} as UNPAID.`);
            }
            broadcastRoom(room, { type: "room_updated", room: getRoomInfo(room) });
            break;
          }
          case "review_side_bet": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            const bet = room.sideBets.find((b) => b.id === msg.betId && b.status === "pending");
            if (!bet) return;
            bet.status = msg.decision === "approve" ? "approved" : "rejected";
            pushSystemChat(
              room,
              `Admin ${bet.status} ${bet.bettorName}'s KES ${bet.amountKes} bet on ${bet.targetPlayerName}.`
            );
            broadcastRoom(room, { type: "room_updated", room: getRoomInfo(room) });
            break;
          }
          case "host_seed_stake": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            const amt = sanitizeKesAmount(msg.amountKes ?? room.settings.wager.entryFeeKes, 10, 1e5);
            if (!amt) return;
            client.seatStatus = "paid";
            client.paidAmountKes += amt;
            pushSystemChat(room, `Admin ${client.name} added KES ${amt} to the Prize Pot!`);
            broadcastRoom(room, { type: "room_updated", room: getRoomInfo(room) });
            break;
          }
          case "admin_command": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            const action = msg.action;
            const targetId = typeof msg.targetPlayerId === "string" ? msg.targetPlayerId : "";
            switch (action) {
              case "toggle_pause":
                if (room.status === "playing") {
                  room.pausedByAdmin = !room.pausedByAdmin;
                  pushSystemChat(
                    room,
                    room.pausedByAdmin ? "Arena PAUSED by Room Admin." : "Arena RESUMED by Room Admin!"
                  );
                  broadcastRoom(room, { type: "room_updated", room: getRoomInfo(room) });
                }
                break;
              case "set_speed":
                if (room.engine && (msg.speedMode === "normal" || msg.speedMode === "turbo")) {
                  room.settings.speedMode = msg.speedMode;
                  room.engine.setDynamicSpeedMode(msg.speedMode);
                  pushSystemChat(room, `Admin switched arena speed to ${msg.speedMode.toUpperCase()}!`);
                  broadcastRoom(room, { type: "room_updated", room: getRoomInfo(room) });
                }
                break;
              case "drop_blasts":
                if (room.engine && room.status === "playing") {
                  room.engine.spawnBlastZoneWave(4);
                  pushSystemChat(room, "Admin dropped 4 volatile Blast Zones!");
                }
                break;
              case "drop_pickups":
                if (room.engine && room.status === "playing") {
                  room.engine.spawnPickupWave(4);
                  pushSystemChat(room, "Admin dropped Shield & Overdrive perks!");
                }
                break;
              case "adjust_time":
                if (room.engine && room.status === "playing") {
                  const delta = Number(msg.deltaSeconds);
                  if (Number.isFinite(delta)) {
                    if (delta === -999) {
                      room.engine.setTimeLeftExact(15);
                      pushSystemChat(room, "Admin triggered 15s SUDDEN DEATH!");
                    } else {
                      room.engine.adjustTimeLeft(Math.max(-120, Math.min(180, Math.round(delta))));
                      pushSystemChat(
                        room,
                        `Admin ${delta >= 0 ? "added" : "trimmed"} ${Math.abs(Math.round(delta))}s match time.`
                      );
                    }
                  }
                }
                break;
              case "toggle_betting":
                room.settings.wager.bettingOpen = !room.settings.wager.bettingOpen;
                pushSystemChat(
                  room,
                  room.settings.wager.bettingOpen ? "Admin opened betting & spot buy-ins." : "Admin locked betting & new entries."
                );
                broadcastRoom(room, { type: "room_updated", room: getRoomInfo(room) });
                break;
              case "freeze_player":
                if (room.engine && targetId && room.engine.adminFreezePlayer(targetId, 4)) {
                  const pName = room.clients.get(targetId)?.name || "Player";
                  pushSystemChat(room, `Admin froze ${pName} for 4s!`);
                }
                break;
              case "shield_player":
                if (room.engine && targetId && room.engine.adminGiftShield(targetId, 6)) {
                  const pName = room.clients.get(targetId)?.name || "Player";
                  pushSystemChat(room, `Admin granted ${pName} a 6s Phase Shield!`);
                }
                break;
              case "eliminate_player":
                if (room.engine && targetId && room.engine.adminEliminatePlayer(targetId)) {
                  const pName = room.clients.get(targetId)?.name || "Player";
                  pushSystemChat(room, `Admin eliminated ${pName}!`);
                }
                break;
              case "respawn_player":
                if (room.engine && targetId && room.engine.respawnPlayer(targetId)) {
                  const pName = room.clients.get(targetId)?.name || "Player";
                  pushSystemChat(room, `Admin respawned ${pName}.`);
                }
                break;
              case "kick_player": {
                const target = room.clients.get(targetId);
                if (target && target.id !== room.hostId) {
                  sendJson(target.ws, {
                    type: "room_error",
                    message: "You were removed from the room by the Admin."
                  });
                  leaveCurrentRoom(target);
                  pushSystemChat(room, `Admin removed ${target.name} from the room.`);
                }
                break;
              }
              case "settle_match":
                if (room.engine && room.status === "playing") {
                  finishRoomMatch(room, room.engine.getSnapshots(), true);
                }
                break;
            }
            break;
          }
          case "start_match": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            startRoomMatch(room);
            break;
          }
          case "return_to_lobby": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !verifyAdminToken(room, client, msg.adminToken)) return;
            stopRoomLoop(room);
            room.status = "lobby";
            room.pausedByAdmin = false;
            room.engine = null;
            broadcastRoom(room, {
              type: "room_updated",
              room: getRoomInfo(room)
            });
            break;
          }
          case "input": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.engine || room.status !== "playing" || room.pausedByAdmin) return;
            let angleArg = null;
            if (msg.angle !== null && msg.angle !== void 0) {
              const parsed = Number(msg.angle);
              if (Number.isFinite(parsed)) {
                angleArg = parsed;
              }
            }
            room.engine.setPlayerInput(
              client.id,
              angleArg,
              Boolean(msg.boost),
              Boolean(msg.power)
            );
            break;
          }
          case "respawn": {
            if (!client.roomCode) return;
            const room = rooms.get(client.roomCode);
            if (!room || !room.engine || room.status !== "playing" || room.pausedByAdmin) return;
            if (room.settings.wager.enabled && room.settings.wager.winRule === "last_standing") {
              return;
            }
            if (isRoomWagerRequired(room) && client.id !== room.hostId && client.seatStatus !== "paid") {
              return;
            }
            room.engine.respawnPlayer(client.id);
            break;
          }
          case "leave_room": {
            leaveCurrentRoom(client);
            break;
          }
        }
      } catch {
      }
    });
    ws.on("close", () => {
      leaveCurrentRoom(client);
      clients.delete(client.id);
      const count = ipWsCounts.get(client.ip) || 1;
      if (count <= 1) ipWsCounts.delete(client.ip);
      else ipWsCounts.set(client.ip, count - 1);
    });
  });
  const pwaAssetRoot = process.env.NODE_ENV !== "production" ? path.resolve(__dirname, "public") : path.resolve(__dirname, "dist");
  app.get("/ads.txt", (_req, res) => {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.sendFile(path.join(pwaAssetRoot, "ads.txt"));
  });
  app.get("/manifest.json", (_req, res) => {
    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(pwaAssetRoot, "manifest.json"));
  });
  app.get("/sw.js", (_req, res) => {
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Service-Worker-Allowed", "/");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.join(pwaAssetRoot, "sw.js"));
  });
  if (process.env.NODE_ENV !== "production") {
    app.use(express.static(path.resolve(__dirname, "public")));
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  const PORT = Number(process.env.PORT) || 3e3;
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`ChromaLoop server running on http://0.0.0.0:${PORT}`);
  });
}
bootstrap();
