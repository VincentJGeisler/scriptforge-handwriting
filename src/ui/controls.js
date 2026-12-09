/**
 * ScriptForge UI Controls & Action Handlers (`src/ui/controls.js` - Wave 3)
 * Handles presets, snippets, sliders, ink switching, zoom, mobile tabs, and PDF/PNG exports.
 */

import { state, setHandSeed, setInkKey, toggleInspectVariance } from '../core/state.js';
import { PRESETS } from '../data/presets.js';
import { STYLE_PRESETS, DEFAULT_STYLE_PRESET } from '../data/style-presets.js';
import { SNIPPETS, SNIPPET_CATEGORIES } from './snippets.js';
import {
    loadStyleDefaults,
    saveStyleDefaults,
    loadSavedStyle,
    saveSavedStyle,
    captureCurrentStyle,
    applyStyleBundle,
    listStyleChoices
} from './styleStore.js';
import { renderFullPage } from '../render/page.js';
import { setPageDirective, PAGE_PRESETS } from '../render/spatialLayout.js';
import { exportMultiPagePdf, exportCurrentPagePng } from '../render/pdfExport.js';

let renderFrameId = null;
let activeInsertCategory = 'All';

export function scheduleRender() {
    if (renderFrameId) cancelAnimationFrame(renderFrameId);
    renderFrameId = requestAnimationFrame(() => {
        renderFullPage();
    });
}

export function updateSlider(id, suffix = '') {
    const el = document.getElementById(id);
    const valEl = document.getElementById('val_' + id);
    if (el && valEl) {
        valEl.textContent = el.value + suffix;
    }
    scheduleRender();
}

export function setInk(inkKey) {
    setInkKey(inkKey);
    document.querySelectorAll('.ink-btn').forEach(btn => {
        btn.classList.remove('ring-2', 'ring-indigo-400');
    });
    const activeBtn = document.getElementById('ink_' + inkKey);
    if (activeBtn) {
        activeBtn.classList.add('ring-2', 'ring-indigo-400');
    }
    scheduleRender();
}

export function regenerateSeed() {
    setHandSeed();
    scheduleRender();
}

export function toggleVarianceInspector() {
    const active = toggleInspectVariance();
    const btn = document.getElementById('inspectBtn');
    const legend = document.getElementById('inspectorLegend');
    if (btn) {
        btn.classList.toggle('bg-emerald-900/60', active);
        btn.classList.toggle('border-emerald-500', active);
        btn.classList.toggle('text-emerald-200', active);
    }
    if (legend) {
        legend.classList.toggle('hidden', !active);
    }
    scheduleRender();
}

export function loadPreset(key) {
    const editor = document.getElementById('docInput');
    if (editor && PRESETS[key]) {
        editor.value = PRESETS[key];
        const pageMatch = editor.value.match(/^@page\b[^\n]*\bsize=([a-zA-Z0-9-]+)/m);
        const pageSelect = document.getElementById('pagePreset');
        if (pageMatch && pageSelect) pageSelect.value = pageMatch[1].toLowerCase();
        scheduleRender();
    }
}

const SLIDER_SUFFIX = { slantAngle: '°' };

/**
 * Applies a curated starting style. Every value remains editable afterwards;
 * the preset only moves the existing controls.
 */
