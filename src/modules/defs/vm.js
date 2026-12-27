// src/modules/defs/vm.js
// VM - Volca Modular style Triangle-core Dual Oscillator + Ratio FM + Morphing Wavetable
import { UIHelpers } from '../../ui/helpers.js';
import { evalVmWavetable, evalTriWave } from '../../dsp/vm-wavetable.js';

function drawVmWaveform(canvas, m, strokeColor = '#34d399', modPhaseOffset = 0.25, cycles = 1) {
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

    const carFreq = Math.max(10.0, m.freq ?? 220);
    const ratio = m.ratio ?? 2.0;
    const mod = m.mod ?? 0.0;
    const fold = m.fold ?? 0.0;

    c.strokeStyle = strokeColor;
    c.lineWidth = W > 140 ? 2 : 1.5;
    c.beginPath();

    const samples = Math.max(64, Math.min(480, W * cycles));
    let pCar = 0.0;
    for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        let pMod = (t * cycles * ratio + modPhaseOffset) % 1.0;
        if (pMod < 0) pMod += 1.0;
        const modVal = evalTriWave(pMod) - 0.15;

        const yVal = evalVmWavetable(pCar, fold);

        const px = t * W;
        const py = H * 0.5 - yVal * (H * 0.4);
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);

        // Integrate carrier phase with hybrid pitch-scaled + fixed-Hz linear FM (A-taper)
        const instCarFreq = Math.max(0.0, carFreq + (mod * mod) * (0.62 * carFreq + 15.0) * modVal);
        pCar += (cycles * (instCarFreq / carFreq)) / samples;
        pCar -= Math.floor(pCar);
    }
    c.stroke();
}

const VM_SCHEMA = {
    color: 'emerald',
    header: {
        toggle: { key: 'quantize', label: 'QLZ', default: true, color: 'cyan' }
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
                min: 0.0, max: 1.0, step: 0.01, default: 0.0,
                unit: '',
                cvPort: 'fold_cv',
                patchedText: 'CV MOD',
                format: (v) => Number(v).toFixed(2)
            },
            {
                key: 'ratio',
                label: 'RATIO',
                min: -1.585, max: 2.0, step: 0.005, default: 1.0,
                unit: '',
                cvPort: 'ratio_cv',
                patchedText: 'CV MOD',
                getVal: (mod) => Math.log2(Math.max(1 / 3, Math.min(4.0, mod.ratio ?? 2.0))),
                setVal: (mod, v) => { mod.ratio = Math.max(1 / 3, Math.min(4.0, Math.pow(2.0, v))); },
                format: (v) => {
                    const r = Math.pow(2.0, Number(v));
                    return Math.abs(r - 1 / 3) < 0.01 ? '/3' : Math.abs(r - 0.5) < 0.01 ? '/2' : `x${r.toFixed(2)}`;
                }
            },
            {
                key: 'mod',
                label: 'MOD',
                min: 0.0, max: 2.0, step: 0.001, default: 0.0,
                unit: '',
                cvPort: 'mod_cv',
                patchedText: 'CV MOD',
                format: (v) => Number(v).toFixed(3)
            }
        ];
    }
};

