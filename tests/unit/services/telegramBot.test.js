import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);
const telegram = nodeRequire('../../../services/telegram.service');
const statistik = nodeRequire('../../../services/statistik.service');
const bot = nodeRequire('../../../services/telegramBot');

const ADMIN = 555;
const pesan = (teks, chatId = ADMIN) => ({ update_id: 1, message: { text: teks, chat: { id: chatId } } });

beforeEach(() => {
    process.env.TELEGRAM_BOT_TOKEN = '123:token';
    process.env.TELEGRAM_CHAT_ID = String(ADMIN);
});
afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
});

describe('diizinkan', () => {
    it('hanya chat id admin', () => {
        expect(bot.diizinkan(ADMIN)).toBe(true);
        expect(bot.diizinkan('555')).toBe(true);
        expect(bot.diizinkan(556)).toBe(false);
    });
    it('tanpa TELEGRAM_CHAT_ID tidak ada yang diizinkan', () => {
        process.env.TELEGRAM_CHAT_ID = '';
        expect(bot.diizinkan(ADMIN)).toBe(false);
        expect(bot.diizinkan('')).toBe(false);
    });
});

describe('susunBalasan: perintah terbuka', () => {
    it('/start dari admin: bantuan, Chat ID, dan status admin', async () => {
        const hasil = await bot.susunBalasan(pesan('/start'));
        expect(hasil.chatId).toBe(ADMIN);
        expect(hasil.teks).toContain('/statistik');
        expect(hasil.teks).toContain('Chat ID Anda: 555');
        expect(hasil.teks).toContain('terdaftar sebagai admin');
    });

    it('/start dari orang lain: tetap dijawab, dengan Chat ID dan catatan belum terdaftar', async () => {
        const hasil = await bot.susunBalasan(pesan('/start', 999));
        expect(hasil.teks).toContain('Chat ID Anda: 999');
        expect(hasil.teks).toContain('belum terdaftar sebagai admin');
    });

    it('/bantuan dan /help', async () => {
        expect((await bot.susunBalasan(pesan('/bantuan'))).teks).toBe(bot.BANTUAN);
        expect((await bot.susunBalasan(pesan('/help'))).teks).toBe(bot.BANTUAN);
    });

    it('format dengan nama bot dan argumen: /start@lecturesum_bot halo', async () => {
        expect((await bot.susunBalasan(pesan('/start@lecturesum_bot halo'))).teks).toContain('Chat ID Anda');
    });

    it('huruf besar tidak masalah', async () => {
        expect((await bot.susunBalasan(pesan('/BANTUAN'))).teks).toBe(bot.BANTUAN);
    });
});

