import type { HubGameId } from './games.ts';

export interface TelegramUserProfile {
  telegramId: number;
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
}

export interface HubBootRoute {
  isTelegram: boolean;
  user: TelegramUserProfile | null;
  hubKey: string;
  rawStartParam: string | null;
  initialGame: HubGameId | null;
  initialRoomCode: string | null;
  initialReferralCode: string | null;
  initialTab: 'arcade' | 'leaderboard' | 'profile';
}

const CONSUMED_START_PARAM_KEY = 'jorji_consumed_start_param_v1';

export function markStartParamConsumed(raw?: string | null): void {
  const val = raw?.trim();
  if (!val) return;
  try {
    sessionStorage.setItem(CONSUMED_START_PARAM_KEY, val);
  } catch {}
}

interface TelegramBackButton {
  show?: () => void;
  hide?: () => void;
  onClick?: (cb: () => void) => void;
  offClick?: (cb: () => void) => void;
}

interface TelegramWebAppInstance {
  initData?: string;
  initDataUnsafe?: {
    start_param?: string;
    user?: {
      id: number;
      first_name?: string;
      last_name?: string;
      username?: string;
      photo_url?: string;
    };
  };
  BackButton?: TelegramBackButton;
  ready?: () => void;
  expand?: () => void;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openTelegramLink?: (url: string) => void;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged?: () => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

function getWebApp(): TelegramWebAppInstance | null {
  if (typeof window === 'undefined') return null;
  const tg = window.Telegram?.WebApp;
  if (!tg) return null;
  if (tg.initData || tg.initDataUnsafe?.user || tg.initDataUnsafe?.start_param) {
    return tg;
  }
  return null;
}

function parseStartParam(raw?: string | null): {
  game: HubGameId | null;
  room: string | null;
  refCode: string | null;
  tab: 'arcade' | 'leaderboard' | 'profile';
} {
  if (!raw) return { game: null, room: null, refCode: null, tab: 'arcade' };
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();

  if (lower === 'leaderboard') return { game: null, room: null, refCode: null, tab: 'leaderboard' };
  if (lower === 'profile' || lower === 'referral') return { game: null, room: null, refCode: null, tab: 'profile' };
  if (lower.startsWith('ref_')) {
    const code = trimmed.slice(4).toUpperCase().replace(/[^A-Z0-9]/g, '');
    return {
      game: null,
      room: null,
      refCode: /^[A-Z0-9]{4,12}$/.test(code) ? code : null,
      tab: 'profile',
    };
  }
  if (lower === 'timber' || lower === 'timber-rush') {
    return { game: 'timber-rush', room: null, refCode: null, tab: 'arcade' };
  }
  if (lower === 'blocade') {
    return { game: 'blocade', room: null, refCode: null, tab: 'arcade' };
  }
  if (lower === 'paradoxe' || lower === 'paradox' || lower === 'puzzle') {
    return { game: 'paradoxe', room: null, refCode: null, tab: 'arcade' };
  }
  if (lower.startsWith('timber_')) {
    const code = trimmed.slice(7).toUpperCase();
    return { game: 'timber-rush', room: /^[A-Z0-9]{4,8}$/.test(code) ? code : null, refCode: null, tab: 'arcade' };
  }
  if (lower.startsWith('blocade_')) {
    const code = trimmed.slice(8).toUpperCase();
    return { game: 'blocade', room: /^[A-Z0-9]{4,8}$/.test(code) ? code : null, refCode: null, tab: 'arcade' };
  }
  if (lower.startsWith('room_')) {
    const code = trimmed.slice(5).toUpperCase();
    return { game: 'blocade', room: /^[A-Z0-9]{4,8}$/.test(code) ? code : null, refCode: null, tab: 'arcade' };
  }
  return { game: null, room: null, refCode: null, tab: 'arcade' };
}

function parseInitDataString(rawInitData?: string | null): {
  user: TelegramUserProfile | null;
  startParam: string | null;
} {
  if (!rawInitData) return { user: null, startParam: null };
  try {
    const sp = new URLSearchParams(rawInitData);
    const startParam = sp.get('start_param')?.trim() || null;
    const userJson = sp.get('user');
    if (!userJson) return { user: null, startParam };
    const u = JSON.parse(userJson) as {
      id?: number;
      first_name?: string;
      last_name?: string;
      username?: string;
      photo_url?: string;
    };
    if (!u?.id) return { user: null, startParam };
    const fullName = [u.first_name, u.last_name].filter(Boolean).join(' ').trim();
    return {
      user: {
        telegramId: Number(u.id),
        displayName: (fullName || u.username || `TG-${u.id}`).slice(0, 24),
        username: u.username ?? null,
        avatarUrl: u.photo_url ?? null,
      },
      startParam,
    };
  } catch {
    return { user: null, startParam: null };
  }
}

function parseTelegramHash(): {
  hasHashData: boolean;
  user: TelegramUserProfile | null;
  startParam: string | null;
} {
  if (typeof window === 'undefined' || !window.location.hash) {
    return { hasHashData: false, user: null, startParam: null };
  }
  try {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const rawData = hashParams.get('tgWebAppData');
    const platform = hashParams.get('tgWebAppPlatform');
    if (!rawData && !platform) {
      return { hasHashData: false, user: null, startParam: null };
    }
    const parsed = parseInitDataString(rawData);
    return {
      hasHashData: true,
      user: parsed.user,
      startParam: parsed.startParam || hashParams.get('tgWebAppStartParam')?.trim() || null,
    };
  } catch {
    return { hasHashData: false, user: null, startParam: null };
  }
}

export function initHubTelegram(): HubBootRoute {
  const tg = getWebApp();
  const hashFallback = parseTelegramHash();
  const params = new URLSearchParams(window.location.search);

  let user: TelegramUserProfile | null = null;

  if (tg) {
    try {
      tg.ready?.();
      tg.expand?.();
      tg.disableVerticalSwipes?.();
      tg.setHeaderColor?.('#FAF6F0');
      tg.setBackgroundColor?.('#FAF6F0');
    } catch {
      // Ignore optional API mismatches
    }

    const u = tg.initDataUnsafe?.user;
    if (u?.id) {
      const fullName = [u.first_name, u.last_name].filter(Boolean).join(' ').trim();
      user = {
        telegramId: u.id,
        displayName: (fullName || u.username || `TG-${u.id}`).slice(0, 24),
        username: u.username ?? null,
        avatarUrl: u.photo_url ?? null,
      };
    } else if (tg.initData) {
      user = parseInitDataString(tg.initData).user;
    }
  }

  // Direct #tgWebAppData hash fallback (resilient even if telegram-web-app.js is slow/blocked)
  if (!user && hashFallback.user) {
    user = hashFallback.user;
  }

  if (user) {
    try {
      sessionStorage.setItem('jorji_tg_user', JSON.stringify(user));
    } catch {}
  }

  // Restore forwarded or cached Telegram user when returning from a game
  if (!user) {
    const qTgId = params.get('hub_tg_id');
    const qName = params.get('hub_name')?.trim();
    if (qTgId && /^\d+$/.test(qTgId)) {
      user = {
        telegramId: Number(qTgId),
        displayName: (qName || params.get('hub_user') || `TG-${qTgId}`).slice(0, 24),
        username: params.get('hub_user') || null,
        avatarUrl: params.get('hub_avatar') || null,
      };
      try {
        sessionStorage.setItem('jorji_tg_user', JSON.stringify(user));
      } catch {}
    } else {
      try {
        const cached = sessionStorage.getItem('jorji_tg_user');
        if (cached) user = JSON.parse(cached) as TelegramUserProfile;
      } catch {}
    }
  }

  // Scope hubKey deterministically per Telegram account so multi-account Telegram on 1 device never collides!
  let hubKey = '';
  if (user?.telegramId) {
    hubKey = `tg-${user.telegramId}`;
  } else {
    hubKey = params.get('hub_key')?.trim() || '';
    if (!hubKey) {
      try {
        hubKey = localStorage.getItem('jorji_hub_key_v1') || '';
      } catch {}
    }
    if (!hubKey) {
      hubKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `hub-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    try {
      localStorage.setItem('jorji_hub_key_v1', hubKey);
    } catch {}
  }

  const rawStartParam = (
    tg?.initDataUnsafe?.start_param ||
    hashFallback.startParam ||
    params.get('tgWebAppStartParam') ||
    ''
  ).trim();
  const isReturningFromGame = params.get('from_game') === '1' || Boolean(params.get('tab'));
  let alreadyConsumed = false;
  if (rawStartParam) {
    try {
      alreadyConsumed = sessionStorage.getItem(CONSUMED_START_PARAM_KEY) === rawStartParam;
    } catch {}
  }

  const fromStart =
    isReturningFromGame || alreadyConsumed
      ? { game: null, room: null, refCode: null, tab: 'arcade' as const }
      : parseStartParam(rawStartParam);

  const qGame = params.get('game');
  const qRoom = params.get('room')?.trim().toUpperCase() || null;
  const qRef = params.get('ref')?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || null;
  const qTab = params.get('tab');

  const initialGame: HubGameId | null =
    qGame === 'timber-rush' || qGame === 'blocade' || qGame === 'paradoxe' ? qGame : fromStart.game;
  const initialRoomCode =
    qRoom && /^[A-Z0-9]{4,8}$/.test(qRoom) ? qRoom : fromStart.room;
  const initialReferralCode =
    qRef && /^[A-Z0-9]{4,12}$/.test(qRef) ? qRef : fromStart.refCode;
  const initialTab =
    qTab === 'leaderboard' || qTab === 'profile' ? qTab : fromStart.tab;

  return {
    isTelegram: Boolean(tg || hashFallback.hasHashData || user?.telegramId),
    user,
    hubKey,
    rawStartParam: rawStartParam || null,
    initialGame,
    initialRoomCode,
    initialReferralCode,
    initialTab,
  };
}

export function bindTelegramBackButton(visible: boolean, onBack: () => void): () => void {
  const bb = getWebApp()?.BackButton;
  if (!bb) return () => {};
  try {
    if (visible) {
      bb.show?.();
      bb.onClick?.(onBack);
    } else {
      bb.hide?.();
    }
  } catch {
    // Ignore
  }
  return () => {
    try {
      bb.offClick?.(onBack);
      bb.hide?.();
    } catch {
      // Ignore
    }
  };
}

export function triggerHaptic(kind: 'light' | 'medium' | 'select' | 'success'): void {
  const hf = getWebApp()?.HapticFeedback;
  if (!hf) return;
  try {
    if (kind === 'select') hf.selectionChanged?.();
    else if (kind === 'success') hf.notificationOccurred?.('success');
    else hf.impactOccurred?.(kind);
  } catch {
    // Ignore
  }
}

export function buildReferralLink(referralCode?: string | null, botUsername = 'JorjiGameBot'): string {
  const shortName = (import.meta.env.VITE_TELEGRAM_APP_SHORT_NAME as string | undefined)?.trim();
  const cleanCode = referralCode?.trim().toUpperCase();
  const base = shortName ? `https://t.me/${botUsername}/${shortName}` : `https://t.me/${botUsername}`;
  return cleanCode ? `${base}?startapp=ref_${cleanCode}` : base;
}

export function shareHubInvite(referralCode?: string | null, botUsername = 'JorjiGameBot'): void {
  const url = buildReferralLink(referralCode, botUsername);
  const cleanCode = referralCode?.trim().toUpperCase();
  const text = cleanCode
    ? `Main Timber Rush, Blocade & Pastel Paradox bareng di JorjiGame! Pakai kode referral ${cleanCode} buat bonus +100 Jorji Coins:`
    : 'Main Timber Rush, Blocade & Pastel Paradox bareng di JorjiGame! Satu akun, semua game terhubung:';
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  const tg = getWebApp();
  if (tg?.openTelegramLink) {
    tg.openTelegramLink(shareUrl);
  } else {
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
  }
}
