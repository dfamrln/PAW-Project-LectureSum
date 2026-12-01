import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);
const servicePath = nodeRequire.resolve('../../../services/gemini.service');

// Client OpenAI/Groq dibuat saat file service di-require dan memakai global fetch.
// Jadi fetch di-stub DULU, lalu service dimuat ulang (cache require dihapus).
const loadServiceWithFetch = (fetchMock) => {
    vi.stubGlobal('fetch', fetchMock);
    delete nodeRequire.cache[servicePath];
    return nodeRequire(servicePath);
};

const jsonResponse = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => {
    vi.unstubAllGlobals();
    delete nodeRequire.cache[servicePath];
});

describe('summarizeDocument', () => {
    it('mengirim teks ke Groq dan mengembalikan isi ringkasan', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            jsonResponse({ choices: [{ message: { content: '### Ringkasan dari AI' } }] })
        );
        const { summarizeDocument } = loadServiceWithFetch(fetchMock);

        const hasil = await summarizeDocument('Materi uji tentang middleware');

        expect(hasil).toBe('### Ringkasan dari AI');
        expect(fetchMock).toHaveBeenCalledOnce();
        const [url, init] = fetchMock.mock.calls[0];
        expect(String(url)).toContain('api.groq.com');
        expect(String(init.body)).toContain('Materi uji tentang middleware');
        expect(String(init.body)).toContain('openai/gpt-oss-20b');
    });

    it('melempar ulang error jika Groq membalas gagal', async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            jsonResponse({ error: { message: 'Bad request' } }, 400)
        );
        const { summarizeDocument } = loadServiceWithFetch(fetchMock);

        await expect(summarizeDocument('teks')).rejects.toThrow();
        expect(console.error).toHaveBeenCalledWith('Groq Summarize Error:', expect.any(String));
    });
});