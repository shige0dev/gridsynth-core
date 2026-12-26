import { AudioHelpers } from '../helpers.js';

export const DELAY = {
    create: (ctx, d) => {
        const del = ctx.createDelay(5.0), fb = ctx.createGain(), wet = ctx.createGain(), dry = ctx.createGain(), inp = ctx.createGain(), out = ctx.createGain();
        const mix = d.mix ?? 0.5;
        del.delayTime.value = d.delayTime ?? 0.3;
        fb.gain.value = d.feedback ?? 0.4;
        wet.gain.value = mix;
        dry.gain.value = 1.0 - mix;
        inp.connect(dry); inp.connect(del); del.connect(fb); fb.connect(del); del.connect(wet); dry.connect(out); wet.connect(out);
        const inst = {
            nodes: { del, fb, wet, dry, inp, out },
            inputs: { wave_in: inp },
            outputs: { wave_out: out },
            data: d,
            clear: () => {
                try {
                    const curD = inst.data || d;
                    const curTime = ctx.currentTime;
                    fb.gain.cancelScheduledValues(curTime);
                    fb.gain.setValueAtTime(0, curTime);
                    fb.gain.setValueAtTime(curD.feedback ?? 0.4, curTime + 0.05);

                    inp.disconnect(inst.nodes.del);
                    fb.disconnect(inst.nodes.del);
                    inst.nodes.del.disconnect(fb);
                    inst.nodes.del.disconnect(wet);

                    const newDel = ctx.createDelay(5.0);
                    newDel.delayTime.value = curD.delayTime ?? 0.3;
                    inp.connect(newDel);
                    fb.connect(newDel);
                    newDel.connect(fb);
                    newDel.connect(wet);
                    inst.nodes.del = newDel;
                } catch (e) {}
            }
        };
        return inst;
    },
    update: (ctx, inst, d) => {
        inst.data = d;
        AudioHelpers.set(inst.nodes.del.delayTime, d.delayTime ?? 0.3, ctx);
        AudioHelpers.set(inst.nodes.fb.gain, d.feedback ?? 0.4, ctx);
        const mix = d.mix ?? 0.5;
        AudioHelpers.set(inst.nodes.wet.gain, mix, ctx);
        AudioHelpers.set(inst.nodes.dry.gain, 1.0 - mix, ctx);
    }
};

export const LAG = {
    create: (ctx, d, patch) => {
        const isTimeCvPatched = !!(patch?.has?.('time_cv'));
        const w = new AudioWorkletNode(ctx, 'cv-delay-processor', { numberOfInputs: 2, numberOfOutputs: 1 });
        const pTime = w.parameters.get('timeMs');
        const pDepth = w.parameters.get('cvDepth');
        if (pTime) pTime.value = isTimeCvPatched ? 0 : (d.timeMs ?? 50);
        if (pDepth) pDepth.value = d.cvDepth ?? 1.0;
        w.port.postMessage({ type: 'SET_PATCH', isTimeCvPatched });

        const sigIn = ctx.createGain();
        const timeCvIn = ctx.createGain();
        const out = ctx.createGain();

        sigIn.connect(w, 0, 0);
        timeCvIn.connect(w, 0, 1);
        w.connect(out);

        return {
            nodes: { w, sigIn, timeCvIn, out },
            inputs: { sig_in: sigIn, cv_in: sigIn, time_cv: timeCvIn },
            outputs: { cv_out: out, out },
            clear: () => {
                w.port.postMessage({ type: 'RESET' });
            }
        };
    },
    update: (ctx, inst, d, patch) => {
        const isTimeCvPatched = !!(patch?.has?.('time_cv'));
        const pTime = inst.nodes.w.parameters.get('timeMs');
        const pDepth = inst.nodes.w.parameters.get('cvDepth');
        if (pTime) AudioHelpers.set(pTime, isTimeCvPatched ? 0 : (d.timeMs ?? 50), ctx, 0.005);
        if (pDepth) AudioHelpers.set(pDepth, d.cvDepth ?? 1.0, ctx, 0.005);
        inst.nodes.w.port.postMessage({ type: 'SET_PATCH', isTimeCvPatched });
    }
};

const normalizeReverbMode = (m) => (m === 'fdn' || m === 'fb' || m === 'ir') ? m : 'ir';

const calcReverbGains = (d, patch) => {
    const isCvPatched = !!(patch?.has?.('cv_in'));
    const rawMix = Math.max(0, Math.min(1, Number.isFinite(d.mix) ? d.mix : 0.45));
    return {
        dryGain: isCvPatched ? 0.85 : Math.cos(rawMix * Math.PI * 0.5),
        wetGain: isCvPatched ? 0.0 : Math.sin(rawMix * Math.PI * 0.5)
    };
};

