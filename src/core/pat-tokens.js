// src/core/pat-tokens.js
// Token tree (AST) parser, serializer, and manipulation utilities for PAT modules

import { noteToCv, NOTE_SEMITONES } from './musical.js';

const SEMITONE_NOTES = ['c', 'c#', 'd', 'eb', 'e', 'f', 'f#', 'g', 'ab', 'a', 'bb', 'b'];

export function noteToMidiNum(noteStr) {
    if (!noteStr) return 48;
    const s = String(noteStr).trim().toLowerCase();
    const semi = NOTE_SEMITONES[s.slice(0, s.length > 2 && (s[1] === '#' || s[1] === 'b') ? 2 : 1)];
    if (semi === undefined) return 48;
    const oct = parseInt(s.slice(s.length > 2 && (s[1] === '#' || s[1] === 'b') ? 2 : 1), 10);
    return ((isNaN(oct) ? 2 : oct) + 1) * 12 + semi;
}

export function midiNumToNote(midi) {
    const m = Math.max(12, Math.min(108, Math.round(midi)));
    const oct = Math.floor(m / 12) - 1;
    const semi = ((m % 12) + 12) % 12;
    return `${SEMITONE_NOTES[semi]}${oct}`;
}

let nextTokenId = 1;
export const genTokenId = () => 't_' + (nextTokenId++);

export function walkTokens(list, fn) {
    const res = [];
    for (const node of list) {
        const out = fn(node);
        if (out === null) continue;
        if (Array.isArray(out)) res.push(...out);
        else {
            if (node.children) node.children = walkTokens(node.children, fn);
            res.push(out || node);
        }
    }
    return res;
}

export function findTokens(list, predicate) {
    const res = [];
    function traverse(nodes) {
        for (const n of nodes) {
            if (predicate(n)) res.push(n);
            if (n.children) traverse(n.children);
        }
    }
    traverse(list);
    return res;
}

