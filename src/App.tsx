import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildEmbeddedGameUrl,
  getHubGame,
  HUB_GAMES,
  type HubGameId,
  type HubGameMeta,
} from './lib/games.ts';
import {
  arcadeLevelFromXp,
  fetchHubLeaderboard,
  isSupabaseConfigured,
  syncJorjiProfile,
  type JorjiProfileRow,
} from './lib/supabase.ts';
import {
  bindTelegramBackButton,
  initHubTelegram,
  shareHubInvite,
  triggerHaptic,
} from './lib/telegram.ts';

const NAME_STORAGE_KEY = 'jorji_hub_display_name_v1';

export function App() {
  const boot = useMemo(() => initHubTelegram(), []);

  const [tab, setTab] = useState<'arcade' | 'leaderboard' | 'profile'>(boot.initialTab);
  const [lbBoard, setLbBoard] = useState<'global' | 'timber' | 'blocade'>('global');
  const [displayName, setDisplayName] = useState(
    boot.user?.displayName || localStorage.getItem(NAME_STORAGE_KEY) || 'Player',
  );
  const [nameDraft, setNameDraft] = useState(displayName);
  const [savingName, setSavingName] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [profile, setProfile] = useState<JorjiProfileRow | null>(null);
  const [leaderboard, setLeaderboard] = useState<JorjiProfileRow[]>([]);
  const [lbLoading, setLbLoading] = useState(false);

  const [activeGame, setActiveGame] = useState<{
    game: HubGameMeta;
    roomCode: string | null;
  } | null>(() => {
    const initial = getHubGame(boot.initialGame);
    return initial ? { game: initial, roomCode: boot.initialRoomCode } : null;
  });

  const refreshProfile = useCallback(
    async (customName?: string) => {
      if (!isSupabaseConfigured) return;
      const nameToUse = (customName ?? displayName).trim() || 'Player';
      const synced = await syncJorjiProfile({
        displayName: nameToUse,
        telegramId: boot.user?.telegramId ?? null,
        username: boot.user?.username ?? null,
        avatarUrl: boot.user?.avatarUrl ?? null,
      });
      if (synced) {
        setProfile(synced);
        setDisplayName(synced.display_name);
        setNameDraft(synced.display_name);
        try {
          localStorage.setItem(NAME_STORAGE_KEY, synced.display_name);
        } catch {
          // Ignore
        }
      }
    },
    [boot.user, displayName],
  );

  useEffect(() => {
    void refreshProfile();
  }, []);

  useEffect(() => {
    if (tab !== 'leaderboard' || !isSupabaseConfigured) return;
    let mounted = true;
    setLbLoading(true);
    fetchHubLeaderboard(lbBoard, 25)
      .then((rows) => {
        if (mounted) setLeaderboard(rows);
      })
      .finally(() => {
        if (mounted) setLbLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [tab, lbBoard]);

  const closeGame = useCallback(() => {
    triggerHaptic('light');
    setActiveGame(null);
    void refreshProfile();
  }, [refreshProfile]);

  // Native Telegram BackButton returns seamlessly from embedded game to JorjiGame Hub!
  useEffect(() => {
    return bindTelegramBackButton(Boolean(activeGame), closeGame);
  }, [activeGame, closeGame]);

  // Listen for postMessage updates from embedded games (Timber Rush / Blocade)
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const payload = ev.data as { type?: string } | null;
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'jorji:profile-updated') {
        void refreshProfile();
      } else if (payload.type === 'jorji:exit-hub') {
        closeGame();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [refreshProfile, closeGame]);

  const launchGame = (gameId: HubGameId) => {
    const meta = getHubGame(gameId);
    if (!meta) return;
    triggerHaptic('medium');
    setActiveGame({ game: meta, roomCode: null });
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

  const levelInfo = arcadeLevelFromXp(profile?.global_xp ?? 0);
  const avatarSrc = boot.user?.avatarUrl || profile?.avatar_url || '/george-avatar.jpg';

  const embeddedUrl = useMemo(() => {
    if (!activeGame) return null;
    return buildEmbeddedGameUrl({
      game: activeGame.game,
      roomCode: activeGame.roomCode,
      identity: {
        displayName,
        telegramId: boot.user?.telegramId ?? profile?.telegram_id ?? null,
        username: boot.user?.username ?? profile?.username ?? null,
        avatarUrl: boot.user?.avatarUrl ?? profile?.avatar_url ?? null,
      },
    });
  }, [activeGame, displayName, boot.user, profile]);

  return (
    <div className="hub-shell">
      <div className="ambient-orb orb-1" />
      <div className="ambient-orb orb-2" />

      {/* Hub Header */}
      <header className="hub-header">
        <div className="brand-row">
          <img src="/george-avatar.jpg" alt="JorjiGame" className="brand-avatar" />
          <div>
            <h1 className="brand-title">JorjiGame</h1>
            <div className="brand-sub">
              {boot.isTelegram ? '@JorjiGameBot · Mini Arcade' : 'Unified Mini Arcade Hub'}
            </div>
          </div>
        </div>
        <div className="wallet-pill" title="Jorji Coins dipakai di semua game">
          <span className="coin-badge-dot" />
          <span>{profile?.jorji_coins ?? 0}</span>
        </div>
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
                  <img
                    src={avatarSrc}
                    alt={displayName}
                    className="user-avatar-circle"
                    onError={(e) => {
                      e.currentTarget.src = '/george-avatar.jpg';
                    }}
                  />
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
                  <span>Total Arcade XP: {profile?.global_xp ?? 0}</span>
                  <span>
                    {levelInfo.currentInLevel} / {levelInfo.neededForNext} XP
                  </span>
                </div>
              </div>

              <div className="section-head">
                <h2 className="section-title">Pilih Game</h2>
                <span className="section-badge">2 Game Live</span>
              </div>

              {HUB_GAMES.map((game) => (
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
                  ) : (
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
                  )}

                  <div className="game-body">
                    <div className="game-title-row">
                      <h3 className="game-name">{game.title}</h3>
                    </div>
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
                        ) : (
                          <>
                            Menang: <strong>{profile?.blocade_wins ?? 0}</strong> · Streak:{' '}
                            <strong>{profile?.blocade_best_streak ?? 0}</strong>
                          </>
                        )}
                      </div>
                      <motion.button
                        whileTap={{ scale: 0.95 }}
                        type="button"
                        className={`play-cta ${game.id === 'timber-rush' ? 'play-cta-timber' : 'play-cta-blocade'}`}
                        onClick={() => launchGame(game.id)}
                      >
                        MAIN ▶
                      </motion.button>
                    </div>
                  </div>
                </motion.article>
              ))}

              <div className="section-head">
                <h2 className="section-title">Segera Hadir di Hub</h2>
              </div>
              <div className="soon-row">
                <div className="soon-card">
                  <div className="soon-title">🧱 Bloxorz</div>
                  <div className="soon-sub">3D Block Puzzle · Coming Soon</div>
                </div>
                <div className="soon-card">
                  <div className="soon-title">🧩 Match-3 Blitz</div>
                  <div className="soon-sub">Onet &amp; Triple Match · Coming Soon</div>
                </div>
              </div>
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
              <div className="segmented-bar">
                {(
                  [
                    ['global', '🏆 Global XP'],
                    ['timber', '🪓 Timber'],
                    ['blocade', '⚔️ Blocade'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`seg-btn ${lbBoard === key ? 'active' : ''}`}
                    onClick={() => {
                      triggerHaptic('select');
                      setLbBoard(key);
                    }}
                  >
                    {lbBoard === key && (
                      <motion.span
                        layoutId="lb-seg-bg"
                        className="seg-bg"
                        transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      />
                    )}
                    {label}
                  </button>
                ))}
              </div>

              {lbLoading ? (
                <div className="passport-card" style={{ textAlign: 'center', fontWeight: 700 }}>
                  Memuat peringkat...
                </div>
              ) : leaderboard.length === 0 ? (
                <div className="passport-card" style={{ textAlign: 'center', fontWeight: 700 }}>
                  Belum ada pemain di papan peringkat. Jadilah yang pertama!
                </div>
              ) : (
                <div className="lb-list">
                  {leaderboard.map((row, i) => {
                    const isMe = profile !== null && row.id === profile.id;
                    const rankClass = i === 0 ? 'r1' : i === 1 ? 'r2' : i === 2 ? 'r3' : '';
                    const lv = arcadeLevelFromXp(row.global_xp);
                    return (
                      <div key={row.id} className={`lb-row ${isMe ? 'me' : ''}`}>
                        <div className={`lb-rank-badge ${rankClass}`}>#{i + 1}</div>
                        <img
                          src={row.avatar_url || '/george-avatar.jpg'}
                          alt={row.display_name}
                          className="user-avatar-circle"
                          style={{ width: 38, height: 38, borderRadius: 12 }}
                          onError={(e) => {
                            e.currentTarget.src = '/george-avatar.jpg';
                          }}
                        />
                        <div className="lb-info">
                          <div className="lb-name">
                            {row.display_name} {isMe ? '(Kamu)' : ''}
                          </div>
                          <div className="lb-sub">
                            {lbBoard === 'timber'
                              ? `Lv.${lv.level} · ${row.timber_wins}W Duel · ${row.jorji_coins} Coins`
                              : lbBoard === 'blocade'
                                ? `${row.blocade_wins}W/${row.blocade_losses}L · Best Streak ${row.blocade_best_streak}`
                                : `Lv.${lv.level} ${lv.title} · Timber ${row.timber_best_score} · Blocade ${row.blocade_wins}W`}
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
              <div className="passport-card">
                <div className="passport-top">
                  <img
                    src={avatarSrc}
                    alt={displayName}
                    className="user-avatar-circle"
                    onError={(e) => {
                      e.currentTarget.src = '/george-avatar.jpg';
                    }}
                  />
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
                    {savingName ? '...' : savedNotice ? 'Tersimpan!' : 'Simpan'}
                  </button>
                </div>
              </div>

              <div className="section-head">
                <h2 className="section-title">Rekor Lintas Game</h2>
              </div>

              <div className="per-game-grid">
                <div className="per-game-card">
                  <div className="per-game-title">🪓 TIMBER RUSH</div>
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
                  <div className="per-game-title">⚔️ BLOCADE</div>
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
              </div>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                className="hub-btn-share"
                onClick={() => shareHubInvite()}
              >
                🚀 Ajak Teman Main di @JorjiGameBot
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom Navigation Dock */}
      <nav className="hub-dock" aria-label="Navigasi Hub">
        {(
          [
            ['arcade', '🎮 Arcade'],
            ['leaderboard', '🏆 Rank'],
            ['profile', '👤 Profil'],
          ] as const
        ).map(([key, label]) => (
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
            {label}
          </button>
        ))}
      </nav>

      {/* Seamless Full-Screen Embedded Game Overlay */}
      <AnimatePresence>
        {activeGame && embeddedUrl && (
          <motion.div
            className="game-frame-overlay"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.2 }}
          >
            {!boot.isTelegram && (
              <button
                type="button"
                className="floating-hub-back"
                onClick={closeGame}
              >
                ◀ JorjiGame Hub
              </button>
            )}
            <iframe
              src={embeddedUrl}
              title={activeGame.game.title}
              className="game-iframe"
              allow="autoplay; clipboard-write"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
