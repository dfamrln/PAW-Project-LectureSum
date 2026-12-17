const authService = require('../services/auth.service');
const telegramService = require('../services/telegram.service');
const { cekRegister, cekLogin } = require('../utils/authInput');
const limiter = require('../utils/loginLimiter');
const { COOKIE_NAME } = require('../middlewares/session');

const kunciLimiter = (req, email) => `${req.ip}|${email}`;

const renderLogin = (req, res) => {
    if (req.user) return res.redirect(req.user.role === 'admin' ? '/admin' : '/');
    res.render('login', { title: 'Masuk - LectureSum', errors: [], email: '' });
};

const renderRegister = (req, res) => {
    if (req.user) return res.redirect('/');
    res.render('register', { title: 'Daftar - LectureSum', errors: [], nilai: {} });
};

// Membuat sesi baru setelah login berhasil. Id sesi diganti (regenerate) agar id lama
// yang mungkin sudah diketahui orang lain tidak bisa dipakai (session fixation).
const mulaiSesi = (req, res, user) => {
    req.session.regenerate((err) => {
        if (err) return res.status(500).type('text/plain').send('Terjadi kesalahan pada server.');
        req.session.userId = user.id;
        req.session.save(() => res.redirect(user.role === 'admin' ? '/admin' : '/'));
    });
};

const login = async (req, res) => {
    const { errors, clean } = cekLogin(req.body);
    if (errors.length > 0) {
        return res.status(400).render('login', { title: 'Masuk - LectureSum', errors: errors.map((e) => e.message), email: clean.email || '' });
    }

    const kunci = kunciLimiter(req, clean.email);
    if (limiter.isBlocked(kunci)) {
        return res.status(429).render('login', {
            title: 'Masuk - LectureSum',
            errors: ['Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.'],
            email: clean.email
        });
    }

    const hasil = await authService.authenticate(clean.email, clean.password);
    if (!hasil.ok) {
        limiter.recordFailure(kunci);
        const nonaktif = hasil.reason === 'nonaktif';
        return res.status(nonaktif ? 403 : 401).render('login', {
            title: 'Masuk - LectureSum',
            errors: [nonaktif ? 'Akun ini dinonaktifkan. Hubungi admin.' : 'Email atau password salah.'],
            email: clean.email
        });
    }

    limiter.clear(kunci);
    return mulaiSesi(req, res, hasil.user);
};

const register = async (req, res) => {
    const { errors, clean } = cekRegister(req.body);
    const nilai = { nama: (req.body && typeof req.body.nama === 'string') ? req.body.nama.slice(0, 80) : '', email: (req.body && typeof req.body.email === 'string') ? req.body.email.slice(0, 120) : '' };
    if (errors.length > 0) {
        return res.status(400).render('register', { title: 'Daftar - LectureSum', errors: errors.map((e) => e.message), nilai });
    }

    const hasil = await authService.registerUser(clean);
    if (!hasil.ok) {
        return res.status(409).render('register', { title: 'Daftar - LectureSum', errors: ['Email ini sudah terdaftar. Silakan masuk.'], nilai });
    }

    // Setelah akun berhasil dibuat, admin diberi tahu lewat Telegram (tidak ditunggu, tidak pernah melempar error).
    telegramService.notifPenggunaBaru(hasil.user);

    req.session.flash = { tipe: 'sukses', teks: 'Akun dibuat. Silakan masuk.' };
    return res.redirect('/login');
};

const logout = (req, res) => {
    req.session.destroy(() => {
        res.clearCookie(COOKIE_NAME);
        res.redirect('/login');
    });
};

module.exports = { renderLogin, renderRegister, login, register, logout };
