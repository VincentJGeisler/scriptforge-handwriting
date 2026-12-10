/**
 * Dependency-free static file server for local development.
 * The app uses native ES modules, so it must be served over HTTP rather than
 * opened from the file system.
 *
 *   node scripts/serve.mjs [port]
 */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { readStyleFile, writeStyleFile, removeStyleFile } from '../mcp/style-store.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const PORT = Number(process.argv[2] || process.env.PORT || 8000);

const CONTENT_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm'
};

createServer(async (req, res) => {
    try {
        const { pathname } = new URL(req.url, 'http://localhost');

        // --- Studio style file API -------------------------------------------------
        // The studio persists its starting look to a JSON file on disk so it survives
        // clearing the browser. Kept on this server because the app is otherwise static.
        if (pathname === '/api/style') {
            const json = (code, obj) => {
                res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
                res.end(JSON.stringify(obj));
            };

            if (req.method === 'GET') {
                const style = await readStyleFile();
                return json(200, { ok: true, style: style || null });
            }

            if (req.method === 'PUT' || req.method === 'POST') {
                let raw = '';
                for await (const chunk of req) {
                    raw += chunk;
                    if (raw.length > 128 * 1024) {
                        return json(413, { ok: false, errors: ['Style payload too large.'] });
                    }
                }
                let parsed;
                try {
                    parsed = JSON.parse(raw || '{}');
                } catch {
                    return json(400, { ok: false, errors: ['Request body is not valid JSON.'] });
                }
                const written = await writeStyleFile(parsed);
                return json(written.ok ? 200 : 400, written);
            }

            if (req.method === 'DELETE') {
                const removed = await removeStyleFile();
                return json(200, { ok: removed });
            }

            res.writeHead(405, { 'Allow': 'GET, POST, PUT, DELETE' });
            return res.end();
        }

        const relative = decodeURIComponent(pathname).replace(/^\/+/, '');
        const target = resolve(ROOT, relative || 'index.html');

        if (target !== ROOT && !target.startsWith(ROOT + sep)) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Forbidden');
            return;
        }

        const body = await readFile(target);
        const isNoteAsset = relative === 'notes' || relative.startsWith('notes/') || relative.startsWith('notes\\');
        res.writeHead(200, {
            'Content-Type': CONTENT_TYPES[extname(target).toLowerCase()] || 'application/octet-stream',
            'Cache-Control': isNoteAsset ? 'no-store' : 'no-cache'
        });
        res.end(body);
    } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
    }
}).listen(PORT, () => {
    console.log(`ScriptForge Studio running at http://localhost:${PORT}`);
});
