/* ここドコ？ ゲームエンジン：出題・難易度・採点・写真取得（画面に依存しない） */
(function(){
const ROUNDS=5;
/* 出題の種類。キーは画面側のむずかしさ（country/city/place/coord1〜5）と対応 */
const LV={
 country:{pool:'famous'},
 city:{pool:'city'},
 place:{pool:'known'},
 coord1:{geo:[1e6,1e9],off:4,rad:4000},
 coord2:{geo:[3e5,1e6],off:6,rad:4000},
 coord3:{geo:[1e5,3e5],off:9,rad:5000},
 coord4:{geo:[1e5,1e9],off:22,rad:8000},
 coord5:{geo:[1e5,1e9],off:45,rad:10000},
 /* 日本版 */
 jcountry:{pool:'jfamous'},
 jcity:{pool:'jcity'},
 jplace:{pool:'jknown'},
 jcoord1:{towns:'jtowns',geo:[5e5,1e9],off:3,rad:3000},
 jcoord2:{towns:'jtowns',geo:[1.5e5,5e5],off:4,rad:3000},
 jcoord3:{towns:'jtowns',geo:[3e4,1.5e5],off:5,rad:4000},
 jcoord4:{towns:'jtowns',geo:[1e4,3e5],off:12,rad:6000},
 jcoord5:{towns:'jtowns',geo:[0,5e4],off:22,rad:8000},
};
const rnd=a=>a[Math.floor(Math.random()*a.length)];
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};

/* ---------- storage (local only) ---------- */
const KEY='kokodoko.v1';
let S={best:{},stats:{},recent:[]};
try{Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const cacheGet=k=>{try{const v=JSON.parse(localStorage.getItem('kokodoko.c.'+k));if(v&&Date.now()-v.t<7*864e5)return v.d}catch(e){}return null};
const cacheSet=(k,d)=>{try{localStorage.setItem('kokodoko.c.'+k,JSON.stringify({t:Date.now(),d}))}catch(e){}};

/* ---------- data sources ---------- */
const WD='https://query.wikidata.org/sparql?format=json&query=';
const CM='https://commons.wikimedia.org/w/api.php?format=json&origin=*&action=query';
const pt=s=>{const m=/Point\(([-\d.]+) ([-\d.]+)\)/.exec(s||'');return m?{lon:+m[1],lat:+m[2]}:null};
const fileOf=u=>decodeURIComponent(u.split('Special:FilePath/')[1]||'').replace(/_/g,' ');
async function sparql(q){for(let k=0;;k++){try{const r=await fetch(WD+encodeURIComponent(q));if(!r.ok)throw new Error('wd '+r.status);return (await r.json()).results.bindings}catch(err){if(k>=1)throw err;await new Promise(ok=>setTimeout(ok,1500))}}}
const LAB='SERVICE wikibase:label { bd:serviceParam wikibase:language "ja,en". }';
/* 初級用：子どもでも知っている名所（Wikidata ID）。写真と国は毎回Wikidataから取る */
const FAMOUS='Q64436 Q134883 Q243 Q44440 Q37200 Q10288 Q39671 Q45178 Q9202 Q47476 Q12506 Q5788 Q39231 Q39054 Q118841 Q10285 Q34221 Q48435 Q83125 Q80290 Q12512 Q676203 Q9141 Q213360 Q83063 Q183536 Q82425 Q129846 Q188754 Q83497 Q43473 Q42798 Q4152 Q20892 Q185382 Q133274 Q740066 Q20350 Q71229 Q191763 Q482485 Q221716 Q12495 Q79961 Q724970 Q12501 Q548679 Q41225 Q695604 Q5859 Q19675 Q54495 Q11259 Q35525 Q513 Q5933 Q36332 Q213559 Q2946 Q14452 Q152072 Q172077 Q125445 Q212065 Q180901 Q217265 Q172613 Q33910 Q7296 Q131330 Q38095 Q43278 Q83101 Q190128 Q5317 Q130958 Q80299 Q1374 Q187197 Q134140 Q220915 Q408318 Q223207 Q239477 Q864862 Q183113 Q204871 Q62939 Q69134 Q105893254 Q367943 Q41346 Q208760 Q180376 Q464535 Q11819 Q69992 Q214619 Q29466 Q180422 Q42182 Q11274 Q9188 Q172822 Q129296 Q160659 Q62378 Q641 Q1722 Q2981 Q41116 Q7343 Q4176 Q1045876 Q191739 Q29317 Q18068 Q270983 Q1484 Q28785 Q977422 Q99309 Q189849 Q181324 Q321242 Q131633 Q390275 Q460367 Q873769 Q47721 Q33200 Q187635 Q615183 Q272153 Q215003 Q714828 Q826551 Q836531 Q940843 Q648902 Q5643426 Q421678 Q454019 Q2638276 Q182147 Q1258473 Q7698761 Q21083961';
const NOW='FILTER NOT EXISTS { ?c wdt:P576 [] }';
const QUERIES={
 famous:`SELECT ?item ?itemLabel ?itemDescription ?img ?cLabel ?coord WHERE {
  VALUES ?item { ${FAMOUS.split(' ').map(q=>'wd:'+q).join(' ')} }
  ?item wdt:P18 ?img; wdt:P17 ?c; wdt:P625 ?coord. ${NOW} ${LAB} }`,
 lm:`SELECT ?item ?itemLabel ?itemDescription ?img ?cLabel ?coord ?sl WHERE {
  { ?item wdt:P1435 wd:Q9259 } UNION { ?item wdt:P31 wd:Q570116 }
  ?item wdt:P18 ?img; wdt:P17 ?c; wdt:P625 ?coord; wikibase:sitelinks ?sl. FILTER(?sl >= 45) ${NOW} ${LAB} }`,
 city:`SELECT ?item ?itemLabel ?itemDescription ?img ?cLabel ?coord ?sl WHERE {
  VALUES ?ct { wd:Q515 wd:Q1549591 wd:Q5119 wd:Q1637706 wd:Q200250 wd:Q174844 }
  ?item wdt:P31 ?ct; wdt:P18 ?img; wdt:P17 ?c; wdt:P625 ?coord; wikibase:sitelinks ?sl. FILTER(?sl >= 150) ${NOW} ${LAB} }`,
 jlm:`SELECT ?item ?itemLabel ?itemDescription ?img ?coord ?sl WHERE {
  VALUES ?t { wd:Q570116 wd:Q23413 wd:Q5393308 wd:Q845945 wd:Q1107656 wd:Q8502 wd:Q12280 wd:Q11303 wd:Q46169 wd:Q23397 wd:Q34038 wd:Q40080 wd:Q8072 wd:Q12323 wd:Q2319498 wd:Q4989906 wd:Q1440300 wd:Q11166728 wd:Q55488 wd:Q15243209 wd:Q160742 wd:Q697295 wd:Q2977 wd:Q1088552 }
  ?item wdt:P31 ?t; wdt:P17 wd:Q17; wdt:P18 ?img; wdt:P625 ?coord; wikibase:sitelinks ?sl. FILTER(?sl >= 8) ${LAB} }`,
 jcity:`SELECT ?item ?itemLabel ?itemDescription ?img ?coord ?sl WHERE {
  VALUES ?t { wd:Q494721 wd:Q1059478 wd:Q137773 }
  ?item wdt:P31 ?t; wdt:P18 ?img; wdt:P625 ?coord; wikibase:sitelinks ?sl. FILTER(?sl >= 40) ${LAB} }`,
 jtowns:`SELECT DISTINCT ?item ?itemLabel ?coord ?pop WHERE {
  VALUES ?t { wd:Q494721 wd:Q1059478 wd:Q4174776 wd:Q137773 }
  ?item wdt:P31 ?t; wdt:P1082 ?pop; wdt:P625 ?coord. ${LAB} }`,
 towns:`SELECT DISTINCT ?item ?itemLabel ?cLabel ?coord ?pop WHERE {
  VALUES ?ct { wd:Q515 wd:Q1549591 wd:Q5119 } ?item wdt:P31 ?ct; wdt:P1082 ?pop; wdt:P625 ?coord; wdt:P17 ?c. FILTER(?pop > 100000) ${NOW} ${LAB} }`
};
const pools={};
const NOPIC=/(collage|montage|collection|landmarks|map|flag|coat|logo|skyline_mosaic)/i;
/* 同じ一覧を同時に何度も取りに行かない（Wikidataに断られるのを防ぐ） */
const inflight={};
function pool(name){
  if(pools[name])return Promise.resolve(pools[name]);
  return inflight[name]||(inflight[name]=loadPool(name).finally(()=>{delete inflight[name]}));
}
async function loadPool(name){
  if(name==='jfamous'||name==='jknown'){
    const J=await pool('jlm');return pools[name]=J.filter(o=>name==='jfamous'?o.sl>=15:o.sl<15);
  }
  if(name==='known'||name==='all'){
    const [f,l]=await Promise.all([pool('famous'),pool('lm')]);const fid=new Set(f.map(o=>o.id));
    return pools[name]=name==='known'?l.filter(o=>!fid.has(o.id)):[...f,...l.filter(o=>!fid.has(o.id))];
  }
  let d=cacheGet(name);
  if(!d){
    const rows=await sparql(QUERIES[name]);const m=new Map();
    for(const b of rows){const id=b.item.value.split('/').pop(),c=pt(b.coord?.value);if(!c)continue;
      const o=m.get(id)||{id,name:b.itemLabel.value,desc:b.itemDescription?.value||'',countries:[],lat:c.lat,lon:c.lon,sl:+(b.sl?.value||0),pop:0,imgs:[]};
      const cn=b.cLabel?.value;if(cn&&!o.countries.includes(cn))o.countries.push(cn);
      if(b.img){const f=fileOf(b.img.value);if(/\.(jpe?g)$/i.test(f)&&!NOPIC.test(f)&&!o.imgs.includes(f))o.imgs.push(f)}
      if(+(b.pop?.value||0)>o.pop)o.pop=+b.pop.value;
      m.set(id,o)}
    const isTowns=/towns$/.test(name),jp=name[0]==='j';
    d=[...m.values()].filter(o=>!/^Q\d+$/.test(o.name)&&(isTowns||o.imgs.length)).map(o=>({...o,country:jp?'日本':o.countries.length===1?o.countries[0]:''}));
    cacheSet(name,d);
  }
  if(name==='famous')d=d.filter(o=>o.country); /* 国境にまたがる名所は「国あて」から外す */
  if(name==='city'||name==='jcity')d=d.map(o=>({...o,city:o.name}));
  return pools[name]=d;
}
const FREE=/^(cc|public domain|pd|cc0|attribution)/i;
const strip=h=>{const d=document.createElement('div');d.innerHTML=h||'';return d.textContent.trim().replace(/\s+/g,' ')};
async function fileInfo(file){
  const r=await fetch(CM+'&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1800&iiextmetadatafilter=Artist|LicenseShortName&titles='+encodeURIComponent('File:'+file));
  const p=Object.values((await r.json()).query.pages)[0],ii=p?.imageinfo?.[0];
  if(!ii)return null;const md=ii.extmetadata||{},lic=md.LicenseShortName?.value||'';
  if(!FREE.test(lic))return null;
  return {src:ii.thumburl||ii.url,ratio:(ii.thumbwidth||ii.width)/(ii.thumbheight||ii.height),page:ii.descriptionurl,credit:`${strip(md.Artist?.value)||'作者不明'} / ${lic}`};
}
function preload(src){return new Promise((ok,ng)=>{const i=new Image();i.onload=()=>ok(src);i.onerror=ng;i.src=src})}
const recent=id=>S.recent.includes(id);
const remember=id=>{S.recent=[id,...S.recent.filter(x=>x!==id)].slice(0,300);save()};

/* pick from a pool, with choices */
/* ヒント用：日本語版Wikipediaの冒頭の文章（名前を伏せるのは画面側） */
async function about(qid){
  try{
    const w=await (await fetch('https://www.wikidata.org/w/api.php?action=wbgetentities&props=sitelinks&sitefilter=jawiki&format=json&origin=*&ids='+qid)).json();
    const title=w.entities?.[qid]?.sitelinks?.jawiki?.title;if(!title)return '';
    const j=await (await fetch('https://ja.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json&origin=*&titles='+encodeURIComponent(title))).json();
    return Object.values(j.query?.pages||{})[0]?.extract||'';
  }catch(err){return ''}
}
const within=(p,ms)=>Promise.race([p,new Promise(ok=>setTimeout(()=>ok(''),ms))]);
async function fromPool(lv){
  const P=await pool(lv.pool);
  for(let t=0;t<10;t++){
    let cand=P.filter(o=>!recent(o.id));if(cand.length<10)cand=P;
    const o=rnd(cand);let info;try{info=await fileInfo(rnd(o.imgs))}catch(e){continue}
    if(!info)continue;
    const ab=within(about(o.id),4000);
    try{await preload(info.src)}catch(e){continue}
    remember(o.id);
    return {about:await ab,img:info.src,ratio:info.ratio,credit:info.credit,page:info.page,lat:o.lat,lng:o.lon,
      place:o.name,city:'',country:o.country||o.countries.join('／'),clue:o.desc?o.desc+'。':''};
  }
  throw new Error('写真が見つかりませんでした');
}

/* street-level: geotagged Commons photos near a random city */
const BAD=/(\bsigns?\b|fruit|vegetable|apple|banana|food|dish|close-up|closeup|macro|detail|map|karte|plan|logo|flag|coat of arms|diagram|chart|seal|interior|museum|ticket|menu|document|poster|screenshot|selfie|portrait|svg|book|page|scan|wappen|stamp|coin|banknote)/i;
/* 人物・室内・物の写真を避け、街並み・風景を優先する（カテゴリ名で判定） */
const NG=/(fruit|vegetable|apple|banana|orange|tomato|produce|food|cuisine|dish|meal|drink|bottle|close-up|closeup|macro|detail|objects|product|textile|fabric|handicraft|souvenir|furniture|shop window|fungi|mushroom|people|portrait|men |women|children|meeting|conference|event|ceremony|festival|interior|inside|food|dish|animal|insect|bird|plant|flower|vehicle|car |cars|bus|train|aircraft|airplane|document|sign|logo|map|graffiti|sculpture|statue|grave|tomb|exhibit|museum|sport|match|concert|protest|police|military|politician|cemetery)/i;
const GOOD=/(shrine|castle|park|garden|townscape|paddy|rice field|street|road|views? of|building|skyline|landscape|square|neighbourhood|neighborhood|cityscape|panorama|bridge|church|mosque|temple|houses|architecture|river|beach|coast|mountain|hill|valley|village|town|city|aerial|station|harbou?r|port|lake|countryside|fields|scenery)/i;
function km(a,b){const R=6371,r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lon-a.lon)*r,x=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
async function fromGeo(lv){
  const T=(await pool(lv.towns||'towns')).filter(o=>o.pop>=lv.geo[0]&&o.pop<lv.geo[1]);
  for(let t=0;t<14;t++){
    const c=rnd(T);const ang=Math.random()*Math.PI*2,d=0.8+Math.random()*lv.off;
    const s={lat:c.lat+d/111*Math.sin(ang),lon:c.lon+d/(111*Math.cos(c.lat*Math.PI/180))*Math.cos(ang)};
    const u=CM+`&generator=geosearch&ggscoord=${s.lat.toFixed(5)}|${s.lon.toFixed(5)}&ggsradius=${lv.rad}&ggslimit=100&ggsnamespace=6&prop=imageinfo|coordinates|categories&cllimit=max&clshow=!hidden&iiprop=url|size|extmetadata|mime&iiurlwidth=1800&iiextmetadatafilter=Artist|LicenseShortName`;
    let j;try{j=await (await fetch(u)).json()}catch(e){continue}
    const ps=Object.values(j.query?.pages||{});
    const cnt={};ps.forEach(p=>{const k=p.coordinates?.[0];if(k){const key=k.lat.toFixed(4)+','+k.lon.toFixed(4);cnt[key]=(cnt[key]||0)+1}});
    const ok=ps.filter(p=>{const i=p.imageinfo?.[0],k=p.coordinates?.[0];if(!i||!k)return false;
      const key=k.lat.toFixed(4)+','+k.lon.toFixed(4);
      return i.mime==='image/jpeg'&&i.width>=1000&&i.width>=i.height*1.2&&!BAD.test(p.title)&&cnt[key]<3&&FREE.test(i.extmetadata?.LicenseShortName?.value||'')&&km(k,c)>0.3&&!recent(p.title)});
    const cats=p=>(p.categories||[]).map(c=>c.title).join('|');
    const ok2=ok.filter(p=>!NG.test(cats(p)));
    if(!ok2.length)continue;
    /* 風景・街並みのカテゴリに入っている写真だけを使う（果物や物のアップを避ける） */
    const good=ok2.filter(p=>GOOD.test(cats(p)));
    if(!good.length)continue;
    const p=rnd(good),i=p.imageinfo[0],k=p.coordinates[0];
    try{await preload(i.thumburl||i.url)}catch(e){continue}
    remember(p.title);
    const near=km(k,c),fn=p.title.replace(/^File:/,'').replace(/\.[a-z]+$/i,'');
    return {img:i.thumburl||i.url,ratio:(i.thumbwidth||i.width)/(i.thumbheight||i.height),page:i.descriptionurl,
      credit:`${strip(i.extmetadata?.Artist?.value)||'作者不明'} / ${i.extmetadata.LicenseShortName.value}`,
      lat:k.lat,lng:k.lon,place:near<3?`${c.name}の街なか`:`${c.name}から約${Math.round(near)}km`,city:c.name,country:c.country||'',
      clue:`撮影者がつけた題名は「${fn}」。`};
  }
  throw new Error('写真が見つかりませんでした');
}
const make=key=>{const lv=LV[key];return lv.geo?fromGeo(lv):fromPool(lv)};


function stat(country,good){if(!country)return;const s=S.stats[country]||{n:0,ok:0};s.n++;if(good)s.ok++;S.stats[country]=s;save()}
/* 写真とデータの読み込みが速い順に使えるよう、最初の呼び出しで一覧を温めておく */
function warm(key){const lv=LV[key];return pool(lv.geo?(lv.towns||'towns'):lv.pool).catch(()=>null)}
window.Engine={ROUNDS,LEVELS:Object.keys(LV),make,warm,km,stat,state:S};
})();
