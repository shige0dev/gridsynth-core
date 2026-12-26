import { getSR } from './common.js';

/**
 * Multi-engine Reverb AudioWorkletProcessor:
 * - 'fdn': 8ch parallel damped comb filters + 4-stage series allpass (Freeverb/FDN)
 * - 'fb':  4ch Householder modulated feedback network + octave-up shimmer feedback
 * - 'ir':  inactive (handled by Web Audio ConvolverNode)
 */
export class ReverbProcessor extends AudioWorkletProcessor {
    static get parameterDescriptors() {
        return [
            { name: 'time', defaultValue: 2.8, minValue: 0.2, maxValue: 10.0 },
            { name: 'damp', defaultValue: 6500, minValue: 500, maxValue: 16000 },
            { name: 'space', defaultValue: 0.5, minValue: 0.0, maxValue: 1.0 }
        ];
    }

    constructor() {
        super();
        this.mode = 'ir';
        this.sr = 48000;
        this.hpfState = 0;
        this.hpfPrev = 0;
        this.spaceSmooth = 0.5;

        // Pre-delay buffer (max 100ms @ 96kHz)
        this.preMax = 9600;
        this.preBuf = new Float32Array(this.preMax);
        this.preWrite = 0;

        // --- FDN / Freeverb state (8 parallel combs + 4 series allpasses) ---
        this.combBase44k = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
        this.apBase44k = [556, 441, 341, 225];
        this.combMax = 8192;
        this.apMax = 2048;
        this.combs = this.combBase44k.map(() => ({
            buf: new Float32Array(this.combMax),
            idx: 0,
            lp: 0
        }));
        this.allpasses = this.apBase44k.map(() => ({
            buf: new Float32Array(this.apMax),
            idx: 0
        }));

        // --- Feedback / Shimmer network state (4ch Householder + LFO + Pitch Shifter) ---
        this.fbBase48k = [1801, 2441, 3191, 4127];
        this.fbMax = 16384;
        this.fbLines = this.fbBase48k.map(() => ({
            buf: new Float32Array(this.fbMax),
            idx: 0,
            lp: 0
        }));
        this.lfoPhases = [0.0, 0.25, 0.5, 0.75];
        this.lfoRates = [0.65, 0.95, 1.32, 1.78];

        // Dual-head granular octave-up shifter for shimmer feedback
        this.shimSize = 4096;
        this.shimBuf = new Float32Array(this.shimSize);
        this.shimWrite = 0;
        this.shimPhase = 0;
        this.shimLp = 0;

        this.port.onmessage = (e) => {
            const msg = e.data;
            if (!msg) return;
            if (msg.type === 'SET_MODE') {
                this.mode = msg.mode || 'ir';
            } else if (msg.type === 'RESET' || msg.type === 'CLEAR') {
                this.resetBuffers();
            }
        };
    }

    resetBuffers() {
        this.hpfState = 0;
        this.hpfPrev = 0;
        this.preBuf.fill(0);
        this.preWrite = 0;
        for (const c of this.combs) {
            c.buf.fill(0);
            c.idx = 0;
            c.lp = 0;
        }
        for (const a of this.allpasses) {
            a.buf.fill(0);
            a.idx = 0;
        }
        for (const f of this.fbLines) {
            f.buf.fill(0);
            f.idx = 0;
            f.lp = 0;
        }
        this.shimBuf.fill(0);
        this.shimWrite = 0;
        this.shimPhase = 0;
        this.shimLp = 0;
    }

    readLinear(buf, maxLen, writeIdx, delaySamples) {
        let r = writeIdx - delaySamples;
        while (r < 0) r += maxLen;
        while (r >= maxLen) r -= maxLen;
        const i0 = Math.floor(r);
        const i1 = (i0 + 1) % maxLen;
        const frac = r - i0;
        return buf[i0] * (1 - frac) + buf[i1] * frac;
    }

