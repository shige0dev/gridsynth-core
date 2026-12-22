/**
 * GridSynth Audio Registry
 * Aggregates all audio module definitions from ./defs/*.js.
 */

import { vcoAudioDefs } from './defs/vco.js';
import { filterAudioDefs } from './defs/filter.js';
import { ampAudioDefs } from './defs/amp.js';
import { effectsAudioDefs } from './defs/effects.js';
import { adsrAudioDefs } from './defs/adsr.js';
import { LFO } from './defs/lfo.js';
import { CLK } from './defs/clk.js';
import { SWITCH, SH } from './defs/sh.js';
import { MATH1, MATH2 } from './defs/math.js';
import { ioAudioDefs } from './defs/io.js';
import { scopeAudioDefs } from './defs/scope.js';
import { subAudioDefs } from './defs/sub.js';
import { controllerAudioDefs } from './defs/controllers.js';
import { seqAudioDefs } from './defs/seq.js';
import { chordAudioDefs } from './defs/chord.js';
import { slct4AudioDefs } from './defs/slct4.js';
import { dist4AudioDefs } from './defs/dist4.js';
import { patAudioDefs } from './defs/pat.js';
import { markovAudioDefs } from './defs/markov.js';
import { fmAudioDefs } from './defs/fm.js';
import { rfAudioDefs } from './defs/rf.js';
import { arAudioDefs } from './defs/ar.js';
import { waveAudioDefs } from './defs/wave.js';
import { padAudioDefs } from './defs/pad.js';
import { countAudioDefs } from './defs/count.js';
import { lutAudioDefs } from './defs/lut.js';
import { matrixAudioDefs } from './defs/matrix.js';
import { timelineAudioDefs } from './defs/timeline.js';
import { vmAudioDefs } from './defs/vm.js';
import { valAudioDefs } from './defs/val.js';
import { tiltAudioDefs } from './defs/tilt.js';
import { geoAudioDefs } from './defs/geo.js';
import { pathAudioDefs } from './defs/path.js';
import { particleAudioDefs } from './defs/particle.js';
import { wave3dAudioDefs } from './defs/wave3d.js';
import { transform3dAudioDefs } from './defs/transform3d.js';
import { vertexAudioDefs } from './defs/vertex.js';
import { scatterAudioDefs } from './defs/scatter.js';
import { renderAudioDefs } from './defs/render.js';
import { vfxAudioDefs } from './defs/vfx.js';
import { vmixAudioDefs } from './defs/vmix.js';
import { displayAudioDefs } from './defs/display.js';

export const AUDIO_REGISTRY = {
    ...vcoAudioDefs,
    ...filterAudioDefs,
    ...ampAudioDefs,
    ...effectsAudioDefs,
    ...adsrAudioDefs,
    LFO,
    CLK,
    SWITCH,
    MATH1,
    MATH2,
    SH,
    ...ioAudioDefs,
    ...scopeAudioDefs,
    ...subAudioDefs,
    ...controllerAudioDefs,
    ...seqAudioDefs,
    ...chordAudioDefs,
    ...slct4AudioDefs,
    ...dist4AudioDefs,
    ...patAudioDefs,
    ...markovAudioDefs,
    ...fmAudioDefs,
    ...rfAudioDefs,
    ...arAudioDefs,
    ...waveAudioDefs,
    ...padAudioDefs,
    ...countAudioDefs,
    ...lutAudioDefs,
    ...matrixAudioDefs,
    ...timelineAudioDefs,
    ...vmAudioDefs,
    ...valAudioDefs,
    ...tiltAudioDefs,
    ...geoAudioDefs,
    ...pathAudioDefs,
    ...particleAudioDefs,
    ...wave3dAudioDefs,
    ...transform3dAudioDefs,
    ...vertexAudioDefs,
    ...scatterAudioDefs,
    ...renderAudioDefs,
    ...vfxAudioDefs,
    ...vmixAudioDefs,
    ...displayAudioDefs
};

export default AUDIO_REGISTRY;
