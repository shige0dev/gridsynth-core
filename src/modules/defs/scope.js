import { UIHelpers } from '../../ui/helpers.js';

const bindStepPair = (downId, upId, steps, m, prop, defVal, ctx, cb) => {
    const root = ctx?.getDialogElement ? (ctx.getDialogElement() || document) : document;
    const step = (dir) => {
        const cur = m[prop] || defVal;
        const idx = steps.findIndex(v => v >= cur - 0.0001);
        const nextIdx = idx + dir;
        if (idx >= 0 && nextIdx >= 0 && nextIdx < steps.length) {
            m[prop] = steps[nextIdx];
            ctx.reRenderModal();
            cb();
        }
    };
    root.querySelector('#' + downId)?.addEventListener('click', () => step(-1));
    root.querySelector('#' + upId)?.addEventListener('click', () => step(1));
};

const renderDualCanvases = (cell, modal, cellSel, modalSel, drawFn) => {
    const cvs = cell.querySelector(cellSel);
    if (cvs) drawFn(cvs.getContext('2d'), cvs.width, cvs.height, false);
    const modalCvs = modal?.querySelector(modalSel);
    if (modalCvs) drawFn(modalCvs.getContext('2d'), modalCvs.width, modalCvs.height, true);
};

// -------------------------------------------------------------
// 1. Single-Channel Oscilloscope Canvas
// -------------------------------------------------------------
const getScopeTriggerStart = (data, trigMode) => {
    const b1 = data?.buf1;
    if (!b1) return 0;
    const len = b1.length;
    const isExtTrig = Boolean(data?.hasTrig);
    const trg = isExtTrig ? (data?.trigBuf || b1) : b1;

    // Trigger offset search (auto trigger on rising zero-crossing or pulse edge)
    let startIdx = 0;
    if ((trigMode || 'free') === 'auto' && trg && len > 128) {
        const searchLimit = Math.min(128, len - 256);
        let minVal = trg[0], maxVal = trg[0];
        for (let i = 1; i < searchLimit + 64; i++) {
            if (trg[i] < minVal) minVal = trg[i];
            if (trg[i] > maxVal) maxVal = trg[i];
        }
        const span = maxVal - minVal;
        if (span > 0.05) {
            const thresh = (minVal < -0.02 && maxVal > 0.02) ? 0.0 : (minVal + maxVal) * 0.5;
            for (let i = 0; i < searchLimit; i++) {
                if (trg[i] < thresh && trg[i + 1] >= thresh) {
                    startIdx = i;
                    break;
                }
            }
        }
    }
    return startIdx;
};

const drawScopeTrace = (ctx2d, w, h, buf, startIdx, displayPts, vR, color, lineWidth) => {
    if (!buf || displayPts < 2) return;
    const sW = w / Math.max(1, displayPts - 1);
    ctx2d.lineWidth = lineWidth;
    ctx2d.strokeStyle = color;
    ctx2d.beginPath();
    for (let i = 0; i < displayPts; i++) {
        const y = Math.max(1, Math.min(h - 1, (h / 2) - ((buf[startIdx + i] / vR) * (h * 0.44))));
        i === 0 ? ctx2d.moveTo(i * sW, y) : ctx2d.lineTo(i * sW, y);
    }
    ctx2d.stroke();
};

const drawScopeCanvas = (ctx2d, w, h, data, m, isModal = false) => {
    ctx2d.clearRect(0, 0, w, h);

    UIHelpers.drawGraticule(ctx2d, w, h, { isModal, cols: 10, rows: 8 });

    const vR = m.vRange || 2.0;
    const activeData = (m._frozen && m._frozenData) ? m._frozenData : data;
    const b1 = activeData?.buf1;
    if (!b1) return;

    const startIdx = getScopeTriggerStart(activeData, m.trigMode);
    const displayPts = Math.min(384, b1.length - startIdx);

    // Single-trace waveform (Cyan)
    drawScopeTrace(ctx2d, w, h, b1, startIdx, displayPts, vR, '#22d3ee', isModal ? 1.8 : 1.4);

    if (isModal && m._frozen) {
        ctx2d.save();
        ctx2d.font = 'bold 9px ui-monospace, monospace';
        ctx2d.textAlign = 'right';
        ctx2d.fillStyle = '#fbbf24';
        ctx2d.fillText('SNAP', w - 6, 12);
        ctx2d.restore();
    }
};

