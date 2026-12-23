// src/dsp/vm-wavetable.js
// Hybrid Wavetable + Continuous Folder:
// FOLD 1..2 morphs Row 1 -> Row 2 (zero-crossing shelf & range expansion)
// FOLD 2..5 drives Row 2 through continuous +/-1.0 (1.8) folding so peaks stay sharp at all intermediate values

export const VM_TABLE_SIZE = 256;

const CSV_QUARTER_FRAMES = [
    // Row 1 (FOLD = 1.0): Pure triangle (peak 1.0 / 1.8)
    [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1],
    // Row 2 (FOLD = 2.0): Zero-crossing shelf + full 1.8 peak
    [0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.75, 1.8]
];

const NORM_SCALE = 1.0 / 1.8;

function sampleQuarter(frame, u) {
    const maxIdx = frame.length - 1;
    const pos = Math.max(0, Math.min(1, u)) * maxIdx;
    const i0 = Math.floor(pos);
    const i1 = Math.min(maxIdx, i0 + 1);
    const frac = pos - i0;
    return frame[i0] + (frame[i1] - frame[i0]) * frac;
}

function evalFullCycle(frame, phase) {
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

function triFold(u) {
    let t = u * 0.25 + 0.25;
    t -= Math.floor(t);
    return 4.0 * Math.abs(t - 0.5) - 1.0;
}

export function evalVmWavetable(phase, foldGain) {
    const p = phase - Math.floor(phase);
    const g = Math.max(1.0, Math.min(5.0, foldGain));
    if (g <= 2.0) {
        const frac = g - 1.0;
        const v0 = readTable(VM_TABLES[0], p);
        if (frac <= 0.0) return v0;
        const v1 = readTable(VM_TABLES[1], p);
        return v0 + (v1 - v0) * frac;
    }
    // FOLD 2..5: drive Row 2 curve (1.0x .. 4.0x) and fold sharply at +/-1.0 (+/-1.8)
    const v1 = readTable(VM_TABLES[1], p);
    const drive = 1.0 + (g - 2.0);
    return triFold(v1 * drive);
}