export const vmVCO = {
    color: 'emerald',
    defaults: () => ({
        type: 'vmVCO',
        quantize: true,
        freq: 220,
        fold: 0.0,
        ratio: 2.0,
        mod: 0.0
    }),
    ports: () => ({
        in: [
            { port: 'ratio_cv', pin: 2, color: 'bg-yellow-400', label: 'RAT' },
            { port: 'fold_cv', pin: 3, color: 'bg-yellow-400', label: 'FLD' },
            { port: 'mod_cv', pin: 4, color: 'bg-yellow-400', label: 'MOD' },
            { port: 'cv_in', pin: 5, color: 'bg-yellow-400', label: '1V' }
        ],
        out: [
            { port: 'wave_out', pin: 10, color: 'bg-blue-500', label: 'OUT' },
            { port: 'mod_out', pin: 11, color: 'bg-yellow-400', label: 'MOD' }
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
        const topText = `F:${Number(m.fold ?? 0).toFixed(2)} R:${Number(m.ratio ?? 2).toFixed(1)}`;

        return `
            <div class="relative flex items-center justify-center w-full h-full pointer-events-none select-none">
                <div class="relative w-[50px] h-7 flex items-center justify-center">
                    <span id="vm-grid-top-${m.id}" class="absolute bottom-full mb-[2px] left-1/2 -translate-x-1/2 text-[7.5px] font-mono font-bold text-amber-400 truncate tracking-tight text-center max-w-[64px] leading-none pointer-events-none">${topText}</span>
                    <div class="w-full h-full border border-slate-600 bg-slate-950 p-[1px] flex items-center justify-center shadow-inner panel-bar-slot">
                        <canvas id="vm-grid-canvas-${m.id}" class="w-full h-full block bg-slate-950" width="96" height="28"></canvas>
                    </div>
                    <span class="absolute top-full mt-[2px] left-1/2 -translate-x-1/2 text-[7.5px] font-mono font-bold ${isExt ? 'text-amber-300' : 'text-cyan-300'} truncate tracking-tight text-center max-w-[64px] leading-none pointer-events-none">${bottomText}</span>
                </div>
            </div>`;
    },
    bindGridEvents: (cell, m) => {
        const cvs = cell.querySelector(`#vm-grid-canvas-${m.id}`);
        if (cvs) drawVmWaveform(cvs, m._liveState || m, '#34d399');
    },
    updateLive: (cell, data, isPlaying, targetModal, m) => {
        if (!m) return;
        const st = (data && data.freq !== undefined) ? data : (m._liveState || m);
        m._liveState = { freq: st.freq, ratio: st.ratio, mod: st.mod, fold: st.fold };

        const gridCvs = cell?.querySelector(`#vm-grid-canvas-${m.id}`);
        if (gridCvs) {
            const key = `${Math.round(st.freq)}_${st.fold.toFixed(2)}_${st.ratio.toFixed(2)}_${st.mod.toFixed(2)}`;
            if (gridCvs._lastKey !== key) {
                gridCvs._lastKey = key;
                drawVmWaveform(gridCvs, st, '#34d399', 0.0, 1);
                const topEl = cell.querySelector(`#vm-grid-top-${m.id}`);
                if (topEl) topEl.textContent = `F:${Number(st.fold ?? 0).toFixed(2)} R:${Number(st.ratio ?? 2).toFixed(1)}`;
            }
        }
        if (targetModal) {
            const modalCvs = targetModal.querySelector(`#vm-modal-canvas-${m.id}`) || document.getElementById(`vm-modal-canvas-${m.id}`);
            if (modalCvs) modalCvs._needsRedraw = true;
        }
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
        let modPhaseOffset = 0.0;
        let lastTime = performance.now();

        const getDrawState = () => m._liveState || m;
        const redraw = () => {
            const st = getDrawState();
            if (modalCvs) drawVmWaveform(modalCvs, st, '#34d399', modPhaseOffset, 3);
            const gridCvs = document.getElementById(`vm-grid-canvas-${m.id}`);
            if (gridCvs) drawVmWaveform(gridCvs, st, '#34d399', 0.0, 1);
        };
        redraw();

        if (modalCvs) {
            const tick = (now) => {
                if (!modalCvs.isConnected) return;
                const dt = Math.min(0.1, Math.max(0, (now - lastTime) * 0.001));
                lastTime = now;

                const st = getDrawState();
                const ratio = st.ratio ?? 2.0;
                const mod = st.mod ?? 0.0;
                const frac = ratio - Math.round(ratio);
                const animating = mod > 0.001 && Math.abs(frac) > 1e-4;
                if (animating) {
                    const beatHz = Math.max(-2.5, Math.min(2.5, frac * 40.0));
                    modPhaseOffset = (modPhaseOffset + beatHz * dt) % 1.0;
                }
                if (animating || modalCvs._needsRedraw) {
                    modalCvs._needsRedraw = false;
                    drawVmWaveform(modalCvs, st, '#34d399', modPhaseOffset, 3);
                }
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        }

        UIHelpers.bindSchemaEvents(m, ctx, VM_SCHEMA, () => {
            redraw();
            cb();
        });
    }
};

export const vmDefs = { vmVCO };