export const SCOPE = {
    color: 'cyan',
    defaults: () => ({ type: 'SCOPE', timeSpan: 1.0, vRange: 2.0, trigMode: 'free', opacity: 0.8 }),
    ports: () => ({
        in: [
            { port: 'cv_in', pin: 5, color: 'bg-yellow-400' },
            { port: 'gate_in', pin: 6, color: 'bg-red-500' }
        ],
        out: []
    }),
    renderPorts: (m, renderP, ports) => UIHelpers.renderChassisPorts(renderP, ports),
    T_STEPS: [0.001, 0.005, 0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1.0, 2.0, 5.0],
    V_STEPS: [0.5, 1.0, 2.0, 5.0, 10.0, 20.0],
    formatTime: (v) => v < 1 ? `${Math.round(v * 1000)}ms` : `${v.toFixed(1)}s`,
    renderGrid: (m) => `
        <div class="absolute inset-[1px] bg-slate-950 overflow-hidden z-0 pointer-events-none scope-grid-container" style="opacity: ${m?.opacity ?? 0.8};">
            <canvas class="scope-canvas w-full h-full block" width="100" height="100"></canvas>
        </div>`,
    updateLive: (cell, data, isP, modal, m) => {
        if (!data || !m) return;
        if (!m._frozen && data.buf1) {
            const len = data.buf1.length;
            if (!m._lastData || m._lastData.buf1.length !== len) {
                m._lastData = {
                    buf1: new Float32Array(len),
                    trigBuf: data.trigBuf ? new Float32Array(data.trigBuf.length) : null,
                    hasTrig: Boolean(data.hasTrig)
                };
            }
            m._lastData.buf1.set(data.buf1);
            if (data.trigBuf) {
                if (!m._lastData.trigBuf || m._lastData.trigBuf.length !== data.trigBuf.length) {
                    m._lastData.trigBuf = new Float32Array(data.trigBuf.length);
                }
                m._lastData.trigBuf.set(data.trigBuf);
            } else {
                m._lastData.trigBuf = null;
            }
            m._lastData.hasTrig = Boolean(data.hasTrig);
        }
        renderDualCanvases(cell, modal, '.scope-canvas', '#scope-modal-canvas', (c, w, h, isM) => drawScopeCanvas(c, w, h, data, m, isM));
    },
    renderModal: (m) => {
        const curT = m.timeSpan || 1.0;
        const curV = m.vRange || 2.0;
        const curTrig = m.trigMode || 'free';
        const isFrozen = Boolean(m._frozen);

        return `
            <div class="space-y-1.5 select-none w-full">
                <div class="h-5 flex items-center justify-between gap-1 pb-1 border-b border-slate-800 select-none">
                    <div class="flex items-center gap-1">
                        <button id="scope-trig-toggle" class="h-4 px-2 rounded text-[8px] font-bold border leading-none inline-flex items-center justify-center transition-colors ${curTrig === 'auto' ? 'bg-amber-950 text-amber-300 border-amber-600/70 shadow-sm shadow-amber-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'}" title="トリガー同期切替 (PIN6)">
                            TRIG: ${curTrig.toUpperCase()}
                        </button>
                        <button id="scope-snap-toggle" class="h-4 px-2 rounded text-[8px] font-bold border leading-none inline-flex items-center justify-center transition-colors ${isFrozen ? 'bg-amber-950 text-amber-300 border-amber-600/70 shadow-sm shadow-amber-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'}" title="画面更新を停止 (スナップショット)">
                            SNAP
                        </button>
                    </div>
                    <div class="flex items-center gap-2">
                        <div class="flex items-center gap-1">
                            <span class="text-[8px] text-slate-400 font-bold uppercase tracking-tight">V/DIV:</span>
                            <button id="scope-v-down" class="h-4 w-4 rounded bg-slate-800 border border-slate-700 text-slate-200 text-[10px] font-bold flex items-center justify-center leading-none active:bg-slate-700">−</button>
                            <span id="scope-v-disp" class="font-mono text-[9px] font-bold text-cyan-300 min-w-[36px] text-center">${curV.toFixed(1)}V</span>
                            <button id="scope-v-up" class="h-4 w-4 rounded bg-slate-800 border border-slate-700 text-slate-200 text-[10px] font-bold flex items-center justify-center leading-none active:bg-slate-700">＋</button>
                        </div>
                        <div class="flex items-center gap-1">
                            <span class="text-[8px] text-slate-400 font-bold uppercase tracking-tight">T/DIV:</span>
                            <button id="scope-t-down" class="h-4 w-4 rounded bg-slate-800 border border-slate-700 text-slate-200 text-[10px] font-bold flex items-center justify-center leading-none active:bg-slate-700">−</button>
                            <span id="scope-t-disp" class="font-mono text-[9px] font-bold text-cyan-300 w-11 text-center">${SCOPE.formatTime(curT)}</span>
                            <button id="scope-t-up" class="h-4 w-4 rounded bg-slate-800 border border-slate-700 text-slate-200 text-[10px] font-bold flex items-center justify-center leading-none active:bg-slate-700">＋</button>
                        </div>
                    </div>
                </div>
                <div class="w-full bg-slate-950 p-1 rounded-lg border border-slate-800 select-none shadow-sm overflow-hidden" style="opacity: ${m?.opacity ?? 0.8};">
                    <canvas id="scope-modal-canvas" class="modal-canvas-4x1 rounded bg-slate-950" width="560" height="140"></canvas>
                </div>
            </div>`;
    },
    bindEvents: (m, ctx, cb) => {
        const root = ctx?.getDialogElement ? (ctx.getDialogElement() || document) : document;
        const redrawModal = () => {
            const r = ctx?.getDialogElement ? (ctx.getDialogElement() || document) : document;
            const cvs = r.querySelector('#scope-modal-canvas');
            const src = (m._frozen && m._frozenData) ? m._frozenData : m._lastData;
            if (cvs && src) {
                drawScopeCanvas(cvs.getContext('2d'), cvs.width, cvs.height, src, m, true);
            }
        };
        bindStepPair('scope-t-down', 'scope-t-up', SCOPE.T_STEPS, m, 'timeSpan', 1.0, ctx, cb);
        bindStepPair('scope-v-down', 'scope-v-up', SCOPE.V_STEPS, m, 'vRange', 2.0, ctx, cb);
        root.querySelector('#scope-trig-toggle')?.addEventListener('click', () => {
            m.trigMode = (m.trigMode || 'free') === 'auto' ? 'free' : 'auto';
            ctx.reRenderModal();
            redrawModal();
            cb();
        });
        root.querySelector('#scope-snap-toggle')?.addEventListener('click', () => {
            m._frozen = !m._frozen;
            if (m._frozen && m._lastData?.buf1) {
                m._frozenData = {
                    buf1: new Float32Array(m._lastData.buf1),
                    trigBuf: m._lastData.trigBuf ? new Float32Array(m._lastData.trigBuf) : null,
                    hasTrig: Boolean(m._lastData.hasTrig)
                };
            }
            ctx.reRenderModal();
            redrawModal();
        });
    }
};

