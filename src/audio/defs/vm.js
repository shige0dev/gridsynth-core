// src/audio/defs/vm.js
import { AudioHelpers } from '../helpers.js';

export const vmVCO = {
    create: (ctx, d, patch, eng) => {
        const w = new AudioWorkletNode(ctx, 'vm-processor', {
            numberOfInputs: 4,
            numberOfOutputs: 2,
            outputChannelCount: [1, 1]
        });

        const cvIn = ctx.createGain();
        const modIn = ctx.createGain();
        const foldIn = ctx.createGain();
        const ratioIn = ctx.createGain();
        cvIn.connect(w, 0, 0);
        modIn.connect(w, 0, 1);
        foldIn.connect(w, 0, 2);
        ratioIn.connect(w, 0, 3);

        const waveOut = ctx.createGain();
        const modOut = ctx.createGain();
        w.connect(waveOut, 0, 0);
        w.connect(modOut, 1, 0);
        AudioHelpers.connectSilentSink(eng, waveOut, modOut);

        const liveState = {
            freq: d.freq ?? 220,
            ratio: d.ratio ?? 2.0,
            mod: d.mod ?? 0.0,
            fold: d.fold ?? 0.0
        };
        w.port.onmessage = (e) => {
            if (e.data?.type === 'STATE') {
                liveState.freq = e.data.freq;
                liveState.ratio = e.data.ratio;
                liveState.mod = e.data.mod;
                liveState.fold = e.data.fold;
            }
        };

        const inst = {
            nodes: { w, cvIn, modIn, foldIn, ratioIn, waveOut, modOut },
            inputs: { cv_in: cvIn, mod_cv: modIn, fold_cv: foldIn, ratio_cv: ratioIn },
            outputs: { wave_out: waveOut, mod_out: modOut },
            read: () => liveState,
            clear: () => w.port.postMessage({ type: 'RESET' })
        };

        vmVCO.update(ctx, inst, d, patch);
        return inst;
    },
    update: (ctx, inst, d, patch) => {
        inst.nodes.w?.port.postMessage({
            type: 'SET_PARAMS',
            hasCvIn: Boolean(patch?.has('cv_in')),
            hasModCv: Boolean(patch?.has('mod_cv')),
            hasFoldCv: Boolean(patch?.has('fold_cv')),
            hasRatioCv: Boolean(patch?.has('ratio_cv')),
            freq: d.freq ?? 220,
            ratio: d.ratio ?? 2.0,
            mod: d.mod ?? 0.0,
            fold: d.fold ?? 0.0
        });
    }
};

export const vmAudioDefs = { vmVCO };
