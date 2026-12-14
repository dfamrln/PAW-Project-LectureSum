import { vi } from 'vitest';
import request from 'supertest';
import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);

export const PASSWORD_TES = 'rahasia-123';

// Pengguna palsu untuk tes. Id 1 = pemilik materi di fixtures/materi.js.
export const penggunaTes = {
    mahasiswa: { id: 1, nama: 'Mahasiswa Satu', email: 'satu@kampus.test', role: 'mahasiswa', aktif: true },
    lain: { id: 2, nama: 'Mahasiswa Dua', email: 'dua@kampus.test', role: 'mahasiswa', aktif: true },
    admin: { id: 99, nama: 'Admin Tes', email: 'admin@kampus.test', role: 'admin', aktif: true }
};

export const penggunaById = (id) =>
    Object.values(penggunaTes).find((u) => String(u.id) === String(id)) || null;

// Req palsu untuk unit test controller: pengguna sudah login.
export const reqLogin = (extra = {}, peran = 'mahasiswa') => ({ user: { ...penggunaTes[peran] }, ...extra });

export const ambilToken = (html) => {
    const cocok = /<meta name="csrf-token" content="([^"]+)"/.exec(html);
    return cocok ? cocok[1] : null;
};

let hashTersimpan;

// Membuat "browser" tiruan yang sudah login lewat alur login yang sebenarnya (form + CSRF + sesi).
// Panggil di beforeAll, bukan di dalam tes. Database dipalsukan hanya selama proses login.
// Hasilnya mirip request(app): api.get / post / put / delete, dan otomatis membawa token CSRF.
export const loginAgent = async (peran = 'mahasiswa') => {
    const app = nodeRequire('../../app');
    const User = nodeRequire('../../models/userModel');
    const limiter = nodeRequire('../../utils/loginLimiter');
    const { hashPassword } = nodeRequire('../../utils/password');

    const pengguna = penggunaTes[peran];
    if (!hashTersimpan) hashTersimpan = await hashPassword(PASSWORD_TES);

    const findOne = vi.spyOn(User, 'findOne').mockResolvedValue({ ...pengguna, password_hash: hashTersimpan });
    const findByPk = vi.spyOn(User, 'findByPk').mockImplementation(async (id) => penggunaById(id));
    try {
        const agent = request.agent(app);
        const halamanLogin = await agent.get('/login');
        const hasil = await agent.post('/login').type('form')
            .send({ email: pengguna.email, password: PASSWORD_TES, _csrf: ambilToken(halamanLogin.text) });
        if (hasil.status !== 302) throw new Error(`Login tes gagal (${hasil.status})`);
        const csrf = (await agent.get('/api/csrf')).body.csrfToken;

        const api = { agent, csrf };
        ['get', 'post', 'put', 'patch', 'delete'].forEach((metode) => {
            api[metode] = (url) => agent[metode](url).set('X-CSRF-Token', csrf);
        });
        return api;
    } finally {
        findOne.mockRestore();
        findByPk.mockRestore();
        limiter.reset();
    }
};
