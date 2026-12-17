# QR Master — Telegram Bot & QR Studiya

Node.js, JavaScript, Telegraf.js, `qrcode`, Sharp, `jsQR` va SQLite (`better-sqlite3`) asosida qurilgan professional o‘zbek tilidagi Telegram bot va web boshqaruv studiyasi.

## Imkoniyatlar
- **8 xil QR turi:** Website, Matn, Wi-Fi, Telefon, Email, Telegram, Kontakt (vCard 3.0) va Joylashuv (Geo).
- **Dizayn sozlamalari:** QR rangi, fon rangi (palitra va maxsus HEX), 5 xil nuqta shakli (`square`, `rounded`, `dots`, `diamond`, `classy`).
- **Markaziy logo:** QR kod markaziga logotip joylashtirish (Error Correction Level `H`).
- **Eksport formatlari:** PNG, JPG va vektor SVG.
- **QR Skaner:** Istalgan QR rasmni yuborib, ichidagi ma’lumotni avtomatik aniqlash.
- **Tarix va Qayta yuklab olish:** Barcha QR kodlar SQLite bazasida saqlanadi.
- **Admin panel:** Statistika, foydalanuvchilarni boshqarish (bloklash/ochish) va barcha foydalanuvchilarga e’lon (Broadcast) yuborish.

## Ishga tushirish

1. Paketlarni o‘rnating:
   ```bash
   npm install
   ```

2. `.env.example` faylidan nusxa olib `.env` yarating va Telegram tokenni kiriting:
   ```env
   BOT_TOKEN="123456789:ABCDEF..."
   ADMIN_IDS="123456789"
   PORT=3000
   DB_PATH="./data/qrmaster.db"
   ```

3. Ishga tushirish usullari:
   - **Faqat Telegram botni 24/7 ishga tushirish:**
     ```bash
     npm run bot
     ```
   - **Web Studiya + Telegram botni birga ishga tushirish (Development):**
     ```bash
     npm run dev
     ```
   - **Production build va ishga tushirish:**
     ```bash
     npm run build
     npm start
     ```

## 24/7 Hosting
- `GET /health` endpointi orqali UptimeRobot, Railway, Render yoki Docker healthcheck ulashingiz mumkin.
- PM2 orqali botni doimiy ushlab turish: `pm2 start bot.js --name qr-master-bot`
