const HUB_URL = (process.env.JORJI_HUB_URL || 'https://jorji-game.vercel.app').replace(/\/$/, '');
const BOT_USERNAME = (process.env.VITE_TELEGRAM_BOT_USERNAME || 'JorjiGameBot').replace(/^@/, '').trim();
const APP_SHORT_NAME = (process.env.VITE_TELEGRAM_APP_SHORT_NAME || '').trim();

const BANNER_TIMBER = `${HUB_URL}/assets/card-timber.jpg`;
const BANNER_BLOCADE = `${HUB_URL}/assets/card-blocade.jpg`;
const BANNER_PARADOXE = `${HUB_URL}/assets/card-paradoxe.jpg`;
const BANNER_HUB = `${HUB_URL}/assets/card-hub.jpg`;

interface TelegramUpdate {
  message?: {
    chat?: { id: number };
    from?: { first_name?: string; username?: string };
    text?: string;
  };
  inline_query?: {
    id: string;
    from?: { id: number; first_name?: string; username?: string };
    query: string;
  };
}


function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function extractRoomCode(raw: string): string | null {
  const cleaned = raw.trim().replace(/^(timber|blocade|room)[_-]/i, '').toUpperCase();
  return /^[A-Z0-9]{4,8}$/.test(cleaned) ? cleaned : null;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function telegramApi(
  botToken: string,
  method: string,
  body?: unknown,
): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : '{}',
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || !data.ok) {
    console.error(`[telegramApi] ${method} failed (${res.status}):`, JSON.stringify(data));
    return { ok: false, data };
  }
  return { ok: true, data };
}

/**
 * Checks if BotFather Main Mini App is enabled (`has_main_web_app` or `/newapp` short name).
 */
async function hasDirectMiniApp(botToken: string): Promise<boolean> {
  if (APP_SHORT_NAME) return true;
  const res = await telegramApi(botToken, 'getMe');
  const result = res.data.result as { has_main_web_app?: boolean } | undefined;
  return Boolean(result?.has_main_web_app);
}

/**
 * Always emits Direct Link Mini App URL (`?startapp=`) so inline buttons open
 * the Mini App straight inside any chat (`◻` icon) once Main Mini App or `/newapp`
 * is enabled in BotFather, avoiding bot-PM `?start=` fallback.
 */
function buildMiniAppUrl(payload: string): string {
  if (APP_SHORT_NAME) {
    return `https://t.me/${BOT_USERNAME}/${APP_SHORT_NAME}?startapp=${payload}`;
  }
  return `https://t.me/${BOT_USERNAME}?startapp=${payload}`;
}

