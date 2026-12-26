// src/modules/defs/vmenv.js
import { UIHelpers } from '../../ui/helpers.js';

const calcRfTimes = (p1, p2) => {
    const n1 = Math.max(0, Math.min(1, p1));
    const pk = Math.max(-1, Math.min(1, p2));
    const scale = Math.pow(20.0, n1);
    const riseSec = (pk >= 0 ? (0.0006 + 0.0494 * pk) : 0.0006) * scale;
    const fallSec = (pk <= 0 ? (0.0006 + 0.0494 * (-pk)) : 0.0006) * scale;
    return { riseSec, fallSec, totalSec: riseSec + fallSec };
};

const formatP1 = (v, mode, m) => {
    const n = Math.max(0, Math.min(1, v));
    if (mode === 'rf') {
        const { totalSec } = calcRfTimes(n, m?.p2 ?? 0);
        return UIHelpers.formatTime(totalSec);
    }
    return UIHelpers.formatTime(0.005 * Math.pow(400.0, n));
};

const formatP2 = (v, mode) => {
    if (mode === 'rf') {
        const pk = Math.max(-1, Math.min(1, v));
        return (pk > 0 ? '+' : '') + pk.toFixed(2);
    }
    const n = Math.max(0, Math.min(1, v));
    return UIHelpers.formatTime(0.005 * Math.pow(600.0, n));
};

function renderVmEnvSvg(m, mode) {
    const padX = 8, padY = 6, W = 160 - padX * 2, H = 40 - padY * 2;
    const yBot = padY + H;
    const yPeak = padY;
    const isExp = m.curve !== 'lin';
    const p1 = Math.max(0, Math.min(1, m.p1 ?? (mode === 'ar' ? 0.38 : 0.40)));
    const p2Raw = m.p2 ?? (mode === 'ar' ? 0.57 : 0.0);
    const p2 = mode === 'ar' ? Math.max(0, Math.min(1, p2Raw)) : Math.max(-1, Math.min(1, p2Raw));
    const expNorm = 1.0 / (1.0 - Math.exp(-4.6));
    const N = 12;
    const pts = [[padX, yBot]];

    if (mode === 'ar') {
        const wHold = W * 0.15;
        const maxW = W - wHold;
        const wA = ((0.08 + 0.92 * p1) / 2.0) * maxW;
        const wR = ((0.08 + 0.92 * p2) / 2.0) * maxW;
        for (let i = 1; i <= N; i++) {
            const t = i / N;
            const v = isExp ? (1.0 - Math.exp(-4.6 * t)) * expNorm : t;
            pts.push([padX + t * wA, yBot - v * H]);
        }
        const xHoldEnd = padX + wA + wHold;
        pts.push([xHoldEnd, yPeak]);
        for (let i = 1; i <= N; i++) {
            const t = i / N;
            const v = isExp ? (Math.exp(-4.6 * t) - Math.exp(-4.6)) * expNorm : (1.0 - t);
            pts.push([xHoldEnd + t * wR, yBot - v * H]);
        }
        const xEnd = xHoldEnd + wR;
        const pathD = 'M ' + pts.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ');
        const fillD = pathD + ` L ${xEnd.toFixed(1)} ${yBot} L ${padX} ${yBot} Z`;
        return `
            <svg viewBox="0 0 160 40" class="w-full h-10 select-none">
                <line x1="${padX}" y1="${yBot}" x2="${padX + W}" y2="${yBot}" stroke="#334155" stroke-width="1"/>
                <path d="${fillD}" fill="rgba(56,189,248,0.22)" />
                <path d="${pathD}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>`;
    }

    const { riseSec, fallSec, totalSec } = calcRfTimes(p1, p2);
    const peak = riseSec / totalSec;
    const maxPossible = 0.0506 * 20.0;
    const totalW = Math.max(8, W * Math.pow(totalSec / maxPossible, 0.38));
    const wRise = totalW * peak;
    const wFall = totalW - wRise;
    for (let i = 1; i <= N; i++) {
        const t = i / N;
        const v = isExp ? (1.0 - Math.exp(-4.6 * t)) * expNorm : t;
        pts.push([padX + t * wRise, yBot - v * H]);
    }
    const xPeak = padX + wRise;
    for (let i = 1; i <= N; i++) {
        const t = i / N;
        const v = isExp ? (Math.exp(-4.6 * t) - Math.exp(-4.6)) * expNorm : (1.0 - t);
        pts.push([xPeak + t * wFall, yBot - v * H]);
    }
    const xEnd = padX + totalW;
    const pathD = 'M ' + pts.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ');
    const fillD = pathD + ` L ${xEnd.toFixed(1)} ${yBot} L ${padX} ${yBot} Z`;
    return `
        <svg viewBox="0 0 160 40" class="w-full h-10 select-none">
            <line x1="${padX}" y1="${yBot}" x2="${padX + W}" y2="${yBot}" stroke="#334155" stroke-width="1"/>
            <path d="${fillD}" fill="rgba(56,189,248,0.22)" />
            <path d="${pathD}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="${xPeak.toFixed(1)}" cy="${yPeak.toFixed(1)}" r="2" fill="#bae6fd" stroke="#0369a1" stroke-width="0.75"/>
        </svg>`;
}

