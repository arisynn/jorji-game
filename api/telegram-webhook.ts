const HUB_URL = (process.env.JORJI_HUB_URL || 'https://jorji-game.vercel.app').replace(/\/$/, '');
const BOT_USERNAME = (process.env.VITE_TELEGRAM_BOT_USERNAME || 'JorjiGameBot').replace(/^@/, '').trim();
const APP_SHORT_NAME = (process.env.VITE_TELEGRAM_APP_SHORT_NAME || '').trim();
const HUB_THUMB = `${HUB_URL}/george-avatar.jpg`;
const TIMBER_THUMB = `${HUB_URL}/assets/timber-avatar.png`;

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

function buildBotLaunchUrl(payload: string): string {
  if (APP_SHORT_NAME) {
    return `https://t.me/${BOT_USERNAME}/${APP_SHORT_NAME}?startapp=${payload}`;
  }
  return `https://t.me/${BOT_USERNAME}?start=${payload}`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function telegramApi(
  botToken: string,
  method: string,
  body: unknown,
): Promise<{ ok: boolean; data: unknown }> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !(data as { ok?: boolean }).ok) {
    console.error(`[telegramApi] ${method} failed (${res.status}):`, JSON.stringify(data));
    return { ok: false, data };
  }
  return { ok: true, data };
}

async function handleInlineQuery(
  botToken: string,
  inlineQuery: NonNullable<TelegramUpdate['inline_query']>,
): Promise<void> {
  const rawQuery = (inlineQuery.query || '').trim();
  const q = rawQuery.toLowerCase();
  const senderName = escapeHtml((inlineQuery.from?.first_name || 'Player').slice(0, 24));
  const customCode = rawQuery ? extractRoomCode(rawQuery) : null;
  const timberCode = customCode ?? generateRoomCode();
  const blocadeCode = customCode ?? generateRoomCode();

  const allCards = [
    {
      keywords: ['timber', 'lumber', 'pohon', 'kayu', 'chainsaw', 'duel', '1v1', 'play', 'main'],
      result: {
        type: 'article',
        id: `timber-duel-${timberCode}-${Date.now()}`,
        title: `🪓 Tantang Duel 1v1 TIMBER RUSH (Room ${timberCode})`,
        description:
          'Adu cepat tebang pohon 1v1 dengan ranting & batang identik! Kumpulkan XP & Jorji Coins.',
        thumbnail_url: TIMBER_THUMB,
        thumbnail_width: 256,
        thumbnail_height: 256,
        input_message_content: {
          message_text:
            `🪓 <b>${senderName} menantang duel TIMBER RUSH!</b>\n\n` +
            `🌲 Retro 16-Bit Pixel Lumberjack · Pohon & ranting identik!\n` +
            `🔑 Room: <code>${timberCode}</code>\n` +
            `⚡ Tap tombol di bawah untuk langsung masuk arena <b>3-2-1 CHOP!</b>`,
          parse_mode: 'HTML',
        },
        reply_markup: {
          inline_keyboard: [
            [{ text: `🪓 Terima Duel (Room ${timberCode})`, url: buildBotLaunchUrl(`timber_${timberCode}`) }],
            [{ text: '🌐 Buka Cepat di Browser', url: `${HUB_URL}/?game=timber-rush&room=${timberCode}` }],
          ],
        },
      },
    },
    {
      keywords: ['blocade', 'maze', 'tembok', 'quoridor', 'duel', '1v1', 'play', 'main'],
      result: {
        type: 'article',
        id: `blocade-duel-${blocadeCode}-${Date.now()}`,
        title: `⚔️ Tantang Duel 1v1 BLOCADE (Room ${blocadeCode})`,
        description:
          'Papan 9×9 Cozy Tactical Maze Duel — pasang tembok & kunci jalur lawan untuk +120 XP!',
        thumbnail_url: HUB_THUMB,
        thumbnail_width: 512,
        thumbnail_height: 512,
        input_message_content: {
          message_text:
            `⚔️ <b>${senderName} menantang duel BLOCADE!</b>\n\n` +
            `🎯 Papan 9×9 Cozy Pastel Maze Duel\n` +
            `🔑 Room: <code>${blocadeCode}</code>\n` +
            `⏱️ Tap tombol di bawah untuk langsung masuk arena (<b>3-2-1 PLAY!</b>)!`,
          parse_mode: 'HTML',
        },
        reply_markup: {
          inline_keyboard: [
            [{ text: `⚔️ Terima Duel (Room ${blocadeCode})`, url: buildBotLaunchUrl(`blocade_${blocadeCode}`) }],
            [{ text: '🌐 Buka Cepat di Browser', url: `${HUB_URL}/?game=blocade&room=${blocadeCode}` }],
          ],
        },
      },
    },
    {
      keywords: ['hub', 'arcade', 'game', 'jorji', 'menu', 'play', 'main', 'all'],
      result: {
        type: 'article',
        id: `hub-${Date.now()}`,
        title: '🎮 Buka JorjiGame Arcade Hub (Semua Game)',
        description:
          'Mainkan TIMBER RUSH, BLOCADE & lainnya dalam 1 akun Telegram, 1 dompet Jorji Coins & XP global!',
        thumbnail_url: HUB_THUMB,
        thumbnail_width: 512,
        thumbnail_height: 512,
        input_message_content: {
          message_text:
            `🎮 <b>JorjiGame — Telegram Mini Arcade Hub</b>\n\n` +
            `🪓 <b>TIMBER RUSH</b> — Tebang pohon cepat, Chainsaw Fever & skin dunia\n` +
            `⚔️ <b>BLOCADE</b> — Duel labirin taktis 9×9 lawan teman & AI\n` +
            `🏆 1 Akun Telegram · 1 Dompet <b>Jorji Coins</b> · <b>Global Arcade XP</b>!`,
          parse_mode: 'HTML',
        },
        reply_markup: {
          inline_keyboard: [[{ text: '🎮 Buka JorjiGame Hub', url: buildBotLaunchUrl('hub') }]],
        },
      },
    },
    {
      keywords: ['leaderboard', 'rank', 'top', 'xp', 'juara', 'skor'],
      result: {
        type: 'article',
        id: `leaderboard-${Date.now()}`,
        title: '🏆 Global Arcade Leaderboard — JorjiGame',
        description: 'Cek peringkat pemain #1 di seluruh game JorjiGame (Total XP, Timber Rush & Blocade)!',
        thumbnail_url: HUB_THUMB,
        thumbnail_width: 512,
        thumbnail_height: 512,
        input_message_content: {
          message_text:
            `🏆 <b>JorjiGame Global Arcade Leaderboard</b>\n\n` +
            `Siapa raja arcade nomor #1 hari ini? Cek peringkat Total XP lintas semua game!`,
          parse_mode: 'HTML',
        },
        reply_markup: {
          inline_keyboard: [[{ text: '🏆 Lihat Peringkat Global', url: buildBotLaunchUrl('leaderboard') }]],
        },
      },
    },
  ];

  const matched = q
    ? allCards.filter((c) => customCode !== null || c.keywords.some((k) => k.includes(q) || q.includes(k)))
    : allCards;
  const results = (matched.length > 0 ? matched : allCards).map((c) => c.result);

  const firstAttempt = await telegramApi(botToken, 'answerInlineQuery', {
    inline_query_id: inlineQuery.id,
    results,
    cache_time: 1,
    is_personal: true,
    button: {
      text: '🎮 Buka JorjiGame Arcade Hub',
      start_parameter: 'hub',
    },
  });

  if (!firstAttempt.ok) {
    await telegramApi(botToken, 'answerInlineQuery', {
      inline_query_id: inlineQuery.id,
      results,
      cache_time: 1,
      is_personal: true,
    });
  }
}

