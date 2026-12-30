// src/modules/defs/timeline.js
// TIMELINE - 1-Track 96 PPQ (384 ticks/bar) Event-List Sequencer
// 16-col default grid, horizontal scrollbar/minimap, native long-press group select, drag-move & 800ms hover-copy
import { UIHelpers } from '../../ui/helpers.js';

const PPQ = 96;
const TICKS_PER_BAR = PPQ * 4; // 384 (16th note = 24 ticks)

// 8 distinct octave colors (Oct 1 = C1 .. Oct 8 = C8)
const OCT_COLORS = [
    '#38bdf8', // Oct 1 (C1): sky-400
    '#34d399', // Oct 2 (C2): emerald-400
    '#facc15', // Oct 3 (C3): yellow-400
    '#fb923c', // Oct 4 (C4): orange-400
    '#f472b6', // Oct 5 (C5): pink-400
    '#c084fc', // Oct 6 (C6): purple-400
    '#818cf8', // Oct 7 (C7): indigo-400
    '#f8fafc'  // Oct 8 (C8): slate-50
];

const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);

const QUANTIZE_OPTIONS = [
    { label: '1/4', ticks: 96 },
    { label: '1/8', ticks: 48 },
    { label: '1/16', ticks: 24 },
    { label: '1/32', ticks: 12 },
    { label: '1/8T', ticks: 32 },
    { label: '1/16T', ticks: 16 },
    { label: '1/32T', ticks: 8 }
];

const RATE_OPTIONS = [
    { label: '/4', val: 0.25 },
    { label: '/2', val: 0.5 },
    { label: '2/3', val: 2 / 3 },
    { label: '3/4', val: 0.75 },
    { label: 'x1', val: 1 },
    { label: '4/3', val: 4 / 3 },
    { label: '3/2', val: 1.5 },
    { label: 'x2', val: 2 },
    { label: 'x4', val: 4 }
];

const LEN_PRESETS = [
    { ticks: 6, label: '1/64' },
    { ticks: 8, label: '1/32T' },
    { ticks: 12, label: '1/32' },
    { ticks: 16, label: '1/16T' },
    { ticks: 24, label: '1/16' },
    { ticks: 32, label: '1/8T' },
    { ticks: 36, label: '1/16.' },
    { ticks: 48, label: '1/8' },
    { ticks: 72, label: '1/8.' },
    { ticks: 96, label: '1/4' },
    { ticks: 144, label: '1/4.' },
    { ticks: 192, label: '1/2' },
    { ticks: 288, label: '1/2.' },
    { ticks: 384, label: '1/1' }
];

function getOctColor(midi) {
    const octIdx = Math.max(0, Math.min(7, Math.floor((midi - 24) / 12)));
    return OCT_COLORS[octIdx];
}

function formatLenLabel(ticks) {
    const exact = LEN_PRESETS.find(p => p.ticks === ticks);
    return exact ? exact.label : `${ticks}t`;
}

function formatBeatPos(tick) {
    const bar = Math.floor(tick / TICKS_PER_BAR) + 1;
    const remBar = tick % TICKS_PER_BAR;
    const step16 = Math.floor(remBar / 24) + 1;
    const sub = remBar % 24;
    return sub === 0 ? `B${bar}:${String(step16).padStart(2, '0')}` : `B${bar}:${String(step16).padStart(2, '0')}+${sub}`;
}

function genEventId() {
    return 'e' + Math.random().toString(36).slice(2, 8);
}

function ensureEventsNormalized(m) {
    if (!Array.isArray(m.events)) m.events = [];
    const total = (m.bars || 1) * TICKS_PER_BAR;
    m.events.forEach(ev => {
        if (!ev._id) ev._id = genEventId();
        ev.tick = ((Math.round(ev.tick || 0) % total) + total) % total;
        ev.len = Math.max(6, Math.min(total, Math.round(ev.len || 24)));
        ev.midi = Math.max(24, Math.min(119, Math.round(ev.midi ?? 36)));
        const rawVal = ev.val !== undefined ? Number(ev.val) : 1.0;
        ev.val = Number.isFinite(rawVal) ? Math.max(0, Math.min(1, Math.round(rawVal * 100) / 100)) : 1.0;
    });
    m.events.sort((a, b) => a.tick - b.tick);
}

function pushUndoSnapshot(m) {
    if (!Array.isArray(m._undoStack)) m._undoStack = [];
    m._undoStack.push({
        bars: m.bars || 1,
        events: (Array.isArray(m.events) ? m.events : []).map(ev => ({
            _id: ev._id,
            tick: ev.tick,
            len: ev.len,
            midi: ev.midi,
            val: ev.val !== undefined ? ev.val : 1.0
        }))
    });
    if (m._undoStack.length > 50) m._undoStack.shift();
}

function buildStatusText(m) {
    const selIds = Array.isArray(m._selIds) ? m._selIds : [];
    const selectedEvents = m.events.filter(ev => selIds.includes(ev._id));
    const primaryEv = selectedEvents[0] || null;
    if (selectedEvents.length > 1) {
        const minT = Math.min(...selectedEvents.map(e => e.tick));
        const maxEnd = Math.max(...selectedEvents.map(e => e.tick + e.len));
        return `SEL:${selectedEvents.length} (${maxEnd - minT}t) · TAP=DEL / DRAG=MOVE`;
    }
    if (primaryEv) {
        const v = primaryEv.val !== undefined ? primaryEv.val : 1.0;
        return `${formatBeatPos(primaryEv.tick)} | ${UIHelpers.midiToNoteName(primaryEv.midi)} | ${formatLenLabel(primaryEv.len)} | VAL:${v.toFixed(2)}`;
    }
    return 'TAP LANE TO ADD · TAP NOTE TO SELECT';
}

function hasTimeOverlap(tickA, lenA, tickB, lenB) {
    return tickA < (tickB + lenB) && tickB < (tickA + lenA);
}

