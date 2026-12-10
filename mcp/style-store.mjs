/**
 * File-backed studio style persistence for ScriptForge.
 *
 * Browser localStorage is per-browser and dies with a cache clear. This module
 * keeps the studio's starting look in a small JSON file on disk instead, so it
 * survives clearing the browser, switching browsers, and living on another machine.
 *
 * The file is opt-in: the studio asks the server for it, and falls back to
 * localStorage when no server is reachable (e.g. a file:// or static-only run).
 *
 * Writes are atomic (temp file + rename) and confined to a single path, mirroring
 * the note store's approach so a malformed style can never truncate the real file.
 */

import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';

/** Where the style file lives. Overridable for tests and non-default installs. */
export function styleFilePath() {
    const override = process.env.SCRIPTFORGE_STYLE_FILE;
    if (override && override.trim()) return resolve(override.trim());
    return join(homedir(), '.scriptforge', 'style.json');
}

const MAX_STYLE_BYTES = 64 * 1024;

const SLIDER_KEYS = [
    'glyphWarp',
    'baselineDrift',
    'pressureVar',
    'slantAngle',
    'diagRoughness',
    'diagBowing',
    'camShadow',
    'paperGrain',
    'pageTilt'
];

const CHECK_KEYS = ['enableLigatures', 'singlePassStroke'];

/**
 * Validates and narrows a style bundle. Unknown keys are dropped rather than
 * rejected, so an older studio can still read a file written by a newer one.
 *
 * @returns {{ok:boolean, style?:object, errors:string[]}}
 */
export function validateStyleBundle(input) {
    const errors = [];
    if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        return { ok: false, errors: ['Style must be a JSON object.'] };
    }

    const style = {};

    if (input.label !== undefined) {
        if (typeof input.label !== 'string' || input.label.length > 80) {
            errors.push('label must be a string of at most 80 characters.');
        } else {
            style.label = input.label;
        }
    }
    if (input.description !== undefined) {
        if (typeof input.description !== 'string' || input.description.length > 400) {
            errors.push('description must be a string of at most 400 characters.');
        } else {
            style.description = input.description;
        }
    }

    for (const key of ['font', 'ink', 'paper', 'pagePreset']) {
        if (input[key] === undefined) continue;
        if (typeof input[key] !== 'string' || !input[key].trim() || input[key].length > 64) {
            errors.push(`${key} must be a non-empty string of at most 64 characters.`);
        } else {
            style[key] = input[key];
        }
    }

    if (input.values !== undefined) {
        if (input.values === null || typeof input.values !== 'object' || Array.isArray(input.values)) {
            errors.push('values must be an object.');
        } else {
            const values = {};
            for (const [k, v] of Object.entries(input.values)) {
                if (!SLIDER_KEYS.includes(k)) continue;
                const n = Number(v);
                if (!Number.isFinite(n)) {
                    errors.push(`values.${k} must be a number.`);
                    continue;
                }
                values[k] = n;
            }
            style.values = values;
        }
    }

    if (input.checks !== undefined) {
        if (input.checks === null || typeof input.checks !== 'object' || Array.isArray(input.checks)) {
            errors.push('checks must be an object.');
        } else {
            const checks = {};
            for (const [k, v] of Object.entries(input.checks)) {
                if (!CHECK_KEYS.includes(k)) continue;
                checks[k] = Boolean(v);
            }
            style.checks = checks;
        }
    }

    if (errors.length) return { ok: false, errors };
    return { ok: true, style, errors: [] };
}

/**
 * Reads the saved style. Returns null when the file does not exist or is unreadable,
 * so a missing or corrupt file degrades to "no saved style" rather than an error.
 */
export async function readStyleFile() {
    const file = styleFilePath();
    let raw;
    try {
        raw = await readFile(file, 'utf8');
    } catch (err) {
        if (err.code === 'ENOENT') return null;
        throw err;
    }
    if (raw.length > MAX_STYLE_BYTES) return null;

    let parsed;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return null;
    }

    const { ok, style } = validateStyleBundle(parsed);
    if (!ok) return null;
    return { ...style, path: file };
}

/**
 * Writes the style atomically. The temp file is created alongside the target so
 * the rename stays on one filesystem.
 */
export async function writeStyleFile(input) {
    const { ok, style, errors } = validateStyleBundle(input);
    if (!ok) return { ok: false, errors };

    const file = styleFilePath();
    const payload = JSON.stringify(
        { ...style, savedAt: new Date().toISOString() },
        null,
        2
    );
    if (payload.length > MAX_STYLE_BYTES) {
        return { ok: false, errors: [`Style exceeds ${MAX_STYLE_BYTES} bytes.`] };
    }

    await mkdir(dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    try {
        await writeFile(tmp, payload, 'utf8');
        await rename(tmp, file);
    } catch (err) {
        await rm(tmp, { force: true }).catch(() => {});
        return { ok: false, errors: [err.message] };
    }
    return { ok: true, style: { ...style, path: file } };
}

export async function removeStyleFile() {
    try {
        await rm(styleFilePath(), { force: true });
        return true;
    } catch {
        return false;
    }
}

export { SLIDER_KEYS, CHECK_KEYS, MAX_STYLE_BYTES };
