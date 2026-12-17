import { Markup } from 'telegraf';
import { BG_PALETTE, FG_PALETTE, QR_SHAPES } from './qrService.js';

export function mainMenuKeyboard(isAdmin = false) {
  const rows = [
    [
      Markup.button.callback('QR kod yaratish', 'menu:create'),
      Markup.button.callback('QR o‘qish (Skaner)', 'menu:scan'),
    ],
    [
      Markup.button.callback('Dizayn va Logo', 'menu:design'),
      Markup.button.callback('Mening QR tarixim', 'menu:history:0'),
    ],
    [Markup.button.callback('Yordam va qo‘llanma', 'menu:help')],
  ];
  if (isAdmin) {
    rows.push([Markup.button.callback('Admin panel', 'admin:main')]);
  }
  return Markup.inlineKeyboard(rows);
}

export function createTypeKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('Website', 'create:website'),
      Markup.button.callback('Matn', 'create:text'),
    ],
    [
      Markup.button.callback('Rasm (Foto)', 'create:image'),
      Markup.button.callback('Video', 'create:video'),
    ],
    [
      Markup.button.callback('Fayl / Audio', 'create:file'),
      Markup.button.callback('Wi-Fi', 'create:wifi'),
    ],
    [
      Markup.button.callback('Telefon', 'create:phone'),
      Markup.button.callback('Email', 'create:email'),
    ],
    [
      Markup.button.callback('Telegram', 'create:telegram'),
      Markup.button.callback('Kontakt (vCard)', 'create:contact'),
    ],
    [
      Markup.button.callback('Joylashuv', 'create:location'),
      Markup.button.callback('Dizayn sozlamalari', 'menu:design'),
    ],
    [Markup.button.callback('Asosiy menyu', 'menu:main')],
  ]);
}

export function cancelKeyboard(backAction = 'menu:main') {
  return Markup.inlineKeyboard([[Markup.button.callback('Bekor qilish', backAction)]]);
}

export function skipOrCancelKeyboard(skipAction = 'wizard:skip', backAction = 'menu:create') {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('O‘tkazib yuborish', skipAction),
      Markup.button.callback('Bekor qilish', backAction),
    ],
  ]);
}

export function wifiPasswordKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('Parolsiz (Ochiq tarmoq)', 'wizard:wifi_nopass')],
    [Markup.button.callback('Bekor qilish', 'menu:create')],
  ]);
}

export function wifiEncryptionKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('WPA / WPA2', 'wizard:wifi_enc:WPA'),
      Markup.button.callback('WEP', 'wizard:wifi_enc:WEP'),
    ],
    [
      Markup.button.callback('Parolsiz (nopass)', 'wizard:wifi_enc:nopass'),
      Markup.button.callback('Bekor qilish', 'menu:create'),
    ],
  ]);
}

export function locationHelperKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('Namuna: Toshkent markazi', 'wizard:loc_sample')],
    [Markup.button.callback('Bekor qilish', 'menu:create')],
  ]);
}

export function qrResultKeyboard(historyId) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('PNG yuklash', `dl:${historyId}:png`),
      Markup.button.callback('JPG yuklash', `dl:${historyId}:jpg`),
      Markup.button.callback('SVG yuklash', `dl:${historyId}:svg`),
    ],
    [
      Markup.button.callback('Rang/Shakl o‘zgartirish', `edit:${historyId}:design`),
      Markup.button.callback('Yangi QR yaratish', 'menu:create'),
    ],
    [Markup.button.callback('Asosiy menyu', 'menu:main')],
  ]);
}

export function designMenuKeyboard(hasLogo = false) {
  const logoRow = hasLogo
    ? [
        Markup.button.callback('Logoni almashtirish', 'design:logo'),
        Markup.button.callback('Logoni o‘chirish', 'design:logo_clear'),
      ]
    : [Markup.button.callback('Markazga logo qo‘shish', 'design:logo')];

  return Markup.inlineKeyboard([
    [
      Markup.button.callback('QR rangi', 'design:fg'),
      Markup.button.callback('Fon rangi', 'design:bg'),
    ],
    [
      Markup.button.callback('QR shakli', 'design:shape'),
      Markup.button.callback('Format (PNG/JPG/SVG)', 'design:format'),
    ],
    logoRow,
    [Markup.button.callback('Standart holatga qaytarish', 'design:reset')],
    [
      Markup.button.callback('QR yaratish', 'menu:create'),
      Markup.button.callback('Asosiy menyu', 'menu:main'),
    ],
  ]);
}

