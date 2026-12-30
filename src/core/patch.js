import { safeClone, parseConn, isSubModule, normalizeSubPort, isPortMatching, sanitizeSubPortAlias } from './utils.js';
import { parseNoteToCv } from './musical.js';
import { MODULE_REGISTRY } from '../modules/registry.js';
import { FACTORY_SUBPATCHES } from '../presets/subpatches.js';
import { WaveCodec } from '../audio/wave-codec.js';

/**
 * Resolves a subpatch template by id, subType, or name.
 * Searches FACTORY_SUBPATCHES first, then userSubpatches or localStorage.
 */
export function resolveSubpatchTemplate(idOrSubType, userSubpatches = null) {
    if (!idOrSubType) return null;
    const key = String(idOrSubType).trim();
    const keyLower = key.toLowerCase();

    if (FACTORY_SUBPATCHES[key]) return FACTORY_SUBPATCHES[key];

    const ALIAS_MAP = {
        'dualvcovoice': 'FACTORY_DUAL_VCO',
        'dualvco': 'FACTORY_DUAL_VCO',
        'duallead': 'FACTORY_DUAL_VCO',
        'spacefxvoice': 'FACTORY_SPACE_FX',
        'spacefx': 'FACTORY_SPACE_FX',
        'acidbass': 'FACTORY_ACID',
        'pluck': 'FACTORY_PLUCK',
        'plucky': 'FACTORY_PLUCK',
        'fmplack': 'FACTORY_FM_PLUCK',
        'fmpluck': 'FACTORY_FM_PLUCK',
        'kick': 'FACTORY_KICK',
        'bassdrum': 'FACTORY_KICK',
        'kick2': 'FACTORY_KICK2',
        'technokick': 'FACTORY_KICK2',
        'subkick': 'FACTORY_SUB_KICK',
        'snare': 'FACTORY_SNARE',
        'snaredrum': 'FACTORY_SNARE',
        'rim': 'FACTORY_RIM',
        'rimshot': 'FACTORY_RIM',
        'rim2': 'FACTORY_RIM2',
        'rimshot2': 'FACTORY_RIM2',
        'rim3': 'FACTORY_RIM3',
        'rimshot3': 'FACTORY_RIM3',
        'ghost': 'FACTORY_GHOST_SNARE',
        'ghostsnare': 'FACTORY_GHOST_SNARE',
        'hihat': 'FACTORY_HIHAT',
        'ch': 'FACTORY_HIHAT',
        'chtight': 'FACTORY_HIHAT',
        'chsoft': 'FACTORY_CH_SOFT',
        'hihatsoft': 'FACTORY_CH_SOFT',
        'openhat': 'FACTORY_OPEN_HAT',
        'clap': 'FACTORY_CLAP',
        'handclap': 'FACTORY_CLAP',
        'tom': 'FACTORY_TOM',
        'technotom': 'FACTORY_TOM',
        'perc': 'FACTORY_PERC',
        'metallicperc': 'FACTORY_PERC',
        'crash': 'FACTORY_CRASH',
        'crashcymbal': 'FACTORY_CRASH'
    };
    if (ALIAS_MAP[keyLower] && FACTORY_SUBPATCHES[ALIAS_MAP[keyLower]]) {
        return FACTORY_SUBPATCHES[ALIAS_MAP[keyLower]];
    }

    const factoryMatch = Object.values(FACTORY_SUBPATCHES).find(s =>
        (s.subType && s.subType.toLowerCase() === keyLower) ||
        (s.id && s.id.toLowerCase() === keyLower) ||
        (s.name && s.name.toLowerCase() === keyLower)
    );
    if (factoryMatch) return factoryMatch;

    let userSubs = userSubpatches;
    if (!userSubs && typeof localStorage !== 'undefined') {
        try {
            userSubs = JSON.parse(localStorage.getItem('gridsynth_user_subpatches')) || null;
        } catch (e) {}
    }
    if (userSubs) {
        if (userSubs[key]) return userSubs[key];
        const userMatch = Object.values(userSubs).find(s =>
            (s.subType && s.subType.toLowerCase() === keyLower) ||
            (s.id && s.id.toLowerCase() === keyLower) ||
            (s.name && s.name.toLowerCase() === keyLower)
        );
        if (userMatch) return userMatch;
    }

    return null;
}

