import { Telegraf, Markup } from 'telegraf';
import {
  deleteHistoryItem,
  getAdminStats,
  getAllActiveUserIds,
  getAllHistory,
  getAllUsers,
  getHistoryItemById,
  getUser,
  getUserHistory,
  isAdminId,
  logScan,
  saveMediaFile,
  saveQrHistory,
  toggleUserBan,
  updateUserDefaults,
  upsertUser,
} from './database.js';
import {
  adminMainKeyboard,
  bgPaletteKeyboard,
  cancelKeyboard,
  createTypeKeyboard,
  designMenuKeyboard,
  fgPaletteKeyboard,
  formatKeyboard,
  historyItemKeyboard,
  historyListKeyboard,
  locationHelperKeyboard,
  mainMenuKeyboard,
  qrResultKeyboard,
  shapeKeyboard,
  skipOrCancelKeyboard,
  wifiEncryptionKeyboard,
  wifiPasswordKeyboard,
} from './keyboards.js';
import { decodeQrFromImage } from './qrDecoder.js';
import {
  QR_SHAPES,
  QR_TYPES,
  buildQrPayload,
  generateQrAsset,
  getPublicBaseUrl,
  isValidHexColor,
  normalizeHex,
  saveMediaBufferToDisk,
} from './qrService.js';

// In-memory session map per Telegram user (wizards + active logo buffer)
const sessions = new Map();

function getSession(userId) {
  const key = String(userId);
  if (!sessions.has(key)) {
    sessions.set(key, {
      mode: null,
      wizard: null,
      logoBuffer: null,
      editingHistoryId: null,
      pendingBroadcast: null,
    });
  }
  return sessions.get(key);
}

function clearFlow(userId) {
  const s = getSession(userId);
  s.mode = null;
  s.wizard = null;
  s.editingHistoryId = null;
  s.pendingBroadcast = null;
}

function formatDesignSummary(user, session) {
  const shapeLabel = QR_SHAPES[user.default_shape]?.label || user.default_shape;
  const logoStatus = session.logoBuffer ? 'Biriktirilgan (Markazda)' : 'Biriktirilmagan';
  return [
    `• QR rangi: <code>${user.default_fg}</code>`,
    `• Fon rangi: <code>${user.default_bg}</code>`,
    `• Shakli: <b>${shapeLabel}</b>`,
    `• Format: <b>${user.default_format.toUpperCase()}</b>`,
    `• Markaziy logo: <b>${logoStatus}</b>`,
  ].join('\n');
}

function escapeHtml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function safeEditOrReply(ctx, text, extra) {
  try {
    if (ctx.callbackQuery?.message && 'text' in ctx.callbackQuery.message) {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...extra });
      return;
    }
  } catch {
    // Fallback to sending a new message when message is photo/document or unmodified
  }
  await ctx.reply(text, { parse_mode: 'HTML', ...extra });
}