export async function GET(): Promise<Response> {
  return new Response(
    JSON.stringify({
      ok: true,
      bot: BOT_USERNAME,
      hub: 'JorjiGame',
      games: ['timber-rush', 'blocade'],
      inlineReady: true,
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
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const msg = update.message;
    const chatId = msg?.chat?.id;
    const text = (msg?.text || '').trim();
    if (!chatId || !text) {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const firstName = escapeHtml(msg?.from?.first_name || 'Player');
    const parts = text.split(/\s+/);
    const cmd = parts[0].toLowerCase().split('@')[0];
    const arg = (parts[1] || '').trim();
    const argLower = arg.toLowerCase();

    if (cmd === '/start') {
      if (argLower.startsWith('timber_')) {
        const code = extractRoomCode(arg);
        if (code) {
          await telegramApi(botToken, 'sendMessage', {
            chat_id: chatId,
            text: `🪓 <b>Duel TIMBER RUSH Menunggumu!</b>\n\nRoom: <code>${code}</code>\nAkun Telegram & profil JorjiGame-mu langsung terhubung!`,
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [{ text: `🪓 Langsung Duel (Room ${code})`, web_app: { url: `${HUB_URL}/?game=timber-rush&room=${code}` } }],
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
            text: `⚔️ <b>Duel BLOCADE Menunggumu!</b>\n\nRoom: <code>${code}</code>\nMatch dimulai otomatis dengan countdown <b>3-2-1 PLAY!</b>`,
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [{ text: `⚔️ Langsung Duel (Room ${code})`, web_app: { url: `${HUB_URL}/?game=blocade&room=${code}` } }],
              ],
            },
          });
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
      }

      if (argLower === 'leaderboard') {
        await telegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: '🏆 Cek peringkat <b>Global Arcade XP</b> di seluruh game <b>JorjiGame</b>!',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[{ text: '🏆 Buka Global Leaderboard', web_app: { url: `${HUB_URL}/?tab=leaderboard` } }]],
          },
        });
      } else if (argLower === 'timber') {
        await telegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: '🪓 Siap tebang pohon & patahkan dahan dengan Chainsaw? Gas main <b>TIMBER RUSH</b>!',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[{ text: '🪓 Main TIMBER RUSH', web_app: { url: `${HUB_URL}/?game=timber-rush` } }]],
          },
        });
      } else if (argLower === 'blocade') {
        await telegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text: '⚔️ Siap adu strategi tembok 9×9? Gas main <b>BLOCADE</b>!',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[{ text: '⚔️ Main BLOCADE', web_app: { url: `${HUB_URL}/?game=blocade` } }]],
          },
        });
      } else {
        await telegramApi(botToken, 'sendMessage', {
          chat_id: chatId,
          text:
            `👋 Halo <b>${firstName}</b>! Selamat datang di <b>JorjiGame Arcade Hub</b>.\n\n` +
            `🎮 <b>1 Profil, Semua Game Terhubung!</b>\n` +
            `• 🪓 <b>TIMBER RUSH</b> — Tebang cepat, Chainsaw Fever & 1v1 Online\n` +
            `• ⚔️ <b>BLOCADE</b> — Duel labirin taktis 9×9\n\n` +
            `Ketik <code>@${BOT_USERNAME}</code> di grup atau chat teman mana pun untuk kirim tantangan 1v1 instan!`,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [{ text: '🎮 Buka JorjiGame Hub', web_app: { url: HUB_URL } }],
              [
                { text: '🪓 TIMBER RUSH', web_app: { url: `${HUB_URL}/?game=timber-rush` } },
                { text: '⚔️ BLOCADE', web_app: { url: `${HUB_URL}/?game=blocade` } },
              ],
              [{ text: '⚔️ Tantang Teman di Chat', switch_inline_query: 'duel' }],
            ],
          },
        });
      }
    } else if (cmd === '/play') {
      await telegramApi(botToken, 'sendMessage', {
        chat_id: chatId,
        text: '🎮 Pilih game favoritmu atau buka langsung <b>JorjiGame Hub</b>:',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [{ text: '🎮 Buka JorjiGame Hub', web_app: { url: HUB_URL } }],
            [
              { text: '🪓 TIMBER RUSH', web_app: { url: `${HUB_URL}/?game=timber-rush` } },
              { text: '⚔️ BLOCADE', web_app: { url: `${HUB_URL}/?game=blocade` } },
            ],
          ],
        },
      });
    } else if (cmd === '/timber') {
      await telegramApi(botToken, 'sendMessage', {
        chat_id: chatId,
        text: '🪓 Tebang pohon cepat & raih skor tinggi di <b>TIMBER RUSH</b>!',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [{ text: '🪓 Main TIMBER RUSH', web_app: { url: `${HUB_URL}/?game=timber-rush` } }],
            [{ text: '⚔️ Tantang Duel 1v1 di Chat', switch_inline_query: 'timber' }],
          ],
        },
      });
    } else if (cmd === '/blocade') {
      await telegramApi(botToken, 'sendMessage', {
        chat_id: chatId,
        text: '⚔️ Adu taktik tembok di papan 9×9 <b>BLOCADE</b>!',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [{ text: '⚔️ Main BLOCADE', web_app: { url: `${HUB_URL}/?game=blocade` } }],
            [{ text: '⚔️ Tantang Duel 1v1 di Chat', switch_inline_query: 'blocade' }],
          ],
        },
      });
    } else if (cmd === '/leaderboard') {
      await telegramApi(botToken, 'sendMessage', {
        chat_id: chatId,
        text: '🏆 Lihat peringkat <b>Global Arcade XP</b> di seluruh game <b>JorjiGame</b>!',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [[{ text: '🏆 Global Leaderboard', web_app: { url: `${HUB_URL}/?tab=leaderboard` } }]],
        },
      });
    }
  } catch {
    // Always return 200 to Telegram
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