function sanitizeManifestPorts(manifest) {
    if (!manifest || !manifest.ports || typeof manifest.ports !== 'object') return manifest;
    const cleanPorts = {};
    for (const [rawKey, def] of Object.entries(manifest.ports)) {
        const cleanKey = sanitizeSubPortAlias(rawKey);
        if (!cleanKey) continue;
        const pinKey = String(def?.pin || '').toUpperCase();
        const uniqueKey = cleanPorts[cleanKey] && pinKey ? `${cleanKey}_${pinKey}` : cleanKey;
        cleanPorts[uniqueKey] = def;
    }
    return { ...manifest, ports: cleanPorts };
}

export function resolveModManifest(mod, rawPages, pageId, userSubpatches = null) {
    if (!mod) return null;
    if (mod.manifest) return mod.manifest;
    if (mod.type === 'SUB') {
        const targetPage = String(mod.targetPage ?? 1);
        const targetPData = rawPages?.[targetPage];
        if (targetPData?.manifest) return targetPData.manifest;
        const tId = mod.subType || targetPData?.subType || targetPData?.sourceTemplateId;
        if (tId) {
            const tmpl = resolveSubpatchTemplate(tId, userSubpatches);
            if (tmpl?.manifest) return tmpl.manifest;
        }
    } else if (mod.type === 'SUB_IO') {
        const curPData = rawPages?.[pageId];
        if (curPData?.manifest) return curPData.manifest;
        const tId = curPData?.subType || curPData?.sourceTemplateId;
        if (tId) {
            const tmpl = resolveSubpatchTemplate(tId, userSubpatches);
            if (tmpl?.manifest) return tmpl.manifest;
        }
    }
    return null;
}

function resolveUniquePageName(preferredName, existingNames) {
    const cleanBase = (preferredName || 'SUBPATCH').replace(/_\d+$/, '');
    if (!existingNames.has(cleanBase)) {
        existingNames.add(cleanBase);
        return cleanBase;
    }
    let suffix = 1;
    while (existingNames.has(`${cleanBase}_${suffix}`)) {
        suffix++;
    }
    const unique = `${cleanBase}_${suffix}`;
    existingNames.add(unique);
    return unique;
}

/**
 * Dynamic Page Binder:
 * Scans rawPages for SUB modules. If a SUB module has `subType` (or is missing targetPage),
 * binds it to a free page index (lowest unused integer >= 1) and instantiates the template
 * definition (from FACTORY_SUBPATCHES or userSubpatches) into rawPages.
 */
