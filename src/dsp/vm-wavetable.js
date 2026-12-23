// src/dsp/vm-wavetable.js
// Morphing wavetable built from 5 CSV keyframes (FOLD 1..5, quarter-cycle 0..1 mirrored to full cycle)

export const VM_TABLE_SIZE = 256;

// Quarter-cycle (phase 0..0.25, x 0..1) 21-point curves for FOLD 1..5
const CSV_QUARTER_FRAMES = [
    [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1],
    [0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.75, 1.8],
    [0, 0.05, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1, 1.2, 1.35, 1.45, 1.4, 1.25, 1.1, 0.95, 0.8, 0.6, 0.4, 0.2, 0],
    [0, 0.1, 0.25, 0.4, 0.6, 0.85, 1.15, 1.25, 1.15, 0.9, 0.65, 0.4, 0.15, -0.1, -0.35, -0.6, -0.85, -1.1, -1.35, -1.6, -1.8],
    [0, 0.2, 0.4, 0.65, 0.95, 1.1, 0.95, 0.55, 0.2, -0.1, -0.4, -0.7, -1, -1.3, -1.6, -1.8, -1.5, -1.1, -0.7, -0.3, 0.1]
];

const NORM_SCALE = 1.0 / 1.8;

function sampleQuarter(frame, u) {
    // u in [0, 1] maps across the 21 quarter-cycle points
    const maxIdx = frame.length - 1;
    const pos = Math.max(0, Math.min(1, u)) * maxIdx;
    const i0 = Math.floor(pos);
    const i1 = Math.min(maxIdx, i0 + 1);
    const frac = pos - i0;
    return frame[i0] + (frame[i1] - frame[i0]) * frac;
}

function evalFullCycle(frame, phase) {
    // Mirror quarter-cycle via triangle symmetry:
    // 0..0.25: +f(4p), 0.25..0.5: +f(2-4p), 0.5..0.75: -f(4p-2), 0.75..1.0: -f(4-4p)
    let val;
    if (phase < 0.25) val = sampleQuarter(frame, phase * 4.0);
    else if (phase < 0.5) val = sampleQuarter(frame, 2.0 - phase * 4.0);
    else if (phase < 0.75) val = -sampleQuarter(frame, phase * 4.0 - 2.0);
    else val = -sampleQuarter(frame, 4.0 - phase * 4.0);
    return val * NORM_SCALE;
}

export const VM_TABLES = CSV_QUARTER_FRAMES.map((frame) => {
    const buf = new Float32Array(VM_TABLE_SIZE);
    for (let i = 0; i < VM_TABLE_SIZE; i++) {
        buf[i] = evalFullCycle(frame, i / VM_TABLE_SIZE);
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
    const p = phase - Math.floor(phase);
    const maxFrame = VM_TABLES.length - 1; // 4 (FOLD 1..5)
    const fPos = Math.max(0.0, Math.min(maxFrame, foldGain - 1.0));
    const f0 = Math.floor(fPos);
    const f1 = Math.min(maxFrame, f0 + 1);
    const fFrac = fPos - f0;

    const v0 = readTable(VM_TABLES[f0], p);
    if (f0 === f1 || fFrac === 0.0) return v0;
    const v1 = readTable(VM_TABLES[f1], p);
    return v0 + (v1 - v0) * fFrac;
}
