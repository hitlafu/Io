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

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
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
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.slice(0, 16) : 'Player',
      countryCode: typeof parsed.countryCode === 'string' && parsed.countryCode.trim() ? parsed.countryCode : 'GLOBAL',
      skinId: typeof parsed.skinId === 'string' ? parsed.skinId : 'crimson-crown',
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