function isPlacementValid(m, candidates, ignoreIds = new Set()) {
    const total = (m.bars || 1) * TICKS_PER_BAR;
    for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        if (c.tick < 0 || c.tick >= total) return false;
        // Check against other candidates
        for (let j = i + 1; j < candidates.length; j++) {
            if (hasTimeOverlap(c.tick, c.len, candidates[j].tick, candidates[j].len)) return false;
        }
        // Check against existing events
        for (let k = 0; k < m.events.length; k++) {
            const ev = m.events[k];
            if (ignoreIds.has(ev._id)) continue;
            if (hasTimeOverlap(c.tick, c.len, ev.tick, ev.len)) return false;
        }
    }
    return true;
}

function buildLaneGridAndNotesHtml(m, uid) {
    const bars = m.bars || 1;
    const total = bars * TICKS_PER_BAR;
    const qTicks = m.quantize || 24;
    const selIds = Array.isArray(m._selIds) ? m._selIds : [];

    // 12 horizontal semitone bands (top = B [11], bottom = C [0])
    let pitchRowsHtml = '';
    for (let s = 11; s >= 0; s--) {
        const isBlack = BLACK_KEYS.has(s);
        const topPct = ((11 - s) / 12) * 100;
        const hPct = 100 / 12;
        const bg = isBlack ? 'rgba(2, 6, 23, 0.72)' : 'rgba(15, 23, 42, 0.45)';
        const border = s === 0 ? 'border-b border-slate-700/60' : 'border-b border-slate-800/40';
        pitchRowsHtml += `<div class="absolute left-0 right-0 pointer-events-none ${border}" style="top:${topPct.toFixed(3)}%; height:${hPct.toFixed(3)}%; background:${bg};"></div>`;
    }

    // Vertical grid lines across all bars (bar > beat > quantize)
    let vLinesHtml = '';
    for (let tick = 0; tick < total; tick += qTicks) {
        const leftPct = (tick / total) * 100;
        const isBar = tick % TICKS_PER_BAR === 0;
        const isBeat = tick % PPQ === 0;
        if (tick > 0) {
            const cls = isBar
                ? 'border-l border-cyan-500/55'
                : isBeat
                    ? 'border-l border-slate-600/60'
                    : 'border-l border-slate-800/75';
            vLinesHtml += `<div class="absolute top-0 bottom-0 pointer-events-none ${cls}" style="left:${leftPct.toFixed(4)}%"></div>`;
        }
        if (isBar && tick > 0) {
            const barNum = Math.floor(tick / TICKS_PER_BAR) + 1;
            vLinesHtml += `<span class="absolute top-[1px] text-[7px] font-mono font-bold text-cyan-400/80 pointer-events-none pl-0.5" style="left:${leftPct.toFixed(4)}%">${barNum}</span>`;
        } else if (isBeat && tick > 0) {
            const beatNum = Math.floor((tick % TICKS_PER_BAR) / PPQ) + 1;
            vLinesHtml += `<span class="absolute top-[1px] text-[6.5px] font-mono text-slate-600 pointer-events-none pl-0.5" style="left:${leftPct.toFixed(4)}%">.${beatNum}</span>`;
        }
    }

    // Notes
    const notesHtml = m.events.map(ev => {
        const semi = ((ev.midi - 24) % 12 + 12) % 12;
        const topPct = ((11 - semi) / 12) * 100;
        const hPct = 100 / 12;
        const leftPct = (ev.tick / total) * 100;
        const widthPct = Math.max(0.8, Math.min(100 - leftPct, (ev.len / total) * 100));
        const color = getOctColor(ev.midi);
        const isSel = selIds.includes(ev._id);
        const val = ev.val !== undefined ? Math.max(0, Math.min(1, ev.val)) : 1.0;
        const fillPct = (val * 100).toFixed(1);
        const selRing = isSel
            ? 'ring-2 ring-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
            : 'opacity-90';
        return `
            <div class="tl-note absolute flex items-center cursor-pointer ${isSel ? 'z-20' : 'z-10'}"
                 data-ev-id="${ev._id}"
                 style="left:${leftPct.toFixed(4)}%; width:${widthPct.toFixed(4)}%; top:${topPct.toFixed(3)}%; height:${hPct.toFixed(3)}%; min-width:8px;">
                <div class="w-full h-[80%] rounded-[2px] relative overflow-hidden ${selRing}"
                     style="border:1px solid ${color}; background:rgba(2,6,23,0.65);">
                    <div class="absolute bottom-0 left-0 right-0 pointer-events-none"
                         style="height:${fillPct}%; background:${color};"></div>
                </div>
            </div>`;
    }).join('');

    return `
        ${pitchRowsHtml}
        ${vLinesHtml}
        ${notesHtml}
        <div id="tl-ghost-layer-${uid}" class="absolute inset-0 pointer-events-none z-25"></div>
        <div id="tl-playhead-${uid}" class="absolute top-0 bottom-0 w-[2px] bg-yellow-300 shadow-[0_0_6px_#fde047] pointer-events-none hidden z-30"></div>
    `;
}

function buildScrollbarMinimapHtml(m) {
    const bars = m.bars || 1;
    const total = bars * TICKS_PER_BAR;
    const selIds = Array.isArray(m._selIds) ? m._selIds : [];

    let barTicks = '';
    for (let b = 1; b < bars; b++) {
        const leftPct = (b / bars) * 100;
        barTicks += `<div class="absolute top-0 bottom-0 border-l border-slate-700/80 pointer-events-none" style="left:${leftPct.toFixed(2)}%"></div>`;
    }

    const miniNotes = m.events.map(ev => {
        const semi = ((ev.midi - 24) % 12 + 12) % 12;
        const topPct = 10 + ((11 - semi) / 11) * 76;
        const leftPct = (ev.tick / total) * 100;
        const widthPct = Math.max(1.2, Math.min(100 - leftPct, (ev.len / total) * 100));
        const isSel = selIds.includes(ev._id);
        const col = isSel ? '#fde047' : getOctColor(ev.midi);
        return `<div class="absolute h-[2px] pointer-events-none" style="left:${leftPct.toFixed(3)}%; width:${widthPct.toFixed(3)}%; top:${topPct.toFixed(1)}%; background:${col};"></div>`;
    }).join('');

    return barTicks + miniNotes;
}