async function handleInlineQuery(
  botToken: string,
  inlineQuery: NonNullable<TelegramUpdate['inline_query']>,
): Promise<void> {
  const rawQuery = (inlineQuery.query || '').trim();
  const q = rawQuery.toLowerCase();
  const customCode = rawQuery ? extractRoomCode(rawQuery) : null;
  const timberCode = customCode ?? generateRoomCode();
  const blocadeCode = customCode ?? generateRoomCode();

  const cards = [
    {
      keywords: ['timber', 'lumber', 'pohon', 'kayu', 'chainsaw', 'duel', '1v1', 'main', 'play'],
      result: {
        type: 'photo',
        id: `timber-${timberCode}-${Date.now()}`,
        photo_url: BANNER_TIMBER,
        thumbnail_url: BANNER_TIMBER,
        photo_width: 960,
        photo_height: 640,
        title: 'Timber Rush',
        description: customCode ? `Duel Room ${timberCode}` : 'Solo & Duel 1v1',
        caption: customCode
          ? `Duel Timber Rush · Room ${timberCode}`
          : 'Kalahkan aku di Timber Rush',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '🕹 Main', url: buildMiniAppUrl('timber') },
              { text: '⚔️ Duel 1v1', url: buildMiniAppUrl(`timber_${timberCode}`) },
            ],
          ],
        },
      },
    },
    {
      keywords: ['blocade', 'maze', 'tembok', 'quoridor', 'duel', '1v1', 'main', 'play'],
      result: {
        type: 'photo',
        id: `blocade-${blocadeCode}-${Date.now()}`,
        photo_url: BANNER_BLOCADE,
        thumbnail_url: BANNER_BLOCADE,
        photo_width: 960,
        photo_height: 640,
        title: 'Blocade',
        description: customCode ? `Duel Room ${blocadeCode}` : '9×9 Tactical Maze Duel',
        caption: customCode
          ? `Duel Blocade · Room ${blocadeCode}`
          : 'Kalahkan aku di Blocade',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '🕹 Main', url: buildMiniAppUrl('blocade') },
              { text: '⚔️ Duel 1v1', url: buildMiniAppUrl(`blocade_${blocadeCode}`) },
            ],
          ],
        },
      },
    },
    {
      keywords: ['paradoxe', 'paradox', 'pastel', 'puzzle', 'otak', 'logic', 'queen', 'main', 'play'],
      result: {
        type: 'photo',
        id: `paradoxe-${Date.now()}`,
        photo_url: BANNER_PARADOXE,
        thumbnail_url: BANNER_PARADOXE,
        photo_width: 960,
        photo_height: 640,
        title: 'Pastel Paradox',
        description: '8-Dir Logic Puzzle · Adu Otak 5×5',
        caption: 'Sanggup tembus level berapa di Pastel Paradox?',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '🧩 Main', url: buildMiniAppUrl('paradoxe') },
              { text: '🏆 Ranking', url: buildMiniAppUrl('leaderboard') },
            ],
          ],
        },
      },
    },
    {
      keywords: ['hub', 'arcade', 'jorji', 'rank', 'leaderboard', 'all', 'game'],
      result: {
        type: 'photo',
        id: `hub-${Date.now()}`,
        photo_url: BANNER_HUB,
        thumbnail_url: BANNER_HUB,
        photo_width: 960,
        photo_height: 640,
        title: 'JorjiGame Hub',
        description: 'Semua game & ranking global',
        caption: 'Main bareng di JorjiGame',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '🎮 Buka Hub', url: buildMiniAppUrl('hub') },
              { text: '🏆 Ranking', url: buildMiniAppUrl('leaderboard') },
            ],
          ],
        },
      },
    },
  ];

  const matched = q
    ? cards.filter((c) => customCode !== null || c.keywords.some((k) => k.includes(q) || q.includes(k)))
    : cards;
  const results = (matched.length > 0 ? matched : cards).map((c) => c.result);

  const attempt = await telegramApi(botToken, 'answerInlineQuery', {
    inline_query_id: inlineQuery.id,
    results,
    cache_time: 1,
    is_personal: true,
    button: {
      text: '🎮 Buka JorjiGame',
      web_app: { url: HUB_URL },
    },
  });

  if (!attempt.ok) {
    await telegramApi(botToken, 'answerInlineQuery', {
      inline_query_id: inlineQuery.id,
      results,
      cache_time: 1,
      is_personal: true,
    });
  }
}

export async function GET(): Promise<Response> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const directReady = botToken ? await hasDirectMiniApp(botToken) : false;
  return new Response(
    JSON.stringify({
      ok: true,
      bot: BOT_USERNAME,
      hub: 'JorjiGame',
      games: ['timber-rush', 'blocade', 'paradoxe'],
      inlineReady: true,
      directMiniAppReady: directReady,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    },
  );
}