export const REVERB = {
    create: (ctx, d, patch) => {
        const inp = ctx.createGain();
        const out = ctx.createGain();
        const dry = ctx.createGain();
        const wet = ctx.createGain();
        const irIn = ctx.createGain();
        const irOut = ctx.createGain();
        const algOut = ctx.createGain();
        const conv = ctx.createConvolver();
        const hpf = ctx.createBiquadFilter();
        const damp = ctx.createBiquadFilter();
        const cvG = ctx.createGain();

        const mode = normalizeReverbMode(d.mode);
        const time = d.time ?? 2.8;
        const dampHz = d.damp ?? 6500;
        const space = d.space ?? 0.5;

        const { dryGain, wetGain } = calcReverbGains(d, patch);

        hpf.type = 'highpass';
        hpf.frequency.value = 95;
        hpf.Q.value = 0.707;

        damp.type = 'lowpass';
        damp.frequency.value = dampHz;

        dry.gain.value = dryGain;
        wet.gain.value = wetGain;
        cvG.gain.value = 1.0;

        const isIr = mode === 'ir';
        irIn.gain.value = isIr ? 1.0 : 0.0;
        irOut.gain.value = isIr ? 1.0 : 0.0;
        algOut.gain.value = isIr ? 0.0 : 1.0;

        if (isIr) {
            conv.buffer = AudioHelpers.buildReverbBuffer(ctx, time, space);
        }

        const w = new AudioWorkletNode(ctx, 'reverb-processor', { numberOfInputs: 1, numberOfOutputs: 1 });
        const pTime = w.parameters.get('time');
        const pDamp = w.parameters.get('damp');
        const pSpace = w.parameters.get('space');
        if (pTime) pTime.value = time;
        if (pDamp) pDamp.value = dampHz;
        if (pSpace) pSpace.value = space;
        w.port.postMessage({ type: 'SET_MODE', mode });

        inp.connect(dry);
        dry.connect(out);

        // IR path
        inp.connect(irIn);
        irIn.connect(hpf);
        hpf.connect(damp);
        damp.connect(conv);
        conv.connect(irOut);
        irOut.connect(wet);

        // Worklet path (FDN / FB)
        inp.connect(w);
        w.connect(algOut);
        algOut.connect(wet);

        wet.connect(out);
        cvG.connect(wet.gain);

        const inst = {
            nodes: { inp, out, dry, wet, irIn, irOut, algOut, conv, hpf, damp, cvG, w },
            inputs: { wave_in: inp, cv_in: cvG },
            outputs: { wave_out: out },
            patch: patch,
            data: d,
            _time: time,
            _space: space,
            _mode: mode,
            _irBuilt: isIr,
            clear: () => {
                try {
                    const curTime = ctx.currentTime;
                    const { wetGain: wG } = calcReverbGains(inst.data || d, inst.patch);
                    wet.gain.cancelScheduledValues(curTime);
                    wet.gain.setValueAtTime(0, curTime);
                    wet.gain.setValueAtTime(wG, curTime + 0.05);
                    if (inst._mode === 'ir' && inst._irBuilt) {
                        conv.buffer = AudioHelpers.buildReverbBuffer(ctx, inst._time, inst._space);
                    }
                    w.port.postMessage({ type: 'RESET' });
                } catch (e) {}
            }
        };
        return inst;
    },
    update: (ctx, inst, d, patch) => {
        inst.data = d;
        if (patch !== undefined) {
            inst.patch = patch;
        }
        const mode = normalizeReverbMode(d.mode);
        const time = d.time ?? 2.8;
        const dampHz = d.damp ?? 6500;
        const space = d.space ?? 0.5;

        const { dryGain, wetGain } = calcReverbGains(d, inst.patch);
        AudioHelpers.set(inst.nodes.wet.gain, wetGain, ctx);
        AudioHelpers.set(inst.nodes.dry.gain, dryGain, ctx);
        AudioHelpers.set(inst.nodes.damp.frequency, dampHz, ctx);

        const w = inst.nodes.w;
        AudioHelpers.set(w.parameters.get('time'), time, ctx, 0.02);
        AudioHelpers.set(w.parameters.get('damp'), dampHz, ctx, 0.02);
        AudioHelpers.set(w.parameters.get('space'), space, ctx, 0.02);

        if (mode !== inst._mode) {
            inst._mode = mode;
            w.port.postMessage({ type: 'SET_MODE', mode });
            const isIr = mode === 'ir';
            AudioHelpers.set(inst.nodes.irIn.gain, isIr ? 1.0 : 0.0, ctx, 0.02);
            AudioHelpers.set(inst.nodes.irOut.gain, isIr ? 1.0 : 0.0, ctx, 0.02);
            AudioHelpers.set(inst.nodes.algOut.gain, isIr ? 0.0 : 1.0, ctx, 0.02);
        }

        if (mode === 'ir' && (!inst._irBuilt || Math.abs(time - inst._time) > 0.05 || Math.abs(space - inst._space) > 0.02)) {
            inst._time = time;
            inst._space = space;
            inst._irBuilt = true;
            try { inst.nodes.conv.buffer = AudioHelpers.buildReverbBuffer(ctx, time, space); } catch (e) {}
        }
    }
};

export const effectsAudioDefs = {
    DELAY,
    LAG,
    REVERB
};
