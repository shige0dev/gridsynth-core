// src/dsp/processors/vm.js
// VM - Volca Modular style Triangle-core Dual Oscillator + Ratio FM + 2x OS Wavefolder
import { getSR } from './common.js';

function triWave(p) {
    // Zero-centered triangle wave starting at 0, peak +1 at 0.25, trough -1 at 0.75
    if (p < 0.25) return 4.0 * p;
    if (p < 0.75) return 2.0 - 4.0 * p;
    return 4.0 * p - 4.0;
}

function triFold(u) {
    let t = u * 0.25 + 0.25;
    t -= Math.floor(t);
    return 4.0 * Math.abs(t - 0.5) - 1.0;
}

function vmWaveFold(x, foldGain) {
    // <= 1.0: pure triangle scaling +/- range
    if (foldGain <= 1.0) {
        return x * foldGain * 0.9;
    }
    // > 1.0: narrow zero-crossing shelf (fast linear rise to first peak) + base triangle blend
    const k = foldGain - 1.0;
    const shelfAmt = Math.min(1.0, k * 1.2);
    const d = 0.16 * shelfAmt;
    const ax = Math.abs(x);
    const xs = ax < d
        ? x * 0.25
        : (x >= 0.0 ? 1.0 : -1.0) * (d * 0.25 + (ax - d) * (1.0 - d * 0.25) / (1.0 - d));

    const folded = triFold(xs * foldGain);
    const baseMix = 0.24 * Math.min(1.0, k * 0.5);
    return ((1.0 - baseMix) * folded + baseMix * x) * 0.9;
}

export class VmProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.phaseCar = 0.0;
        this.phaseMod = 0.0;

        this.hasCvIn = false;
        this.hasModCv = false;
        this.hasFoldCv = false;

        this.freq = 220.0;
        this.ratio = 2.0;
        this.mod = 0.0;
        this.fold = 0.5;

        this.port.onmessage = (e) => {
            const d = e.data;
            if (!d) return;
            if (d.type === 'SET_PARAMS') {
                this.hasCvIn = !!d.hasCvIn;
                this.hasModCv = !!d.hasModCv;
                this.hasFoldCv = !!d.hasFoldCv;
                if (d.freq !== undefined) this.freq = Math.max(10.0, Math.min(8000.0, Number(d.freq) || 220.0));
                if (d.ratio !== undefined) this.ratio = Math.max(0.25, Math.min(4.0, Number(d.ratio) || 2.0));
                if (d.mod !== undefined) this.mod = Math.max(0.0, Math.min(4.0, Number(d.mod) || 0.0));
                if (d.fold !== undefined) this.fold = Math.max(0.4, Math.min(8.0, Number(d.fold) || 0.5));
            } else if (d.type === 'RESET') {
                this.phaseCar = 0.0;
                this.phaseMod = 0.0;
            }
        };
    }

    process(inputs, outputs) {
        const waveOut = outputs[0]?.[0];
        const modOut = outputs[1]?.[0];
        if (!waveOut) return true;

        const cvIn = inputs[0]?.[0];
        const modCvIn = inputs[1]?.[0];
        const foldCvIn = inputs[2]?.[0];

        const sr = getSR();
        const dtHalf = 0.5 / sr; // 2x oversampling step
        const ratio = this.ratio;

        for (let i = 0; i < waveOut.length; i++) {
            const carFreq = this.hasCvIn
                ? 32.70319566257483 * Math.pow(2.0, Math.max(-2.0, Math.min(8.0, cvIn ? cvIn[i] : 0.0)))
                : this.freq;
            const modFreq = carFreq * ratio;

            const modDepth = this.hasModCv
                ? Math.max(0.0, Math.min(4.0, (modCvIn ? modCvIn[i] : 0.0) * 1.5))
                : this.mod;

            const foldGain = this.hasFoldCv
                ? Math.max(0.4, Math.min(8.0, 0.5 + Math.max(0.0, foldCvIn ? foldCvIn[i] : 0.0) * 2.0))
                : this.fold;

            let sumWave = 0.0;
            let lastMod = 0.0;

            // 2x Oversampling for clean Linear/TZFM + multi-stage wavefolding
            for (let os = 0; os < 2; os++) {
                this.phaseMod += modFreq * dtHalf;
                this.phaseMod -= Math.floor(this.phaseMod);

                const modVal = triWave(this.phaseMod);
                lastMod = modVal;

                // True Linear FM (modulator directly varies carrier frequency; wraps cleanly for TZFM)
                const instCarFreq = carFreq * (1.0 + modDepth * 1.5 * modVal);
                this.phaseCar += instCarFreq * dtHalf;
                this.phaseCar -= Math.floor(this.phaseCar);

                const x = triWave(this.phaseCar);
                const shaped = vmWaveFold(x, foldGain);
                sumWave += shaped;
            }

            waveOut[i] = sumWave * 0.5;
            if (modOut) modOut[i] = lastMod;
        }
        return true;
    }
}

registerProcessor('vm-processor', VmProcessor);
