// src/audio/defs/ar.js
import { AudioHelpers } from '../helpers.js';

export const AR = {
    create: (ctx, d, patch, eng) => {
        const w = new AudioWorkletNode(ctx, 'ar-processor', { numberOfInputs: 3, numberOfOutputs: 1 });
        const gateIn = ctx.createGain();
        const cvAIn = ctx.createGain();
        const cvRIn = ctx.createGain();
        gateIn.connect(w, 0, 0);
        cvAIn.connect(w, 0, 1);
        cvRIn.connect(w, 0, 2);

        const outCv = ctx.createGain();
        w.connect(outCv);
        const reader = AudioHelpers.createCvReader(ctx, eng);
        outCv.connect(reader.input);
        AudioHelpers.connectSilentSink(eng, outCv);

        let curStage = -1;
        w.port.onmessage = (e) => {
            if (e.data.type === 'STAGE') curStage = e.data.stage;
        };

        const inst = {
            nodes: { w, gateIn, cvAIn, cvRIn, outCv, an: reader.analyser, anIn: reader.input },
            inputs: {
                gate_in: gateIn, trig_in: gateIn,
                attack_in: cvAIn, a_cv: cvAIn, cv_a: cvAIn, attack_cv: cvAIn,
                release_in: cvRIn, r_cv: cvRIn, cv_r: cvRIn, release_cv: cvRIn
            },
            outputs: { cv_out: outCv, out: outCv },
            clear: () => { curStage = -1; w.port.postMessage({ type: 'RESET' }); },
            read: () => ({ values: [reader.read(0)], stage: curStage })
        };
        AR.update(ctx, inst, d, patch);
        return inst;
    },
    update: (ctx, inst, d, patch) => {
        const isAPatched = !!(patch?.has?.('attack_in') || patch?.has?.('a_cv') || patch?.has?.('cv_a') || patch?.has?.('attack_cv'));
        const isRPatched = !!(patch?.has?.('release_in') || patch?.has?.('r_cv') || patch?.has?.('cv_r') || patch?.has?.('release_cv'));
        inst.nodes.w.port.postMessage({
            type: 'SET_PARAMS',
            attack: isAPatched ? 0 : (d.attack ?? 0.05),
            release: isRPatched ? 0 : (d.release ?? 0.2),
            isAPatched,
            isRPatched,
            level: d.level ?? 1.0
        });
    }
};

export const arAudioDefs = { AR };
