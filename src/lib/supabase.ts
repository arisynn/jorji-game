import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        lock: async <R>(_name: string, _acquireTimeout: number, fn: () => Promise<R>): Promise<R> => fn(),
      },
    })
  : null;

export interface JorjiProfileRow {
  id: number;
  user_id: string;
  telegram_id: number | null;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
  global_xp: number;
  jorji_coins: number;
  blocade_xp: number;
  blocade_wins: number;
  blocade_losses: number;
  blocade_best_streak: number;
  timber_xp: number;
  timber_best_score: number;
  timber_wins: number;
  timber_losses: number;
  timber_equipped_player: string;
  timber_equipped_tree: string;
  paradoxe_xp?: number;
  paradoxe_level?: number;
  paradoxe_stars?: number;
  referral_code?: string | null;
  referred_by_id?: number | null;
  referred_by_name?: string | null;
  referral_count?: number;
  referral_coins_earned?: number;
  created_at: string;
  updated_at: string;
}

export function arcadeLevelFromXp(xp: number): {
  level: number;
  title: string;
  currentInLevel: number;
  neededForNext: number;
  progressPct: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = Math.floor(Math.sqrt(safeXp / 80)) + 1;
  const floorXp = (level - 1) * (level - 1) * 80;
  const nextXp = level * level * 80;
  const neededForNext = Math.max(80, nextXp - floorXp);
  const currentInLevel = safeXp - floorXp;
  const progressPct = Math.min(100, Math.round((currentInLevel / neededForNext) * 100));

  const title =
    level >= 15
      ? 'Arcade Mythic'
      : level >= 10
        ? 'Arcade Legend'
        : level >= 6
          ? 'Pro Challenger'
          : level >= 4
            ? 'Rising Star'
            : level >= 2
              ? 'Explorer'
              : 'Rookie';

  return { level, title, currentInLevel, neededForNext, progressPct };
}

export async function ensureSignedIn(forceRefresh = false): Promise<string> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  if (!forceRefresh) {
    const { data: sessionData } = await supabase.auth.getSession();
    const expiresAt = sessionData.session?.expires_at ?? 0;
    const isFresh = expiresAt === 0 || expiresAt * 1000 > Date.now() + 30_000;
    if (sessionData.session?.user?.id && isFresh) {
      return sessionData.session.user.id;
    }
  } else {
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // Ignore local sign-out cleanup errors
    }
  }
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user?.id) {
    throw new Error(error?.message || 'Gagal autentikasi anonymous.');
  }
  return data.user.id;
}

export async function syncJorjiProfile(identity: {
  displayName: string;
  telegramId?: number | null;
  username?: string | null;
  avatarUrl?: string | null;
  hubKey?: string | null;
}): Promise<JorjiProfileRow | null> {
  if (!supabase || !identity.telegramId) return null;

  const rpcPayload = {
    p_display_name: identity.displayName.trim().slice(0, 32) || 'Player',
    p_telegram_id: identity.telegramId,
    p_username: identity.username ?? null,
    p_avatar_url: identity.avatarUrl ?? null,
    p_hub_key: identity.hubKey ?? null,
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await ensureSignedIn(attempt > 0);
      const { data, error } = await supabase.rpc('upsert_jorji_profile', rpcPayload);
      if (!error && data) {
        return data as JorjiProfileRow;
      }
      // Retry once with a fresh anonymous session if auth/JWT was stale
      if (attempt === 0) continue;
    } catch {
      if (attempt === 0) continue;
    }
  }

  // Fallback: direct read so existing Telegram profile still loads even if RPC write hiccups
  try {
    const { data } = await supabase
      .from('jorji_profiles')
      .select('*')
      .eq('telegram_id', identity.telegramId)
      .maybeSingle();
    if (data) return data as JorjiProfileRow;
  } catch {
    // Ignore fallback error
  }
  return null;
}

export interface ReferralClaimResult {
  ok: boolean;
  error?: string;
  coins_awarded?: number;
  xp_awarded?: number;
  referrer_name?: string;
  profile?: JorjiProfileRow;
}

