// src/dsp/vm-wavetable.js
// Feature-point morphing wavetable for FOLD 1..5 (direct 1:1 mapping, no internal rescaling)

// Keyframes: { uShelf, yShelf, yDip, uPeak, yPeak, yFloor, yCeil, sineAmt }
const KEYFRAMES = [
    // FOLD 1: Pure triangle (0 -> 1.0)
    { uShelf: 0.200, yShelf: 0.20, yDip:  0.00, uPeak: 1.000, yPeak: 1.00, yFloor: -1.80, yCeil: 1.00, sineAmt: 0.0 },
    // FOLD 2: Zero-crossing S-curve inversion + expanded peak + early folding
    { uShelf: 0.200, yShelf: 0.10, yDip: -0.11, uPeak: 0.800, yPeak: 1.64, yFloor: -1.80, yCeil: 1.00, sineAmt: 0.0 },
    // FOLD 3: Deeper 1st reflection + start of positive-area sine curvature
    { uShelf: 0.200, yShelf: 0.10, yDip: -0.14, uPeak: 0.433, yPeak: 1.27, yFloor: -1.80, yCeil: 0.91, sineAmt: 0.9 },
    // FOLD 4: Stretching down toward max voltage (-1.75)
    { uShelf: 0.200, yShelf: 0.10, yDip: -0.14, uPeak: 0.335, yPeak: 1.05, yFloor: -1.75, yCeil: 0.82, sineAmt: 1.0 },
    // FOLD 5 (MAX): 2nd & 3rd reflections with preserved S-curve inversion
    { uShelf: 0.200, yShelf: 0.10, yDip: -0.14, uPeak: 0.265, yPeak: 1.01, yFloor: -1.27, yCeil: 0.59, sineAmt: 1.0 }
];

const NORM_SCALE = 1.0 / 1.8;

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function evalQuarterEqualAngle(k0, k1, frac, u, isPositive) {
    const uShelf = lerp(k0.uShelf, k1.uShelf, frac);
    const yShelf = lerp(k0.yShelf, k1.yShelf, frac);
    const yDip = lerp(k0.yDip, k1.yDip, frac);
    const uPeak = lerp(k0.uPeak, k1.uPeak, frac);
    const yPeak = lerp(k0.yPeak, k1.yPeak, frac);
    const yFloor = lerp(k0.yFloor, k1.yFloor, frac);
    const yCeil = lerp(k0.yCeil, k1.yCeil, frac);
    const sineAmt = isPositive ? lerp(k0.sineAmt, k1.sineAmt, frac) : 0.0;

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

    // First reflection downward with half slope (-m * 0.5) — keep peak sharp for crisp high harmonics
    const m1 = m * 0.5;
    const uFloor = uPeak + (yPeak - yFloor) / Math.max(1e-6, m1);
    const downVal = yPeak - m1 * (u - uPeak);
    if (downVal >= yFloor) {
        return downVal;
    }

    // Second reflection upward from yFloor with quarter slope (+m * 0.25)
    const m2 = m1 * 0.5;
    const upVal = yFloor + m2 * (u - uFloor);
    if (upVal <= yCeil) {
        if (sineAmt > 0.0) {
            const uCeilLim = Math.min(1.0, uFloor + (yCeil - yFloor) / Math.max(1e-6, m2));
            const s2 = (u - uFloor) / Math.max(1e-6, uCeilLim - uFloor);
            const endY2 = yFloor + m2 * (uCeilLim - uFloor);
            // Smooth sine-like rise: starts gentle (0 slope) and gradually steepens into sharp ceiling
            const sineUp = yFloor + (endY2 - yFloor) * (1.0 - Math.cos(Math.PI * 0.5 * s2));
            return lerp(upVal, sineUp, sineAmt);
        }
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
    if (p < 0.25) val = evalQuarterEqualAngle(k0, k1, frac, p * 4.0, true);
    else if (p < 0.5) val = evalQuarterEqualAngle(k0, k1, frac, 2.0 - p * 4.0, true);
    else if (p < 0.75) val = -evalQuarterEqualAngle(k0, k1, frac, p * 4.0 - 2.0, false);
    else val = -evalQuarterEqualAngle(k0, k1, frac, 4.0 - p * 4.0, false);

    return val * NORM_SCALE;
}