export async function POST(request: Request): Promise<Response> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;

  if (!botToken) {
    return new Response(JSON.stringify({ ok: false, error: 'Bot token not configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (expectedSecret) {
    const receivedSecret = request.headers.get('x-telegram-bot-api-secret-token');
    if (receivedSecret !== expectedSecret) {
      return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  try {
    const update = (await request.json()) as TelegramUpdate;

    if (update.inline_query) {
      await handleInlineQuery(botToken, update.inline_query);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }

    const msg = update.message;
    const chatId = msg?.chat?.id;
    const text = (msg?.text || '').trim();
    if (!chatId || !text) {
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }

    const firstName = escapeHtml(msg?.from?.first_name || 'Player');
    const parts = text.split(/\s+/);
    const cmd = parts[0].toLowerCase().split('@')[0];
    const arg = (parts[1] || '').trim();
    const argLower = arg.toLowerCase();

    if (cmd === '/start') {
      if (argLower.startsWith('ref_')) {
        const refCode = arg.slice(4).toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (/^[A-Z0-9]{4,12}$/.test(refCode)) {
          await telegramApi(botToken, 'sendMessage', {
            chat_id: chatId,
            text: `Kamu diundang ke <b>JorjiGame</b> dengan kode referral <code>${refCode}</code>! Buka sekarang untuk klaim <b>+100 Jorji Coins</b>.`,
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [{ text: 'Klaim +100 Jorji Coins', web_app: { url: `${HUB_URL}/?ref=${refCode}&tab=profile` } }],
              ],
            },
          });
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
      }

      if (argLower.startsWith('timber_')) {
        const code = extractRoomCode(arg);
        if (code) {
          await telegramApi(botToken, 'sendMessage', {
            chat_id: chatId,
            text: `<b>Duel Timber Rush</b> · Room <code>${code}</code>`,
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [{ text: '🕹 Main Sekarang', web_app: { url: `${HUB_URL}/?game=timber-rush&room=${code}` } }],
              ],
            },
          });
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
      }

      if (argLower.startsWith('blocade_') || argLower.startsWith('room_')) {
        const code = extractRoomCode(arg);
        if (code) {
          await telegramApi(botToken, 'sendMessage', {
            chat_id: chatId,
            text: `<b>Duel Blocade</b> · Room <code>${code}</code>`,
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [{ text: '🕹 Main Sekarang', web_app: { url: `${HUB_URL}/?game=blocade&room=${code}` } }],
              ],
            },
          });
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
      }

      if (argLower === 'timber') {
        await telegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: '<b>Timber Rush</b> siap dimainkan.',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [{ text: '🕹 Main Timber Rush', web_app: { url: `${HUB_URL}/?game=timber-rush` } }],
            ],
          },
        });
      } else if (argLower === 'blocade') {
        await telegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: '<b>Blocade</b> siap dimainkan.',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [{ text: '🕹 Main Blocade', web_app: { url: `${HUB_URL}/?game=blocade` } }],
            ],
          },
        });
      } else if (argLower === 'paradoxe' || argLower === 'paradox') {
        await telegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: '<b>Pastel Paradox</b> siap dimainkan.',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [{ text: '🧩 Main Pastel Paradox', web_app: { url: `${HUB_URL}/?game=paradoxe` } }],
            ],
          },
        });
      } else if (argLower === 'leaderboard') {
        await telegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: '<b>JorjiGame Ranking</b>',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [{ text: '🏆 Lihat Ranking', web_app: { url: `${HUB_URL}/?tab=leaderboard` } }],
            ],
          },
        });
      } else {
        await telegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: `Halo <b>${firstName}</b>! Pilih game di <b>JorjiGame</b> atau ketik <code>@${BOT_USERNAME}</code> di chat mana pun.`,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [{ text: '🎮 Buka JorjiGame', web_app: { url: HUB_URL } }],
              [
                { text: '🪓 Timber Rush', web_app: { url: `${HUB_URL}/?game=timber-rush` } },
                { text: '⚔️ Blocade', web_app: { url: `${HUB_URL}/?game=blocade` } },
              ],
              [{ text: '🧩 Pastel Paradox', web_app: { url: `${HUB_URL}/?game=paradoxe` } }],
              [{ text: '🚀 Bagikan ke Chat', switch_inline_query: '' }],
            ],
          },
        });
      }
    } else if (cmd === '/play') {
      await telegramApi(botToken, 'sendMessage', {
        chat_id: chatId,
        text: '<b>JorjiGame Arcade</b>',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [{ text: '🎮 Buka Hub', web_app: { url: HUB_URL } }],
            [
              { text: '🪓 Timber Rush', web_app: { url: `${HUB_URL}/?game=timber-rush` } },
              { text: '⚔️ Blocade', web_app: { url: `${HUB_URL}/?game=blocade` } },
            ],
            [{ text: '🧩 Pastel Paradox', web_app: { url: `${HUB_URL}/?game=paradoxe` } }],
          ],
        },
      });
    } else if (cmd === '/timber') {
      await telegramApi(botToken, 'sendMessage', {
        chat_id: chatId,
        text: '<b>Timber Rush</b>',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '🕹 Main', web_app: { url: `${HUB_URL}/?game=timber-rush` } },
              { text: '⚔️ Tantang', switch_inline_query: 'timber' },
            ],
          ],
        },
      });
    } else if (cmd === '/blocade') {
      await telegramApi(botToken, 'sendMessage', {
        chat_id: chatId,
        text: '<b>Blocade</b>',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '🕹 Main', web_app: { url: `${HUB_URL}/?game=blocade` } },
              { text: '⚔️ Tantang', switch_inline_query: 'blocade' },
            ],
          ],
        },
      });
    } else if (cmd === '/paradoxe' || cmd === '/paradox') {
      await telegramApi(botToken, 'sendMessage', {
        chat_id: chatId,
        text: '<b>Pastel Paradox</b>',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '🧩 Main', web_app: { url: `${HUB_URL}/?game=paradoxe` } },
              { text: '🚀 Tantang', switch_inline_query: 'paradoxe' },
            ],
          ],
        },
      });
    } else if (cmd === '/leaderboard') {
      await telegramApi(botToken, 'sendMessage', {
        chat_id: chatId,
        text: '<b>Global Ranking</b>',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [{ text: '🏆 Buka Ranking', web_app: { url: `${HUB_URL}/?tab=leaderboard` } }],
          ],
        },
      });
    }
  } catch {
    // Always return 200 to Telegram
  }

  return new Response(JSON.stringify({ ok: true }), { status: 200 });
}