export function applyStylePreset(key = DEFAULT_STYLE_PRESET) {
    const preset = STYLE_PRESETS[key];
    if (!preset) return null;

    const font = document.getElementById('fontArchetype');
    if (font) font.value = preset.font;

    const paper = document.getElementById('paperStyle');
    if (paper) paper.value = preset.paper;

    for (const [id, value] of Object.entries(preset.values || {})) {
        const el = document.getElementById(id);
        if (!el) continue;
        el.value = String(value);
        const label = document.getElementById('val_' + id);
        if (label) label.textContent = String(el.value) + (SLIDER_SUFFIX[id] || '');
    }

    for (const [id, checked] of Object.entries(preset.checks || {})) {
        const el = document.getElementById(id);
        if (el) el.checked = Boolean(checked);
    }

    setInk(preset.ink);

    document.querySelectorAll('[data-action="stylePreset"]').forEach(btn => {
        const active = btn.getAttribute('data-arg') === key;
        btn.dataset.active = active ? 'true' : 'false';
        btn.classList.toggle('ring-2', active);
        btn.classList.toggle('ring-indigo-400', active);
        btn.classList.toggle('border-indigo-500', active);
        btn.classList.toggle('border-slate-700', !active);
        btn.classList.toggle('text-white', active);
        btn.classList.toggle('text-slate-200', !active);
    });

    const hint = document.getElementById('stylePresetHint');
    if (hint) hint.textContent = preset.description;

    syncStylePresetSelect(key);

    scheduleRender();
    return key;
}

export function resetStylePreset() {
    return applyStylePreset(DEFAULT_STYLE_PRESET);
}

/** Current ink key, for capturing a style bundle. */
export function getInk() {
    return state.inkKey;
}

/**
 * Fills the style dropdown with the saved custom style (if any) followed by every
 * curated preset, and wires change handling.
 */
export async function initStylePresetSelect() {
    const select = document.getElementById('stylePresetSelect');
    if (!select) return;

    const { style: saved } = await loadSavedStyle();
    const choices = listStyleChoices(STYLE_PRESETS, saved);

    select.innerHTML = '';
    for (const choice of choices) {
        const option = document.createElement('option');
        option.value = choice.value;
        option.textContent = choice.saved ? `${choice.label} (saved)` : choice.label;
        if (choice.description) option.title = choice.description;
        select.appendChild(option);
    }

    select.addEventListener('change', async () => {
        const value = select.value;
        if (value === '__saved__') {
            const { style: bundle } = await loadSavedStyle();
            if (bundle) {
                applyStyleBundle(bundle, { setInk, sliderSuffix: SLIDER_SUFFIX });
                const hint = document.getElementById('stylePresetHint');
                if (hint) hint.textContent = bundle.description || 'Your saved starting look.';
                scheduleRender();
            }
        } else if (STYLE_PRESETS[value]) {
            applyStylePreset(value);
        }
    });

    return select;
}

/** Keeps the dropdown in step when a preset is applied from a button. */
function syncStylePresetSelect(key) {
    const select = document.getElementById('stylePresetSelect');
    if (!select) return;
    if ([...select.options].some(o => o.value === key)) select.value = key;
}

/** Saves whatever the studio currently shows as the starting look for new sessions. */
export async function saveCurrentStyleAsDefault() {
    const bundle = captureCurrentStyle(getInk);
    const hint = document.getElementById('styleSaveHint');
    if (!bundle) return false;

    const { ok, source, errors } = await saveSavedStyle(bundle);

    if (hint) {
        hint.classList.remove('hidden');
        if (ok) {
            hint.textContent = source === 'file'
                ? `Saved to ${'~/.scriptforge/style.json'}. New sessions start from this look.`
                : 'Saved to this browser. New sessions will start from this look.';
        } else {
            hint.textContent = `Could not save — ${errors[0] || 'storage unavailable.'}`;
        }
    }

    if (ok) {
        const select = document.getElementById('stylePresetSelect');
        if (select) {
            if (![...select.options].some(o => o.value === '__saved__')) {
                const option = document.createElement('option');
                option.value = '__saved__';
                option.textContent = 'My Style (saved)';
                select.insertBefore(option, select.firstChild);
            }
            select.value = '__saved__';
        }
    }

    return ok;
}

