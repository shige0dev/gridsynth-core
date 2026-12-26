// src/modules/defs/vmenv.js
import { UIHelpers } from '../../ui/helpers.js';

const formatP1 = (v, mode) => {
    const n = Math.max(0, Math.min(1, v));
    if (mode === 'rf') {
        const sec = n <= 0 ? 0 : 2.0 * Math.pow(n, 2.5);
        return UIHelpers.formatTime(sec);
    }
    return UIHelpers.formatTime(0.005 * Math.pow(400.0, n));
};

const formatP2 = (v, mode) => {
    const n = Math.max(0, Math.min(1, v));
    if (mode === 'rf') {
        return `${Math.round(Math.max(0.01, Math.min(0.99, n)) * 100)}%`;
    }
    return UIHelpers.formatTime(0.005 * Math.pow(600.0, n));
};

export const vmENV = {
    color: 'sky',
    defaults: () => ({
        type: 'vmENV',
        mode: 'ar',   // 'ar' | 'rf'
        curve: 'exp', // 'exp' | 'lin'
        p1: 0.38,     // 0..1 (AR: Attack, RF: Time)
        p2: 0.57      // 0..1 (AR: Release, RF: Peak)
    }),
    ports: () => ({
        in: [
            { port: 'p1_cv', pin: 1, color: 'bg-yellow-400' },
            { port: 'p2_cv', pin: 2, color: 'bg-yellow-400' },
            { port: 'gate_in', pin: 4, color: 'bg-red-500' }
        ],
        out: [
            { port: 'gate_out', pin: 10, color: 'bg-red-500' },
            { port: 'cv_out', pin: 11, color: 'bg-yellow-400' }
        ]
    }),
    renderSvgCurve: (m) => {
        const padX = 8, padY = 6, W = 160 - padX * 2, H = 40 - padY * 2;
        const yBot = padY + H;
        const yPeak = padY;
        const mode = m.mode === 'rf' ? 'rf' : 'ar';
        const isExp = m.curve !== 'lin';
        const p1 = Math.max(0, Math.min(1, m.p1 ?? 0.38));
        const p2 = Math.max(0, Math.min(1, m.p2 ?? 0.57));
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

        const peak = Math.max(0.01, Math.min(0.99, p2));
        const totalW = Math.max(12, W * (0.12 + 0.88 * Math.pow(p1, 1.2)));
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
    },
    renderGrid: (m) => {
        const modeLabel = (m.mode === 'rf' ? 'RF' : 'AR') + ' ' + (m.curve === 'lin' ? 'LIN' : 'EXP');
        const p1Pct = Math.max(5, Math.min(100, Math.round((m.p1 ?? 0.38) * 100)));
        const p2Pct = Math.max(5, Math.min(100, Math.round((m.p2 ?? 0.57) * 100)));
        return `
            <div class="relative flex items-center justify-center w-full h-full pointer-events-none select-none">
                <div class="relative w-[50px] h-7 flex items-center justify-center">
                    <span class="absolute bottom-full mb-[2px] left-1/2 -translate-x-1/2 text-[7.5px] font-mono font-bold text-amber-400 truncate tracking-tight text-center max-w-[64px] leading-none">${modeLabel}</span>
                    ${UIHelpers.renderPanelBars([
                        { pct: p1Pct, innerCls: 'vmenv-bar-0', attrs: 'data-vmenv-bar="0"', width: 'w-2.5' },
                        { pct: p2Pct, innerCls: 'vmenv-bar-1', attrs: 'data-vmenv-bar="1"', width: 'w-2.5' }
                    ], { gapCls: 'gap-2', theme: 'cv' })}
                </div>
            </div>`;
    },
    renderModal: (m, ctx) => {
        const mode = m.mode === 'rf' ? 'rf' : 'ar';
        const curve = m.curve === 'lin' ? 'lin' : 'exp';
        const isP1Patched = UIHelpers.hasAnyPort(ctx, ['p1_cv', 'attack_in', 'time_cv']);
        const isP2Patched = UIHelpers.hasAnyPort(ctx, ['p2_cv', 'release_in', 'peak_cv']);
        const p1Label = mode === 'rf' ? 'TIME' : 'ATTACK';
        const p2Label = mode === 'rf' ? 'PEAK' : 'RELEASE';
        const p1Disp = isP1Patched ? 'EXT' : formatP1(m.p1 ?? 0.38, mode);
        const p2Disp = isP2Patched ? 'EXT' : formatP2(m.p2 ?? 0.57, mode);

        return `
            <div class="space-y-3">
                <div class="grid grid-cols-2 gap-1.5">
                    <div class="grid grid-cols-2 gap-1 bg-slate-950/60 p-1 rounded border border-slate-800">
                        <button type="button" data-vmenv-mode="ar" class="py-1 rounded text-[10px] font-bold transition ${mode === 'ar' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'}">AR</button>
                        <button type="button" data-vmenv-mode="rf" class="py-1 rounded text-[10px] font-bold transition ${mode === 'rf' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'}">RF</button>
                    </div>
                    <div class="grid grid-cols-2 gap-1 bg-slate-950/60 p-1 rounded border border-slate-800">
                        <button type="button" data-vmenv-curve="exp" class="py-1 rounded text-[10px] font-bold transition ${curve === 'exp' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-slate-200'}">EXP</button>
                        <button type="button" data-vmenv-curve="lin" class="py-1 rounded text-[10px] font-bold transition ${curve === 'lin' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-slate-200'}">LIN</button>
                    </div>
                </div>
                <div id="vmenv-svg-wrap" class="p-1.5 bg-slate-950/80 rounded-xl border border-slate-800/80 flex flex-col items-center justify-center shadow-inner">
                    ${vmENV.renderSvgCurve(m)}
                </div>
                <div class="flex items-center justify-between px-1">
                    <button type="button" id="vmenv-trig-btn" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[9px] font-bold text-cyan-300">TRIG</button>
                    <span id="vmenv-modal-live-val" class="text-[10px] font-mono font-bold text-sky-400">0.00 V</span>
                </div>
                <div class="flex justify-center gap-4 py-1">
                    ${UIHelpers.createVSliderHTML('vmenv-slider-p1', p1Label, 0.0, 1.0, 0.01, m.p1 ?? 0.38, 'norm', 'sky', isP1Patched, p1Disp, 2)}
                    ${UIHelpers.createVSliderHTML('vmenv-slider-p2', p2Label, 0.0, 1.0, 0.01, m.p2 ?? 0.57, 'norm', 'sky', isP2Patched, p2Disp, 2)}
                </div>
            </div>
        `;
    },
    bindEvents: (m, ctx, cb) => {
        const mode = m.mode === 'rf' ? 'rf' : 'ar';
        const svgWrap = document.getElementById('vmenv-svg-wrap');
        const refreshCurve = () => {
            if (svgWrap) svgWrap.innerHTML = vmENV.renderSvgCurve(m);
        };

        document.querySelectorAll('[data-vmenv-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                m.mode = btn.dataset.vmenvMode === 'rf' ? 'rf' : 'ar';
                ctx.reRenderModal?.();
                ctx.reRenderCell?.();
                cb();
            });
        });

        document.querySelectorAll('[data-vmenv-curve]').forEach(btn => {
            btn.addEventListener('click', () => {
                m.curve = btn.dataset.vmenvCurve === 'lin' ? 'lin' : 'exp';
                ctx.reRenderModal?.();
                ctx.reRenderCell?.();
                cb();
            });
        });

        document.getElementById('vmenv-trig-btn')?.addEventListener('click', () => {
            const inst = ctx?.synth?.modules?.[`${ctx.pageId ?? '0'}/${m.id}`] || ctx?.synth?.modules?.[m.id];
            inst?.trigger?.();
        });

        UIHelpers.bindSlider('vmenv-slider-p1', v => formatP1(v, mode), v => {
            m.p1 = v;
            refreshCurve();
            cb();
        }, 2, 0.0, 1.0);

        UIHelpers.bindSlider('vmenv-slider-p2', v => formatP2(v, mode), v => {
            m.p2 = v;
            refreshCurve();
            cb();
        }, 2, 0.0, 1.0);
    },
    updateLive: (cell, data, isPlaying, targetModal) => {
        const val = data?.values?.[0] ?? 0;
        const stage = data?.stage ?? -1;
        if (cell) {
            cell.querySelectorAll('[data-vmenv-bar]').forEach((bar, i) => {
                const isActive = stage === i;
                bar.classList.toggle('!bg-white', isActive);
                bar.classList.toggle('shadow-[0_0_6px_rgba(255,255,255,0.9)]', isActive);
            });
        }
        if (targetModal) {
            const modalVal = targetModal.querySelector('#vmenv-modal-live-val');
            if (modalVal) modalVal.textContent = `${val.toFixed(2)} V`;
        }
    }
};

export const vmenvDefs = { vmENV };