export function parsePatternToTokens(str) {
    if (!str || typeof str !== 'string') return [];
    const s = str.trim();
    if (!s) return [];

    let i = 0;
    const len = s.length;

    function parseTokensList(endChars = '') {
        const list = [];
        while (i < len) {
            while (i < len && /\s/.test(s[i])) i++;
            if (i >= len) break;
            if (endChars && endChars.includes(s[i])) break;

            if (s[i] === '[' || s[i] === '<') {
                const isAngle = s[i] === '<';
                const closeChar = isAngle ? '>' : ']';
                i++;
                const children = parseTokensList(closeChar);
                if (i < len && s[i] === closeChar) i++;

                // Check if any child was a pipe '|' or if children form a choice
                const hasPipe = children.some(c => c.type === 'pipe');
                let groupType = isAngle ? 'angle' : 'bracket';
                let filteredChildren = children;

                if (hasPipe) {
                    groupType = 'choice';
                    filteredChildren = children.filter(c => c.type !== 'pipe');
                }

                const groupNode = {
                    id: genTokenId(),
                    type: 'group',
                    groupType,
                    children: filteredChildren
                };
                parseModifiers(groupNode);
                list.push(groupNode);
            } else if (s[i] === ']' || s[i] === '>') {
                i++;
            } else if (s[i] === '|') {
                i++;
                list.push({ id: genTokenId(), type: 'pipe' });
            } else {
                let atomStr = '';
                while (i < len && !/\s/.test(s[i]) && s[i] !== '[' && s[i] !== ']' && s[i] !== '<' && s[i] !== '>' && s[i] !== '|') {
                    atomStr += s[i];
                    i++;
                }
                if (atomStr) {
                    list.push(parseAtomicToken(atomStr));
                }
            }
        }
        return list;
    }

    function parseModifiers(node) {
        while (i < len) {
            if (s[i] === '!' && /\d/.test(s[i + 1])) {
                i++;
                let num = '';
                while (i < len && /\d/.test(s[i])) { num += s[i]; i++; }
                node.repeat = parseInt(num, 10);
            } else if (s[i] === '*' && /\d/.test(s[i + 1])) {
                i++;
                let num = '';
                while (i < len && /\d/.test(s[i])) { num += s[i]; i++; }
                node.subdiv = parseInt(num, 10);
            } else if (s[i] === '/' && /\d/.test(s[i + 1])) {
                i++;
                let num = '';
                while (i < len && /\d/.test(s[i])) { num += s[i]; i++; }
                node.slowdown = parseInt(num, 10);
            } else if (s[i] === '?' && /[\d.]/.test(s[i + 1])) {
                i++;
                let p = '';
                while (i < len && /[\d.]/.test(s[i])) { p += s[i]; i++; }
                node.prob = parseFloat(p);
            } else if (s[i] === '?') {
                i++;
                node.prob = 0.5;
            } else {
                break;
            }
        }
    }

    function parseAtomicToken(raw) {
        let base = raw;
        let repeat, subdiv, slowdown, prob;

        const probMatch = base.match(/\?([0-9.]+)?$/);
        if (probMatch) {
            prob = probMatch[1] !== undefined ? parseFloat(probMatch[1]) : 0.5;
            base = base.slice(0, probMatch.index);
        }

        const repMatch = base.match(/!(\d+)$/);
        if (repMatch) {
            repeat = parseInt(repMatch[1], 10);
            base = base.slice(0, repMatch.index);
        }

        const slowMatch = base.match(/\/(\d+)$/);
        if (slowMatch) {
            slowdown = parseInt(slowMatch[1], 10);
            base = base.slice(0, slowMatch.index);
        }

        const multMatch = base.match(/\*(\d+)$/);
        if (multMatch) {
            subdiv = parseInt(multMatch[1], 10);
            base = base.slice(0, multMatch.index);
        }

        const isRest = base === '~' || base === '-' || base === '_' || !base;
        return {
            id: genTokenId(),
            type: isRest ? 'rest' : 'note',
            val: isRest ? '~' : base.toLowerCase(),
            repeat,
            subdiv,
            slowdown,
            prob
        };
    }

    return parseTokensList();
}

export function tokensToPattern(tokens) {
    if (!tokens || !tokens.length) return '~';

    function serializeNode(n) {
        let res = '';
        if (n.type === 'group') {
            const isAngle = n.groupType === 'angle';
            const isChoice = n.groupType === 'choice';
            const open = isAngle ? '<' : '[';
            const close = isAngle ? '>' : ']';
            const separator = isChoice ? ' | ' : ' ';
            const childStr = (n.children || []).map(serializeNode).join(separator);
            res = `${open}${childStr}${close}`;
        } else if (n.type === 'rest') {
            res = '~';
        } else {
            res = n.val || 'c2';
        }

        if (n.subdiv && n.subdiv > 1) res += `*${n.subdiv}`;
        if (n.slowdown && n.slowdown > 1) res += `/${n.slowdown}`;
        if (n.repeat && n.repeat > 1) res += `!${n.repeat}`;
        if (n.prob !== undefined && n.prob < 1.0) {
            res += n.prob === 0.5 ? '?' : `?${n.prob}`;
        }
        return res;
    }

    return tokens.map(serializeNode).join(' ');
}

export const MODIFIER_KEYS = ['subdiv', 'slowdown', 'repeat', 'prob'];

export function clearTokenModifiers(node) {
    let cleared = false;
    for (const k of MODIFIER_KEYS) {
        if (node[k] !== undefined) {
            delete node[k];
            cleared = true;
        }
    }
    return cleared;
}