/** Applies the saved starting look at startup, falling back to the default preset. */
export async function initSavedStyle() {
    const { style: saved } = await loadSavedStyle();
    if (saved && applyStyleBundle(saved, { setInk, sliderSuffix: SLIDER_SUFFIX })) {
        const hint = document.getElementById('stylePresetHint');
        if (hint) hint.textContent = saved.description || 'Your saved starting look.';
        const select = document.getElementById('stylePresetSelect');
        if (select && [...select.options].some(o => o.value === '__saved__')) {
            select.value = '__saved__';
        }
        return true;
    }
    applyStylePreset(DEFAULT_STYLE_PRESET);
    return false;
}

/**
 * Writes the chosen page preset into the document's leading @page directive so the
 * dropdown and the note text cannot disagree about page geometry.
 *
 * Preserves cursor position by tracking how the text length changed.
 */
export function syncPageDirective(presetId) {
    const editor = document.getElementById('docInput');
    const preset = PAGE_PRESETS[presetId];
    if (!editor || !preset) return false;

    const before = editor.value;
    const after = setPageDirective(before, preset);
    if (after === before) return false;

    // Keep the caret where the user left it, offset by the change in text length
    // before the caret position.
    const caret = editor.selectionStart ?? before.length;
    const delta = after.length - before.length;

    editor.value = after;
    const next = Math.max(0, Math.min(after.length, caret + delta));
    try {
        editor.setSelectionRange(next, next);
    } catch {
        // Some input states disallow selection changes; harmless.
    }

    return true;
}

export function insertAtCursor(insertStr) {
    const editor = document.getElementById('docInput');
    if (!editor || !insertStr) return;
    const start = editor.selectionStart ?? editor.value.length;
    const end = editor.selectionEnd ?? start;
    const text = editor.value;
    editor.value = text.slice(0, start) + insertStr + text.slice(end);
    editor.selectionStart = editor.selectionEnd = start + insertStr.length;
    editor.focus();
    scheduleRender();
}

export function insertSnippet(type) {
    const snippets = {
        math_frac: `\n$$ f(x) = \\int_{0}^{\\pi} \\frac{\\sin(x) + \\sqrt{x^2 + 1}}{2\\alpha} dx $$\n`,
        math_matrix: `\n$$ A = \\begin{bmatrix} \\lambda_1 & -\\omega \\\\ \\omega & \\lambda_2 \\end{bmatrix}, \\quad g(x) = \\begin{cases} x^2 & x \\geq 0 \\\\ -x & x < 0 \\end{cases} $$\n`,
        diag_bitfield: `\n[DIAGRAM: bitfield | bits=32 | fields=Opcode:6,R1:4,R2:4,R3:4,Unused:14]\n`,
        diag_grid: `\n[DIAGRAM: grid | cols=Cycle,1,2,3,4,5,6 | rows=I1~IF~ID~EX~MEM~WB~;I2~~IF~ID~EX~MEM~WB]\n`,
        diag_kmap: `\n[DIAGRAM: kmap | vars=A,B,C,D | ones=0,2,5,7,8,10,13,15]\n`,
        diag_circuit: `\n[DIAGRAM: schematic | type=flipflop | ff=SR | target=T]\n`,
        diag_dfa: `\n[DIAGRAM: dfa | states=q0,q1,q2 | accept=q2 | edges=q0->q1:0,q1->q2:1,q0->q0:1,q1->q1:0,q2->q1:0]\n`,
        diag_tree: `\n[DIAGRAM: tree | edges=50->30,50->70,30->20,30->40,70->60,70->80]\n`,
        diag_plot: `\n[DIAGRAM: canvas2d | fn=4*x^3 | domain=0,1 | shade=0.33,0.67 | xlabel=x | ylabel=f(x) | label=f(x)=4x^3]\n`,
        diag_svg: `\n[DIAGRAM: svg | <svg viewBox="0 0 320 95"><rect x="15" y="20" width="80" height="48" stroke="#1b3b8c" fill="none"/><text x="32" y="50">Source</text><line x1="95" y1="44" x2="175" y2="44" stroke="#1b3b8c"/><circle cx="215" cy="44" r="32" stroke="#b91c1c" fill="none"/><text x="196" y="49">Sink</text></svg>]\n`,
        strike: ` ~~mistake~~ `,
        pagebreak: `\n---PAGE---\n`
    };
    insertAtCursor(snippets[type] || '');
}

