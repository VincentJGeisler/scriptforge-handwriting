/**
 * Named handwriting style presets.
 *
 * A preset is a shorthand for the frontmatter keys that describe *how you write* —
 * hand archetype, ink, stationery and seed — so a note does not have to restate them
 * every time. Presets expand into ordinary frontmatter keys, and any key written
 * explicitly in the note overrides the preset value.
 *
 *   style: vince
 *   ink: crimson        # overrides the preset's ink
 *
 * Pure module: no DOM, no Node APIs. Safe to import from the browser reader and the
 * MCP server, matching shared/note-format.mjs.
 */

export const STYLE_PRESETS = {
    vince: {
        font: 'Caveat',
        ink: 'graphite',
        paper: 'engineering_grid',
        seed: 4217
    }
};

export const SUPPORTED_STYLES = Object.keys(STYLE_PRESETS);

/**
 * Expands a `style:` value into concrete frontmatter keys.
 *
 * @param {string} name        Preset name, case-insensitive.
 * @param {object} meta        Parsed frontmatter. Explicit keys win over the preset.
 * @returns {{ meta: object, applied: object|null, error: string|null }}
 *          `applied` is the set of keys the preset actually contributed (i.e. not
 *          already present in `meta`), so callers can report what a preset did.
 */
export function expandStylePreset(name, meta = {}) {
    const key = String(name ?? '').trim().toLowerCase();
    if (!key) return { meta, applied: null, error: null };

    const preset = STYLE_PRESETS[key];
    if (!preset) {
        return {
            meta,
            applied: null,
            error: `Unknown style preset "${name}". Known presets: ${SUPPORTED_STYLES.join(', ') || 'none'}.`
        };
    }

    const out = { ...meta };
    const applied = {};
    for (const [k, v] of Object.entries(preset)) {
        if (out[k] === undefined || out[k] === null || out[k] === '') {
            out[k] = v;
            applied[k] = v;
        }
    }
    return { meta: out, applied, error: null };
}

/**
 * Resolves the effective style for a note: expands any preset, then reapplies explicit
 * values so they win. Returns frontmatter suitable for writing back to disk, so a note
 * saved through the studio stays self-describing instead of depending on the preset file.
 */
export function resolveFrontmatterStyle(meta = {}) {
    const explicit = { ...meta };
    const styleName = explicit.style;
    delete explicit.style;

    const { meta: merged, applied, error } = expandStylePreset(styleName, explicit);
    if (error) return { meta: explicit, applied: null, error };

    // Explicit frontmatter always wins over the preset.
    for (const [k, v] of Object.entries(explicit)) merged[k] = v;

    return { meta: merged, applied, error: null, style: styleName || null };
}