export function getAdjacentGroup(tokens, selectedIds) {
    if (!selectedIds || selectedIds.size < 2) return null;
    let result = null;

    function searchList(list) {
        const indices = [];
        for (let i = 0; i < list.length; i++) {
            if (selectedIds.has(list[i].id)) indices.push(i);
        }
        if (indices.length === selectedIds.size) {
            let contiguous = true;
            for (let j = 0; j < indices.length; j++) {
                if (indices[j] !== indices[0] + j) {
                    contiguous = false;
                    break;
                }
            }
            if (contiguous) {
                result = { list, start: indices[0], end: indices[indices.length - 1] };
                return true;
            }
        }
        for (const node of list) {
            if (node.children && searchList(node.children)) return true;
        }
        return false;
    }

    searchList(tokens);
    return result;
}

export function groupTokens(tokens, selectedIds, groupType) {
    const adj = getAdjacentGroup(tokens, selectedIds);
    if (!adj) return null;
    const { list, start, end } = adj;
    const newGroup = {
        id: genTokenId(),
        type: 'group',
        groupType,
        children: list.slice(start, end + 1)
    };
    list.splice(start, end - start + 1, newGroup);
    return newGroup;
}

export function moveTokenNode(tokens, sourceId, targetId, insertPos = 'after', isInsideGroup = false) {
    if (!sourceId || !targetId || sourceId === targetId) return tokens;

    let sourceNode = null;
    const nextTokens = walkTokens(tokens, n => {
        if (n.id === sourceId) { sourceNode = n; return null; }
        return n;
    });
    if (!sourceNode) return tokens;

    function insertNear(list) {
        for (let i = 0; i < list.length; i++) {
            if (list[i].id === targetId) {
                if (isInsideGroup && list[i].type === 'group') {
                    list[i].children = list[i].children || [];
                    insertPos === 'before' ? list[i].children.unshift(sourceNode) : list[i].children.push(sourceNode);
                } else {
                    const insertIndex = insertPos === 'before' ? i : i + 1;
                    list.splice(insertIndex, 0, sourceNode);
                }
                return true;
            }
            if (list[i].children && insertNear(list[i].children)) return true;
        }
        return false;
    }
    insertNear(nextTokens);
    return nextTokens;
}

export function tokensToEvents(tokens, start = 0.0, end = 1.0, cycleIndex = 0) {
    if (!tokens || !tokens.length) return [];
    const dur = end - start;

    // 1. Calculate weights (for slowdown /N)
    const weights = tokens.map(n => (n.slowdown && n.slowdown > 1) ? n.slowdown : 1);
    const totalWeight = weights.reduce((sum, w) => sum + w, 0) || tokens.length;

    let events = [];
    let curTime = start;

    tokens.forEach((node, idx) => {
        const stepDur = dur * (weights[idx] / totalWeight);
        const tStart = curTime;
        const tEnd = tStart + stepDur;
        curTime = tEnd;

        // Group Handling
        if (node.type === 'group') {
            const children = node.children || [];
            if (!children.length) return;

            if (node.groupType === 'angle') {
                // Cycle Alternation <A B C>
                const selIdx = Math.abs(cycleIndex) % children.length;
                events = events.concat(tokensToEvents([children[selIdx]], tStart, tEnd, cycleIndex));
            } else if (node.groupType === 'choice') {
                // Random Choice [A | B]
                const picked = children[Math.floor(Math.random() * children.length)];
                events = events.concat(tokensToEvents([picked], tStart, tEnd, cycleIndex));
            } else {
                // Regular Division [A B]
                let innerEvents = tokensToEvents(children, tStart, tEnd, cycleIndex);
                events = events.concat(innerEvents);
            }
            return;
        }

        // Subdivisions (*N)
        if (node.subdiv && node.subdiv > 1) {
            const count = node.subdiv;
            const subDur = (tEnd - tStart) / count;
            for (let s = 0; s < count; s++) {
                const sStart = tStart + s * subDur;
                const sEnd = sStart + subDur;
                const isRest = node.type === 'rest';
                events.push({
                    start: sStart,
                    end: sEnd,
                    cv: isRest ? 0.0 : noteToCv(node.val || 'c2'),
                    gate: !isRest,
                    isRest,
                    prob: node.prob !== undefined ? node.prob : 1.0,
                    label: isRest ? '~' : (node.val || 'c2').toUpperCase(),
                    tokenId: node.id
                });
            }
            return;
        }

        // Repeats (!N): !N on single atomic token in mini-notation repeats over successive slots
        // In token form, repeat is handled directly as a single step or multiple
        const isRest = node.type === 'rest';
        events.push({
            start: tStart,
            end: tEnd,
            cv: isRest ? 0.0 : noteToCv(node.val || 'c2'),
            gate: !isRest,
            isRest,
            prob: node.prob !== undefined ? node.prob : 1.0,
            label: isRest ? '~' : (node.val || 'c2').toUpperCase(),
            tokenId: node.id
        });
    });

    return events;
}

