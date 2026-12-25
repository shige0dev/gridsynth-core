// src/dsp/vm-wavetable.js
// Feature-point morphing wavetable for FOLD 1..5 (direct 1:1 mapping, no internal rescaling)

// Keyframes: { uShelf, yShelf, yDip, uPeak, yPeak, yFloor, yCeil, sineAmt, asymAmt }
const KEYFRAMES = [
    // FOLD 1: Pure triangle (0 -> 1.0, 100% symmetric)
    { uShelf: 0.200, yShelf: 0.20, yDip:  0.00, uPeak: 1.000, yPeak: 1.00, yFloor: -1.80, yCeil: 1.00, sineAmt: 0.0, asymAmt: 0.00 },
    // FOLD 2: Zero-crossing S-curve inversion + early folding + initial sine-mountain asymmetry
    { uShelf: 0.200, yShelf: 0.10, yDip: -0.11, uPeak: 0.800, yPeak: 1.64, yFloor: -1.80, yCeil: 1.00, sineAmt: 0.30, asymAmt: 0.30 },
    // FOLD 3: Deeper 1st reflection + stronger sine-mountain vs sharp-triangle pairing
    { uShelf: 0.200, yShelf: 0.10, yDip: -0.14, uPeak: 0.415, yPeak: 1.27, yFloor: -1.80, yCeil: 0.91, sineAmt: 0.70, asymAmt: 0.65 },
    // FOLD 4: Stretching down toward max voltage (-1.75)
    { uShelf: 0.200, yShelf: 0.10, yDip: -0.14, uPeak: 0.322, yPeak: 1.05, yFloor: -1.75, yCeil: 0.82, sineAmt: 0.90, asymAmt: 0.90 },
    // FOLD 5 (MAX): 2nd & 3rd reflections with preserved S-curve inversion (~15% sharper harmonics)
    { uShelf: 0.200, yShelf: 0.10, yDip: -0.14, uPeak: 0.256, yPeak: 1.02, yFloor: -1.36, yCeil: 0.65, sineAmt: 1.00, asymAmt: 1.00 }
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
    const asym = isPositive ? lerp(k0.asymAmt, k1.asymAmt, frac) : 0.0;

    if (u <= uShelf) {
        if (uShelf <= 1e-6) return yShelf;
        const t = u / uShelf;
        return yShelf * t + yDip * 4.0 * t * (1.0 - t);
    }

    // Keep uPeak identical so positive/negative halves have the exact same fold count;
    // pair rounded sine-curve hills on positive half with sharp triangle peaks on negative half
    const span = Math.max(1e-6, uPeak - uShelf);
    const m = (yPeak - yShelf) / span; // Incident slope

    if (u <= uPeak) {
        const linUp = yShelf + m * (u - uShelf);
        if (asym > 0.0) {
            const sUp = (u - uShelf) / span;
            const sinePeakUp = yShelf + (yPeak - yShelf) * Math.sin(Math.PI * 0.5 * sUp);
            return lerp(linUp, sinePeakUp, asym * 0.75);
        }
        return linUp;
    }

    // First reflection downward with ~15% sharper slope (-m * 0.57)
    const m1 = m * 0.57;
    const uFloor = uPeak + (yPeak - yFloor) / Math.max(1e-6, m1);
    const downVal = yPeak - m1 * (u - uPeak);
    if (downVal >= yFloor) {
        if (asym > 0.0) {
            const uEnd1 = Math.min(1.0, uFloor);
            const s1 = (u - uPeak) / Math.max(1e-6, uEnd1 - uPeak);
            const endY1 = yPeak - m1 * (uEnd1 - uPeak);
            const sineDown = lerp(yPeak, endY1, 0.5 * (1.0 - Math.cos(Math.PI * s1)));
            return lerp(downVal, sineDown, asym * 0.85);
        }
        return downVal;
    }

    // Second reflection upward from yFloor with slope (+m1 * 0.57)
    const m2 = m1 * 0.57;
    const upVal = yFloor + m2 * (u - uFloor);
    if (upVal <= yCeil) {
        if (sineAmt > 0.0) {
            const uCeilLim = Math.min(1.0, uFloor + (yCeil - yFloor) / Math.max(1e-6, m2));
            const s2 = (u - uFloor) / Math.max(1e-6, uCeilLim - uFloor);
            const endY2 = yFloor + m2 * (uCeilLim - uFloor);
            // Smooth S-curve: zero slope at both bottom (uFloor) and top peak (yCeil / u=1)
            const sineUp = lerp(yFloor, endY2, 0.5 * (1.0 - Math.cos(Math.PI * s2)));
            return lerp(upVal, sineUp, sineAmt);
        }
        return upVal;
    }

    // Third reflection downward from yCeil with slope (-m2 * 0.57)
    const m3 = m2 * 0.57;
    const uCeil = uFloor + (yCeil - yFloor) / Math.max(1e-6, m2);
    const down2Val = yCeil - m3 * (u - uCeil);
    if (sineAmt > 0.0) {
        const s3 = (u - uCeil) / Math.max(1e-6, 1.0 - uCeil);
        const endY3 = yCeil - m3 * (1.0 - uCeil);
        const sineDown2 = lerp(yCeil, endY3, 0.5 * (1.0 - Math.cos(Math.PI * s3)));
        return lerp(down2Val, sineDown2, sineAmt);
    }
    return down2Val;
}

export function evalVmWavetable(phase, foldGain) {
    const pRaw = phase - Math.floor(phase);
    const maxFrame = KEYFRAMES.length - 1; // 4 (5 keyframes)
    // Scale UI/CV fold range [1.0, 8.0] -> keyframe index [0.0, 4.0]
    const clampedFold = Math.max(1.0, Math.min(8.0, foldGain));
    const fPos = ((clampedFold - 1.0) / 7.0) * maxFrame;
    const idx0 = Math.floor(fPos);
    const idx1 = Math.min(maxFrame, idx0 + 1);
    const frac = fPos - idx0;

    // Subtle analog half-cycle duty & amplitude asymmetry (0 at FOLD 1 -> max at FOLD 5)
    // Generates strong even harmonics (2nd/4th) with minimal visual waveform change
    const tAsym = Math.max(0.0, Math.min(1.0, fPos * 0.25));
    const duty = 0.5 + 0.052 * tAsym;
    const isPosHalf = pRaw < duty;
    const p = isPosHalf
        ? (pRaw / duty) * 0.5
        : 0.5 + ((pRaw - duty) / (1.0 - duty)) * 0.5;
    const ampScale = isPosHalf ? (1.0 + 0.16 * tAsym) : (1.0 - 0.16 * tAsym);

    const k0 = KEYFRAMES[idx0];
    const k1 = KEYFRAMES[idx1];

    let val;
    if (p < 0.25) val = evalQuarterEqualAngle(k0, k1, frac, p * 4.0, true);
    else if (p < 0.5) val = evalQuarterEqualAngle(k0, k1, frac, 2.0 - p * 4.0, true);
    else if (p < 0.75) val = -evalQuarterEqualAngle(k0, k1, frac, p * 4.0 - 2.0, false);
    else val = -evalQuarterEqualAngle(k0, k1, frac, 4.0 - p * 4.0, false);

    return val * ampScale * NORM_SCALE;
}