export function insertCustomImageTag() {
    const editor = document.getElementById('docInput');
    if (editor && !editor.value.includes('[DIAGRAM: custom_image]')) {
        editor.value += '\n\n[DIAGRAM: custom_image]\n';
    }
    scheduleRender();
}

// ---------------------------------------------------------------------------
// Insert Diagram / Block palette
// ---------------------------------------------------------------------------
export function openInsertPalette() {
    const modal = document.getElementById('insertPaletteModal');
    if (!modal) return;
    activeInsertCategory = 'All';
    const search = document.getElementById('insertPaletteSearch');
    if (search) search.value = '';
    renderInsertPalette();
    modal.classList.remove('hidden');
    modal.classList.add('open');
    if (search) setTimeout(() => search.focus(), 40);
}

export function closeInsertPalette() {
    const modal = document.getElementById('insertPaletteModal');
    if (modal) {
        modal.classList.remove('open');
        modal.classList.add('hidden');
    }
}

export function setInsertCategory(category) {
    activeInsertCategory = category || 'All';
    renderInsertPalette();
}

export function renderInsertPalette() {
    const grid = document.getElementById('insertPaletteGrid');
    const catBar = document.getElementById('insertPaletteCategories');
    if (!grid) return;

    if (catBar) {
        catBar.innerHTML = '';
        for (const cat of SNIPPET_CATEGORIES) {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = `insert-category-chip${cat === activeInsertCategory ? ' active' : ''}`;
            chip.setAttribute('data-action', 'insertPaletteCategory');
            chip.setAttribute('data-arg', cat);
            chip.textContent = cat;
            catBar.appendChild(chip);
        }
    }

    const query = (document.getElementById('insertPaletteSearch')?.value || '').trim().toLowerCase();
    const items = SNIPPETS.filter((item) => {
        if (activeInsertCategory !== 'All' && item.category !== activeInsertCategory) return false;
        if (!query) return true;
        return `${item.title} ${item.desc} ${item.category} ${item.id}`.toLowerCase().includes(query);
    });

    grid.innerHTML = '';
    if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'insert-palette-empty';
        empty.textContent = 'No presets match that search.';
        grid.appendChild(empty);
        return;
    }

    for (const item of items) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'insert-palette-card';
        card.setAttribute('data-action', 'insertPaletteItem');
        card.setAttribute('data-arg', item.id);

        const title = document.createElement('span');
        title.className = 'insert-palette-title';
        title.textContent = item.title;

        const meta = document.createElement('span');
        meta.className = 'insert-palette-cat';
        meta.textContent = item.category;

        const desc = document.createElement('span');
        desc.className = 'insert-palette-desc';
        desc.textContent = item.desc;

        card.append(title, meta, desc);
        grid.appendChild(card);
    }
}

export function insertPaletteSnippet(id) {
    const item = SNIPPETS.find((entry) => entry.id === id);
    if (!item) return;

    // Page presets must live at the very top of the document.
    if (item.snippet.trim().startsWith('@page')) {
        const editor = document.getElementById('docInput');
        if (editor) {
            const prefix = item.snippet.trim();
            editor.value = `${prefix}\n\n${editor.value}`;
            editor.selectionStart = editor.selectionEnd = prefix.length + 2;
            editor.focus();
            scheduleRender();
        }
        closeInsertPalette();
        return;
    }

    insertAtCursor(item.snippet);
    closeInsertPalette();
}

