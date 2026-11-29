// src/modules/defs/transform3d.js
// Unified 3D Geometry Transform Modifiers (MOVE, ROTATE, SCALE)
import { UIHelpers } from '../../ui/helpers.js';

function createTransform3DModule(cfg) {
    const {
        type, prefix, propKey, defaultAxis, defaultVal,
        title, manualBadge, axisPrompt, axes, axisGridCols,
        sliderLabel, min, max, step, ticks,
        presets, presetGridCols,
        formatGridVal, formatGridSub, formatDisp
    } = cfg;

    return {
        color: 'purple',
        defaults: () => ({ type, axis: defaultAxis, [propKey]: defaultVal }),
        ports: () => ({
            in: [
                { port: 'cv_in', pin: 4, color: 'bg-yellow-400', label: 'CV' },
                { port: 'obj_in', pin: 5, color: 'bg-purple-500', label: 'OBJ' }
            ],
            out: [
                { port: 'obj_out', pin: 10, color: 'bg-purple-500', label: 'OBJ' }
            ]
        }),
        renderPorts: (m, renderP, ports) => UIHelpers.renderChassisPorts(renderP, ports),
        renderGrid: (m) => {
            const axis = (m.axis || defaultAxis).toUpperCase();
            const val = Number(m[propKey] ?? defaultVal);
            return `
            <div class="flex flex-col items-center justify-center leading-none gap-0.5 pointer-events-none select-none text-purple-400">
                <span data-t3d-axis class="text-[8px] font-bold text-amber-400/90 tracking-tight">${type} ${axis}</span>
                <span data-t3d-val class="text-[13px] font-mono font-extrabold text-purple-300 tracking-tight">${formatGridVal(val)}</span>
                <span data-t3d-sub class="text-[7.5px] font-mono text-cyan-300 font-bold tracking-tight">${formatGridSub(val, false)}</span>
            </div>`;
        },
        renderModal: (m, ctx) => {
            const isCvPatched = Boolean(ctx?.patched?.has('cv_in'));
            const curAxis = m.axis || defaultAxis;
            const val = Number(m[propKey] ?? defaultVal);
            return `
            <div class="flex flex-col gap-2 p-1.5 bg-slate-900 text-slate-200 select-none w-full">
                <div class="flex items-center justify-between border-b border-slate-700/80 pb-1">
                    <span class="text-xs font-mono font-bold text-purple-400">${title}</span>
                    <span id="${prefix}-status-badge" class="text-[8.5px] font-mono font-bold ${isCvPatched ? 'text-amber-300 bg-amber-950 px-1 rounded border border-amber-600/50' : 'text-slate-400'}">
                        ${isCvPatched ? 'CV OVERRIDE' : manualBadge}
                    </span>
                </div>
                <div class="flex flex-col gap-1">
                    <span class="text-[8px] font-mono font-bold text-slate-400">${axisPrompt}</span>
                    <div class="grid ${axisGridCols} gap-1">
                        ${axes.map(a => `<button data-axis="${a.val}" class="${prefix}-axis-btn py-1 rounded text-[9px] font-mono font-bold border transition ${curAxis === a.val ? 'bg-purple-600 text-white border-purple-400 shadow-sm shadow-purple-500/50' : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'}">${a.label}</button>`).join('')}
                    </div>
                </div>
                <div class="flex flex-col gap-1 bg-slate-950/60 p-1.5 rounded border border-slate-800">
                    <div class="flex justify-between items-center text-[9px] font-mono">
                        <span class="text-slate-300 font-bold">${sliderLabel}</span>
                        <span id="${prefix}-val-disp" class="font-bold text-purple-300">${formatDisp(val)}</span>
                    </div>
                    <input type="range" id="${prefix}-slide-val" min="${min}" max="${max}" step="${step}" value="${val}" class="h-1 bg-slate-700 rounded appearance-none cursor-pointer accent-purple-500 ${isCvPatched ? 'opacity-35 pointer-events-none' : ''}">
                    <div class="flex justify-between text-[7px] font-mono text-slate-400">
                        ${ticks.map(t => `<span>${t}</span>`).join('')}
                    </div>
                </div>
                <div class="grid ${presetGridCols} gap-1 text-[8.5px] font-mono">
                    ${presets.map(p => `<button data-preset="${p.val}" class="${prefix}-preset-btn py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition">${p.label}</button>`).join('')}
                </div>
            </div>`;
        },
        bindEvents: (m, ctx, onChange) => {
            const root = ctx?.getDialogElement ? (ctx.getDialogElement() || document) : document;
            const slider = root.querySelector(`#${prefix}-slide-val`);
            const disp = root.querySelector(`#${prefix}-val-disp`);
            const updateDisp = (v) => { if (disp) disp.textContent = formatDisp(v); };

            if (slider) {
                slider.addEventListener('input', (e) => {
                    const v = parseFloat(e.target.value);
                    m[propKey] = v;
                    updateDisp(v);
                    onChange?.();
                });
            }
            root.querySelectorAll(`.${prefix}-axis-btn`).forEach(btn => {
                btn.addEventListener('click', (e) => {
                    m.axis = e.currentTarget.dataset.axis;
                    ctx.reRenderModal?.();
                    onChange?.();
                });
            });
            root.querySelectorAll(`.${prefix}-preset-btn`).forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const v = parseFloat(e.currentTarget.dataset.preset);
                    m[propKey] = v;
                    if (slider) slider.value = v;
                    updateDisp(v);
                    onChange?.();
                });
            });
        },
        updateLive: (cell, data, isPlaying, modal, m) => {
            if (!cell || !data) return;
            const curAxis = (data.axis || m.axis || defaultAxis).toUpperCase();
            const curVal = Number(data[propKey] ?? m[propKey] ?? defaultVal);
            const axisEl = cell.querySelector('[data-t3d-axis]');
            const valEl = cell.querySelector('[data-t3d-val]');
            const subEl = cell.querySelector('[data-t3d-sub]');
            if (axisEl) axisEl.textContent = `${type} ${curAxis}`;
            if (valEl) valEl.innerHTML = formatGridVal(curVal);
            if (subEl) subEl.textContent = formatGridSub(curVal, data.isCvPatched);

            if (modal) {
                const badge = modal.querySelector(`#${prefix}-status-badge`);
                if (badge) {
                    badge.className = data.isCvPatched
                        ? 'text-[8.5px] font-mono font-bold text-amber-300 bg-amber-950 px-1 rounded border border-amber-600/50'
                        : 'text-[8.5px] font-mono text-slate-400';
                    badge.textContent = data.isCvPatched ? 'CV OVERRIDE' : manualBadge;
                }
                if (data.isCvPatched) {
                    const disp = modal.querySelector(`#${prefix}-val-disp`);
                    if (disp) disp.textContent = `${formatDisp(curVal)} [CV]`;
                }
            }
        }
    };
}

