import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildGameLaunchUrl,
  getHubGame,
  HUB_GAMES,
  type HubGameId,
} from './lib/games.ts';
import {
  arcadeLevelFromXp,
  claimReferralCode,
  fetchHubLeaderboard,
  fetchParadoxeLeaderboard,
  isSupabaseConfigured,
  syncJorjiProfile,
  type JorjiProfileRow,
  type ParadoxeBoardRow,
} from './lib/supabase.ts';
import {
  buildReferralLink,
  initHubTelegram,
  markStartParamConsumed,
  shareHubInvite,
  triggerHaptic,
} from './lib/telegram.ts';

const NAME_STORAGE_KEY = 'jorji_hub_display_name_v1';

/* Cohesive Bespoke Inline SVG Icons (Zero Emojis) */
function IconCoin({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9.5" fill="#F7D386" stroke="#B7791F" strokeWidth="2" />
      <circle cx="12" cy="12" r="5.5" stroke="#B7791F" strokeWidth="1.8" strokeDasharray="3 2" />
    </svg>
  );
}

function IconGamepad({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.5" y="6.5" width="19" height="11" rx="5.5" />
      <path d="M8.5 10v4M6.5 12h4" />
      <circle cx="15.5" cy="10.8" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="17.5" cy="13.2" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconTrophy({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M7 6H4.5a1.5 1.5 0 0 0-1.5 1.5v1A3.5 3.5 0 0 0 6.5 12H7" />
      <path d="M17 6h2.5A1.5 1.5 0 0 1 21 7.5v1A3.5 3.5 0 0 1 17.5 12H17" />
      <path d="M12 14v5M8.5 20h7" />
    </svg>
  );
}

function IconUser({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8.5" r="4" />
      <path d="M4.5 19.5c1.5-3.2 4.3-4.8 7.5-4.8s6 1.6 7.5 4.8" />
    </svg>
  );
}

function IconGift({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="8" width="18" height="4" rx="1.2" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
      <path d="M12 8v13" />
      <path d="M12 8H8.8a2.2 2.2 0 1 1 0-4.4C11 3.6 12 8 12 8Zm0 0h3.2a2.2 2.2 0 1 0 0-4.4C13 3.6 12 8 12 8Z" />
    </svg>
  );
}

function IconCopy({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="12" height="12" rx="2.5" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function IconCheck({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

function IconShare({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
    </svg>
  );
}

function IconPlay({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M7 5.2v13.6c0 .9 1 1.4 1.8.9l10.4-6.8a1.1 1.1 0 0 0 0-1.8L8.8 4.3C8 3.8 7 4.3 7 5.2Z" />
    </svg>
  );
}

const loadedAvatarUrls = new Set<string>();

function profileCacheKey(telegramId?: number | null): string | null {
  return telegramId ? `jorji_profile_cache_v1_${telegramId}` : null;
}

function readCachedProfile(telegramId?: number | null): JorjiProfileRow | null {
  const key = profileCacheKey(telegramId);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as JorjiProfileRow;
    return parsed && Number(parsed.telegram_id) === Number(telegramId) ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedProfile(row: JorjiProfileRow | null): void {
  const key = profileCacheKey(row?.telegram_id);
  if (!key || !row) return;
  try {
    localStorage.setItem(key, JSON.stringify(row));
  } catch {}
}

function AvatarImage({
  src,
  name,
  size = 46,
  radius = 16,
}: {
  src?: string | null;
  name: string;
  size?: number;
  radius?: number;
}) {
  const cleanSrc = src?.trim() || null;
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(!cleanSrc);
  const [loaded, setLoaded] = useState(() => Boolean(cleanSrc && loadedAvatarUrls.has(cleanSrc)));
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!cleanSrc) {
      setFailed(true);
      setLoaded(false);
      setRetryCount(0);
      return;
    }
    setFailed(false);
    setRetryCount(0);
    if (loadedAvatarUrls.has(cleanSrc)) {
      setLoaded(true);
      return;
    }
    // Synchronously check Blink/WebView MemoryCache so cached images never get stuck at opacity: 0
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 2) {
      loadedAvatarUrls.add(cleanSrc);
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [cleanSrc]);

  const effectiveSrc =
    cleanSrc && retryCount > 0
      ? `${cleanSrc}${cleanSrc.includes('?') ? '&' : '?'}r=${retryCount}`
      : cleanSrc;

  return (
    <div
      className="user-avatar-initial"
      style={{
        position: 'relative',
        overflow: 'hidden',
        width: size,
        height: size,
        borderRadius: radius,
        fontSize: Math.round(size * 0.4),
      }}
    >
      <span>{(name || 'P').charAt(0).toUpperCase()}</span>
      {!failed && effectiveSrc && (
        <img
          ref={imgRef}
          src={effectiveSrc}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: loaded ? 1 : 0,
            transition: loaded ? 'opacity 0.18s ease' : 'none',
          }}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth <= 2) {
              setFailed(true);
            } else {
              if (cleanSrc) loadedAvatarUrls.add(cleanSrc);
              setLoaded(true);
            }
          }}
          onError={() => {
            if (retryCount < 1) {
              window.setTimeout(() => setRetryCount((c) => c + 1), 1400);
            } else {
              setFailed(true);
            }
          }}
        />
      )}
    </div>
  );
}

