import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);
const geminiService = nodeRequire('../../services/gemini.service');
const chatRoutes = nodeRequire('../../routes/chatRoutes');

// chatRoutes belum di-mount di app.js, jadi dipasang pada app mini khusus test.
const chatApp = express();
chatApp.use(express.json());
chatApp.use('/api', chatRoutes);

afterEach(() => { delete geminiService.generateResponse; });

describe('POST /api/chat (route -> validateChatInput -> controller -> service)', () => {
    it('200 dan reply dari service jika pesan valid', async () => {
        geminiService.generateResponse = vi.fn().mockResolvedValue('Ini jawaban AI');
        const res = await request(chatApp).post('/api/chat').send({ message: 'Jelaskan middleware' });
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ success: true, data: { reply: 'Ini jawaban AI' } });
        expect(geminiService.generateResponse).toHaveBeenCalledWith('Jelaskan middleware');
    });

    it('400 jika pesan kosong dan service tidak dipanggil', async () => {
        geminiService.generateResponse = vi.fn();
        const res = await request(chatApp).post('/api/chat').send({ message: '   ' });
        expect(res.status).toBe(400);
        expect(res.body.message).toBe('Pesan tidak boleh kosong.');
        expect(geminiService.generateResponse).not.toHaveBeenCalled();
    });

    it('400 jika pesan lebih dari 500 karakter', async () => {
        const res = await request(chatApp).post('/api/chat').send({ message: 'a'.repeat(501) });
        expect(res.status).toBe(400);
        expect(res.body.message).toBe('Pesan terlalu panjang. Maksimal 500 karakter.');
    });

    it('500 jika service AI gagal', async () => {
        geminiService.generateResponse = vi.fn().mockRejectedValue(new Error('API down'));
        const res = await request(chatApp).post('/api/chat').send({ message: 'Halo' });
        expect(res.status).toBe(500);
        expect(res.body.success).toBe(false);
    });
});