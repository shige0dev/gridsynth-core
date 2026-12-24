// src/dsp/vm-wavetable.js
// Equal-angle (incident slope == reflected slope) feature-point morphing for FOLD 1..5
// Preserves non-uniform peak heights (1.0 -> 1.8 -> 1.45 -> 1.25 -> 1.0) with exact symmetric reflection angles

// Keyframes: { uShelf, yShelf, yDip, uPeak, yPeak, yFloor, yCeil }
const KEYFRAMES = [
    // FOLD 1: Pure triangle (0 -> 1.0)
    { uShelf: 0.300, yShelf: 0.30, yDip:  0.00, uPeak: 1.000, yPeak: 1.00, yFloor: -1.80, yCeil: 1.00 },
    // FOLD 2: Zero-crossing negative dip (3x width) + expanded 1.8 peak
    { uShelf: 0.300, yShelf: 0.10, yDip: -0.08, uPeak: 1.000, yPeak: 1.80, yFloor: -1.80, yCeil: 1.00 },
    // FOLD 3: 1st reflection (-0.5m)
    { uShelf: 0.300, yShelf: 0.10, yDip: -0.14, uPeak: 0.550, yPeak: 1.45, yFloor: -1.80, yCeil: 1.00 },
    // FOLD 4: 1st reflection deeper
    { uShelf: 0.150, yShelf: 0.15, yDip: -0.10, uPeak: 0.350, yPeak: 1.25, yFloor: -1.80, yCeil: 0.90 },
    // FOLD 5: 1st reflection reaching negative
    { uShelf: 0.150, yShelf: 0.25, yDip:  0.00, uPeak: 0.300, yPeak: 1.05, yFloor: -1.40, yCeil: 0.85 },
    // FOLD 6: 2nd reflection starts (+0.25m)
    { uShelf: 0.120, yShelf: 0.25, yDip:  0.00, uPeak: 0.230, yPeak: 1.05, yFloor: -1.35, yCeil: 0.80 },
    // FOLD 7: 2nd reflection rising
    { uShelf: 0.090, yShelf: 0.25, yDip:  0.00, uPeak: 0.180, yPeak: 1.05, yFloor: -1.30, yCeil: 0.75 },
    // FOLD 8: 2nd reflection approaching zero
    { uShelf: 0.075, yShelf: 0.20, yDip:  0.00, uPeak: 0.150, yPeak: 1.00, yFloor: -1.25, yCeil: 0.70 },
    // FOLD 9: 2nd reflection rising toward ceiling
    { uShelf: 0.060, yShelf: 0.18, yDip:  0.00, uPeak: 0.125, yPeak: 1.00, yFloor: -1.20, yCeil: 0.65 },
    // FOLD 10: 3rd reflection (-0.125m) from yCeil
    { uShelf: 0.045, yShelf: 0.15, yDip:  0.00, uPeak: 0.100, yPeak: 1.00, yFloor: -1.15, yCeil: 0.55 }
];

const NORM_SCALE = 1.0 / 1.8;

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function evalQuarterEqualAngle(k0, k1, frac, u) {
    const uShelf = lerp(k0.uShelf, k1.uShelf, frac);
    const yShelf = lerp(k0.yShelf, k1.yShelf, frac);
    const yDip = lerp(k0.yDip, k1.yDip, frac);
    const uPeak = lerp(k0.uPeak, k1.uPeak, frac);
    const yPeak = lerp(k0.yPeak, k1.yPeak, frac);
    const yFloor = lerp(k0.yFloor, k1.yFloor, frac);
    const yCeil = lerp(k0.yCeil, k1.yCeil, frac);

    if (u <= uShelf) {
        if (uShelf <= 1e-6) return yShelf;
        const t = u / uShelf;
        return yShelf * t + yDip * 4.0 * t * (1.0 - t);
    }

    const span = Math.max(1e-6, uPeak - uShelf);
    const m = (yPeak - yShelf) / span; // Incident slope

    if (u <= uPeak) {
        return yShelf + m * (u - uShelf);
    }

    // First reflection downward with half slope (-m * 0.5)
    const m1 = m * 0.5;
    const downVal = yPeak - m1 * (u - uPeak);
    if (downVal >= yFloor) {
        return downVal;
    }

    // Second reflection upward from yFloor with quarter slope (+m * 0.25)
    const m2 = m1 * 0.5;
    const uFloor = uPeak + (yPeak - yFloor) / Math.max(1e-6, m1);
    const upVal = yFloor + m2 * (u - uFloor);
    if (upVal <= yCeil) {
        return upVal;
    }

    // Third reflection downward from yCeil with eighth slope (-m * 0.125)
    const m3 = m2 * 0.5;
    const uCeil = uFloor + (yCeil - yFloor) / Math.max(1e-6, m2);
    return yCeil - m3 * (u - uCeil);
}

export function evalVmWavetable(phase, foldGain) {
    const p = phase - Math.floor(phase);
    const maxFrame = KEYFRAMES.length - 1; // 4 (FOLD 1..5)
    const fPos = Math.max(0.0, Math.min(maxFrame, foldGain - 1.0));
    const idx0 = Math.floor(fPos);
    const idx1 = Math.min(maxFrame, idx0 + 1);
    const frac = fPos - idx0;

    const k0 = KEYFRAMES[idx0];
    const k1 = KEYFRAMES[idx1];

    let val;
    if (p < 0.25) val = evalQuarterEqualAngle(k0, k1, frac, p * 4.0);
    else if (p < 0.5) val = evalQuarterEqualAngle(k0, k1, frac, 2.0 - p * 4.0);
    else if (p < 0.75) val = -evalQuarterEqualAngle(k0, k1, frac, p * 4.0 - 2.0);
    else val = -evalQuarterEqualAngle(k0, k1, frac, 4.0 - p * 4.0);

    return val * NORM_SCALE;
}
