'use strict';
const $=id=>document.getElementById(id), video=$('source'), pic=$('picture'), ink=$('ink'), pc=pic.getContext('2d'), ic=ink.getContext('2d'), capture=document.createElement('canvas'), cc=capture.getContext('2d',{alpha:false});
const FPS=15, BUFFER=35, MAX_BYTES=48*1024*1024; const mobile=matchMedia("(pointer: coarse)").matches; let frameBytes=0, facing="environment", currentDevice="", analysisFrames=null;let stream=null,frames=[],mode='off',cursor=0,shown=null,session=0,encoding=false,decoding=false,lastCapture=0,lastTick=0,raf=0,marks=[],draft=null,anglePts=[],tool='pen',drawing=false,lastUI=0,starting=false;
const controlIds=['live','pause','back','next','rewind','play','timeline'];
function status(msg,error=false){$('status').textContent=msg;$('status').classList.toggle('error',error)}
function updateButtons(){for(const id of controlIds)$(id).disabled=!frames.length;$('start').disabled=starting||!!stream||!$('rules').checked;$('rules').disabled=starting||!!stream;$('stop').disabled=!stream&&!starting;$('camera').disabled=starting;$('quality').disabled=starting||!!stream;$('flip').disabled=starting||!$('rules').checked;$('pause').setAttribute('aria-pressed',mode==='paused');$('live').setAttribute('aria-pressed',mode==='delay');$('play').setAttribute('aria-pressed',mode==='play');$('mode').textContent=mode==='off'?'KAMERA AUS':mode==='delay'?(+ $('delay').value===0?'LIVE':`DELAY · ${$('delay').value} s`):mode==='paused'?'STOPPBILD':`WIEDERGABE · ${$('speed').value.replace('.',',')}×`;window.dispatchEvent(new Event('sportanalyse:state'));}
function resetMarks(){marks=[];draft=null;anglePts=[];drawing=false;redrawInk()}
function switchMode(m){if(mode!==m&&m!=='paused')resetMarks();if(m==='delay'&&mode!=='delay'){window.dispatchEvent(new Event('sportanalyse:reset'));analysisFrames=null;frames=[];frameBytes=0;shown=null;desired=null;pc.clearRect(0,0,pic.width,pic.height);lastCapture=0;}else if((m==='paused'||m==='play')&&mode==='delay'){analysisFrames=frames.slice();}mode=m;lastTick=performance.now();updateButtons()}
const QUALITY_PROFILES={standard:{long:640,short:360,requestWidth:960,requestHeight:720,jpeg:.75},hd:{long:1280,short:720,requestWidth:1280,requestHeight:720,jpeg:.88},fullhd:{long:1920,short:1080,requestWidth:1920,requestHeight:1080,jpeg:.90}};
let quality=QUALITY_PROFILES.hd;
function captureSize(w,h,profile){
 if(!(w>0&&h>0))return null;
 const scale=Math.min(1,profile.long/Math.max(w,h),profile.short/Math.min(w,h));
 return {w:Math.max(1,Math.round(w*scale)),h:Math.max(1,Math.round(h*scale))};
}
function resolutionInfo(){
 const el=$('resolutionInfo');
 el.textContent=stream&&video.videoWidth&&video.videoHeight?'Kamera: '+video.videoWidth+' × '+video.videoHeight+' px · Analyse: '+pic.width+' × '+pic.height+' px · Ziel: bis zu '+FPS+' Bilder/s. Höhere Qualität kann die verfügbare Pufferdauer verkürzen.':'Qualität vor Kamerastart wählen. HD empfohlen; Full HD benötigt mehr Speicher.';
}
function dimensions(){
 const size=captureSize(video.videoWidth,video.videoHeight,quality);
 if(!size)return;
 for(const c of [capture,pic,ink]){c.width=size.w;c.height=size.h}
 $('screen').style.setProperty('--ratio',size.w/size.h);
 pc.fillStyle='#080b10';pc.fillRect(0,0,size.w,size.h);resolutionInfo();
}
async function cameras(){try{const list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'),sel=$('camera'),previous=sel.value;sel.replaceChildren(new Option('Standardkamera',''),new Option('Rückkamera (falls vorhanden)','@environment'),new Option('Frontkamera (falls vorhanden)','@user'));list.filter(d=>d.deviceId).forEach((d,i)=>sel.add(new Option(d.label||`Kamera ${i+1}`,d.deviceId)));if([...sel.options].some(o=>o.value===previous))sel.value=previous}catch{}}
async function start(){if(starting||stream||!$('rules').checked)return;if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){status('Kein Kamerazugriff in dieser Ansicht. Öffne die Web-App direkt in Safari, Chrome oder Edge über HTTPS (am PC für Tests auch localhost).',true);return}quality=QUALITY_PROFILES[$('quality').value]||QUALITY_PROFILES.hd;starting=true;const s=++session;updateButtons();status('Kamera wird geöffnet. Bitte den Kamerazugriff erlauben.');try{const id=$('camera').value;const requested=id.startsWith('@')?id.slice(1):null;const input=await navigator.mediaDevices.getUserMedia({audio:false,video:{...(id&&!requested?{deviceId:{exact:id}}:requested||mobile?{facingMode:{ideal:requested||facing}}:{}),width:{ideal:quality.requestWidth},height:{ideal:quality.requestHeight},frameRate:{ideal:30}}});if(s!==session){input.getTracks().forEach(t=>t.stop());return}stream=input;const settings=stream.getVideoTracks()[0].getSettings?.()||{};facing=settings.facingMode||requested||facing;currentDevice=settings.deviceId||'';video.muted=true;video.playsInline=true;video.srcObject=stream;await video.play();if(s!==session)return;dimensions();for(const t of stream.getVideoTracks())t.addEventListener('ended',()=>{if(s===session){stop();status('Kameraverbindung beendet.',true)}});frames=[];analysisFrames=null;frameBytes=0;shown=null;desired=null;cursor=0;lastCapture=0;lastUI=0;encoding=false;decoding=false;resetMarks();$('overlay').hidden=true;switchMode('delay');status('Kamera aktiv · Zeitpuffer wird aufgebaut.');cameras();raf=requestAnimationFrame(loop)}catch(e){if(s===session){stop();status('Kamera konnte nicht gestartet werden: '+(e.name==='NotAllowedError'?'Zugriff verweigert. Kameraberechtigungen des Browsers und Geräts prüfen.':e.message||e.name),true)}}finally{if(s===session){starting=false;updateButtons()}}}
function stop(){window.dispatchEvent(new Event('sportanalyse:reset'));++session;cancelAnimationFrame(raf);stream?.getTracks().forEach(t=>t.stop());stream=null;video.pause();video.srcObject=null;frames=[];analysisFrames=null;frameBytes=0;shown=null;desired=null;encoding=false;decoding=false;starting=false;cursor=0;pc.clearRect(0,0,pic.width,pic.height);cc.clearRect(0,0,capture.width,capture.height);capture.width=capture.width;resetMarks();mode='off';$('overlay').hidden=false;$('timeline').value=0;$('position').textContent='–';status('Kamera aus. Videopuffer gelöscht.');resolutionInfo();updateButtons()}
function activeFrames(){return analysisFrames||frames} function getFrame(t){const frames=activeFrames();if(!frames.length)return null;let lo=0,hi=frames.length-1;while(lo<hi){let mid=Math.ceil((lo+hi)/2);if(frames[mid].t<=t)lo=mid;else hi=mid-1}return frames[lo]}
let desired=null;
async function decodeBlob(blob){if(typeof createImageBitmap==='function'){try{return await createImageBitmap(blob)}catch{}}const url=URL.createObjectURL(blob);try{return await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=url})}finally{URL.revokeObjectURL(url)}}
async function render(f){if(!f)return;desired=f;if(decoding||f===shown)return;decoding=true;const s=session;try{const bitmap=await decodeBlob(f.blob);if(s===session&&activeFrames().includes(f)&&(mode!=='paused'||desired===f)){pc.drawImage(bitmap,0,0,pic.width,pic.height);shown=f}bitmap.close?.()}catch(e){if(s===session)status('Ein Videobild konnte nicht gelesen werden.',true)}finally{if(s===session){decoding=false;if(desired&&desired!==shown&&desired!==f)render(desired)}}}
function loop(now){if(!stream)return;raf=requestAnimationFrame(loop);const dt=Math.min(250,Math.max(0,now-lastTick));lastTick=now;if(mode==='delay'&&!encoding&&!decoding&&video.videoWidth&&video.videoHeight&&(captureSize(video.videoWidth,video.videoHeight,quality).w!==pic.width||captureSize(video.videoWidth,video.videoHeight,quality).h!==pic.height)){frames=[];frameBytes=0;shown=null;desired=null;dimensions();resetMarks()}if(mode==='delay'&&!encoding&&video.readyState>=2&&now-lastCapture>=1000/FPS){lastCapture=now;encoding=true;const s=session;cc.drawImage(video,0,0,capture.width,capture.height);capture.toBlob(blob=>{if(s!==session)return;encoding=false;if(mode!=='delay')return;if(blob){frames.push({t:now,blob});frameBytes+=blob.size;while(frames.length>1&&(frames[0].t<now-BUFFER*1000||frameBytes>MAX_BYTES))frameBytes-=frames.shift().blob.size}},'image/jpeg',quality.jpeg)}const active=activeFrames();if(!active.length)return;const first=active[0].t,last=active.at(-1).t;if(mode==='delay'){cursor=Math.max(first,last-+$('delay').value*1000);render(getFrame(cursor))}else if(mode==='play'){cursor=Math.max(first,cursor+dt*+$('speed').value);if(cursor>=last){cursor=last;switchMode('paused')}render(getFrame(cursor))}if(now-lastUI>150){lastUI=now;updateButtons();const tl=$('timeline');tl.max=Math.max(.01,(last-first)/1000);tl.value=Math.max(0,Math.min(+tl.max,(cursor-first)/1000));$('position').textContent=`−${Math.max(0,(last-cursor)/1000).toFixed(1).replace('.',',')} s`;if(mode==='delay'){const want=+$('delay').value,have=(last-first)/1000;status(want>have&&frames.length>1&&frameBytes+frames.at(-1).blob.size>MAX_BYTES?'Speicherlimit: '+have.toFixed(1).replace('.',',')+' s verfügbar · für längeren Delay niedrigere Qualität wählen.':want>have?`Zeitpuffer wird aufgebaut: ${have.toFixed(1).replace('.',',')} von ${want} s`:`Kamera aktiv · ${Math.min(BUFFER,Math.round(have))} s im Puffer · ca. ${FPS} Bilder/s`)}}}
function pause(){if(!shown&&!frames.length)return;cursor=shown?.t??frames.at(-1).t;desired=shown||getFrame(cursor);switchMode('paused');render(desired)}
function seek(t){if(!activeFrames().length)return;switchMode('paused');const frames=activeFrames();resetMarks();cursor=Math.max(frames[0].t,Math.min(frames.at(-1).t,t));render(getFrame(cursor))}
function step(dir){const frames=activeFrames();if(!frames.length)return;const t=cursor;let i=frames.findIndex(f=>f.t>=t-.1);if(i<0)i=frames.length-1;seek(frames[Math.max(0,Math.min(frames.length-1,i+dir))].t)}
$('quality').onchange=resolutionInfo;$('rules').onchange=updateButtons;$('start').onclick=start;$('stop').onclick=()=>{stop();$('rules').checked=false;updateButtons()};
async function changeCamera(){if(starting)return;if(stream){stop();await start()}}
$('camera').onchange=changeCamera;
$('flip').onclick=()=>{const sel=$('camera');const target=(sel.value==='@user'||(sel.value!=='@environment'&&facing==='user'))?'environment':'user';sel.value='@'+target;if(stream){stop();start()}else start()};
if(mobile)$('camera').value='@environment';
$('live').onclick=()=>switchMode('delay');$('pause').onclick=pause;$('back').onclick=()=>step(-1);$('next').onclick=()=>step(1);$('rewind').onclick=()=>seek(cursor-5000);$('play').onclick=()=>{if(!frames.length)return;if(mode==='play'){pause();return}switchMode('play')};$('delay').oninput=()=>{$('delayValue').textContent=$('delay').value+' s';if(stream)switchMode('delay')};$('speed').onchange=updateButtons;$('timeline').oninput=()=>{if(frames.length)seek(activeFrames()[0].t+ +$('timeline').value*1000)};window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden&&(stream||starting)){stop();$('rules').checked=false;updateButtons();status('Kamera beim Verlassen der Seite gestoppt. Bitte erneut starten.')}});
function point(e){const r=ink.getBoundingClientRect();return {x:Math.max(0,Math.min(ink.width,(e.clientX-r.left)*ink.width/r.width)),y:Math.max(0,Math.min(ink.height,(e.clientY-r.top)*ink.height/r.height))}}
function path(pts){if(!pts.length)return;ic.beginPath();ic.moveTo(pts[0].x,pts[0].y);for(const p of pts.slice(1))ic.lineTo(p.x,p.y);ic.stroke()}
function paint(m){const p=m.p[0],q=m.p.at(-1);ic.strokeStyle=ic.fillStyle=m.color;ic.lineWidth=Math.max(2,ink.width/240);ic.lineCap='round';ic.lineJoin='round';if(m.tool==='pen'||m.tool==='line')path(m.p);else if(m.tool==='circle'){ic.beginPath();ic.ellipse((p.x+q.x)/2,(p.y+q.y)/2,Math.max(.1,Math.abs(p.x-q.x)/2),Math.max(.1,Math.abs(p.y-q.y)/2),0,0,2*Math.PI);ic.stroke()}else if(m.tool==='arrow'){path(m.p);const a=Math.atan2(q.y-p.y,q.x-p.x),l=Math.max(9,ink.width/45);path([{x:q.x-l*Math.cos(a-.5),y:q.y-l*Math.sin(a-.5)},q,{x:q.x-l*Math.cos(a+.5),y:q.y-l*Math.sin(a+.5)}])}else if(m.tool==='angle'){path(m.p);for(const v of m.p){ic.beginPath();ic.arc(v.x,v.y,3,0,2*Math.PI);ic.fill()}if(m.p.length===3){const [a,b,c]=m.p,u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y},n=Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y);if(n>0){let aa=Math.atan2(u.y,u.x),bb=Math.atan2(v.y,v.x),d=((bb-aa+3*Math.PI)%(2*Math.PI))-Math.PI;ic.beginPath();ic.arc(b.x,b.y,Math.max(8,Math.min(24,Math.hypot(u.x,u.y)/2,Math.hypot(v.x,v.y)/2)),aa,aa+d,d<0);ic.stroke();ic.font=`bold ${Math.max(13,ink.width/35)}px system-ui`;ic.strokeStyle='#080b10';ic.lineWidth=4;let label=Math.round(Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/n)))*180/Math.PI)+'°';ic.strokeText(label,b.x+9,b.y-9);ic.fillText(label,b.x+9,b.y-9)}}}}
function redrawInk(){ic.clearRect(0,0,ink.width,ink.height);marks.forEach(paint);if(draft)paint(draft);if(anglePts.length)paint({tool:'angle',p:anglePts,color:$('color').value})}
// Touch drawing is handled separately on devices with native Touch Events.
// Cancel browser panning on the canvas itself, not on the document.
let touchId=null, pointerId=null;
const nativeTouch=('ontouchstart' in window);
function beginStroke(e){
  if(!shown||drawing)return false;
  if(mode!=='paused')pause();
  const p=point(e);
  if(tool==='angle'){
    anglePts.push(p);
    if(anglePts.length===3){marks.push({tool,p:[...anglePts],color:$('color').value});anglePts=[]}
    redrawInk();return true;
  }
  drawing=true;draft={tool,color:$('color').value,p:[p,p]};redrawInk();return true;
}
function moveStroke(e){
  if(!drawing||!draft)return;
  const p=point(e);
  if(tool==='pen')draft.p.push(p);else draft.p[1]=p;
  redrawInk();
}
function finishStroke(e,commit){
  if(drawing&&draft&&commit){
    const p=point(e);
    if(tool==='pen')draft.p.push(p);else draft.p[1]=p;
    marks.push(draft);
  }
  draft=null;drawing=false;redrawInk();
}
function preventPan(e){if(e.cancelable)e.preventDefault()}
function findTouch(list,id){return Array.from(list).find(t=>t.identifier===id)}
ink.addEventListener('touchstart',e=>{
  if(!nativeTouch)return;
  if(!shown&&touchId===null)return;
  preventPan(e);
  if(touchId!==null||pointerId!==null)return;
  const t=e.changedTouches[0];if(!t)return;
  if(beginStroke(t))touchId=t.identifier;
},{passive:false});
ink.addEventListener('touchmove',e=>{
  if(!nativeTouch||touchId===null)return;
  preventPan(e);
  const t=findTouch(e.touches,touchId);if(t)moveStroke(t);
},{passive:false});
function endTouch(e){
  if(!nativeTouch||touchId===null)return;
  const t=findTouch(e.changedTouches,touchId);
  if(!t)return;
  preventPan(e);
  touchId=null;finishStroke(t,e.type==='touchend');
}
ink.addEventListener('touchend',endTouch,{passive:false});
ink.addEventListener('touchcancel',endTouch,{passive:false});
ink.addEventListener('pointerdown',e=>{
  if(nativeTouch&&e.pointerType==='touch')return;
  if(pointerId!==null||touchId!==null||!shown||e.button!==0)return;
  preventPan(e);
  if(beginStroke(e)){pointerId=e.pointerId;try{ink.setPointerCapture(e.pointerId)}catch{}}
});
ink.addEventListener('pointermove',e=>{if(e.pointerId===pointerId){preventPan(e);moveStroke(e)}});
function endPointer(e){
  if(e.pointerId!==pointerId)return;
  pointerId=null;finishStroke(e,e.type==='pointerup');
}
ink.addEventListener('pointerup',endPointer);
ink.addEventListener('pointercancel',endPointer);
ink.addEventListener('lostpointercapture',endPointer);
function releaseDrawing(){touchId=null;pointerId=null;draft=null;drawing=false}
window.addEventListener('sportanalyse:reset',releaseDrawing);
window.addEventListener('pagehide',releaseDrawing);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseDrawing()});
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{tool=b.dataset.tool;anglePts=[];draft=null;drawing=false;document.querySelectorAll('[data-tool]').forEach(x=>x.setAttribute('aria-pressed',x===b));redrawInk()});$('undo').onclick=()=>{if(anglePts.length)anglePts.pop();else marks.pop();redrawInk()};$('clear').onclick=resetMarks;
updateButtons();navigator.mediaDevices?.addEventListener?.('devicechange',()=>{if(stream)cameras()});if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)status('Kamerazugriff hier nicht verfügbar. Öffne die veröffentlichte HTTPS-Adresse direkt in Safari, Chrome oder Edge.',true);

