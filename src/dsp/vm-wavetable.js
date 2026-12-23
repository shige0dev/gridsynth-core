// src/dsp/vm-wavetable.js
// Feature-point (phase, amplitude) morphing across FOLD 1..5 keyframes
// Preserves sharp folding peaks and non-uniform peak heights (1.0 -> 1.8 -> 1.45 -> 1.25 -> 1.0) at all intermediate values

// Quarter-cycle feature points [u (0..1), y] for FOLD 1..5:
// [start, zero-shelf, 1st peak, 1st trough, quarter-end]
const FEATURE_FRAMES = [
    // FOLD 1: Pure triangle (0 -> 1.0)
    [[0.00, 0.00], [0.10, 0.10], [1.00, 1.00], [1.00, 1.00], [1.00, 1.00]],
    // FOLD 2: Zero-crossing shelf + expanded 1.8 peak
    [[0.00, 0.00], [0.10, 0.10], [1.00, 1.80], [1.00, 1.80], [1.00, 1.80]],
    // FOLD 3: Peak drops to 1.45 at u=0.55 and folds down to 0
    [[0.00, 0.00], [0.10, 0.10], [0.55, 1.45], [1.00, 0.00], [1.00, 0.00]],
    // FOLD 4: Peak 1.25 at u=0.35, trough punches to -1.8
    [[0.00, 0.00], [0.05, 0.15], [0.35, 1.25], [1.00, -1.80], [1.00, -1.80]],
    // FOLD 5: Peak 1.0 at u=0.20, trough -1.7 at u=0.70, folds back to 0.1
    [[0.00, 0.00], [0.05, 0.30], [0.20, 1.00], [0.70, -1.70], [1.00, 0.10]]
];

const NORM_SCALE = 1.0 / 1.8;

function evalQuarterFeature(f0, f1, frac, u) {
    // Interpolate feature points (u, y) themselves so peaks stay sharp while moving
    let prevU = 0.0;
    let prevY = 0.0;
    for (let k = 1; k < 5; k++) {
        const curU = f0[k][0] + (f1[k][0] - f0[k][0]) * frac;
        const curY = f0[k][1] + (f1[k][1] - f0[k][1]) * frac;
        if (u <= curU || k === 4) {
            const span = curU - prevU;
            if (span <= 1e-6) return curY;
            const segFrac = Math.max(0.0, Math.min(1.0, (u - prevU) / span));
            return prevY + (curY - prevY) * segFrac;
        }
        prevU = curU;
        prevY = curY;
    }
    return prevY;
}

export function evalVmWavetable(phase, foldGain) {
    const p = phase - Math.floor(phase);
    const maxFrame = FEATURE_FRAMES.length - 1; // 4 (FOLD 1..5)
    const fPos = Math.max(0.0, Math.min(maxFrame, foldGain - 1.0));
    const idx0 = Math.floor(fPos);
    const idx1 = Math.min(maxFrame, idx0 + 1);
    const frac = fPos - idx0;

    const f0 = FEATURE_FRAMES[idx0];
    const f1 = FEATURE_FRAMES[idx1];

    let val;
    if (p < 0.25) val = evalQuarterFeature(f0, f1, frac, p * 4.0);
    else if (p < 0.5) val = evalQuarterFeature(f0, f1, frac, 2.0 - p * 4.0);
    else if (p < 0.75) val = -evalQuarterFeature(f0, f1, frac, p * 4.0 - 2.0);
    else val = -evalQuarterFeature(f0, f1, frac, 4.0 - p * 4.0);

    return val * NORM_SCALE;
}
