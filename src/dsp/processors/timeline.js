// src/dsp/processors/timeline.js
// TIMELINE - 96 PPQ (384 ticks/bar) Monophonic Event-List Sequencer
import { getSR, isRisingSpike } from './common.js';

const PPQ = 96;
const TICKS_PER_BAR = PPQ * 4; // 384

export class TimelineProcessor extends AudioWorkletProcessor {
    static get parameterDescriptors() {
        return [
            { name: 'bpm', defaultValue: 120, minValue: 20, maxValue: 300, automationRate: 'k-rate' }
        ];
    }

    constructor() {
        super();
        this.running = false;
        this.bars = 1;
        this.rate = 1.0;
        this.gateLen = 0.9;
        this.events = []; // sorted [{ tick, len, midi, val }]
        this.curTick = 0.0;
        this.lastCv = 1.0; // C2 (MIDI 36)
        this.lastVal = 1.0;
        this.lastRstHi = false;
        this.eosPulseSamples = 0;
        this.uiCounter = 0;
        this.lastEventIdx = -1;
        this.retrigGapSamples = 0;

        this.port.onmessage = (e) => {
            const d = e.data;
            if (!d) return;
            if (d.type === 'SET_EVENTS') {
                if (d.bars) this.bars = Math.max(1, Math.min(8, Math.round(d.bars)));
                if (d.rate !== undefined) this.rate = Math.max(0.0625, Math.min(16.0, Number(d.rate) || 1.0));
                if (d.gateLen !== undefined) this.gateLen = Math.max(0.1, Math.min(1.0, Number(d.gateLen) || 0.9));
                const total = this.bars * TICKS_PER_BAR;
                const raw = Array.isArray(d.events) ? d.events : [];
                this.events = raw
                    .filter(ev => ev && Number.isFinite(ev.tick) && Number.isFinite(ev.midi))
                    .map(ev => {
                        const rawVal = ev.val !== undefined ? Number(ev.val) : 1.0;
                        return {
                            tick: ((Math.round(ev.tick) % total) + total) % total,
                            len: Math.max(1, Math.round(ev.len || 24)),
                            midi: Math.max(24, Math.min(119, Math.round(ev.midi))),
                            val: Number.isFinite(rawVal) ? Math.max(0, Math.min(1, rawVal)) : 1.0
                        };
                    })
                    .sort((a, b) => a.tick - b.tick);
                if (this.curTick >= total) this.curTick = this.curTick % total;
            } else if (d.type === 'SET_STATE') {
                this.running = !!d.running;
            } else if (d.type === 'RESET') {
                this.curTick = 0.0;
                this.lastEventIdx = -1;
                this.eosPulseSamples = 0;
                this.retrigGapSamples = 0;
            }
        };
    }

    _findActiveEvent(tick, totalTicks) {
        const evs = this.events;
        const n = evs.length;
        if (n === 0) return -1;

        // Check events in reverse chronological distance (latest started event wins)
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let i = 0; i < n; i++) {
            const ev = evs[i];
            let dist = tick - ev.tick;
            if (dist < 0) dist += totalTicks;
            const effLen = Math.max(1.0, ev.len * this.gateLen);
            if (dist < effLen && dist < bestDist) {
                bestDist = dist;
                bestIdx = i;
            }
        }
        return bestIdx;
    }

    process(inputs, outputs, parameters) {
        const cvOut = outputs[0]?.[0];
        const gtOut = outputs[1]?.[0];
        const eosOut = outputs[2]?.[0];
        const valOut = outputs[3]?.[0];
        if (!cvOut || !gtOut) return true;

        const rstIn = inputs[0]?.[0];
        const sr = getSR();
        const bpm = parameters.bpm ? parameters.bpm[0] : 120;
        const totalTicks = this.bars * TICKS_PER_BAR;
        const ticksPerSample = ((bpm * this.rate / 60.0) * PPQ) / sr;
        const eosLenSamples = Math.max(1, Math.round(sr * 0.015));
        const retrigLenSamples = Math.max(2, Math.round(sr * 0.002));

        let activeMidi = -1;
        let activeGate = false;

        for (let i = 0; i < cvOut.length; i++) {
            const rstHi = rstIn ? (rstIn[i] > 0.5) : false;
            if (isRisingSpike(rstHi, this.lastRstHi)) {
                this.curTick = 0.0;
                this.lastEventIdx = -1;
                this.retrigGapSamples = 0;
            }
            this.lastRstHi = rstHi;

            if (!this.running) {
                cvOut[i] = this.lastCv;
                gtOut[i] = 0.0;
                if (eosOut) eosOut[i] = 0.0;
                if (valOut) valOut[i] = this.lastVal;
                continue;
            }

            const idx = this._findActiveEvent(this.curTick, totalTicks);
            if (idx !== -1) {
                if (idx !== this.lastEventIdx && this.lastEventIdx !== -1) {
                    this.retrigGapSamples = retrigLenSamples;
                }
                const ev = this.events[idx];
                this.lastCv = (ev.midi - 24) / 12.0;
                this.lastVal = ev.val ?? 1.0;
                activeMidi = ev.midi;
                if (this.retrigGapSamples > 0) {
                    this.retrigGapSamples--;
                    gtOut[i] = 0.0;
                    activeGate = false;
                } else {
                    gtOut[i] = 1.0;
                    activeGate = true;
                }
            } else {
                gtOut[i] = 0.0;
                activeGate = false;
                this.retrigGapSamples = 0;
            }
            this.lastEventIdx = idx;
            cvOut[i] = this.lastCv;
            if (valOut) valOut[i] = this.lastVal;

            if (eosOut) {
                if (this.eosPulseSamples > 0) {
                    eosOut[i] = 1.0;
                    this.eosPulseSamples--;
                } else {
                    eosOut[i] = 0.0;
                }
            }

            this.curTick += ticksPerSample;
            if (this.curTick >= totalTicks) {
                this.curTick -= totalTicks;
                this.eosPulseSamples = eosLenSamples;
                this.lastEventIdx = -1;
            }
        }

        this.uiCounter += cvOut.length;
        if (this.uiCounter >= 1440) {
            this.uiCounter = 0;
            this.port.postMessage({
                type: 'PLAYHEAD',
                tick: this.curTick,
                totalTicks,
                midi: activeMidi,
                gate: activeGate
            });
        }

        return true;
    }
}

registerProcessor('timeline-processor', TimelineProcessor);