// -------------------------------------------------------------
// 2. Lissajous XY Scope Canvas & Module
// -------------------------------------------------------------
const drawLissajousCanvas = (ctx2d, w, h, data, m, isModal = false) => {
    ctx2d.clearRect(0, 0, w, h);

    UIHelpers.drawGraticule(ctx2d, w, h, { isModal, cols: 8, rows: 8 });

    const vR = m.vRange || 2.0;
    const b1 = data?.buf1, b2 = data?.buf2;
    if (!b1) return;
    const len = b1.length;

    ctx2d.lineWidth = isModal ? 1.8 : 1.4;
    ctx2d.strokeStyle = '#10b981';
    ctx2d.beginPath();
    let lastX = w / 2, lastY = h / 2;
    for (let i = 0; i < len; i++) {
        const x = Math.max(1, Math.min(w - 1, (w / 2) + ((b1[i] / vR) * (w * 0.44))));
        const y = Math.max(1, Math.min(h - 1, (h / 2) - (((b2 ? b2[i] : 0) / vR) * (h * 0.44))));
        if (i === 0) ctx2d.moveTo(x, y);
        else ctx2d.lineTo(x, y);
        if (i === len - 1) {
            lastX = x;
            lastY = y;
        }
    }
    ctx2d.stroke();

    // High-luminance phosphor beam spot
    ctx2d.save();
    ctx2d.shadowColor = '#00ffaa';
    ctx2d.shadowBlur = isModal ? 8 : 6;
    ctx2d.fillStyle = '#ffffff';
    ctx2d.beginPath();
    ctx2d.arc(lastX, lastY, isModal ? 2.2 : 1.4, 0, Math.PI * 2);
    ctx2d.fill();
    ctx2d.restore();
};

