// src/audio/defs/transform3d.js
// Unified Audio / Engine side implementation for 3D Transform Modifiers (MOVE, ROTATE, SCALE)
import { AudioHelpers } from '../helpers.js';

function createTransform3DAudio(cfg) {
    const { propKey, defaultAxis, defaultVal, resolvePacketVal, resolveReadVal, applyTransform } = cfg;

    return {
        create: (ctx, d, patch, eng) => {
            let patchState = patch || null;
            const cvReader = AudioHelpers.createCvReader(ctx, eng);

            return {
                nodes: { gIn: cvReader.input, anIn: cvReader.analyser },
                inputs: { cv_in: cvReader.input, obj_in: null },
                outputs: { obj_out: null },
                data: d,
                getGeometryPacket: () => {
                    const incoming = AudioHelpers.getSourcePackets(eng, d, ['obj_in'], patchState, true);
                    if (incoming.length === 0) return null;

                    const isCvPatched = AudioHelpers.isPortPatched(d, patchState, 'cv_in');
                    const val = resolvePacketVal(isCvPatched, cvReader, d);
                    const axis = (d.axis || defaultAxis).toLowerCase();
                    const axisIdx = axis === 'y' ? 1 : (axis === 'z' ? 2 : (axis === 'x' ? 0 : -1));

                    if (incoming.length === 1) {
                        const pkt = incoming[0];
                        const transform = {
                            ...pkt.transform,
                            position: pkt.transform?.position ? [...pkt.transform.position] : [0, 0, 0],
                            rotation: pkt.transform?.rotation ? [...pkt.transform.rotation] : [0, 0, 0],
                            scale: pkt.transform?.scale ? [...pkt.transform.scale] : [1.0, 1.0, 1.0]
                        };
                        applyTransform(transform, axis, axisIdx, val);
                        return { ...pkt, transform };
                    }

                    const transform = { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1.0, 1.0, 1.0] };
                    applyTransform(transform, axis, axisIdx, val);
                    return { type: 'GROUP', id: d.id, transform, children: incoming };
                },
                read: () => {
                    const isCvPatched = AudioHelpers.isPortPatched(d, patchState, 'cv_in');
                    const isGeoPatched = AudioHelpers.isPortPatched(d, patchState, 'obj_in');
                    return {
                        axis: d.axis || defaultAxis,
                        [propKey]: resolveReadVal(isCvPatched, cvReader, d),
                        isCvPatched,
                        isGeoPatched
                    };
                },
                updatePatchState: (p) => { patchState = p; },
                destroy: () => {
                    try { cvReader.input.disconnect(); } catch (e) {}
                    try { cvReader.analyser.disconnect(); } catch (e) {}
                }
            };
        },
        update: (ctx, inst, d, patch) => {
            inst.data = d;
            if (patch !== undefined && inst.updatePatchState) {
                inst.updatePatchState(patch);
            }
        }
    };
}

export const MOVE = createTransform3DAudio({
    propKey: 'offset', defaultAxis: 'x', defaultVal: 0.0,
    resolvePacketVal: (isCv, cv, d) => isCv ? cv.read(0) * 2.0 : Number(d.offset ?? 0.0),
    resolveReadVal: (isCv, cv, d) => isCv ? cv.read(0) * 2.0 : Number(d.offset ?? 0.0),
    applyTransform: (t, axis, idx, val) => { t.position[idx >= 0 ? idx : 0] += val; }
});

export const ROTATE = createTransform3DAudio({
    propKey: 'angle', defaultAxis: 'x', defaultVal: 0.0,
    resolvePacketVal: (isCv, cv, d) => (isCv ? cv.read(0) : Number(d.angle ?? 0.0)) * (2 * Math.PI),
    resolveReadVal: (isCv, cv, d) => isCv ? cv.read(0) : Number(d.angle ?? 0.0),
    applyTransform: (t, axis, idx, val) => { t.rotation[idx >= 0 ? idx : 0] += val; }
});

export const SCALE = createTransform3DAudio({
    propKey: 'scale', defaultAxis: 'all', defaultVal: 1.0,
    resolvePacketVal: (isCv, cv, d) => Math.max(0.001, isCv ? cv.read(0) : Number(d.scale ?? 1.0)),
    resolveReadVal: (isCv, cv, d) => Math.max(0.001, isCv ? cv.read(0) : Number(d.scale ?? 1.0)),
    applyTransform: (t, axis, idx, val) => {
        if (axis === 'all' || idx === -1) {
            t.scale[0] *= val; t.scale[1] *= val; t.scale[2] *= val;
        } else {
            t.scale[idx] *= val;
        }
    }
});

export const transform3dAudioDefs = { MOVE, ROTATE, SCALE };
export default transform3dAudioDefs;