export const MOVE = createTransform3DModule({
    type: 'MOVE', prefix: 'move', propKey: 'offset', defaultAxis: 'x', defaultVal: 0.0,
    title: '3D MOVE', manualBadge: 'MANUAL POS', axisPrompt: 'SELECT TRANSLATION AXIS (移動軸)',
    axisGridCols: 'grid-cols-3',
    axes: [
        { val: 'x', label: 'X 軸 (LEFT/RIGHT)' },
        { val: 'y', label: 'Y 軸 (UP/DOWN)' },
        { val: 'z', label: 'Z 軸 (NEAR/FAR)' }
    ],
    sliderLabel: 'POSITION OFFSET', min: -5.0, max: 5.0, step: 0.05,
    ticks: ['-5.0', '-2.5', '0.0', '+2.5', '+5.0'],
    presetGridCols: 'grid-cols-5',
    presets: [
        { val: -2.0, label: '-2.0' }, { val: -1.0, label: '-1.0' }, { val: 0.0, label: '0.0' },
        { val: 1.0, label: '+1.0' }, { val: 2.0, label: '+2.0' }
    ],
    formatGridVal: v => `${v > 0 ? '+' : ''}${v.toFixed(2)}`,
    formatGridSub: () => 'OFFSET',
    formatDisp: v => `${v > 0 ? '+' : ''}${v.toFixed(2)}`
});

export const ROTATE = createTransform3DModule({
    type: 'ROTATE', prefix: 'rotate', propKey: 'angle', defaultAxis: 'x', defaultVal: 0.0,
    title: '3D ROTATE', manualBadge: 'MANUAL (1.0 = 2π)', axisPrompt: 'SELECT ROTATION AXIS (回転軸)',
    axisGridCols: 'grid-cols-3',
    axes: [
        { val: 'x', label: 'X 軸 (PITCH)' },
        { val: 'y', label: 'Y 軸 (YAW)' },
        { val: 'z', label: 'Z 軸 (ROLL)' }
    ],
    sliderLabel: 'MANUAL ANGLE (1.0 = 360°)', min: 0, max: 1, step: 0.005,
    ticks: ['0 (0°)', '0.25 (90°)', '0.5 (180°)', '0.75 (270°)', '1.0 (360°)'],
    presetGridCols: 'grid-cols-4',
    presets: [
        { val: 0.0, label: '0° (0.0)' }, { val: 0.25, label: '90° (0.25)' },
        { val: 0.5, label: '180° (0.5)' }, { val: 0.75, label: '270° (0.75)' }
    ],
    formatGridVal: v => `${v.toFixed(2)}<span class="text-[7.5px] ml-0.5 text-purple-400/80">turn</span>`,
    formatGridSub: (v, isCv) => `${Math.round(v * 360)}°${isCv ? ' (CV)' : ''}`,
    formatDisp: v => `${v.toFixed(2)} turn (${Math.round(v * 360)}°)`
});

export const SCALE = createTransform3DModule({
    type: 'SCALE', prefix: 'scale', propKey: 'scale', defaultAxis: 'all', defaultVal: 1.0,
    title: '3D SCALE', manualBadge: 'MANUAL SCALE', axisPrompt: 'SELECT SCALE AXIS (拡大軸)',
    axisGridCols: 'grid-cols-4',
    axes: [
        { val: 'all', label: 'ALL (均等)' },
        { val: 'x', label: 'X 軸' },
        { val: 'y', label: 'Y 軸' },
        { val: 'z', label: 'Z 軸' }
    ],
    sliderLabel: 'SCALE RATIO', min: 0.0, max: 4.0, step: 0.05,
    ticks: ['0.0x', '1.0x (原寸)', '2.0x', '3.0x', '4.0x'],
    presetGridCols: 'grid-cols-4',
    presets: [
        { val: 0.5, label: '0.5x' }, { val: 1.0, label: '1.0x' },
        { val: 1.5, label: '1.5x' }, { val: 2.0, label: '2.0x' }
    ],
    formatGridVal: v => `${v.toFixed(2)}x`,
    formatGridSub: () => 'RATIO',
    formatDisp: v => `${v.toFixed(2)}x`
});

export const transform3dDefs = { MOVE, ROTATE, SCALE };
export default transform3dDefs;
