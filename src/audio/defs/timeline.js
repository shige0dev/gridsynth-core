// src/audio/defs/timeline.js
import { AudioHelpers } from '../helpers.js';

export const TIMELINE = {
    create: (ctx, d, patch, eng) => {
        const w = new AudioWorkletNode(ctx, 'timeline-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 4,
            outputChannelCount: [1, 1, 1, 1],
            parameterData: { bpm: eng?.masterBPM || 120 }
        });

        const rstIn = ctx.createGain();
        rstIn.connect(w, 0, 0);

        const cv = ctx.createGain();
        const gt = ctx.createGain();
        const eos = ctx.createGain();
        const val = ctx.createGain();
        w.connect(cv, 0, 0);
        w.connect(gt, 1, 0);
        w.connect(eos, 2, 0);
        w.connect(val, 3, 0);
        AudioHelpers.connectSilentSink(eng, gt, eos);

        let latestTick = 0, latestTotal = (d.bars || 1) * 384, latestMidi = -1, latestGate = false;
        w.port.onmessage = (e) => {
            if (e.data?.type === 'PLAYHEAD') {
                latestTick = e.data.tick || 0;
                latestTotal = e.data.totalTicks || 384;
                latestMidi = e.data.midi ?? -1;
                latestGate = !!e.data.gate;
            }
        };

        const inst = {
            nodes: { w, rstIn, cv, gt, eos, val },
            inputs: { reset_in: rstIn },
            outputs: { cv_out: cv, gate_out: gt, eos_out: eos, val_out: val },
            resetStep: () => {
                latestTick = 0;
                latestMidi = -1;
                latestGate = false;
            },
            read: () => ({
                tick: latestTick,
                totalTicks: latestTotal,
                midi: latestMidi,
                gate: latestGate
            })
        };

        TIMELINE.update(ctx, inst, d, patch, eng);
        w.port.postMessage({ type: 'SET_STATE', running: eng?.isPlaying || false });
        w.port.postMessage({ type: 'RESET' });
        return inst;
    },
    update: (ctx, inst, d) => {
        inst.nodes.w?.port.postMessage({
            type: 'SET_EVENTS',
            bars: d.bars || 1,
            rate: d.rate ?? 1,
            gateLen: d.gateLen ?? 0.9,
            events: Array.isArray(d.events) ? d.events : []
        });
    }
};

export const timelineAudioDefs = { TIMELINE };
