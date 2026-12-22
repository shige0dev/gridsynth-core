// src/audio/defs/vm.js
import { AudioHelpers } from '../helpers.js';

export const VM = {
    create: (ctx, d, patch, eng) => {
        const w = new AudioWorkletNode(ctx, 'vm-processor', {
            numberOfInputs: 3,
            numberOfOutputs: 2,
            outputChannelCount: [1, 1]
        });

        const cvIn = ctx.createGain();
        const modIn = ctx.createGain();
        const foldIn = ctx.createGain();
        cvIn.connect(w, 0, 0);
        modIn.connect(w, 0, 1);
        foldIn.connect(w, 0, 2);

        const waveOut = ctx.createGain();
        const modOut = ctx.createGain();
        w.connect(waveOut, 0, 0);
        w.connect(modOut, 1, 0);
        AudioHelpers.connectSilentSink(eng, waveOut, modOut);

        const inst = {
            nodes: { w, cvIn, modIn, foldIn, waveOut, modOut },
            inputs: { cv_in: cvIn, mod_cv: modIn, fold_cv: foldIn },
            outputs: { wave_out: waveOut, mod_out: modOut },
            clear: () => w.port.postMessage({ type: 'RESET' })
        };

        VM.update(ctx, inst, d, patch);
        return inst;
    },
    update: (ctx, inst, d, patch) => {
        inst.nodes.w?.port.postMessage({
            type: 'SET_PARAMS',
            hasCvIn: Boolean(patch?.has('cv_in')),
            hasModCv: Boolean(patch?.has('mod_cv')),
            hasFoldCv: Boolean(patch?.has('fold_cv')),
            freq: d.freq ?? 220,
            ratio: d.ratio ?? 2.0,
            mod: d.mod ?? 0.0,
            fold: d.fold ?? 1.0,
            bias: d.bias ?? 0.0,
            curve: d.curve || 'soft'
        });
    }
};

export const vmAudioDefs = { VM };
