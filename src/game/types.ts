export type GameState = 'menu' | 'playing' | 'paused' | 'gameover';

export type LaneIndex = -1 | 0 | 1;

export type CharacterId = 'kairo' | 'vex' | 'nova';

export interface CharacterProfile {
  id: CharacterId;
  name: string;
  title: string;
  jacketColor: number;
  accentColor: number;
  pantsColor: number;
  sneakerColor: number;
  capColor: number;
  skinColor: number;
  uiAccent: string;
}

export const CHARACTERS: CharacterProfile[] = [
  {
    id: 'kairo',
    name: 'Kairo',
    title: 'Skyline Sprinter',
    jacketColor: 0x1d4ed8,
    accentColor: 0xf59e0b,
    pantsColor: 0x1e293b,
    sneakerColor: 0xf8fafc,
    capColor: 0xf59e0b,
    skinColor: 0xd99b72,
    uiAccent: '#f59e0b',
  },
  {
    id: 'vex',
    name: 'Vex',
    title: 'Metro Rebel',
    jacketColor: 0xdc2626,
    accentColor: 0xfbbf24,
    pantsColor: 0x111827,
    sneakerColor: 0xef4444,
    capColor: 0x111827,
    skinColor: 0xe6b89c,
    uiAccent: '#ef4444',
  },
  {
    id: 'nova',
    name: 'Nova',
    title: 'Volt Runner',
    jacketColor: 0x0d9488,
    accentColor: 0x38bdf8,
    pantsColor: 0x0f172a,
    sneakerColor: 0x38bdf8,
    capColor: 0x0f172a,
    skinColor: 0x8d5524,
    uiAccent: '#06b6d4',
  },
];

export interface HudState {
  score: number;
  highScore: number;
  coins: number;
  totalCoins: number;
  distance: number;
  speedMultiplier: number;
  isNewBest: boolean;
  activeCharacter: CharacterId;
}