export const LISS = {
    color: 'emerald',
    defaults: () => ({ type: 'LISS', vRange: 2.0, opacity: 0.8 }),
    ports: () => ({
        in: [
            { port: 'cv_in_x', pin: 5, color: 'bg-yellow-400' },
            { port: 'cv_in_y', pin: 6, color: 'bg-yellow-400' }
        ],
        out: []
    }),
    renderPorts: (m, renderP, ports) => UIHelpers.renderChassisPorts(renderP, ports),
    V_STEPS: [0.5, 1.0, 2.0, 5.0, 10.0],
    renderGrid: (m) => `
        <div class="absolute inset-[1px] bg-slate-950 overflow-hidden z-0 pointer-events-none liss-grid-container" style="opacity: ${m?.opacity ?? 0.8};">
            <canvas class="liss-canvas w-full h-full block" width="100" height="100"></canvas>
        </div>`,
    updateLive: (cell, data, isP, modal, m) => {
        if (!data || !m) return;
        renderDualCanvases(cell, modal, '.liss-canvas', '#liss-modal-canvas', (c, w, h, isM) => drawLissajousCanvas(c, w, h, data, m, isM));
    },
    renderModal: (m) => {
        const curV = m.vRange || 2.0;
        return `
            <div class="space-y-1.5 select-none w-full">
                <div class="h-5 flex items-center justify-between gap-1 pb-1 border-b border-slate-800 select-none">
                    <div class="flex items-center gap-1 font-mono text-[9px] text-emerald-400 font-bold">
                        <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block"></span>LISSAJOUS (X-Y)
                    </div>
                    <div class="flex items-center gap-1">
                        <span class="text-[8px] text-slate-400 font-bold uppercase tracking-tight">V/DIV:</span>
                        <button id="liss-v-down" class="h-4 w-4 rounded bg-slate-800 border border-slate-700 text-slate-200 text-[10px] font-bold flex items-center justify-center leading-none active:bg-slate-700">−</button>
                        <span id="liss-v-disp" class="font-mono text-[9px] font-bold text-emerald-300 w-8 text-center">${curV.toFixed(1)}V</span>
                        <button id="liss-v-up" class="h-4 w-4 rounded bg-slate-800 border border-slate-700 text-slate-200 text-[10px] font-bold flex items-center justify-center leading-none active:bg-slate-700">＋</button>
                    </div>
                </div>
                <div class="w-full bg-slate-950 p-1 rounded-lg border border-slate-800 select-none shadow-sm overflow-hidden" style="opacity: ${m?.opacity ?? 0.8};">
                    <canvas id="liss-modal-canvas" class="modal-canvas-4x1 rounded bg-slate-950" width="560" height="140"></canvas>
                </div>
            </div>`;
    },
    bindEvents: (m, ctx, cb) => {
        bindStepPair('liss-v-down', 'liss-v-up', LISS.V_STEPS, m, 'vRange', 2.0, ctx, cb);
    }
};