export function bindSubtypesAndExpandPages(rawPages, userSubpatches = null) {
    if (!rawPages || typeof rawPages !== 'object') return;

    const usedPageIds = new Set(Object.keys(rawPages).map(String));
    const usedNames = new Set(
        Object.values(rawPages)
            .map(p => p?.name)
            .filter(Boolean)
    );

    Object.values(rawPages).forEach(p => {
        if (!p) return;
        const mods = p.modules || {};
        Object.values(mods).forEach(m => {
            if (m && (m.type === 'SUB' || (!m.type && m.id?.startsWith('SUB') && !m.id?.startsWith('SUB_IO')))) {
                if (m.targetPage !== undefined && m.targetPage !== null) {
                    usedPageIds.add(String(m.targetPage));
                }
            }
        });
    });

    let maxDepth = 10;
    let anyExpanded = true;

    while (anyExpanded && maxDepth-- > 0) {
        anyExpanded = false;

        const pageEntries = Object.entries(rawPages);
        for (const [pageId, pData] of pageEntries) {
            if (!pData) continue;
            const mods = pData.modules || (pData.modules = {});
            const slots = pData.slots || {};

            Object.values(slots).forEach(mId => {
                if (typeof mId === 'string' && mId.startsWith('SUB') && !mId.startsWith('SUB_IO')) {
                    if (!mods[mId]) mods[mId] = { type: 'SUB', id: mId };
                }
            });

            for (const [mId, mod] of Object.entries(mods)) {
                if (!mod) continue;
                const modType = mod.type || mId.replace(/[0-9]/g, '').toUpperCase();
                if (modType !== 'SUB') continue;

                const existingTarget = (mod.targetPage !== undefined && mod.targetPage !== null)
                    ? String(mod.targetPage)
                    : null;
                const pageAlreadyExists = existingTarget && rawPages[existingTarget];

                if (pageAlreadyExists) {
                    const targetPData = rawPages[existingTarget];
                    const tId = mod.subType || targetPData.subType || targetPData.sourceTemplateId;
                    if (tId) {
                        if (!targetPData.subType) targetPData.subType = tId;
                        if (!mod.subType) mod.subType = tId;
                        if (!targetPData.manifest || !mod.manifest) {
                            const tmpl = resolveSubpatchTemplate(tId, userSubpatches);
                            if (tmpl?.manifest) {
                                if (!targetPData.manifest) targetPData.manifest = safeClone(tmpl.manifest);
                                if (!mod.manifest) mod.manifest = safeClone(tmpl.manifest);
                            }
                        }
                    }
                    continue;
                }

                if (!mod.subType && existingTarget) {
                    continue;
                }

                let nextNum = 1;
                while (usedPageIds.has(String(nextNum)) || rawPages[String(nextNum)]) {
                    nextNum++;
                }
                const newPageId = String(nextNum);
                usedPageIds.add(newPageId);

                mod.targetPage = nextNum;

                const subType = mod.subType || mod.sourceTemplateId;
                const tmpl = subType ? resolveSubpatchTemplate(subType, userSubpatches) : null;

                if (tmpl) {
                    const tPageData = tmpl.pageData || tmpl;
                    const baseName = tmpl.name || `SUBPATCH ${newPageId}`;
                    const uniqueName = resolveUniquePageName(baseName, usedNames);

                    const tDividers = Array.isArray(tPageData.rowDividers)
                        ? [...new Set(tPageData.rowDividers.map(Number).filter(n => Number.isInteger(n) && n >= 0))].sort((a, b) => a - b)
                        : [];
                    rawPages[newPageId] = {
                        name: uniqueName,
                        subType: tmpl.subType || subType,
                        sourceTemplateId: tmpl.id || subType,
                        manifest: safeClone(tmpl.manifest || mod.manifest || { description: '', ports: {} }),
                        ...(tDividers.length > 0 ? { rowDividers: tDividers } : {}),
                        slots: safeClone(tPageData.slots || {}),
                        modules: safeClone(tPageData.modules || {}),
                        connections: safeClone(tPageData.connections || [])
                    };
                    if (!mod.manifest && tmpl.manifest) {
                        mod.manifest = safeClone(tmpl.manifest);
                    }
                    if (!mod.subType) {
                        mod.subType = tmpl.subType || subType;
                    }
                } else {
                    const baseName = mod.name || `SUBPATCH ${newPageId}`;
                    const uniqueName = resolveUniquePageName(baseName, usedNames);
                    const ioMod = { type: 'SUB_IO', id: 'SUB_IO1', col: 2, row: 0 };
                    rawPages[newPageId] = {
                        name: uniqueName,
                        subType: subType || undefined,
                        manifest: safeClone(mod.manifest || { description: '', ports: {} }),
                        slots: { "2": "SUB_IO1" },
                        modules: { "SUB_IO1": ioMod },
                        connections: []
                    };
                }

                anyExpanded = true;
            }
        }
    }
}

