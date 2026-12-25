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
        this.prevShaped = 0.0;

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
                this.prevShaped = 0.0;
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

            const modFreq = Math.max(0.5, carFreq * ratio);

            const modDepth = this.hasModCv
                ? Math.max(0.0, Math.min(4.0, (modCvIn ? modCvIn[i] : 0.0) * 1.5))
                : this.mod;

            const foldGain = this.hasFoldCv
                ? Math.max(1.0, Math.min(5.0, 1.0 + Math.max(0.0, foldCvIn ? foldCvIn[i] : 0.0) * 2.0))
                : this.fold;
            const foldAmt = Math.max(0.0, (foldGain - 1.0) * 0.25); // 0..1

            let sumWave = 0.0;
            let lastMod = 0.0;

            // 2x Oversampling for clean Linear/TZFM + multi-stage wavefolding
            for (let os = 0; os < 2; os++) {
                this.phaseMod += modFreq * dtHalf;
                this.phaseMod -= Math.floor(this.phaseMod);

                const modVal = triWave(this.phaseMod);
                lastMod = modVal;

                // Volca Modular style analog VCO exponential FM (pitch-invariant modulation depth)
                const instCarFreq = carFreq * Math.pow(2.0, modDepth * 0.75 * modVal);
                this.phaseCar += instCarFreq * dtHalf;
                this.phaseCar -= Math.floor(this.phaseCar);

                const raw = evalVmWavetable(this.phaseCar, foldGain);
                const diff = raw - this.prevShaped;
                this.prevShaped = raw;

                let out = raw * 0.9;
                if (foldAmt > 0.001) {
                    // Violin-like bow rasp / harmonic bite: edge emphasis + asymmetric analog saturation
                    const edge = raw + diff * (foldAmt * 1.15);
                    const drive = 1.0 + foldAmt * 1.45;
                    const bias = foldAmt * 0.24;
                    const driven = (Math.tanh((edge + bias) * drive) - Math.tanh(bias * drive)) * 0.9;
                    out = out + (driven - out) * Math.min(1.0, foldAmt * 1.5);
                }
                sumWave += out;
            }

            waveOut[i] = sumWave * 0.5;
            if (modOut) modOut[i] = lastMod;
        }
        return true;
    }
}

registerProcessor('vm-processor', VmProcessor);
