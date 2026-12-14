import { vi } from 'vitest';

export const materiValid = {
    judul: 'Pengantar Express.js',
    mata_kuliah: 'Pemrograman Web',
    pertemuan: 3,
    status: 'Belum dipelajari'
};

export const daftarMateri = [
    { id: 1, user_id: 1, judul: 'Routing', mata_kuliah: 'Pemrograman Web', pertemuan: 1, status: 'Sudah Dipelajari', file_dokumen: null, nama_file_asli: null, ringkasan: null },
    { id: 2, user_id: 1, judul: 'Middleware', mata_kuliah: 'pemrograman web', pertemuan: 2, status: 'Sedang dipelajari', file_dokumen: '/uploads/docs/a.pdf', nama_file_asli: 'a.pdf', ringkasan: '### Ringkasan' },
    { id: 3, user_id: 1, judul: 'Normalisasi', mata_kuliah: 'Basis Data', pertemuan: 1, status: 'Belum dipelajari', file_dokumen: null, nama_file_asli: null, ringkasan: null }
];

// Mock req/res Express sederhana untuk unit test controller & middleware.
export const createMockRes = () => {
    const res = {};
    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn().mockReturnValue(res);
    res.send = vi.fn().mockReturnValue(res);
    res.render = vi.fn().mockReturnValue(res);
    return res;
};
