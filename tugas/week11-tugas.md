# Week 11 — Unit Testing, Integration Testing & Code Coverage

Project: **LectureSum** (Express.js + Sequelize/PostgreSQL + Groq AI)
Tools: **Vitest**, **Supertest**, **@vitest/coverage-v8**

## Cara Menjalankan

```bash
npm install
npm run test:unit          # unit testing
npm run test:integration   # integration testing
npm run test:coverage      # seluruh test + code coverage
```

Database dan layanan AI **di-mock** (`vi.spyOn` pada model Sequelize dan service), sehingga test tidak butuh PostgreSQL / API key dan tidak mengubah data aplikasi utama.

## Cakupan Pengujian

| Jenis | File | Yang diuji |
|---|---|---|
| Unit | `tests/unit/utils/helpers.test.js` | `formatAiSummary` |
| Unit | `tests/unit/middlewares/validateChatInput.test.js` | validasi pesan chat (kosong, >500 karakter) |
| Unit | `tests/unit/middlewares/logger.test.js` | logger middleware |
| Unit | `tests/unit/models/materiModel.test.js` | validasi model Materi |
| Unit | `tests/unit/controllers/apiController.test.js` | CRUD controller (sukses, 404, 500) |
| Unit | `tests/unit/controllers/viewController.test.js` | render view & pengelompokan mata kuliah |
| Unit | `tests/unit/controllers/chatController.test.js` | controller chat |
| Integration | `tests/integration/api-materi.test.js` | HTTP request ke `/api/status` dan CRUD `/api/materi` (route → middleware upload → controller → model, termasuk upload PDF/TXT) |
| Integration | `tests/integration/views.test.js` | halaman `/`, `/form`, `/materi/:id` (render EJS) |
| Integration | `tests/integration/chat.test.js` | `POST /api/chat` (route → validasi → controller → service) |

## Screenshot 1 — Unit Testing

Perintah: `npm run test:unit`

![Unit Testing](img/unit-testing.png)

## Screenshot 2 — Integration Testing

Perintah: `npm run test:integration`

![Integration Testing](img/integration-testing.png)

## Screenshot 3 — Code Coverage

Perintah: `npm run test:coverage`

![Code Coverage](img/code-coverage.png)
