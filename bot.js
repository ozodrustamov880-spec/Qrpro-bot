import 'dotenv/config';
import { startTelegramBot } from './bot/index.js';

async function main() {
  const res = await startTelegramBot();
  if (!res.started) {
    console.error(`Bot ishga tushmadi: ${res.reason}`);
    process.exit(1);
  }

  const shutdown = () => {
    console.log('Bot to‘xtatilmoqda...');
    res.bot.stop('SIGTERM');
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main();
