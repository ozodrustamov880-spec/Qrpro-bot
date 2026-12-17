import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import { ZipArchive } from 'archiver';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  deleteHistoryItem,
  getAdminStats,
  getAllActiveUserIds,
  getAllHistory,
  getAllUsers,
  getHistoryItemById,
  getMediaByToken,
  getUser,
  incrementMediaViews,
  logScan,
  saveMediaFile,
  saveQrHistory,
  toggleUserBan,
  upsertUser,
} from './bot/database.js';
import {
  buildQrPayload,
  generateQrAsset,
  getPublicBaseUrl,
  saveMediaBufferToDisk,
} from './bot/qrService.js';
import { decodeQrFromImage } from './bot/qrDecoder.js';
import { startTelegramBot } from './bot/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 35 * 1024 * 1024 },
});

function escapeHtmlSafe(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseBase64Buffer(base64Input?: string | null): Buffer | null {
  if (!base64Input) return null;
  const cleaned = String(base64Input).replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  if (!cleaned) return null;
  return Buffer.from(cleaned, 'base64');
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Ensure default web studio user exists in SQLite
  upsertUser({
    id: 'web_studio',
    username: 'web_studio',
    first_name: 'Web Studiya',
    last_name: '',
  });

  // Start Telegram Bot if BOT_TOKEN is configured in .env
  let botStatus: {
    started: boolean;
    username?: string;
    firstName?: string;
    reason?: string;
    bot?: any;
  } = { started: false, reason: 'Ishga tushirilmoqda...' };

  botStatus = await startTelegramBot();

  // Health endpoint for 24/7 hosting monitors (UptimeRobot, Render, Railway, Docker)
  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      uptime: Math.round(process.uptime()),
      botConnected: botStatus.started,
      botUsername: botStatus.username || null,
    });
  });

  // Download full source code as ZIP (excluding secrets, node_modules, dist, and local db)
  app.get('/api/download-zip', (_req, res) => {
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="qr-master-bot.zip"');

    const archive = new (ZipArchive as any)({ zlib: { level: 9 } });
    archive.on('error', (err: any) => {
      console.error('[ZIP Xatolik]', err);
      if (!res.headersSent) {
        res.status(500).json({ ok: false, error: 'ZIP arxiv yaratishda xatolik' });
      }
    });

    archive.pipe(res);

    const rootDir = process.cwd();
    const filesToInclude = [
      '.env.example',
      '.gitignore',
      'README.md',
      'bot.js',
      'index.html',
      'metadata.json',
      'package.json',
      'server.ts',
      'tsconfig.json',
      'vite.config.ts',
    ];

    for (const file of filesToInclude) {
      const fullPath = path.join(rootDir, file);
      if (fs.existsSync(fullPath)) {
        archive.file(fullPath, { name: file });
      }
    }

    const dirsToInclude = ['bot', 'src'];
    for (const dir of dirsToInclude) {
      const fullDir = path.join(rootDir, dir);
      if (fs.existsSync(fullDir)) {
        archive.directory(fullDir, dir);
      }
    }

    archive.finalize();
  });

  app.get('/api/bot-status', (_req, res) => {
    res.json({
      connected: botStatus.started,
      username: botStatus.username || null,
      firstName: botStatus.firstName || null,
      reason: botStatus.started ? null : botStatus.reason || 'BOT_TOKEN .env faylida topilmadi',
      adminConfigured: Boolean((process.env.ADMIN_IDS || '').trim()),
    });
  });

  // Live QR preview & generation
  app.post('/api/qr/preview', async (req, res) => {
    try {
      const { qrType, data, fgColor, bgColor, shape, logoBase64 } = req.body || {};
      const { payload, title } = buildQrPayload(qrType, data || {});
      const logoBuffer = parseBase64Buffer(logoBase64);
      const pngAsset = await generateQrAsset({
        payload,
        fgColor,
        bgColor,
        shape,
        format: 'png',
        logoBuffer,
        sizePx: 720,
      });

      res.json({
        ok: true,
        title,
        payload,
        svgString: pngAsset.svgString,
        pngBase64: `data:image/png;base64,${pngAsset.buffer.toString('base64')}`,
      });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'QR yaratishda xatolik' });
    }
  });

  app.post('/api/qr/generate', async (req, res) => {
    try {
      const {
        qrType,
        data,
        fgColor = '#0F172A',
        bgColor = '#FFFFFF',
        shape = 'square',
        format = 'png',
        logoBase64 = null,
        userId = 'web_studio',
      } = req.body || {};

      if (userId !== 'web_studio') {
        upsertUser({ id: userId, username: userId, first_name: 'Simulator', last_name: '' });
      }

      const { payload, title } = buildQrPayload(qrType, data || {});
      const logoBuffer = parseBase64Buffer(logoBase64);
      const asset = await generateQrAsset({
        payload,
        fgColor,
        bgColor,
        shape,
        format,
        logoBuffer,
        sizePx: 900,
      });

      // Also build PNG preview for immediate display even when format is svg
      const previewPng =
        format === 'png'
          ? asset.buffer
          : (
              await generateQrAsset({
                payload,
                fgColor,
                bgColor,
                shape,
                format: 'png',
                logoBuffer,
                sizePx: 600,
              })
            ).buffer;

      const saved = saveQrHistory({
        userId,
        qrType,
        title,
        payload,
        fgColor,
        bgColor,
        shape,
        hasLogo: Boolean(logoBuffer),
        format,
        logoBase64: asset.logoBase64 || null,
      });

      res.json({
        ok: true,
        item: saved,
        svgString: asset.svgString,
        pngBase64: `data:image/png;base64,${previewPng.toString('base64')}`,
      });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'QR saqlashda xatolik' });
    }
  });

  app.get('/api/qr/download/:id/:format', async (req, res) => {
    try {
      const { id, format } = req.params;
      if (!['png', 'jpg', 'svg'].includes(format)) {
        res.status(400).json({ ok: false, error: 'Noto‘g‘ri format' });
        return;
      }
      const item = getHistoryItemById(id);
      if (!item) {
        res.status(404).json({ ok: false, error: 'QR kod topilmadi' });
        return;
      }
      const logoBuffer = item.logo_base64 ? Buffer.from(item.logo_base64, 'base64') : null;
      const asset = await generateQrAsset({
        payload: item.payload,
        fgColor: item.fg_color,
        bgColor: item.bg_color,
        shape: item.shape,
        format,
        logoBuffer,
        sizePx: 1000,
      });

      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="qrmaster_${item.id}.${asset.extension}"`);
      res.send(asset.buffer);
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Yuklab olishda xatolik' });
    }
  });

  // Decode uploaded QR image
  app.post('/api/qr/decode', upload.single('image'), async (req, res) => {
    try {
      let buffer: Buffer | null = req.file?.buffer || null;
      if (!buffer && req.body?.imageBase64) {
        buffer = parseBase64Buffer(req.body.imageBase64);
      }
      if (!buffer) {
        res.status(400).json({ ok: false, error: 'Rasm fayli yuborilmadi.' });
        return;
      }
      const decoded = await decodeQrFromImage(buffer);
      if (!decoded) {
        res.status(422).json({
          ok: false,
          error: 'Rasmdan QR kod aniqlanmadi. Tiniqroq QR kod rasmini yuklab ko‘ring.',
        });
        return;
      }
      const userId = req.body?.userId || 'web_studio';
      upsertUser({ id: userId, username: userId, first_name: 'Web Studiya', last_name: '' });
      logScan(userId, decoded.type, decoded.raw);
      res.json({ ok: true, decoded });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Skanerlashda xatolik' });
    }
  });

  // Media upload for Image, Video, Audio, and File QR codes
  app.post('/api/media/upload', upload.single('file'), (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ ok: false, error: 'Media fayl yuborilmadi.' });
        return;
      }
      const mime = file.mimetype || 'application/octet-stream';
      const parts = (file.originalname || '').split('.');
      const ext = parts.length > 1 ? parts.pop() : mime.split('/')[1] || 'bin';
      const mediaType = mime.startsWith('image/')
        ? 'image'
        : mime.startsWith('video/')
          ? 'video'
          : mime.startsWith('audio/')
            ? 'audio'
            : 'file';

      const userId = String(req.body?.userId || 'web_studio');
      upsertUser({ id: userId, username: userId, first_name: 'Web Studiya', last_name: '' });

      const savedDisk = saveMediaBufferToDisk(file.buffer, ext);
      saveMediaFile({
        token: savedDisk.token,
        userId,
        mediaType,
        originalName: file.originalname || `${mediaType}.${ext}`,
        mimeType: mime,
        fileSize: savedDisk.fileSize,
        filePath: savedDisk.filePath,
      });

      const baseUrl = getPublicBaseUrl(req);
      res.json({
        ok: true,
        token: savedDisk.token,
        url: `${baseUrl}/m/${savedDisk.token}`,
        mediaType,
        originalName: file.originalname,
        fileSize: savedDisk.fileSize,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Faylni saqlashda xatolik' });
    }
  });

  // Stream raw media with HTTP Range support for video/audio playback
  app.get('/m/:token/raw', (req, res) => {
    const item = getMediaByToken(req.params.token);
    if (!item || !fs.existsSync(item.file_path)) {
      res.status(404).send('Fayl topilmadi');
      return;
    }

    const stat = fs.statSync(item.file_path);
    const fileSize = stat.size;
    const range = req.headers.range;
    res.setHeader('Content-Type', item.mime_type || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      if (isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Content-Length': chunkSize,
      });
      fs.createReadStream(item.file_path, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Length': fileSize });
      fs.createReadStream(item.file_path).pipe(res);
    }
  });

  // Public HTML5 media viewer page opened when someone scans an Image/Video/File QR code
  app.get('/m/:token', (req, res) => {
    const item = getMediaByToken(req.params.token);
    if (!item || !fs.existsSync(item.file_path)) {
      res.status(404).send(`<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fayl topilmadi</title></head><body style="font-family:sans-serif;display:grid;place-items:center;min-height:100vh;background:#f8fafc;color:#0f172a;margin:0"><div style="text-align:center;padding:24px"><h2>Fayl topilmadi</h2><p style="color:#64748b">Ushbu havola mavjud emas yoki o‘chirilgan.</p></div></body></html>`);
      return;
    }

    incrementMediaViews(item.token);
    const rawUrl = `/m/${encodeURIComponent(item.token)}/raw`;
    const safeName = escapeHtmlSafe(item.original_name);
    const sizeKb = (Number(item.file_size || 0) / 1024).toFixed(1);
    const sizeLabel = Number(item.file_size || 0) > 1024 * 1024
      ? `${(Number(item.file_size) / (1024 * 1024)).toFixed(2)} MB`
      : `${sizeKb} KB`;

    let mediaElement = `<div style="padding:36px 20px;text-align:center;color:#475569;background:#f1f5f9;border-radius:12px"><p style="margin:0;font-weight:600;color:#0f172a">${safeName}</p><p style="margin:6px 0 0;font-size:13px">${sizeLabel}</p></div>`;
    if (item.media_type === 'image') {
      mediaElement = `<img src="${rawUrl}" alt="${safeName}" style="max-width:100%;max-height:70vh;border-radius:12px;display:block;margin:0 auto;object-fit:contain;background:#f8fafc" />`;
    } else if (item.media_type === 'video') {
      mediaElement = `<video src="${rawUrl}" controls playsinline preload="metadata" style="width:100%;max-height:70vh;border-radius:12px;background:#000"></video>`;
    } else if (item.media_type === 'audio') {
      mediaElement = `<div style="padding:28px 20px;background:#f1f5f9;border-radius:12px;text-align:center"><p style="margin:0 0 14px;font-weight:600;color:#0f172a">${safeName}</p><audio src="${rawUrl}" controls style="width:100%"></audio></div>`;
    }

    res.send(`<!doctype html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeName} — QR Master Media</title>
</head>
<body style="margin:0;min-height:100vh;background:#f8fafc;color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box">
  <main style="width:100%;max-width:720px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:20px;box-sizing:border-box">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;flex-wrap:wrap">
      <div>
        <div style="font-size:16px;font-weight:700;word-break:break-word">${safeName}</div>
        <div style="font-size:12px;color:#64748b;margin-top:2px">${sizeLabel} · QR Master</div>
      </div>
      <a href="${rawUrl}" download="${safeName}" style="display:inline-block;background:#1d4ed8;color:#fff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 16px;border-radius:8px">Yuklab olish</a>
    </div>
    ${mediaElement}
  </main>
</body>
</html>`);
  });

  // History endpoints
  app.get('/api/history', (req, res) => {
    const limit = Math.min(Number(req.query.limit || 40), 100);
    const offset = Math.max(Number(req.query.offset || 0), 0);
    const type = String(req.query.type || 'all');
    const search = String(req.query.search || '').trim();
    const data = getAllHistory({ limit, offset, type, search });
    res.json({ ok: true, ...data });
  });

  app.delete('/api/history/:id', (req, res) => {
    const ok = deleteHistoryItem(req.params.id);
    res.json({ ok });
  });

  // Admin endpoints
  app.get('/api/admin/stats', (_req, res) => {
    res.json({ ok: true, stats: getAdminStats() });
  });

  app.get('/api/admin/users', (req, res) => {
    const limit = Math.min(Number(req.query.limit || 50), 100);
    const offset = Math.max(Number(req.query.offset || 0), 0);
    const search = String(req.query.search || '').trim();
    res.json({ ok: true, ...getAllUsers({ limit, offset, search }) });
  });

  app.post('/api/admin/users/:id/ban', (req, res) => {
    const user = getUser(req.params.id);
    if (!user) {
      res.status(404).json({ ok: false, error: 'Foydalanuvchi topilmadi' });
      return;
    }
    const updated = toggleUserBan(req.params.id, !user.is_banned);
    res.json({ ok: true, user: updated });
  });

  app.post('/api/admin/broadcast', async (req, res) => {
    const message = String(req.body?.message || '').trim();
    if (!message) {
      res.status(400).json({ ok: false, error: 'Xabar matni bo‘sh' });
      return;
    }
    if (!botStatus.started || !botStatus.bot) {
      res.status(400).json({
        ok: false,
        error: 'Telegram bot ulanmagan (.env faylida BOT_TOKEN ni kiriting).',
      });
      return;
    }
    const userIds = getAllActiveUserIds();
    let sent = 0;
    let failed = 0;
    for (const uid of userIds) {
      try {
        await botStatus.bot.telegram.sendMessage(uid, message);
        sent++;
      } catch {
        failed++;
      }
    }
    res.json({ ok: true, sent, failed, total: userIds.length });
  });

  // Vite middleware in development, static dist in production
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[QR Master Server] http://0.0.0.0:${PORT} manzilida ishga tushdi`);
  });

  const shutdown = () => {
    console.log('Server to‘xtatilmoqda...');
    if (botStatus.started && botStatus.bot) {
      botStatus.bot.stop('SIGTERM');
    }
    server.close(() => process.exit(0));
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

createServer().catch((err) => {
  console.error('Serverni ishga tushirishda xatolik:', err);
  process.exit(1);
});
