// src/dsp/processors/fm.js
import { getSR } from './common.js';
import { AdsrCore } from './adsr-core.js';

const TWO_PI = 2 * Math.PI;

export class FmProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.phase1 = 0;
        this.phase2 = 0;
        this.phase3 = 0;
        this.lastOp3Out = 0;
        this.lastGateHi = false;
        this.hasGateIn = false;
        this.hasPitchIn = false;

        this.algorithm = 1;
        this.rootMidi = 48; // C3 (130.81Hz)

        this.op1 = { ratio: 1.0, level: 0.85 };
        this.op2 = { ratio: 2.0, level: 1.5 };
        this.op3 = { ratio: 3.5, level: 1.8, feedback: 0.0, wave: 'sine' };

        this.env1 = new AdsrCore({ attack: 0.005, decay: 0.4, sustain: 0.0, release: 0.1, curve: 'lin' });
        this.env2 = new AdsrCore({ attack: 0.005, decay: 0.15, sustain: 0.0, release: 0.05, curve: 'lin' });
        this.env3 = new AdsrCore({ attack: 0.005, decay: 0.05, sustain: 0.0, release: 0.02, curve: 'lin' });

        // Pitch -> phase increment cache (avoids per-sample Math.pow & /sr)
        this._cachedCv = NaN;
        this._cachedRoot = -1;
        this._cachedSr = 0;
        this._baseInc = 0;

        this.port.onmessage = e => {
            if (e.data.type === 'SET_PARAMS') {
                const d = e.data;
                if (d.hasGateIn !== undefined) this.hasGateIn = !!d.hasGateIn;
                if (d.hasPitchIn !== undefined) this.hasPitchIn = !!d.hasPitchIn;
                if (d.algorithm !== undefined) this.algorithm = Math.max(1, Math.min(3, Math.round(d.algorithm)));
                if (d.rootMidi !== undefined) this.rootMidi = d.rootMidi;

                if (d.op1) {
                    if (d.op1.ratio !== undefined) this.op1.ratio = Math.max(0.01, d.op1.ratio);
                    if (d.op1.level !== undefined) this.op1.level = Math.max(0.0, d.op1.level);
                    this.env1.setParams(d.op1);
                }

                if (d.op2) {
                    if (d.op2.ratio !== undefined) this.op2.ratio = Math.max(0.01, d.op2.ratio);
                    if (d.op2.level !== undefined) this.op2.level = Math.max(0.0, d.op2.level);
                    this.env2.setParams(d.op2);
                }

                if (d.op3) {
                    if (d.op3.ratio !== undefined) this.op3.ratio = Math.max(0.01, d.op3.ratio);
                    if (d.op3.level !== undefined) this.op3.level = Math.max(0.0, d.op3.level);
                    if (d.op3.feedback !== undefined) this.op3.feedback = Math.max(0.0, Math.min(1.0, d.op3.feedback));
                    if (d.op3.wave !== undefined) this.op3.wave = d.op3.wave;
                    this.env3.setParams(d.op3);
                }
            } else if (e.data.type === 'RESET') {
                this.phase1 = 0;
                this.phase2 = 0;
                this.phase3 = 0;
                this.lastOp3Out = 0;
                this.lastGateHi = false;
                this.env1.reset();
                this.env2.reset();
                this.env3.reset();
            }
        };
    }

    process(ins, outs) {
        const out = outs[0]?.[0];
        if (!out) return true;

        const gIn = ins[0]?.[0];     // gate_in
        const pIn = ins[1]?.[0];     // pitch_in / cv_in
        const sr = getSR();
        const effectiveRoot = this.hasPitchIn ? 24 : this.rootMidi;
        const r1 = this.op1.ratio, r2 = this.op2.ratio, r3 = this.op3.ratio;
        const l1 = this.op1.level, l2 = this.op2.level, l3 = this.op3.level;
        const fb3 = (this.op3.feedback || 0.0) * Math.PI;
        const isNoise3 = this.op3.wave === 'noise';
        const alg = this.algorithm;

        for (let i = 0; i < out.length; i++) {
            const isGateHi = this.hasGateIn ? ((gIn ? gIn[i] : 0) > 0.3) : true;

            // Percussion transient phase lock on note onset
            if (this.hasGateIn && isGateHi && !this.lastGateHi) {
                this.phase1 = 0;
                this.phase2 = 0;
                this.phase3 = 0;
                this.lastOp3Out = 0;
            }
            this.lastGateHi = isGateHi;

            // Pitch CV -> base phase increment (cached when unchanged)
            const cv = pIn ? pIn[i] : 0.0;
            if (cv !== this._cachedCv || effectiveRoot !== this._cachedRoot || sr !== this._cachedSr) {
                const baseFreq = 440.0 * Math.pow(2.0, (effectiveRoot - 69) / 12.0 + cv);
                this._baseInc = (TWO_PI * baseFreq) / sr;
                this._cachedCv = cv;
                this._cachedRoot = effectiveRoot;
                this._cachedSr = sr;
            }
            const baseInc = this._baseInc;

            // Advance Envelopes
            let envVal1 = 1.0, envVal2 = 1.0, envVal3 = 1.0;
            if (this.hasGateIn) {
                envVal1 = this.env1.step(isGateHi, sr);
                envVal2 = this.env2.step(isGateHi, sr);
                envVal3 = this.env3.step(isGateHi, sr);
            }

            // 1. Calculate Op3 (Modulator 2)
            let rawOp3 = 0.0;
            if (isNoise3) {
                rawOp3 = (Math.random() * 2.0 - 1.0);
            } else {
                rawOp3 = Math.sin(this.phase3 + this.lastOp3Out * fb3);
                this.lastOp3Out = rawOp3;
            }
            const op3Out = rawOp3 * envVal3 * l3;

            // 2. Routing based on Topology Algorithm (1 - 3)
            let finalSample = 0.0;
            switch (alg) {
                case 1: {
                    // Alg 1: Serial Cascade (3 -> 2 -> 1 -> OUT)
                    const op2Out = Math.sin(this.phase2 + op3Out * Math.PI) * envVal2 * l2;
                    finalSample = Math.sin(this.phase1 + op2Out * Math.PI) * envVal1 * l1;
                    break;
                }
                case 2: {
                    // Alg 2: Dual Modulator ((3 + 2) -> 1 -> OUT)
                    const op2Out = Math.sin(this.phase2) * envVal2 * l2;
                    finalSample = Math.sin(this.phase1 + (op3Out + op2Out) * Math.PI) * envVal1 * l1;
                    break;
                }
                case 3: {
                    // Alg 3: FM + Layer (3 + (2 -> 1) -> OUT)
                    const op2Out = Math.sin(this.phase2) * envVal2 * l2;
                    const op1Out = Math.sin(this.phase1 + op2Out * Math.PI) * envVal1 * l1;
                    finalSample = op1Out + op3Out * 0.75;
                    break;
                }
                default: {
                    finalSample = Math.sin(this.phase1) * envVal1 * l1;
                    break;
                }
            }

            out[i] = finalSample;

            // Phase accumulation
            this.phase1 = (this.phase1 + baseInc * r1) % TWO_PI;
            this.phase2 = (this.phase2 + baseInc * r2) % TWO_PI;
            this.phase3 = (this.phase3 + baseInc * r3) % TWO_PI;
        }

        return true;
    }
}

