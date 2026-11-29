import { AudioHelpers } from '../helpers.js';

export const ADSR = {
    create: (ctx, d, patch, eng) => {
        const w = new AudioWorkletNode(ctx, 'adsr-processor', { numberOfInputs: 1, numberOfOutputs: 1 });
        const reader = AudioHelpers.createCvReader(ctx, eng);
        w.connect(reader.input);
        AudioHelpers.connectSilentSink(eng, w);
        let curStage = -1;
        let attackTriggered = false;
        w.port.onmessage = e => {
            if (e.data.type === 'STAGE') curStage = e.data.stage;
            if (e.data.type === 'ATTACK') attackTriggered = true;
        };
        const inst = {
            nodes: { w, an: reader.analyser, anIn: reader.input },
            inputs: { gate_in: w },
            outputs: { cv_out: w },
            clear: () => {
                curStage = -1;
                attackTriggered = false;
                w.port.postMessage({ type: 'RESET' });
            },
            read: () => {
                const atk = attackTriggered;
                attackTriggered = false;
                return { stage: curStage, attackTriggered: atk, values: [reader.read(0)] };
            }
        };
        ADSR.update(ctx, inst, d);
        return inst;
    },
    update: (ctx, inst, d) => inst.nodes.w.port.postMessage({
        type: 'SET_PARAMS',
        attack: d.attack ?? 0.02,
        attackCurve: d.attackCurve ?? 0.0,
        decay: d.decay ?? 0.2,
        decayCurve: d.decayCurve ?? 0.0,
        sustain: d.sustain ?? 0.6,
        release: d.release ?? 0.4,
        releaseCurve: d.releaseCurve ?? 0.0
    })
};

export const adsrAudioDefs = { ADSR };
