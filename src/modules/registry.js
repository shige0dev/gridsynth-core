/**
 * GridSynth Module Registry
 * Aggregates all modular definitions from ./defs/*.
 */

import { vcoDefs } from './defs/vco.js';
import { filterDefs } from './defs/filter.js';
import { ampDefs } from './defs/amp.js';
import { effectsDefs } from './defs/effects.js';
import { adsrDefs, ADSR_CURVES } from './defs/adsr.js';
import { LFO } from './defs/lfo.js';
import { CLK } from './defs/clk.js';
import { SWITCH, SH } from './defs/sh.js';
import { MATH1, MATH2 } from './defs/math.js';
import { ioDefs } from './defs/io.js';
import { scopeDefs } from './defs/scope.js';
import { subDefs } from './defs/sub.js';
import { controllerDefs } from './defs/controllers.js';
import { seqDefs } from './defs/seq.js';
import { chordDefs } from './defs/chord.js';
import { slct4Defs } from './defs/slct4.js';
import { dist4Defs } from './defs/dist4.js';
import { patDefs } from './defs/pat.js';
import { markovDefs } from './defs/markov.js';
import { fmDefs } from './defs/fm.js';
import { rfDefs } from './defs/rf.js';
import { arDefs } from './defs/ar.js';
import { waveDefs } from './defs/wave.js';
import { padDefs } from './defs/pad.js';
import { countDefs } from './defs/count.js';
import { lutDefs } from './defs/lut.js';
import { matrixDefs } from './defs/matrix.js';
import { timelineDefs } from './defs/timeline.js';
import { vmDefs } from './defs/vm.js';
import { valDefs } from './defs/val.js';
import { tiltDefs } from './defs/tilt.js';
import { geoDefs } from './defs/geo.js';
import { pathDefs } from './defs/path.js';
import { particleDefs } from './defs/particle.js';
import { wave3dDefs } from './defs/wave3d.js';
import { transform3dDefs } from './defs/transform3d.js';
import { vertexDefs } from './defs/vertex.js';
import { scatterDefs } from './defs/scatter.js';
import { renderDefs } from './defs/render.js';
import { vfxDefs } from './defs/vfx.js';
import { vmixDefs } from './defs/vmix.js';
import { displayDefs } from './defs/display.js';

export const MODULE_REGISTRY = {
    ...vcoDefs,
    ...filterDefs,
    ...ampDefs,
    ...effectsDefs,
    ...adsrDefs,
    LFO,
    CLK,
    SWITCH,
    MATH1,
    MATH2,
    SH,
    ...ioDefs,
    ...scopeDefs,
    ...subDefs,
    ...controllerDefs,
    ...seqDefs,
    ...chordDefs,
    ...slct4Defs,
    ...dist4Defs,
    ...patDefs,
    ...markovDefs,
    ...fmDefs,
    ...rfDefs,
    ...arDefs,
    ...waveDefs,
    ...padDefs,
    ...countDefs,
    ...lutDefs,
    ...matrixDefs,
    ...timelineDefs,
    ...vmDefs,
    ...valDefs,
    ...tiltDefs,
    ...geoDefs,
    ...pathDefs,
    ...particleDefs,
    ...wave3dDefs,
    ...transform3dDefs,
    ...vertexDefs,
    ...scatterDefs,
    ...renderDefs,
    ...vfxDefs,
    ...vmixDefs,
    ...displayDefs
};

export { ADSR_CURVES };
export default MODULE_REGISTRY;
