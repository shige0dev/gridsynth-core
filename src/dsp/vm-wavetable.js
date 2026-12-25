// src/dsp/vm-wavetable.js
// Equal-angle (incident slope == reflected slope) feature-point morphing for FOLD 1..5
// Preserves non-uniform peak heights (1.0 -> 1.8 -> 1.45 -> 1.25 -> 1.0) with exact symmetric reflection angles

// Keyframes: { uShelf, yShelf, yDip, uPeak, yPeak, yFloor, yCeil, sineAmt }
const KEYFRAMES = [
    // FOLD 1: Pure triangle (0 -> 1.0)
    { uShelf: 0.200, yShelf: 0.20, yDip:  0.00, uPeak: 1.000, yPeak: 1.00, yFloor: -1.80, yCeil: 1.00, sineAmt: 0.0 },
    // FOLD 2: Zero-crossing negative dip (2x width) + expanded 1.8 peak
    { uShelf: 0.200, yShelf: 0.10, yDip: -0.08, uPeak: 1.000, yPeak: 1.80, yFloor: -1.80, yCeil: 1.00, sineAmt: 0.0 },
    // FOLD 3: 1st reflection (-0.5m)
    { uShelf: 0.200, yShelf: 0.10, yDip: -0.14, uPeak: 0.550, yPeak: 1.45, yFloor: -1.80, yCeil: 1.00, sineAmt: 0.0 },
    // FOLD 4: 1st reflection deeper (positive area starts sine-curved folding)
    { uShelf: 0.100, yShelf: 0.15, yDip: -0.10, uPeak: 0.320, yPeak: 1.25, yFloor: -1.80, yCeil: 0.90, sineAmt: 1.0 },
    // FOLD 5: 1st reflection stretching down toward max voltage (-1.75)
    { uShelf: 0.100, yShelf: 0.25, yDip:  0.00, uPeak: 0.240, yPeak: 1.05, yFloor: -1.75, yCeil: 0.85, sineAmt: 1.0 },
    // FOLD 6: Stretches all the way to -1.75 and starts 2nd reflection right at FOLD 6.0
    { uShelf: 0.080, yShelf: 0.22, yDip:  0.00, uPeak: 0.198, yPeak: 1.05, yFloor: -1.75, yCeil: 0.75, sineAmt: 1.0 },
    // FOLD 7: 3rd reflection (-0.125m) from yCeil
    { uShelf: 0.030, yShelf: 0.15, yDip:  0.00, uPeak: 0.085, yPeak: 1.00, yFloor: -1.15, yCeil: 0.55, sineAmt: 1.0 }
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

    // First reflection downward with half slope (-m * 0.5)
    const m1 = m * 0.5;
    const uFloor = uPeak + (yPeak - yFloor) / Math.max(1e-6, m1);
    const downVal = yPeak - m1 * (u - uPeak);
    if (downVal >= yFloor) {
        if (sineAmt > 0.0) {
            const uEnd1 = Math.min(1.0, uFloor);
            const s1 = (u - uPeak) / Math.max(1e-6, uEnd1 - uPeak);
            const endY1 = yPeak - m1 * (uEnd1 - uPeak);
            const sineDown = lerp(yPeak, endY1, 0.5 * (1.0 - Math.cos(Math.PI * s1)));
            return lerp(downVal, sineDown, sineAmt * 0.85);
        }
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
            // Smooth sine-like rise: starts gentle (0 slope) and gradually steepens
            const sineUp = yFloor + (endY2 - yFloor) * (1.0 - Math.cos(Math.PI * 0.5 * s2));
            return lerp(upVal, sineUp, sineAmt);
        }
        return upVal;
    }

    // Third reflection downward from yCeil with eighth slope (-m * 0.125)
    const m3 = m2 * 0.5;
    const uCeil = uFloor + (yCeil - yFloor) / Math.max(1e-6, m2);
    const down2Val = yCeil - m3 * (u - uCeil);
    if (sineAmt > 0.0) {
        const s3 = (u - uCeil) / Math.max(1e-6, 1.0 - uCeil);
        const endY3 = yCeil - m3 * (1.0 - uCeil);
        const sineDown2 = lerp(yCeil, endY3, 0.5 * (1.0 - Math.cos(Math.PI * s3)));
        return lerp(down2Val, sineDown2, sineAmt * 0.85);
    }
    return down2Val;
}

export function evalVmWavetable(phase, foldGain) {
    const p = phase - Math.floor(phase);
    const maxFrame = KEYFRAMES.length - 1; // 6 (internal 1..7)
    // Scale UI/CV fold range [1.0, 5.0] -> internal wavetable range [1.0, 6.6]
    const clampedFold = Math.max(1.0, Math.min(5.0, foldGain));
    const scaledFold = 1.0 + (clampedFold - 1.0) * 1.4;
    const fPos = Math.max(0.0, Math.min(maxFrame, scaledFold - 1.0));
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
