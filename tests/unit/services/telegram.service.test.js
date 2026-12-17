import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);
const telegram = nodeRequire('../../../services/telegram.service');

const TOKEN = '123456:ABC-token-rahasia';

const jawabOk = (hasil = { message_id: 1 }) => ({ ok: true, status: 200, json: async () => ({ ok: true, result: hasil }) });
const jawabGagal = (status, deskripsi) => ({ ok: false, status, json: async () => ({ ok: false, error_code: status, description: deskripsi }) });

beforeEach(() => {
    process.env.TELEGRAM_BOT_TOKEN = TOKEN;
    process.env.TELEGRAM_CHAT_ID = '555';
    delete process.env.TELEGRAM_API_BASE;
});
afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
});

describe('konfigurasi', () => {
    it('terkonfigurasi hanya jika token dan chat id sama-sama terisi', () => {
        expect(telegram.terkonfigurasi()).toBe(true);
        process.env.TELEGRAM_CHAT_ID = '  ';
        expect(telegram.terkonfigurasi()).toBe(false);
        process.env.TELEGRAM_CHAT_ID = '555';
        process.env.TELEGRAM_BOT_TOKEN = '';
        expect(telegram.terkonfigurasi()).toBe(false);
    });

    it('token dan chat id dipangkas dari spasi', () => {
        process.env.TELEGRAM_BOT_TOKEN = `  ${TOKEN}\n`;
        expect(telegram.ambilKonfigurasi().token).toBe(TOKEN);
    });
});

describe('bersihkan dan sembunyikanToken', () => {
    it('membuang karakter kontrol dan memotong teks panjang', () => {
        expect(telegram.bersihkan('a\nb\u0000c')).toBe('a b c');
        const panjang = telegram.bersihkan('x'.repeat(500), 50);
        expect(panjang).toHaveLength(50);
        expect(panjang.endsWith('…')).toBe(true);
    });

    it('nilai kosong menjadi string kosong', () => {
        expect(telegram.bersihkan(null)).toBe('');
        expect(telegram.bersihkan(undefined)).toBe('');
    });

    it('token diganti penanda', () => {
        expect(telegram.sembunyikanToken(`gagal di https://x/bot${TOKEN}/getMe`, TOKEN)).toBe('gagal di https://x/bot[token]/getMe');
    });
});

describe('panggilApi', () => {
    it('mengirim POST JSON ke alamat bot yang benar dan mengembalikan result', async () => {
        const fetchPalsu = vi.fn().mockResolvedValue(jawabOk({ halo: 1 }));
        vi.stubGlobal('fetch', fetchPalsu);

        const hasil = await telegram.panggilApi('getMe', { a: 1 });

        expect(hasil).toEqual({ halo: 1 });
        const [url, opsi] = fetchPalsu.mock.calls[0];
        expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/getMe`);
        expect(opsi.method).toBe('POST');
        expect(JSON.parse(opsi.body)).toEqual({ a: 1 });
    });

    it('TELEGRAM_API_BASE dipakai jika diisi', async () => {
        process.env.TELEGRAM_API_BASE = 'http://localhost:5200/';
        const fetchPalsu = vi.fn().mockResolvedValue(jawabOk());
        vi.stubGlobal('fetch', fetchPalsu);
        await telegram.panggilApi('getMe');
        expect(fetchPalsu.mock.calls[0][0]).toBe(`http://localhost:5200/bot${TOKEN}/getMe`);
    });

    it('tanpa token: TELEGRAM_NOT_CONFIGURED dan fetch tidak dipanggil', async () => {
        process.env.TELEGRAM_BOT_TOKEN = '';
        const fetchPalsu = vi.fn();
        vi.stubGlobal('fetch', fetchPalsu);
        await expect(telegram.panggilApi('getMe')).rejects.toMatchObject({ code: 'TELEGRAM_NOT_CONFIGURED' });
        expect(fetchPalsu).not.toHaveBeenCalled();
    });

    it.each([
        [401, 'Unauthorized', 'TELEGRAM_AUTH'],
        [404, 'Not Found', 'TELEGRAM_AUTH'],
        [409, 'Conflict: terminated by other getUpdates request', 'TELEGRAM_CONFLICT'],
        [400, 'Bad Request: chat not found', 'TELEGRAM_API']
    ])('balasan error %s dipetakan ke kode %s', async (status, deskripsi, kode) => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jawabGagal(status, deskripsi)));
        await expect(telegram.panggilApi('sendMessage')).rejects.toMatchObject({ code: kode, status });
    });

    it('jaringan putus: TELEGRAM_UNAVAILABLE, dan pesan errornya tidak memuat token', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error(`connect ECONNREFUSED https://api.telegram.org/bot${TOKEN}/sendMessage`)));
        const error = await telegram.panggilApi('sendMessage').catch((e) => e);
        expect(error.code).toBe('TELEGRAM_UNAVAILABLE');
        expect(error.message).not.toContain(TOKEN);
    });

    it('waktu habis: TELEGRAM_TIMEOUT', async () => {
        const galat = new Error('dibatalkan');
        galat.name = 'TimeoutError';
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(galat));
        await expect(telegram.panggilApi('sendMessage')).rejects.toMatchObject({ code: 'TELEGRAM_TIMEOUT' });
    });

    it('badan bukan JSON: tetap menjadi TelegramError, bukan crash', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502, json: async () => { throw new Error('bukan json'); } }));
        await expect(telegram.panggilApi('sendMessage')).rejects.toMatchObject({ code: 'TELEGRAM_API', status: 502 });
    });
});

