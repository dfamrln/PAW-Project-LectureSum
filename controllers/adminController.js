const { fn, col } = require('sequelize');
const User = require('../models/userModel');
const Materi = require('../models/materiModel');

const SERVER_ERROR = 'Terjadi kesalahan pada server.';

// Pesan singkat yang ditampilkan sekali di halaman berikutnya.
const flash = (req, tipe, teks) => { req.session.flash = { tipe, teks }; };

// Berapa admin aktif yang ada. Dipakai agar admin terakhir tidak bisa hilang.
const hitungAdminAktif = () => User.count({ where: { role: 'admin', aktif: true } });

// Statistik per pengguna: jumlah materi dan jumlah ringkasan AI (kolom ringkasan yang terisi).
const ambilStatistik = async () => {
    const baris = await Materi.findAll({
        attributes: ['user_id', [fn('COUNT', col('id')), 'materi'], [fn('COUNT', col('ringkasan')), 'ringkasan']],
        group: ['user_id'],
        raw: true
    });
    const perPengguna = new Map();
    let totalMateri = 0;
    let totalRingkasan = 0;
    let tanpaPemilik = 0;
    baris.forEach((b) => {
        const materi = Number(b.materi);
        const ringkasan = Number(b.ringkasan);
        totalMateri += materi;
        totalRingkasan += ringkasan;
        if (b.user_id === null) tanpaPemilik += materi;
        else perPengguna.set(b.user_id, { materi, ringkasan });
    });
    return { perPengguna, totalMateri, totalRingkasan, tanpaPemilik };
};

const renderDashboard = async (req, res) => {
    try {
        const [users, statistik] = await Promise.all([
            User.findAll({ order: [['createdAt', 'ASC']] }),
            ambilStatistik()
        ]);
        const daftar = users.map((u) => ({
            id: u.id, nama: u.nama, email: u.email, role: u.role, aktif: u.aktif, createdAt: u.createdAt,
            materi: (statistik.perPengguna.get(u.id) || {}).materi || 0,
            ringkasan: (statistik.perPengguna.get(u.id) || {}).ringkasan || 0
        }));
        res.render('admin/index', {
            title: 'Admin - LectureSum',
            users: daftar,
            stats: {
                pengguna: daftar.length,
                admin: daftar.filter((u) => u.role === 'admin').length,
                nonaktif: daftar.filter((u) => !u.aktif).length,
                materi: statistik.totalMateri,
                ringkasan: statistik.totalRingkasan,
                tanpaPemilik: statistik.tanpaPemilik
            }
        });
    } catch (error) {
        console.error('ERROR ADMIN DASHBOARD:', error);
        res.status(500).send('Gagal memuat halaman admin');
    }
};

const renderMateri = async (req, res) => {
    try {
        const [daftarMateri, users] = await Promise.all([
            Materi.findAll({
                include: [{ model: User, as: 'pemilik', attributes: ['id', 'nama', 'email'] }],
                order: [['createdAt', 'DESC']]
            }),
            User.findAll({ where: { aktif: true }, attributes: ['id', 'nama', 'email'], order: [['nama', 'ASC']] })
        ]);
        res.render('admin/materi', { title: 'Semua materi - Admin LectureSum', materi: daftarMateri, users });
    } catch (error) {
        console.error('ERROR ADMIN MATERI:', error);
        res.status(500).send('Gagal memuat daftar materi');
    }
};

const setAktif = async (req, res) => {
    try {
        const target = await User.findByPk(req.params.id);
        if (!target) { flash(req, 'galat', 'Pengguna tidak ditemukan.'); return res.redirect('/admin'); }

        const aktif = req.body && req.body.aktif === 'true';
        if (target.id === req.user.id) {
            flash(req, 'galat', 'Kamu tidak bisa menonaktifkan akunmu sendiri.');
        } else if (!aktif && target.role === 'admin' && (await hitungAdminAktif()) <= 1) {
            flash(req, 'galat', 'Admin aktif terakhir tidak bisa dinonaktifkan.');
        } else {
            await target.update({ aktif });
            flash(req, 'sukses', `Akun ${target.nama} ${aktif ? 'diaktifkan' : 'dinonaktifkan'}.`);
        }
        return res.redirect('/admin');
    } catch (error) {
        console.error('ERROR SET AKTIF:', error);
        return res.status(500).send(SERVER_ERROR);
    }
};

const setRole = async (req, res) => {
    try {
        const target = await User.findByPk(req.params.id);
        if (!target) { flash(req, 'galat', 'Pengguna tidak ditemukan.'); return res.redirect('/admin'); }

        const role = req.body && req.body.role;
        if (!User.ROLES.includes(role)) {
            flash(req, 'galat', 'Peran tidak valid.');
        } else if (target.id === req.user.id) {
            flash(req, 'galat', 'Kamu tidak bisa mengubah peranmu sendiri.');
        } else if (target.role === 'admin' && role !== 'admin' && (await hitungAdminAktif()) <= 1) {
            flash(req, 'galat', 'Admin aktif terakhir tidak bisa diturunkan.');
        } else {
            await target.update({ role });
            flash(req, 'sukses', `Peran ${target.nama} sekarang ${role}.`);
        }
        return res.redirect('/admin');
    } catch (error) {
        console.error('ERROR SET ROLE:', error);
        return res.status(500).send(SERVER_ERROR);
    }
};

const hapusMateri = async (req, res) => {
    try {
        const dihapus = await Materi.destroy({ where: { id: req.params.id } });
        flash(req, dihapus ? 'sukses' : 'galat', dihapus ? 'Materi dihapus.' : 'Materi tidak ditemukan.');
        return res.redirect('/admin/materi');
    } catch (error) {
        console.error('ERROR ADMIN HAPUS MATERI:', error);
        return res.status(500).send(SERVER_ERROR);
    }
};

// Menetapkan pemilik materi (terutama materi lama yang belum punya pemilik).
const setPemilik = async (req, res) => {
    try {
        const materi = await Materi.findByPk(req.params.id);
        if (!materi) { flash(req, 'galat', 'Materi tidak ditemukan.'); return res.redirect('/admin/materi'); }

        const idPemilik = req.body && req.body.user_id;
        const pemilik = /^[1-9]\d{0,9}$/.test(String(idPemilik)) ? await User.findByPk(idPemilik) : null;
        if (!pemilik) {
            flash(req, 'galat', 'Pilih pengguna yang valid.');
        } else {
            await materi.update({ user_id: pemilik.id });
            flash(req, 'sukses', `Pemilik materi diubah ke ${pemilik.nama}.`);
        }
        return res.redirect('/admin/materi');
    } catch (error) {
        console.error('ERROR SET PEMILIK:', error);
        return res.status(500).send(SERVER_ERROR);
    }
};

module.exports = { renderDashboard, renderMateri, setAktif, setRole, hapusMateri, setPemilik };