export function App() {
  const boot = useMemo(() => initHubTelegram(), []);

  const initialCachedProfile = useMemo(
    () => readCachedProfile(boot.user?.telegramId),
    [boot.user?.telegramId],
  );

  const [tab, setTab] = useState<'arcade' | 'leaderboard' | 'profile'>(boot.initialTab);
  const [arcadeCategory, setArcadeCategory] = useState<'all' | 'arcade' | 'strategy' | 'puzzle'>('all');
  const [lbBoard, setLbBoard] = useState<'global' | 'timber' | 'blocade' | 'paradoxe'>('global');
  const [paradoxeSubBoard, setParadoxeSubBoard] = useState<'paradox' | 'mirror'>('paradox');
  const [displayName, setDisplayName] = useState(
    initialCachedProfile?.display_name || boot.user?.displayName || localStorage.getItem(NAME_STORAGE_KEY) || 'Player',
  );
  const [nameDraft, setNameDraft] = useState(displayName);
  const [savingName, setSavingName] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [profile, setProfile] = useState<JorjiProfileRow | null>(initialCachedProfile);
  const [profileLoading, setProfileLoading] = useState(Boolean(boot.user?.telegramId) && !initialCachedProfile);
  const [profileError, setProfileError] = useState(false);
  const [leaderboard, setLeaderboard] = useState<JorjiProfileRow[]>([]);
  const [paradoxeBoard, setParadoxeBoard] = useState<ParadoxeBoardRow[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const lbCacheRef = useRef<Partial<Record<'global' | 'timber' | 'blocade', JorjiProfileRow[]>>>({});
  const pxCacheRef = useRef<Partial<Record<'paradox' | 'mirror', ParadoxeBoardRow[]>>>({});
  const [launchingGameTitle, setLaunchingGameTitle] = useState<string | null>(() => {
    const initial = getHubGame(boot.initialGame);
    return initial ? initial.title : null;
  });

  // Referral state
  const [refInput, setRefInput] = useState(boot.initialReferralCode || '');
  const [claimingRef, setClaimingRef] = useState(false);
  const [refFeedback, setRefFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const autoClaimedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const refreshProfile = useCallback(
    async (customName?: string) => {
      if (!isSupabaseConfigured || !boot.user?.telegramId) return null;
      setProfileLoading(true);
      setProfileError(false);
      try {
        const nameToUse = (customName ?? displayName).trim() || boot.user.displayName || 'Player';
        const synced = await syncJorjiProfile({
          displayName: nameToUse,
          telegramId: boot.user.telegramId,
          username: boot.user.username ?? null,
          avatarUrl: boot.user.avatarUrl ?? null,
          hubKey: boot.hubKey,
        });
        if (synced) {
          setProfile(synced);
          writeCachedProfile(synced);
          setDisplayName(synced.display_name);
          setNameDraft(synced.display_name);
          try {
            localStorage.setItem(NAME_STORAGE_KEY, synced.display_name);
          } catch {}
          return synced;
        }
        setProfileError(true);
        return null;
      } catch {
        setProfileError(true);
        return null;
      } finally {
        setProfileLoading(false);
      }
    },
    [boot.user, boot.hubKey, displayName],
  );

  useEffect(() => {
    void refreshProfile();
  }, []);

  // Auto-retry profile load when user opens Profil tab if previous sync failed
  useEffect(() => {
    if (tab === 'profile' && boot.user?.telegramId && !profile && !profileLoading) {
      void refreshProfile();
    }
  }, [tab, boot.user?.telegramId, profile, profileLoading, refreshProfile]);

  // Auto-claim referral deep link (?startapp=ref_CODE or ?ref=CODE) once profile loads
  useEffect(() => {
    if (!boot.initialReferralCode || autoClaimedRef.current) return;
    if (!profile || profile.referred_by_id) return;
    autoClaimedRef.current = true;
    markStartParamConsumed(boot.rawStartParam);

    void (async () => {
      setClaimingRef(true);
      try {
        const res = await claimReferralCode({
          code: boot.initialReferralCode!,
          telegramId: boot.user?.telegramId ?? profile.telegram_id,
          hubKey: boot.hubKey,
        });
        if (res.ok && res.profile) {
          setProfile(res.profile);
          writeCachedProfile(res.profile);
          setRefInput('');
          const msg = `Bonus +${res.coins_awarded ?? 100} Jorji Coins dari undangan ${res.referrer_name}!`;
          setRefFeedback({ kind: 'ok', text: msg });
          showToast(msg);
          triggerHaptic('success');
        } else if (res.error) {
          setRefFeedback({ kind: 'err', text: res.error });
        }
      } finally {
        setClaimingRef(false);
      }
    })();
  }, [boot, profile, showToast]);

  useEffect(() => {
    if (tab !== 'leaderboard' || !isSupabaseConfigured) return;
    let mounted = true;
    if (lbBoard === 'paradoxe') {
      const cached = pxCacheRef.current[paradoxeSubBoard];
      if (cached) {
        setParadoxeBoard(cached);
        setLbLoading(false);
      } else {
        setLbLoading(true);
      }
      fetchParadoxeLeaderboard(paradoxeSubBoard, 25)
        .then((rows) => {
          pxCacheRef.current[paradoxeSubBoard] = rows;
          if (mounted) setParadoxeBoard(rows);
        })
        .finally(() => {
          if (mounted) setLbLoading(false);
        });
    } else {
      const cached = lbCacheRef.current[lbBoard];
      if (cached) {
        setLeaderboard(cached);
        setLbLoading(false);
      } else {
        setLbLoading(true);
      }
      fetchHubLeaderboard(lbBoard, 25)
        .then((rows) => {
          lbCacheRef.current[lbBoard] = rows;
          if (mounted) setLeaderboard(rows);
        })
        .finally(() => {
          if (mounted) setLbLoading(false);
        });
    }
    return () => {
      mounted = false;
    };
  }, [tab, lbBoard, paradoxeSubBoard]);

  // Direct deep-link launch (?game=...)
  useEffect(() => {
    const initial = getHubGame(boot.initialGame);
    if (!initial) {
      if (typeof window !== 'undefined' && window.location.search.includes('from_game=')) {
        const clean = new URL(window.location.href);
        clean.searchParams.delete('from_game');
        window.history.replaceState({}, '', clean.toString());
      }
      return;
    }
    markStartParamConsumed(boot.rawStartParam);
    const targetUrl = buildGameLaunchUrl({
      game: initial,
      roomCode: boot.initialRoomCode,
      entry: 'chat',
      identity: {
        displayName: boot.user?.displayName || displayName,
        telegramId: boot.user?.telegramId ?? null,
        username: boot.user?.username ?? null,
        avatarUrl: boot.user?.avatarUrl ?? null,
        hubKey: boot.hubKey,
      },
    });
    window.location.replace(targetUrl);
  }, [boot, displayName]);

  const centerChipInScroller = (btn: HTMLButtonElement) => {
    const scroller = btn.parentElement;
    if (!scroller) return;
    const targetLeft = btn.offsetLeft - scroller.clientWidth / 2 + btn.clientWidth / 2;
    scroller.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: 'smooth',
    });
  };

  const launchGame = (gameId: HubGameId, mode?: 'paradox' | 'mirror') => {
    const meta = getHubGame(gameId);
    if (!meta) return;
    triggerHaptic('medium');
    setLaunchingGameTitle(mode === 'mirror' ? 'PASTEL PARADOX · CERMIN' : meta.title);
    const targetUrl = buildGameLaunchUrl({
      game: meta,
      roomCode: null,
      mode: mode ?? null,
      autostart: Boolean(mode),
      entry: 'hub',
      identity: {
        displayName,
        telegramId: boot.user?.telegramId ?? profile?.telegram_id ?? null,
        username: boot.user?.username ?? profile?.username ?? null,
        avatarUrl: boot.user?.avatarUrl ?? profile?.avatar_url ?? null,
        hubKey: boot.hubKey,
      },
    });
    window.location.assign(targetUrl);
  };

  const handleSaveNickname = async () => {
    const clean = nameDraft.trim().slice(0, 24);
    if (!clean) return;
    setSavingName(true);
    try {
      setDisplayName(clean);
      localStorage.setItem(NAME_STORAGE_KEY, clean);
      await refreshProfile(clean);
      setSavedNotice(true);
      triggerHaptic('success');
      window.setTimeout(() => setSavedNotice(false), 1800);
    } finally {
      setSavingName(false);
    }
  };

  const handleCopyReferralCode = async () => {
    const code = profile?.referral_code;
    if (!code) {
      showToast('Buka lewat Telegram @JorjiGameBot untuk melihat kode referralmu.');
      return;
    }
    triggerHaptic('light');
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      showToast(`Kode referral ${code} disalin!`);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showToast(`Kode referralmu: ${code}`);
    }
  };

  const handleCopyReferralLink = async () => {
    const code = profile?.referral_code;
    const link = buildReferralLink(code);
    triggerHaptic('light');
    try {
      await navigator.clipboard.writeText(link);
      showToast('Link undangan referral disalin!');
    } catch {
      shareHubInvite(code);
    }
  };

  const handleClaimReferral = async () => {
    const clean = refInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4) {
      setRefFeedback({ kind: 'err', text: 'Masukkan kode referral yang valid (contoh: JG7K4P).' });
      return;
    }
    setClaimingRef(true);
    setRefFeedback(null);
    try {
      const res = await claimReferralCode({
        code: clean,
        telegramId: boot.user?.telegramId ?? profile?.telegram_id ?? null,
        hubKey: boot.hubKey,
      });
      if (res.ok && res.profile) {
        setProfile(res.profile);
        writeCachedProfile(res.profile);
        setRefInput('');
        const msg = `Berhasil! +${res.coins_awarded ?? 100} Jorji Coins & +${res.xp_awarded ?? 50} XP dari ${res.referrer_name}.`;
        setRefFeedback({ kind: 'ok', text: msg });
        showToast(msg);
        triggerHaptic('success');
      } else {
        setRefFeedback({ kind: 'err', text: res.error || 'Kode referral gagal diklaim.' });
      }
    } finally {
      setClaimingRef(false);
    }
  };

  const levelInfo = arcadeLevelFromXp(profile?.global_xp ?? 0);
  const avatarSrc = boot.user?.avatarUrl || profile?.avatar_url || null;
  const myRefCode = profile?.referral_code || null;

  if (launchingGameTitle) {
    return (
      <div className="hub-shell" style={{ alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <img src="/assets/hub-logo.png" alt="JorjiGame" className="brand-avatar" style={{ width: 64, height: 64, borderRadius: 20 }} />
        <div className="brand-title">Membuka {launchingGameTitle}...</div>
      </div>
    );
  }

  return (
    <div className="hub-shell">
      <div className="ambient-orb orb-1" />
      <div className="ambient-orb orb-2" />
      <div className="ambient-orb orb-3" />

      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -14, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: -12, x: '-50%' }}
            className="hub-toast"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hub Header */}
      <header className="hub-header">
        <div className="brand-row">
          <img src="/assets/hub-logo.png" alt="JorjiGame" className="brand-avatar" />
          <div>
            <h1 className="brand-title">JorjiGame</h1>
            <div className="brand-sub">
              {boot.isTelegram ? '@JorjiGameBot · Mini Arcade' : 'Unified Mini Arcade Hub'}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="wallet-pill"
          title="Jorji Coins dipakai di semua game"
          onClick={() => {
            triggerHaptic('select');
            setTab('profile');
          }}
        >
          <IconCoin size={16} />
          <span>{profile?.jorji_coins ?? 0}</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="hub-content">
        <AnimatePresence mode="wait">
          {tab === 'arcade' && (
            <motion.div
              key="arcade"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              {/* Unified Player Passport Summary */}
              <div className="passport-card">
                <div className="passport-top">
                  <AvatarImage src={avatarSrc} name={displayName} size={46} radius={16} />
                  <div className="passport-meta">
                    <div className="passport-name">{displayName}</div>
                    <div className="passport-rank">{levelInfo.title}</div>
                  </div>
                  <div className="level-pill">LV.{levelInfo.level}</div>
                </div>
                <div className="xp-bar-track">
                  <div className="xp-bar-fill" style={{ width: `${levelInfo.progressPct}%` }} />
                </div>
                <div className="xp-caption">
                  <span>Arcade XP: {profile?.global_xp ?? 0}</span>
                  <span>
                    {levelInfo.currentInLevel} / {levelInfo.neededForNext} XP
                  </span>
                </div>
                <div className="passport-mini-stats">
                  <div className="mini-stat-box">
                    <span className="mini-stat-label">Jorji Coins</span>
                    <span className="mini-stat-val">{profile?.jorji_coins ?? 0}</span>
                  </div>
                  <div className="mini-stat-box">
                    <span className="mini-stat-label">Game Aktif</span>
                    <span className="mini-stat-val">{HUB_GAMES.length} Live</span>
                  </div>
                  <div className="mini-stat-box">
                    <span className="mini-stat-label">Referral</span>
                    <span className="mini-stat-val">{profile?.referral_count ?? 0} Teman</span>
                  </div>
                </div>
              </div>

              {/* Referral Quick Promo Banner */}
              <div className="ref-promo-card">
                <div className="ref-promo-left">
                  <div className="ref-icon-box">
                    <IconGift size={20} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div className="ref-promo-title">Kode Referral · +150 Coins</div>
                    <div className="ref-promo-sub">
                      {myRefCode
                        ? `Kodemu: ${myRefCode} · Ajak teman main bareng`
                        : 'Undang teman & klaim bonus Jorji Coins'}
                    </div>
                  </div>
                </div>
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  className="ref-promo-btn"
                  onClick={() => {
                    triggerHaptic('select');
                    setTab('profile');
                  }}
                >
                  Buka
                </motion.button>
              </div>

              <div className="section-head">
                <h2 className="section-title">Pilih Game</h2>
                <span className="section-badge">{HUB_GAMES.length} Game Live</span>
              </div>

              {/* Scalable Category Filter Strip */}
              <div className="chip-scroll-row" role="tablist" aria-label="Filter Kategori Game">
                {(
                  [
                    ['all', 'Semua'],
                    ['arcade', 'Arcade'],
                    ['strategy', 'Strategi'],
                    ['puzzle', 'Puzzle & Cermin'],
                  ] as const
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    className={`filter-chip ${arcadeCategory === cat ? 'active' : ''}`}
                    onClick={(e) => {
                      triggerHaptic('select');
                      setArcadeCategory(cat);
                      centerChipInScroller(e.currentTarget);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {HUB_GAMES.filter((g) => arcadeCategory === 'all' || g.category === arcadeCategory).map((game) => (
                <motion.article
                  key={game.id}
                  whileTap={{ scale: 0.985 }}
                  className="game-card"
                >
                  {game.id === 'timber-rush' ? (
                    <div className="game-banner game-banner-timber">
                      <span className="game-genre-chip">{game.genre}</span>
                      <img src="/assets/timber-banner.png" alt="" className="game-banner-bg" />
                      <img
                        src="/assets/timber-logo.png"
                        alt="TIMBER RUSH"
                        className="game-banner-logo"
                      />
                    </div>
                  ) : game.id === 'blocade' ? (
                    <div className="game-banner game-banner-blocade">
                      <span className="game-genre-chip">{game.genre}</span>
                      <div className="blocade-mini-grid" aria-hidden="true">
                        {Array.from({ length: 16 }, (_, idx) => (
                          <div key={idx} className="mini-cell">
                            {idx === 1 && <span className="mini-pawn-coral" />}
                            {idx === 14 && <span className="mini-pawn-mint" />}
                          </div>
                        ))}
                      </div>
                      <div className="blocade-hero-title">BLOCADE</div>
                    </div>
                  ) : (
                    <div className="game-banner game-banner-paradoxe">
                      <span className="game-genre-chip">{game.genre}</span>
                      <div className="paradoxe-mini-grid" aria-hidden="true">
                        <div className="px-mini-cell px-mini-pink">→</div>
                        <div className="px-mini-cell" />
                        <div className="px-mini-cell px-mini-blue">←</div>
                        <div className="px-mini-cell" />
                        <div className="px-mini-cell px-mini-wall" />
                        <div className="px-mini-cell px-mini-gold">↗</div>
                        <div className="px-mini-cell px-mini-mint">↓</div>
                        <div className="px-mini-cell" />
                        <div className="px-mini-cell" />
                      </div>
                      <div className="paradoxe-hero-title">
                        <span className="paradoxe-hero-pink">PASTEL</span>
                        <span className="paradoxe-hero-blue">PARADOX</span>
                      </div>
                    </div>
                  )}

                  <div className="game-body">
                    <h3 className="game-name">{game.title}</h3>
                    <p className="game-desc">{game.tagline}</p>
                    <div className="tag-row">
                      {game.tags.map((t) => (
                        <span key={t} className="tag-chip">
                          {t}
                        </span>
                      ))}
                    </div>
                    <div className="game-footer">
                      <div className="game-stat-mini">
                        {game.id === 'timber-rush' ? (
                          <>
                            Best: <strong>{profile?.timber_best_score ?? 0}</strong> ·{' '}
                            <strong>{profile?.timber_wins ?? 0}W</strong>
                          </>
                        ) : game.id === 'blocade' ? (
                          <>
                            Menang: <strong>{profile?.blocade_wins ?? 0}</strong> · Streak:{' '}
                            <strong>{profile?.blocade_best_streak ?? 0}</strong>
                          </>
                        ) : (
                          <>
                            Level: <strong>{profile?.paradoxe_level ?? 1}</strong> · Bintang:{' '}
                            <strong>{profile?.paradoxe_stars ?? 0}</strong>
                          </>
                        )}
                      </div>
                      {game.id === 'paradoxe' ? (
                        <div className="dual-cta-row">
                          <motion.button
                            whileTap={{ scale: 0.94 }}
                            type="button"
                            className="play-cta play-cta-paradoxe play-cta-compact"
                            onClick={() => launchGame('paradoxe', 'paradox')}
                          >
                            <IconPlay size={11} />
                            <span>8-Arah</span>
                          </motion.button>
                          <motion.button
                            whileTap={{ scale: 0.94 }}
                            type="button"
                            className="play-cta play-cta-mirror play-cta-compact"
                            onClick={() => launchGame('paradoxe', 'mirror')}
                          >
                            <IconPlay size={11} />
                            <span>Cermin</span>
                          </motion.button>
                        </div>
                      ) : (
                        <motion.button
                          whileTap={{ scale: 0.95 }}
                          type="button"
                          className={`play-cta ${
                            game.id === 'timber-rush' ? 'play-cta-timber' : 'play-cta-blocade'
                          }`}
                          onClick={() => launchGame(game.id)}
                        >
                          <IconPlay size={12} />
                          <span>MAIN</span>
                        </motion.button>
                      )}
                    </div>
                  </div>
                </motion.article>
              ))}
            </motion.div>
          )}

          {tab === 'leaderboard' && (
            <motion.div
              key="leaderboard"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              {/* Scalable Horizontal Scrollable Game Chips (ready for 10+ games) */}
              <div className="chip-scroll-row" role="tablist" aria-label="Pilih Papan Peringkat">
                {(
                  [
                    ['global', 'Global XP'],
                    ['timber', 'Timber Rush'],
                    ['blocade', 'Blocade'],
                    ['paradoxe', 'Pastel Paradox'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`filter-chip ${lbBoard === key ? 'active' : ''}`}
                    onClick={(e) => {
                      triggerHaptic('select');
                      setLbBoard(key);
                      centerChipInScroller(e.currentTarget);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Sub-Mode Pill Bar for Multi-Mode Games (Pastel Paradox: 8-Arah & Mode Cermin) */}
              {lbBoard === 'paradoxe' && (
                <div className="sub-mode-bar" role="tablist" aria-label="Mode Pastel Paradox">
                  {(
                    [
                      ['paradox', '8-Arah Klasik'],
                      ['mirror', 'Mode Cermin'],
                    ] as const
                  ).map(([mKey, mLabel]) => (
                    <button
                      key={mKey}
                      type="button"
                      className={`sub-mode-btn ${paradoxeSubBoard === mKey ? 'active' : ''}`}
                      onClick={() => {
                        triggerHaptic('select');
                        setParadoxeSubBoard(mKey);
                      }}
                    >
                      {paradoxeSubBoard === mKey && (
                        <motion.span
                          layoutId="px-sub-seg-bg"
                          className="seg-bg"
                          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                        />
                      )}
                      {mLabel}
                    </button>
                  ))}
                </div>
              )}

              {lbLoading ? (
                <div className="passport-card" style={{ textAlign: 'center', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                  Memuat peringkat...
                </div>
              ) : lbBoard === 'paradoxe' ? (
                paradoxeBoard.length === 0 ? (
                  <div className="passport-card" style={{ textAlign: 'center', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                    {paradoxeSubBoard === 'mirror'
                      ? 'Belum ada rekor Mode Cermin. Jadilah yang pertama!'
                      : 'Belum ada rekor 8-Arah. Jadilah yang pertama!'}
                  </div>
                ) : (
                  <div className="lb-list">
                    {paradoxeBoard.map((row, i) => {
                      const myTgId = profile?.telegram_id ?? boot.user?.telegramId ?? null;
                      const isMe = myTgId !== null && row.telegram_id !== null && row.telegram_id === myTgId;
                      const rankClass = i === 0 ? 'r1' : i === 1 ? 'r2' : i === 2 ? 'r3' : '';
                      return (
                        <div key={row.id} className={`lb-row ${isMe ? 'me' : ''}`}>
                          <div className={`lb-rank-badge ${rankClass}`}>#{i + 1}</div>
                          <AvatarImage src={row.avatar_url} name={row.display_name} size={38} radius={12} />
                          <div className="lb-info">
                            <div className="lb-name">
                              {row.display_name} {isMe ? '(Kamu)' : ''}
                            </div>
                            <div className="lb-sub">
                              {row.stars} Bintang · {row.steps} langkah · {row.xp} XP
                            </div>
                          </div>
                          <div className="lb-metric" style={{ color: paradoxeSubBoard === 'mirror' ? 'var(--coral-deep)' : 'var(--sky-deep)' }}>
                            Lv.{row.level}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : leaderboard.length === 0 ? (
                <div className="passport-card" style={{ textAlign: 'center', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                  Belum ada pemain di papan peringkat. Jadilah yang pertama!
                </div>
              ) : (
                <div className="lb-list">
                  {leaderboard.map((row, i) => {
                    const myTgId = profile?.telegram_id ?? boot.user?.telegramId ?? null;
                    const isMe =
                      (profile !== null && row.id === profile.id) ||
                      (myTgId !== null && row.telegram_id !== null && row.telegram_id === myTgId);
                    const rankClass = i === 0 ? 'r1' : i === 1 ? 'r2' : i === 2 ? 'r3' : '';
                    const lv = arcadeLevelFromXp(row.global_xp);
                    return (
                      <div key={row.id} className={`lb-row ${isMe ? 'me' : ''}`}>
                        <div className={`lb-rank-badge ${rankClass}`}>#{i + 1}</div>
                        <AvatarImage src={row.avatar_url} name={row.display_name} size={38} radius={12} />
                        <div className="lb-info">
                          <div className="lb-name">
                            {row.display_name} {isMe ? '(Kamu)' : ''}
                          </div>
                          <div className="lb-sub">
                            {lbBoard === 'timber'
                              ? `Lv.${lv.level} · ${row.timber_wins}W Duel · ${row.jorji_coins} Coins`
                              : lbBoard === 'blocade'
                                ? `${row.blocade_wins}W/${row.blocade_losses}L · Streak ${row.blocade_best_streak}`
                                : `Lv.${lv.level} · T:${row.timber_best_score} · B:${row.blocade_wins}W · P:Lv.${row.paradoxe_level ?? 1}`}
                          </div>
                        </div>
                        <div className="lb-metric">
                          {lbBoard === 'timber'
                            ? row.timber_best_score
                            : lbBoard === 'blocade'
                              ? `${row.blocade_xp} XP`
                              : `${row.global_xp} XP`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {tab === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              {/* Passport + Nickname Card */}
              <div className="passport-card">
                <div className="passport-top">
                  <AvatarImage src={avatarSrc} name={displayName} size={48} radius={16} />
                  <div className="passport-meta">
                    <div className="passport-name">{displayName}</div>
                    <div className="passport-rank">
                      {boot.user?.username ? `@${boot.user.username} · ` : ''}
                      Lv.{levelInfo.level} {levelInfo.title}
                    </div>
                  </div>
                </div>

                <div className="xp-bar-track">
                  <div className="xp-bar-fill" style={{ width: `${levelInfo.progressPct}%` }} />
                </div>
                <div className="xp-caption">
                  <span>Global XP: {profile?.global_xp ?? 0}</span>
                  <span>Jorji Coins: {profile?.jorji_coins ?? 0}</span>
                </div>

                <div className="name-edit-row">
                  <input
                    type="text"
                    maxLength={24}
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Nama pemain..."
                    className="hub-input"
                  />
                  <button
                    type="button"
                    disabled={savingName || !nameDraft.trim()}
                    onClick={handleSaveNickname}
                    className="hub-btn-primary"
                  >
                    {savingName ? '...' : savedNotice ? 'Tersimpan' : 'Simpan'}
                  </button>
                </div>
              </div>

              {/* Dedicated Kode Referral Card */}
              <div className="referral-card">
                <div className="referral-head">
                  <div className="referral-title-wrap">
                    <div className="ref-icon-box" style={{ width: 38, height: 38, borderRadius: 12 }}>
                      <IconGift size={18} />
                    </div>
                    <div>
                      <div className="section-title" style={{ fontSize: 15 }}>Kode Referral</div>
                      <div className="brand-sub">Undang teman: +150 Coins · Teman: +100 Coins</div>
                    </div>
                  </div>
                  <span className="referral-badge">+150 Coins</span>
                </div>

                <div className="referral-code-box">
                  <div>
                    <div className="mini-stat-label">Kode Unikmu</div>
                    <div className="referral-code-value">
                      {myRefCode || (profileLoading ? 'MEMUAT...' : boot.user?.telegramId ? 'COBA LAGI' : 'TG-ONLY')}
                    </div>
                  </div>
                  <div className="referral-code-actions">
                    {!myRefCode && profileError && boot.user?.telegramId ? (
                      <button
                        type="button"
                        className="ref-small-btn ref-small-btn-accent"
                        onClick={() => void refreshProfile()}
                      >
                        <span>Muat Ulang</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="ref-small-btn"
                          onClick={() => void handleCopyReferralCode()}
                        >
                          {copiedCode ? <IconCheck size={14} /> : <IconCopy size={14} />}
                          <span>{copiedCode ? 'Disalin' : 'Salin'}</span>
                        </button>
                        <button
                          type="button"
                          className="ref-small-btn ref-small-btn-accent"
                          onClick={() => shareHubInvite(myRefCode)}
                        >
                          <IconShare size={13} />
                          <span>Bagikan</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="ref-reward-row">
                  <div className="ref-stat-pill">
                    <span>Teman Bergabung</span>
                    <strong>{profile?.referral_count ?? 0} Orang</strong>
                  </div>
                  <div className="ref-stat-pill">
                    <span>Bonus Terkumpul</span>
                    <strong>+{profile?.referral_coins_earned ?? 0} Coins</strong>
                  </div>
                </div>

                <div className="ref-divider" />

                {profile?.referred_by_id ? (
                  <div className="ref-claimed-pill">
                    <IconCheck size={16} />
                    <span>
                      Terhubung lewat undangan <strong>{profile.referred_by_name || 'Teman'}</strong> (+100 Coins diklaim)
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="ref-claim-label">Punya kode referral teman? Klaim +100 Jorji Coins</div>
                    <div className="name-edit-row">
                      <input
                        type="text"
                        maxLength={12}
                        value={refInput}
                        onChange={(e) => setRefInput(e.target.value.toUpperCase())}
                        placeholder="CONTOH: JG7K4P"
                        className="hub-input hub-input-code"
                      />
                      <button
                        type="button"
                        disabled={claimingRef || refInput.trim().length < 4}
                        onClick={() => void handleClaimReferral()}
                        className="hub-btn-primary"
                      >
                        {claimingRef ? '...' : 'Klaim'}
                      </button>
                    </div>
                  </>
                )}

                {refFeedback && (
                  <div className={`ref-feedback ${refFeedback.kind}`}>{refFeedback.text}</div>
                )}
              </div>

              <div className="section-head">
                <h2 className="section-title">Rekor Lintas Game</h2>
              </div>

              <div className="per-game-grid">
                <div className="per-game-card">
                  <div className="per-game-title">
                    <span className="per-game-dot" style={{ background: '#22a055' }} />
                    <span>TIMBER RUSH</span>
                  </div>
                  <div className="per-game-stat">
                    <span>Best Score</span>
                    <strong>{profile?.timber_best_score ?? 0}</strong>
                  </div>
                  <div className="per-game-stat">
                    <span>Timber XP</span>
                    <strong>{profile?.timber_xp ?? 0}</strong>
                  </div>
                  <div className="per-game-stat">
                    <span>Duel 1v1</span>
                    <strong>
                      {profile?.timber_wins ?? 0}W / {profile?.timber_losses ?? 0}L
                    </strong>
                  </div>
                </div>

                <div className="per-game-card">
                  <div className="per-game-title">
                    <span className="per-game-dot" style={{ background: '#54b894' }} />
                    <span>BLOCADE</span>
                  </div>
                  <div className="per-game-stat">
                    <span>Blocade XP</span>
                    <strong>{profile?.blocade_xp ?? 0}</strong>
                  </div>
                  <div className="per-game-stat">
                    <span>Win / Loss</span>
                    <strong>
                      {profile?.blocade_wins ?? 0}W / {profile?.blocade_losses ?? 0}L
                    </strong>
                  </div>
                  <div className="per-game-stat">
                    <span>Best Streak</span>
                    <strong>{profile?.blocade_best_streak ?? 0}</strong>
                  </div>
                </div>

                <div className="per-game-card per-game-card-wide">
                  <div className="per-game-title">
                    <span className="per-game-dot" style={{ background: '#6298ee' }} />
                    <span>PASTEL PARADOX</span>
                  </div>
                  <div className="per-game-stat">
                    <span>Level Tertinggi</span>
                    <strong>Lv.{profile?.paradoxe_level ?? 1}</strong>
                  </div>
                  <div className="per-game-stat">
                    <span>Total Bintang</span>
                    <strong>{profile?.paradoxe_stars ?? 0} Bintang</strong>
                  </div>
                  <div className="per-game-stat">
                    <span>Paradox XP</span>
                    <strong>{profile?.paradoxe_xp ?? 0}</strong>
                  </div>
                </div>
              </div>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                className="hub-btn-share"
                onClick={() => void handleCopyReferralLink()}
              >
                <IconShare size={16} />
                <span>Salin Link Undangan @JorjiGameBot</span>
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Floating Frosted Bottom Navigation Dock */}
      <div className="hub-dock-wrap">
        <nav className="hub-dock" aria-label="Navigasi Hub">
          {(
            [
              ['arcade', 'Arcade', IconGamepad],
              ['leaderboard', 'Peringkat', IconTrophy],
              ['profile', 'Profil', IconUser],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              className={`dock-btn ${tab === key ? 'active' : ''}`}
              onClick={() => {
                triggerHaptic('select');
                setTab(key);
              }}
            >
              {tab === key && (
                <motion.span
                  layoutId="dock-pill"
                  className="dock-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                />
              )}
              <Icon size={16} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