export function validateConnectionDirection(c, fromMod, toMod, fromManifest = null, toManifest = null, errorSink = null) {
    const logErr = (msg) => {
        console.error(`[Gridsynth Parse Error] ${msg}`);
        if (errorSink && Array.isArray(errorSink)) {
            errorSink.push(msg);
        }
    };

    if (!c || !c.from || !c.to) {
        logErr('結線構文エラー: 接続の from または to が指定されていません。');
        return false;
    }

    if (!fromMod) {
        logErr(`結線エラー: "${c.from.moduleId}:${c.from.port} > ${c.to.moduleId}:${c.to.port}" - 送信元モジュール "${c.from.moduleId}" は modules に定義されていません。`);
        return false;
    }
    if (!toMod) {
        logErr(`結線エラー: "${c.from.moduleId}:${c.from.port} > ${c.to.moduleId}:${c.to.port}" - 送信先モジュール "${c.to.moduleId}" は modules に定義されていません。`);
        return false;
    }

    const fromType = fromMod?.type || c.from.moduleId?.replace(/[0-9]/g, '').toUpperCase();
    const toType = toMod?.type || c.to.moduleId?.replace(/[0-9]/g, '').toUpperCase();

    // Check sender (from)
    const fromIsSub = isSubModule(fromType);
    let fromPort = c.from.port;
    if (fromIsSub) {
        fromPort = normalizeSubPort(fromPort, fromType, fromManifest);
        const m = fromPort.match(/^PIN([1-9]|1[0-4])_(in|out)$/i);
        if (m && m[2].toLowerCase() !== 'out') {
            logErr(`結線構文エラー: "${c.from.moduleId}:${c.from.port} > ${c.to.moduleId}:${c.to.port}" - ${c.from.moduleId}:${fromPort} は入力端子です。送信元には出力端子(_out)を指定してください。`);
            return false;
        }
    } else {
        const regFrom = MODULE_REGISTRY[fromType];
        if (regFrom?.ports) {
            try {
                const pList = typeof regFrom.ports === 'function' ? regFrom.ports(fromMod || {}) : regFrom.ports;
                const outPorts = (pList?.out || []).map(p => (typeof p === 'string' ? p : p.port));
                const outAliases = (pList?.out || []).flatMap(p => typeof p === 'object' && p.alias ? p.alias.split(',').map(s => s.trim()) : []);
                const isMatch = outPorts.some(p => isPortMatching(p, fromPort)) || outAliases.includes(fromPort);
                if (!isMatch) {
                    const avail = outPorts.length > 0 ? `[${outPorts.join(', ')}]` : 'なし';
                    logErr(`結線構文エラー: "${c.from.moduleId}:${c.from.port} > ${c.to.moduleId}:${c.to.port}" - ${c.from.moduleId}:${fromPort} は有効な出力端子ではありません。(利用可能な出力端子: ${avail})`);
                    return false;
                }
            } catch (e) {}
        } else if (fromPort.endsWith('_in')) {
            logErr(`結線構文エラー: "${c.from.moduleId}:${c.from.port} > ${c.to.moduleId}:${c.to.port}" - 送信元は出力端子(_out)である必要があります。`);
            return false;
        }
    }

    // Check receiver (to)
    const toIsSub = isSubModule(toType);
    let toPort = c.to.port;
    if (toIsSub) {
        toPort = normalizeSubPort(toPort, toType, toManifest);
        const m = toPort.match(/^PIN([1-9]|1[0-4])_(in|out)$/i);
        if (m && m[2].toLowerCase() !== 'in') {
            logErr(`結線構文エラー: "${c.from.moduleId}:${c.from.port} > ${c.to.moduleId}:${c.to.port}" - ${c.to.moduleId}:${toPort} は出力端子です。送信先には入力端子(_in)を指定してください。`);
            return false;
        }
    } else {
        const regTo = MODULE_REGISTRY[toType];
        if (regTo?.ports) {
            try {
                const pList = typeof regTo.ports === 'function' ? regTo.ports(toMod || {}) : regTo.ports;
                const inPorts = (pList?.in || []).map(p => (typeof p === 'string' ? p : p.port));
                const inAliases = (pList?.in || []).flatMap(p => typeof p === 'object' && p.alias ? p.alias.split(',').map(s => s.trim()) : []);
                const isMatch = inPorts.some(p => isPortMatching(p, toPort)) || inAliases.includes(toPort);
                if (!isMatch) {
                    const avail = inPorts.length > 0 ? `[${inPorts.join(', ')}]` : 'なし';
                    logErr(`結線構文エラー: "${c.from.moduleId}:${c.from.port} > ${c.to.moduleId}:${c.to.port}" - ${c.to.moduleId}:${toPort} は有効な入力端子ではありません。(利用可能な入力端子: ${avail})`);
                    return false;
                }
            } catch (e) {}
        } else if (toPort.endsWith('_out')) {
            logErr(`結線構文エラー: "${c.from.moduleId}:${c.from.port} > ${c.to.moduleId}:${c.to.port}" - 送信先は入力端子(_in)である必要があります。`);
            return false;
        }
    }

    return true;
}

