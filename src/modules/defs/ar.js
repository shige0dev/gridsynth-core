import { UIHelpers } from '../../ui/helpers.js';

export const AR = {
    color: 'sky',
    defaults: () => ({
        type: 'AR',
        attack: 0.05, // seconds: 0.005s (5ms) ~ 2.0s (2000ms)
        release: 0.2, // seconds: 0.005s (5ms) ~ 3.0s (3000ms)
        level: 1.0 // 0.0 ~ 1.0
    }),
    ports: () => ({
        in: [
            { port: 'gate_in', color: 'bg-red-500' },
            { port: 'attack_in', color: 'bg-yellow-400' },
            { port: 'release_in', color: 'bg-yellow-400' }
        ],
        out: [
            { port: 'cv_out', color: 'bg-yellow-400' }
        ]
    }),
    renderSvgCurve: (m) => {
        const padX = 8, padY = 6, W = 160 - padX * 2, H = 40 - padY * 2;
        const yBot = padY + H;
        const att = Math.max(0.005, Math.min(2.0, m.attack ?? 0.05));
        const rel = Math.max(0.005, Math.min(3.0, m.release ?? 0.2));
        const lvl = Math.max(0.0, Math.min(1.0, m.level ?? 1.0));
        const yPeak = yBot - H * lvl;

        const wHold = W * 0.15;
        const maxEnvW = W - wHold;
        const normA = 0.08 + 0.92 * Math.pow((att - 0.005) / 1.995, 0.35);
        const normR = 0.08 + 0.92 * Math.pow((rel - 0.005) / 2.995, 0.35);
        const wA = (normA / 2.0) * maxEnvW;
        const wR = (normR / 2.0) * maxEnvW;

        // Sample points for RC Attack (1 - exp(-4.6 * t))
        const N = 12;
        const pts = [];
        pts.push([padX, yBot]);
        for (let i = 1; i <= N; i++) {
            const t = i / N;
            const v = (1.0 - Math.exp(-4.6 * t)) * lvl;
            pts.push([padX + t * wA, yBot - v * H]);
        }

        // Hold segment
        const xHoldEnd = padX + wA + wHold;
        pts.push([xHoldEnd, yPeak]);

        // Sample points for RC Release (exp(-4.6 * t))
        for (let i = 1; i <= N; i++) {
            const t = i / N;
            const v = Math.exp(-4.6 * t) * lvl;
            pts.push([xHoldEnd + t * wR, yBot - v * H]);
        }
        const xEnd = xHoldEnd + wR;
        pts.push([xEnd, yBot]);

        const pathD = 'M ' + pts.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ');
        const fillD = pathD + ` L ${xEnd.toFixed(1)} ${yBot} L ${padX} ${yBot} Z`;

        return `
            <svg viewBox="0 0 160 40" class="w-full h-10 select-none">
                <defs>
                    <linearGradient id="ar-curve-grad-${m.id || 'def'}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.5"/>
                        <stop offset="100%" stop-color="#0284c7" stop-opacity="0.05"/>
                    </linearGradient>
                </defs>
                <!-- Baseline -->
                <line x1="${padX}" y1="${yBot}" x2="${padX + W}" y2="${yBot}" stroke="#334155" stroke-width="1"/>
                <!-- Gate High guide -->
                <line x1="${(padX + wA).toFixed(1)}" y1="${yPeak.toFixed(1)}" x2="${xHoldEnd.toFixed(1)}" y2="${yPeak.toFixed(1)}" stroke="#0284c7" stroke-width="1" stroke-dasharray="2,2"/>
                <!-- RC Curve -->
                <path d="${fillD}" fill="url(#ar-curve-grad-${m.id || 'def'})" />
                <path d="${pathD}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                <!-- Markers -->
                <circle cx="${(padX + wA).toFixed(1)}" cy="${yPeak.toFixed(1)}" r="2" fill="#bae6fd" stroke="#0369a1" stroke-width="0.75"/>
                <circle cx="${xHoldEnd.toFixed(1)}" cy="${yPeak.toFixed(1)}" r="2" fill="#bae6fd" stroke="#0369a1" stroke-width="0.75"/>
            </svg>
        `;
    },
    renderGrid: (m) => {
        const attPct = Math.max(5, Math.min(100, Math.round(((m.attack ?? 0.05) / 2.0) * 100)));
        const relPct = Math.max(5, Math.min(100, Math.round(((m.release ?? 0.2) / 3.0) * 100)));
        return `<div class="flex items-center justify-center w-full h-full pointer-events-none">${UIHelpers.renderPanelBars([
            { pct: attPct, innerCls: 'ar-bar-0', attrs: 'data-ar-bar="0"', width: 'w-2.5' },
            { pct: relPct, innerCls: 'ar-bar-1', attrs: 'data-ar-bar="1"', width: 'w-2.5' }
        ], { gapCls: 'gap-2', theme: 'cv' })}</div>`;
    },
    renderModal: (m, ctx) => {
        const isAPatched = UIHelpers.hasAnyPort(ctx, ['attack_in', 'a_cv', 'cv_a', 'attack_cv']);
        const isRPatched = UIHelpers.hasAnyPort(ctx, ['release_in', 'r_cv', 'cv_r', 'release_cv']);

        const attDisp = isAPatched ? 'EXT' : UIHelpers.formatTime(m.attack ?? 0.05);
        const relDisp = isRPatched ? 'EXT' : UIHelpers.formatTime(m.release ?? 0.2);
        const lvlDisp = `${Math.round((m.level ?? 1.0) * 100)}%`;

        return `
            <div class="space-y-2 p-1 text-slate-200">
                <!-- SVG Waveform Display -->
                <div id="ar-svg-wrap" class="p-1.5 bg-slate-950/80 rounded-xl border border-slate-800/80 flex flex-col items-center justify-center shadow-inner">
                    ${AR.renderSvgCurve(m)}
                </div>

                <!-- Live Voltage Output Monitor -->
                <div class="flex items-center justify-between px-2 py-1 bg-slate-950/60 rounded-lg border border-slate-800/80">
                    <span class="text-[8px] font-bold text-slate-400 uppercase tracking-wider">OUTPUT VOLTAGE</span>
                    <span id="ar-modal-live-val" class="text-[10px] font-mono font-bold text-sky-400">0.00 V</span>
                </div>

                <!-- Vertical Sliders: ATTACK, RELEASE, LEVEL (Standard GridSynth VSlider Rule) -->
                <div class="flex items-center justify-around py-1 bg-slate-950/60 p-1 rounded-xl border border-slate-800/80 gap-1">
                    ${UIHelpers.createVSliderHTML('ar-slider-attack', 'ATTACK', 0.005, 2.0, 0.001, m.attack ?? 0.05, 'time', 'sky', isAPatched, attDisp, 4)}
                    ${UIHelpers.createVSliderHTML('ar-slider-release', 'RELEASE', 0.005, 3.0, 0.005, m.release ?? 0.2, 'time', 'sky', isRPatched, relDisp, 4)}
                    ${UIHelpers.createVSliderHTML('ar-slider-level', 'LEVEL', 0.0, 1.0, 0.01, m.level ?? 1.0, 'lvl', 'sky', false, lvlDisp, 1)}
                </div>

                <div class="text-[7.5px] text-slate-500 px-1 italic text-center">
                    * Gate入力がHighの間ホールド、Lowで指数減衰します
                </div>
            </div>
        `;
    },
    bindEvents: (m, ctx, cb) => {
        const svgWrap = document.getElementById('ar-svg-wrap');

        const onSliderChange = () => {
            if (svgWrap) svgWrap.innerHTML = AR.renderSvgCurve(m);
            cb();
        };

        const isAPatched = UIHelpers.hasAnyPort(ctx, ['attack_in', 'a_cv', 'cv_a', 'attack_cv']);
        const isRPatched = UIHelpers.hasAnyPort(ctx, ['release_in', 'r_cv', 'cv_r', 'release_cv']);

        if (!isAPatched) {
            UIHelpers.bindSlider('ar-slider-attack', UIHelpers.formatTime, v => { m.attack = v; onSliderChange(); }, 4, 0.005, 2.0);
        }

        if (!isRPatched) {
            UIHelpers.bindSlider('ar-slider-release', UIHelpers.formatTime, v => { m.release = v; onSliderChange(); }, 4, 0.005, 3.0);
        }

        UIHelpers.bindSlider('ar-slider-level', v => `${Math.round(v * 100)}%`, v => { m.level = v; onSliderChange(); }, 1, 0.0, 1.0);
    },
    updateLive: (cell, data, isPlaying, targetModal, m) => {
        const stage = data?.stage ?? -1;
        const val = data?.values?.[0] ?? 0.0;
        const clampedVal = Math.max(0.0, Math.min(1.0, val));

        const now = performance.now();
        if (!cell._arState) cell._arState = { lastStage: -1, attFlashUntil: 0 };
        if (stage === 0 && cell._arState.lastStage !== 0) {
            cell._arState.attFlashUntil = now + 60;
        }
        cell._arState.lastStage = stage;
        const isAttActive = (stage === 0) || (now < cell._arState.attFlashUntil);

        // Grid Cell Panel Bars
        cell.querySelectorAll('[data-ar-bar]').forEach((bar, i) => {
            const isAct = (i === 0) ? isAttActive : (stage === 1);
            bar.classList.toggle('bar-active', isAct);
        });

        // Modal Output Voltage Display
        if (targetModal) {
            const modalVal = targetModal.querySelector('#ar-modal-live-val');
            if (modalVal) modalVal.textContent = `${clampedVal.toFixed(2)} V`;
        }
    }
};

export const arDefs = { AR };