export async function claimReferralCode(params: {
  code: string;
  telegramId?: number | null;
  hubKey?: string | null;
}): Promise<ReferralClaimResult> {
  if (!supabase) return { ok: false, error: 'Supabase belum terhubung.' };
  if (!params.telegramId) {
    return { ok: false, error: 'Buka lewat Telegram @JorjiGameBot untuk klaim referral.' };
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await ensureSignedIn(attempt > 0);
      const { data, error } = await supabase.rpc('claim_jorji_referral', {
        p_code: params.code.trim().toUpperCase(),
        p_telegram_id: params.telegramId,
        p_hub_key: params.hubKey ?? null,
      });
      if (!error && data) {
        return data as ReferralClaimResult;
      }
      if (attempt === 1) {
        return { ok: false, error: error?.message || 'Gagal memproses kode referral.' };
      }
    } catch (err) {
      if (attempt === 1) {
        return { ok: false, error: err instanceof Error ? err.message : 'Gagal memproses kode referral.' };
      }
    }
  }
  return { ok: false, error: 'Gagal memproses kode referral.' };
}

export interface ParadoxeBoardRow {
  id: number;
  telegram_id: number | null;
  display_name: string;
  avatar_url: string | null;
  level: number;
  stars: number;
  steps: number;
  xp: number;
}

export async function fetchParadoxeLeaderboard(
  mode: 'paradox' | 'mirror',
  limit = 25,
): Promise<ParadoxeBoardRow[]> {
  if (!supabase) return [];
  const isMirror = mode === 'mirror';

  let query = supabase
    .from('paradoxe_profiles')
    .select(
      'id, telegram_id, display_name, avatar_url, level, classic_level, classic_stars, classic_steps, mirror_level, mirror_stars, mirror_steps, total_stars, total_steps, xp',
    );

  if (isMirror) {
    query = query
      .or('mirror_level.gt.1,mirror_stars.gt.0')
      .order('mirror_level', { ascending: false })
      .order('mirror_stars', { ascending: false })
      .order('mirror_steps', { ascending: true });
  } else {
    query = query
      .order('classic_level', { ascending: false })
      .order('classic_stars', { ascending: false })
      .order('classic_steps', { ascending: true });
  }

  const { data, error } = await query.limit(limit);
  if (error || !data) return [];

  return data.map((p) => ({
    id: Number(p.id),
    telegram_id: p.telegram_id ? Number(p.telegram_id) : null,
    display_name: String(p.display_name || 'Player'),
    avatar_url: p.avatar_url ? String(p.avatar_url) : null,
    level: Number(isMirror ? (p.mirror_level || 1) : (p.classic_level || p.level || 1)),
    stars: Number(isMirror ? (p.mirror_stars || 0) : (p.classic_stars ?? p.total_stars ?? 0)),
    steps: Number(isMirror ? (p.mirror_steps || 0) : (p.classic_steps ?? p.total_steps ?? 0)),
    xp: Number(p.xp || 0),
  }));
}

export async function fetchHubLeaderboard(
  board: 'global' | 'timber' | 'blocade' | 'paradoxe',
  limit = 25,
): Promise<JorjiProfileRow[]> {
  if (!supabase) return [];

  let query = supabase.from('jorji_profiles').select('*');
  if (board === 'timber') {
    query = query
      .or('timber_best_score.gt.0,timber_wins.gt.0,timber_xp.gt.0')
      .order('timber_best_score', { ascending: false })
      .order('timber_xp', { ascending: false });
  } else if (board === 'blocade') {
    query = query
      .or('blocade_xp.gt.0,blocade_wins.gt.0,blocade_losses.gt.0')
      .order('blocade_xp', { ascending: false })
      .order('blocade_wins', { ascending: false });
  } else if (board === 'paradoxe') {
    query = query
      .order('paradoxe_level', { ascending: false })
      .order('paradoxe_stars', { ascending: false })
      .order('paradoxe_xp', { ascending: false });
  } else {
    query = query.order('global_xp', { ascending: false }).order('jorji_coins', { ascending: false });
  }

  const { data, error } = await query.limit(limit);
  if (error || !data) return [];
  return data as JorjiProfileRow[];
}
