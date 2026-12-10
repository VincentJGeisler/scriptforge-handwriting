/**
 * ScriptForge Application Entry Point (`src/main.js` - Wave 3)
 */

import { PRESETS } from './data/presets.js';
import { initEvents } from './ui/events.js';
import { applyStylePreset, loadPreset, initStylePresetSelect, initSavedStyle } from './ui/controls.js';
import { initNotes } from './ui/notes.js';
import { renderFullPage } from './render/page.js';

function bootScriptForge() {
    paintLucideIcons();
    console.info(
        '%c ScriptForge Studio %c offline notes • @shyler-web ',
        'background:#1e293b;color:#38bdf8;font-weight:700;padding:2px 5px;border-radius:4px 0 0 4px',
        'background:#0ea5e9;color:#f8fafc;padding:2px 5px;border-radius:0 4px 4px 0'
    );

    const docInput = document.getElementById('docInput');
    if (docInput && !docInput.value.trim()) {
        if (PRESETS.spatial_cheatsheet) loadPreset('spatial_cheatsheet');
        else docInput.value = PRESETS.ee_kmap;
    }

    initEvents();
    // Style init is async (file-backed with a localStorage fallback); the render below
    // runs regardless so the page never waits on storage.
    initStylePresetSelect()
        .then(() => initSavedStyle())
        .catch((err) => console.warn('[ScriptForge] style restore unavailable:', err.message));
    initNotes().catch((err) => console.warn('[ScriptForge] notes library unavailable:', err.message));

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
            renderFullPage();
        });
    } else {
        setTimeout(renderFullPage, 250);
    }
}

/**
 * Lucide is loaded from a CDN with `defer`, so it may be missing or late when
 * the offline-first studio boots. Icons are cosmetic: never let them break the
 * renderer.
 */
function paintLucideIcons() {
    try {
        if (typeof window !== 'undefined' && window.lucide && typeof window.lucide.createIcons === 'function') {
            window.lucide.createIcons();
        }
    } catch (err) {
        console.warn('[ScriptForge] icon hydration skipped:', err.message);
    }
}

if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', bootScriptForge);
} else {
    bootScriptForge();
}

// If the icon CDN resolves after boot, hydrate the icons then.
window.addEventListener('load', paintLucideIcons);
