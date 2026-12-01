import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import { createMockRes } from '../../fixtures/materi.js';
const nodeRequire = createRequire(import.meta.url);
const geminiService = nodeRequire('../../../services/gemini.service');
const { processChat } = nodeRequire('../../../controllers/chatController');

// Catatan: service saat ini belum punya generateResponse(), jadi di-stub manual.
afterEach(() => { delete geminiService.generateResponse; });

describe('chatController.processChat', () => {
    it('membalas dengan reply dari service', async () => {
        geminiService.generateResponse = vi.fn().mockResolvedValue('Halo juga!');
        const res = createMockRes();
        await processChat({ body: { message: 'Halo' } }, res);
        expect(geminiService.generateResponse).toHaveBeenCalledWith('Halo');
        expect(res.json).toHaveBeenCalledWith({ success: true, data: { reply: 'Halo juga!' } });
    });

    it('membalas 500 jika service melempar error', async () => {
        geminiService.generateResponse = vi.fn().mockRejectedValue(new Error('API down'));
        const res = createMockRes();
        await processChat({ body: { message: 'Halo' } }, res);
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: 'Terjadi kesalahan internal server saat memproses AI.'
        });
    });
});