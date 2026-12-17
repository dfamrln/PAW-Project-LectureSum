// services/telegramBot.js
// Bot Telegram untuk admin: menerima command lewat Long Polling dan membalas dengan data dari aplikasi.
//
// Long Polling: aplikasi memanggil getUpdates dengan timeout 30 detik. Telegram menahan permintaan itu sampai ada
// pesan baru (atau waktu habis), lalu aplikasi langsung meminta lagi. Tidak perlu alamat HTTPS publik.
// Hanya BOLEH ada satu proses polling per token. Telegram menjawab 409 jika ada dua, dan bot berhenti dengan pesan jelas.
const telegram = require('./telegram.service');
const statistik = require('./statistik.service');

const { bersihkan } = telegram;

const BANTUAN = [
    'Bot admin LectureSum',
    '',
    '/start - tampilkan pesan ini dan Chat ID Anda',
    '/bantuan - daftar perintah',
    '/statistik - jumlah pengguna, materi, dan ringkasan AI (admin)',
    '/materi - 5 materi terbaru (admin)'
].join('\n');

// Hanya chat yang terdaftar di TELEGRAM_CHAT_ID yang boleh memakai perintah administratif.
const diizinkan = (chatId) => {
    const { chatId: admin } = telegram.ambilKonfigurasi();
    return Boolean(admin) && String(chatId) === admin;
};

const balasStart = (chatId) => [
    BANTUAN,
    '',
    `Chat ID Anda: ${chatId}`,
    diizinkan(chatId) ? 'Anda terdaftar sebagai admin.' : 'Anda belum terdaftar sebagai admin, jadi perintah admin tidak dapat dipakai.'
].join('\n');

const balasStatistik = async () => {
    const s = await statistik.ambilRingkasan();
    return [
        'STATISTIK LECTURESUM',
        '',
        `Pengguna: ${s.pengguna} (admin ${s.admin}, nonaktif ${s.nonaktif})`,
        `Materi: ${s.materi}`,
        `Ringkasan AI: ${s.ringkasan}`,
        `Materi tanpa pemilik: ${s.tanpaPemilik}`
    ].join('\n');
};

const balasMateri = async () => {
    const daftar = await statistik.materiTerbaru(5);
    if (daftar.length === 0) return 'Belum ada materi.';
    const baris = daftar.map((m, i) => {
        const pemilik = m.pemilik ? m.pemilik.nama : 'tanpa pemilik';
        return `${i + 1}. ${bersihkan(m.judul, 80)} (${bersihkan(m.mata_kuliah, 50)}, pertemuan ${bersihkan(m.pertemuan, 5)}) oleh ${bersihkan(pemilik, 50)}${m.ringkasan ? ', ada ringkasan AI' : ''}`;
    });
    return ['MATERI TERBARU', '', ...baris].join('\n');
};

// Perintah administratif dicatat di sini. Perintah lain (start, bantuan) terbuka untuk siapa saja.
const PERINTAH_ADMIN = { statistik: balasStatistik, materi: balasMateri };

// Menentukan balasan untuk satu update. Mengembalikan {chatId, teks} atau null jika update tidak perlu dibalas.
const susunBalasan = async (update) => {
    const pesan = update && update.message;
    if (!pesan || typeof pesan.text !== 'string' || !pesan.chat) return null;

    const cocok = /^\/([A-Za-z0-9_]+)(?:@\w+)?(?:\s|$)/.exec(pesan.text);
    if (!cocok) return null; // bukan command: diabaikan
    const perintah = cocok[1].toLowerCase();
    const chatId = pesan.chat.id;

    if (perintah === 'start') return { chatId, teks: balasStart(chatId) };
    if (perintah === 'bantuan' || perintah === 'help') return { chatId, teks: BANTUAN };

    if (PERINTAH_ADMIN[perintah]) {
        if (!diizinkan(chatId)) return { chatId, teks: 'Perintah ini hanya untuk admin.' };
        try {
            return { chatId, teks: await PERINTAH_ADMIN[perintah]() };
        } catch (error) {
            console.error(`[Telegram] Perintah /${perintah} gagal:`, error && error.message);
            return { chatId, teks: 'Data tidak dapat diambil saat ini. Coba lagi nanti.' };
        }
    }
    return { chatId, teks: 'Perintah tidak dikenal. Kirim /bantuan untuk melihat daftar perintah.' };
};

const prosesUpdate = async (update) => {
    const balasan = await susunBalasan(update);
    if (balasan) await telegram.kirimPesan(balasan.chatId, balasan.teks);
    return balasan;
};

const tidur = (ms, sinyal) => new Promise((selesai) => {
    const timer = setTimeout(selesai, ms);
    if (sinyal) sinyal.addEventListener('abort', () => { clearTimeout(timer); selesai(); }, { once: true });
});

let sedangPolling = false;

// Menjalankan Long Polling. Mengembalikan {selesai: Promise, berhenti()}.
const mulaiPolling = ({ timeoutDetik = 30, jedaGagalMs = 3000, log = console.log } = {}) => {
    if (sedangPolling) throw new Error('Polling sudah berjalan di proses ini.');
    sedangPolling = true;

    const pengendali = new AbortController();
    let offset = 0;

    const jalankan = async () => {
        try {
            // Mode webhook dan polling tidak bisa dipakai bersamaan, jadi webhook (jika ada) dimatikan dulu.
            try { await telegram.panggilApi('deleteWebhook', {}, { signal: pengendali.signal }); } catch (error) {
                if (error.code === 'TELEGRAM_AUTH') { log('[Telegram] Token ditolak Telegram. Periksa TELEGRAM_BOT_TOKEN.'); return 'token-ditolak'; }
            }
            log('[Telegram] Bot aktif (Long Polling). Kirim /start ke bot.');

            while (!pengendali.signal.aborted) {
                try {
                    const updates = await telegram.panggilApi(
                        'getUpdates',
                        { offset, timeout: timeoutDetik, allowed_updates: ['message'] },
                        { timeoutMs: (timeoutDetik + 10) * 1000, signal: pengendali.signal }
                    );
                    for (const update of updates) {
                        offset = update.update_id + 1; // ditandai terbaca walau pemrosesannya gagal
                        try { await prosesUpdate(update); } catch (error) {
                            console.error('[Telegram] Gagal memproses pesan:', error && error.code ? error.code : (error && error.message));
                        }
                    }
                } catch (error) {
                    if (error.code === 'TELEGRAM_ABORTED') break;
                    if (error.code === 'TELEGRAM_CONFLICT') {
                        log('[Telegram] Ada proses bot lain yang memakai token yang sama. Hentikan salah satunya.');
                        return 'konflik';
                    }
                    if (error.code === 'TELEGRAM_AUTH') { log('[Telegram] Token ditolak Telegram. Periksa TELEGRAM_BOT_TOKEN.'); return 'token-ditolak'; }
                    console.error(`[Telegram] Polling gagal (${error.code || 'ERROR'}). Mencoba lagi...`);
                    await tidur(jedaGagalMs, pengendali.signal);
                }
            }
            return 'berhenti';
        } finally {
            sedangPolling = false;
        }
    };

    return { selesai: jalankan(), berhenti: () => pengendali.abort() };
};

module.exports = { BANTUAN, diizinkan, susunBalasan, prosesUpdate, mulaiPolling };
