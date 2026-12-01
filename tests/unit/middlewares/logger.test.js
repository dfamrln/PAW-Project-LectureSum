import { describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
const nodeRequire = createRequire(import.meta.url);
const logger = nodeRequire('../../../middlewares/logger');

describe('logger middleware', () => {
    it('memanggil next() dan mencatat log setelah response selesai', () => {
        const res = new EventEmitter();
        res.statusCode = 200;
        const req = { method: 'GET', originalUrl: '/api/status' };
        const next = vi.fn();

        logger(req, res, next);
        expect(next).toHaveBeenCalledOnce();
        expect(console.log).not.toHaveBeenCalled();

        res.emit('finish');
        expect(console.log).toHaveBeenCalledOnce();
        expect(console.log.mock.calls[0][0]).toMatch(/GET \/api\/status - Status: 200/);
    });
});
