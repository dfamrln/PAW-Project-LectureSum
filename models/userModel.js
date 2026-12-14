const { DataTypes } = require('sequelize');
const sequelize = require('../config/appConfig');

// Peran yang dikenal aplikasi. Pendaftaran lewat website selalu menghasilkan "mahasiswa".
const ROLES = ['mahasiswa', 'admin'];

const User = sequelize.define('User', {
    nama: {
        type: DataTypes.STRING(80),
        allowNull: false
    },

    // Email disimpan huruf kecil dan unik. Dipakai sebagai nama pengguna saat login.
    email: {
        type: DataTypes.STRING(120),
        allowNull: false,
        unique: true,
        validate: { isEmail: true }
    },

    // Hasil hash scrypt (bukan password asli). Lihat utils/password.js.
    password_hash: {
        type: DataTypes.STRING(255),
        allowNull: false
    },

    role: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'mahasiswa',
        validate: { isIn: [ROLES] }
    },

    // Akun nonaktif tidak bisa login dan sesi yang sedang berjalan langsung ditolak.
    aktif: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true
    }
}, {
    tableName: 'users',
    timestamps: true
});

module.exports = User;
module.exports.ROLES = ROLES;