const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
const lcm = (a, b) => (a === 0 || b === 0 ? 1 : (a * b) / gcd(a, b));

export function getPatternCycleCount(tokens, maxCycles = 16) {
    let count = 1;
    const walk = (nodes) => {
        if (!Array.isArray(nodes)) return;
        for (const node of nodes) {
            if (!node) continue;
            if (node.type === 'group' && node.groupType === 'angle' && Array.isArray(node.children) && node.children.length > 0) {
                count = Math.min(maxCycles, lcm(count, node.children.length));
            }
            if (Array.isArray(node.children)) {
                walk(node.children);
            }
        }
    };
    walk(tokens);
    return Math.max(1, Math.min(maxCycles, count));
}

export function tokensToCycles(tokens, maxCycles = 16) {
    const cycles = [];
    for (let c = 0; c < maxCycles; c++) {
        const evs = tokensToEvents(tokens, 0.0, 1.0, c);
        cycles.push(evs.length ? evs : [{ start: 0, end: 1, cv: 1.0, gate: true, isRest: false, prob: 1.0, label: 'C2' }]);
    }
    return cycles;
}




/**
 * Built-in Strudel Presets (8 Selected House & Percussion Grooves)
 */
export const STRUDEL_PRESETS = [
    // --- House Basslines ---
    { name: 'Classic 90s Offbeat', pattern: '[~ c2] [~ c2] [~ c2] [~ <c2 eb2>]', desc: '90s王道の裏打ちハウス・ベースライン' },
    { name: '16-Step Octaves', pattern: '[c2 c2 c2 c2] [c2 c2 c2 c3] [c2 c2 c2 c2] [c2 c2 c2 c4]', desc: '4拍×4ステップのオクターブ跳躍ベース' },
    { name: 'Deep House Sync', pattern: 'c2 [~ c2] ~ [c2 <eb2 g2>] [~ c2] ~ [c2 <bb1 d2>]', desc: 'シンコペーションと周回展開のディープハウス' },
    { name: 'Chicago Jackin', pattern: '[c2 c2] ~ [c2 eb2] [~ c2] [c2 <g2 bb2>] ~ [eb2 c2] <~ c2>', desc: '16分の跳ねとドライブ感のあるシカゴスタイル' },
    { name: 'Garage / 2-Step', pattern: 'c2 ~ [~ c2] ~ ~ [c2 <f2 eb2>] ~ [c2*2]', desc: '独特の間（スペース）を活かしたガラージ・サブベース' },

    // --- Percussion & Drums ---
    { name: '909 Hats & Ride', pattern: '[~ c4] [c4*2 c4] [~ c4] [c4 <c4*2 c4*3>]', desc: '裏打ちオープンハットとゴースト連打' },
    { name: 'House Shaker', pattern: '[c4 c4*2] [c4 ~] [c4*2 c4] [<c4 d4> c4]', desc: 'グルーヴをドライブさせるシェイカー・パーカッション' },
    { name: 'Syncopated Clap', pattern: '~ [c3 ~] ~ [c3 <~ c3*2>]', desc: '2・4拍バックビートと変則ゴーストショット' }
];