export const TIMELINE = {
    color: 'cyan',
    defaults: () => ({
        type: 'TIMELINE',
        bars: 1,
        rate: 1,
        quantize: 24, // 1/16 (96 PPQ -> 16 cols/bar)
        gateLen: 0.9,
        events: [
            { tick: 0, len: 24, midi: 36 },
            { tick: 72, len: 24, midi: 36 },
            { tick: 144, len: 24, midi: 39 },
            { tick: 192, len: 24, midi: 43 },
            { tick: 264, len: 24, midi: 41 },
            { tick: 336, len: 12, midi: 43 },
            { tick: 348, len: 12, midi: 46 }
        ]
    }),
    ports: () => ({
        in: [
            { port: 'reset_in', pin: 5, color: 'bg-orange-500', label: 'RST' }
        ],
        out: [
            { port: 'eos_out', pin: 9, color: 'bg-amber-500', label: 'EOS' },
            { port: 'gate_out', pin: 10, color: 'bg-red-500', label: 'GATE' },
            { port: 'cv_out', pin: 11, color: 'bg-yellow-400', label: 'CV' },
            { port: 'cv2_out', pin: 12, color: 'bg-yellow-400', label: 'CV2' }
        ]
    }),
    renderPorts: (m, renderP, ports) => UIHelpers.renderChassisPorts(renderP, ports),

    // Grid Panel: Matches MATRIX (w-14 h-7 canvas inside panel-bar-slot)
    renderGrid: (m) => `
        <div class="flex items-center justify-center w-full h-full pointer-events-none">
            <div class="w-14 h-7 rounded border border-slate-600 bg-slate-950 p-[1px] relative flex items-center justify-center shadow-inner panel-bar-slot">
                <canvas id="timeline-grid-canvas-${m.id}" class="w-full h-full block rounded-[3px] bg-slate-950" width="112" height="28"></canvas>
            </div>
        </div>`,

    bindGridEvents: (cell, m) => {
        const cvs = cell.querySelector(`#timeline-grid-canvas-${m.id}`);
        if (cvs) TIMELINE.drawGridCanvas(cvs, m, -1);
    },

    drawGridCanvas: (canvas, m, playTick = -1) => {
        if (!canvas) return;
        const c = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        c.fillStyle = '#020617';
        c.fillRect(0, 0, W, H);

        const bars = m.bars || 1;
        const total = bars * TICKS_PER_BAR;

        // Subtle beat lines
        c.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        c.lineWidth = 1;
        const beats = bars * 4;
        for (let b = 1; b < beats; b++) {
            const x = Math.round((b / beats) * W) + 0.5;
            c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke();
        }

        // Draw note events (12-semitone Y height x 8-octave color, fill scaled by val)
        const evs = Array.isArray(m.events) ? m.events : [];
        for (let i = 0; i < evs.length; i++) {
            const ev = evs[i];
            const semi = ((ev.midi - 24) % 12 + 12) % 12;
            const y = H - 3 - (semi / 11) * (H - 5);
            const x = (ev.tick / total) * W;
            const w = Math.min(Math.max(2, (ev.len / total) * W), W - x);
            const val = ev.val !== undefined ? Math.max(0, Math.min(1, ev.val)) : 1.0;
            const col = getOctColor(ev.midi);
            const boxH = 2.5;
            c.strokeStyle = col;
            c.lineWidth = 0.6;
            c.strokeRect(x, y, w, boxH);
            if (val > 0) {
                const fillH = boxH * val;
                c.fillStyle = col;
                c.fillRect(x, y + (boxH - fillH), w, fillH);
            }
        }

        // Playhead
        if (playTick >= 0) {
            const px = (playTick / total) * W;
            c.fillStyle = '#fde047';
            c.fillRect(px, 0, 1.5, H);
        }
    },

    renderModal: (m, ctx) => {
        ensureEventsNormalized(m);
        const uid = ctx?.id || m?.id || 'tl';
        const bars = m.bars || 1;
        const rate = m.rate ?? 1;
        const qTicks = m.quantize || 24;
        const jogMode = ['pitch', 'len', 'shift', 'value'].includes(m._jogMode) ? m._jogMode : 'pitch';
        const selIds = Array.isArray(m._selIds) ? m._selIds : [];
        const selectedEvents = m.events.filter(ev => selIds.includes(ev._id));
        const hasSel = selectedEvents.length > 0;
        const primaryEv = selectedEvents[0] || null;
        const statusText = buildStatusText(m);

        const contentWidthPct = bars * 100;
        const thumbWidthPct = Math.min(100, 100 / bars);
        const scrollRatio = Math.max(0, Math.min(1, m._scrollRatio || 0));
        const thumbLeftPct = scrollRatio * (100 - thumbWidthPct);

        const jogHint = jogMode === 'pitch'
            ? '±1 SEMI'
            : jogMode === 'len'
                ? 'NOTE LEN'
                : jogMode === 'value'
                    ? '0.00-1.00'
                    : '±1 TICK';

        return `
            <div id="tl-root-${uid}" class="flex flex-col gap-1.5 p-0.5 select-none touch-none w-full">
                <!-- Row 1: BAR, SPEED | Q, ALL -->
                <div class="flex items-center justify-between gap-1 pb-1 border-b border-slate-800">
                    <div class="flex items-center gap-1.5">
                        <label class="flex items-center gap-0.5">
                            <span class="text-[7px] font-mono font-bold text-slate-400">BAR</span>
                            <select id="tl-bars-${uid}" class="h-5 bg-slate-900 text-cyan-300 font-mono text-[7.5px] font-bold border border-slate-700 rounded px-1" title="Loop Bars">
                                ${[1, 2, 4, 8].map(b => `<option value="${b}" ${bars === b ? 'selected' : ''}>${b}</option>`).join('')}
                            </select>
                        </label>
                        <label class="flex items-center gap-0.5">
                            <span class="text-[7px] font-mono font-bold text-slate-400">SPEED</span>
                            <select id="tl-rate-${uid}" class="h-5 bg-slate-900 text-amber-300 font-mono text-[7.5px] font-bold border border-slate-700 rounded px-1" title="Playback Speed Rate">
                                ${RATE_OPTIONS.map(o => `<option value="${o.val}" ${Math.abs(o.val - rate) < 0.001 ? 'selected' : ''}>${o.label}</option>`).join('')}
                            </select>
                        </label>
                    </div>
                    <div class="flex items-center gap-1.5">
                        <label class="flex items-center gap-0.5">
                            <span class="text-[7px] font-mono font-bold text-slate-400">Q</span>
                            <select id="tl-q-${uid}" class="h-5 bg-slate-900 text-cyan-300 font-mono text-[7.5px] font-bold border border-slate-700 rounded px-1" title="Quantize">
                                ${QUANTIZE_OPTIONS.map(o => `<option value="${o.ticks}" ${qTicks === o.ticks ? 'selected' : ''}>${o.label}</option>`).join('')}
                            </select>
                        </label>
                        <button id="tl-all-${uid}" class="px-1.5 h-5 rounded text-[7.5px] font-mono font-bold border ${m.events.length > 0 && selectedEvents.length === m.events.length ? 'bg-amber-600 text-white border-amber-400' : 'bg-slate-900 hover:bg-slate-800 text-amber-300 border-slate-700'}" title="Select All Notes (Toggle)">ALL</button>
                        <button id="tl-undo-${uid}" class="px-1.5 h-5 rounded text-[7.5px] font-mono font-bold border ${Array.isArray(m._undoStack) && m._undoStack.length > 0 ? 'bg-slate-900 hover:bg-slate-800 text-cyan-300 border-slate-700' : 'bg-slate-950 text-slate-600 border-slate-800 cursor-not-allowed'}" title="戻る (Undo)" ${Array.isArray(m._undoStack) && m._undoStack.length > 0 ? '' : 'disabled'}>戻る</button>
                    </div>
                </div>

                <!-- Row 2: Status & Octave Legend -->
                <div class="flex items-center justify-between px-1.5 py-0.5 bg-slate-950/80 rounded border ${hasSel ? 'border-amber-500/70' : 'border-slate-800/80'} min-h-[22px] gap-1">
                    <span id="tl-status-${uid}" class="text-[8px] font-mono font-bold ${hasSel ? 'text-amber-300' : 'text-slate-500'} truncate">${statusText}</span>
                    <div class="flex items-center gap-0.5 shrink-0" title="Octave 1-8 Colors">
                        ${OCT_COLORS.map((col, idx) => `<span class="w-1.5 h-1.5 rounded-full" style="background:${col}; opacity:${primaryEv && Math.floor((primaryEv.midi - 24) / 12) === idx ? '1' : '0.35'}"></span>`).join('')}
                    </div>
                </div>

                <!-- Row 3: Single 1-Track Horizontal Timeline Lane (16-col default per bar) -->
                <div class="flex flex-col gap-1">
                    <!-- Scrollable Viewport -->
                    <div id="tl-viewport-${uid}" class="relative w-full h-[120px] bg-slate-950 border ${hasSel ? 'border-amber-500/60' : 'border-slate-700/90'} rounded overflow-x-auto overflow-y-hidden no-scrollbar cursor-crosshair touch-pan-x">
                        <div id="tl-lane-${uid}" class="relative h-full" style="width:${contentWidthPct}%;">
                            ${buildLaneGridAndNotesHtml(m, uid)}
                        </div>
                    </div>

                    <!-- Dedicated Horizontal Scrollbar / Minimap Bar -->
                    <div id="tl-scrollbar-${uid}" class="relative w-full h-5 bg-slate-950 border border-slate-700/80 rounded overflow-hidden cursor-ew-resize touch-none shadow-inner">
                        <div id="tl-minimap-${uid}" class="absolute inset-0 pointer-events-none">
                            ${buildScrollbarMinimapHtml(m)}
                        </div>
                        <div id="tl-scroll-playhead-${uid}" class="absolute top-0 bottom-0 w-[1.5px] bg-yellow-300 pointer-events-none hidden z-10"></div>
                        <div id="tl-scroll-thumb-${uid}" class="absolute top-0 bottom-0 bg-cyan-400/20 border border-cyan-400/80 rounded-[2px] pointer-events-none z-20"
                             style="left:${thumbLeftPct.toFixed(3)}%; width:${thumbWidthPct.toFixed(3)}%;"></div>
                    </div>
                </div>

                <!-- Row 4: Mode Switch (PITCH / LEN / SHIFT) + Oct + External Jog Dial -->
                <div class="flex flex-col gap-1 pt-1 border-t border-slate-800">
                    <div class="flex items-center justify-between gap-1">
                        <div class="flex gap-0.5">
                            ${[
                                { id: 'pitch', label: 'PITCH' },
                                { id: 'len', label: 'LEN' },
                                { id: 'shift', label: 'SHIFT' },
                                { id: 'value', label: 'VALUE' }
                            ].map(md => `<button class="tl-mode-btn px-2 h-5 rounded text-[7.5px] font-mono font-bold border ${jogMode === md.id ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-slate-900 text-slate-400 border-slate-700'}" data-mode="${md.id}">${md.label}</button>`).join('')}
                        </div>
                        <div class="flex gap-0.5">
                            <button id="tl-oct-dn-${uid}" class="px-1.5 h-5 rounded text-[7.5px] font-mono font-bold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700">-OCT</button>
                            <button id="tl-oct-up-${uid}" class="px-1.5 h-5 rounded text-[7.5px] font-mono font-bold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700">+OCT</button>
                        </div>
                    </div>
                    <!-- Horizontal Jog Dial Track -->
                    <div id="tl-jog-${uid}" class="relative h-9 rounded-lg bg-slate-950 border border-cyan-500/40 flex items-center justify-between px-2 cursor-ew-resize touch-none shadow-inner overflow-hidden">
                        <span class="text-[8px] font-mono text-slate-500 pointer-events-none">◀</span>
                        <span id="tl-jog-label-${uid}" class="text-[8px] font-mono font-bold text-cyan-300/90 tracking-widest pointer-events-none">
                            JOG · ${jogMode.toUpperCase()} (${jogHint})
                        </span>
                        <span class="text-[8px] font-mono text-slate-500 pointer-events-none">▶</span>
                    </div>
                </div>
            </div>`;
    },

    bindEvents: (m, ctx, cb) => {
        ensureEventsNormalized(m);
        const uid = ctx?.id || m?.id || 'tl';
        const root = document.getElementById(`tl-root-${uid}`) || document;
        const viewportEl = root.querySelector(`#tl-viewport-${uid}`);
        const laneEl = root.querySelector(`#tl-lane-${uid}`);
        const scrollbarEl = root.querySelector(`#tl-scrollbar-${uid}`);
        const thumbEl = root.querySelector(`#tl-scroll-thumb-${uid}`);
        const minimapEl = root.querySelector(`#tl-minimap-${uid}`);
        const statusEl = root.querySelector(`#tl-status-${uid}`);

        const getSelected = () => {
            const ids = Array.isArray(m._selIds) ? m._selIds : [];
            return m.events.filter(ev => ids.includes(ev._id));
        };

        const syncScrollFromRatio = () => {
            if (!viewportEl) return;
            const maxScroll = Math.max(0, viewportEl.scrollWidth - viewportEl.clientWidth);
            const ratio = Math.max(0, Math.min(1, m._scrollRatio || 0));
            viewportEl.scrollLeft = ratio * maxScroll;
            if (thumbEl) {
                const bars = m.bars || 1;
                const thumbW = Math.min(100, 100 / bars);
                thumbEl.style.width = `${thumbW.toFixed(3)}%`;
                thumbEl.style.left = `${(ratio * (100 - thumbW)).toFixed(3)}%`;
            }
        };

        const syncRatioFromViewport = () => {
            if (!viewportEl) return;
            const maxScroll = Math.max(0, viewportEl.scrollWidth - viewportEl.clientWidth);
            m._scrollRatio = maxScroll > 0 ? viewportEl.scrollLeft / maxScroll : 0;
            if (thumbEl) {
                const bars = m.bars || 1;
                const thumbW = Math.min(100, 100 / bars);
                thumbEl.style.left = `${(m._scrollRatio * (100 - thumbW)).toFixed(3)}%`;
            }
        };

        requestAnimationFrame(syncScrollFromRatio);
        viewportEl?.addEventListener('scroll', syncRatioFromViewport, { passive: true });

        const updateGridPanelCanvas = () => {
            const cvs = document.getElementById(`timeline-grid-canvas-${m.id}`);
            if (cvs) TIMELINE.drawGridCanvas(cvs, m, -1);
        };

        // Lightweight in-place DOM update (keeps jog pointer capture alive)
        const updateInPlace = () => {
            ensureEventsNormalized(m);
            if (laneEl) {
                laneEl.innerHTML = buildLaneGridAndNotesHtml(m, uid);
                bindNoteEvents();
            }
            if (minimapEl) minimapEl.innerHTML = buildScrollbarMinimapHtml(m);
            if (statusEl) statusEl.textContent = buildStatusText(m);
            updateGridPanelCanvas();
            cb();
        };

        const refresh = () => {
            ensureEventsNormalized(m);
            updateGridPanelCanvas();
            cb();
            ctx?.reRenderModal?.();
        };

        // Row 1 controls
        root.querySelector(`#tl-bars-${uid}`)?.addEventListener('change', (e) => {
            pushUndoSnapshot(m);
            m.bars = parseInt(e.target.value, 10) || 1;
            refresh();
        });
        root.querySelector(`#tl-q-${uid}`)?.addEventListener('change', (e) => {
            m.quantize = parseInt(e.target.value, 10) || 24;
            ctx?.reRenderModal?.();
        });
        root.querySelector(`#tl-rate-${uid}`)?.addEventListener('change', (e) => {
            m.rate = parseFloat(e.target.value) || 1;
            cb();
        });
        root.querySelector(`#tl-all-${uid}`)?.addEventListener('click', () => {
            if (m.events.length === 0) return;
            const cur = Array.isArray(m._selIds) ? m._selIds : [];
            if (cur.length === m.events.length) {
                m._selIds = [];
            } else {
                m._selIds = m.events.map(ev => ev._id);
            }
            ctx?.reRenderModal?.();
        });
        root.querySelector(`#tl-undo-${uid}`)?.addEventListener('click', () => {
            if (!Array.isArray(m._undoStack) || m._undoStack.length === 0) return;
            const snap = m._undoStack.pop();
            m.bars = snap.bars;
            m.events = snap.events;
            const validIds = new Set(m.events.map(ev => ev._id));
            m._selIds = (Array.isArray(m._selIds) ? m._selIds : []).filter(id => validIds.has(id));
            ctx?.ui?.showToast?.('1つ戻しました', 700);
            refresh();
        });

        // Row 4 mode & action buttons
        root.querySelectorAll('.tl-mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                m._jogMode = btn.dataset.mode;
                ctx?.reRenderModal?.();
            });
        });

        const transposeSelected = (deltaSemi) => {
            const sel = getSelected();
            if (sel.length === 0) return;
            pushUndoSnapshot(m);
            sel.forEach(ev => {
                ev.midi = Math.max(24, Math.min(119, ev.midi + deltaSemi));
                m._lastMidi = ev.midi;
            });
            refresh();
        };

        root.querySelector(`#tl-oct-dn-${uid}`)?.addEventListener('click', () => transposeSelected(-12));
        root.querySelector(`#tl-oct-up-${uid}`)?.addEventListener('click', () => transposeSelected(12));

        // =========================================================================
        // Note Selection (Yellow), Multi-Select by Tap, Tap-Selected-to-Delete,
        // Drag-Move & 800ms Hover-Copy (Mono 1-note-per-column enforced)
        // =========================================================================
        let dragState = null;

        const clearDragTimers = () => {
            if (dragState?.copyTimer) { clearTimeout(dragState.copyTimer); dragState.copyTimer = null; }
        };

        const evaluateDragValidity = (st) => {
            const candidates = st.items.map(item => ({
                tick: item.tick + st.deltaTick,
                len: item.len,
                midi: Math.max(24, Math.min(119, item.midi + st.deltaSemi)),
                val: item.ev.val !== undefined ? item.ev.val : 1.0
            }));
            const ignoreIds = st.dragMode === 'copy'
                ? new Set()
                : new Set(st.items.map(item => item.ev._id));
            st.isValid = isPlacementValid(m, candidates, ignoreIds);
            return candidates;
        };

        const renderDragGhosts = () => {
            const ghostLayer = laneEl?.querySelector(`#tl-ghost-layer-${uid}`);
            if (!ghostLayer) return;
            if (!dragState || !dragState.isDragging) {
                ghostLayer.innerHTML = '';
                return;
            }
            const total = (m.bars || 1) * TICKS_PER_BAR;
            const candidates = evaluateDragValidity(dragState);
            const isCopy = dragState.dragMode === 'copy';
            const cls = !dragState.isValid
                ? 'border border-rose-500 bg-rose-500/40 shadow-[0_0_8px_rgba(244,63,94,0.8)]'
                : isCopy
                    ? 'border border-emerald-400 bg-emerald-400/40 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                    : 'border border-cyan-300 bg-cyan-400/35 shadow-[0_0_8px_rgba(34,211,238,0.8)]';

            ghostLayer.innerHTML = candidates.map(c => {
                const clampedTick = Math.max(0, Math.min(total - 1, c.tick));
                const semi = ((c.midi - 24) % 12 + 12) % 12;
                const topPct = ((11 - semi) / 12) * 100;
                const hPct = 100 / 12;
                const leftPct = (clampedTick / total) * 100;
                const widthPct = Math.max(0.8, Math.min(100 - leftPct, (c.len / total) * 100));
                return `<div class="absolute rounded-[2px] ${cls}" style="left:${leftPct.toFixed(4)}%; width:${widthPct.toFixed(4)}%; top:${topPct.toFixed(3)}%; height:${hPct.toFixed(3)}%; min-width:8px;"></div>`;
            }).join('');

            if (statusEl && dragState.anchorItem) {
                if (!dragState.isValid) {
                    statusEl.textContent = '配置不可（同じ列に重複あり）';
                } else {
                    const tTick = Math.max(0, Math.min(total - 1, dragState.anchorItem.tick + dragState.deltaTick));
                    const tMidi = Math.max(24, Math.min(119, dragState.anchorItem.midi + dragState.deltaSemi));
                    const tag = isCopy ? 'COPY' : 'MOVE';
                    statusEl.textContent = `${tag} (${dragState.items.length}) → ${formatBeatPos(tTick)} ${UIHelpers.midiToNoteName(tMidi)}`;
                }
            }
        };

        const computeDragDelta = (clientX, clientY) => {
            if (!laneEl || !dragState) return { dTick: 0, dSemi: 0 };
            const rect = laneEl.getBoundingClientRect();
            const total = (m.bars || 1) * TICKS_PER_BAR;
            const q = m.quantize || 24;

            const dx = clientX - dragState.startX;
            const dy = clientY - dragState.startY;
            const rawDTick = (dx / rect.width) * total;
            const dTick = Math.round(rawDTick / q) * q;
            const dSemi = Math.round((-dy / rect.height) * 12);
            return { dTick, dSemi };
        };

        const onNoteDragMove = (e) => {
            if (!dragState) return;
            const dx = e.clientX - dragState.startX;
            const dy = e.clientY - dragState.startY;
            const distSq = dx * dx + dy * dy;

            // Start dragging when moved > 8px (uses current selection if included, else drags this note)
            if (!dragState.isDragging && distSq > 64) {
                let curSel = Array.isArray(m._selIds) ? m._selIds : [];
                if (!curSel.includes(dragState.evId)) {
                    curSel = [dragState.evId];
                    m._selIds = curSel;
                }
                const selEvents = m.events.filter(ev => curSel.includes(ev._id));
                const anchor = selEvents.find(ev => ev._id === dragState.evId) || selEvents[0];
                if (anchor) {
                    dragState.isDragging = true;
                    dragState.dragMode = 'move';
                    dragState.anchorItem = { ev: anchor, tick: anchor.tick, len: anchor.len, midi: anchor.midi };
                    dragState.items = selEvents.map(ev => ({ ev, tick: ev.tick, len: ev.len, midi: ev.midi }));
                    dragState.deltaTick = 0;
                    dragState.deltaSemi = 0;
                    dragState.lastTargetKey = null;
                    if (viewportEl) viewportEl.style.overflowX = 'hidden';
                }
            }

            if (dragState.isDragging) {
                e.preventDefault();
                const { dTick, dSemi } = computeDragDelta(e.clientX, e.clientY);
                const key = `${dTick}:${dSemi}`;
                if (dragState.lastTargetKey !== key) {
                    dragState.lastTargetKey = key;
                    dragState.deltaTick = dTick;
                    dragState.deltaSemi = dSemi;
                    if (dragState.dragMode !== 'move') dragState.dragMode = 'move';
                    if (dragState.copyTimer) {
                        clearTimeout(dragState.copyTimer);
                        dragState.copyTimer = null;
                    }
                    // 800ms hover at destination -> switch to COPY mode (same as GridSynth modules!)
                    if (dTick !== 0 || dSemi !== 0) {
                        dragState.copyTimer = setTimeout(() => {
                            if (dragState && dragState.isDragging) {
                                dragState.copyTimer = null;
                                dragState.dragMode = 'copy';
                                renderDragGhosts();
                                if (dragState.isValid) {
                                    if (navigator.vibrate) { try { navigator.vibrate(25); } catch (_) {} }
                                    ctx?.ui?.showToast?.('複製（コピー）モード', 900);
                                }
                            }
                        }, 800);
                    }
                    renderDragGhosts();
                }
            }
        };

        const onNoteDragUp = (e) => {
            if (!dragState) return;
            const st = dragState;
            clearDragTimers();
            dragState = null;
            window.removeEventListener('pointermove', onNoteDragMove);
            window.removeEventListener('pointerup', onNoteDragUp);
            window.removeEventListener('pointercancel', onNoteDragUp);
            if (viewportEl) viewportEl.style.overflowX = 'auto';

            if (st.isDragging) {
                const moved = st.deltaTick !== 0 || st.deltaSemi !== 0;
                const candidates = evaluateDragValidity(st);
                if (moved && st.isValid) {
                    pushUndoSnapshot(m);
                    if (st.dragMode === 'copy') {
                        candidates.forEach(c => {
                            m.events.push({
                                _id: genEventId(),
                                tick: c.tick,
                                len: c.len,
                                midi: c.midi,
                                val: c.val
                            });
                        });
                        ctx?.ui?.showToast?.(`${st.items.length}個コピーしました`, 900);
                    } else {
                        st.items.forEach((item, idx) => {
                            item.ev.tick = candidates[idx].tick;
                            item.ev.midi = candidates[idx].midi;
                        });
                        m._selIds = [];
                    }
                    refresh();
                } else {
                    // Invalid drop (overlap) or no move -> cancel cleanly
                    if (moved && !st.isValid) {
                        ctx?.ui?.showToast?.('同じ列には1つしか配置できません', 1000);
                    }
                    m._selIds = [];
                    renderDragGhosts();
                    ctx?.reRenderModal?.();
                }
                return;
            }

            // Tap on a note (short or long press treated identically):
            // - Already selected -> delete all selected notes (same as modules)
            // - Unselected -> add to selection (yellow highlight; tapping another builds multi-selection)
            const evId = st.evId;
            const cur = Array.isArray(m._selIds) ? m._selIds : [];
            if (cur.includes(evId)) {
                pushUndoSnapshot(m);
                const delCount = cur.length;
                m.events = m.events.filter(ev => !cur.includes(ev._id));
                m._selIds = [];
                ctx?.ui?.showToast?.(`ノートを削除しました (${delCount}個)`, 900);
                refresh();
                return;
            }

            m._selIds = [...cur, evId];
            const hit = m.events.find(ev => ev._id === evId);
            if (hit) {
                m._lastMidi = hit.midi;
                m._lastVal = hit.val !== undefined ? hit.val : 1.0;
            }
            ctx?.reRenderModal?.();
        };

        const bindNoteEvents = () => {
            if (!laneEl) return;
            laneEl.querySelectorAll('.tl-note').forEach(el => {
                const evId = el.dataset.evId;
                el.addEventListener('pointerdown', (e) => {
                    e.stopPropagation();
                    clearDragTimers();
                    dragState = {
                        evId,
                        startX: e.clientX,
                        startY: e.clientY,
                        isDragging: false,
                        dragMode: 'move',
                        items: [],
                        anchorItem: null,
                        deltaTick: 0,
                        deltaSemi: 0,
                        lastTargetKey: null,
                        copyTimer: null
                    };
                    window.addEventListener('pointermove', onNoteDragMove, { passive: false });
                    window.addEventListener('pointerup', onNoteDragUp);
                    window.addEventListener('pointercancel', onNoteDragUp);
                });
            });
        };
        bindNoteEvents();

        // Tap empty lane:
        // - If any notes are selected -> clear selection
        // - Otherwise -> add quantized note (unselected so consecutive taps keep adding)
        if (laneEl) {
            let downX = 0, downY = 0, downScroll = 0;
            laneEl.addEventListener('pointerdown', (e) => {
                if (e.target.closest('.tl-note')) return;
                downX = e.clientX;
                downY = e.clientY;
                downScroll = viewportEl ? viewportEl.scrollLeft : 0;
            });
            laneEl.addEventListener('pointerup', (e) => {
                if (e.target.closest('.tl-note')) return;
                const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
                const scrolled = viewportEl ? Math.abs(viewportEl.scrollLeft - downScroll) : 0;
                if (moved > 8 || scrolled > 6) return;

                if (Array.isArray(m._selIds) && m._selIds.length > 0) {
                    m._selIds = [];
                    ctx?.reRenderModal?.();
                    return;
                }

                const rect = laneEl.getBoundingClientRect();
                const relX = Math.max(0, Math.min(0.9999, (e.clientX - rect.left) / rect.width));
                const relY = Math.max(0, Math.min(0.9999, (e.clientY - rect.top) / rect.height));

                const total = (m.bars || 1) * TICKS_PER_BAR;
                const q = m.quantize || 24;
                const tick = Math.floor((relX * total) / q) * q;
                if (!isPlacementValid(m, [{ tick, len: q }])) {
                    ctx?.ui?.showToast?.('同じ列には1つしか配置できません', 900);
                    return;
                }
                const semi = 11 - Math.floor(relY * 12);
                const baseOct = Math.floor(((m._lastMidi ?? 36) - 24) / 12);
                const midi = Math.max(24, Math.min(119, 24 + baseOct * 12 + semi));

                pushUndoSnapshot(m);
                const newEv = {
                    _id: genEventId(),
                    tick,
                    len: q,
                    midi,
                    val: m._lastVal !== undefined ? m._lastVal : 1.0
                };
                m.events.push(newEv);
                m._lastMidi = midi;
                m._selIds = [];
                refresh();
            });
        }

        // Dedicated Horizontal Scrollbar / Minimap Drag
        if (scrollbarEl) {
            let sbActive = false;
            const updateScrollFromClientX = (clientX) => {
                const rect = scrollbarEl.getBoundingClientRect();
                const bars = m.bars || 1;
                const thumbFrac = Math.min(1, 1 / bars);
                if (thumbFrac >= 1) {
                    m._scrollRatio = 0;
                    syncScrollFromRatio();
                    return;
                }
                const relX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
                const centered = (relX - thumbFrac * 0.5) / (1 - thumbFrac);
                m._scrollRatio = Math.max(0, Math.min(1, centered));
                syncScrollFromRatio();
            };

            const onSbMove = (e) => {
                if (!sbActive) return;
                e.preventDefault();
                updateScrollFromClientX(e.clientX);
            };
            const onSbUp = (e) => {
                if (!sbActive) return;
                sbActive = false;
                window.removeEventListener('pointermove', onSbMove);
                window.removeEventListener('pointerup', onSbUp);
                window.removeEventListener('pointercancel', onSbUp);
                try { scrollbarEl.releasePointerCapture(e.pointerId); } catch (_) {}
            };
            scrollbarEl.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                sbActive = true;
                updateScrollFromClientX(e.clientX);
                try { scrollbarEl.setPointerCapture(e.pointerId); } catch (_) {}
                window.addEventListener('pointermove', onSbMove, { passive: false });
                window.addEventListener('pointerup', onSbUp);
                window.addEventListener('pointercancel', onSbUp);
            });
        }

        // External Jog Dial (horizontal drag - in-place updates so drag never drops)
        const jogEl = root.querySelector(`#tl-jog-${uid}`);
        if (jogEl) {
            let active = false, lastX = 0, accumPx = 0, jogUndoSaved = false;
            const stepPx = 12;

            const applyJogSteps = (steps) => {
                if (steps === 0) return;
                const sel = getSelected();
                if (sel.length === 0) return;
                if (!jogUndoSaved) {
                    pushUndoSnapshot(m);
                    jogUndoSaved = true;
                }
                const mode = ['pitch', 'len', 'shift', 'value'].includes(m._jogMode) ? m._jogMode : 'pitch';
                const total = (m.bars || 1) * TICKS_PER_BAR;

                if (mode === 'pitch') {
                    sel.forEach(ev => {
                        ev.midi = Math.max(24, Math.min(119, ev.midi + steps));
                        m._lastMidi = ev.midi;
                    });
                } else if (mode === 'len') {
                    sel.forEach(ev => {
                        let curIdx = LEN_PRESETS.findIndex(p => p.ticks >= ev.len);
                        if (curIdx === -1) curIdx = LEN_PRESETS.length - 1;
                        const nextIdx = Math.max(0, Math.min(LEN_PRESETS.length - 1, curIdx + steps));
                        ev.len = Math.min(total, LEN_PRESETS[nextIdx].ticks);
                    });
                } else if (mode === 'value') {
                    sel.forEach(ev => {
                        const curV = ev.val !== undefined ? ev.val : 1.0;
                        const nextV = Math.max(0, Math.min(1, Math.round((curV + steps * 0.05) * 100) / 100));
                        ev.val = nextV;
                        m._lastVal = nextV;
                    });
                } else if (mode === 'shift') {
                    sel.forEach(ev => {
                        ev.tick = ((ev.tick + steps) % total + total) % total;
                    });
                }
                updateInPlace();
            };

            const onMove = (e) => {
                if (!active) return;
                e.preventDefault();
                accumPx += (e.clientX - lastX);
                lastX = e.clientX;
                const steps = Math.trunc(accumPx / stepPx);
                if (steps !== 0) {
                    accumPx -= steps * stepPx;
                    applyJogSteps(steps);
                }
            };
            const onUp = (e) => {
                if (!active) return;
                active = false;
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', onUp);
                try { jogEl.releasePointerCapture(e.pointerId); } catch (_) {}
                if (jogUndoSaved) {
                    ctx?.reRenderModal?.();
                }
            };
            jogEl.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                active = true;
                jogUndoSaved = false;
                lastX = e.clientX;
                accumPx = 0;
                try { jogEl.setPointerCapture(e.pointerId); } catch (_) {}
                window.addEventListener('pointermove', onMove, { passive: false });
                window.addEventListener('pointerup', onUp);
                window.addEventListener('pointercancel', onUp);
            });
        }
    },

    updateLive: (cell, data, isPlaying, modalEl, m) => {
        const playTick = (isPlaying && data) ? (data.tick ?? 0) : -1;
        const gridCanvas = cell?.querySelector(`#timeline-grid-canvas-${m.id}`);
        if (gridCanvas) {
            TIMELINE.drawGridCanvas(gridCanvas, m, playTick);
        }

        if (modalEl) {
            const uid = m.id;
            const total = (m.bars || 1) * TICKS_PER_BAR;
            const lanePh = modalEl.querySelector(`#tl-playhead-${uid}`);
            const barPh = modalEl.querySelector(`#tl-scroll-playhead-${uid}`);
            if (isPlaying && playTick >= 0) {
                const pct = `${((playTick / total) * 100).toFixed(3)}%`;
                if (lanePh) { lanePh.classList.remove('hidden'); lanePh.style.left = pct; }
                if (barPh) { barPh.classList.remove('hidden'); barPh.style.left = pct; }
            } else {
                if (lanePh) lanePh.classList.add('hidden');
                if (barPh) barPh.classList.add('hidden');
            }
        }
    }
};

export const timelineDefs = { TIMELINE };
