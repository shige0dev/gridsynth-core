// src/audio/defs/vmenv.js
import { AudioHelpers } from '../helpers.js';

export const VMENV = {
    create: (ctx, d, patch, eng) => {
        const w = new AudioWorkletNode(ctx, 'vmenv-processor', { numberOfInputs: 3, numberOfOutputs: 2 });
        const gateIn = ctx.createGain();
        const p1In = ctx.createGain();
        const p2In = ctx.createGain();
        gateIn.connect(w, 0, 0);
        p1In.connect(w, 0, 1);
        p2In.connect(w, 0, 2);

        const outCv = ctx.createGain();
        const outTrig = ctx.createGain();
        w.connect(outCv, 0, 0);
        w.connect(outTrig, 1, 0);

        const reader = AudioHelpers.createCvReader(ctx, eng);
        outCv.connect(reader.input);
        AudioHelpers.connectSilentSink(eng, outCv, outTrig);

        let curStage = -1;
        w.port.onmessage = (e) => {
            if (e.data?.type === 'STAGE') curStage = e.data.stage;
        };

        const inst = {
            nodes: { w, gateIn, p1In, p2In, outCv, outTrig, an: reader.analyser, anIn: reader.input },
            inputs: {
                gate_in: gateIn, trig_in: gateIn,
                p1_cv: p1In, attack_in: p1In, time_cv: p1In,
                p2_cv: p2In, release_in: p2In, peak_cv: p2In
            },
            outputs: { cv_out: outCv, out: outCv, gate_out: outTrig, trig_out: outTrig },
            clear: () => { curStage = -1; w.port.postMessage({ type: 'RESET' }); },
            trigger: () => w.port.postMessage({ type: 'TRIGGER' }),
            read: () => ({ values: [reader.read(0)], stage: curStage })
        };
        VMENV.update(ctx, inst, d, patch);
        return inst;
    },
    update: (ctx, inst, d, patch) => {
        const isP1Patched = !!(patch?.has?.('p1_cv') || patch?.has?.('attack_in') || patch?.has?.('time_cv'));
        const isP2Patched = !!(patch?.has?.('p2_cv') || patch?.has?.('release_in') || patch?.has?.('peak_cv'));
        inst.nodes.w.port.postMessage({
            type: 'SET_PARAMS',
            mode: d.mode === 'rf' ? 'rf' : 'ar',
            curve: d.curve === 'lin' ? 'lin' : 'exp',
            p1: d.p1 ?? 0.38,
            p2: d.p2 ?? 0.57,
            isP1Patched,
            isP2Patched
        });
    }
};

export const vmenvAudioDefs = { VMENV };
