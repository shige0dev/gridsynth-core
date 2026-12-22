// src/dsp/vm-wavetable.js
// Morphing wavetable keyframes modeled from real Volca Modular wavefolder oscilloscope captures

export const VM_TABLE_SIZE = 256;

// Each frame is a piecewise-linear anchor list [phase (0..1), amplitude (-1..1)]
const KEYFRAME_ANCHORS = [
    // Frame 0 (FOLD = 1.0): Pure triangle
    [[0, 0], [0.25, 1], [0.5, 0], [0.75, -1], [1, 0]],

    // Frame 1 (FOLD ~ 1.8): Narrow zero-crossing shelf + sharp peaks
    [[0, 0], [0.10, 0.14], [0.25, 1.0], [0.40, 0.14], [0.50, 0], [0.60, -0.14], [0.75, -1.0], [0.90, -0.14], [1, 0]],

    // Frame 2 (FOLD ~ 2.6): Shallow M/W fold + center shelf
    [[0, 0], [0.08, 0.05], [0.16, 0.95], [0.25, 0.48], [0.34, 0.92], [0.42, 0.05], [0.50, 0], [0.58, -0.05], [0.66, -0.92], [0.75, -0.48], [0.84, -0.95], [0.92, -0.05], [1, 0]],

    // Frame 3 (FOLD ~ 3.5): Deep M/W fold reaching near zero-crossing
    [[0, 0], [0.06, 0.02], [0.14, 0.96], [0.25, 0.18], [0.36, 0.94], [0.44, 0.02], [0.50, 0], [0.56, -0.02], [0.64, -0.94], [0.75, -0.18], [0.86, -0.96], [0.94, -0.02], [1, 0]],

    // Frame 4 (FOLD ~ 4.3): Outer peaks punch across zero; center peak emerges
    [[0, 0], [0.05, -0.65], [0.13, 0.95], [0.20, 0.42], [0.27, 0.90], [0.36, -0.75], [0.43, 0.02], [0.50, 0.62], [0.60, -0.96], [0.69, -0.42], [0.77, -0.90], [0.88, 0.88], [0.95, -0.12], [1, 0]],

    // Frame 5 (FOLD ~ 5.2): Multi-peak M/W + tall center spike
    [[0, 0], [0.05, -0.82], [0.13, 0.98], [0.20, 0.02], [0.27, 0.96], [0.36, -0.82], [0.43, 0.72], [0.52, -0.98], [0.62, -0.96], [0.69, -0.10], [0.76, -0.95], [0.88, 0.94], [0.95, -0.05], [1, 0]],

    // Frame 6 (FOLD = 6.0): Final dense multi-fold state with center step & asymmetric envelope
    [[0, 0], [0.06, -0.92], [0.13, 0.98], [0.19, 0.15], [0.25, 0.94], [0.33, -0.85], [0.38, -0.05], [0.40, 0.05], [0.46, 0.78], [0.54, -0.98], [0.61, -0.25], [0.67, -0.94], [0.76, 0.95], [0.83, -0.08], [0.90, 0.94], [0.96, -0.20], [1, 0]]
];

function sampleAnchors(anchors, phase) {
    for (let i = 0; i < anchors.length - 1; i++) {
        const p0 = anchors[i][0];
        const p1 = anchors[i + 1][0];
        if (phase >= p0 && phase <= p1) {
            const span = p1 - p0;
            const frac = span > 0 ? (phase - p0) / span : 0;
            return anchors[i][1] + (anchors[i + 1][1] - anchors[i][1]) * frac;
        }
    }
    return 0;
}

export const VM_TABLES = KEYFRAME_ANCHORS.map((anchors) => {
    const buf = new Float32Array(VM_TABLE_SIZE);
    for (let i = 0; i < VM_TABLE_SIZE; i++) {
        buf[i] = sampleAnchors(anchors, i / VM_TABLE_SIZE);
    }
    return buf;
});

function readTable(table, phase) {
    const pos = phase * VM_TABLE_SIZE;
    const i0 = Math.floor(pos) & (VM_TABLE_SIZE - 1);
    const i1 = (i0 + 1) & (VM_TABLE_SIZE - 1);
    const frac = pos - Math.floor(pos);
    return table[i0] + (table[i1] - table[i0]) * frac;
}

export function evalVmWavetable(phase, foldGain) {
    let p = phase - Math.floor(phase);
    if (foldGain <= 1.0) {
        return readTable(VM_TABLES[0], p) * foldGain;
    }
    const maxFrame = VM_TABLES.length - 1;
    const norm = Math.max(0.0, Math.min(1.0, (foldGain - 1.0) / 5.0));
    const fPos = norm * maxFrame;
    const f0 = Math.floor(fPos);
    const f1 = Math.min(maxFrame, f0 + 1);
    const fFrac = fPos - f0;

    const v0 = readTable(VM_TABLES[f0], p);
    if (f0 === f1 || fFrac === 0.0) return v0;
    const v1 = readTable(VM_TABLES[f1], p);
    return v0 + (v1 - v0) * fFrac;
}
