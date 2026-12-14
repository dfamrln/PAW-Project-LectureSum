
const { DataTypes } = require('sequelize');
const sequelize = require('../config/appConfig');
const { WARNA_VALID } = require('../utils/warna');
const User = require('./userModel');

const Materi = sequelize.define('Materi', {
    judul: {
        type: DataTypes.STRING,
        allowNull: false
    },

    mata_kuliah: {
        type: DataTypes.STRING,
        allowNull: false
    },

    pertemuan: {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: {
            min: {
                args: [1],
                msg: 'Nilai pertemuan minimal adalah 1'
            }
        }
    },

    status: {
        type: DataTypes.STRING(40),
        allowNull: false,
        defaultValue: 'Belum dipelajari',
        validate: {
            isIn: [[
                'Belum dipelajari',
                'Sedang dipelajari',
                'Sudah Dipelajari'
            ]]
        }
    },

    file_dokumen: {
        type: DataTypes.STRING,
        allowNull: true
    },

    nama_file_asli: {
        type: DataTypes.STRING(255),
        allowNull: true
    },

    ringkasan: {
        type: DataTypes.TEXT,
        allowNull: true
    },

    // Warna kartu mata kuliah. null = otomatis (dihitung dari nama mata kuliah).
    warna: {
        type: DataTypes.STRING(20),
        allowNull: true,
        validate: {
            isIn: [WARNA_VALID]
        }
    },

    // Pemilik materi. null = materi lama sebelum ada akun (hanya terlihat oleh admin).
    user_id: {
        type: DataTypes.INTEGER,
        allowNull: true
    }

}, {
    tableName: 'materi',
    timestamps: true
});

// Satu pengguna punya banyak materi. Jika akun dihapus dari database, materinya menjadi tanpa pemilik.
Materi.belongsTo(User, { foreignKey: 'user_id', as: 'pemilik', onDelete: 'SET NULL' });
User.hasMany(Materi, { foreignKey: 'user_id', as: 'materi' });

module.exports = Materi;
