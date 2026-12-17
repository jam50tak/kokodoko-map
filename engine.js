/* ここドコ？ ゲームエンジン：出題・難易度・採点・写真取得（画面に依存しない） */
(function(){
const ROUNDS=5, MAXP=5000;
const LV=[
 {name:'国あて',sub:'有名な名所の写真から、国を4択で',kind:'choice',pool:'famous',ans:'country',q:'この写真はどこの国？'},
 {name:'都市あて',sub:'街の写真から、都市を4択で',kind:'choice',pool:'city',ans:'city',q:'この写真はどの都市？'},
 {name:'名所あて',sub:'写っている場所の名前を4択で',kind:'choice',pool:'known',ans:'name',q:'ここはどこ？'},
 {name:'ピン Lv.1',sub:'世界の名所を地図にピン',kind:'pin',pool:'all',scale:2500},
 {name:'ピン Lv.2',sub:'世界の大都市を地図にピン',kind:'pin',pool:'city',scale:1200},
 {name:'ピン Lv.3',sub:'大都市の街角の1枚',kind:'pin',geo:[1e6,1e9],off:4,scale:600},
 {name:'ピン Lv.4',sub:'中くらいの都市の1枚',kind:'pin',geo:[3e5,1e6],off:6,scale:250},
 {name:'ピン Lv.5',sub:'世界のどこかの町の1枚',kind:'pin',geo:[1e5,3e5],off:9,scale:80},
];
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
async function sparql(q){const r=await fetch(WD+encodeURIComponent(q));if(!r.ok)throw new Error('wd '+r.status);return (await r.json()).results.bindings}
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
 towns:`SELECT DISTINCT ?item ?itemLabel ?cLabel ?coord ?pop WHERE {
  VALUES ?ct { wd:Q515 wd:Q1549591 wd:Q5119 } ?item wdt:P31 ?ct; wdt:P1082 ?pop; wdt:P625 ?coord; wdt:P17 ?c. FILTER(?pop > 100000) ${NOW} ${LAB} }`
};
const pools={};
const NOPIC=/(collage|montage|collection|landmarks|map|flag|coat|logo|skyline_mosaic)/i;
async function pool(name){
  if(pools[name])return pools[name];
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
    d=[...m.values()].filter(o=>!/^Q\d+$/.test(o.name)&&(name==='towns'||o.imgs.length)).map(o=>({...o,country:o.countries.length===1?o.countries[0]:''}));
    cacheSet(name,d);
  }
  if(name==='famous')d=d.filter(o=>o.country); /* 国境にまたがる名所は「国あて」から外す */
  if(name==='city')d=d.map(o=>({...o,city:o.name}));
  return pools[name]=d;
}
const FREE=/^(cc|public domain|pd|cc0|attribution)/i;
const strip=h=>{const d=document.createElement('div');d.innerHTML=h||'';return d.textContent.trim().replace(/\s+/g,' ')};
async function fileInfo(file){
  const r=await fetch(CM+'&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1600&iiextmetadatafilter=Artist|LicenseShortName&titles='+encodeURIComponent('File:'+file));
  const p=Object.values((await r.json()).query.pages)[0],ii=p?.imageinfo?.[0];
  if(!ii)return null;const md=ii.extmetadata||{},lic=md.LicenseShortName?.value||'';
  if(!FREE.test(lic))return null;
  return {src:ii.thumburl||ii.url,page:ii.descriptionurl,credit:`${strip(md.Artist?.value)||'作者不明'} / ${lic}`};
}
function preload(src){return new Promise((ok,ng)=>{const i=new Image();i.onload=()=>ok(src);i.onerror=ng;i.src=src})}
const recent=id=>S.recent.includes(id);
const remember=id=>{S.recent=[id,...S.recent.filter(x=>x!==id)].slice(0,300);save()};

/* pick from a pool, with choices */
async function fromPool(lv){
  const P=await pool(lv.pool);
  for(let t=0;t<8;t++){
    let cand=P.filter(o=>!recent(o.id));if(cand.length<10)cand=P;
    const o=rnd(cand);const info=await fileInfo(rnd(o.imgs));if(!info)continue;
    try{await preload(info.src)}catch(e){continue}
    remember(o.id);
    const q={...info,lat:o.lat,lon:o.lon,title:o.name,sub:(o.country||o.countries.join('／')),desc:o.desc,country:o.country};
    if(lv.kind==='choice'){
      const key=lv.ans==='country'?'country':'name';
      const ans=o[key];let others=[...new Set(P.map(x=>x[key]).filter(v=>v&&v!==ans))];
      let pick=[];
      if(key==='name'){const same=shuffle(P.filter(x=>x.country===o.country&&x.name!==ans).map(x=>x.name));if(same.length)pick.push(same[0])}
      pick=[...new Set([...pick,...shuffle(others)])].slice(0,3);
      q.answer=ans;q.choices=shuffle([ans,...pick]);
    }
    return q;
  }
  throw new Error('写真が見つかりませんでした');
}