/**
 * Normalizes any patch data format (full pages or single-page) into standard { bpm, pages, errors }
 */
export function parsePatch(patchData, cols = 4, userSubpatches = null, errorSink = null) {
    const errors = errorSink && Array.isArray(errorSink) ? errorSink : [];
    if (!patchData) {
        return { bpm: 120, pages: { "0": { name: '', slots: {}, modules: {}, connections: [] } }, errors };
    }

    let rawPages;
    if (patchData.pages) {
        rawPages = safeClone(patchData.pages);
    } else {
        const page0 = safeClone(patchData);
        rawPages = { "0": page0 };
    }

    // If standalone submodule format, preserve metadata on page 0
    if (patchData.format === 'gridsynth-submodule' || patchData.subType) {
        if (rawPages["0"]) {
            if (patchData.name && !rawPages["0"].name) rawPages["0"].name = patchData.name;
            if (patchData.subType && !rawPages["0"].subType) rawPages["0"].subType = patchData.subType;
            if (patchData.manifest && !rawPages["0"].manifest) rawPages["0"].manifest = safeClone(patchData.manifest);
        }
    }

    // Dynamic Page Binder: resolve subType, allocate free pages, expand templates
    bindSubtypesAndExpandPages(rawPages, userSubpatches);

    const parsedPages = {};

    Object.entries(rawPages).forEach(([pageId, pData]) => {
        const resolvedMods = {};
        const slots = pData.slots ? { ...pData.slots } : {};
        const rawMods = pData.modules || {};

        // Track malformed raw connections if any
        (pData.connections || []).forEach(rawC => {
            const parsed = parseConn(rawC);
            if (!parsed) {
                const repr = typeof rawC === 'string' ? rawC : JSON.stringify(rawC);
                const msg = `結線構文エラー: 接続形式が無効です (${repr})。"from" および "to" ("moduleId", "port") を指定してください。`;
                console.error(`[Gridsynth Parse Error] ${msg}`);
                errors.push(msg);
            }
        });

        // Collect all modules with explicit row/col or slot placement
        // If source was created for different columns (e.g. 5 cols) or module has explicit row/col,
        // safely remap onto current cols
        const finalSlots = {};
        const placedPositions = new Set(); // "r,c"

        // Pass 1: Modules that have explicit row/col
        Object.entries(rawMods).forEach(([id, raw]) => {
            if (raw && raw.row !== undefined && raw.col !== undefined) {
                let r = raw.row;
                let c = raw.col;
                if (c >= cols) {
                    c = c % cols;
                    r = r + 1;
                }
                while (placedPositions.has(`${r},${c}`)) {
                    c++;
                    if (c >= cols) {
                        c = 0;
                        r++;
                    }
                }
                placedPositions.add(`${r},${c}`);
                finalSlots[String(r * cols + c)] = id;
            }
        });

        // Pass 2: Modules specified via slots (index-based)
        Object.entries(slots).forEach(([slotStr, id]) => {
            if (Object.values(finalSlots).includes(id)) return;
            const oldIdx = parseInt(slotStr, 10);
            let r = Math.floor(oldIdx / cols);
            let c = oldIdx % cols;
            while (placedPositions.has(`${r},${c}`)) {
                c++;
                if (c >= cols) {
                    c = 0;
                    r++;
                }
            }
            placedPositions.add(`${r},${c}`);
            finalSlots[String(r * cols + c)] = id;
        });

        // Pass 3: Any leftover module
        Object.entries(rawMods).forEach(([id, raw]) => {
            if (Object.values(finalSlots).includes(id)) return;
            let r = 0, c = 0;
            while (placedPositions.has(`${r},${c}`)) {
                c++;
                if (c >= cols) {
                    c = 0;
                    r++;
                }
            }
            placedPositions.add(`${r},${c}`);
            finalSlots[String(r * cols + c)] = id;
        });

        const validSlots = {};
        Object.entries(finalSlots).forEach(([slotStr, id]) => {
            const slotIdx = parseInt(slotStr, 10);
            const raw = rawMods[id] || {};
            let type = raw.type || id.replace(/[0-9]/g, '').toUpperCase();
            if (type === 'GEO_PRIM') type = 'OBJECT';
            if (type === 'THROUGH') type = 'SWITCH';
            if (type === 'TILT') type = 'GSENSOR';
            if (type === 'CVDELAY') type = 'LAG';
            if (type === 'VM' || type === 'VMOSC' || type === 'VMVCO') type = 'vmVCO';
            const wasAr = (type === 'AR' || type === 'VMAR' || ((type === 'VMENV' || type === 'vmENV') && raw.mode !== 'rf'));
            const wasRf = (type === 'RF' || type === 'FR' || type === 'VMFR' || type === 'vmFR' || type === 'VMRF' || ((type === 'VMENV' || type === 'vmENV') && raw.mode === 'rf'));
            if (wasAr) type = 'vmAR';
            if (wasRf) type = 'vmRF';
            if (!MODULE_REGISTRY[type] && !isSubModule(type)) {
                const msg = `モジュール設定エラー: 未知のモジュールタイプ "${type}" (モジュールID: "${id}") を検出したため除去しました。`;
                console.warn(`[Gridsynth Parse] ${msg}`);
                errors.push(msg);
                return;
            }
            const def = MODULE_REGISTRY[type]?.defaults ? MODULE_REGISTRY[type].defaults() : { type };
            const mod = Object.assign({}, def, raw, {
                type,
                id,
                col: slotIdx % cols,
                row: Math.floor(slotIdx / cols)
            });
            if (wasAr) {
                delete mod.mode;
                if (!mod.curve) mod.curve = 'exp';
                if (raw.attack !== undefined) {
                    const sec = Math.max(0.005, Math.min(2.0, Number(raw.attack) || 0.05));
                    mod.p1 = Math.log(sec / 0.005) / Math.log(400.0);
                    delete mod.attack;
                }
                if (raw.release !== undefined) {
                    const sec = Math.max(0.005, Math.min(3.0, Number(raw.release) || 0.2));
                    mod.p2 = Math.log(sec / 0.005) / Math.log(600.0);
                    delete mod.release;
                }
            } else if (wasRf) {
                delete mod.mode;
                if (!mod.curve) mod.curve = 'lin';
                if (raw.time !== undefined) {
                    const sec = Math.max(0.0, Math.min(2.0, Number(raw.time) || 0.2));
                    mod.p1 = sec <= 0 ? 0 : Math.pow(sec / 2.0, 1 / 2.5);
                    delete mod.time;
                }
                if (raw.peak !== undefined) {
                    const oldPk = Math.max(0.01, Math.min(0.99, Number(raw.peak) || 0.5));
                    mod.p2 = (oldPk - 0.5) * 2.0;
                    delete mod.peak;
                }
            }
            MODULE_REGISTRY[type]?.onNormalize?.(mod);
            if ((type === 'SEQ8' || type === 'SEQ16') && Array.isArray(mod.steps)) {
                mod.steps.forEach(st => {
                    if (st && typeof st.cv === 'string') {
                        st.cv = parseNoteToCv(st.cv, 2, 0, 4);
                    }
                });
            }
            if (type === 'DELAY' && typeof mod.delayTime === 'string') {
                const divMap = {
                    '1/1': 4.0, '1/2': 2.0, '1/2D': 3.0, '1/2T': 1.3333,
                    '1/4': 1.0, '1/4D': 1.5, '1/4T': 0.6667,
                    '1/8': 0.5, '1/8D': 0.75, '1/8T': 0.3333,
                    '1/16': 0.25, '1/16D': 0.375, '1/16T': 0.1667
                };
                const key = mod.delayTime.trim().toUpperCase();
                const beats = divMap[key];
                const bpmVal = Number(patchData.bpm) || 120;
                mod.delayTime = beats ? Math.max(0.02, Math.min(1.5, Number(((60 / bpmVal) * beats).toFixed(3)))) : (parseFloat(mod.delayTime) || 0.3);
            }
            if (type === 'OBJECT' && typeof mod.shape === 'string') {
                const s = mod.shape.toLowerCase();
                if (s === 'box') mod.shape = 'cube';
                if (s === 'icosahedron') mod.shape = 'icosa';
                if (s === 'octahedron') mod.shape = 'octa';
                if (s === 'tetrahedron') mod.shape = 'tetra';
                if (s === 'dodecahedron') mod.shape = 'dodeca';
            }
            if (type === 'SUB' && mod.manifest) {
                mod.manifest = sanitizeManifestPorts(mod.manifest);
            }
            resolvedMods[id] = mod;
            validSlots[slotStr] = id;
        });

        const connections = (pData.connections || []).map(parseConn).filter(Boolean).filter(c => {
            // Remove connections referencing non-existent or filtered unknown modules
            if (!resolvedMods[c.from?.moduleId] || !resolvedMods[c.to?.moduleId]) {
                return false;
            }
            return true;
        }).flatMap(c => {
            if (c.to?.port === 'wave_in' && (resolvedMods[c.to.moduleId]?.type === 'SPK' || c.to.moduleId?.startsWith('SPK'))) {
                return [
                    { from: { ...c.from }, to: { moduleId: c.to.moduleId, port: 'wave_in_l' } },
                    { from: { ...c.from }, to: { moduleId: c.to.moduleId, port: 'wave_in_r' } }
                ];
            }
            return [c];
        }).map(c => {
            const fromMod = resolvedMods[c.from?.moduleId];
            const toMod = resolvedMods[c.to?.moduleId];
            const fromManifest = resolveModManifest(fromMod, rawPages, pageId, userSubpatches);
            const toManifest = resolveModManifest(toMod, rawPages, pageId, userSubpatches);

            let fromPort = c.from?.port;
            let toPort = c.to?.port;

            if (isSubModule(fromMod?.type || c.from?.moduleId)) {
                fromPort = normalizeSubPort(fromPort, fromMod?.type || c.from?.moduleId, fromManifest);
            }
            if (isSubModule(toMod?.type || c.to?.moduleId)) {
                toPort = normalizeSubPort(toPort, toMod?.type || c.to?.moduleId, toManifest);
            }

            const normConn = {
                from: { ...c.from, port: fromPort },
                to: { ...c.to, port: toPort }
            };

            const isValid = validateConnectionDirection(normConn, fromMod, toMod, fromManifest, toManifest, errors);
            if (!isValid) return null;

            return normConn;
        }).filter(Boolean);

        const rowDividers = Array.isArray(pData.rowDividers)
            ? [...new Set(pData.rowDividers.map(Number).filter(n => Number.isInteger(n) && n >= 0))].sort((a, b) => a - b)
            : [];

        parsedPages[pageId] = {
            name: pData.name || '',
            ...(pData.subType ? { subType: pData.subType } : {}),
            ...(pData.sourceTemplateId ? { sourceTemplateId: pData.sourceTemplateId } : {}),
            ...(pData.manifest ? { manifest: sanitizeManifestPorts(safeClone(pData.manifest)) } : {}),
            ...(rowDividers.length > 0 ? { rowDividers } : {}),
            slots: validSlots,
            modules: resolvedMods,
            connections
        };
        WaveCodec.syncWaveLinks(parsedPages[pageId]);
        WaveCodec.syncVideoLinks(parsedPages[pageId]);
    });

    if (!parsedPages["0"]) {
        parsedPages["0"] = { name: '', slots: {}, modules: {}, connections: [] };
    }

    return {
        bpm: patchData.bpm || 120,
        pages: parsedPages,
        errors
    };
}

