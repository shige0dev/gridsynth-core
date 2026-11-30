// src/modules/defs/clk.js
import { UIHelpers } from '../../ui/helpers.js';
import { parseClockRate } from '../../core/signals.js';

export const CLK = {
    color: 'rose',
    RATES: ['/16', '/8', '/7', '/6', '/5', '/4', '/3', '/2', 'x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x16'],
    POW2_RATES: ['/16', '/8', '/4', '/2', 'x1', 'x2', 'x4', 'x8', 'x16'],
    findClosestIdx: (rates, targetMult) => {
        let closestIdx = 0, minDiff = Infinity;
        rates.forEach((r, idx) => {
            const diff = Math.abs(parseClockRate(r) - targetMult);
            if (diff < minDiff) { minDiff = diff; closestIdx = idx; }
        });
        return closestIdx;
    },
    defaults: () => ({ type: 'CLK', div: 'x2', pulseWidthMs: 15, limitPct: 90 }),
    ports: () => ({
        in: [
            { port: 'reset_in', pin: 5, color: 'bg-orange-500' }
        ],
        out: [{ port: 'gate_out', pin: 10, color: 'bg-red-500' }]
    }),
    renderGrid: (m, ctx) => {
        const bpm = ctx?.bpm || 120, mult = parseClockRate(m.div || 'x2');
        const intMs = Math.round((60.0 / bpm / mult) * 1000);
        const limPct = m.limitPct ?? 90;
        const maxMs = Math.max(1, Math.round(intMs * (limPct / 100)));
        const curP = m.pulseWidthMs ?? 15;
        const effMs = Math.min(curP, maxMs);
        return `<div class="flex flex-col items-center justify-center leading-tight gap-0.5 pointer-events-none text-cyan-400"><span class="text-[15px] font-mono font-bold">${m.div || 'x2'}</span><span class="text-[10px] font-mono font-semibold">${effMs}ms</span></div>`;
    },
    renderModal: (m, ctx) => {
        const bpm = ctx?.bpm || 120, mult = parseClockRate(m.div || 'x2'), intMs = Math.round((60.0 / bpm / mult) * 1000);
        const limPct = m.limitPct ?? 90;
        const maxAllowedMs = Math.max(1, Math.round(intMs * (limPct / 100)));
        const curPulse = m.pulseWidthMs ?? 15;
        const isClamped = curPulse > maxAllowedMs;
        const effectiveMs = isClamped ? maxAllowedMs : curPulse;

        const curDiv = m.div || 'x2';
        const pow2Rates = CLK.POW2_RATES;
        let rateIdx = pow2Rates.indexOf(curDiv);
        if (rateIdx === -1) rateIdx = CLK.findClosestIdx(pow2Rates, mult);

        return `
            <div class="flex flex-col gap-1.5 p-1">
                <div id="clk-banner" class="w-full py-1 rounded text-center text-[9.5px] font-mono font-bold border transition-colors ${isClamped ? 'bg-amber-950/80 text-amber-300 border-amber-500/70' : 'bg-rose-950/80 text-rose-300 border-rose-500/70'}">
                    GATE: ${effectiveMs}ms / ${intMs}ms
                </div>
                <div class="flex items-center justify-around bg-slate-950/60 p-1.5 rounded-xl border border-slate-800 gap-1">
                    ${UIHelpers.createVSliderHTML('clk-gate', 'PULSE', 2, 1500, 1, curPulse, 'ms', 'rose', false, `${curPulse}ms`)}
                    ${UIHelpers.createVSliderHTML('clk-limit', 'LIMIT', 10, 90, 1, Math.min(90, limPct), '%', 'amber', false, `${Math.min(90, limPct)}%`)}
                    ${UIHelpers.createVSliderHTML('clk-rate', 'RATE', 0, pow2Rates.length - 1, 1, rateIdx, 'rate', 'rose', false, curDiv)}
                </div>
            </div>`;
    },
    bindEvents: (m, ctx, cb) => {
        const updateBanner = () => {
            const bpm = ctx?.bpm || 120;
            const mult = parseClockRate(m.div || 'x2');
            const intMs = Math.round((60.0 / bpm / mult) * 1000);
            const limPct = Math.min(90, m.limitPct ?? 90);
            const maxAllowedMs = Math.max(1, Math.round(intMs * (limPct / 100)));
            const curPulse = m.pulseWidthMs ?? 15;
            const isClamped = curPulse > maxAllowedMs;
            const effMs = isClamped ? maxAllowedMs : curPulse;

            const banner = document.getElementById('clk-banner');
            if (banner) {
                banner.className = `w-full py-1 rounded text-center text-[9.5px] font-mono font-bold border transition-colors ${
                    isClamped ? 'bg-amber-950/80 text-amber-300 border-amber-500/70' : 'bg-rose-950/80 text-rose-300 border-rose-500/70'
                }`;
                banner.textContent = `GATE: ${effMs}ms / ${intMs}ms`;
            }
        };

        UIHelpers.bindSlider('clk-gate', v => `${Math.round(v)}ms`, v => {
            m.pulseWidthMs = Math.round(v);
            updateBanner();
            cb();
        }, 1, 2, 1500);
        UIHelpers.bindSlider('clk-limit', v => `${Math.round(v)}%`, v => {
            m.limitPct = Math.min(90, Math.round(v));
            updateBanner();
            cb();
        }, 1, 10, 90);

        const allRates = CLK.RATES;
        const pow2Rates = CLK.POW2_RATES;
        const rateSlider = document.getElementById('clk-rate');
        const rateDisp = document.getElementById('clk-rate-disp');

        rateSlider?.addEventListener('input', (e) => {
            const idx = Math.min(pow2Rates.length - 1, Math.max(0, Math.round(parseFloat(e.target.value) || 0)));
            m.div = pow2Rates[idx];
            if (rateDisp) rateDisp.textContent = m.div;
            updateBanner();
            cb();
        });

        if (rateDisp && !rateDisp._hasScrubber) {
            rateDisp._hasScrubber = true;
            let isScrub = false, startY = 0, startIdx = 0;
            const onMove = (e) => {
                if (!isScrub) return;
                e.preventDefault();
                const stepCount = Math.round((startY - e.clientY) / 15);
                const idx = Math.max(0, Math.min(allRates.length - 1, startIdx + stepCount));
                m.div = allRates[idx];
                rateDisp.textContent = m.div;
                if (rateSlider) {
                    const pIdx = pow2Rates.indexOf(m.div);
                    rateSlider.value = pIdx !== -1 ? pIdx : CLK.findClosestIdx(pow2Rates, parseClockRate(m.div));
                }
                updateBanner();
                cb();
            };
            const stop = (e) => {
                if (!isScrub) return;
                isScrub = false;
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', stop);
                window.removeEventListener('pointercancel', stop);
                try { rateDisp.releasePointerCapture(e.pointerId); } catch (_) {}
                rateDisp.classList.remove('ring-1', 'ring-yellow-400/80', 'bg-yellow-950/60', 'text-yellow-200');
            };
            rateDisp.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                isScrub = true;
                try { rateDisp.setPointerCapture(e.pointerId); } catch (_) {}
                startY = e.clientY;
                const cur = m.div || 'x2';
                const found = allRates.indexOf(cur);
                startIdx = found !== -1 ? found : CLK.findClosestIdx(allRates, parseClockRate(cur));
                rateDisp.classList.add('ring-1', 'ring-yellow-400/80', 'bg-yellow-950/60', 'text-yellow-200');
                window.addEventListener('pointermove', onMove, { passive: false });
                window.addEventListener('pointerup', stop);
                window.addEventListener('pointercancel', stop);
            });
        }
    }
};