describe('kirimPesan', () => {
    it('mengirim chat_id dan teks, pesan terlalu panjang dipotong', async () => {
        const fetchPalsu = vi.fn().mockResolvedValue(jawabOk());
        vi.stubGlobal('fetch', fetchPalsu);
        await telegram.kirimPesan(777, 'x'.repeat(9000));
        const badan = JSON.parse(fetchPalsu.mock.calls[0][1].body);
        expect(badan.chat_id).toBe(777);
        expect(badan.text).toHaveLength(telegram.BATAS_PESAN);
        expect(badan.disable_web_page_preview).toBe(true);
        expect(badan.parse_mode).toBeUndefined(); // teks polos: judul materi tidak bisa menyisipkan markup
    });
});

describe('kirimKeAdmin (tidak pernah melempar)', () => {
    it('berhasil: dikirim ke TELEGRAM_CHAT_ID', async () => {
        const fetchPalsu = vi.fn().mockResolvedValue(jawabOk());
        vi.stubGlobal('fetch', fetchPalsu);
        expect(await telegram.kirimKeAdmin('halo')).toEqual({ ok: true });
        expect(JSON.parse(fetchPalsu.mock.calls[0][1].body).chat_id).toBe('555');
    });

    it('tidak terkonfigurasi: dilewati tanpa memanggil Telegram', async () => {
        process.env.TELEGRAM_CHAT_ID = '';
        const fetchPalsu = vi.fn();
        vi.stubGlobal('fetch', fetchPalsu);
        expect(await telegram.kirimKeAdmin('halo')).toEqual({ ok: false, reason: 'TELEGRAM_NOT_CONFIGURED' });
        expect(fetchPalsu).not.toHaveBeenCalled();
    });

    it('Telegram error: hasil ok false, tidak melempar, log tidak memuat token', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jawabGagal(400, `chat not found ${TOKEN}`)));
        const hasil = await telegram.kirimKeAdmin('halo');
        expect(hasil).toEqual({ ok: false, reason: 'TELEGRAM_API' });
        const log = console.error.mock.calls.map((c) => c.join(' ')).join('\n');
        expect(log).toContain('TELEGRAM_API');
        expect(log).not.toContain(TOKEN);
    });

    it('jaringan putus: hasil ok false, tidak melempar', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
        expect(await telegram.kirimKeAdmin('halo')).toEqual({ ok: false, reason: 'TELEGRAM_UNAVAILABLE' });
    });
});

