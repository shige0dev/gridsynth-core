// src/audio/defs/rf.js
import { AudioHelpers } from '../helpers.js';

export const RF = {
    create: (ctx, d, patch, eng) => {
        const w = new AudioWorkletNode(ctx, 'rf-processor', { numberOfInputs: 3, numberOfOutputs: 2 });
        const trigIn = ctx.createGain();
        const cvTimeIn = ctx.createGain();
        const cvPeakIn = ctx.createGain();
        trigIn.connect(w, 0, 0);
        cvTimeIn.connect(w, 0, 1);
        cvPeakIn.connect(w, 0, 2);

        const outCv = ctx.createGain();
        const outTrig = ctx.createGain();
        w.connect(outCv, 0, 0);
        w.connect(outTrig, 1, 0);

        const reader = AudioHelpers.createCvReader(ctx, eng);
        outCv.connect(reader.input);
        AudioHelpers.connectSilentSink(eng, outCv, outTrig);

        let curStage = -1;
        w.port.onmessage = (e) => {
            if (e.data.type === 'STAGE') curStage = e.data.stage;
        };

        const inst = {
            nodes: { w, trigIn, cvTimeIn, cvPeakIn, outCv, outTrig, an: reader.analyser, anIn: reader.input },
            inputs: {
                trig_in: trigIn, gate_in: trigIn,
                time_cv: cvTimeIn, cv_time: cvTimeIn,
                peak_cv: cvPeakIn, cv_peak: cvPeakIn
            },
            outputs: { cv_out: outCv, out: outCv, gate_out: outTrig, trig_out: outTrig },
            trigger: () => { w.port.postMessage({ type: 'TRIGGER' }); },
            clear: () => { curStage = -1; w.port.postMessage({ type: 'RESET' }); },
            read: () => ({ values: [reader.read(0)], stage: curStage })
        };
        RF.update(ctx, inst, d, patch);
        return inst;
    },
    update: (ctx, inst, d, patch) => {
        const isTimeCvPatched = !!(patch?.has?.('time_cv') || patch?.has?.('cv_time'));
        const isPeakCvPatched = !!(patch?.has?.('peak_cv') || patch?.has?.('cv_peak'));
        inst.nodes.w.port.postMessage({
            type: 'SET_PARAMS',
            time: isTimeCvPatched ? 0 : (d.time ?? 0.2),
            isTimeCvPatched,
            peak: isPeakCvPatched ? 0.5 : (d.peak ?? 0.5),
            isPeakCvPatched,
            level: d.level ?? 1.0
        });
    }
};

export const rfAudioDefs = { RF };