/* street-level: geotagged Commons photos near a random city */
const BAD=/(map|karte|plan|logo|flag|coat of arms|diagram|chart|seal|interior|museum|ticket|menu|document|poster|screenshot|selfie|portrait|svg|book|page|scan|wappen|stamp|coin|banknote)/i;
/* 人物・室内・物の写真を避け、街並み・風景を優先する（カテゴリ名で判定） */
const NG=/(people|portrait|men |women|children|meeting|conference|event|ceremony|festival|interior|inside|food|dish|animal|insect|bird|plant|flower|vehicle|car |cars|bus|train|aircraft|airplane|document|sign|logo|map|graffiti|sculpture|statue|grave|tomb|exhibit|museum|sport|match|concert|protest|police|military|politician|cemetery)/i;
const GOOD=/(street|road|view|building|skyline|landscape|square|neighbourhood|neighborhood|cityscape|panorama|bridge|church|houses|architecture|river|beach|park|mountain|village|town|market|station)/i;
function km(a,b){const R=6371,r=Math.PI/180,dl=(b.lat-a.lat)*r,dn=(b.lon-a.lon)*r,x=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
async function fromGeo(lv){
  const T=(await pool('towns')).filter(o=>o.pop>=lv.geo[0]&&o.pop<lv.geo[1]);
  for(let t=0;t<8;t++){
    const c=rnd(T);const ang=Math.random()*Math.PI*2,d=0.8+Math.random()*lv.off;
    const s={lat:c.lat+d/111*Math.sin(ang),lon:c.lon+d/(111*Math.cos(c.lat*Math.PI/180))*Math.cos(ang)};
    const u=CM+`&generator=geosearch&ggscoord=${s.lat.toFixed(5)}|${s.lon.toFixed(5)}&ggsradius=4000&ggslimit=60&ggsnamespace=6&prop=imageinfo|coordinates|categories&cllimit=max&clshow=!hidden&iiprop=url|size|extmetadata|mime&iiurlwidth=1600&iiextmetadatafilter=Artist|LicenseShortName`;
    let j;try{j=await (await fetch(u)).json()}catch(e){continue}
    const ps=Object.values(j.query?.pages||{});
    const cnt={};ps.forEach(p=>{const k=p.coordinates?.[0];if(k){const key=k.lat.toFixed(4)+','+k.lon.toFixed(4);cnt[key]=(cnt[key]||0)+1}});
    const ok=ps.filter(p=>{const i=p.imageinfo?.[0],k=p.coordinates?.[0];if(!i||!k)return false;
      const key=k.lat.toFixed(4)+','+k.lon.toFixed(4);
      return i.mime==='image/jpeg'&&i.width>=1000&&i.width>=i.height*1.2&&!BAD.test(p.title)&&cnt[key]<3&&FREE.test(i.extmetadata?.LicenseShortName?.value||'')&&km(k,c)>0.3&&!recent(p.title)});
    const cats=p=>(p.categories||[]).map(c=>c.title).join('|');
    const ok2=ok.filter(p=>!NG.test(cats(p)));
    if(!ok2.length)continue;
    const good=ok2.filter(p=>GOOD.test(cats(p)));
    const p=rnd(good.length?good:ok2),i=p.imageinfo[0],k=p.coordinates[0];
    try{await preload(i.thumburl||i.url)}catch(e){continue}
    remember(p.title);
    return {src:i.thumburl||i.url,page:i.descriptionurl,credit:`${strip(i.extmetadata?.Artist?.value)||'作者不明'} / ${i.extmetadata.LicenseShortName.value}`,
      lat:k.lat,lon:k.lon,title:`${c.name}の近く`,sub:c.country,country:c.country,near:Math.round(km(k,c)),desc:p.title.replace(/^File:/,'').replace(/\.[a-z]+$/i,'')};
  }
  throw new Error('写真が見つかりませんでした');
}
const make=lv=>lv.geo?fromGeo(lv):fromPool(lv);


function score(lv,d){return Math.round(MAXP*Math.exp(-d/lv.scale))}
const starsOf=p=>p>=22000?3:p>=15000?2:p>=8000?1:0;
function stat(country,good){if(!country)return;const s=S.stats[country]||{n:0,ok:0};s.n++;if(good)s.ok++;S.stats[country]=s;save()}
function setBest(i,tot){const prev=S.best[i]||0;if(tot>prev){S.best[i]=tot;save()}return prev}
window.Engine={ROUNDS,MAXP,LV,make,score,km,starsOf,stat,setBest,state:S};
})();
