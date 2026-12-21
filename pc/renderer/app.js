(function(){
'use strict';
const $=id=>document.getElementById(id);
const PAGE=120;
let CFG={},SESS=null,INFO=null,T='live',CAT='all',SHOWN=PAGE;
const DATA={live:null,vod:null,series:null},CATS={live:[],vod:[],series:[]};
let hls=null,mp=null;

function toast(m,ms){const t=$('toast');t.textContent=m;t.style.display='block';clearTimeout(toast._t);toast._t=setTimeout(()=>t.style.display='none',ms||2600)}
function el(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
function fmtDate(s){const d=new Date(s*1000);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}

/* ---------- login ---------- */
async function doLogin(u,p,remember,silent){
  $('lerr').textContent='';
  if(!u||!p){$('lerr').textContent='اكتب اسم المستخدم وكلمة المرور';return}
  if(CFG.maintenance&&CFG.maintenance.on){$('lerr').textContent=CFG.maintenance.text||'التطبيق تحت الصيانة';return}
  $('lgo').disabled=true;$('lgo').textContent='جاري الدخول...';
  let r;try{r=await api.login(u,p)}catch(e){r={ok:false}}
  $('lgo').disabled=false;$('lgo').textContent='تسجيل الدخول';
  if(!r.ok){$('lerr').textContent=silent?'':'بيانات الدخول غير صحيحة أو السيرفر غير متاح';return}
  if(Array.isArray(CFG.blocked)&&CFG.blocked.map(x=>String(x).toLowerCase()).includes(u.toLowerCase())){
    await api.logout();$('lerr').textContent='هذا الحساب محظور. تواصل مع الدعم.';return}
  if(remember)api.secret.set({u,p});else api.secret.clear();
  INFO=r.info;SESS=await api.session();
  enterHome();
}
function enterHome(){
  $('login').style.display='none';$('home').style.display='flex';
  const ex=INFO&&INFO.exp_date;
  if(ex&&!isNaN(+ex)){const left=Math.ceil((+ex*1000-Date.now())/86400000);$('exp').textContent='ينتهي '+fmtDate(+ex)+(left>=0?' (باقي '+left+' يوم)':' (منتهي)')}
  else $('exp').textContent=ex===null||ex===''||ex==='null'?'اشتراك مفتوح':'';
  setTab('live');
  showMessage();showAd();checkUpdate();
}
$('lgo').onclick=()=>doLogin($('lu').value.trim(),$('lp').value,$('lrem').checked);
$('lp').addEventListener('keydown',e=>{if(e.key==='Enter')$('lgo').click()});
$('lu').addEventListener('keydown',e=>{if(e.key==='Enter')$('lp').focus()});
$('lvip').onclick=()=>api.open('vip');$('lstore').onclick=()=>api.open('store');
$('bvip').onclick=()=>api.open('vip');$('bstore').onclick=()=>api.open('store');
$('bout').onclick=async()=>{await api.logout();await api.secret.clear();stopPlay();location.reload()};

/* ---------- data ---------- */
const ACT={live:['get_live_categories','get_live_streams'],vod:['get_vod_categories','get_vod_streams'],series:['get_series_categories','get_series']};
async function loadTab(t){
  if(DATA[t])return;
  toast('جاري التحميل...',60000);
  try{
    const [c,s]=await Promise.all([api.call(ACT[t][0]),api.call(ACT[t][1])]);
    CATS[t]=Array.isArray(c)?c:[];DATA[t]=Array.isArray(s)?s:[];
  }catch(e){DATA[t]=[];CATS[t]=[];toast('تعذر تحميل البيانات');return}
  $('toast').style.display='none';
}
async function setTab(t){
  T=t;CAT='all';SHOWN=PAGE;$('q').value='';
  [...$('tabs').children].forEach(b=>b.classList.toggle('on',b.dataset.t===t));
  await loadTab(t);
  drawCats();draw();
}
$('tabs').onclick=e=>{const b=e.target.closest('button');if(b)setTab(b.dataset.t)};
$('q').addEventListener('input',()=>{SHOWN=PAGE;draw()});
$('bmore').onclick=()=>{SHOWN+=PAGE;draw()};

function drawCats(){
  const a=$('cats');a.innerHTML='';
  const add=(id,name)=>{const b=el('button',CAT===id?'on':'',name);b.onclick=()=>{CAT=id;SHOWN=PAGE;drawCats();draw()};a.appendChild(b)};
  add('all','الكل');
  CATS[T].forEach(c=>add(String(c.category_id),c.category_name||'—'));
}
function list(){
  let a=DATA[T]||[];
  if(CAT!=='all')a=a.filter(x=>String(x.category_id)===CAT);
  const q=$('q').value.trim().toLowerCase();
  if(q)a=a.filter(x=>String(x.name||'').toLowerCase().includes(q));
  return a;
}
function draw(){
  const g=$('grid');g.innerHTML='';
  const a=list();
  a.slice(0,SHOWN).forEach(x=>{
    const c=el('div','it'+(T==='live'?' live':''));c.tabIndex=0;
    const im=el('div','im');im.appendChild(el('span','',T==='live'?'📺':'🎬'));
    const src=T==='series'?x.cover:x.stream_icon;
    if(src){const i=new Image();i.loading='lazy';i.src=src;i.onerror=()=>i.remove();im.appendChild(i)}
    c.appendChild(im);c.appendChild(el('div','nm',x.name||''));
    const go=()=>open(x);c.onclick=go;c.onkeydown=e=>{if(e.key==='Enter')go()};
    g.appendChild(c);
  });
  if(!a.length)g.appendChild(el('div','',DATA[T]?'لا توجد نتائج':''));
  $('more').style.display=a.length>SHOWN?'block':'none';
}

/* ---------- open item ---------- */
function open(x){
  if(T==='live')return playLive(x);
  if(T==='vod')return play(SESS.host+'/movie/'+SESS.user+'/'+SESS.pass+'/'+x.stream_id+'.'+(x.container_extension||'mp4'),x.name);
  return openSeries(x);
}
function modal(build){const b=$('mbox');b.innerHTML='';build(b);$('modal').classList.add('on')}
function closeModal(){$('modal').classList.remove('on')}
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()});
async function openSeries(x){
  modal(b=>{b.appendChild(el('h3','',x.name));b.appendChild(el('div','','جاري التحميل...'))});
  let info;try{info=await api.call('get_series_info',{series_id:String(x.series_id)})}catch(e){info=null}
  const eps=(info&&info.episodes)||{};
  const keys=Object.keys(eps).sort((a,b)=>a-b);
  modal(b=>{
    b.appendChild(el('h3','',x.name));
    if(!keys.length){b.appendChild(el('div','','لا توجد حلقات'));}
    else{
      const sel=document.createElement('select');
      keys.forEach(k=>{const o=el('option','','الموسم '+k);o.value=k;sel.appendChild(o)});
      const box=el('div');
      const fill=()=>{box.innerHTML='';(eps[sel.value]||[]).forEach((e,i)=>{
        const bt=el('button','ep',(e.episode_num||i+1)+' - '+(e.title||'حلقة'));
        bt.onclick=()=>{closeModal();play(SESS.host+'/series/'+SESS.user+'/'+SESS.pass+'/'+e.id+'.'+(e.container_extension||'mp4'),x.name+' - '+(e.title||''))};
        box.appendChild(bt)})};
      sel.onchange=fill;b.appendChild(sel);b.appendChild(box);fill();
    }
    const r=el('div','row');const c=el('button','btn','إغلاق');c.onclick=closeModal;r.appendChild(c);b.appendChild(r);
  });
}

/* ---------- player ---------- */
function stopPlay(){
  try{if(hls){hls.destroy();hls=null}}catch(e){}
  try{if(mp){mp.destroy();mp=null}}catch(e){}
  const v=$('vid');try{v.pause();v.removeAttribute('src');v.load()}catch(e){}
}
function showPlayer(title){$('ptitle').textContent=title||'';$('perr').textContent='';$('player').classList.add('on','show');setTimeout(()=>$('player').classList.remove('show'),3000)}
function closePlayer(){stopPlay();$('player').classList.remove('on')}
$('pclose').onclick=closePlayer;
$('player').addEventListener('mousemove',()=>{$('player').classList.add('show');clearTimeout(closePlayer._t);closePlayer._t=setTimeout(()=>$('player').classList.remove('show'),2500)});

function viaHls(url,onFatal){
  const v=$('vid');
  if(window.Hls&&Hls.isSupported()){
    hls=new Hls({enableWorker:true,lowLatencyMode:false});
    hls.on(Hls.Events.ERROR,(e,d)=>{if(d&&d.fatal)onFatal&&onFatal()});
    hls.loadSource(url);hls.attachMedia(v);
    hls.on(Hls.Events.MANIFEST_PARSED,()=>v.play().catch(()=>{}));
  }else{v.src=url;v.play().catch(()=>{});v.onerror=()=>onFatal&&onFatal()}
}
function viaTs(url,onFatal){
  const v=$('vid');
  if(window.mpegts&&mpegts.isSupported()){
    mp=mpegts.createPlayer({type:'mpegts',isLive:true,url},{enableWorker:true,liveBufferLatencyChasing:true});
    mp.on(mpegts.Events.ERROR,()=>onFatal&&onFatal());
    mp.attachMediaElement(v);mp.load();mp.play();
  }else onFatal&&onFatal();
}
function playLive(x){
  const base=SESS.host+'/live/'+SESS.user+'/'+SESS.pass+'/'+x.stream_id;
  stopPlay();showPlayer(x.name);
  viaHls(base+'.m3u8',()=>{stopPlay();viaTs(base+'.ts',()=>{$('perr').textContent='تعذر تشغيل القناة'})});
}
function play(url,title){
  stopPlay();showPlayer(title);
  const v=$('vid');
  if(/\.m3u8(\?|$)/i.test(url))viaHls(url,()=>{$('perr').textContent='تعذر التشغيل'});
  else if(/\.ts(\?|$)/i.test(url))viaTs(url,()=>{$('perr').textContent='تعذر التشغيل'});
  else{v.src=url;v.onerror=()=>{$('perr').textContent='تعذر التشغيل (قد يكون الصيغة غير مدعومة)'};v.play().catch(()=>{})}
}
api.onPlay((u,t)=>play(u,t));
document.addEventListener('keydown',e=>{
  const pl=$('player').classList.contains('on');
  if(e.key==='Escape'){if(pl)closePlayer();else if($('adov').classList.contains('on'))$('adov').classList.remove('on');else closeModal();return}
  if(!pl)return;
  const v=$('vid');
  if(e.key===' '){e.preventDefault();v.paused?v.play():v.pause()}
  else if(e.key==='ArrowRight'){v.currentTime=Math.max(0,v.currentTime-10)}
  else if(e.key==='ArrowLeft'){v.currentTime+=10}
  else if(e.key==='f'||e.key==='F'){document.fullscreenElement?document.exitFullscreen():$('player').requestFullscreen()}
});
$('vid').addEventListener('dblclick',()=>{document.fullscreenElement?document.exitFullscreen():$('player').requestFullscreen()});

/* ---------- remote config extras ---------- */
function showMessage(){
  const m=CFG.message;if(!m||!m.on||!m.text)return;
  let seen='';try{seen=localStorage.getItem('msg_seen')||''}catch(e){}
  if(seen===String(m.id))return;
  modal(b=>{b.appendChild(el('h3','',m.title||'تنبيه'));const t=el('div','',m.text);t.style.whiteSpace='pre-wrap';b.appendChild(t);
    const r=el('div','row');const c=el('button','btn p','حسناً');c.onclick=()=>{try{localStorage.setItem('msg_seen',String(m.id))}catch(e){}closeModal()};r.appendChild(c);b.appendChild(r)});
}
function showAd(){
  const a=CFG.ad;if(!a||!a.on)return;
  const b=$('adbox');b.innerHTML='';
  if(a.title)b.appendChild(el('h3','',a.title));
  if(a.image){const i=new Image();i.className='adimg';i.src=a.image;i.onclick=()=>{if(a.url)api.ext(a.url)};b.appendChild(i)}
  if(a.text){const t=el('div','',a.text);t.style.margin='10px 0';b.appendChild(t)}
  const r=el('div','row');
  if(a.url){const g=el('button','btn p',a.button||'فتح الرابط');g.style.flex='1';g.onclick=()=>{$('adov').classList.remove('on');api.ext(a.url)};r.appendChild(g)}
  const l=el('button','btn','لاحقاً');l.style.flex='1';l.onclick=()=>$('adov').classList.remove('on');r.appendChild(l);
  b.appendChild(r);
  let n=0;const tm=setInterval(()=>{n++;if(!$('modal').classList.contains('on')){clearInterval(tm);$('adov').classList.add('on')}else if(n>40)clearInterval(tm)},1200);
}
function cmp(a,b){const x=String(a).split('.').map(Number),y=String(b).split('.').map(Number);for(let i=0;i<3;i++){if((x[i]||0)!==(y[i]||0))return (x[i]||0)>(y[i]||0)?1:-1}return 0}
async function checkUpdate(){
  try{
    const cur=await api.version(),p=CFG.pc;
    if(p&&p.version&&p.url&&cmp(p.version,cur)>0){
      const u=$('upd');u.innerHTML='';u.appendChild(document.createTextNode('يوجد تحديث جديد ('+p.version+') '));
      const a=el('a','','تحميل التحديث');a.onclick=()=>api.ext(p.url);u.appendChild(a);u.style.display='block';
    }
  }catch(e){}
}

/* ---------- start ---------- */
(async function init(){
  try{CFG=await api.cfg()||{}}catch(e){CFG={}}
  if(CFG.maintenance&&CFG.maintenance.on)$('lerr').textContent=CFG.maintenance.text||'التطبيق تحت الصيانة';
  let c=null;try{c=await api.secret.get()}catch(e){}
  if(c&&c.u&&c.p){$('lu').value=c.u;$('lp').value=c.p;doLogin(c.u,c.p,true,true)}
})();
})();