    process(ins, outs, params) {
        const out = outs[0]?.[0];
        if (!out) return true;

        if (this.mode === 'ir') {
            out.fill(0);
            return true;
        }

        const sigIn = ins[0]?.[0];
        const sr = getSR();
        this.sr = sr;

        const timeVal = Math.max(0.2, Math.min(10.0, params.time[0] ?? 2.8));
        const dampHz = Math.max(500, Math.min(16000, params.damp[0] ?? 6500));
        const spaceTarget = Math.max(0.0, Math.min(1.0, params.space[0] ?? 0.5));

        const gDamp = Math.exp((-2.0 * Math.PI * dampHz) / sr);
        const hpfCoeff = 0.988; // ~90Hz DC/rumble cut
        const srScale44 = sr / 44100;
        const srScale48 = sr / 48000;

        if (this.mode === 'fdn') {
            for (let i = 0; i < out.length; i++) {
                this.spaceSmooth += (spaceTarget - this.spaceSmooth) * 0.002;
                const sp = this.spaceSmooth;

                const raw = sigIn ? sigIn[i] : 0;
                const hp = hpfCoeff * (this.hpfState + raw - this.hpfPrev);
                this.hpfPrev = raw;
                this.hpfState = hp;

                // Pre-delay: 2ms .. 36ms based on space
                this.preBuf[this.preWrite] = hp;
                const preSamples = ((2 + sp * 34) * 0.001) * sr;
                const preOut = this.readLinear(this.preBuf, this.preMax, this.preWrite, preSamples);
                this.preWrite = (this.preWrite + 1) % this.preMax;

                // Size scaling: 0.55x (tight room/plate) .. 1.30x (large hall)
                const sizeScale = (0.55 + sp * 0.75) * srScale44;
                let sum = 0;

                for (let c = 0; c < 8; c++) {
                    const comb = this.combs[c];
                    const dSamples = Math.min(this.combMax - 2, Math.max(16, this.combBase44k[c] * sizeScale));
                    const y = this.readLinear(comb.buf, this.combMax, comb.idx, dSamples);
                    comb.lp = y * (1.0 - gDamp) + comb.lp * gDamp;

                    const delaySec = dSamples / sr;
                    const fb = Math.min(0.985, Math.pow(0.001, delaySec / timeVal));
                    comb.buf[comb.idx] = preOut + comb.lp * fb;
                    comb.idx = (comb.idx + 1) % this.combMax;
                    sum += y;
                }

                let sig = sum * 0.14;
                // 4-stage series allpass diffusion
                const apG = 0.42 + sp * 0.14;
                for (let a = 0; a < 4; a++) {
                    const ap = this.allpasses[a];
                    const dSamples = Math.min(this.apMax - 2, Math.max(8, Math.round(this.apBase44k[a] * srScale44)));
                    const bufOut = this.readLinear(ap.buf, this.apMax, ap.idx, dSamples);
                    const v = sig + bufOut * apG;
                    ap.buf[ap.idx] = v;
                    ap.idx = (ap.idx + 1) % this.apMax;
                    sig = bufOut - v * apG;
                }

                out[i] = Math.tanh(sig * 1.15);
            }
            return true;
        }

        // 'fb': 4ch Householder modulated feedback network + octave-up shimmer
        const grainSamples = Math.floor(0.065 * sr); // ~65ms shimmer grain
        const invGrain = 1.0 / grainSamples;

        for (let i = 0; i < out.length; i++) {
            this.spaceSmooth += (spaceTarget - this.spaceSmooth) * 0.002;
            const sp = this.spaceSmooth;

            const raw = sigIn ? sigIn[i] : 0;
            const hp = hpfCoeff * (this.hpfState + raw - this.hpfPrev);
            this.hpfPrev = raw;
            this.hpfState = hp;

            // Pre-delay: 15ms .. 75ms (swell separation)
            this.preBuf[this.preWrite] = hp;
            const preSamples = ((15 + sp * 60) * 0.001) * sr;
            let preOut = this.readLinear(this.preBuf, this.preMax, this.preWrite, preSamples);
            this.preWrite = (this.preWrite + 1) % this.preMax;

            // Input smear through 2 allpasses so attack blooms smoothly instead of dry echoes
            for (let a = 0; a < 2; a++) {
                const ap = this.allpasses[a];
                const dSamples = Math.min(this.apMax - 2, Math.max(8, Math.round(this.apBase44k[a] * srScale44)));
                const bufOut = this.readLinear(ap.buf, this.apMax, ap.idx, dSamples);
                const v = preOut + bufOut * 0.55;
                ap.buf[ap.idx] = v;
                ap.idx = (ap.idx + 1) % this.apMax;
                preOut = bufOut - v * 0.55;
            }

            const sizeScale = (0.70 + sp * 0.80) * srScale48;
            const modDepth = (6.0 + sp * 48.0) * srScale48;

            const ys = [0, 0, 0, 0];
            let avgFb = 0;
            for (let c = 0; c < 4; c++) {
                const line = this.fbLines[c];
                this.lfoPhases[c] += this.lfoRates[c] / sr;
                if (this.lfoPhases[c] >= 1.0) this.lfoPhases[c] -= 1.0;

                const lfo = Math.sin(this.lfoPhases[c] * 2.0 * Math.PI);
                const baseD = this.fbBase48k[c] * sizeScale;
                const dSamples = Math.min(this.fbMax - 32, Math.max(32, baseD + lfo * modDepth));
                const y = this.readLinear(line.buf, this.fbMax, line.idx, dSamples);
                line.lp = y * (1.0 - gDamp) + line.lp * gDamp;
                ys[c] = line.lp;
                avgFb += Math.pow(0.001, (baseD / sr) / timeVal);
            }
            const fbGain = Math.min(0.975, avgFb * 0.25);

            // Octave-up shimmer pitch shifter fed from mixed tank output
            const tankMix = (ys[0] + ys[1] + ys[2] + ys[3]) * 0.25;
            this.shimBuf[this.shimWrite] = tankMix;
            this.shimPhase = (this.shimPhase + 1) % grainSamples;
            const phA = this.shimPhase;
            const phB = (this.shimPhase + (grainSamples >> 1)) % grainSamples;
            const wA = 0.5 - 0.5 * Math.cos(2.0 * Math.PI * phA * invGrain);
            const wB = 1.0 - wA;

            // +1 octave = read advances at 2x speed (delay shrinks by 1 sample per sample)
            const sA = this.readLinear(this.shimBuf, this.shimSize, this.shimWrite, (grainSamples - phA) + 8);
            const sB = this.readLinear(this.shimBuf, this.shimSize, this.shimWrite, (grainSamples - phB) + 8);
            const shimRaw = sA * wA + sB * wB;
            this.shimLp = shimRaw * 0.70 + this.shimLp * 0.30;
            this.shimWrite = (this.shimWrite + 1) % this.shimSize;

            const shimAmt = 0.12 + sp * 0.52;
            const houseSum = (ys[0] + ys[1] + ys[2] + ys[3]) * 0.5;

            for (let c = 0; c < 4; c++) {
                const line = this.fbLines[c];
                const hOut = houseSum - ys[c];
                const inj = (c % 2 === 0 ? 1 : -1) * preOut * 0.55;
                const nextIn = Math.tanh(inj + (hOut + this.shimLp * shimAmt) * fbGain);
                line.buf[line.idx] = nextIn;
                line.idx = (line.idx + 1) % this.fbMax;
            }

            const sig = (ys[0] - ys[1] + ys[2] - ys[3]) * 0.38 + this.shimLp * shimAmt * 0.35;
            out[i] = Math.tanh(sig * 1.15);
        }
        return true;
    }
}

registerProcessor('reverb-processor', ReverbProcessor);
