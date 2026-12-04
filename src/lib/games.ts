export type HubGameId = 'timber-rush' | 'blocade' | 'paradoxe';

export interface HubGameMeta {
  id: HubGameId;
  title: string;
  tagline: string;
  genre: string;
  baseUrl: string;
  accent: string;
  accentLight: string;
  tags: string[];
}

const TIMBER_URL = (
  (import.meta.env.VITE_TIMBER_RUSH_URL as string | undefined) || 'https://timber-rush-xi.vercel.app'
).replace(/\/$/, '');

const BLOCADE_URL = (
  (import.meta.env.VITE_BLOCADE_URL as string | undefined) || 'https://blocade-game.vercel.app'
).replace(/\/$/, '');

const PARADOXE_URL = (
  (import.meta.env.VITE_PARADOXE_URL as string | undefined) || 'https://paradoxe.vercel.app'
).replace(/\/$/, '');

export const HUB_GAMES: HubGameMeta[] = [
  {
    id: 'timber-rush',
    title: 'TIMBER RUSH',
    tagline: 'Tebang cepat, patahkan dahan dengan Chainsaw Fever, & duel 1v1 online!',
    genre: '16-Bit Arcade',
    baseUrl: TIMBER_URL,
    accent: '#22a055',
    accentLight: '#dcfce7',
    tags: ['Solo Endless', 'Online 1v1', '12 Skins'],
  },
  {
    id: 'blocade',
    title: 'BLOCADE',
    tagline: 'Adu strategi di papan 9×9: pasang tembok, kunci jalur lawan & rebut mahkota!',
    genre: 'Tactical Maze',
    baseUrl: BLOCADE_URL,
    accent: '#54B894',
    accentLight: '#DCF5EC',
    tags: ['Vs 3 Bot', 'AI Arena', 'Online 1v1'],
  },
  {
    id: 'paradoxe',
    title: 'PASTEL PARADOX',
    tagline: 'Geser semua blok 8-arah sekaligus dengan aturan terbalik & rotasi—uji logika di papan 5×5!',
    genre: '8-Dir Logic Puzzle',
    baseUrl: PARADOXE_URL,
    accent: '#73a4f5',
    accentLight: '#e0ecff',
    tags: ['Solo Puzzle', 'Paradox Lab', 'Global Rank'],
  },
];

export function getHubGame(id: string | null | undefined): HubGameMeta | null {
  if (!id) return null;
  return HUB_GAMES.find((g) => g.id === id) ?? null;
}

export function buildGameLaunchUrl(params: {
  game: HubGameMeta;
  roomCode?: string | null;
  entry?: 'hub' | 'chat';
  identity: {
    displayName: string;
    telegramId?: number | null;
    username?: string | null;
    avatarUrl?: string | null;
    hubKey?: string | null;
  };
}): string {
  const url = new URL(params.game.baseUrl);
  const hubOrigin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://jorji-game.vercel.app';

  url.searchParams.set('hub', hubOrigin);
  url.searchParams.set('entry', params.entry ?? 'hub');
  if (params.roomCode) {
    url.searchParams.set('room', params.roomCode.toUpperCase());
  }
  if (params.identity.hubKey) {
    url.searchParams.set('hub_key', params.identity.hubKey);
  }
  if (params.identity.displayName) {
    url.searchParams.set('hub_name', params.identity.displayName);
  }
  if (params.identity.telegramId) {
    url.searchParams.set('hub_tg_id', String(params.identity.telegramId));
  }
  if (params.identity.username) {
    url.searchParams.set('hub_user', params.identity.username);
  }
  if (params.identity.avatarUrl) {
    url.searchParams.set('hub_avatar', params.identity.avatarUrl);
  }
  return url.toString();
}
