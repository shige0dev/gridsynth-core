// src/dsp/processors/vm.js
// VM - Volca Modular style Triangle-core Dual Oscillator + Linear/TZFM + Morphing Wavetable
import { getSR } from './common.js';
import { evalVmWavetable } from '../vm-wavetable.js';

function triWave(p) {
    if (p < 0.25) return 4.0 * p;
    if (p < 0.75) return 2.0 - 4.0 * p;
    return 4.0 * p - 4.0;
}

export class VmProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.phaseCar = 0.0;
        this.phaseMod = 0.0;
        this.phaseDrift = 0.0;

        this.hasCvIn = false;
        this.hasModCv = false;
        this.hasFoldCv = false;

        this.freq = 220.0;
        this.ratio = 2.0;
        this.mod = 0.0;
        this.fold = 1.0;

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
                if (d.fold !== undefined) this.fold = Math.max(1.0, Math.min(5.0, Number(d.fold) || 1.0));
            } else if (d.type === 'RESET') {
                this.phaseCar = 0.0;
                this.phaseMod = 0.0;
                this.phaseDrift = 0.0;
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

            // Subtle analog VCO thermal drift (~0.45..0.95 Hz) so Carrier & Modulator beat naturally at integer ratios
            this.phaseDrift += 0.18 / sr;
            this.phaseDrift -= Math.floor(this.phaseDrift);
            const driftHz = 0.7 + 0.25 * triWave(this.phaseDrift);
            const modFreq = Math.max(0.5, carFreq * ratio + driftHz);

            const modDepth = this.hasModCv
                ? Math.max(0.0, Math.min(4.0, (modCvIn ? modCvIn[i] : 0.0) * 1.5))
                : this.mod;

            // Normalize mean carrier frequency so exponential FM keeps exact pitch & consistent beating across all notes
            const expDepth = modDepth * 0.75;
            const k = expDepth * Math.LN2;
            const carNorm = k > 1e-4 ? k / Math.sinh(k) : 1.0;

            const foldGain = this.hasFoldCv
                ? Math.max(1.0, Math.min(5.0, 1.0 + Math.max(0.0, foldCvIn ? foldCvIn[i] : 0.0) * 2.0))
                : this.fold;

            let sumWave = 0.0;
            let lastMod = 0.0;

            // 2x Oversampling for clean Linear/TZFM + multi-stage wavefolding
            for (let os = 0; os < 2; os++) {
                this.phaseMod += modFreq * dtHalf;
                this.phaseMod -= Math.floor(this.phaseMod);

                const modVal = triWave(this.phaseMod);
                lastMod = modVal;

                // Volca Modular style analog VCO exponential FM (pitch-invariant modulation depth)
                const instCarFreq = carFreq * carNorm * Math.pow(2.0, expDepth * modVal);
                this.phaseCar += instCarFreq * dtHalf;
                this.phaseCar -= Math.floor(this.phaseCar);

                const shaped = evalVmWavetable(this.phaseCar, foldGain) * 0.9;
                sumWave += shaped;
            }

            waveOut[i] = sumWave * 0.5;
            if (modOut) modOut[i] = lastMod;
        }
        return true;
    }
}

registerProcessor('vm-processor', VmProcessor);