function createVmEnvDef({ type, mode, defaultCurve, defaultP1, defaultP2, p1Port, p2Port, p1Label, p2Label, hasGateOut }) {
    const idPrefix = type.toLowerCase();
    return {
        color: 'sky',
        defaults: () => ({
            type,
            curve: defaultCurve,
            p1: defaultP1,
            p2: defaultP2
        }),
        ports: () => ({
            in: [
                { port: p1Port, pin: 2, color: 'bg-yellow-400' },
                { port: p2Port, pin: 3, color: 'bg-yellow-400' },
                { port: 'gate_in', pin: 4, color: 'bg-red-500' }
            ],
            out: hasGateOut
                ? [
                    { port: 'gate_out', pin: 10, color: 'bg-red-500' },
                    { port: 'cv_out', pin: 11, color: 'bg-yellow-400' }
                ]
                : [
                    { port: 'cv_out', pin: 11, color: 'bg-yellow-400' }
                ]
        }),
        renderPorts: (m, renderP, ports) => UIHelpers.renderChassisPorts(renderP, ports),
        renderGrid: (m) => {
            const curveLabel = (m.curve || defaultCurve) === 'lin' ? 'LIN' : 'EXP';
            const p1Pct = Math.max(5, Math.min(100, Math.round((m.p1 ?? defaultP1) * 100)));
            const p2Val = m.p2 ?? defaultP2;
            const p2Pct = mode === 'rf'
                ? Math.max(5, Math.min(100, Math.round((p2Val + 1.0) * 50)))
                : Math.max(5, Math.min(100, Math.round(p2Val * 100)));
            return `
                <div class="relative flex items-center justify-center w-full h-full pointer-events-none select-none">
                    <div class="relative w-[50px] h-7 flex items-center justify-center">
                        <span class="absolute bottom-full mb-[2px] left-1/2 -translate-x-1/2 text-[7.5px] font-mono font-bold text-amber-400 truncate tracking-tight text-center max-w-[64px] leading-none">${curveLabel}</span>
                        ${UIHelpers.renderPanelBars([
                            { pct: p1Pct, innerCls: `${idPrefix}-bar-0`, attrs: `data-${idPrefix}-bar="0"`, width: 'w-2.5' },
                            { pct: p2Pct, innerCls: `${idPrefix}-bar-1`, attrs: `data-${idPrefix}-bar="1"`, width: 'w-2.5' }
                        ], { gapCls: 'gap-2', theme: 'cv' })}
                    </div>
                </div>`;
        },
        renderModal: (m, ctx) => {
            const curve = (m.curve || defaultCurve) === 'lin' ? 'lin' : 'exp';
            const isP1Patched = UIHelpers.hasAnyPort(ctx, [p1Port, 'p1_cv']);
            const isP2Patched = UIHelpers.hasAnyPort(ctx, [p2Port, 'p2_cv']);
            const p1Disp = isP1Patched ? 'EXT' : formatP1(m.p1 ?? defaultP1, mode, m);
            const p2Disp = isP2Patched ? 'EXT' : formatP2(m.p2 ?? defaultP2, mode);
            const p2Min = mode === 'rf' ? -1.0 : 0.0;
            const p2Unit = mode === 'rf' ? 'peak' : 'norm';

            return `
                <div class="space-y-3">
                    <div class="grid grid-cols-2 gap-1 bg-slate-950/60 p-1 rounded border border-slate-800">
                        <button type="button" data-${idPrefix}-curve="exp" class="py-1 rounded text-[10px] font-bold transition ${curve === 'exp' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-slate-200'}">EXP</button>
                        <button type="button" data-${idPrefix}-curve="lin" class="py-1 rounded text-[10px] font-bold transition ${curve === 'lin' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-slate-200'}">LIN</button>
                    </div>
                    <div id="${idPrefix}-svg-wrap" class="p-1.5 bg-slate-950/80 rounded-xl border border-slate-800/80 flex flex-col items-center justify-center shadow-inner">
                        ${renderVmEnvSvg(m, mode)}
                    </div>
                    <div class="flex items-center justify-between px-1">
                        <button type="button" id="${idPrefix}-trig-btn" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[9px] font-bold text-cyan-300">TRIG</button>
                        <span id="${idPrefix}-modal-live-val" class="text-[10px] font-mono font-bold text-sky-400">0.00 V</span>
                    </div>
                    <div class="flex justify-center gap-4 py-1">
                        ${UIHelpers.createVSliderHTML(`${idPrefix}-slider-p1`, p1Label, 0.0, 1.0, 0.01, m.p1 ?? defaultP1, 'norm', 'sky', isP1Patched, p1Disp, 2)}
                        ${UIHelpers.createVSliderHTML(`${idPrefix}-slider-p2`, p2Label, p2Min, 1.0, 0.01, m.p2 ?? defaultP2, p2Unit, 'sky', isP2Patched, p2Disp, 2)}
                    </div>
                </div>
            `;
        },
        bindEvents: (m, ctx, cb) => {
            const svgWrap = document.getElementById(`${idPrefix}-svg-wrap`);
            const refreshCurve = () => {
                if (svgWrap) svgWrap.innerHTML = renderVmEnvSvg(m, mode);
            };

            document.querySelectorAll(`[data-${idPrefix}-curve]`).forEach(btn => {
                btn.addEventListener('click', () => {
                    m.curve = btn.dataset[`${idPrefix}Curve`] === 'lin' ? 'lin' : 'exp';
                    ctx.reRenderModal?.();
                    ctx.reRenderCell?.();
                    cb();
                });
            });

            document.getElementById(`${idPrefix}-trig-btn`)?.addEventListener('click', () => {
                const inst = ctx?.synth?.modules?.[`${ctx.pageId ?? '0'}/${m.id}`] || ctx?.synth?.modules?.[m.id];
                inst?.trigger?.();
            });

            const p2Min = mode === 'rf' ? -1.0 : 0.0;
            UIHelpers.bindSlider(`${idPrefix}-slider-p1`, v => formatP1(v, mode, m), v => {
                m.p1 = v;
                refreshCurve();
                cb();
            }, 2, 0.0, 1.0);

            UIHelpers.bindSlider(`${idPrefix}-slider-p2`, v => formatP2(v, mode), v => {
                m.p2 = v;
                if (mode === 'rf') {
                    const p1ValEl = document.getElementById(`${idPrefix}-slider-p1-val`);
                    if (p1ValEl) p1ValEl.textContent = formatP1(m.p1 ?? defaultP1, mode, m);
                }
                refreshCurve();
                cb();
            }, 2, p2Min, 1.0);
        },
        updateLive: (cell, data, isPlaying, targetModal) => {
            const val = data?.values?.[0] ?? 0;
            const stage = data?.stage ?? -1;
            if (cell) {
                cell.querySelectorAll(`[data-${idPrefix}-bar]`).forEach((bar, i) => {
                    const isActive = stage === i;
                    bar.classList.toggle('!bg-white', isActive);
                    bar.classList.toggle('shadow-[0_0_6px_rgba(255,255,255,0.9)]', isActive);
                });
            }
            if (targetModal) {
                const modalVal = targetModal.querySelector(`#${idPrefix}-modal-live-val`);
                if (modalVal) modalVal.textContent = `${val.toFixed(2)} V`;
            }
        }
    };
}

export const vmAR = createVmEnvDef({
    type: 'vmAR',
    mode: 'ar',
    defaultCurve: 'exp',
    defaultP1: 0.38,
    defaultP2: 0.57,
    p1Port: 'attack_in',
    p2Port: 'release_in',
    p1Label: 'ATTACK',
    p2Label: 'RELEASE',
    hasGateOut: false
});

export const vmRF = createVmEnvDef({
    type: 'vmRF',
    mode: 'rf',
    defaultCurve: 'lin',
    defaultP1: 0.40,
    defaultP2: 0.0,
    p1Port: 'time_cv',
    p2Port: 'peak_cv',
    p1Label: 'TIME',
    p2Label: 'PEAK',
    hasGateOut: true
});

export const vmenvDefs = { vmAR, vmRF };
