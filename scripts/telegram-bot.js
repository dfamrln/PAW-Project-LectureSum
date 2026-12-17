// Menjalankan bot Telegram (Long Polling):  npm run bot
// Jalankan di terminal terpisah dari "npm start". Hanya satu proses bot yang boleh aktif untuk satu token.
require('dotenv').config();
const sequelize = require('../config/appConfig');
require('../models/materiModel'); // memuat model User dan Materi
const telegram = require('../services/telegram.service');
const bot = require('../services/telegramBot');

(async () => {
    if (!telegram.terkonfigurasi()) {
        console.error('Isi TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID di file .env dulu (lihat .env.example).');
        process.exitCode = 1;
        return;
    }

    try {
        await sequelize.authenticate();
    } catch (error) {
        console.error('Koneksi database gagal:', error.message);
        process.exitCode = 1;
        return;
    }

    const polling = bot.mulaiPolling();
    const berhenti = () => { console.log('\n[Telegram] Menghentikan bot...'); polling.berhenti(); };
    process.on('SIGINT', berhenti);
    process.on('SIGTERM', berhenti);

    const hasil = await polling.selesai;
    await sequelize.close();
    if (hasil === 'konflik' || hasil === 'token-ditolak') process.exitCode = 1;
})();