// -------------------------------------------------------------
// 3. Spectrum Analyzer Module (SPEC)
// -------------------------------------------------------------
const extractBands = (freqs, numBands = 96, sampleRate = 48000) => {
    const fftSize = freqs.length * 2;
    const bands = new Float32Array(numBands);
    let peakVal = 0, peakFreq = 0;

    const bandsPerOct = 12;
    const f0 = 55;

    for (let b = 0; b < numBands; b++) {
        const fCenter = f0 * Math.pow(2, b / bandsPerOct);
        const kCenterFloat = fCenter * fftSize / sampleRate;
        const k0 = Math.max(0, Math.min(freqs.length - 1, Math.floor(kCenterFloat)));
        const k1 = Math.min(freqs.length - 1, k0 + 1);
        const t = kCenterFloat - k0;
        const val = (1 - t) * freqs[k0] + t * freqs[k1];
        const v = Math.max(0, Math.min(1.0, val / 255.0));
        bands[b] = Math.pow(v, 1.4);

        if (val > peakVal) {
            peakVal = val;
            peakFreq = (kCenterFloat * sampleRate) / fftSize;
        }
    }

    return { bands, peakVal, peakFreq };
};

const drawSpectrumCanvas = (ctx, w, h, historyBands, mode, view, isModal) => {
    ctx.clearRect(0, 0, w, h);
    if (!historyBands || historyBands.length === 0) return;
    const n = historyBands[0].length;
    const bandsPerOct = 12;

    const bands = historyBands[0];
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 0.6;
    const gridY = [h * 0.25, h * 0.5, h * 0.75];
    gridY.forEach(y => {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    });

    const gap = 1.0;
    const barW = (w - gap * (n - 1)) / n;

    if (isModal) {
        const octFreqs = [
            { f: 55, l: '55' },
            { f: 110, l: '110' },
            { f: 220, l: '220' },
            { f: 440, l: '440', isA4: true },
            { f: 880, l: '880' },
            { f: 1760, l: '1.7k' },
            { f: 3520, l: '3.5k' },
            { f: 7040, l: '7k' },
            { f: 14080, l: '14k' }
        ];

        octFreqs.forEach(item => {
            const b = bandsPerOct * Math.log2(item.f / 55);
            if (b >= 0 && b <= n) {
                const x = mode === 'bar' ? (b < n ? b * (barW + gap) + barW / 2 : w - 1) : ((b / (n - 1)) * w);
                ctx.save();
                ctx.strokeStyle = item.isA4 ? 'rgba(45, 212, 191, 0.85)' : 'rgba(148, 163, 184, 0.45)';
                ctx.lineWidth = item.isA4 ? 1.2 : 0.8;
                ctx.setLineDash(item.isA4 ? [3, 2] : [2, 2]);
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, h);
                ctx.stroke();

                ctx.font = 'bold 8.5px ui-monospace, monospace';
                ctx.fillStyle = item.isA4 ? '#2dd4bf' : '#cbd5e1';
                ctx.textAlign = 'center';
                const clampedX = Math.max(10, Math.min(w - 10, x));
                ctx.fillText(item.l, clampedX, 10);
                ctx.restore();
            }
        });
    }

    if (mode === 'bar') {
        for (let i = 0; i < n; i++) {
            const v = Math.max(0, Math.min(1, bands[i]));
            const barH = Math.max(1, v * (h - 4));
            const x = i * (barW + gap);
            const y = h - barH;

            const grad = ctx.createLinearGradient(0, h, 0, 0);
            grad.addColorStop(0, '#0d9488');
            grad.addColorStop(0.65, '#2dd4bf');
            grad.addColorStop(1, '#facc15');

            ctx.fillStyle = grad;
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function' && barW >= 2) {
                ctx.roundRect(x, y, barW, barH, [1, 1, 0, 0]);
            } else {
                ctx.rect(x, y, barW, barH);
            }
            ctx.fill();
        }
    } else {
        const pts = [];
        for (let i = 0; i < n; i++) {
            const x = (i / (n - 1)) * w;
            const v = Math.max(0, Math.min(1, bands[i]));
            const y = h - (v * (h - 6)) - 2;
            pts.push({ x, y });
        }

        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, 'rgba(45, 212, 191, 0.45)');
        grad.addColorStop(0.7, 'rgba(13, 148, 136, 0.15)');
        grad.addColorStop(1, 'rgba(13, 148, 136, 0.0)');

        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
            const midX = (pts[i - 1].x + pts[i].x) / 2;
            const midY = (pts[i - 1].y + pts[i].y) / 2;
            ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, midX, midY);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
            const midX = (pts[i - 1].x + pts[i].x) / 2;
            const midY = (pts[i - 1].y + pts[i].y) / 2;
            ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, midX, midY);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 2;
        ctx.stroke();
    }
};