async function downloadTelegramFileBuffer(ctx, fileId) {
  const fileLink = await ctx.telegram.getFileLink(fileId);
  const res = await fetch(fileLink.href);
  if (!res.ok) throw new Error('Telegram faylini yuklab bo‘lmadi.');
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

async function generateAndSendQr(ctx, user, session, { qrType, data }) {
  await ctx.sendChatAction('upload_photo').catch(() => {});
  const { payload, title } = buildQrPayload(qrType, data);
  const asset = await generateQrAsset({
    payload,
    fgColor: user.default_fg,
    bgColor: user.default_bg,
    shape: user.default_shape,
    format: user.default_format,
    logoBuffer: session.logoBuffer,
  });

  const saved = saveQrHistory({
    userId: user.telegram_id,
    qrType,
    title,
    payload,
    fgColor: user.default_fg,
    bgColor: user.default_bg,
    shape: user.default_shape,
    hasLogo: Boolean(session.logoBuffer),
    format: user.default_format,
    logoBase64: asset.logoBase64 || null,
  });

  const typeLabel = QR_TYPES[qrType]?.label || qrType;
  const shapeLabel = QR_SHAPES[user.default_shape]?.label || user.default_shape;
  const caption = [
    `<b>QR kod tayyor!</b> (#${saved.id})`,
    '',
    `Turi: <b>${escapeHtml(typeLabel)}</b>`,
    `Nomi: <b>${escapeHtml(title)}</b>`,
    `Shakl: <b>${escapeHtml(shapeLabel)}</b> · Rang: <code>${user.default_fg}</code>`,
    `Format: <b>${asset.extension.toUpperCase()}</b>${session.logoBuffer ? ' · Logotip bilan' : ''}`,
    '',
    'Quyidagi tugmalar orqali PNG, JPG yoki SVG formatda yuklab olishingiz mumkin:',
  ].join('\n');

  const keyboard = qrResultKeyboard(saved.id);
  const filename = `qrmaster_${saved.id}.${asset.extension}`;

  if (asset.extension === 'svg') {
    await ctx.replyWithDocument(
      { source: asset.buffer, filename },
      { caption, parse_mode: 'HTML', ...keyboard }
    );
  } else {
    try {
      await ctx.replyWithPhoto(
        { source: asset.buffer, filename },
        { caption, parse_mode: 'HTML', ...keyboard }
      );
    } catch (photoErr) {
      console.error('[replyWithPhoto Xatolik, Document fallback ishlatilmoqda]', photoErr?.message);
      await ctx.replyWithDocument(
        { source: asset.buffer, filename },
        { caption, parse_mode: 'HTML', ...keyboard }
      );
    }
  }
}

function formatDecodedMessage(decoded) {
  const lines = [`<b>QR kod muvaffaqiyatli o‘qildi!</b>`, '', `Turi: <b>${escapeHtml(decoded.label)}</b>`];
  const d = decoded.details || {};
  if (decoded.type === 'wifi') {
    lines.push(`Tarmoq (SSID): <code>${escapeHtml(d.ssid)}</code>`);
    lines.push(`Parol: <code>${escapeHtml(d.password)}</code>`);
    lines.push(`Himoya: <b>${escapeHtml(d.encryption)}</b>`);
    lines.push(`Yashirin tarmoq: <b>${escapeHtml(d.hidden)}</b>`);
  } else if (decoded.type === 'contact') {
    if (d.fullName) lines.push(`Ism: <b>${escapeHtml(d.fullName)}</b>`);
    if (d.phone) lines.push(`Telefon: <code>${escapeHtml(d.phone)}</code>`);
    if (d.email) lines.push(`Email: <code>${escapeHtml(d.email)}</code>`);
    if (d.org) lines.push(`Tashkilot: ${escapeHtml(d.org)}`);
  } else if (decoded.type === 'location') {
    lines.push(`Kenglik: <code>${escapeHtml(d.lat)}</code>`);
    lines.push(`Uzunlik: <code>${escapeHtml(d.lng)}</code>`);
    if (d.mapsUrl) lines.push(`Xarita: ${escapeHtml(d.mapsUrl)}`);
  } else if (decoded.type === 'email') {
    lines.push(`Manzil: <code>${escapeHtml(d.to)}</code>`);
    if (d.subject) lines.push(`Mavzu: ${escapeHtml(d.subject)}`);
    if (d.body) lines.push(`Matn: ${escapeHtml(d.body)}`);
  } else if (decoded.type === 'phone') {
    lines.push(`Raqam: <code>${escapeHtml(d.phone)}</code>`);
  } else {
    lines.push('', `Ma’lumot:\n<code>${escapeHtml(decoded.raw)}</code>`);
  }
  return lines.join('\n');
}

export function createBotInstance(token) {
  const bot = new Telegraf(token);

  // Global error handler so the bot stays alive 24/7
  bot.catch((err, ctx) => {
    console.error('[Telegraf Xatolik]', err);
    if (ctx?.reply) {
      ctx.reply('Kutilmagan xatolik yuz berdi. Iltimos, qaytadan urinib ko‘ring.', mainMenuKeyboard(isAdminId(ctx.from?.id))).catch(() => {});
    }
  });

  // Middleware: upsert user & check ban
  bot.use(async (ctx, next) => {
    if (!ctx.from) return next();
    const user = upsertUser(ctx.from);
    if (user.is_banned && !isAdminId(ctx.from.id)) {
      if (ctx.callbackQuery) {
        await ctx.answerCbQuery('Sizning hisobingiz bloklangan.', { show_alert: true });
      } else {
        await ctx.reply('Kechirasiz, sizning hisobingiz administrator tomonidan bloklangan.');
      }
      return;
    }
    ctx.state.dbUser = user;
    ctx.state.isAdmin = isAdminId(ctx.from.id);
    return next();
  });

  // /start command
  bot.start(async (ctx) => {
    clearFlow(ctx.from.id);
    const user = ctx.state.dbUser;
    const session = getSession(ctx.from.id);
    const name = escapeHtml(ctx.from.first_name || 'Foydalanuvchi');
    const text = [
      `Assalomu alaykum, <b>${name}</b>!`,
      '',
      '<b>QR Master</b> botiga xush kelibsiz. Bu yerda istalgan ma’lumot uchun yuqori sifatli, skanerlanadigan QR kodlar yaratishingiz va QR rasmlarni o‘qishingiz mumkin.',
      '',
      '<b>Joriy dizayn sozlamalaringiz:</b>',
      formatDesignSummary(user, session),
      '',
      'Kerakli bo‘limni tanlang:',
    ].join('\n');

    await ctx.reply(text, {
      parse_mode: 'HTML',
      ...mainMenuKeyboard(ctx.state.isAdmin),
    });
  });

  // /help command
  bot.help(async (ctx) => {
    await sendHelpScreen(ctx);
  });

  // /admin command
  bot.command('admin', async (ctx) => {
    if (!ctx.state.isAdmin) {
      await ctx.reply('Bu bo‘lim faqat administratorlar uchun.');
      return;
    }
    await sendAdminMain(ctx);
  });

  // Main menu callback
  bot.action('menu:main', async (ctx) => {
    await ctx.answerCbQuery();
    clearFlow(ctx.from.id);
    const user = getUser(ctx.from.id);
    const session = getSession(ctx.from.id);
    const text = [
      '<b>QR Master — Asosiy menyu</b>',
      '',
      '<b>Joriy dizayn sozlamalari:</b>',
      formatDesignSummary(user, session),
      '',
      'Kerakli bo‘limni tanlang:',
    ].join('\n');
    await safeEditOrReply(ctx, text, mainMenuKeyboard(ctx.state.isAdmin));
  });

  // Help screen
  async function sendHelpScreen(ctx) {
    const text = [
      '<b>QR Master — Qo‘llanma</b>',
      '',
      '1. <b>QR kod yaratish:</b> Website, Matn, Wi-Fi, Telefon, Email, Telegram, Kontakt (vCard) va Joylashuv turlaridan birini tanlang.',
      '2. <b>Dizayn va Logo:</b> QR rangi, fon rangi, 5 xil shakl va markazga shaxsiy logotip joylashtiring.',
      '3. <b>Yuklab olish:</b> Tayyor QR kodni PNG, JPG yoki vektor SVG formatida yuklab oling.',
      '4. <b>QR o‘qish (Skaner):</b> Istalgan QR rasmni botga yuboring — ichidagi ma’lumot avtomatik aniqlanadi.',
      '5. <b>Tarix:</b> Yaratilgan barcha QR kodlaringiz saqlanadi va istalgan vaqtda qayta yuklab olishingiz mumkin.',
    ].join('\n');
    await safeEditOrReply(ctx, text, mainMenuKeyboard(ctx.state.isAdmin));
  }

  bot.action('menu:help', async (ctx) => {
    await ctx.answerCbQuery();
    await sendHelpScreen(ctx);
  });

  // Create menu
  bot.action('menu:create', async (ctx) => {
    await ctx.answerCbQuery();
    clearFlow(ctx.from.id);
    await safeEditOrReply(
      ctx,
      '<b>QR kod yaratish</b>\n\nQaysi turdagi ma’lumot uchun QR kod yaratmoqchisiz?',
      createTypeKeyboard()
    );
  });

  // Scan prompt
  bot.action('menu:scan', async (ctx) => {
    await ctx.answerCbQuery();
    const session = getSession(ctx.from.id);
    clearFlow(ctx.from.id);
    session.mode = 'scan_qr';
    await safeEditOrReply(
      ctx,
      '<b>QR kodni skanerlash</b>\n\nIltimos, ichidagi ma’lumotni aniqlash uchun QR kod rasmini (Photo yoki File ko‘rinishida) yuboring.',
      cancelKeyboard('menu:main')
    );
  });

  // Design menu
  async function showDesignMenu(ctx) {
    const user = getUser(ctx.from.id);
    const session = getSession(ctx.from.id);
    const text = [
      '<b>Dizayn va Logo sozlamalari</b>',
      '',
      formatDesignSummary(user, session),
      '',
      'O‘zgartirmoqchi bo‘lgan parametrni tanlang:',
    ].join('\n');
    await safeEditOrReply(ctx, text, designMenuKeyboard(Boolean(session.logoBuffer)));
  }

  bot.action('menu:design', async (ctx) => {
    await ctx.answerCbQuery();
    clearFlow(ctx.from.id);
    await showDesignMenu(ctx);
  });

  bot.action('design:fg', async (ctx) => {
    await ctx.answerCbQuery();
    const user = getUser(ctx.from.id);
    await safeEditOrReply(
      ctx,
      `<b>QR kod rangini tanlang</b>\n\nJoriy rang: <code>${user.default_fg}</code>`,
      fgPaletteKeyboard(user.default_fg)
    );
  });

  bot.action('design:bg', async (ctx) => {
    await ctx.answerCbQuery();
    const user = getUser(ctx.from.id);
    await safeEditOrReply(
      ctx,
      `<b>Fon rangini tanlang</b>\n\nJoriy fon: <code>${user.default_bg}</code>`,
      bgPaletteKeyboard(user.default_bg)
    );
  });

  bot.action('design:shape', async (ctx) => {
    await ctx.answerCbQuery();
    const user = getUser(ctx.from.id);
    await safeEditOrReply(
      ctx,
      '<b>QR nuqtalar shaklini tanlang</b>',
      shapeKeyboard(user.default_shape)
    );
  });

  bot.action('design:format', async (ctx) => {
    await ctx.answerCbQuery();
    const user = getUser(ctx.from.id);
    await safeEditOrReply(
      ctx,
      '<b>Standart yuklab olish formatini tanlang</b>',
      formatKeyboard(user.default_format)
    );
  });

  bot.action('design:fg_custom', async (ctx) => {
    await ctx.answerCbQuery();
    const session = getSession(ctx.from.id);
    clearFlow(ctx.from.id);
    session.mode = 'custom_fg';
    await safeEditOrReply(
      ctx,
      '<b>Maxsus QR rangi</b>\n\nHEX rang kodini yuboring (masalan: <code>#1E40AF</code> yoki <code>#000000</code>):',
      cancelKeyboard('menu:design')
    );
  });

  bot.action('design:bg_custom', async (ctx) => {
    await ctx.answerCbQuery();
    const session = getSession(ctx.from.id);
    clearFlow(ctx.from.id);
    session.mode = 'custom_bg';
    await safeEditOrReply(
      ctx,
      '<b>Maxsus fon rangi</b>\n\nHEX rang kodini yuboring (masalan: <code>#FFFFFF</code> yoki <code>#F8FAFC</code>):',
      cancelKeyboard('menu:design')
    );
  });

  bot.action('design:logo', async (ctx) => {
    await ctx.answerCbQuery();
    const session = getSession(ctx.from.id);
    clearFlow(ctx.from.id);
    session.mode = 'upload_logo';
    await safeEditOrReply(
      ctx,
      '<b>Markaziy logo qo‘shish</b>\n\nQR kod markaziga joylashtirish uchun rasm (PNG, JPG yoki logotip fayli) yuboring:',
      cancelKeyboard('menu:design')
    );
  });

  bot.action('design:logo_clear', async (ctx) => {
    await ctx.answerCbQuery('Markaziy logo o‘chirildi');
    const session = getSession(ctx.from.id);
    session.logoBuffer = null;
    await showDesignMenu(ctx);
  });

  bot.action('design:reset', async (ctx) => {
    await ctx.answerCbQuery('Standart dizayn tiklandi');
    const session = getSession(ctx.from.id);
    session.logoBuffer = null;
    updateUserDefaults(ctx.from.id, {
      default_fg: '#0F172A',
      default_bg: '#FFFFFF',
      default_shape: 'square',
      default_format: 'png',
    });
    await showDesignMenu(ctx);
  });

  bot.action(/^set:(fg|bg|shape|format):(.+)$/, async (ctx) => {
    const [, field, value] = ctx.match;
    if (field === 'fg') {
      updateUserDefaults(ctx.from.id, { default_fg: value });
      await ctx.answerCbQuery(`QR rangi: ${value}`);
    } else if (field === 'bg') {
      updateUserDefaults(ctx.from.id, { default_bg: value });
      await ctx.answerCbQuery(`Fon rangi: ${value}`);
    } else if (field === 'shape') {
      updateUserDefaults(ctx.from.id, { default_shape: value });
      await ctx.answerCbQuery(`Shakl: ${QR_SHAPES[value]?.label || value}`);
    } else if (field === 'format') {
      updateUserDefaults(ctx.from.id, { default_format: value });
      await ctx.answerCbQuery(`Format: ${value.toUpperCase()}`);
    }
    await showDesignMenu(ctx);
  });

  // Regenerate existing history item with current user design
  bot.action(/^edit:(\d+):design$/, async (ctx) => {
    await ctx.answerCbQuery();
    const item = getHistoryItemById(ctx.match[1]);
    if (!item || item.user_id !== String(ctx.from.id)) {
      await ctx.reply('QR kod topilmadi.');
      return;
    }
    try {
      await ctx.sendChatAction('upload_photo').catch(() => {});
      const user = getUser(ctx.from.id);
      const session = getSession(ctx.from.id);
      const logoBuf =
        session.logoBuffer || (item.logo_base64 ? Buffer.from(item.logo_base64, 'base64') : null);
      const asset = await generateQrAsset({
        payload: item.payload,
        fgColor: user.default_fg,
        bgColor: user.default_bg,
        shape: user.default_shape,
        format: user.default_format,
        logoBuffer: logoBuf,
      });
      const saved = saveQrHistory({
        userId: user.telegram_id,
        qrType: item.qr_type,
        title: item.title,
        payload: item.payload,
        fgColor: user.default_fg,
        bgColor: user.default_bg,
        shape: user.default_shape,
        hasLogo: Boolean(logoBuf),
        format: user.default_format,
        logoBase64: asset.logoBase64 || null,
      });

      const caption = `<b>Yangilangan dizayn bilan QR kod tayyor!</b> (#${saved.id})\nNomi: <b>${escapeHtml(item.title)}</b>`;
      const filename = `qrmaster_${saved.id}.${asset.extension}`;
      if (asset.extension === 'svg') {
        await ctx.replyWithDocument(
          { source: asset.buffer, filename },
          { caption, parse_mode: 'HTML', ...qrResultKeyboard(saved.id) }
        );
      } else {
        await ctx.replyWithPhoto(
          { source: asset.buffer, filename },
          { caption, parse_mode: 'HTML', ...qrResultKeyboard(saved.id) }
        );
      }
    } catch (err) {
      await ctx.reply(`QR yangilashda xatolik: ${err.message}`, mainMenuKeyboard(ctx.state.isAdmin));
    }
  });

  // Download PNG / JPG / SVG document from history ID
  bot.action(/^dl:(\d+):(png|jpg|svg)$/, async (ctx) => {
    const [, idStr, format] = ctx.match;
    const item = getHistoryItemById(idStr);
    if (!item) {
      await ctx.answerCbQuery('QR kod topilmadi.', { show_alert: true });
      return;
    }
    if (item.user_id !== String(ctx.from.id) && !ctx.state.isAdmin) {
      await ctx.answerCbQuery('Ruxsat berilmagan.', { show_alert: true });
      return;
    }
    await ctx.answerCbQuery(`${format.toUpperCase()} fayl tayyorlanmoqda...`);
    const logoBuf = item.logo_base64 ? Buffer.from(item.logo_base64, 'base64') : null;
    const asset = await generateQrAsset({
      payload: item.payload,
      fgColor: item.fg_color,
      bgColor: item.bg_color,
      shape: item.shape,
      format,
      logoBuffer: logoBuf,
    });
    await ctx.replyWithDocument(
      { source: asset.buffer, filename: `qrmaster_${item.id}.${asset.extension}` },
      {
        caption: `<b>${escapeHtml(item.title)}</b> — ${asset.extension.toUpperCase()} formatida`,
        parse_mode: 'HTML',
      }
    );
  });

  // History list & item actions
  async function showHistoryPage(ctx, page = 0) {
    const pageSize = 5;
    const { items, total } = getUserHistory(ctx.from.id, pageSize, page * pageSize);
    if (total === 0) {
      await safeEditOrReply(
        ctx,
        '<b>Mening QR tarixim</b>\n\nSizda hali saqlangan QR kodlar yo‘q. Birinchi QR kodingizni hoziroq yarating!',
        Markup.inlineKeyboard([
          [Markup.button.callback('QR kod yaratish', 'menu:create')],
          [Markup.button.callback('Asosiy menyu', 'menu:main')],
        ])
      );
      return;
    }

    const lines = [
      `<b>Mening QR tarixim</b> (Jami: ${total} ta · Sahifa: ${page + 1})`,
      '',
    ];
    items.forEach((item) => {
      const t = QR_TYPES[item.qr_type]?.short || item.qr_type;
      lines.push(`• <b>#${item.id}</b> [${escapeHtml(t)}] ${escapeHtml(item.title)} (${item.created_at.slice(0, 10)})`);
    });
    lines.push('', 'Yuklab olish yoki ko‘rish uchun quyidan tanlang:');
    await safeEditOrReply(ctx, lines.join('\n'), historyListKeyboard(items, page, total, pageSize));
  }

  bot.action(/^menu:history:(\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    clearFlow(ctx.from.id);
    await showHistoryPage(ctx, Number(ctx.match[1]));
  });

  bot.action(/^hist:view:(\d+):(\d+)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const [, idStr, pageStr] = ctx.match;
    const item = getHistoryItemById(idStr);
    if (!item || (item.user_id !== String(ctx.from.id) && !ctx.state.isAdmin)) {
      await ctx.reply('Ma’lumot topilmadi.');
      return;
    }
    const typeLabel = QR_TYPES[item.qr_type]?.label || item.qr_type;
    const shapeLabel = QR_SHAPES[item.shape]?.label || item.shape;
    const text = [
      `<b>QR kod #${item.id}</b>`,
      '',
      `Nomi: <b>${escapeHtml(item.title)}</b>`,
      `Turi: <b>${escapeHtml(typeLabel)}</b>`,
      `Shakl: <b>${escapeHtml(shapeLabel)}</b> · Rang: <code>${item.fg_color}</code> / <code>${item.bg_color}</code>`,
      `Logo: <b>${item.has_logo ? 'Bor' : 'Yo‘q'}</b> · Sana: ${item.created_at}`,
      '',
      `Ma’lumot:\n<code>${escapeHtml(item.payload.slice(0, 350))}</code>`,
    ].join('\n');
    await safeEditOrReply(ctx, text, historyItemKeyboard(item.id, Number(pageStr)));
  });

  bot.action(/^hist:del:(\d+):(\d+)$/, async (ctx) => {
    const [, idStr, pageStr] = ctx.match;
    const ok = deleteHistoryItem(idStr, ctx.from.id);
    await ctx.answerCbQuery(ok ? 'O‘chirildi' : 'Topilmadi');
    await showHistoryPage(ctx, Number(pageStr));
  });

  // Start QR Creation Wizards
  bot.action(/^create:(website|text|image|video|file|wifi|phone|email|telegram|contact|location)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const type = ctx.match[1];
    const session = getSession(ctx.from.id);
    clearFlow(ctx.from.id);
    session.mode = 'wizard';
    session.wizard = { type, step: 1, data: {} };

    const prompts = {
      website: '<b>Website uchun QR kod</b>\n\nSayt havolasini yuboring (masalan: <code>https://t.me</code> yoki <code>kun.uz</code>):',
      text: '<b>Matn uchun QR kod</b>\n\nQR kodga joylamoqchi bo‘lgan matningizni yuboring:',
      image: '<b>Rasm (Foto) uchun QR kod</b>\n\nIstalgan <b>rasmni yuboring</b> (Photo yoki fayl) — yoki rasm havolasini (URL) kiriting:',
      video: '<b>Video uchun QR kod</b>\n\n<b>Video yuboring</b> (20 MB gacha) yoki YouTube / video havolasini (URL) kiriting:',
      file: '<b>Fayl / Audio uchun QR kod</b>\n\n<b>Fayl, audio yoki ovozli xabar yuboring</b> (20 MB gacha) yoki fayl havolasini kiriting:',
      wifi: '<b>Wi-Fi uchun QR kod (1/3)</b>\n\nWi-Fi tarmog‘i nomini (<b>SSID</b>) kiriting:',
      phone: '<b>Telefon raqam uchun QR kod</b>\n\nTelefon raqamini xalqaro formatda kiriting (masalan: <code>+998901234567</code>):',
      email: '<b>Email uchun QR kod (1/3)</b>\n\nQabul qiluvchi Email manzilini kiriting (masalan: <code>info@company.uz</code>):',
      telegram: '<b>Telegram uchun QR kod</b>\n\nTelegram username (<code>@username</code>) yoki kanal havolasini (<code>https://t.me/...</code>) yuboring:',
      contact: '<b>Kontakt (vCard) uchun QR kod (1/4)</b>\n\nTo‘liq ism-familiyani kiriting (masalan: <code>Azizbek Karimov</code>):',
      location: '<b>Joylashuv uchun QR kod</b>\n\nTelegram orqali <b>Lokatsiya (Location)</b> yuboring yoki koordinatalarni yozing (masalan: <code>41.2995, 69.2401</code>):',
    };

    const kb = type === 'location' ? locationHelperKeyboard() : cancelKeyboard('menu:create');
    await safeEditOrReply(ctx, prompts[type], kb);
  });

  // Wizard callbacks
  bot.action('wizard:wifi_nopass', async (ctx) => {
    await ctx.answerCbQuery();
    const session = getSession(ctx.from.id);
    if (session.mode !== 'wizard' || session.wizard?.type !== 'wifi') return;
    const data = {
      ...session.wizard.data,
      password: '',
      encryption: 'nopass',
    };
    clearFlow(ctx.from.id);
    await generateAndSendQr(ctx, getUser(ctx.from.id), session, {
      qrType: 'wifi',
      data,
    }).catch(async (e) => {
      await ctx.reply(`Xatolik: ${e.message}`, mainMenuKeyboard(ctx.state.isAdmin));
    });
  });

  bot.action(/^wizard:wifi_enc:(WPA|WEP|nopass)$/, async (ctx) => {
    await ctx.answerCbQuery();
    const session = getSession(ctx.from.id);
    if (session.mode !== 'wizard' || session.wizard?.type !== 'wifi') return;
    const data = { ...session.wizard.data, encryption: ctx.match[1] };
    clearFlow(ctx.from.id);
    try {
      await generateAndSendQr(ctx, getUser(ctx.from.id), session, { qrType: 'wifi', data });
    } catch (e) {
      await ctx.reply(`Xatolik: ${e.message}`, mainMenuKeyboard(ctx.state.isAdmin));
    }
  });

  bot.action('wizard:loc_sample', async (ctx) => {
    await ctx.answerCbQuery();
    const session = getSession(ctx.from.id);
    clearFlow(ctx.from.id);
    await generateAndSendQr(ctx, getUser(ctx.from.id), session, {
      qrType: 'location',
      data: { lat: 41.311081, lng: 69.240562 },
    });
  });

  bot.action('wizard:skip', async (ctx) => {
    await ctx.answerCbQuery();
    const session = getSession(ctx.from.id);
    if (session.mode !== 'wizard' || !session.wizard) return;
    const w = session.wizard;

    if (w.type === 'email') {
      if (w.step === 2) {
        w.data.subject = '';
        w.step = 3;
        await safeEditOrReply(
          ctx,
          '<b>Email uchun QR kod (3/3)</b>\n\nXabar matnini kiriting yoki o‘tkazib yuboring:',
          skipOrCancelKeyboard()
        );
        return;
      }
      if (w.step === 3) {
        w.data.body = '';
        const data = { ...w.data };
        clearFlow(ctx.from.id);
        await generateAndSendQr(ctx, getUser(ctx.from.id), session, { qrType: 'email', data });
        return;
      }
    }

    if (w.type === 'contact') {
      if (w.step === 3) {
        w.data.email = '';
        w.step = 4;
        await safeEditOrReply(
          ctx,
          '<b>Kontakt uchun QR kod (4/4)</b>\n\nTashkilot / kompaniya nomini kiriting yoki o‘tkazib yuboring:',
          skipOrCancelKeyboard()
        );
        return;
      }
      if (w.step === 4) {
        w.data.org = '';
        const data = { ...w.data };
        clearFlow(ctx.from.id);
        await generateAndSendQr(ctx, getUser(ctx.from.id), session, { qrType: 'contact', data });
        return;
      }
    }
  });

  // Admin panel
  async function sendAdminMain(ctx) {
    const s = getAdminStats();
    const topTypes = s.byType.length
      ? s.byType.map((t) => `  • ${QR_TYPES[t.qr_type]?.short || t.qr_type}: <b>${t.count}</b>`).join('\n')
      : '  • Hali ma’lumot yo‘q';
    const text = [
      '<b>Admin panel — Umumiy statistika</b>',
      '',
      `Jami foydalanuvchilar: <b>${s.totalUsers}</b> (Telegram: ${s.telegramUsers})`,
      `Bugun faol: <b>${s.activeToday}</b> · Bloklangan: <b>${s.bannedUsers}</b>`,
      `Jami yaratilgan QR kodlar: <b>${s.totalQrs}</b> (Bugun: ${s.qrsToday})`,
      `Logotipli QR kodlar: <b>${s.logoQrs}</b>`,
      `Skanerlangan QR rasmlar: <b>${s.totalScans}</b>`,
      '',
      '<b>QR turlari bo‘yicha:</b>',
      topTypes,
    ].join('\n');
    await safeEditOrReply(ctx, text, adminMainKeyboard());
  }

  bot.action('admin:main', async (ctx) => {
    if (!ctx.state.isAdmin) {
      await ctx.answerCbQuery('Ruxsat yo‘q', { show_alert: true });
      return;
    }
    await ctx.answerCbQuery();
    clearFlow(ctx.from.id);
    await sendAdminMain(ctx);
  });

  bot.action(/^admin:users:(\d+)$/, async (ctx) => {
    if (!ctx.state.isAdmin) return ctx.answerCbQuery('Ruxsat yo‘q', { show_alert: true });
    await ctx.answerCbQuery();
    const page = Number(ctx.match[1]);
    const pageSize = 6;
    const { items, total } = getAllUsers({ limit: pageSize, offset: page * pageSize });
    const lines = [`<b>Foydalanuvchilar (${total} ta)</b>`, ''];
    const rows = [];
    for (const u of items) {
      const handle = u.username ? `@${u.username}` : u.first_name || u.telegram_id;
      const status = u.is_banned ? 'Bloklangan' : 'Faol';
      lines.push(`• <code>${u.telegram_id}</code> ${escapeHtml(handle)} — ${u.qr_count} QR (${status})`);
      rows.push([
        Markup.button.callback(
          `${u.is_banned ? 'Blokdan chiqarish' : 'Bloklash'}: ${handle.slice(0, 16)}`,
          `admin:ban:${u.telegram_id}:${page}`
        ),
      ]);
    }
    const nav = [];
    if (page > 0) nav.push(Markup.button.callback('Oldingi', `admin:users:${page - 1}`));
    if ((page + 1) * pageSize < total) nav.push(Markup.button.callback('Keyingi', `admin:users:${page + 1}`));
    if (nav.length) rows.push(nav);
    rows.push([Markup.button.callback('Admin panelga qaytish', 'admin:main')]);
    await safeEditOrReply(ctx, lines.join('\n'), Markup.inlineKeyboard(rows));
  });

  bot.action(/^admin:ban:([^:]+):(\d+)$/, async (ctx) => {
    if (!ctx.state.isAdmin) return ctx.answerCbQuery('Ruxsat yo‘q', { show_alert: true });
    const [, targetId, pageStr] = ctx.match;
    if (targetId === String(ctx.from.id)) {
      await ctx.answerCbQuery('O‘zingizni bloklay olmaysiz!', { show_alert: true });
      return;
    }
    const target = getUser(targetId);
    if (target) {
      toggleUserBan(targetId, !target.is_banned);
      await ctx.answerCbQuery(!target.is_banned ? 'Foydalanuvchi bloklandi' : 'Blokdan chiqarildi');
    }
    ctx.match = [ctx.match[0], pageStr];
    const page = Number(pageStr);
    const pageSize = 6;
    const { items, total } = getAllUsers({ limit: pageSize, offset: page * pageSize });
    const lines = [`<b>Foydalanuvchilar (${total} ta)</b>`, ''];
    const rows = [];
    for (const u of items) {
      const handle = u.username ? `@${u.username}` : u.first_name || u.telegram_id;
      const status = u.is_banned ? 'Bloklangan' : 'Faol';
      lines.push(`• <code>${u.telegram_id}</code> ${escapeHtml(handle)} — ${u.qr_count} QR (${status})`);
      rows.push([
        Markup.button.callback(
          `${u.is_banned ? 'Blokdan chiqarish' : 'Bloklash'}: ${handle.slice(0, 16)}`,
          `admin:ban:${u.telegram_id}:${page}`
        ),
      ]);
    }
    rows.push([Markup.button.callback('Admin panelga qaytish', 'admin:main')]);
    await safeEditOrReply(ctx, lines.join('\n'), Markup.inlineKeyboard(rows));
  });

  bot.action(/^admin:qrs:(\d+)$/, async (ctx) => {
    if (!ctx.state.isAdmin) return ctx.answerCbQuery('Ruxsat yo‘q', { show_alert: true });
    await ctx.answerCbQuery();
    const page = Number(ctx.match[1]);
    const pageSize = 8;
    const { items, total } = getAllHistory({ limit: pageSize, offset: page * pageSize });
    const lines = [`<b>So‘nggi yaratilgan QR kodlar (Jami: ${total})</b>`, ''];
    items.forEach((item) => {
      const who = item.username ? `@${item.username}` : item.first_name || item.user_id;
      lines.push(`• #${item.id} [${item.qr_type}] ${escapeHtml(item.title)} — ${escapeHtml(who)}`);
    });
    const rows = [];
    const nav = [];
    if (page > 0) nav.push(Markup.button.callback('Oldingi', `admin:qrs:${page - 1}`));
    if ((page + 1) * pageSize < total) nav.push(Markup.button.callback('Keyingi', `admin:qrs:${page + 1}`));
    if (nav.length) rows.push(nav);
    rows.push([Markup.button.callback('Admin panelga qaytish', 'admin:main')]);
    await safeEditOrReply(ctx, lines.join('\n'), Markup.inlineKeyboard(rows));
  });

  bot.action('admin:broadcast', async (ctx) => {
    if (!ctx.state.isAdmin) return ctx.answerCbQuery('Ruxsat yo‘q', { show_alert: true });
    await ctx.answerCbQuery();
    const session = getSession(ctx.from.id);
    clearFlow(ctx.from.id);
    session.mode = 'admin_broadcast';
    await safeEditOrReply(
      ctx,
      '<b>Barcha foydalanuvchilarga e’lon yuborish</b>\n\nYuboriladigan xabar matnini kiriting:',
      cancelKeyboard('admin:main')
    );
  });

  bot.action('admin:broadcast_confirm', async (ctx) => {
    if (!ctx.state.isAdmin) return ctx.answerCbQuery('Ruxsat yo‘q', { show_alert: true });
    const session = getSession(ctx.from.id);
    const msgText = session.pendingBroadcast;
    clearFlow(ctx.from.id);
    if (!msgText) {
      await ctx.answerCbQuery('Xabar topilmadi');
      return;
    }
    await ctx.answerCbQuery('Yuborish boshlandi...');
    const userIds = getAllActiveUserIds();
    let sent = 0;
    let failed = 0;
    for (const uid of userIds) {
      try {
        await ctx.telegram.sendMessage(uid, msgText, { parse_mode: 'HTML' });
        sent++;
      } catch {
        failed++;
      }
    }
    await safeEditOrReply(
      ctx,
      `<b>E’lon yuborish yakunlandi</b>\n\nMuvaffaqiyatli: <b>${sent}</b>\nYetkazilmadi: <b>${failed}</b>`,
      adminMainKeyboard()
    );
  });

  // Handle Location attachment
  bot.on('location', async (ctx) => {
    const session = getSession(ctx.from.id);
    const { latitude, longitude } = ctx.message.location;
    clearFlow(ctx.from.id);
    await generateAndSendQr(ctx, getUser(ctx.from.id), session, {
      qrType: 'location',
      data: { lat: latitude, lng: longitude },
    });
  });

  async function storeTelegramMediaAndCreateQr(ctx, { fileId, mediaType, mimeType, originalName, ext }) {
    const session = getSession(ctx.from.id);
    const user = getUser(ctx.from.id);
    try {
      await ctx.sendChatAction('upload_photo').catch(() => {});
      const buffer = await downloadTelegramFileBuffer(ctx, fileId);
      const savedDisk = saveMediaBufferToDisk(buffer, ext);
      saveMediaFile({
        token: savedDisk.token,
        userId: user.telegram_id,
        mediaType,
        originalName,
        mimeType,
        fileSize: savedDisk.fileSize,
        filePath: savedDisk.filePath,
      });
      const viewerUrl = `${getPublicBaseUrl()}/m/${savedDisk.token}`;
      clearFlow(ctx.from.id);
      await generateAndSendQr(ctx, user, session, {
        qrType: mediaType === 'image' ? 'image' : mediaType === 'video' ? 'video' : 'file',
        data: { url: viewerUrl, name: originalName },
      });
    } catch (err) {
      const msg = String(err?.message || '');
      if (/file is too big/i.test(msg)) {
        await ctx.reply(
          'Telegram Bot API cheklovi tufayli 20 MB dan katta fayllarni bevosita yuklab bo‘lmaydi.\n\nIltimos, 20 MB gacha bo‘lgan video/fayl yuboring yoki video havolasini (YouTube, Google Drive, t.me) matn sifatida yuboring.',
          mainMenuKeyboard(ctx.state.isAdmin)
        );
      } else {
        await ctx.reply(`Media faylni saqlashda xatolik: ${msg}`, mainMenuKeyboard(ctx.state.isAdmin));
      }
    }
  }

  // Handle Photo or Image Document (Logo upload, Image QR creation, OR QR Scanner!)
  async function handleIncomingImage(ctx, fileId, { originalName = 'rasm.jpg', mimeType = 'image/jpeg', ext = 'jpg' } = {}) {
    const session = getSession(ctx.from.id);
    try {
      const buffer = await downloadTelegramFileBuffer(ctx, fileId);

      if (session.mode === 'upload_logo') {
        session.mode = null;
        session.logoBuffer = buffer;
        await ctx.reply(
          '<b>Markaziy logo muvaffaqiyatli biriktirildi!</b>\nEndi yaratiladigan QR kodlaringiz markazida ushbu logotip aks etadi.',
          { parse_mode: 'HTML', ...designMenuKeyboard(true) }
        );
        return;
      }

      // If user explicitly chose "Rasm (Foto)" QR creation
      if (session.mode === 'wizard' && session.wizard?.type === 'image') {
        const user = getUser(ctx.from.id);
        const savedDisk = saveMediaBufferToDisk(buffer, ext);
        saveMediaFile({
          token: savedDisk.token,
          userId: user.telegram_id,
          mediaType: 'image',
          originalName,
          mimeType,
          fileSize: savedDisk.fileSize,
          filePath: savedDisk.filePath,
        });
        const viewerUrl = `${getPublicBaseUrl()}/m/${savedDisk.token}`;
        clearFlow(ctx.from.id);
        await generateAndSendQr(ctx, user, session, {
          qrType: 'image',
          data: { url: viewerUrl, name: originalName },
        });
        return;
      }

      // Try QR scanner first
      const decoded = await decodeQrFromImage(buffer);
      if (decoded) {
        session.mode = null;
        logScan(ctx.from.id, decoded.type, decoded.raw);
        await ctx.reply(formatDecodedMessage(decoded), {
          parse_mode: 'HTML',
          ...mainMenuKeyboard(ctx.state.isAdmin),
        });
        return;
      }

      // If user explicitly pressed "QR o'qish (Skaner)", report not found
      if (session.mode === 'scan_qr') {
        await ctx.reply(
          'Rasmdan QR kod aniqlanmadi. Iltimos, QR kod aniq va tiniq ko‘ringan rasm yuboring.',
          mainMenuKeyboard(ctx.state.isAdmin)
        );
        return;
      }

      // Otherwise user sent a regular photo -> create a QR code for this photo automatically!
      const user = getUser(ctx.from.id);
      const savedDisk = saveMediaBufferToDisk(buffer, ext);
      saveMediaFile({
        token: savedDisk.token,
        userId: user.telegram_id,
        mediaType: 'image',
        originalName,
        mimeType,
        fileSize: savedDisk.fileSize,
        filePath: savedDisk.filePath,
      });
      const viewerUrl = `${getPublicBaseUrl()}/m/${savedDisk.token}`;
      await generateAndSendQr(ctx, user, session, {
        qrType: 'image',
        data: { url: viewerUrl, name: originalName },
      });
    } catch (err) {
      await ctx.reply(`Rasmni qayta ishlashda xatolik: ${err.message}`, mainMenuKeyboard(ctx.state.isAdmin));
    }
  }

  bot.on('photo', async (ctx) => {
    const photos = ctx.message.photo;
    const largest = photos[photos.length - 1];
    await handleIncomingImage(ctx, largest.file_id, {
      originalName: `foto_${Date.now()}.jpg`,
      mimeType: 'image/jpeg',
      ext: 'jpg',
    });
  });

  bot.on('video', async (ctx) => {
    const v = ctx.message.video;
    const ext = (v.mime_type && v.mime_type.split('/')[1]) || 'mp4';
    await storeTelegramMediaAndCreateQr(ctx, {
      fileId: v.file_id,
      mediaType: 'video',
      mimeType: v.mime_type || 'video/mp4',
      originalName: v.file_name || `video_${Date.now()}.${ext}`,
      ext,
    });
  });

  bot.on('video_note', async (ctx) => {
    const vn = ctx.message.video_note;
    await storeTelegramMediaAndCreateQr(ctx, {
      fileId: vn.file_id,
      mediaType: 'video',
      mimeType: 'video/mp4',
      originalName: `video_xabar_${Date.now()}.mp4`,
      ext: 'mp4',
    });
  });

  bot.on('animation', async (ctx) => {
    const anim = ctx.message.animation;
    const ext = (anim.mime_type && anim.mime_type.split('/')[1]) || 'mp4';
    await storeTelegramMediaAndCreateQr(ctx, {
      fileId: anim.file_id,
      mediaType: 'video',
      mimeType: anim.mime_type || 'video/mp4',
      originalName: anim.file_name || `animatsiya_${Date.now()}.${ext}`,
      ext,
    });
  });

  bot.on('audio', async (ctx) => {
    const a = ctx.message.audio;
    const ext = (a.mime_type && a.mime_type.split('/')[1]) || 'mp3';
    await storeTelegramMediaAndCreateQr(ctx, {
      fileId: a.file_id,
      mediaType: 'audio',
      mimeType: a.mime_type || 'audio/mpeg',
      originalName: a.file_name || a.title || `audio_${Date.now()}.${ext}`,
      ext,
    });
  });

  bot.on('voice', async (ctx) => {
    const v = ctx.message.voice;
    await storeTelegramMediaAndCreateQr(ctx, {
      fileId: v.file_id,
      mediaType: 'audio',
      mimeType: v.mime_type || 'audio/ogg',
      originalName: `ovoz_${Date.now()}.ogg`,
      ext: 'ogg',
    });
  });

  bot.on('document', async (ctx) => {
    const doc = ctx.message.document;
    const mime = doc.mime_type || 'application/octet-stream';
    const nameParts = (doc.file_name || '').split('.');
    const ext = nameParts.length > 1 ? nameParts.pop() : mime.split('/')[1] || 'bin';

    if (mime.startsWith('image/')) {
      await handleIncomingImage(ctx, doc.file_id, {
        originalName: doc.file_name || `rasm.${ext}`,
        mimeType: mime,
        ext,
      });
      return;
    }

    if (mime.startsWith('video/')) {
      await storeTelegramMediaAndCreateQr(ctx, {
        fileId: doc.file_id,
        mediaType: 'video',
        mimeType: mime,
        originalName: doc.file_name || `video.${ext}`,
        ext,
      });
      return;
    }

    await storeTelegramMediaAndCreateQr(ctx, {
      fileId: doc.file_id,
      mediaType: mime.startsWith('audio/') ? 'audio' : 'file',
      mimeType: mime,
      originalName: doc.file_name || `fayl.${ext}`,
      ext,
    });
  });

  // Handle Text messages for active wizards, custom hex colors, or broadcast
  bot.on('text', async (ctx) => {
    const text = ctx.message.text.trim();
    const session = getSession(ctx.from.id);
    const user = getUser(ctx.from.id);

    if (session.mode === 'custom_fg') {
      const hex = normalizeHex(text, null);
      if (!hex || !isValidHexColor(hex)) {
        await ctx.reply('Noto‘g‘ri HEX format. Masalan: <code>#1D4ED8</code>', { parse_mode: 'HTML' });
        return;
      }
      session.mode = null;
      updateUserDefaults(ctx.from.id, { default_fg: hex });
      await showDesignMenu(ctx);
      return;
    }

    if (session.mode === 'custom_bg') {
      const hex = normalizeHex(text, null);
      if (!hex || !isValidHexColor(hex)) {
        await ctx.reply('Noto‘g‘ri HEX format. Masalan: <code>#FFFFFF</code>', { parse_mode: 'HTML' });
        return;
      }
      session.mode = null;
      updateUserDefaults(ctx.from.id, { default_bg: hex });
      await showDesignMenu(ctx);
      return;
    }

    if (session.mode === 'admin_broadcast' && ctx.state.isAdmin) {
      session.mode = null;
      session.pendingBroadcast = text;
      await ctx.reply(
        `<b>E’lon matnini tasdiqlang:</b>\n\n${escapeHtml(text)}`,
        {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard([
            [Markup.button.callback('Ha, barchaga yuborish', 'admin:broadcast_confirm')],
            [Markup.button.callback('Bekor qilish', 'admin:main')],
          ]),
        }
      );
      return;
    }

    if (session.mode === 'wizard' && session.wizard) {
      const w = session.wizard;
      try {
        if (w.type === 'website') {
          clearFlow(ctx.from.id);
          await generateAndSendQr(ctx, user, session, { qrType: 'website', data: { url: text } });
          return;
        }
        if (w.type === 'image' || w.type === 'video' || w.type === 'file') {
          clearFlow(ctx.from.id);
          await generateAndSendQr(ctx, user, session, { qrType: w.type, data: { url: text } });
          return;
        }
        if (w.type === 'text') {
          clearFlow(ctx.from.id);
          await generateAndSendQr(ctx, user, session, { qrType: 'text', data: { text } });
          return;
        }
        if (w.type === 'phone') {
          clearFlow(ctx.from.id);
          await generateAndSendQr(ctx, user, session, { qrType: 'phone', data: { phone: text } });
          return;
        }
        if (w.type === 'telegram') {
          clearFlow(ctx.from.id);
          await generateAndSendQr(ctx, user, session, { qrType: 'telegram', data: { username: text } });
          return;
        }
        if (w.type === 'location') {
          const parts = text.split(/[,\s]+/).filter(Boolean);
          if (parts.length < 2) {
            await ctx.reply('Koordinatalarni vergul bilan ajratib yozing, masalan: <code>41.2995, 69.2401</code>', {
              parse_mode: 'HTML',
            });
            return;
          }
          clearFlow(ctx.from.id);
          await generateAndSendQr(ctx, user, session, {
            qrType: 'location',
            data: { lat: Number(parts[0]), lng: Number(parts[1]) },
          });
          return;
        }
        if (w.type === 'wifi') {
          if (w.step === 1) {
            w.data.ssid = text;
            w.step = 2;
            await ctx.reply(
              '<b>Wi-Fi uchun QR kod (2/3)</b>\n\nWi-Fi parolini kiriting (yoki ochiq tarmoq tugmasini bosing):',
              { parse_mode: 'HTML', ...wifiPasswordKeyboard() }
            );
            return;
          }
          if (w.step === 2) {
            w.data.password = text;
            w.step = 3;
            await ctx.reply(
              '<b>Wi-Fi uchun QR kod (3/3)</b>\n\nTarmoq xavfsizlik turini tanlang:',
              { parse_mode: 'HTML', ...wifiEncryptionKeyboard() }
            );
            return;
          }
        }
        if (w.type === 'email') {
          if (w.step === 1) {
            if (!text.includes('@')) {
              await ctx.reply('Iltimos, to‘g‘ri Email manzilini kiriting (masalan: info@site.uz):');
              return;
            }
            w.data.to = text;
            w.step = 2;
            await ctx.reply(
              '<b>Email uchun QR kod (2/3)</b>\n\nXat mavzusini (Subject) kiriting yoki o‘tkazib yuboring:',
              { parse_mode: 'HTML', ...skipOrCancelKeyboard() }
            );
            return;
          }
          if (w.step === 2) {
            w.data.subject = text;
            w.step = 3;
            await ctx.reply(
              '<b>Email uchun QR kod (3/3)</b>\n\nXabar matnini kiriting yoki o‘tkazib yuboring:',
              { parse_mode: 'HTML', ...skipOrCancelKeyboard() }
            );
            return;
          }
          if (w.step === 3) {
            w.data.body = text;
            const data = { ...w.data };
            clearFlow(ctx.from.id);
            await generateAndSendQr(ctx, user, session, { qrType: 'email', data });
            return;
          }
        }
        if (w.type === 'contact') {
          if (w.step === 1) {
            w.data.fullName = text;
            w.step = 2;
            await ctx.reply(
              '<b>Kontakt uchun QR kod (2/4)</b>\n\nTelefon raqamini kiriting (masalan: <code>+998901234567</code>):',
              { parse_mode: 'HTML', ...cancelKeyboard('menu:create') }
            );
            return;
          }
          if (w.step === 2) {
            w.data.phone = text;
            w.step = 3;
            await ctx.reply(
              '<b>Kontakt uchun QR kod (3/4)</b>\n\nEmail manzilini kiriting yoki o‘tkazib yuboring:',
              { parse_mode: 'HTML', ...skipOrCancelKeyboard() }
            );
            return;
          }
          if (w.step === 3) {
            w.data.email = text;
            w.step = 4;
            await ctx.reply(
              '<b>Kontakt uchun QR kod (4/4)</b>\n\nTashkilot / kompaniya nomini kiriting yoki o‘tkazib yuboring:',
              { parse_mode: 'HTML', ...skipOrCancelKeyboard() }
            );
            return;
          }
          if (w.step === 4) {
            w.data.org = text;
            const data = { ...w.data };
            clearFlow(ctx.from.id);
            await generateAndSendQr(ctx, user, session, { qrType: 'contact', data });
            return;
          }
        }
      } catch (err) {
        await ctx.reply(`Xatolik: ${err.message}\nQaytadan urinib ko‘ring:`, cancelKeyboard('menu:create'));
      }
      return;
    }

    // Smart auto-QR when user sends text/URL/Telegram/phone/email directly outside a wizard
    try {
      if (/^https?:\/\/(t\.me|telegram\.me)\//i.test(text) || /^@[a-zA-Z0-9_]{4,}$/.test(text)) {
        await generateAndSendQr(ctx, user, session, { qrType: 'telegram', data: { username: text } });
      } else if (/^https?:\/\//i.test(text) || /^[a-zA-Z0-9-]+\.[a-zA-Z]{2,}(\/\S*)?$/.test(text)) {
        await generateAndSendQr(ctx, user, session, { qrType: 'website', data: { url: text } });
      } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
        await generateAndSendQr(ctx, user, session, { qrType: 'email', data: { to: text } });
      } else if (/^\+?\d[\d\s()-]{6,18}$/.test(text)) {
        await generateAndSendQr(ctx, user, session, { qrType: 'phone', data: { phone: text } });
      } else {
        await generateAndSendQr(ctx, user, session, { qrType: 'text', data: { text } });
      }
    } catch (err) {
      await ctx.reply(
        `QR yaratishda xatolik: ${err.message}`,
        mainMenuKeyboard(ctx.state.isAdmin)
      );
    }
  });

  return bot;
}

export async function startTelegramBot() {
  const token = process.env.BOT_TOKEN?.trim();
  if (!token) {
    return { started: false, reason: 'BOT_TOKEN .env faylida ko‘rsatilmagan' };
  }

  const bot = createBotInstance(token);
  try {
    const me = await bot.telegram.getMe();
    await bot.telegram.deleteWebhook({ drop_pending_updates: false }).catch(() => {});
    await bot.telegram.setMyCommands([
      { command: 'start', description: 'Asosiy menyuni ochish' },
      { command: 'help', description: 'Botdan foydalanish qo‘llanmasi' },
      { command: 'admin', description: 'Admin panel va statistika' },
    ]);

    bot.launch({ dropPendingUpdates: false }).catch((err) => {
      console.error('[Telegraf Polling Xatolik]', err);
    });

    console.log(`[QR Master Bot] Ishga tushdi: @${me.username}`);
    return { started: true, bot, username: me.username, firstName: me.first_name };
  } catch (err) {
    console.error('[QR Master Bot] Telegram ulanishida xatolik:', err.message);
    return { started: false, reason: err.message };
  }
}