// ---------------------------------------------------------------------------
// Expanded canvas viewer
// ---------------------------------------------------------------------------
export function openCanvasExpand() {
    const modal = document.getElementById('canvasExpandModal');
    const stack = document.getElementById('expandedCanvasStack');
    if (!modal || !stack) return;

    const canvases = Array.from(document.querySelectorAll('canvas.notebook-page-canvas:not(.hidden)'))
        .filter((cv) => !cv.closest('#canvasExpandModal'));
    if (canvases.length === 0) return;

    stack.innerHTML = '';
    const maxW = 1800;
    canvases.forEach((cv, idx) => {
        const scale = Math.min(1, maxW / Math.max(1, cv.width));
        const clone = document.createElement('canvas');
        clone.width = Math.max(1, Math.round(cv.width * scale));
        clone.height = Math.max(1, Math.round(cv.height * scale));
        clone.className = 'expanded-page-canvas';
        clone.getContext('2d').drawImage(cv, 0, 0, clone.width, clone.height);

        const wrap = document.createElement('div');
        wrap.className = 'expanded-page';
        const label = document.createElement('div');
        label.className = 'expanded-page-label';
        label.textContent = `Page ${idx + 1} of ${canvases.length}`;
        wrap.append(label, clone);
        stack.appendChild(wrap);
    });

    const count = document.getElementById('expandedPageCount');
    if (count) count.textContent = `${canvases.length} page${canvases.length === 1 ? '' : 's'}`;

    modal.classList.remove('hidden');
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
}

export async function downloadSkill() {
    try {
        const response = await fetch(`skills/scriptforge-notes/SKILL.md?t=${Date.now()}`, {
            cache: 'no-store'
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const text = await response.text();
        const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'scriptforge-notes-SKILL.md';
        document.body.appendChild(link);
        link.click();
        if (typeof link.remove === 'function') link.remove();
        else document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch (err) {
        console.error('[ScriptForge] skill download failed:', err);
        alert('Could not download the skill file. Make sure the studio server is running.');
    }
}

export function closeCanvasExpand() {
    const modal = document.getElementById('canvasExpandModal');
    const stack = document.getElementById('expandedCanvasStack');
    if (modal) {
        modal.classList.remove('open');
        modal.classList.add('hidden');
    }
    if (stack) stack.innerHTML = '';
    document.body.style.overflow = '';
}

export function toggleModal(id) {
    const el = document.getElementById(id || 'vlmModal');
    if (el) el.classList.toggle('hidden');
}

export function setZoom(delta) {
    if (delta === 'reset') {
        state.zoomLevel = 1.0;
    } else {
        state.zoomLevel = Math.max(0.65, Math.min(1.45, Number((state.zoomLevel + Number(delta)).toFixed(2))));
    }
    const zoomLbl = document.getElementById('zoomLabel');
    if (zoomLbl) zoomLbl.textContent = `${Math.round(state.zoomLevel * 100)}%`;
    scheduleRender();
}

export function switchMobileTab(tabName) {
    state.mobileTab = tabName;
    const panels = {
        editor: document.getElementById('panelEditor'),
        preview: document.getElementById('panelPreview'),
        controls: document.getElementById('panelControls')
    };
    Object.entries(panels).forEach(([k, el]) => {
        if (!el) return;
        if (k === tabName) {
            el.classList.remove('mobile-hidden');
        } else {
            el.classList.add('mobile-hidden');
        }
    });
    document.querySelectorAll('[data-action="mobileTab"]').forEach(btn => {
        const active = btn.getAttribute('data-arg') === tabName;
        // Tailwind's `border` utility inherits `currentColor`, so an inactive tab
        // must keep an explicit `border-transparent` instead of losing its colour.
        btn.classList.toggle('text-indigo-400', active);
        btn.classList.toggle('text-slate-300', !active);
        btn.classList.toggle('border-indigo-500', active);
        btn.classList.toggle('border-transparent', !active);
    });
}

export function exportCurrentPage() {
    exportCurrentPagePng();
}

export function exportPdfDocument() {
    exportMultiPagePdf();
}