describe('susunBalasan: perintah admin mengambil data aplikasi', () => {
    it('/statistik dari admin: angka dari service statistik', async () => {
        const ambil = vi.spyOn(statistik, 'ambilRingkasan').mockResolvedValue({ pengguna: 7, admin: 1, nonaktif: 2, materi: 12, ringkasan: 5, tanpaPemilik: 3 });
        const hasil = await bot.susunBalasan(pesan('/statistik'));
        expect(ambil).toHaveBeenCalledTimes(1);
        expect(hasil.teks).toContain('STATISTIK LECTURESUM');
        expect(hasil.teks).toContain('Pengguna: 7 (admin 1, nonaktif 2)');
        expect(hasil.teks).toContain('Materi: 12');
        expect(hasil.teks).toContain('Ringkasan AI: 5');
        expect(hasil.teks).toContain('Materi tanpa pemilik: 3');
    });

    it('/materi dari admin: daftar materi terbaru beserta pemilik', async () => {
        vi.spyOn(statistik, 'materiTerbaru').mockResolvedValue([
            { judul: 'Normalisasi', mata_kuliah: 'Basis Data', pertemuan: 4, ringkasan: '### r', pemilik: { nama: 'Budi' } },
            { judul: 'Routing', mata_kuliah: 'Web', pertemuan: 1, ringkasan: null, pemilik: null }
        ]);
        const { teks } = await bot.susunBalasan(pesan('/materi'));
        expect(teks).toContain('MATERI TERBARU');
        expect(teks).toContain('1. Normalisasi (Basis Data, pertemuan 4) oleh Budi, ada ringkasan AI');
        expect(teks).toContain('2. Routing (Web, pertemuan 1) oleh tanpa pemilik');
    });

    it('/materi tanpa data', async () => {
        vi.spyOn(statistik, 'materiTerbaru').mockResolvedValue([]);
        expect((await bot.susunBalasan(pesan('/materi'))).teks).toBe('Belum ada materi.');
    });

    it.each(['/statistik', '/materi'])('%s dari bukan admin: ditolak dan data TIDAK diambil', async (perintah) => {
        const ambil = vi.spyOn(statistik, 'ambilRingkasan');
        const terbaru = vi.spyOn(statistik, 'materiTerbaru');
        const hasil = await bot.susunBalasan(pesan(perintah, 999));
        expect(hasil.teks).toBe('Perintah ini hanya untuk admin.');
        expect(ambil).not.toHaveBeenCalled();
        expect(terbaru).not.toHaveBeenCalled();
    });

    it('database error: balasan ramah, detail tidak bocor', async () => {
        vi.spyOn(statistik, 'ambilRingkasan').mockRejectedValue(new Error('password authentication failed for user "postgres"'));
        const { teks } = await bot.susunBalasan(pesan('/statistik'));
        expect(teks).toBe('Data tidak dapat diambil saat ini. Coba lagi nanti.');
        expect(teks).not.toContain('postgres');
    });
});

describe('susunBalasan: input lain', () => {
    it('command tidak dikenal dijawab petunjuk', async () => {
        expect((await bot.susunBalasan(pesan('/hapussemua'))).teks).toContain('Perintah tidak dikenal');
    });

    it.each([
        ['teks biasa', pesan('halo bot')],
        ['update tanpa message', { update_id: 2, edited_message: {} }],
        ['pesan tanpa teks (foto)', { update_id: 3, message: { chat: { id: ADMIN }, photo: [] } }],
        ['update kosong', null],
        ['teks diawali spasi sebelum garis miring', pesan(' /statistik')]
    ])('%s: diabaikan', async (_nama, update) => {
        expect(await bot.susunBalasan(update)).toBeNull();
    });
});

describe('prosesUpdate', () => {
    it('mengirim balasan ke chat pengirim', async () => {
        const kirim = vi.spyOn(telegram, 'kirimPesan').mockResolvedValue({});
        await bot.prosesUpdate(pesan('/bantuan', 999));
        expect(kirim).toHaveBeenCalledWith(999, bot.BANTUAN);
    });

    it('update yang diabaikan tidak mengirim apa pun', async () => {
        const kirim = vi.spyOn(telegram, 'kirimPesan').mockResolvedValue({});
        await bot.prosesUpdate(pesan('halo'));
        expect(kirim).not.toHaveBeenCalled();
    });
});

// Telegram palsu untuk Long Polling: getUpdates mengembalikan giliran jawaban yang sudah disiapkan,
// lalu menahan permintaan (seperti long polling sungguhan) sampai dibatalkan.
const telegramPalsu = (giliran) => {
    const panggilan = [];
    const antrean = [...giliran];
    vi.stubGlobal('fetch', vi.fn((url, opsi) => {
        const metode = url.split('/').pop();
        const badan = JSON.parse(opsi.body);
        panggilan.push({ metode, badan });
        if (metode === 'getUpdates') {
            const berikut = antrean.shift();
            if (berikut) return Promise.resolve(berikut);
            return new Promise((_, tolak) => opsi.signal.addEventListener('abort', () => tolak(Object.assign(new Error('abort'), { name: 'AbortError' }))));
        }
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, result: true }) });
    }));
    return panggilan;
};
const jawab = (result) => ({ ok: true, status: 200, json: async () => ({ ok: true, result }) });
const galat = (status, description) => ({ ok: false, status, json: async () => ({ ok: false, error_code: status, description }) });

