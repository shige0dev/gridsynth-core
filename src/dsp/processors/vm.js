// src/dsp/processors/vm.js
// VMOSC - Volca Modular style Triangle-core Dual Oscillator + Linear/TZFM + Morphing Wavetable
import { getSR } from './common.js';
import { evalVmWavetable, evalTriWave } from '../vm-wavetable.js?v=1029';

export class VmProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.phaseCar = 0.0;
        this.phaseMod = 0.5;
        this.reportCounter = 0;
        this.lastReported = { freq: -1, ratio: -1, mod: -1, fold: -1 };

        this.hasCvIn = false;
        this.hasModCv = false;
        this.hasFoldCv = false;
        this.hasRatioCv = false;

        this.freq = 220.0;
        this.ratio = 2.0;
        this.mod = 0.0;
        this.fold = 0.0;

        this.port.onmessage = (e) => {
            const d = e.data;
            if (!d) return;
            if (d.type === 'SET_PARAMS') {
                this.hasCvIn = !!d.hasCvIn;
                this.hasModCv = !!d.hasModCv;
                this.hasFoldCv = !!d.hasFoldCv;
                this.hasRatioCv = !!d.hasRatioCv;
                if (d.freq !== undefined) this.freq = Math.max(10.0, Math.min(8000.0, Number(d.freq) || 220.0));
                if (d.ratio !== undefined) {
                    const nextRatio = Math.max(0.25, Math.min(4.0, Number(d.ratio) || 2.0));
                    if (Math.abs(nextRatio - this.ratio) > 1e-6) {
                        this.ratio = nextRatio;
                        this.phaseCar = 0.0;
                        this.phaseMod = 0.5;
                    }
                }
                if (d.mod !== undefined) this.mod = Math.max(0.0, Math.min(1.5, Number(d.mod) || 0.0));
                if (d.fold !== undefined) this.fold = Math.max(0.0, Math.min(1.0, Number(d.fold) || 0.0));
            } else if (d.type === 'RESET') {
                this.phaseCar = 0.0;
                this.phaseMod = 0.5;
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
        const ratioCvIn = inputs[3]?.[0];

        const sr = getSR();
        const dtHalf = 0.5 / sr; // 2x oversampling step

        let repFreq = this.freq;
        let repRatio = this.ratio;
        let repMod = this.mod;
        let repFold = this.fold;

        for (let i = 0; i < waveOut.length; i++) {
            const carFreq = this.hasCvIn
                ? 32.70319566257483 * Math.pow(2.0, Math.max(-2.0, Math.min(8.0, cvIn ? cvIn[i] : 0.0)))
                : this.freq;

            const ratio = this.hasRatioCv
                ? Math.max(0.25, Math.min(4.0, Math.pow(2.0, Math.max(-2.0, Math.min(2.0, ratioCvIn ? ratioCvIn[i] : 0.0)))))
                : this.ratio;

            const modFreq = Math.max(0.5, carFreq * ratio);

            const modDepth = this.hasModCv
                ? Math.max(0.0, Math.min(1.5, modCvIn ? modCvIn[i] : 0.0))
                : this.mod;

            const foldGain = this.hasFoldCv
                ? Math.max(0.0, Math.min(1.0, foldCvIn ? foldCvIn[i] : 0.0))
                : this.fold;

            repFreq = carFreq;
            repRatio = ratio;
            repMod = modDepth;
            repFold = foldGain;

            let sumWave = 0.0;
            let lastMod = 0.0;

            // 2x Oversampling for clean Linear FM + phase-locked sync + multi-stage wavefolding
            for (let os = 0; os < 2; os++) {
                const prevMod = this.phaseMod;
                this.phaseMod += modFreq * dtHalf;
                this.phaseMod -= Math.floor(this.phaseMod);

                const modVal = evalTriWave(this.phaseMod);
                lastMod = modVal;

                // Volca Modular style non-through-zero fixed-Hz linear FM (A-taper curve: mod^2 * 75 Hz, clamped at 0 Hz)
                const instCarFreq = Math.max(0.0, carFreq + (modDepth * modDepth) * 75.0 * modVal);
                this.phaseCar += instCarFreq * dtHalf;
                if (this.phaseCar >= 1.0) {
                    this.phaseCar -= Math.floor(this.phaseCar);
                    if (ratio >= 1.0) {
                        this.phaseMod = 0.5;
                    }
                }
                if (ratio < 1.0 && prevMod < 0.5 && this.phaseMod >= 0.5) {
                    this.phaseCar = 0.0;
                }

                const shaped = evalVmWavetable(this.phaseCar, foldGain) * 0.9;
                sumWave += shaped;
            }

            waveOut[i] = sumWave * 0.5;
            if (modOut) modOut[i] = lastMod;
        }

        if (++this.reportCounter >= 6) {
            this.reportCounter = 0;
            const lr = this.lastReported;
            if (
                Math.abs(repFreq - lr.freq) > 0.25 ||
                Math.abs(repRatio - lr.ratio) > 0.005 ||
                Math.abs(repMod - lr.mod) > 0.01 ||
                Math.abs(repFold - lr.fold) > 0.01
            ) {
                lr.freq = repFreq;
                lr.ratio = repRatio;
                lr.mod = repMod;
                lr.fold = repFold;
                this.port.postMessage({ type: 'STATE', freq: repFreq, ratio: repRatio, mod: repMod, fold: repFold });
            }
        }
        return true;
    }
}

registerProcessor('vm-processor', VmProcessor);