/* Beta fullscreen analysis: same video canvases, same buffer and drawing tools. */
(()=>{
 const app=$('app'),stage=$('stage'),view=$('focusView'),dock=$('focusDock'),hide=$('focusHide'),tools=$('focusTools'),toolbox=$('focusToolbox'),timeline=$('focusTimeline');
 const top=stage.querySelector('.focus-top'),actions=[...stage.querySelectorAll('[data-focus-action]')],toolsButtons=[...stage.querySelectorAll('[data-focus-tool]')];
 let active=false, native=false, priorY=0, collapsed=false, fill=true;
 function sync(){
   if(!active)return;
   const list=activeFrames(), first=list[0]?.t,last=list.at(-1)?.t;
   $('focusStatus').textContent=mode==='paused'?'Stoppbild':mode==='play'?'Wiedergabe':mode==='delay'?'Delay '+$('delay').value+' s':'Kamera aus';
   for(const b of actions){const orig=$(b.dataset.focusAction);b.disabled=orig.disabled;b.setAttribute('aria-pressed',orig.getAttribute('aria-pressed')||'false')}
   for(const b of toolsButtons){b.setAttribute('aria-pressed',String(tool===b.dataset.focusTool));b.disabled=!shown}
   timeline.disabled=list.length<2;timeline.max=list.length>1?Math.max(.01,(last-first)/1000):1;
   timeline.value=list.length?Math.min(+timeline.max,Math.max(0,(cursor-first)/1000)):0;
   $('focusTime').textContent=list.length?'−'+(Math.max(0,last-cursor)/1000).toFixed(1).replace('.',',')+' s':'–';
   $('focusSpeed').value=$('speed').value;$('focusColor').value=$('color').value;
   $('focusUndo').disabled=$('focusClear').disabled=!shown;
 }
 function focusSize(vw,vh,w,h,cover){
   if(!(vw>0&&vh>0&&w>0&&h>0))return null;
   const scale=(cover?Math.max:Math.min)(vw/w,vh/h);
   return {width:w*scale,height:h*scale};
 }
 function fit(){
   if(!active)return;
   const size=focusSize(view.clientWidth,view.clientHeight,pic.width,pic.height,fill);
   if(!size)return;
   const screen=$('screen');
   screen.style.setProperty('--focus-width',size.width+'px');
   screen.style.setProperty('--focus-height',size.height+'px');
   $('focusFit').textContent=fill?'Ganzes Bild':'Ausfüllen';
   $('focusFit').setAttribute('aria-pressed',String(!fill));
 }
 function setDock(on){collapsed=!on;dock.hidden=!on;hide.textContent=on?'Leiste aus':'Leiste ein';hide.setAttribute('aria-expanded',String(on));fit()}
 function setTools(on){toolbox.hidden=!on;tools.setAttribute('aria-expanded',String(on));fit()}
 function leave(){
   if(!active)return;
   active=false;native=false;stage.classList.remove('analysis-fullscreen');document.documentElement.classList.remove('analysis-locked');
   top.hidden=true;dock.hidden=true;toolbox.hidden=true;$('screen').style.removeProperty('--focus-width');$('screen').style.removeProperty('--focus-height');$('full').textContent='⛶ Vollbild';
   window.scrollTo(0,priorY);
 }
 async function exit(){
   if(document.fullscreenElement===stage){try{await document.exitFullscreen()}catch{}}
   leave();
 }
 async function enter(){
   if(active){await exit();return}
   if(!stream){status('Bitte zuerst die Kamera starten und dann Vollbild wählen.');return}
   priorY=window.scrollY;active=true;native=false;fill=true;stage.classList.add('analysis-fullscreen');document.documentElement.classList.add('analysis-locked');
   top.hidden=false;setTools(false);setDock(true);$('full').textContent='⛶ Vollbild verlassen';sync();fit();
   // Keep iPhone in the CSS view; native element fullscreen isn't consistently available there.
   if(!/iPhone|iPod/i.test(navigator.userAgent)&&stage.requestFullscreen){
     try{await stage.requestFullscreen();if(active)native=document.fullscreenElement===stage;else if(document.fullscreenElement===stage)await document.exitFullscreen()}catch{}
   }
   if(active)fit();
 }
 $('full').onclick=enter;$('focusExit').onclick=exit;
 $('focusStop').onclick=()=>{$('stop').click();exit()};
 $('focusFit').onclick=()=>{fill=!fill;fit()};hide.onclick=()=>setDock(collapsed);tools.onclick=()=>setTools(toolbox.hidden);
 for(const b of actions)b.onclick=()=>{$(b.dataset.focusAction).click();sync()};
 for(const b of toolsButtons)b.onclick=()=>{document.querySelector('[data-tool="'+b.dataset.focusTool+'"]').click();sync()};
 $('focusSpeed').onchange=()=>{$('speed').value=$('focusSpeed').value;$('speed').dispatchEvent(new Event('change'));sync()};
 $('focusColor').oninput=()=>{$('color').value=$('focusColor').value;sync()};
 $('focusUndo').onclick=()=>{$('undo').click();sync()};$('focusClear').onclick=()=>{$('clear').click();sync()};
 timeline.oninput=()=>{const list=activeFrames();if(list.length>1)seek(list[0].t+Number(timeline.value)*1000);sync()};
 document.addEventListener('fullscreenchange',()=>{if(!active)return;if(document.fullscreenElement===stage){native=true;fit()}else if(native)leave()});
 document.addEventListener('keydown',e=>{if(active&&e.key==='Escape'){e.preventDefault();exit()}});
 window.addEventListener('sportanalyse:state',()=>{if(active&&!stream)exit();else {sync();fit()}});
 window.addEventListener('resize',fit);video.addEventListener('resize',fit);if(window.visualViewport)window.visualViewport.addEventListener('resize',fit);
 if(typeof ResizeObserver==='function')new ResizeObserver(fit).observe(view);
 window.addEventListener('pagehide',leave);
})();

;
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