describe('mulaiPolling (Long Polling)', () => {
    it('meminta update dengan timeout, memproses command, menaikkan offset, lalu berhenti saat diminta', async () => {
        const panggilan = telegramPalsu([
            jawab([{ update_id: 10, message: { text: '/bantuan', chat: { id: 999 } } }, { update_id: 11, message: { text: '/start', chat: { id: 999 } } }])
        ]);
        const polling = bot.mulaiPolling({ timeoutDetik: 30, log: () => {} });
        await vi.waitFor(() => expect(panggilan.filter((p) => p.metode === 'getUpdates').length).toBeGreaterThanOrEqual(2));
        polling.berhenti();
        expect(await polling.selesai).toBe('berhenti');

        expect(panggilan[0].metode).toBe('deleteWebhook');
        const poll = panggilan.filter((p) => p.metode === 'getUpdates');
        expect(poll[0].badan).toMatchObject({ offset: 0, timeout: 30, allowed_updates: ['message'] });
        expect(poll[1].badan.offset).toBe(12); // update terakhir 11, jadi berikutnya 12
        expect(panggilan.filter((p) => p.metode === 'sendMessage')).toHaveLength(2);
    });

    it('satu pesan gagal diproses tidak menghentikan polling', async () => {
        const panggilan = telegramPalsu([
            jawab([{ update_id: 1, message: { text: '/statistik', chat: { id: ADMIN } } }])
        ]);
        vi.spyOn(statistik, 'ambilRingkasan').mockResolvedValue({ pengguna: 1, admin: 1, nonaktif: 0, materi: 0, ringkasan: 0, tanpaPemilik: 0 });
        vi.spyOn(telegram, 'kirimPesan').mockRejectedValueOnce(new telegram.TelegramError('TELEGRAM_UNAVAILABLE', 'offline'));
        const polling = bot.mulaiPolling({ log: () => {} });
        await vi.waitFor(() => expect(panggilan.filter((p) => p.metode === 'getUpdates').length).toBeGreaterThanOrEqual(2));
        polling.berhenti();
        expect(await polling.selesai).toBe('berhenti');
    });

    it('409 (ada bot lain dengan token yang sama): berhenti dengan hasil konflik dan pesan jelas', async () => {
        telegramPalsu([galat(409, 'Conflict: terminated by other getUpdates request')]);
        const log = vi.fn();
        const polling = bot.mulaiPolling({ log });
        expect(await polling.selesai).toBe('konflik');
        expect(log.mock.calls.flat().join(' ')).toContain('proses bot lain');
    });

    it('token ditolak (401): berhenti dengan hasil token-ditolak', async () => {
        telegramPalsu([galat(401, 'Unauthorized')]);
        const polling = bot.mulaiPolling({ log: () => {} });
        expect(await polling.selesai).toBe('token-ditolak');
    });

    it('jaringan gagal sementara: mencoba lagi setelah jeda', async () => {
        const panggilan = [];
        let hitung = 0;
        vi.stubGlobal('fetch', vi.fn((url, opsi) => {
            const metode = url.split('/').pop();
            panggilan.push(metode);
            if (metode !== 'getUpdates') return Promise.resolve(jawab(true));
            hitung += 1;
            if (hitung === 1) return Promise.reject(new Error('offline'));
            return new Promise((_, tolak) => opsi.signal.addEventListener('abort', () => tolak(Object.assign(new Error('abort'), { name: 'AbortError' }))));
        }));
        const polling = bot.mulaiPolling({ jedaGagalMs: 5, log: () => {} });
        await vi.waitFor(() => expect(hitung).toBeGreaterThanOrEqual(2));
        polling.berhenti();
        expect(await polling.selesai).toBe('berhenti');
    });

    it('hanya satu polling per proses: pemanggilan kedua ditolak', async () => {
        telegramPalsu([]);
        const polling = bot.mulaiPolling({ log: () => {} });
        expect(() => bot.mulaiPolling({ log: () => {} })).toThrow(/sudah berjalan/);
        polling.berhenti();
        await polling.selesai;
        // setelah berhenti, boleh dimulai lagi
        telegramPalsu([]);
        const lagi = bot.mulaiPolling({ log: () => {} });
        lagi.berhenti();
        await lagi.selesai;
    });
});