export class FmCoreProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.phase = 0;
        this.lastOut = 0;

        this.level = 0.85;
        this.ratio = 1.0;
        this.fine = 0;
        this.index = 1.0;
        this.feedback = 0.0;
        this.rootMidi = 48;
        this.wave = 'sine';
        this.hasIndexCv = false;
        this.hasPitchIn = false;

        this._cachedCv = NaN;
        this._cachedRoot = -1;
        this._cachedFine = NaN;
        this._cachedSr = 0;
        this._baseInc = 0;

        this.port.onmessage = e => {
            if (e.data.type === 'SET_PARAMS') {
                const d = e.data;
                if (d.level !== undefined) this.level = Math.max(0, Math.min(2.0, d.level));
                if (d.ratio !== undefined) this.ratio = Math.max(0.01, d.ratio);
                if (d.fine !== undefined) this.fine = d.fine;
                if (d.index !== undefined) this.index = Math.max(0, d.index);
                if (d.feedback !== undefined) this.feedback = Math.max(0, Math.min(1.0, d.feedback));
                if (d.rootMidi !== undefined) this.rootMidi = d.rootMidi;
                if (d.wave !== undefined) this.wave = d.wave;
                if (d.hasIndexCv !== undefined) this.hasIndexCv = !!d.hasIndexCv;
                if (d.hasPitchIn !== undefined) this.hasPitchIn = !!d.hasPitchIn;
            } else if (e.data.type === 'RESET') {
                this.phase = 0;
                this.lastOut = 0;
            }
        };
    }

    process(ins, outs) {
        const out = outs[0]?.[0];
        if (!out) return true;

        const pIn = ins[0]?.[0];    // pitch_in / cv_in (1V/Oct)
        const mIn = ins[1]?.[0];    // mod_in / wave_in (phase modulator audio/CV)
        const idxIn = ins[2]?.[0];  // index_cv (optional modulation index CV)
        const sr = getSR();
        const effectiveRoot = this.hasPitchIn ? 24 : this.rootMidi;
        const fine = this.fine || 0;
        const ratio = this.ratio;
        const idxScale = this.index * Math.PI;
        const fbScale = (this.feedback || 0.0) * Math.PI;
        const isTri = this.wave === 'triangle';
        const level = this.level;

        for (let i = 0; i < out.length; i++) {
            const cv = pIn ? pIn[i] : 0.0;
            if (cv !== this._cachedCv || effectiveRoot !== this._cachedRoot || fine !== this._cachedFine || sr !== this._cachedSr) {
                const midiPitch = (effectiveRoot - 69 + fine / 100) / 12.0 + cv;
                const baseFreq = 440.0 * Math.pow(2.0, midiPitch);
                this._baseInc = (TWO_PI * baseFreq) / sr;
                this._cachedCv = cv;
                this._cachedRoot = effectiveRoot;
                this._cachedFine = fine;
                this._cachedSr = sr;
            }

            // Phase modulation from external mod_in
            let modPhase = 0.0;
            if (mIn) {
                const idxMod = this.hasIndexCv ? (idxIn ? Math.max(0, idxIn[i]) : 0.0) : 1.0;
                modPhase = mIn[i] * idxScale * idxMod;
            }

            // Sine or Triangle carrier with phase modulation + self-feedback
            const totalPhase = this.phase + modPhase + this.lastOut * fbScale;
            let sample;
            if (isTri) {
                const norm = ((totalPhase / TWO_PI) % 1.0 + 1.0) % 1.0;
                sample = norm < 0.25 ? norm * 4.0 : (norm < 0.75 ? 2.0 - norm * 4.0 : norm * 4.0 - 4.0);
            } else {
                sample = Math.sin(totalPhase);
            }
            this.lastOut = sample;
            out[i] = sample * level;

            this.phase = (this.phase + this._baseInc * ratio) % TWO_PI;
        }

        return true;
    }
}

registerProcessor('fm-processor', FmProcessor);
registerProcessor('fm-core-processor', FmCoreProcessor);
