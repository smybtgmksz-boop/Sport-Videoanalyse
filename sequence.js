'use strict';
(() => {
  const el = id => document.getElementById(id);
  const grid = el('seqGrid'), info = el('seqInfo');
  const markA = el('seqA'), markB = el('seqB'), quick = el('seqQuick'), make = el('seqMake'), clear = el('seqClear'), count = el('seqCount');
  let a = null, b = null, generation = 0, busy = false;
  const fmt = t => (t / 1000).toFixed(2).replace('.', ',') + ' s';
  const board = el('boardCanvas'), boardResult = el('boardResult'), boardInfo = el('boardInfo');
  function clearBoard(){
    board.width=0;board.height=0;boardResult.hidden=true;boardInfo.textContent='';
    el('seqDetails').open=false;
  }
  function boardLayout(n,w,h){
    const cols=6, rows=Math.ceil(n/cols), pad=24, gap=12, title=62, caption=42;
    return {cols,rows,pad,gap,title,caption,width:pad*2+cols*w+(cols-1)*gap,height:pad*2+title+rows*(h+caption)+(rows-1)*gap};
  }
  function drawBoard(){
    const canvases=Array.from(grid.querySelectorAll('canvas'));
    if(canvases.length<2)return false;
    const w=canvases[0].width,h=canvases[0].height;
    if(!w||!h)return false;
    const layout=boardLayout(canvases.length,w,h);
    board.width=layout.width;board.height=layout.height;
    const ctx=board.getContext('2d');if(!ctx)throw Error('Bildtafel nicht verfügbar');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,board.width,board.height);
    ctx.fillStyle='#20334b';ctx.font='bold 30px system-ui, sans-serif';ctx.textBaseline='top';
    ctx.fillText('BEWEGUNGSREIHE',layout.pad,layout.pad);
    ctx.font='20px system-ui, sans-serif';ctx.fillStyle='#475569';ctx.textAlign='right';
    ctx.fillText(canvases.length+' Bilder | Zeit ab Startbild',board.width-layout.pad,layout.pad+5);
    ctx.textAlign='left';
    const labels=Array.from(grid.querySelectorAll('.seq-tile span')).map(s=>s.textContent);
    for(let i=0;i<canvases.length;i++){
      const c=canvases[i],x=layout.pad+(i%6)*(w+layout.gap),y=layout.pad+layout.title+Math.floor(i/6)*(h+layout.caption+layout.gap);
      const scale=Math.min(w/c.width,h/c.height),iw=c.width*scale,ih=c.height*scale;
      ctx.fillStyle='#f0f3f6';ctx.fillRect(x,y,w,h);
      ctx.drawImage(c,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
      ctx.fillStyle='#20334b';ctx.font='bold 24px system-ui, sans-serif';
      ctx.fillText(labels[i]||String(i+1),x,y+h+8);
    }
    boardResult.hidden=false;
    boardInfo.textContent=canvases.length+' Bilder · '+layout.cols+' Spalten × '+layout.rows+' Reihen · Ein Gesamtbild, lokal erzeugt. Einzelbilder unten zur Analyse öffnen.';
    return true;
  }
  function wipe() {
    clearBoard();
    generation++; busy = false;
    grid.querySelectorAll('canvas').forEach(c => { c.width = 0; c.height = 0; });
    grid.replaceChildren();
  }
  function reset() { wipe(); a = b = null; update(); }
  function validFrame() {
    return mode === 'paused' && !decoding && shown && shown === desired && activeFrames().includes(shown);
  }
  function update() {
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
          const scale = Math.min(1, 640 / Math.max(w, h));
          c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
          c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
          const caption = document.createElement('span'); caption.textContent = String(i + 1) + ' · ' + fmt(f.t - start);
          const time = f.t;
          tile.append(c, caption); tile.setAttribute('aria-label', 'Bild ' + (i + 1) + ', ' + fmt(time - start) + ', im Analysebild öffnen');
          tile.onclick = () => { if (activeFrames() === source && session === sid) { seek(time); el('screen').scrollIntoView({block:'center', behavior:'smooth'}); } };
          grid.append(tile);
        } finally { image.close?.(); }
      }
      if (job === generation) {
        info.textContent = selected.length + ' Bilder · Dauer ' + fmt(selected.at(-1).t - start) + ' · Zeitangaben basieren auf den tatsächlich erfassten Bildern.';
        try { drawBoard(); } catch(e) { clearBoard(); el('seqDetails').open=true; info.textContent += ' · Gesamtbild konnte nicht erstellt werden. Einzelbilder sind verfügbar.'; }
      }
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
