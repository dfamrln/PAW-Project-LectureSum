const User = require('../models/userModel');

// Membaca pengguna dari sesi. Data diambil ulang dari database di setiap request, sehingga akun yang
// dinonaktifkan atau diubah rolenya oleh admin langsung berlaku tanpa menunggu sesi habis.
const loadUser = async (req, res, next) => {
    req.user = null;
    res.locals.user = null;
    res.locals.flash = null;

    if (req.session && req.session.flash) {
        res.locals.flash = req.session.flash;
        delete req.session.flash;
    }

    const id = req.session && req.session.userId;
    if (id) {
        const user = await User.findByPk(id);
        if (user && user.aktif) {
            req.user = { id: user.id, nama: user.nama, email: user.email, role: user.role };
            res.locals.user = req.user;
        } else {
            delete req.session.userId;
        }
    }
    next();
};

// mode: 'redirect' (halaman), 'json' (API), atau 'text' (file).
const requireLogin = (mode = 'redirect') => (req, res, next) => {
    if (req.user) return next();
    if (mode === 'json') {
        return res.status(401).json({ success: false, message: 'Silakan login terlebih dahulu.' });
    }
    if (mode === 'text') {
        return res.status(401).type('text/plain').send('Silakan login terlebih dahulu.');
    }
    return res.redirect('/login');
};

// Dipasang setelah requireLogin. Pemeriksaan role dilakukan di server pada setiap rute admin.
const requireAdmin = (req, res, next) => {
    if (req.user && req.user.role === 'admin') return next();
    return res.status(403).render('pesan', {
        title: 'Akses ditolak',
        judul: 'Akses ditolak',
        teks: 'Halaman ini hanya untuk admin.'
    });
};

module.exports = { loadUser, requireLogin, requireAdmin };