/**
 * Exports a single module's data in the exact same structure as embedded in a patch JSON
 */
export function exportModuleData(m) {
    if (!m) return {};
    const { col, row, id: _id, ...props } = m;
    const cleanProps = {};
    Object.entries(props).forEach(([k, v]) => {
        if (!k.startsWith('_')) cleanProps[k] = v;
    });
    const cloned = safeClone(cleanProps);

    // Module lifecycle onExport hook
    MODULE_REGISTRY[m.type]?.onExport?.(cloned, m);

    return { type: m.type, ...cloned };
}

/**
 * Exports current pagesData structure into a clean, portable patch JSON object
 */
export function exportPatch(pagesData, bpm = 120, cols = 4, rows = 32) {
    const exportPages = {};

    Object.entries(pagesData || {}).forEach(([pId, pData]) => {
        WaveCodec.syncWaveLinks(pData);
        WaveCodec.syncVideoLinks(pData);
        const slots = {};
        const cleanMods = {};

        Object.entries(pData.modules || {}).forEach(([id, m]) => {
            if (!m) return;
            const type = m.type || id.replace(/[0-9]/g, '').toUpperCase();
            if (!MODULE_REGISTRY[type] && !isSubModule(type)) {
                console.warn(`[Gridsynth Export] 未知のモジュールタイプ "${type}" (ID: "${id}") を検出したためエクスポートから除外しました。`);
                return;
            }
            const slotIdx = m.row * cols + m.col;
            slots[String(slotIdx)] = id;
            cleanMods[id] = exportModuleData(m);
        });

        const rowDividers = Array.isArray(pData.rowDividers)
            ? [...new Set(pData.rowDividers.map(Number).filter(n => Number.isInteger(n) && n >= 0))].sort((a, b) => a - b)
            : [];

        exportPages[pId] = {
            name: pData.name || '',
            ...(pData.subType ? { subType: pData.subType } : {}),
            ...(pData.sourceTemplateId ? { sourceTemplateId: pData.sourceTemplateId } : {}),
            ...(pData.manifest ? { manifest: sanitizeManifestPorts(safeClone(pData.manifest)) } : {}),
            ...(rowDividers.length > 0 ? { rowDividers } : {}),
            slots,
            modules: cleanMods,
            connections: (pData.connections || []).map(parseConn).filter(Boolean).filter(c => {
                // Do not export connections to/from removed or unknown modules
                return Boolean(cleanMods[c.from?.moduleId] && cleanMods[c.to?.moduleId]);
            }).map(c => {
                const fromMod = cleanMods[c.from?.moduleId];
                const toMod = cleanMods[c.to?.moduleId];
                let fromPort = c.from?.port;
                let toPort = c.to?.port;
                const fromManifest = resolveModManifest(fromMod, pagesData, pId);
                const toManifest = resolveModManifest(toMod, pagesData, pId);

                if (isSubModule(fromMod?.type || c.from?.moduleId)) {
                    fromPort = normalizeSubPort(fromPort, fromMod?.type || c.from?.moduleId, fromManifest);
                }
                if (isSubModule(toMod?.type || c.to?.moduleId)) {
                    toPort = normalizeSubPort(toPort, toMod?.type || c.to?.moduleId, toManifest);
                }

                if (fromPort !== c.from?.port || toPort !== c.to?.port) {
                    return {
                        from: { ...c.from, port: fromPort },
                        to: { ...c.to, port: toPort }
                    };
                }
                return c;
            })
        };
    });

    return {
        bpm: bpm || 120,
        pages: exportPages
    };
}

/**
 * Creates default blank patch structure (with SPK1 at slot 3)
 */
export function createDefaultPatchData(bpm = 120) {
    return {
        bpm,
        grid: { cols: 4, rows: 32 },
        pages: {
            "0": {
                name: '',
                slots: { "3": "SPK1" },
                modules: { "SPK1": { type: "SPK", masterVol: 0.12 } },
                connections: []
            }
        }
    };
}

