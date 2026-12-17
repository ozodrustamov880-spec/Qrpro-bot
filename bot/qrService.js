import QRCode from 'qrcode';
import sharp from 'sharp';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const MEDIA_DIR = path.resolve(process.cwd(), 'data', 'media');
if (!fs.existsSync(MEDIA_DIR)) {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

/** @param {any} [req] */
export function getPublicBaseUrl(req = null) {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  if (req) {
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.get('host');
    if (host) return `${proto}://${host}`;
  }
  return `http://localhost:${process.env.PORT || 3000}`;
}

export function saveMediaBufferToDisk(buffer, ext = 'bin') {
  const token = crypto.randomBytes(8).toString('hex');
  const safeExt = String(ext || 'bin').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'bin';
  const filename = `${token}.${safeExt}`;
  const fullPath = path.join(MEDIA_DIR, filename);
  fs.writeFileSync(fullPath, buffer);
  return { token, filePath: fullPath, fileSize: buffer.length };
}

export const QR_TYPES = {
  website: { id: 'website', label: 'Website (Havola)', short: 'Website' },
  text: { id: 'text', label: 'Oddiy matn', short: 'Matn' },
  image: { id: 'image', label: 'Rasm (Foto)', short: 'Rasm' },
  video: { id: 'video', label: 'Video', short: 'Video' },
  file: { id: 'file', label: 'Fayl / Audio', short: 'Fayl' },
  wifi: { id: 'wifi', label: 'Wi-Fi tarmoq', short: 'Wi-Fi' },
  phone: { id: 'phone', label: 'Telefon raqam', short: 'Telefon' },
  email: { id: 'email', label: 'Email xabar', short: 'Email' },
  telegram: { id: 'telegram', label: 'Telegram profil / kanal', short: 'Telegram' },
  contact: { id: 'contact', label: 'Kontakt (vCard)', short: 'Kontakt' },
  location: { id: 'location', label: 'Joylashuv (Xarita)', short: 'Joylashuv' },
};

export const QR_SHAPES = {
  square: { id: 'square', label: 'Klassik kvadrat' },
  rounded: { id: 'rounded', label: 'Yumaloq burchak' },
  dots: { id: 'dots', label: 'Nuqtali (Dots)' },
  diamond: { id: 'diamond', label: 'Olmos (Diamond)' },
  classy: { id: 'classy', label: 'Silliq bog‘langan' },
};

export const FG_PALETTE = [
  { name: 'Qora (Standart)', hex: '#0F172A' },
  { name: 'To‘q ko‘k', hex: '#1D4ED8' },
  { name: 'Zumrad yashil', hex: '#15803D' },
  { name: 'Yoqut qizil', hex: '#B91C1C' },
  { name: 'Binafsha', hex: '#6D28D9' },
  { name: 'To‘q sariq', hex: '#C2410C' },
  { name: 'Okean moviy', hex: '#0369A1' },
];

export const BG_PALETTE = [
  { name: 'Oq (Standart)', hex: '#FFFFFF' },
  { name: 'Issiq krem', hex: '#FAF7F2' },
  { name: 'Och moviy', hex: '#EFF6FF' },
  { name: 'Och yashil', hex: '#F0FDF4' },
  { name: 'Och kulrang', hex: '#F1F5F9' },
  { name: 'Qora (Tungi)', hex: '#09090B' },
];

export function isValidHexColor(hex) {
  return typeof hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(hex.trim());
}

export function normalizeHex(hex, fallback) {
  if (!hex) return fallback;
  const clean = hex.trim();
  const withHash = clean.startsWith('#') ? clean : `#${clean}`;
  return isValidHexColor(withHash) ? withHash.toUpperCase() : fallback;
}

function escapeWifiField(val = '') {
  return String(val).replace(/([\\;,:"])/g, '\\$1');
}

export function buildQrPayload(type, data) {
  switch (type) {
    case 'website': {
      let url = String(data.url || '').trim();
      if (!url) throw new Error('Website manzili kiritilmadi.');
      if (!/^https?:\/\//i.test(url)) {
        url = `https://${url}`;
      }
      return { payload: url, title: url.replace(/^https?:\/\//i, '').slice(0, 60) };
    }
    case 'text': {
      const text = String(data.text || '').trim();
      if (!text) throw new Error('Matn bo‘sh bo‘lishi mumkin emas.');
      return { payload: text, title: text.slice(0, 50) };
    }
    case 'wifi': {
      const ssid = String(data.ssid || '').trim();
      const password = String(data.password || '');
      const encryption = ['WPA', 'WEP', 'nopass'].includes(data.encryption) ? data.encryption : 'WPA';
      const hidden = Boolean(data.hidden);
      if (!ssid) throw new Error('Wi-Fi tarmoq nomi (SSID) kiritilmadi.');
      const encType = encryption === 'nopass' ? 'nopass' : encryption;
      const passPart = encryption === 'nopass' ? '' : `;P:${escapeWifiField(password)}`;
      const payload = `WIFI:T:${encType};S:${escapeWifiField(ssid)}${passPart};H:${hidden ? 'true' : 'false'};;`;
      return { payload, title: `Wi-Fi: ${ssid}` };
    }
    case 'phone': {
      const raw = String(data.phone || '').trim();
      const cleaned = raw.replace(/[^\d+]/g, '');
      if (cleaned.length < 5) throw new Error('Telefon raqami noto‘g‘ri formatda.');
      return { payload: `tel:${cleaned}`, title: `Tel: ${cleaned}` };
    }
    case 'email': {
      const to = String(data.to || '').trim();
      if (!to || !to.includes('@')) throw new Error('Email manzili noto‘g‘ri.');
      const params = new URLSearchParams();
      if (data.subject) params.set('subject', String(data.subject).trim());
      if (data.body) params.set('body', String(data.body).trim());
      const qs = params.toString();
      return {
        payload: `mailto:${to}${qs ? `?${qs}` : ''}`,
        title: `Email: ${to}`,
      };
    }
    case 'telegram': {
      let handle = String(data.username || '').trim();
      if (!handle) throw new Error('Telegram username yoki havola kiritilmadi.');
      handle = handle.replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '').replace(/^@/, '').trim();
      if (!handle) throw new Error('Telegram username noto‘g‘ri.');
      return { payload: `https://t.me/${handle}`, title: `Telegram: @${handle}` };
    }
    case 'contact': {
      const fullName = String(data.fullName || '').trim();
      const phone = String(data.phone || '').trim();
      const email = String(data.email || '').trim();
      const org = String(data.org || '').trim();
      if (!fullName || !phone) throw new Error('Ism va telefon raqami majburiy.');
      const parts = fullName.split(/\s+/);
      const firstName = parts[0] || '';
      const lastName = parts.slice(1).join(' ');
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `N:${lastName};${firstName};;;`,
        `FN:${fullName}`,
        `TEL;TYPE=CELL:${phone}`,
      ];
      if (email) lines.push(`EMAIL:${email}`);
      if (org) lines.push(`ORG:${org}`);
      lines.push('END:VCARD');
      return { payload: lines.join('\n'), title: `Kontakt: ${fullName}` };
    }
    case 'location': {
      const lat = Number(data.lat);
      const lng = Number(data.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        throw new Error('Kenglik (-90..90) va uzunlik (-180..180) koordinatalari noto‘g‘ri.');
      }
      const latFixed = lat.toFixed(6);
      const lngFixed = lng.toFixed(6);
      return {
        payload: `geo:${latFixed},${lngFixed}`,
        title: `Joylashuv: ${latFixed}, ${lngFixed}`,
      };
    }
    case 'image':
    case 'video':
    case 'file': {
      let url = String(data.url || '').trim();
      if (!url) throw new Error('Media fayl yoki havola kiritilmadi.');
      if (!/^https?:\/\//i.test(url)) {
        url = `https://${url}`;
      }
      const prefix = type === 'image' ? 'Rasm' : type === 'video' ? 'Video' : 'Fayl';
      const label = data.name ? `${prefix}: ${String(data.name).slice(0, 48)}` : `${prefix}: ${url.replace(/^https?:\/\//i, '').slice(0, 48)}`;
      return { payload: url, title: label };
    }
    default:
      throw new Error('Noma’lum QR turi.');
  }
}

function isFinderZone(r, c, n) {
  const inTopLeft = r < 7 && c < 7;
  const inTopRight = r < 7 && c >= n - 7;
  const inBottomLeft = r >= n - 7 && c < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function renderFinderEye(x, y, shape, fgColor, bgColor) {
  if (shape === 'dots' || shape === 'rounded' || shape === 'classy') {
    const outerRx = 0.65;
    const innerRx = 0.4;
    const dotRx = shape === 'dots' ? 0.6 : 0.35;
    return [
      `<rect x="${x}" y="${y}" width="7" height="7" rx="${outerRx}" fill="${fgColor}" />`,
      `<rect x="${x + 1}" y="${y + 1}" width="5" height="5" rx="${innerRx}" fill="${bgColor}" />`,
      `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="${dotRx}" fill="${fgColor}" />`,
    ].join('');
  }
  return [
    `<rect x="${x}" y="${y}" width="7" height="7" fill="${fgColor}" />`,
    `<rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="${bgColor}" />`,
    `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="${fgColor}" />`,
  ].join('');
}

/**
 * @param {object} opts
 * @param {string} opts.payload
 * @param {string} [opts.fgColor]
 * @param {string} [opts.bgColor]
 * @param {string} [opts.shape]
 * @param {string} [opts.format]
 * @param {Buffer|null} [opts.logoBuffer]
 * @param {number} [opts.sizePx]
 */
export async function generateQrAsset({
  payload,
  fgColor = '#0F172A',
  bgColor = '#FFFFFF',
  shape = 'square',
  format = 'png',
  logoBuffer = null,
  sizePx = 900,
}) {
  const fg = normalizeHex(fgColor, '#0F172A');
  const bg = normalizeHex(bgColor, '#FFFFFF');
  const safeShape = QR_SHAPES[shape] ? shape : 'square';
  const safeFormat = ['png', 'jpg', 'svg'].includes(format) ? format : 'png';
  const hasLogo = Boolean(logoBuffer && logoBuffer.length > 0);

  const qr = QRCode.create(payload, {
    errorCorrectionLevel: hasLogo || safeShape === 'dots' || safeShape === 'diamond' ? 'H' : 'M',
  });

  const n = qr.modules.size;
  const quiet = 4;
  const totalModules = n + quiet * 2;
  const center = n / 2;
  // Reserve <= 19% of QR module width in center when logo is attached (well within ECL 'H' 30% recovery)
  const cutoutHalf = hasLogo ? Math.max(2.0, n * 0.095) : 0;

  const isDark = (r, c) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return false;
    return Boolean(qr.modules.data[r * n + c]);
  };

  const inLogoCutout = (r, c) => {
    if (!hasLogo) return false;
    return Math.abs(r + 0.5 - center) < cutoutHalf && Math.abs(c + 0.5 - center) < cutoutHalf;
  };

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} ${totalModules}" width="${sizePx}" height="${sizePx}" shape-rendering="geometricPrecision">`
  );
  parts.push(`<rect width="${totalModules}" height="${totalModules}" fill="${bg}" />`);

  // Render the 3 finder eyes cleanly
  parts.push(renderFinderEye(quiet, quiet, safeShape, fg, bg));
  parts.push(renderFinderEye(quiet + n - 7, quiet, safeShape, fg, bg));
  parts.push(renderFinderEye(quiet, quiet + n - 7, safeShape, fg, bg));

  // Render data modules
  let squarePath = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (isFinderZone(r, c, n)) continue;
      if (inLogoCutout(r, c)) continue;
      if (!isDark(r, c)) continue;

      const x = quiet + c;
      const y = quiet + r;

      if (safeShape === 'square') {
        squarePath += `M${x},${y}h1v1h-1z`;
      } else if (safeShape === 'rounded') {
        parts.push(`<rect x="${x + 0.03}" y="${y + 0.03}" width="0.94" height="0.94" rx="0.28" fill="${fg}" />`);
      } else if (safeShape === 'dots') {
        parts.push(`<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.47" fill="${fg}" />`);
      } else if (safeShape === 'diamond') {
        parts.push(
          `<polygon points="${x + 0.5},${y + 0.02} ${x + 0.8},${y + 0.2} ${x + 0.98},${y + 0.5} ${x + 0.8},${y + 0.8} ${x + 0.5},${y + 0.98} ${x + 0.2},${y + 0.8} ${x + 0.02},${y + 0.5} ${x + 0.2},${y + 0.2}" fill="${fg}" />`
        );
      } else if (safeShape === 'classy') {
        const up = isDark(r - 1, c) && !isFinderZone(r - 1, c, n) && !inLogoCutout(r - 1, c);
        const down = isDark(r + 1, c) && !isFinderZone(r + 1, c, n) && !inLogoCutout(r + 1, c);
        const left = isDark(r, c - 1) && !isFinderZone(r, c - 1, n) && !inLogoCutout(r, c - 1);
        const right = isDark(r, c + 1) && !isFinderZone(r, c + 1, n) && !inLogoCutout(r, c + 1);
        parts.push(`<rect x="${x + 0.03}" y="${y + 0.03}" width="0.94" height="0.94" rx="0.26" fill="${fg}" />`);
        if (right) parts.push(`<rect x="${x + 0.5}" y="${y + 0.03}" width="0.53" height="0.94" fill="${fg}" />`);
        if (down) parts.push(`<rect x="${x + 0.03}" y="${y + 0.5}" width="0.94" height="0.53" fill="${fg}" />`);
        if (left && up) parts.push(`<rect x="${x}" y="${y}" width="0.5" height="0.5" fill="${fg}" />`);
      }
    }
  }

  if (squarePath) {
    parts.push(`<path d="${squarePath}" fill="${fg}" />`);
  }

  let processedLogoBase64 = null;
  let processedLogoPng = null;

  if (hasLogo) {
    const targetLogoPx = Math.round(sizePx * 0.19);
    const radius = Math.round(targetLogoPx * 0.16);
    const maskSvg = Buffer.from(
      `<svg width="${targetLogoPx}" height="${targetLogoPx}"><rect x="0" y="0" width="${targetLogoPx}" height="${targetLogoPx}" rx="${radius}" ry="${radius}" fill="#fff"/></svg>`
    );

    processedLogoPng = await sharp(logoBuffer)
      .resize(targetLogoPx, targetLogoPx, { fit: 'cover' })
      .composite([{ input: maskSvg, blend: 'dest-in' }])
      .png()
      .toBuffer();

    processedLogoBase64 = processedLogoPng.toString('base64');

    // Also embed clean badge & logo inside SVG so SVG download includes the logo!
    const badgeStart = quiet + center - cutoutHalf;
    const badgeSpan = cutoutHalf * 2;
    const logoSpan = badgeSpan * 0.82;
    const logoStart = quiet + center - logoSpan / 2;
    parts.push(
      `<rect x="${badgeStart.toFixed(2)}" y="${badgeStart.toFixed(2)}" width="${badgeSpan.toFixed(2)}" height="${badgeSpan.toFixed(2)}" rx="${(badgeSpan * 0.18).toFixed(2)}" fill="${bg}" />`
    );
    parts.push(
      `<image href="data:image/png;base64,${processedLogoBase64}" x="${logoStart.toFixed(2)}" y="${logoStart.toFixed(2)}" width="${logoSpan.toFixed(2)}" height="${logoSpan.toFixed(2)}" />`
    );
  }

  parts.push('</svg>');
  const svgString = parts.join('');

  if (safeFormat === 'svg') {
    return {
      buffer: Buffer.from(svgString, 'utf-8'),
      mimeType: 'image/svg+xml',
      extension: 'svg',
      svgString,
      logoBase64: processedLogoBase64,
    };
  }

  // Render high-res PNG via Sharp from the SVG
  let pngBuffer = await sharp(Buffer.from(svgString)).png({ compressionLevel: 9 }).toBuffer();

  if (safeFormat === 'jpg') {
    const jpgBuffer = await sharp(pngBuffer).flatten({ background: bg }).jpeg({ quality: 95 }).toBuffer();
    return {
      buffer: jpgBuffer,
      mimeType: 'image/jpeg',
      extension: 'jpg',
      svgString,
      logoBase64: processedLogoBase64,
    };
  }

  return {
    buffer: pngBuffer,
    mimeType: 'image/png',
    extension: 'png',
    svgString,
    logoBase64: processedLogoBase64,
  };
}
