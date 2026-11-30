import { COUNTRIES } from '../shared/countries';
import { SKINS } from '../shared/skins';
import { GameSettings } from '../shared/types';

const SETTINGS_KEY = 'chromaloop_settings_v1';
const PROFILE_KEY = 'chromaloop_profile_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  volume: 0.65,
  arenaTheme: 'light',
  controlScheme: 'auto',
  graphicsQuality: 'high',
  cameraShake: true,
  botDifficulty: 'competitive',
  joystickSide: 'dynamic',
};

export interface PlayerProfile {
  name: string;
  countryCode: string;
  skinId: string;
}

function cleanDisplayText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E]/g, '').trim().slice(0, maxLen);
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_SETTINGS;

    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.min(1, Math.max(0, parsed.volume))
        : DEFAULT_SETTINGS.volume;

    return {
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
      volume,
      arenaTheme: parsed.arenaTheme === 'dark' ? 'dark' : 'light',
      controlScheme:
        parsed.controlScheme === 'pointer' || parsed.controlScheme === 'keyboard'
          ? parsed.controlScheme
          : 'auto',
      graphicsQuality: parsed.graphicsQuality === 'performance' ? 'performance' : 'high',
      cameraShake: typeof parsed.cameraShake === 'boolean' ? parsed.cameraShake : DEFAULT_SETTINGS.cameraShake,
      botDifficulty:
        parsed.botDifficulty === 'casual' || parsed.botDifficulty === 'ruthless'
          ? parsed.botDifficulty
          : 'competitive',
      joystickSide:
        parsed.joystickSide === 'left' || parsed.joystickSide === 'right'
          ? parsed.joystickSide
          : 'dynamic',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { name: 'Player', countryCode: 'GLOBAL', skinId: 'crimson-crown' };
    const parsed = JSON.parse(raw);
    const cleanedName = cleanDisplayText(parsed?.name, 16);
    const rawCountry = typeof parsed?.countryCode === 'string' ? parsed.countryCode.toUpperCase() : 'GLOBAL';
    const validCountry = COUNTRIES.some((c) => c.code === rawCountry) ? rawCountry : 'GLOBAL';
    const rawSkin = typeof parsed?.skinId === 'string' ? parsed.skinId : 'crimson-crown';
    const validSkin = SKINS.some((s) => s.id === rawSkin) ? rawSkin : 'crimson-crown';

    return {
      name: cleanedName || 'Player',
      countryCode: validCountry,
      skinId: validSkin,
    };
  } catch {
    return { name: 'Player', countryCode: 'GLOBAL', skinId: 'crimson-crown' };
  }
}

export function saveProfile(profile: PlayerProfile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}
