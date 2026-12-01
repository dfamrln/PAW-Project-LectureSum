import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createRequire } from 'node:module';
import { daftarMateri } from '../fixtures/materi.js';

const nodeRequire = createRequire(import.meta.url);
const app = nodeRequire('../../app');
const Materi = nodeRequire('../../models/materiModel');

describe('GET / (dashboard)', () => {
    it('200 dan merender materi terkelompok per mata kuliah', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue(daftarMateri);
        const res = await request(app).get('/');
        expect(res.status).toBe(200);
        expect(res.text).toContain('LectureSum - Dashboard');
        expect(res.text).toContain('Routing');
        expect(res.text).toContain('Basis Data');
    });

    it('500 jika database error', async () => {
        vi.spyOn(Materi, 'findAll').mockRejectedValue(new Error('x'));
        const res = await request(app).get('/');
        expect(res.status).toBe(500);
        expect(res.text).toBe('Gagal memuat dashboard');
    });
});

describe('GET /form', () => {
    it('200 form tambah materi', async () => {
        const res = await request(app).get('/form');
        expect(res.status).toBe(200);
        expect(res.text).toContain('Tambah Materi Baru');
    });

    it('200 form edit berisi data materi', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(daftarMateri[0]);
        const res = await request(app).get('/form?id=1');
        expect(res.status).toBe(200);
        expect(res.text).toContain('Edit Materi');
        expect(res.text).toContain('Routing');
    });
});

describe('GET /materi/:id', () => {
    it('200 dan menampilkan detail ringkasan', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(daftarMateri[1]);
        const res = await request(app).get('/materi/2');
        expect(res.status).toBe(200);
        expect(res.text).toContain('Middleware');
    });

    it('404 jika materi tidak ditemukan', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(null);
        const res = await request(app).get('/materi/999');
        expect(res.status).toBe(404);
        expect(res.text).toBe('Materi tidak ditemukan');
    });
});
