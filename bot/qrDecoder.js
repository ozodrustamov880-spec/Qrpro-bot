import jsQR from 'jsqr';
import sharp from 'sharp';

async function tryDecodeRaw(imageBuffer, transform) {
  let pipeline = sharp(imageBuffer).flatten({ background: '#ffffff' });
  if (transform === 'normalized') {
    pipeline = pipeline.resize({ width: 900, withoutEnlargement: false }).normalize();
  } else if (transform === 'threshold') {
    pipeline = pipeline.resize({ width: 900, withoutEnlargement: false }).threshold(190);
  } else if (transform === 'soft') {
    pipeline = pipeline.resize({ width: 280, withoutEnlargement: false }).normalize();
  }
  const pngBuf = await pipeline.png().toBuffer();
  const { data, info } = await sharp(pngBuf)
    .removeAlpha()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const result = jsQR(new Uint8ClampedArray(data), info.width, info.height, {
    inversionAttempts: 'attemptBoth',
  });
  return result ? result.data : null;
}

export function classifyDecodedPayload(rawText) {
  const text = String(rawText || '').trim();

  if (/^WIFI:/i.test(text)) {
    const getField = (key) => {
      const m = text.match(new RegExp(`${key}:((?:\\\\.|[^;])*)`, 'i'));
      return m ? m[1].replace(/\\([\\;,:"])/g, '$1') : '';
    };
    return {
      type: 'wifi',
      label: 'Wi-Fi tarmoq',
      raw: text,
      details: {
        ssid: getField('S'),
        password: getField('P') || 'Parolsiz',
        encryption: getField('T') || 'WPA',
        hidden: getField('H') === 'true' ? 'Ha' : 'Yo‘q',
      },
    };
  }

  if (/^BEGIN:VCARD/i.test(text)) {
    const getLine = (prefix) => {
      const m = text.match(new RegExp(`^${prefix}[^:]*:(.+)$`, 'im'));
      return m ? m[1].trim() : '';
    };
    return {
      type: 'contact',
      label: 'Kontakt (vCard)',
      raw: text,
      details: {
        fullName: getLine('FN') || getLine('N'),
        phone: getLine('TEL'),
        email: getLine('EMAIL'),
        org: getLine('ORG'),
      },
    };
  }

  if (/^geo:/i.test(text)) {
    const coords = text.replace(/^geo:/i, '').split('?')[0].split(',');
    const lat = coords[0]?.trim() || '';
    const lng = coords[1]?.trim() || '';
    return {
      type: 'location',
      label: 'Joylashuv (Geo)',
      raw: text,
      details: {
        lat,
        lng,
        mapsUrl: lat && lng ? `https://maps.google.com/?q=${lat},${lng}` : '',
      },
    };
  }

  if (/^mailto:/i.test(text)) {
    const [addrPart, queryPart] = text.replace(/^mailto:/i, '').split('?');
    const params = new URLSearchParams(queryPart || '');
    return {
      type: 'email',
      label: 'Email manzil',
      raw: text,
      details: {
        to: addrPart,
        subject: params.get('subject') || '',
        body: params.get('body') || '',
      },
    };
  }

  if (/^tel:/i.test(text)) {
    return {
      type: 'phone',
      label: 'Telefon raqam',
      raw: text,
      details: {
        phone: text.replace(/^tel:/i, ''),
      },
    };
  }

  if (/^https?:\/\/(t\.me|telegram\.me)\//i.test(text)) {
    return {
      type: 'telegram',
      label: 'Telegram havola',
      raw: text,
      details: { url: text },
    };
  }

  if (/^https?:\/\//i.test(text)) {
    return {
      type: 'website',
      label: 'Website havola',
      raw: text,
      details: { url: text },
    };
  }

  return {
    type: 'text',
    label: 'Matn',
    raw: text,
    details: { text },
  };
}

export async function decodeQrFromImage(imageBuffer) {
  const attempts = ['raw', 'normalized', 'threshold', 'soft'];
  for (const mode of attempts) {
    try {
      const decoded = await tryDecodeRaw(imageBuffer, mode);
      if (decoded) {
        return classifyDecodedPayload(decoded);
      }
    } catch {
      // Try next enhancement mode
    }
  }
  return null;
}
