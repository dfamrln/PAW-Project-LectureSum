/*
 * Server tiruan API Groq untuk MENGUJI PENANGANAN ERROR (bukan untuk menilai kualitas AI).
 * Ini bukan AI: jawabannya sudah ditentukan, dan tidak boleh dipakai sebagai hasil evaluasi kualitas.
 *
 * Menjalankan:   node tugas/eval/fake-groq.js quota      (selalu 429, meniru kuota/batas pemakaian habis)
 *                node tugas/eval/fake-groq.js auth       (selalu 401, meniru kunci API ditolak)
 *                node tugas/eval/fake-groq.js down       (selalu 503, meniru layanan gangguan)
 *                node tugas/eval/fake-groq.js slow       (menjawab sangat lambat, meniru timeout)
 *                node tugas/eval/fake-groq.js ok         (jawaban ringkasan tetap)
 * Lalu jalankan aplikasi dengan GROQ_BASE_URL=http://localhost:5199/v1 dan GROQ_API_KEY apa saja.
 */
const http = require('http');
const mode = process.argv[2] || 'ok';
const port = Number(process.env.FAKE_GROQ_PORT || 5199);

const galat = {
    quota: [429, { error: { message: 'Rate limit reached for model `openai/gpt-oss-20b` in organization on tokens per day (TPD): Limit 200000, Used 200000. Please try again later.', type: 'tokens', code: 'rate_limit_exceeded' } }],
    auth: [401, { error: { message: 'Invalid API Key', type: 'invalid_request_error', code: 'invalid_api_key' } }],
    down: [503, { error: { message: 'Service temporarily unavailable', type: 'server_error' } }]
};

http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
        console.log(`[fake-groq:${mode}] ${req.method} ${req.url}`);
        const kirim = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
        if (galat[mode]) return kirim(...galat[mode]);
        if (mode === 'slow') return; // tidak pernah menjawab
        const dokumen = (body.match(/<dokumen>([\s\S]*)<\/dokumen>/) || [])[1] || '';
        const isi = /nasi goreng/i.test(dokumen) && !/normalisasi/i.test(dokumen)
            ? '[[TIDAK_DAPAT_DIRINGKAS:BUKAN_MATERI]]'
            : '### 1. Gambaran Umum Materi\nRingkasan contoh dari server tiruan.\n\n### 2. Poin-Poin Pembahasan Utama\n- Poin contoh.\n\n### 3. Kesimpulan & Capaian Pembelajaran\nKesimpulan contoh.';
        kirim(200, { choices: [{ message: { role: 'assistant', content: isi } }], usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 } });
    });
}).listen(port, () => console.log(`Server tiruan Groq (${mode}) di http://localhost:${port}/v1`));
