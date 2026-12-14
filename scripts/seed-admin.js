// Membuat akun admin pertama. Jalankan sekali:  npm run seed:admin
// Nilai diambil dari .env: ADMIN_NAMA (opsional), ADMIN_EMAIL, ADMIN_PASSWORD.
// Aman dijalankan berulang: admin yang sudah ada tidak dibuat ganda.
require('dotenv').config();
const sequelize = require('../config/appConfig');
require('../models/materiModel'); // memuat model User dan Materi agar tabelnya ikut dibuat
const authService = require('../services/auth.service');
const { cekRegister } = require('../utils/authInput');

(async () => {
    const { errors, clean } = cekRegister({
        nama: process.env.ADMIN_NAMA || 'Admin LectureSum',
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD
    });
    if (errors.length > 0) {
        console.error('Isi dulu ADMIN_EMAIL dan ADMIN_PASSWORD di file .env:');
        errors.forEach((e) => console.error(` - ${e.message}`));
        process.exitCode = 1;
        return;
    }

    try {
        await sequelize.sync({ alter: true });
        const hasil = await authService.ensureAdmin(clean);
        const pesan = {
            dibuat: 'Akun admin dibuat',
            dipromosikan: 'Akun yang sudah ada dijadikan admin',
            'sudah-ada': 'Akun admin sudah ada, tidak ada yang diubah'
        }[hasil.status];
        console.log(`${pesan}: ${clean.email}`);
        console.log('Setelah login pertama, hapus ADMIN_PASSWORD dari file .env.');
    } catch (error) {
        console.error('Gagal membuat admin:', error.message);
        process.exitCode = 1;
    } finally {
        await sequelize.close();
    }
})();
