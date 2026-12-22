// src/modules/defs/vm.js
// VM - Volca Modular style Triangle-core Dual Oscillator + Ratio FM + Wavefolder
import { UIHelpers } from '../../ui/helpers.js';

function evalTriWave(p) {
    if (p < 0.25) return 4.0 * p;
    if (p < 0.75) return 2.0 - 4.0 * p;
    return 4.0 * p - 4.0;
}

function cubicFoldStage(v, t) {
    if (t <= 0.0) return v;
    const a = 1.0 + 2.0 * t;
    const b = 4.0 * t;
    let y = a * v - b * (v * v * v);
    if (t > 0.1 && t < 1.0) {
        const xp = Math.sqrt(a / (3.0 * b));
        if (xp < 1.0) {
            const peak = (2.0 / 3.0) * a * xp;
            if (peak > 0.001 && peak < 1.0) y /= peak;
        }
    }
    return y;
}

function evalVmWaveFold(x, foldGain, bias, isSoft) {
    const k = Math.max(0.0, foldGain - 1.0);
    let y = Math.max(-1.0, Math.min(1.0, x + bias * 0.5));

    const t1 = Math.min(1.0, k / 2.0);
    const t2 = Math.min(1.0, Math.max(0.0, (k - 1.5) / 2.5));
    const t3 = Math.min(1.0, Math.max(0.0, (k - 3.5) / 3.5));

    y = cubicFoldStage(y, t1);
    if (t2 > 0.0) y = cubicFoldStage(Math.max(-1.0, Math.min(1.0, y)), t2);
    if (t3 > 0.0) y = cubicFoldStage(Math.max(-1.0, Math.min(1.0, y)), t3);

    if (!isSoft && k > 0.0) {
        y = Math.max(-1.0, Math.min(1.0, y * 1.15));
    }
    return Math.max(-1.0, Math.min(1.0, y));
}

function drawVmWaveform(canvas, m, strokeColor = '#34d399') {
    if (!canvas) return;
    const c = canvas.getContext('2d');
    if (!c) return;
    const W = canvas.width;
    const H = canvas.height;
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#020617';
    c.fillRect(0, 0, W, H);

    // Center zero line
    c.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, H * 0.5);
    c.lineTo(W, H * 0.5);
    c.stroke();

    const ratio = m.ratio ?? 2.0;
    const mod = m.mod ?? 0.0;
    const fold = m.fold ?? 1.0;
    const bias = m.bias ?? 0.0;
    const isSoft = (m.curve || 'soft') !== 'hard';

    c.strokeStyle = strokeColor;
    c.lineWidth = W > 140 ? 2 : 1.5;
    c.beginPath();

    const samples = Math.max(64, Math.min(240, W));
    let pCar = 0.0;
    for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const pMod = (t * ratio) % 1.0;
        const modVal = evalTriWave(pMod);

        const x = evalTriWave(pCar);
        const yVal = evalVmWaveFold(x, fold, bias, isSoft);

        const px = t * W;
        const py = H * 0.5 - yVal * (H * 0.4);
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);

        // Integrate carrier phase with Linear FM frequency modulation
        pCar += (1.0 + mod * 1.5 * modVal) / samples;
        pCar -= Math.floor(pCar);
    }
    c.stroke();
}

const VM_SCHEMA = {
    color: 'emerald',
    header: {
        toggle: { key: 'quantize', label: 'QLZ', default: true, color: 'cyan' },
        groups: [
            {
                key: 'curve',
                options: [
                    { val: 'soft', label: 'SOFT' },
                    { val: 'hard', label: 'HARD' }
                ]
            }
        ]
    },
    sliders: (m) => {
        const isQ = m.quantize !== false;
        return [
            isQ ? {
                key: 'freq',
                label: 'PITCH',
                min: 24, max: 84, step: 1, default: 57,
                unit: 'note',
                cvPort: 'cv_in',
                patchedText: '1V/OCT',
                getVal: (mod) => UIHelpers.freqToMidi(mod.freq ?? 220),
                setVal: (mod, v) => { mod.freq = UIHelpers.midiToFreq(Math.round(v)); },
                format: (v) => UIHelpers.midiToNoteName(v)
            } : {
                key: 'freq',
                label: 'FREQ',
                min: 40, max: 2000, step: 5, default: 220,
                unit: 'hz',
                cvPort: 'cv_in',
                patchedText: '1V/OCT',
                format: (v) => `${Math.round(v)}hz`
            },
            {
                key: 'fold',
                label: 'FOLD',
                min: 1.0, max: 8.0, step: 0.05, default: 1.0,
                unit: 'x',
                cvPort: 'fold_cv',
                patchedText: 'CV MOD',
                format: (v) => Number(v).toFixed(2)
            },
            {
                key: 'ratio',
                label: 'RATIO',
                min: 0.25, max: 8.0, step: 0.25, default: 2.0,
                unit: 'x',
                format: (v) => Number(v).toFixed(2)
            },
            {
                key: 'mod',
                label: 'MOD',
                min: 0.0, max: 2.0, step: 0.02, default: 0.0,
                unit: 'fm',
                cvPort: 'mod_cv',
                patchedText: 'CV MOD',
                format: (v) => Number(v).toFixed(2)
            },
            {
                key: 'bias',
                label: 'BIAS',
                min: -0.8, max: 0.8, step: 0.02, default: 0.0,
                unit: 'sym',
                format: (v) => (v >= 0 ? `+${Number(v).toFixed(2)}` : Number(v).toFixed(2))
            }
        ];
    }
};

