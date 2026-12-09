/**
 * Studio style persistence (`src/ui/styleStore.js`).
 *
 * The studio had curated presets but no way to (a) pick one from a dropdown or
 * (b) keep your own look between sessions. This module owns both:
 *
 *  - `loadStyleDefaults()` / `saveStyleDefaults()` persist a style bundle in
 *    localStorage so the studio opens looking the way you left it.
 *  - `captureCurrentStyle()` reads the live controls, so "save as default" records
 *    whatever you have actually tuned rather than a preset.
 *  - `listStyleChoices()` merges the curated presets with any saved custom style
 *    for the dropdown.
 *
 * A style bundle is plain data: `{ font, ink, paper, values: {...}, checks: {...} }`.
 * No DOM is touched here except through the element ids passed in by the caller.
 */

export const STYLE_STORAGE_KEY = 'scriptforge.styleDefaults.v1';

/** Slider/checkbox ids that make up a style, in DOM order. */
export const STYLE_CONTROL_IDS = [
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

export const STYLE_CHECK_IDS = ['enableLigatures', 'singlePassStroke'];

function storage() {
    try {
        if (typeof localStorage === 'undefined') return null;
        return localStorage;
    } catch {
        return null;
    }
}

/**
 * Reads the persisted style bundle.
 * @returns {object|null} null when nothing is saved or storage is unavailable.
 */
export function loadStyleDefaults() {
    const store = storage();
    if (!store) return null;
    try {
        const raw = store.getItem(STYLE_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;
        return parsed;
    } catch {
        return null;
    }
}

/**
 * Persists a style bundle. Returns true on success, false when storage is
 * unavailable or the write throws (private browsing, quota, etc.).
 */
export function saveStyleDefaults(style) {
    const store = storage();
    if (!store) return false;
    try {
        store.setItem(STYLE_STORAGE_KEY, JSON.stringify(style));
        return true;
    } catch {
        return false;
    }
}

export function clearStyleDefaults() {
    const store = storage();
    if (!store) return false;
    try {
        store.removeItem(STYLE_STORAGE_KEY);
        return true;
    } catch {
        return false;
    }
}

/* ------------------------------------------------------------------------- *
 * File-backed style (survives clearing the browser, shared across browsers)  *
 * ------------------------------------------------------------------------- */

const STYLE_API = '/api/style';

async function styleApi(method = 'GET', body) {
    if (typeof fetch !== 'function') return { reachable: false };
    try {
        const res = await fetch(STYLE_API, {
            method,
            headers: body ? { 'Content-Type': 'application/json' } : undefined,
            body: body ? JSON.stringify(body) : undefined,
            cache: 'no-store'
        });
        // A static-only host answers 404 for the API: fall back rather than fail.
        if (res.status === 404) return { reachable: false };
        const json = await res.json().catch(() => ({}));
        return { reachable: true, ok: Boolean(json.ok), style: json.style || null, errors: json.errors || [] };
    } catch {
        return { reachable: false };
    }
}

/**
 * Loads the saved style, preferring the server-side file and falling back to
 * localStorage when no style API is available.
 *
 * @returns {Promise<{style:object|null, source:'file'|'local'|'none'}>}
 */
export async function loadSavedStyle() {
    const fromFile = await styleApi('GET');
    if (fromFile.reachable) {
        if (fromFile.style) return { style: fromFile.style, source: 'file' };
        // API is reachable but no file yet: a previous localStorage save may still exist.
        const local = loadStyleDefaults();
        if (local) return { style: local, source: 'local' };
        return { style: null, source: 'none' };
    }
    const local = loadStyleDefaults();
    return local ? { style: local, source: 'local' } : { style: null, source: 'none' };
}

/**
 * Saves the style to the server-side file when available, and always mirrors it
 * to localStorage so a static-only run still behaves.
 *
 * @returns {Promise<{ok:boolean, source:'file'|'local', errors:string[]}>}
 */
export async function saveSavedStyle(style) {
    const mirrored = saveStyleDefaults(style);
    const fromFile = await styleApi('PUT', style);
    if (fromFile.reachable) {
        return { ok: Boolean(fromFile.ok), source: 'file', errors: fromFile.errors || [] };
    }
    return { ok: mirrored, source: 'local', errors: mirrored ? [] : ['Browser storage is unavailable.'] };
}

/** Removes the saved style from both the file and localStorage. */
export async function clearSavedStyle() {
    clearStyleDefaults();
    const res = await styleApi('DELETE');
    return res.reachable ? Boolean(res.ok) : true;
}

/**
 * Captures the current studio controls as a style bundle.
 * `getInk` is passed in because ink selection lives in a different module.
 */
export function captureCurrentStyle(getInk) {
    const doc = typeof document !== 'undefined' ? document : null;
    if (!doc) return null;

    const fontEl = doc.getElementById('fontArchetype');
    const paperEl = doc.getElementById('paperStyle');
    const pageEl = doc.getElementById('pagePreset');

    const values = {};
    for (const id of STYLE_CONTROL_IDS) {
        const el = doc.getElementById(id);
        if (!el) continue;
        const n = Number(el.value);
        values[id] = Number.isFinite(n) ? n : el.value;
    }

    const checks = {};
    for (const id of STYLE_CHECK_IDS) {
        const el = doc.getElementById(id);
        if (el) checks[id] = Boolean(el.checked);
    }

    return {
        label: 'My Style',
        description: 'Saved from the studio controls.',
        font: fontEl ? fontEl.value : undefined,
        paper: paperEl ? paperEl.value : undefined,
        pagePreset: pageEl ? pageEl.value : undefined,
        ink: typeof getInk === 'function' ? getInk() : undefined,
        values,
        checks,
        savedAt: new Date().toISOString()
    };
}

/**
 * Applies a style bundle to the studio controls.
 * Returns true when at least the font control was found.
 */
export function applyStyleBundle(style, { setInk, sliderSuffix = {} } = {}) {
    const doc = typeof document !== 'undefined' ? document : null;
    if (!doc || !style || typeof style !== 'object') return false;

    let touched = false;

    const fontEl = doc.getElementById('fontArchetype');
    if (fontEl && style.font) {
        fontEl.value = style.font;
        fontEl.dispatchEvent(new Event('input', { bubbles: true }));
        touched = true;
    }

    const paperEl = doc.getElementById('paperStyle');
    if (paperEl && style.paper) {
        paperEl.value = style.paper;
        paperEl.dispatchEvent(new Event('input', { bubbles: true }));
    }

    const pageEl = doc.getElementById('pagePreset');
    if (pageEl && style.pagePreset) {
        pageEl.value = style.pagePreset;
        // The studio listens on `input` for SELECTs (delegated listener in events.js);
        // `change` alone would set the value without re-rendering.
        pageEl.dispatchEvent(new Event('input', { bubbles: true }));
        pageEl.dispatchEvent(new Event('change', { bubbles: true }));
    }

    for (const [id, value] of Object.entries(style.values || {})) {
        const el = doc.getElementById(id);
        if (!el) continue;
        el.value = String(value);
        const label = doc.getElementById('val_' + id);
        if (label) label.textContent = String(el.value) + (sliderSuffix[id] || '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    for (const [id, checked] of Object.entries(style.checks || {})) {
        const el = doc.getElementById(id);
        if (el) {
            el.checked = Boolean(checked);
            el.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    if (style.ink && typeof setInk === 'function') setInk(style.ink);

    return touched;
}

/**
 * Builds the dropdown contents: an entry for the saved custom style (when one
 * exists) followed by every curated preset.
 *
 * @param {object} presets  Curated presets, keyed by id.
 * @param {object|null} saved  The saved custom style bundle, if any.
 * @returns {Array<{value:string,label:string,description:string,saved:boolean}>}
 */
export function listStyleChoices(presets = {}, saved = null) {
    const out = [];
    if (saved) {
        out.push({
            value: '__saved__',
            label: saved.label || 'My Style',
            description: saved.description || 'Your saved starting look.',
            saved: true
        });
    }
    for (const [key, preset] of Object.entries(presets)) {
        out.push({
            value: key,
            label: preset.label || key,
            description: preset.description || '',
            saved: false
        });
    }
    return out;
}

export default {
    STYLE_STORAGE_KEY,
    STYLE_CONTROL_IDS,
    STYLE_CHECK_IDS,
    loadStyleDefaults,
    saveStyleDefaults,
    clearStyleDefaults,
    loadSavedStyle,
    saveSavedStyle,
    clearSavedStyle,
    captureCurrentStyle,
    applyStyleBundle,
    listStyleChoices
};
