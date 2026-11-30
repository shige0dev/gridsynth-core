// src/modules/defs/timeline.js
// TIMELINE - 96 PPQ (384 ticks/bar) Event-List Sequencer with 12-semitone x 8-octave color lanes & external jog
import { UIHelpers } from '../../ui/helpers.js';

const PPQ = 96;
const TICKS_PER_BAR = PPQ * 4; // 384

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

const QUANTIZE_OPTIONS = [
    { label: '1/4', ticks: 96 },
    { label: '1/8', ticks: 48 },
    { label: '1/16', ticks: 24 },
    { label: '1/32', ticks: 12 },
    { label: '1/8T', ticks: 32 },
    { label: '1/16T', ticks: 16 }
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
    const beat = Math.floor(remBar / PPQ) + 1;
    const sub = remBar % PPQ;
    return `B${bar}.${beat}+${String(sub).padStart(2, '0')}`;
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
    });
    m.events.sort((a, b) => a.tick - b.tick);
}

export const TIMELINE = {
    color: 'cyan',
    defaults: () => ({
        type: 'TIMELINE',
        bars: 1,
        quantize: 24, // 1/16 (96 PPQ)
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
            { port: 'reset_in', pin: 4, color: 'bg-orange-500' }
        ],
        out: [
            { port: 'gate_out', pin: 10, color: 'bg-red-500' },
            { port: 'cv_out', pin: 11, color: 'bg-yellow-400' },
            { port: 'eos_out', pin: 12, color: 'bg-amber-500' }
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

        // Draw note events (12-semitone Y height x 8-octave color)
        const evs = Array.isArray(m.events) ? m.events : [];
        for (let i = 0; i < evs.length; i++) {
            const ev = evs[i];
            const semi = ((ev.midi - 24) % 12 + 12) % 12;
            const y = H - 3 - (semi / 11) * (H - 5);
            const x = (ev.tick / total) * W;
            const w = Math.max(2, (ev.len / total) * W);
            c.fillStyle = getOctColor(ev.midi);
            c.fillRect(x, y, Math.min(w, W - x), 2.5);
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
        const curBar = Math.max(0, Math.min(bars - 1, m._viewBar || 0));
        m._viewBar = curBar;
        const qTicks = m.quantize || 24;
        const jogMode = m._jogMode || 'pitch'; // 'pitch' | 'len' | 'shift'
        const selIds = Array.isArray(m._selIds) ? m._selIds : [];
        const isGroup = Boolean(m._groupMode);
        const selectedEvents = m.events.filter(ev => selIds.includes(ev._id));
        const primaryEv = selectedEvents[0] || null;

        let statusText = 'TAP LANE TO ADD NOTE';
        if (isGroup && selectedEvents.length > 0) {
            statusText = `GROUP: ${selectedEvents.length} NOTES`;
        } else if (primaryEv) {
            statusText = `${formatBeatPos(primaryEv.tick)} | ${UIHelpers.midiToNoteName(primaryEv.midi)} | ${formatLenLabel(primaryEv.len)}`;
        }

        // Build 4 beat rows for current bar
        const barStart = curBar * TICKS_PER_BAR;
        const beatRowsHtml = [0, 1, 2, 3].map(beatIdx => {
            const rowStart = barStart + beatIdx * PPQ;
            const rowEnd = rowStart + PPQ;

            // Grid guide lines according to quantize
            const gridDivs = Math.max(1, Math.round(PPQ / Math.min(PPQ, qTicks)));
            let gridLinesHtml = '';
            for (let g = 1; g < gridDivs; g++) {
                const leftPct = (g / gridDivs) * 100;
                gridLinesHtml += `<div class="absolute top-0 bottom-0 border-l border-slate-800/80 pointer-events-none" style="left:${leftPct.toFixed(2)}%"></div>`;
            }

            // Events starting inside this beat row
            const rowEvs = m.events.filter(ev => ev.tick >= rowStart && ev.tick < rowEnd);
            const notesHtml = rowEvs.map(ev => {
                const semi = ((ev.midi - 24) % 12 + 12) % 12;
                const bottomPct = 8 + (semi / 11) * 82; // 12 vertical slots
                const leftPct = ((ev.tick - rowStart) / PPQ) * 100;
                const widthPct = Math.max(6, Math.min(100 - leftPct, (ev.len / PPQ) * 100));
                const color = getOctColor(ev.midi);
                const isSel = selIds.includes(ev._id);
                return `
                    <div class="tl-note absolute flex items-center cursor-pointer transition-transform ${isSel ? 'z-20' : 'z-10'}"
                         data-ev-id="${ev._id}"
                         style="left:${leftPct.toFixed(2)}%; width:${widthPct.toFixed(2)}%; bottom:${bottomPct.toFixed(1)}%; height:14px; transform:translateY(50%);">
                        <div class="w-full h-[4px] rounded-xs ${isSel ? 'ring-2 ring-white shadow-[0_0_8px_rgba(255,255,255,0.85)]' : ''}"
                             style="background:${color};"></div>
                    </div>`;
            }).join('');

            return `
                <div class="flex items-center gap-1">
                    <span class="w-4 text-[7.5px] font-mono font-bold text-slate-500 text-right shrink-0">${curBar + 1}.${beatIdx + 1}</span>
                    <div class="tl-beat-lane relative flex-1 h-10 bg-slate-950/90 border border-slate-800 rounded overflow-hidden cursor-crosshair touch-none"
                         data-beat-idx="${beatIdx}">
                        <!-- Center F# guide line -->
                        <div class="absolute left-0 right-0 top-1/2 border-t border-slate-800/60 pointer-events-none"></div>
                        ${gridLinesHtml}
                        ${notesHtml}
                        <div class="tl-playhead absolute top-0 bottom-0 w-[2px] bg-yellow-300 shadow-[0_0_6px_#fde047] pointer-events-none hidden z-30" data-playhead-beat="${beatIdx}"></div>
                    </div>
                </div>`;
        }).join('');

        return `
            <div id="tl-root-${uid}" class="flex flex-col gap-1.5 p-0.5 select-none touch-none w-full">
                <!-- Row 1: BARS, Q, CLR -->
                <div class="flex items-center justify-between gap-1 pb-1 border-b border-slate-800">
                    <div class="flex items-center gap-1">
                        <span class="text-[7px] font-mono font-bold text-slate-400">BAR</span>
                        <div class="flex gap-0.5">
                            ${[1, 2, 4, 8].map(b => `<button class="tl-bars-btn px-1.5 h-5 rounded text-[7.5px] font-mono font-bold border ${bars === b ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-slate-900 text-slate-400 border-slate-700'}" data-bars="${b}">${b}</button>`).join('')}
                        </div>
                    </div>
                    <div class="flex items-center gap-1">
                        <span class="text-[7px] font-mono font-bold text-slate-400">Q</span>
                        <select id="tl-q-${uid}" class="h-5 bg-slate-900 text-cyan-300 font-mono text-[7.5px] font-bold border border-slate-700 rounded px-1">
                            ${QUANTIZE_OPTIONS.map(o => `<option value="${o.ticks}" ${qTicks === o.ticks ? 'selected' : ''}>${o.label}</option>`).join('')}
                        </select>
                        <button id="tl-clr-${uid}" class="px-1.5 h-5 rounded text-[7.5px] font-mono font-bold bg-slate-900 hover:bg-rose-950 text-rose-400 border border-slate-700">CLR</button>
                    </div>
                </div>

                ${bars > 1 ? `
                <div class="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
                    ${Array.from({ length: bars }, (_, b) => `<button class="tl-bar-tab flex-1 h-4 rounded text-[7.5px] font-mono font-bold border ${curBar === b ? 'bg-cyan-950 text-cyan-300 border-cyan-500' : 'bg-slate-900 text-slate-500 border-slate-800'}" data-bar="${b}">B${b + 1}</button>`).join('')}
                </div>` : ''}

                <!-- Row 2: Status & Group Badge -->
                <div class="flex items-center justify-between px-1.5 py-0.5 bg-slate-950/80 rounded border border-slate-800/80 min-h-[22px]">
                    <span id="tl-status-${uid}" class="text-[8.5px] font-mono font-bold ${primaryEv ? 'text-cyan-300' : 'text-slate-500'} truncate">${statusText}</span>
                    <div class="flex items-center gap-1 shrink-0">
                        ${isGroup ? `<button id="tl-group-done-${uid}" class="px-1.5 py-0.5 rounded text-[7px] font-bold bg-amber-600 text-white border border-amber-400">GROUP OFF</button>` : ''}
                        <div class="flex items-center gap-0.5" title="Octave 1-8 Colors">
                            ${OCT_COLORS.map((col, idx) => `<span class="w-1.5 h-1.5 rounded-full" style="background:${col}; opacity:${primaryEv && Math.floor((primaryEv.midi - 24) / 12) === idx ? '1' : '0.35'}"></span>`).join('')}
                        </div>
                    </div>
                </div>

                <!-- Row 3: 4 Beat Lanes (1 Bar = 384 ticks) -->
                <div class="flex flex-col gap-1">
                    ${beatRowsHtml}
                </div>

                <!-- Row 4: Mode Switch + External Jog Dial + DUP/DEL -->
                <div class="flex flex-col gap-1 pt-1 border-t border-slate-800">
                    <div class="flex items-center justify-between gap-1">
                        <div class="flex gap-0.5">
                            ${[
                                { id: 'pitch', label: 'PITCH' },
                                { id: 'len', label: 'LEN' },
                                { id: 'shift', label: 'SHIFT' }
                            ].map(md => `<button class="tl-mode-btn px-2 h-5 rounded text-[7.5px] font-mono font-bold border ${jogMode === md.id ? 'bg-cyan-600 text-white border-cyan-400' : 'bg-slate-900 text-slate-400 border-slate-700'}" data-mode="${md.id}">${md.label}</button>`).join('')}
                        </div>
                        <div class="flex gap-0.5">
                            <button id="tl-oct-dn-${uid}" class="px-1.5 h-5 rounded text-[7.5px] font-mono font-bold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700">-OCT</button>
                            <button id="tl-oct-up-${uid}" class="px-1.5 h-5 rounded text-[7.5px] font-mono font-bold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700">+OCT</button>
                            <button id="tl-dup-${uid}" class="px-1.5 h-5 rounded text-[7.5px] font-mono font-bold bg-slate-900 hover:bg-emerald-950 text-emerald-300 border border-slate-700">DUP</button>
                            <button id="tl-del-${uid}" class="px-1.5 h-5 rounded text-[7.5px] font-mono font-bold bg-slate-900 hover:bg-rose-950 text-rose-400 border border-slate-700">DEL</button>
                        </div>
                    </div>
                    <!-- Horizontal Jog Dial Track -->
                    <div id="tl-jog-${uid}" class="relative h-9 rounded-lg bg-slate-950 border border-cyan-500/40 flex items-center justify-between px-2 cursor-ew-resize touch-none shadow-inner overflow-hidden">
                        <span class="text-[8px] font-mono text-slate-500 pointer-events-none">◀</span>
                        <span class="text-[8px] font-mono font-bold text-cyan-300/90 tracking-widest pointer-events-none">
                            JOG · ${jogMode.toUpperCase()} (${jogMode === 'pitch' ? '±1 SEMI' : jogMode === 'len' ? 'NOTE VAL' : '±1 TICK'})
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
        const refresh = () => {
            ensureEventsNormalized(m);
            cb();
            ctx?.reRenderModal?.();
        };

        const getSelected = () => {
            const ids = Array.isArray(m._selIds) ? m._selIds : [];
            return m.events.filter(ev => ids.includes(ev._id));
        };

        // Row 1 controls
        root.querySelectorAll('.tl-bars-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                m.bars = parseInt(btn.dataset.bars, 10) || 1;
                if ((m._viewBar || 0) >= m.bars) m._viewBar = m.bars - 1;
                refresh();
            });
        });
        root.querySelectorAll('.tl-bar-tab').forEach(btn => {
            btn.addEventListener('click', () => {
                m._viewBar = parseInt(btn.dataset.bar, 10) || 0;
                ctx?.reRenderModal?.();
            });
        });
        root.querySelector(`#tl-q-${uid}`)?.addEventListener('change', (e) => {
            m.quantize = parseInt(e.target.value, 10) || 24;
            ctx?.reRenderModal?.();
        });
        root.querySelector(`#tl-clr-${uid}`)?.addEventListener('click', () => {
            const barStart = (m._viewBar || 0) * TICKS_PER_BAR;
            const barEnd = barStart + TICKS_PER_BAR;
            m.events = m.events.filter(ev => ev.tick < barStart || ev.tick >= barEnd);
            m._selIds = [];
            m._groupMode = false;
            refresh();
        });
        root.querySelector(`#tl-group-done-${uid}`)?.addEventListener('click', () => {
            m._groupMode = false;
            ctx?.reRenderModal?.();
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
            sel.forEach(ev => {
                ev.midi = Math.max(24, Math.min(119, ev.midi + deltaSemi));
                m._lastMidi = ev.midi;
            });
            refresh();
        };

        root.querySelector(`#tl-oct-dn-${uid}`)?.addEventListener('click', () => transposeSelected(-12));
        root.querySelector(`#tl-oct-up-${uid}`)?.addEventListener('click', () => transposeSelected(12));

        root.querySelector(`#tl-dup-${uid}`)?.addEventListener('click', () => {
            const sel = getSelected();
            if (sel.length === 0) return;
            const total = (m.bars || 1) * TICKS_PER_BAR;
            const newIds = [];
            sel.forEach(ev => {
                const nextTick = (ev.tick + ev.len) % total;
                const dup = { _id: genEventId(), tick: nextTick, len: ev.len, midi: ev.midi };
                m.events.push(dup);
                newIds.push(dup._id);
            });
            m._selIds = newIds;
            refresh();
        });

        root.querySelector(`#tl-del-${uid}`)?.addEventListener('click', () => {
            const ids = Array.isArray(m._selIds) ? m._selIds : [];
            if (ids.length === 0) return;
            m.events = m.events.filter(ev => !ids.includes(ev._id));
            m._selIds = [];
            m._groupMode = false;
            refresh();
        });

        // Note tap & long-press group selection
        root.querySelectorAll('.tl-note').forEach(el => {
            const evId = el.dataset.evId;
            let lpTimer = null, didLp = false;
            el.addEventListener('pointerdown', (e) => {
                e.stopPropagation();
                didLp = false;
                lpTimer = setTimeout(() => {
                    didLp = true;
                    m._groupMode = true;
                    const cur = new Set(Array.isArray(m._selIds) ? m._selIds : []);
                    cur.add(evId);
                    m._selIds = Array.from(cur);
                    ctx?.reRenderModal?.();
                }, 350);
            });
            const clearLp = () => { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } };
            el.addEventListener('pointerleave', clearLp);
            el.addEventListener('pointercancel', clearLp);
            el.addEventListener('pointerup', (e) => {
                e.stopPropagation();
                clearLp();
                if (didLp) return;
                if (m._groupMode) {
                    const cur = new Set(Array.isArray(m._selIds) ? m._selIds : []);
                    if (cur.has(evId)) cur.delete(evId); else cur.add(evId);
                    m._selIds = Array.from(cur);
                } else {
                    m._selIds = [evId];
                }
                const hit = m.events.find(ev => ev._id === evId);
                if (hit) m._lastMidi = hit.midi;
                ctx?.reRenderModal?.();
            });
        });

        // Empty lane tap -> add quantized note
        root.querySelectorAll('.tl-beat-lane').forEach(lane => {
            lane.addEventListener('pointerdown', (e) => {
                if (e.target.closest('.tl-note')) return;
                const rect = lane.getBoundingClientRect();
                const relX = Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width));
                const beatIdx = parseInt(lane.dataset.beatIdx, 10) || 0;
                const q = m.quantize || 24;
                const rawTickInBeat = Math.floor((relX * PPQ) / q) * q;
                const tick = (m._viewBar || 0) * TICKS_PER_BAR + beatIdx * PPQ + rawTickInBeat;

                const newEv = {
                    _id: genEventId(),
                    tick,
                    len: q,
                    midi: m._lastMidi ?? 36
                };
                m.events.push(newEv);
                m._selIds = [newEv._id];
                m._groupMode = false;
                refresh();
            });
        });

        // External Jog Dial (horizontal drag)
        const jogEl = root.querySelector(`#tl-jog-${uid}`);
        if (jogEl) {
            let active = false, lastX = 0, accumPx = 0;
            const stepPx = 14;
            const applyJogSteps = (steps) => {
                if (steps === 0) return;
                const sel = getSelected();
                if (sel.length === 0) return;
                const mode = m._jogMode || 'pitch';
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
                } else if (mode === 'shift') {
                    sel.forEach(ev => {
                        ev.tick = ((ev.tick + steps) % total + total) % total;
                    });
                }
                refresh();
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
            };
            jogEl.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                active = true;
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
            const viewBar = m._viewBar || 0;
            const barStart = viewBar * TICKS_PER_BAR;
            const barEnd = barStart + TICKS_PER_BAR;
            const inBar = isPlaying && playTick >= barStart && playTick < barEnd;
            const activeBeat = inBar ? Math.floor((playTick - barStart) / PPQ) : -1;
            const beatPct = inBar ? (((playTick - barStart) % PPQ) / PPQ) * 100 : 0;

            modalEl.querySelectorAll('[data-playhead-beat]').forEach(ph => {
                const bIdx = parseInt(ph.dataset.playheadBeat, 10);
                if (bIdx === activeBeat) {
                    ph.classList.remove('hidden');
                    ph.style.left = `${beatPct.toFixed(2)}%`;
                } else {
                    ph.classList.add('hidden');
                }
            });
        }
    }
};

export const timelineDefs = { TIMELINE };