export const VM = {
    color: 'emerald',
    defaults: () => ({
        type: 'VM',
        quantize: true,
        freq: 220,
        fold: 1.0,
        ratio: 2.0,
        mod: 0.0,
        bias: 0.0,
        curve: 'soft'
    }),
    ports: () => ({
        in: [
            { port: 'fold_cv', pin: 3, color: 'bg-yellow-400', label: 'FLD' },
            { port: 'mod_cv', pin: 4, color: 'bg-yellow-400', label: 'MOD' },
            { port: 'cv_in', pin: 5, color: 'bg-yellow-400', label: '1V' }
        ],
        out: [
            { port: 'wave_out', pin: 11, color: 'bg-blue-500', label: 'OUT' },
            { port: 'mod_out', pin: 12, color: 'bg-yellow-400', label: 'MOD' }
        ]
    }),
    renderPorts: (m, renderP, ports) => UIHelpers.renderChassisPorts(renderP, ports),
    renderGrid: (m, ctx) => {
        const isExt = Boolean(ctx?.patched?.has('cv_in'));
        const isQ = m.quantize !== false;
        const f = m.freq || 220;
        const bottomText = isExt
            ? 'EXT'
            : (isQ ? UIHelpers.midiToNoteName(UIHelpers.freqToMidi(f)) : `${Math.round(f)}hz`);
        const topText = `F:${Number(m.fold ?? 1).toFixed(1)} R:${Number(m.ratio ?? 2).toFixed(1)}`;

        return `
            <div class="relative flex items-center justify-center w-full h-full pointer-events-none select-none">
                <div class="relative w-[50px] h-7 flex items-center justify-center">
                    <span class="absolute bottom-full mb-[2px] left-1/2 -translate-x-1/2 text-[7.5px] font-mono font-bold text-amber-400 truncate tracking-tight text-center max-w-[64px] leading-none pointer-events-none">${topText}</span>
                    <div class="w-full h-full border border-slate-600 bg-slate-950 p-[1px] flex items-center justify-center shadow-inner panel-bar-slot">
                        <canvas id="vm-grid-canvas-${m.id}" class="w-full h-full block bg-slate-950" width="96" height="28"></canvas>
                    </div>
                    <span class="absolute top-full mt-[2px] left-1/2 -translate-x-1/2 text-[7.5px] font-mono font-bold ${isExt ? 'text-amber-300' : 'text-cyan-300'} truncate tracking-tight text-center max-w-[64px] leading-none pointer-events-none">${bottomText}</span>
                </div>
            </div>`;
    },
    bindGridEvents: (cell, m) => {
        const cvs = cell.querySelector(`#vm-grid-canvas-${m.id}`);
        if (cvs) drawVmWaveform(cvs, m, '#34d399');
    },
    renderModal: (m, ctx) => {
        const uid = ctx?.id || m?.id || 'vm';
        return `
            <div class="space-y-2">
                <div class="w-full h-14 bg-slate-950 border border-slate-800 rounded p-1">
                    <canvas id="vm-modal-canvas-${uid}" class="w-full h-full block" width="220" height="48"></canvas>
                </div>
                ${UIHelpers.renderSchemaModal(m, ctx, VM_SCHEMA)}
            </div>`;
    },
    bindEvents: (m, ctx, cb) => {
        const uid = ctx?.id || m?.id || 'vm';
        const modalCvs = document.getElementById(`vm-modal-canvas-${uid}`);
        const redraw = () => {
            if (modalCvs) drawVmWaveform(modalCvs, m, '#34d399');
            const gridCvs = document.getElementById(`vm-grid-canvas-${m.id}`);
            if (gridCvs) drawVmWaveform(gridCvs, m, '#34d399');
        };
        redraw();
        UIHelpers.bindSchemaEvents(m, ctx, VM_SCHEMA, () => {
            redraw();
            cb();
        });
    }
};

export const vmDefs = { VM };
