// utils/akses.js
// Aturan kepemilikan: materi hanya boleh diakses pemiliknya lewat halaman dan API biasa.
// (Admin memakai halaman /admin sendiri, jadi tidak ada pengecualian di sini.)
const milikPengguna = (materi, user) =>
    Boolean(materi && user && materi.user_id !== null && materi.user_id !== undefined && materi.user_id === user.id);

module.exports = { milikPengguna };
