/* ここドコ？ 画面（見た目はstyle.css、ロジックはengine.js） */
(function(){
const {ROUNDS,MAXP,LV,make,score,km,starsOf,stat,setBest,state:S}=window.Engine;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const show=id=>{document.querySelectorAll('.scr').forEach(s=>s.classList.toggle('on',s.id===id))};
const starTxt=n=>'★'.repeat(n)+'<i>'+'★'.repeat(3-n)+'</i>';
function home(){
  let h='<div class="sec">写真を見て4択で答える</div>';
  LV.forEach((l,i)=>{
    if(i===3)h+='<div class="sec">地図にピンを刺す（近いほど高得点）</div>';
    const b=S.best[i]||0;
    h+=`<li><button class="stop ${l.kind}" data-lv="${i}"><span class="dot">${i+1}</span><span class="tx"><span class="stars">${starTxt(starsOf(b))}</span><b>${esc(l.name)}</b><small>${esc(l.sub)}${b?` ・ 最高 ${b.toLocaleString()}点`:''}</small></span></button></li>`;
  });
  $('route').innerHTML=h;show('home');
}
$('route').addEventListener('click',e=>{const b=e.target.closest('[data-lv]');if(b)start(+b.dataset.lv)});

let G=null,gmap,gmark,rmap,rlayer,nextQ=null;
function start(i){
  G={lv:i,L:LV[i],round:0,total:0,log:[]};nextQ=null;show('game');round();
}
async function round(){
  const LVL=G.L;G.round++;G.answered=false;
  $("glv").textContent=LVL.name;$('ground').textContent=`${G.round} / ${ROUNDS}`;$('gscore').textContent=`${G.total.toLocaleString()}点`;
  $('photo').classList.add('hide');$('photo').classList.remove('fit');$('credit').textContent='';
  $('choices').hidden=true;$('mapbox').hidden=true;$('load').hidden=false;$('loadtx').textContent='写真を探しています…';
  let q;
  try{q=await(nextQ||make(LVL));}catch(e){nextQ=null;try{q=await make(LVL)}catch(e2){$('loadtx').innerHTML='写真を読み込めませんでした。<br>通信状況を確認して、もう一度お試しください。<br><br><button class="btn go" id="retry">もう一度</button>';$('retry').onclick=()=>{G.round--;round()};return}}
  nextQ=null;
  if(!G||G.L!==LVL)return;
  G.q=q;
  $('photo').src=q.src;$('photo').classList.remove('hide');$('load').hidden=true;
  $('credit').textContent='写真: '+q.credit;$('credit').href=q.page;
  if(LVL.kind==='choice'){
    $('choices').innerHTML=`<div class="q">${esc(L.q)}</div>`+q.choices.map((c,i)=>`<button class="ch" data-i="${i}">${esc(c)}</button>`).join('');
    $('choices').hidden=false;
  }else{
    $('mapbox').hidden=false;$('mapbox').classList.remove('big');$('guess').disabled=true;
    if(!gmap){gmap=L_map('gmap');gmap.on('click',e=>{if(!$('mapbox').classList.contains('big'))return;place(e.latlng)})}
    if(gmark){gmap.removeLayer(gmark);gmark=null}
    gmap.setView([20,10],1);setTimeout(()=>gmap.invalidateSize(),50);
  }
  if(G.round<ROUNDS)nextQ=make(LVL).catch(()=>null);
}
function L_map(id){
  const m=L.map(id,{worldCopyJump:true,minZoom:1,zoomControl:false,attributionControl:true});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(m);
  m.attributionControl.setPrefix(false);
  return m;
}
function pinIcon(color){return L.divIcon({className:'',iconSize:[30,40],iconAnchor:[15,38],html:`<svg width="30" height="40" viewBox="0 0 30 40"><path d="M15 2C8 2 3 7.2 3 13.6 3 22.5 15 38 15 38s12-15.5 12-24.4C27 7.2 22 2 15 2z" fill="${color}" stroke="#0f1b26" stroke-width="2.5"/><circle cx="15" cy="13.5" r="4.5" fill="#fff"/></svg>`})}
function place(ll){
  if(gmark)gmark.setLatLng(ll);else gmark=L.marker(ll,{icon:pinIcon('#ff4d3d')}).addTo(gmap);
  $('guess').disabled=false;
}
$('mapcover').onclick=()=>{$('mapbox').classList.add('big');setTimeout(()=>gmap.invalidateSize(),300)};
$('mapclose').onclick=()=>{$('mapbox').classList.remove('big');setTimeout(()=>gmap.invalidateSize(),300)};
$('photo').onclick=()=>{$('photo').classList.toggle('fit');$('zh').hidden=true};
$('guess').onclick=()=>{if(!gmark||G.answered)return;G.answered=true;const ll=gmark.getLatLng();const g={lat:ll.lat,lon:((ll.lng+540)%360)-180};
  const d=km(g,G.q);const p=score(G.L,d);result(p,d,g)};
$('choices').addEventListener('click',e=>{const b=e.target.closest('.ch');if(!b||G.answered)return;G.answered=true;
  const ok=b.textContent===G.q.answer;b.classList.add(ok?'good':'bad');
  if(!ok)$('choices').querySelectorAll('.ch').forEach(x=>{if(x.textContent===G.q.answer)x.classList.add('good')});
  setTimeout(()=>result(ok?MAXP:0,null,null,ok),900)});
$('quit').onclick=()=>{G=null;nextQ=null;home()};

function fmtKm(d){return d<1?`${Math.round(d*1000)} m`:d<100?`${d.toFixed(1)} km`:`${Math.round(d).toLocaleString()} km`}
function result(p,d,g,ok){
  const q=G.q,LVL=G.L;G.total+=p;G.log.push({name:q.title,p});
  stat(q.country,LVL.kind==='choice'?ok:p>=MAXP*0.5);
  show('result');
  if(!rmap){rmap=L_map('rmap');rlayer=L.layerGroup().addTo(rmap)}
  rlayer.clearLayers();setTimeout(()=>{rmap.invalidateSize();
    const a=[q.lat,q.lon];L.marker(a,{icon:pinIcon('#2ed3a0')}).addTo(rlayer).bindTooltip('正解',{permanent:true,direction:'top',offset:[0,-34],className:'lbl'});
    if(g){const b=[g.lat,g.lon];L.marker(b,{icon:pinIcon('#ff4d3d')}).addTo(rlayer);
      L.polyline([b,a],{color:'#0f1b26',weight:3,dashArray:'6 8'}).addTo(rlayer);
      rmap.fitBounds(L.latLngBounds([a,b]).pad(0.35),{maxZoom:14});}
    else rmap.setView(a,4);
  },60);
  $('rpts').innerHTML='0<small>点</small>';countUp($('rpts'),p);
  $('rdist').textContent=d==null?(ok?'正解！':'ざんねん…'):`正解まで ${fmtKm(d)}`;
  $('rbar').style.width='0';requestAnimationFrame(()=>requestAnimationFrame(()=>$('rbar').style.width=(p/MAXP*100)+'%'));
  $('rplace').innerHTML=`${esc(q.title)}<small>${esc(q.sub||'')}</small>`;
  let clue=q.desc?`<b>メモ</b>　${esc(q.desc)}`:'';
  if(q.near!=null)clue+=`${clue?'<br>':''}<b>答え</b>　${esc(q.sub)}の都市「${esc(q.title.replace('の近く',''))}」から約${q.near}kmの地点`;
  $('rclue').innerHTML=clue;$('rclue').hidden=!clue;
  $('next').textContent=G.round>=ROUNDS?'結果を見る':'次へ';
}
function countUp(el,to){const t0=performance.now(),dur=800;const f=t=>{const k=Math.min(1,(t-t0)/dur);el.innerHTML=Math.round(to*(1-(1-k)**3)).toLocaleString()+'<small>点</small>';if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)}
$('rphoto').onclick=()=>{show('game');$('choices').hidden=true;$('mapbox').hidden=true;$('zh').hidden=true;
  const back=()=>{$('photo').removeEventListener('dblclick',back)};
  $('loadtx').textContent='';$('load').hidden=true;
  setTimeout(()=>{const b=document.createElement('button');b.className='btn go';b.textContent='結果に戻る';b.style.cssText='position:absolute;right:12px;bottom:calc(14px + var(--safe-b));z-index:700';b.onclick=()=>{b.remove();show('result')};$('game').appendChild(b)},0)};
$('next').onclick=()=>{if(G.round>=ROUNDS)summary();else{show('game');round()}};
function summary(){
  const i=G.lv,tot=G.total;const prev=setBest(i,tot);
  $('slv').textContent=G.L.name+' の結果';$('stotal').textContent=tot.toLocaleString()+'点';
  $('sstars').innerHTML=starTxt(starsOf(tot));
  const nx=LV[i+1];
  $('smsg').textContent=(tot>prev&&prev?'自己ベスト更新！ ':'')+(starsOf(tot)>=2&&nx?`次は「${nx.name}」に挑戦してみよう。`:starsOf(tot)<2?'★2つ（15,000点）を目指してもう一回！':'全レベル制覇、おみごと！');
  $('srows').innerHTML=G.log.map((r,k)=>`<div class="row"><span class="n">${k+1}</span><span class="nm">${esc(r.name)}</span><span class="p">${r.p.toLocaleString()}</span></div>`).join('');
  show('sum');
}
$('shome').onclick=home;$('again').onclick=()=>start(G.lv);
home();
})();
