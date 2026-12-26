// src/audio/defs/vmenv.js
import { AudioHelpers } from '../helpers.js';

function createVmEnvAudio(fixedMode, defaultCurve) {
    const def = {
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

            const inputs = fixedMode === 'ar'
                ? { gate_in: gateIn, trig_in: gateIn, attack_in: p1In, p1_cv: p1In, release_in: p2In, p2_cv: p2In }
                : { gate_in: gateIn, trig_in: gateIn, time_cv: p1In, p1_cv: p1In, peak_cv: p2In, p2_cv: p2In };

            const outputs = fixedMode === 'ar'
                ? { cv_out: outCv, out: outCv }
                : { cv_out: outCv, out: outCv, gate_out: outTrig, trig_out: outTrig };

            const inst = {
                nodes: { w, gateIn, p1In, p2In, outCv, outTrig, an: reader.analyser, anIn: reader.input },
                inputs,
                outputs,
                clear: () => { curStage = -1; w.port.postMessage({ type: 'RESET' }); },
                trigger: () => w.port.postMessage({ type: 'TRIGGER' }),
                read: () => ({ values: [reader.read(0)], stage: curStage })
            };
            def.update(ctx, inst, d, patch);
            return inst;
        },
        update: (ctx, inst, d, patch) => {
            const isP1Patched = fixedMode === 'ar'
                ? !!(patch?.has?.('attack_in') || patch?.has?.('p1_cv'))
                : !!(patch?.has?.('time_cv') || patch?.has?.('p1_cv'));
            const isP2Patched = fixedMode === 'ar'
                ? !!(patch?.has?.('release_in') || patch?.has?.('p2_cv'))
                : !!(patch?.has?.('peak_cv') || patch?.has?.('p2_cv'));
            inst.nodes.w.port.postMessage({
                type: 'SET_PARAMS',
                mode: fixedMode,
                curve: d.curve ? (d.curve === 'lin' ? 'lin' : 'exp') : defaultCurve,
                p1: d.p1 ?? (fixedMode === 'ar' ? 0.38 : 0.40),
                p2: d.p2 ?? (fixedMode === 'ar' ? 0.57 : 0.50),
                isP1Patched,
                isP2Patched
            });
        }
    };
    return def;
}

export const vmAR = createVmEnvAudio('ar', 'exp');
export const vmFR = createVmEnvAudio('rf', 'lin');

export const vmenvAudioDefs = { vmAR, vmFR };
