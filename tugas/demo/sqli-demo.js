// Demo SQL injection UNTUK LAB LOKAL (Week 12) - jangan dijalankan ke database produksi.
// Menjalankan: node tugas/demo/sqli-demo.js   (butuh PostgreSQL lokal sesuai .env)
//
// Membandingkan 3 cara menjalankan pencarian dengan payload  ' OR '1'='1
//   1. RENTAN : payload digabung manual ke string SQL (string concatenation)
//   2. AMAN   : raw query dengan replacements (nilai di-escape sebagai literal)
//   3. AMAN   : pencarian yang dipakai aplikasi (Sequelize where + Op.iLike)
require('dotenv').config();
const sequelize = require('../../config/appConfig');
const Materi = require('../../models/materiModel');
const { normalizeSearch, buildSearchWhere } = require('../../utils/sanitize');

const payload = "' OR '1'='1";

(async () => {
    const total = await Materi.count();
    console.log(`Payload             : ${payload}`);
    console.log(`Total data di tabel : ${total}\n`);

    const sqlRentan = `SELECT id, judul FROM materi WHERE judul = '${payload}'`;
    console.log('[1] RENTAN - concatenation');
    console.log('    SQL  :', sqlRentan);
    const [rentan] = await sequelize.query(sqlRentan);
    console.log(`    Hasil: ${rentan.length} baris dikembalikan  -> ${rentan.length === total ? 'RENTAN (semua data bocor)' : 'aman'}\n`);

    console.log('[2] AMAN - raw query dengan replacements');
    const [aman1] = await sequelize.query('SELECT id, judul FROM materi WHERE judul = :judul', {
        replacements: { judul: payload },
        logging: (sql) => console.log('    SQL  :', sql.replace(/^Executing \(default\): /, ''))
    });
    console.log(`    Hasil: ${aman1.length} baris dikembalikan  -> aman\n`);

    console.log('[3] AMAN - pencarian aplikasi (Sequelize + Op.iLike)');
    const aman2 = await Materi.findAll({
        where: buildSearchWhere(normalizeSearch(payload)),
        logging: (sql) => console.log('    SQL  :', sql.replace(/^Executing \(default\): /, ''))
    });
    console.log(`    Hasil: ${aman2.length} baris dikembalikan  -> aman`);

    await sequelize.close();
})().catch((err) => { console.error(err); process.exit(1); });