export const SPEC = {
    color: 'teal',
    defaults: () => ({ type: 'SPEC', mode: 'bar', smooth: 0.75 }),
    ports: () => ({
        in: [{ port: 'wave_in', pin: 5, color: 'bg-blue-500' }],
        out: []
    }),
    renderPorts: (m, renderP, ports) => UIHelpers.renderChassisPorts(renderP, ports),
    renderGrid: () => `
        <div class="absolute inset-[1px] bg-slate-950 overflow-hidden z-0 pointer-events-none">
            <canvas class="spec-canvas w-full h-full block" width="120" height="120"></canvas>
        </div>`,
    updateLive: (cell, data, isP, modal, m) => {
        if (!data?.freqs) return;
        const { bands } = extractBands(data.freqs, 48, data.sampleRate || 48000);
        if (!m._historyBands || m._historyBands[0]?.length !== bands.length) {
            m._historyBands = [new Float32Array(bands.length)];
        }
        m._historyBands[0].set(bands);
        renderDualCanvases(cell, modal, '.spec-canvas', '#spec-modal-canvas', (c, w, h, isM) => drawSpectrumCanvas(c, w, h, m._historyBands, m.mode || 'bar', '2d', isM));
    },
    renderModal: (m) => {
        const curMode = m.mode || 'bar';
        return `
            <div class="space-y-1.5 select-none w-full">
                <div class="h-5 flex items-center justify-between gap-1 pb-1 border-b border-slate-800 select-none">
                    <div class="flex items-center gap-1">
                        <span class="text-[8px] text-slate-400 font-bold uppercase tracking-tight">STYLE:</span>
                        <button id="spec-mode-bar" class="h-4 px-1.5 rounded text-[8px] font-bold border leading-none inline-flex items-center justify-center transition-colors ${curMode === 'bar' ? 'bg-teal-600 text-white border-teal-400 shadow-sm shadow-teal-500/40' : 'bg-slate-800 text-slate-400 border-slate-700'}">BAR</button>
                        <button id="spec-mode-curve" class="h-4 px-1.5 rounded text-[8px] font-bold border leading-none inline-flex items-center justify-center transition-colors ${curMode === 'curve' ? 'bg-teal-600 text-white border-teal-400 shadow-sm shadow-teal-500/40' : 'bg-slate-800 text-slate-400 border-slate-700'}">CURVE</button>
                    </div>
                </div>

                <div class="w-full bg-slate-950 p-1 rounded-lg border border-slate-800 select-none shadow-sm overflow-hidden">
                    <canvas id="spec-modal-canvas" class="modal-canvas-4x1 rounded bg-slate-950" width="560" height="140"></canvas>
                </div>
            </div>`;
    },
    bindEvents: (m, ctx, cb) => {
        const root = ctx?.getDialogElement ? (ctx.getDialogElement() || document) : document;
        root.querySelector('#spec-mode-bar')?.addEventListener('click', () => {
            m.mode = 'bar';
            ctx.reRenderModal();
            cb();
        });
        root.querySelector('#spec-mode-curve')?.addEventListener('click', () => {
            m.mode = 'curve';
            ctx.reRenderModal();
            cb();
        });
    }
};

export const scopeDefs = {
    SCOPE,
    LISS,
    SPEC
};