export function fgPaletteKeyboard(currentHex) {
  const rows = [];
  for (let i = 0; i < FG_PALETTE.length; i += 2) {
    const row = [
      Markup.button.callback(
        `${FG_PALETTE[i].hex === currentHex ? '✓ ' : ''}${FG_PALETTE[i].name}`,
        `set:fg:${FG_PALETTE[i].hex}`
      ),
    ];
    if (FG_PALETTE[i + 1]) {
      row.push(
        Markup.button.callback(
          `${FG_PALETTE[i + 1].hex === currentHex ? '✓ ' : ''}${FG_PALETTE[i + 1].name}`,
          `set:fg:${FG_PALETTE[i + 1].hex}`
        )
      );
    }
    rows.push(row);
  }
  rows.push([Markup.button.callback('Maxsus HEX rang kiritish', 'design:fg_custom')]);
  rows.push([Markup.button.callback('Orqaga', 'menu:design')]);
  return Markup.inlineKeyboard(rows);
}

export function bgPaletteKeyboard(currentHex) {
  const rows = [];
  for (let i = 0; i < BG_PALETTE.length; i += 2) {
    const row = [
      Markup.button.callback(
        `${BG_PALETTE[i].hex === currentHex ? '✓ ' : ''}${BG_PALETTE[i].name}`,
        `set:bg:${BG_PALETTE[i].hex}`
      ),
    ];
    if (BG_PALETTE[i + 1]) {
      row.push(
        Markup.button.callback(
          `${BG_PALETTE[i + 1].hex === currentHex ? '✓ ' : ''}${BG_PALETTE[i + 1].name}`,
          `set:bg:${BG_PALETTE[i + 1].hex}`
        )
      );
    }
    rows.push(row);
  }
  rows.push([Markup.button.callback('Maxsus HEX fon kiritish', 'design:bg_custom')]);
  rows.push([Markup.button.callback('Orqaga', 'menu:design')]);
  return Markup.inlineKeyboard(rows);
}

export function shapeKeyboard(currentShape) {
  const shapes = Object.values(QR_SHAPES);
  const rows = shapes.map((s) => [
    Markup.button.callback(`${s.id === currentShape ? '✓ ' : ''}${s.label}`, `set:shape:${s.id}`),
  ]);
  rows.push([Markup.button.callback('Orqaga', 'menu:design')]);
  return Markup.inlineKeyboard(rows);
}

export function formatKeyboard(currentFormat) {
  const formats = [
    { id: 'png', label: 'PNG (Yuqori sifat)' },
    { id: 'jpg', label: 'JPG (Ixcham rasm)' },
    { id: 'svg', label: 'SVG (Vektor / Bosma)' },
  ];
  const rows = formats.map((f) => [
    Markup.button.callback(`${f.id === currentFormat ? '✓ ' : ''}${f.label}`, `set:format:${f.id}`),
  ]);
  rows.push([Markup.button.callback('Orqaga', 'menu:design')]);
  return Markup.inlineKeyboard(rows);
}

export function historyListKeyboard(items, page, total, pageSize = 5) {
  const rows = [];
  for (let i = 0; i < items.length; i += 2) {
    const row = [Markup.button.callback(`#${items[i].id} ${items[i].title.slice(0, 18)}`, `hist:view:${items[i].id}:${page}`)];
    if (items[i + 1]) {
      row.push(
        Markup.button.callback(
          `#${items[i + 1].id} ${items[i + 1].title.slice(0, 18)}`,
          `hist:view:${items[i + 1].id}:${page}`
        )
      );
    }
    rows.push(row);
  }

  const navRow = [];
  if (page > 0) {
    navRow.push(Markup.button.callback('Oldingi', `menu:history:${page - 1}`));
  }
  if ((page + 1) * pageSize < total) {
    navRow.push(Markup.button.callback('Keyingi', `menu:history:${page + 1}`));
  }
  if (navRow.length > 0) rows.push(navRow);

  rows.push([
    Markup.button.callback('Yangi QR yaratish', 'menu:create'),
    Markup.button.callback('Asosiy menyu', 'menu:main'),
  ]);
  return Markup.inlineKeyboard(rows);
}

export function historyItemKeyboard(id, page) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('PNG', `dl:${id}:png`),
      Markup.button.callback('JPG', `dl:${id}:jpg`),
      Markup.button.callback('SVG', `dl:${id}:svg`),
    ],
    [
      Markup.button.callback('O‘chirish', `hist:del:${id}:${page}`),
      Markup.button.callback('Tarixga qaytish', `menu:history:${page}`),
    ],
  ]);
}

export function adminMainKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('Foydalanuvchilar', 'admin:users:0'),
      Markup.button.callback('So‘nggi QR kodlar', 'admin:qrs:0'),
    ],
    [
      Markup.button.callback('E’lon yuborish', 'admin:broadcast'),
      Markup.button.callback('Statistikani yangilash', 'admin:main'),
    ],
    [Markup.button.callback('Asosiy menyu', 'menu:main')],
  ]);
}