describe('pesan notifikasi', () => {
    const pengguna = { nama: 'Budi', email: 'budi@kampus.id' };

    it('materi baru memuat data yang relevan', () => {
        const teks = telegram.pesanMateriBaru({
            materi: { judul: 'Normalisasi', mata_kuliah: 'Basis Data', pertemuan: 4, status: 'Belum dipelajari', file_dokumen: '/uploads/docs/a.pdf' },
            pengguna,
            adaRingkasan: true
        });
        expect(teks).toMatch(/^MATERI BARU/);
        expect(teks).toContain('Pengguna: Budi (budi@kampus.id)');
        expect(teks).toContain('Judul: Normalisasi');
        expect(teks).toContain('Mata kuliah: Basis Data');
        expect(teks).toContain('Pertemuan: 4');
        expect(teks).toContain('Dokumen: PDF');
        expect(teks).toContain('Ringkasan AI: Ada');
        expect(teks).toContain('Status: Berhasil disimpan');
    });

    it('tanpa dokumen dan tanpa ringkasan', () => {
        const teks = telegram.pesanMateriBaru({ materi: { judul: 'A', mata_kuliah: 'B', pertemuan: 1 }, pengguna, adaRingkasan: false });
        expect(teks).toContain('Dokumen: Tanpa dokumen');
        expect(teks).toContain('Ringkasan AI: Tidak ada');
        expect(teks).toContain('Status belajar: Belum dipelajari');
    });

    it('dokumen TXT dikenali', () => {
        const teks = telegram.pesanMateriBaru({ materi: { judul: 'A', mata_kuliah: 'B', pertemuan: 1, file_dokumen: '/uploads/docs/a.txt' }, pengguna, adaRingkasan: false });
        expect(teks).toContain('Dokumen: TXT');
    });

    it('judul berisi baris baru dan teks panjang dirapikan', () => {
        const teks = telegram.pesanMateriBaru({ materi: { judul: `Baris1\nBaris2 ${'y'.repeat(400)}`, mata_kuliah: 'B', pertemuan: 1 }, pengguna, adaRingkasan: false });
        const barisJudul = teks.split('\n').find((b) => b.startsWith('Judul:'));
        expect(barisJudul).toContain('Baris1 Baris2');
        expect(barisJudul.length).toBeLessThanOrEqual(160);
    });

    it('pendaftaran baru', () => {
        const teks = telegram.pesanPenggunaBaru({ nama: 'Dewi', email: 'dewi@kampus.id', role: 'mahasiswa' });
        expect(teks).toMatch(/^PENDAFTARAN BARU/);
        expect(teks).toContain('Nama: Dewi');
        expect(teks).toContain('Email: dewi@kampus.id');
        expect(teks).toContain('Peran: mahasiswa');
    });
});

describe('notifMateriBaru dan notifPenggunaBaru', () => {
    it('mengirim pesan yang sesuai ke admin', async () => {
        const fetchPalsu = vi.fn().mockResolvedValue(jawabOk());
        vi.stubGlobal('fetch', fetchPalsu);
        await telegram.notifMateriBaru({ materi: { judul: 'J', mata_kuliah: 'M', pertemuan: 1 }, pengguna: { nama: 'N', email: 'e@x.id' }, adaRingkasan: false });
        await telegram.notifPenggunaBaru({ nama: 'Dewi', email: 'd@x.id' });
        expect(JSON.parse(fetchPalsu.mock.calls[0][1].body).text).toMatch(/^MATERI BARU/);
        expect(JSON.parse(fetchPalsu.mock.calls[1][1].body).text).toMatch(/^PENDAFTARAN BARU/);
    });

    it('data aneh (pengguna kosong) tidak membuatnya melempar', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jawabOk()));
        await expect(telegram.notifMateriBaru({ materi: {}, pengguna: null, adaRingkasan: false })).resolves.toMatchObject({ ok: true });
        await expect(telegram.notifMateriBaru(undefined)).resolves.toMatchObject({ ok: false });
        await expect(telegram.notifPenggunaBaru(undefined)).resolves.toMatchObject({ ok: false });
    });
});
