// src/dsp/processors/vmenv.js
// VMENV - Unified Volca Modular Function / Envelope Generator (AR + RF, EXP/LIN)
import { getSR } from './common.js';

const EXP_NORM = 1.0 / (1.0 - Math.exp(-4.6));

export class VmEnvProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        this.mode = 'ar';    // 'ar' | 'rf'
        this.curve = 'exp';  // 'exp' | 'lin'
        this.p1 = 0.38;      // normalized 0..1 (AR: Attack, RF: Time)
        this.p2 = 0.57;      // normalized 0..1 (AR: Release, RF: Peak)
        this.isP1Patched = false;
        this.isP2Patched = false;

        // AR state
        this.val = 0.0;
        this.manualHoldSamples = 0;

        // RF state
        this.running = false;
        this.sampleIndex = 0;
        this.totalSamples = 9600;
        this.riseSamples = 4800;
        this.fallSamples = 4800;
        this.lastTrigHi = false;
        this.trigOutSamples = 0;
        this.sampleCounter = 0;
        this.latchedTotalSamples = 9600;
        this.gateQueue = [];
        this.gateOutState = 0.0;
        this.manualTrigger = false;

        this.lastReportedStage = -1;

        this.port.onmessage = (e) => {
            const msg = e.data;
            if (!msg) return;
            if (msg.type === 'SET_PARAMS') {
                if (msg.mode === 'ar' || msg.mode === 'rf') this.mode = msg.mode;
                if (msg.curve === 'exp' || msg.curve === 'lin') this.curve = msg.curve;
                if (msg.p1 !== undefined) this.p1 = Math.max(0.0, Math.min(1.0, Number(msg.p1) || 0));
                if (msg.p2 !== undefined) {
                    const minP2 = this.mode === 'rf' ? -1.0 : 0.0;
                    this.p2 = Math.max(minP2, Math.min(1.0, Number(msg.p2) || 0));
                }
                if (msg.isP1Patched !== undefined) this.isP1Patched = !!msg.isP1Patched;
                if (msg.isP2Patched !== undefined) this.isP2Patched = !!msg.isP2Patched;
            } else if (msg.type === 'TRIGGER' || msg.type === 'TRIG') {
                const sr = getSR();
                if (this.mode === 'ar') {
                    this.manualHoldSamples = Math.max(1, Math.round(sr * 0.15));
                } else {
                    this.startRfCycle(sr);
                }
            } else if (msg.type === 'RESET') {
                this.val = 0.0;
                this.manualHoldSamples = 0;
                this.running = false;
                this.sampleIndex = 0;
                this.trigOutSamples = 0;
                this.lastTrigHi = false;
                this.sampleCounter = 0;
                this.gateQueue = [];
                this.gateOutState = 0.0;
                this.manualTrigger = false;
                this.lastReportedStage = -1;
            }
        };
    }

    startRfCycle(sr) {
        this.calcRfDurations(this.p1, this.p2, sr);
        if (this.totalSamples <= 0) {
            this.running = false;
            this.sampleIndex = 0;
            this.trigOutSamples = Math.max(1, Math.round(sr * 0.002));
            this.manualTrigger = false;
        } else {
            this.running = true;
            this.sampleIndex = 0;
            this.manualTrigger = true;
        }
    }

    calcRfDurations(cvP1, cvP2, sr) {
        const n1 = Math.max(0.0, Math.min(1.0, this.isP1Patched ? cvP1 : this.p1));
        const pk = Math.max(-1.0, Math.min(1.0, this.isP2Patched ? cvP2 : this.p2));
        const scale = Math.pow(20.0, n1);
        const baseRise = pk >= 0 ? (0.0006 + 0.0494 * pk) : 0.0006;
        const baseFall = pk <= 0 ? (0.0006 + 0.0494 * (-pk)) : 0.0006;
        this.riseSamples = Math.max(1, Math.round(baseRise * scale * sr));
        this.fallSamples = Math.max(1, Math.round(baseFall * scale * sr));
        this.totalSamples = this.riseSamples + this.fallSamples;
    }

    process(ins, outs) {
        const gateIn = ins[0]?.[0];
        const cv1In = ins[1]?.[0];
        const cv2In = ins[2]?.[0];
        const outCv = outs[0]?.[0];
        const outTrig = outs[1]?.[0];

        if (!outCv && !outTrig) return true;

        const sr = getSR();
        const len = (outCv || outTrig || []).length || 128;
        let curStage = -1;

        if (this.mode === 'ar') {
            for (let i = 0; i < len; i++) {
                let isGateHi = (gateIn ? gateIn[i] : 0.0) > 0.3;
                if (this.manualHoldSamples > 0) {
                    isGateHi = true;
                    this.manualHoldSamples--;
                }

                const n1 = Math.max(0.0, Math.min(1.0, this.isP1Patched ? (cv1In ? cv1In[i] : 0.0) : this.p1));
                const n2 = Math.max(0.0, Math.min(1.0, this.isP2Patched ? (cv2In ? cv2In[i] : 0.0) : this.p2));
                const tA = 0.005 * Math.pow(400.0, n1);
                const tR = 0.005 * Math.pow(600.0, n2);

                if (this.curve === 'lin') {
                    const stepA = 1.0 / Math.max(1.0, tA * sr);
                    const stepR = 1.0 / Math.max(1.0, tR * sr);
                    if (isGateHi) {
                        this.val = Math.min(1.0, this.val + stepA);
                    } else {
                        this.val = Math.max(0.0, this.val - stepR);
                    }
                } else {
                    const alphaA = 1.0 - Math.exp(-4.6 / Math.max(1, tA * sr));
                    const alphaR = 1.0 - Math.exp(-4.6 / Math.max(1, tR * sr));
                    if (isGateHi) {
                        this.val += alphaA * (1.0 - this.val);
                        if (this.val > 0.9995) this.val = 1.0;
                    } else {
                        this.val += alphaR * (0.0 - this.val);
                        if (this.val < 0.0005) this.val = 0.0;
                    }
                }

                if (outCv) outCv[i] = this.val;
                if (outTrig) outTrig[i] = 0.0;
            }
            curStage = (this.val < 0.001) ? -1 : ((gateIn && gateIn[len - 1] > 0.3) ? 0 : 1);
        } else {
            // 'rf' mode
            const pulseLen = Math.max(1, Math.round(sr * 0.002));
            for (let i = 0; i < len; i++) {
                const trigVal = Math.min(1.0, gateIn ? gateIn[i] : 0.0);
                const isTrigHi = trigVal > 0.3;
                if (isTrigHi && !this.lastTrigHi) {
                    const cv1 = cv1In ? cv1In[i] : 0.0;
                    const cv2 = cv2In ? cv2In[i] : 0.0;
                    this.calcRfDurations(cv1, cv2, sr);
                    this.latchedTotalSamples = this.totalSamples;
                    this.running = this.totalSamples > 0;
                    this.sampleIndex = 0;
                    this.manualTrigger = false;
                    let target = this.sampleCounter + this.latchedTotalSamples;
                    if (this.gateQueue.length > 0) {
                        const lastTarget = this.gateQueue[this.gateQueue.length - 1].targetSample;
                        if (target <= lastTarget) target = lastTarget + 1;
                    }
                    this.gateQueue.push({ targetSample: target, val: 1.0 });
                } else if (!isTrigHi && this.lastTrigHi) {
                    let target = this.sampleCounter + this.latchedTotalSamples;
                    if (this.gateQueue.length > 0) {
                        const lastTarget = this.gateQueue[this.gateQueue.length - 1].targetSample;
                        if (target <= lastTarget) target = lastTarget + 1;
                    }
                    this.gateQueue.push({ targetSample: target, val: 0.0 });
                }
                this.lastTrigHi = isTrigHi;

                while (this.gateQueue.length > 0 && this.gateQueue[0].targetSample <= this.sampleCounter) {
                    this.gateOutState = this.gateQueue.shift().val;
                }

                let cvVal = 0.0;
                if (this.running) {
                    if (this.sampleIndex < this.riseSamples) {
                        const u = this.sampleIndex / this.riseSamples;
                        cvVal = this.curve === 'exp' ? (1.0 - Math.exp(-4.6 * u)) * EXP_NORM : u;
                    } else if (this.sampleIndex < this.totalSamples) {
                        const u = (this.sampleIndex - this.riseSamples) / this.fallSamples;
                        cvVal = this.curve === 'exp' ? (Math.exp(-4.6 * u) - Math.exp(-4.6)) * EXP_NORM : (1.0 - u);
                    } else {
                        cvVal = 0.0;
                        this.running = false;
                        if (this.manualTrigger) {
                            this.trigOutSamples = pulseLen;
                            this.manualTrigger = false;
                        }
                    }
                    this.sampleIndex++;
                }

                if (outCv) outCv[i] = Math.max(0.0, Math.min(1.0, cvVal));
                if (outTrig) {
                    if (this.trigOutSamples > 0) {
                        outTrig[i] = 1.0;
                        this.trigOutSamples--;
                    } else {
                        outTrig[i] = Math.min(1.0, this.gateOutState);
                    }
                }
                this.sampleCounter++;
            }
            curStage = !this.running ? -1 : (this.sampleIndex < this.riseSamples ? 0 : 1);
        }

        if (curStage !== this.lastReportedStage) {
            this.lastReportedStage = curStage;
            this.port.postMessage({ type: 'STAGE', stage: curStage });
        }

        return true;
    }
}

registerProcessor('vmenv-processor', VmEnvProcessor);
