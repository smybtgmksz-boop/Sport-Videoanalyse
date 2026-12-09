'use strict';
(() => {
  const el = id => document.getElementById(id);
  const grid = el('seqGrid'), info = el('seqInfo');
  const markA = el('seqA'), markB = el('seqB'), quick = el('seqQuick'), make = el('seqMake'), clear = el('seqClear'), count = el('seqCount');
  let a = null, b = null, generation = 0, busy = false;
  const fmt = t => (t / 1000).toFixed(2).replace('.', ',') + ' s';
  const chronoCanvas = el('chronoCanvas'), chronoResult = el('chronoResult'), chronoInfo = el('chronoInfo');
  const chronoMake = el('chronoMake'), chronoClear = el('chronoClear'), chronoStrength = el('chronoStrength'), chronoLabels = el('chronoLabels');
  let chronoVisible = false;
  function clearChrono() {
    chronoCanvas.width = 0; chronoCanvas.height = 0;
    chronoResult.hidden = true; chronoVisible = false;
    el('chronoTimes').textContent = '';
  }
  function updateChrono() {
    const ready = !busy && grid.childElementCount >= 2 && mode !== 'off';
    chronoMake.disabled = !ready;
    chronoStrength.disabled = chronoLabels.disabled = !ready;
    chronoClear.disabled = !chronoVisible;
    el('chronoStrengthValue').textContent = chronoStrength.value + ' %';
    if (!chronoVisible) chronoInfo.textContent = ready ? 'Bereit: ' + grid.childElementCount + ' Bilder aus der Bewegungsreihe.' : 'Erstelle zuerst eine Bewegungsreihe.';
  }
  // Weighted average of the complete images. Identical backgrounds remain
  // unchanged; the moving subject appears at its successive positions.
  // At 100% all frames have equal weight; at 0% only the last frame remains.
  function traceWeights(n, strength) {
    const early = Math.max(0, Math.min(1, strength / 100)) / n;
    return Array.from({length:n}, (_,i) => i === n - 1 ? 1 - early * (n - 1) : early);
  }
  function drawChrono() {
    if (busy || grid.childElementCount < 2 || mode === 'off') return;
    const canvases = Array.from(grid.querySelectorAll('canvas'));
    if (canvases.length < 2 || !canvases[0].width || !canvases[0].height) return;
    try {
      chronoCanvas.width = canvases[0].width; chronoCanvas.height = canvases[0].height;
      const ctx = chronoCanvas.getContext('2d');
      if(!ctx) throw Error('canvas unavailable');
      const weights = traceWeights(canvases.length, Number(chronoStrength.value));
      let total = 0;
      // Source-over with cumulative-normalized alpha implements the weighted average.
      for (let i=0; i<canvases.length; i++) {
        const w = weights[i]; if (w <= 0) continue;
        total += w;
        ctx.globalAlpha = w / total;
        ctx.drawImage(canvases[i], 0, 0, chronoCanvas.width, chronoCanvas.height);
      }
      ctx.globalAlpha = 1;
      chronoVisible = true; chronoResult.hidden = false;
      const times = Array.from(grid.querySelectorAll('.seq-tile span')).map(s => s.textContent);
      el('chronoTimes').textContent = chronoLabels.checked ? times.join('  |  ') : '';
      chronoInfo.textContent = canvases.length + ' Phasen · transparente Überlagerung. Keine automatische Freistellung; bei vielen Phasen können die Spuren schwach wirken.';
    } catch (e) {
      clearChrono(); updateChrono(); chronoInfo.textContent = 'Chronobild konnte nicht erstellt werden. Bitte erneut versuchen.'; return;
    }
    updateChrono();
  }
  chronoMake.onclick = drawChrono;
  chronoClear.onclick = () => {clearChrono(); updateChrono();};
  chronoStrength.oninput = () => {if(chronoVisible) drawChrono(); else updateChrono();};
  chronoLabels.onchange = () => {if(chronoVisible) drawChrono();};
  function wipe() {
    clearChrono();
    generation++; busy = false;
    grid.querySelectorAll('canvas').forEach(c => { c.width = 0; c.height = 0; });
    grid.replaceChildren();
  }
  function reset() { wipe(); a = b = null; update(); }
  function validFrame() {
    return mode === 'paused' && !decoding && shown && shown === desired && activeFrames().includes(shown);
  }
  function update() {
    updateChrono();
    const list = activeFrames();
    const frozen = mode === 'paused' && list.length > 1;
    markA.disabled = markB.disabled = !validFrame() || busy;
    quick.disabled = list.length < 2 || busy;
    make.disabled = !frozen || a === null || b === null || b <= a || busy;
    count.disabled = busy;
    clear.disabled = a === null && b === null && !grid.childElementCount && !busy;
    const first = list[0]?.t;
    const show = t => t === null || first === undefined ? '–' : fmt(t - first);
    el('seqMarks').textContent = 'Start: ' + show(a) + ' · Ende: ' + show(b);
    if (!list.length) info.textContent = 'Starte die Kamera, filme eine Bewegung und halte das Video an.';
    else if (!busy && !grid.childElementCount) info.textContent = mode !== 'paused' ? 'Für eine genaue Auswahl zuerst Stoppbild drücken.' : a !== null && b !== null && b <= a ? 'Das Endbild muss nach dem Startbild liegen.' : 'Wähle Start- und Endbild oder nutze die letzten 2 Sekunden des Puffers.';
  }
  function sample(list, start, end, n) {
    const available = list.filter(f => f.t >= start && f.t <= end);
    if (available.length < 2) return [];
    n = Math.min(n, available.length);
    const picked = [available[0]];
    let last = 0;
    for (let k = 1; k < n - 1; k++) {
      const target = start + (end - start) * k / (n - 1);
      let best = last + 1;
      const limit = available.length - (n - k);
      for (let i = best + 1; i <= limit; i++) {
        if (Math.abs(available[i].t - target) < Math.abs(available[best].t - target)) best = i;
      }
      picked.push(available[best]); last = best;
    }
    picked.push(available.at(-1));
    return picked;
  }
  async function build() {
    if (mode !== 'paused' || a === null || b === null || b <= a || busy) return;
    const selected = sample(activeFrames(), a, b, Number(count.value));
    if (selected.length < 2) { info.textContent = 'Zu wenige Videobilder in diesem Abschnitt.'; return; }
    wipe(); busy = true;
    const job = generation, sid = session, source = activeFrames();
    const start = selected[0].t;
    info.textContent = 'Bildreihe wird erstellt …'; update();
    try {
      for (let i = 0; i < selected.length; i++) {
        const f = selected[i];
        if (job !== generation || sid !== session || source !== activeFrames()) return;
        const image = await decodeBlob(f.blob);
        try {
          if (job !== generation || sid !== session || source !== activeFrames()) return;
          const tile = document.createElement('button'); tile.type = 'button'; tile.className = 'seq-tile';
          const c = document.createElement('canvas');
          const w = image.width || image.naturalWidth, h = image.height || image.naturalHeight;
          const scale = Math.min(1, 480 / Math.max(w, h));
          c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
          c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
          const caption = document.createElement('span'); caption.textContent = String(i + 1) + ' · ' + fmt(f.t - start);
          const time = f.t;
          tile.append(c, caption); tile.setAttribute('aria-label', 'Bild ' + (i + 1) + ', ' + fmt(time - start) + ', im Analysebild öffnen');
          tile.onclick = () => { if (activeFrames() === source && session === sid) { seek(time); el('screen').scrollIntoView({block:'center', behavior:'smooth'}); } };
          grid.append(tile);
        } finally { image.close?.(); }
      }
      if (job === generation) info.textContent = selected.length + ' Bilder · Dauer ' + fmt(selected.at(-1).t - start) + ' · Antippen öffnet das Bild zur Analyse. Zeitangaben basieren auf den tatsächlich erfassten Bildern.';
    } catch (e) {
      if (job === generation) { wipe(); info.textContent = 'Bildreihe konnte nicht erstellt werden. Bitte erneut versuchen.'; }
    } finally { if (job === generation) { busy = false; update(); } }
  }
  markA.onclick = () => { if (!validFrame()) return; wipe(); a = shown.t; update(); };
  markB.onclick = () => { if (!validFrame()) return; wipe(); b = shown.t; update(); };
  quick.onclick = () => {
    if (busy || activeFrames().length < 2) return;
    if (mode !== 'paused') pause();
    const list = activeFrames(); b = list.at(-1).t; a = (list.find(f => f.t >= b - 2000) || list[0]).t;
    wipe(); update(); build();
  };
  make.onclick = build; clear.onclick = reset;
  window.addEventListener('sportanalyse:reset', reset);
  window.addEventListener('sportanalyse:state', update);
  window.addEventListener('pagehide', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  update();
})();
