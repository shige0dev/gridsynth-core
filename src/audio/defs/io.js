import { AudioHelpers } from '../helpers.js';

export const SPK = {
    create: (ctx, d) => {
        const inL = ctx.createGain(), inR = ctx.createGain();
        const splitL = ctx.createChannelSplitter(2), splitR = ctx.createChannelSplitter(2);
        const outL = ctx.createGain(), outR = ctx.createGain();
        const anL = ctx.createAnalyser(), anR = ctx.createAnalyser();
        anL.fftSize = 64;
        anR.fftSize = 64;
        const bufL = new Float32Array(anL.frequencyBinCount);
        const bufR = new Float32Array(anR.frequencyBinCount);

        inL.channelCount = 2;
        inL.channelCountMode = 'explicit';
        inL.channelInterpretation = 'speakers';
        inR.channelCount = 2;
        inR.channelCountMode = 'explicit';
        inR.channelInterpretation = 'speakers';

        const merger = ctx.createChannelMerger(2);
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -1.5;
        limiter.knee.value = 3.0;
        limiter.ratio.value = 20.0;
        limiter.attack.value = 0.002;
        limiter.release.value = 0.08;

        const vol = d.masterVol ?? 0.12;
        outL.gain.value = vol;
        outR.gain.value = vol;

        inL.connect(splitL);
        splitL.connect(outL, 0);
        inR.connect(splitR);
        splitR.connect(outR, 1);

        outL.connect(anL);
        outR.connect(anR);

        outL.connect(merger, 0, 0);
        outR.connect(merger, 0, 1);
        merger.connect(limiter);
        limiter.connect(ctx.destination);

        let recDest = null;
        if (typeof ctx.createMediaStreamDestination === 'function') {
            try {
                recDest = ctx.createMediaStreamDestination();
                limiter.connect(recDest);
            } catch (_) {}
        }

        let recScriptNode = null;
        let recSilentGain = null;

        const stopRecording = () => {
            try {
                if (recScriptNode) {
                    limiter.disconnect(recScriptNode);
                    recScriptNode.disconnect();
                    recScriptNode.onaudioprocess = null;
                    recScriptNode = null;
                }
                if (recSilentGain) {
                    recSilentGain.disconnect();
                    recSilentGain = null;
                }
            } catch (_) {}
        };

        return {
            nodes: { inL, inR, splitL, splitR, outL, outR, anL, anR, merger, limiter, recDest },
            getMediaStream: () => recDest?.stream,
            getOutputNode: () => limiter,
            startRecording: (onChunk) => {
                stopRecording();
                if (!ctx.createScriptProcessor) return false;
                recScriptNode = ctx.createScriptProcessor(4096, 2, 2);
                recSilentGain = ctx.createGain();
                recSilentGain.gain.value = 0;
                recScriptNode.onaudioprocess = (e) => {
                    onChunk?.(e.inputBuffer.getChannelData(0), e.inputBuffer.getChannelData(1));
                };
                limiter.connect(recScriptNode);
                recScriptNode.connect(recSilentGain);
                recSilentGain.connect(ctx.destination);
                return true;
            },
            stopRecording,
            destroy: stopRecording,
            inputs: {
                wave_inL: inL,
                wave_inR: inR,
                wave_in_l: inL,
                wave_in_r: inR,
                wave_in: inL
            },
            outputs: {},
            read: () => {
                anL.getFloatTimeDomainData(bufL);
                anR.getFloatTimeDomainData(bufR);
                let peakL = 0, peakR = 0;
                for (let i = 0; i < bufL.length; i++) {
                    const aL = Math.abs(bufL[i]);
                    if (aL > peakL) peakL = aL;
                    const aR = Math.abs(bufR[i]);
                    if (aR > peakR) peakR = aR;
                }
                return { peakL, peakR };
            }
        };
    },
    update: (ctx, inst, d) => {
        const vol = d.masterVol ?? 0.12;
        if (inst.nodes.outL) AudioHelpers.set(inst.nodes.outL.gain, vol, ctx);
        if (inst.nodes.outR) AudioHelpers.set(inst.nodes.outR.gain, vol, ctx);
    }
};

export const ioAudioDefs = {
    SPK
};
