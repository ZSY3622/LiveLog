(() => {
'use strict';
const defaults = window.CONCERT_DATA || [];
const KEY='livelog-concert-records-v2';
let data, deleted=[], activeYear='全部', search='', currentDetail=null, toastTimer;
try {
 const saved=JSON.parse(localStorage.getItem(KEY)||'{}');
 deleted=Array.isArray(saved.deleted)?saved.deleted:[];
 const custom=Array.isArray(saved.custom)?saved.custom:[];
 data=[...defaults.filter(r=>!deleted.includes(r.id)),...custom.filter(r=>!defaults.some(d=>d.id===r.id))];
} catch {data=defaults.map(r=>({...r}));}
const $=id=>document.getElementById(id);
const localPhotoPicker=$('localConcertFiles');
function localPhotoAction(buttonId){
 if(!('webkitdirectory' in localPhotoPicker))return;
 return () => {$(buttonId).hidden=false};
}
document.querySelectorAll('[data-local-concert-files]').forEach(button=>{
 button.addEventListener('click',()=>localPhotoPicker.click());
});
localPhotoPicker.addEventListener('change',()=>{
 const prompts=document.querySelectorAll('[data-local-concert-files]:not([hidden])');
 prompts.forEach(button=>{button.hidden=true});
 const selected=window.setLocalConcertPhotos(localPhotoPicker.files);
 localPhotoPicker.value='';
 if(!selected){
  prompts.forEach(button=>{button.hidden=false});
  toast('请选择包含日期子文件夹的 public/concert 素材目录。');
 }
});
const safe=str=>String(str??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const imageURL = val => {if(!val)return '';try{const u=new URL(val,document.baseURI);return ['https:','http:','file:'].includes(u.protocol)?u.href:''}catch{return ''}};
const year=r=>(r.date||'').slice(0,4);
const ordered=arr=>[...arr].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
const pad=n=>String(n).padStart(2,'0');
const displayDate=d=>String(d||'').replace(/-/g,'.');
const monthDay=d=>String(d||'').slice(5).replace('-','.');
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
const upcoming=r=>r.date>today();
let galleryLivePhotos=[], albumLivePhotos=[], gallerySlideshows=[], galleryPaused=false, galleryModalOpen=false;
function releaseLivePhotos(players){for(const player of players)player.destroy();players.length=0}
function galleryPicture(record,host,position){
 const photos=(record.media||[]).filter(item=>item.kind!=='video'&&imageURL(item.image));
 if(photos.length<2){host.append(imgDiv(photos.length?{...record,media:photos}:record,false,true));return}
 const counter=document.createElement('span');counter.className='memory-slide-count';host.append(counter);
 gallerySlideshows.push(window.mountMemorySlideshow({host,count:photos.length,startDelay:position%2*2500,
  createSlide:index=>imgDiv({...record,media:[photos[index]]},false,true),
  isPaused:()=>galleryPaused||galleryModalOpen,
  onChange:index=>{counter.textContent=`${index+1} / ${photos.length}`}
 }));
}
function refreshGallerySlideshows(){gallerySlideshows.forEach(slideshow=>slideshow.refresh())}
function mountLivePhoto(host,record,item,buttonId,options={}){
 const poster=imageURL(record.poster||record.imageUrl);
 // Keep the poster outside the slide's image list so it never counts as a decoded HEIC.
 host.style.setProperty('--live-poster',poster?'url('+JSON.stringify(poster)+')':'none');
 return window.mountConcertLivePhoto({
  host,imageSrc:imageURL(item.image),videoSrc:imageURL(item.video),
  alt:record.artist+' · '+record.title+'现场照片',preview:true,
  onLocalFilesNeeded:localPhotoAction(buttonId),...options
 });
}
const imgDiv=(r,priority=false,scene=false)=>{
 const el=document.createElement('div');el.className='picture';
 if(scene&&r.media?.[0]?.kind==='live'){
  const item=r.media[0];
  galleryLivePhotos.push(mountLivePhoto(el,r,item,'galleryLocalPhotos'));
  return el;
 }
 const src=imageURL(scene?(r.media?.[0]?.image||r.poster||r.imageUrl):(r.poster||r.imageUrl));
 if(src){const img=document.createElement('img');img.src=src;img.alt=`${r.artist} · ${r.title}${scene&&r.media?.length?'现场照片':'海报'}`;img.loading=priority?'eager':'lazy';img.decoding='async';img.addEventListener('error',()=>{img.remove();el.classList.add('image-missing')});el.append(img)}
 else el.classList.add('image-missing');
 return el;
};
function persist(){try{localStorage.setItem(KEY,JSON.stringify({deleted,custom:data.filter(r=>!defaults.some(d=>d.id===r.id))}));return true}catch{toast('浏览器禁止存储，建议导出备份');return false}}
function toast(message,withBrand=false){
 const el=$('toast');el.textContent=message;
 el.classList.toggle('toast-branded',withBrand);
 if(withBrand){const icon=document.createElement('img');icon.src=document.documentElement.getAttribute('data-theme')==='light'?'public/livelog-icon-light.svg':'public/livelog-icon.svg';icon.setAttribute('data-brand-icon','');icon.alt='';icon.className='livelog-mark';icon.width=20;icon.height=20;el.prepend(icon)}
 el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2800);
}
function stats(){
 const attended=data.filter(r=>!upcoming(r));
 $('statShows').textContent=attended.length+' 场演出';
 $('statCities').textContent=new Set(attended.map(r=>r.city)).size+' 座城市';
 $('statArtists').textContent=new Set(attended.map(r=>r.artist)).size+' 组音乐人';
 const summary=[new Set(attended.map(year)).size+' 个演出年份',data.reduce((n,r)=>n+(r.media?.length||0),0)+' 份现场影像'];
 if(data.length>attended.length)summary.push((data.length-attended.length)+' 场待赴现场');
 $('localSummary').textContent=summary.join(' · ');
}
function filters(){const ys=[...new Set(data.map(year))].sort((a,b)=>b.localeCompare(a));if(activeYear!=='全部'&&!ys.includes(activeYear))activeYear='全部';const box=$('yearFilters');box.replaceChildren();for(const y of ['全部',...ys]){const b=document.createElement('button');b.className='chip'+(activeYear===y?' active':'');b.textContent=y;b.type='button';b.setAttribute('aria-pressed',String(activeYear===y));b.addEventListener('click',()=>{activeYear=y;filters();gallery();});box.append(b)}}
function filtered(){return ordered(data).filter(r=>(activeYear==='全部'||year(r)===activeYear)&&(!search||[r.artist,r.title,r.city,r.venue,r.date].join(' ').toLocaleLowerCase().includes(search.toLocaleLowerCase())))}
function gallery(){
 gallerySlideshows.forEach(slideshow=>slideshow.destroy());gallerySlideshows=[];
 releaseLivePhotos(galleryLivePhotos);
 $('galleryLocalPhotos').hidden=true;
 const box=$('gallery');box.replaceChildren();const rs=filtered();
 if(!rs.length){const empty=document.createElement('div');empty.className='no-result';empty.innerHTML='<strong>这里暂时没有匹配的回忆</strong><span>换个年份或关键词试试看，也可以记录一场新演出。</span>';box.append(empty)}
 rs.forEach((r,position)=>{
  const el=document.createElement('article');el.className='memory-card';el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label',`查看${r.artist}${r.title}演出详情`);
  const visual=document.createElement('div');visual.className='memory-visual'+(r.media?.length?'':' poster-only');
  const info=document.createElement('div');info.className='memory-info';
  info.innerHTML=`<div class="memory-date">${safe(displayDate(r.date))}</div><h3>${safe(r.artist)}</h3><p>${safe(r.title)} <span>·</span> ${safe(r.city)}${upcoming(r)?' · 待赴现场':''}</p>`;
  const pictureHost=document.createElement('div');visual.prepend(pictureHost);el.append(visual,info);box.append(el);
  galleryPicture(r,pictureHost,position);
  el.addEventListener('click',()=>showDetail(r.id));
  el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showDetail(r.id)}});
 });
 $('galleryToggle').hidden=!gallerySlideshows.length;
}
function timeline(){
 const list=$('timelineList');list.replaceChildren();
 if(!data.length){
  const empty=document.createElement('p');empty.className='timeline-empty';
  empty.textContent='你的时间线还没有演出记录，去记录第一场吧。';list.append(empty);return;
 }
 let lastYear,rows;
 for(const r of ordered(data)){
  if(year(r)!==lastYear){
   lastYear=year(r);
   const group=document.createElement('section');group.className='timeline-year-block';
   const heading=document.createElement('h3');heading.className='timeline-year';heading.textContent=lastYear;
   rows=document.createElement('div');
   group.append(heading,rows);list.append(group);
  }
  const row=document.createElement('button');row.type='button';row.className='timeline-item';
  row.innerHTML=`<span class="when">${safe(monthDay(r.date))}</span>
   <span class="timeline-poster" aria-hidden="true"></span>
   <span><span class="who">${safe(r.artist)} · ${safe(r.title)}${upcoming(r)?' · 待赴现场':''}</span>
   <span class="what">${safe(r.city)}${r.venue?' / '+safe(r.venue):''}</span></span>
   <span class="go" aria-hidden="true">↗</span>`;
  const poster=imageURL(r.poster||r.imageUrl);
  if(poster){
   const img=document.createElement('img');img.alt='';img.loading='lazy';
   img.addEventListener('error',()=>img.remove());img.src=poster;
   row.querySelector('.timeline-poster').append(img);
  }
  row.addEventListener('click',()=>showDetail(r.id));rows.append(row);
 }
}

// 轮播仅在可见时自动运行，进度使用 transform 避免逐帧布局。
const HERO_DURATION=6800;
const HERO_REDUCED=window.matchMedia('(prefers-reduced-motion: reduce)');
let heroItems=[],heroIndex=0,heroTimeout=null,heroStartTime=0,heroRemaining=HERO_DURATION;
const heroPauses=new Set();
const heroBars=()=>Array.from($('heroTracks').querySelectorAll('.fill'));
function stopHeroClock(){
 if(heroTimeout===null)return;
 clearTimeout(heroTimeout);heroTimeout=null;
 heroRemaining=Math.max(40,heroRemaining-(performance.now()-heroStartTime));
 const fill=heroBars()[heroIndex];if(fill){fill.style.transition='none';fill.style.transform=`scaleX(${1-heroRemaining/HERO_DURATION})`;}
}
function startHeroClock(){
 if(heroPauses.size||heroItems.length<2||heroTimeout!==null)return;
 const fill=heroBars()[heroIndex];if(!fill)return;
 heroStartTime=performance.now();
 fill.style.transition='none';fill.style.transform=`scaleX(${1-heroRemaining/HERO_DURATION})`;void fill.offsetWidth;
 fill.style.transition=`transform ${heroRemaining}ms linear`;
 fill.style.transform='scaleX(1)';
 heroTimeout=setTimeout(()=>{heroTimeout=null;heroRemaining=HERO_DURATION;setHeroSlide((heroIndex+1)%heroItems.length);},heroRemaining);
}
function heroPause(reason,value){
 if(value){if(!heroPauses.has(reason)){stopHeroClock();heroPauses.add(reason);}}
 else {heroPauses.delete(reason);startHeroClock();}
 if(['manual','hidden','modal','offscreen','reduced','page'].includes(reason))heroSpace.setPaused(reason,value);
}
function refreshHeroToggle(){
 const manual=heroPauses.has('manual');
 $('heroToggleIcon').textContent=manual?'▶':'Ⅱ';
 $('heroToggle').setAttribute('aria-label',manual?'继续自动轮播':'暂停自动轮播');
 $('heroToggle').title=manual?'继续自动轮播':'暂停自动轮播';
 $('heroToggle').setAttribute('aria-pressed',String(manual));
}
function setHeroCaption(r,animate){
 $('heroSlideMeta').textContent=r.date?`${displayDate(r.date)}  ·  ${r.city||'LIVE'}${upcoming(r)?' · 待赴现场':''}`:'我的演唱会足迹';
 $('heroSlideTitle').textContent=r.title||'你的下一段现场记忆，从这里开始';
 $('heroSlideSub').textContent=r.artist||'Live, forever.';
 $('heroSlideTitle').title=$('heroSlideTitle').textContent;
 $('heroSlideSub').title=$('heroSlideSub').textContent;
 $('heroDateExact').textContent=r.date?displayDate(r.date):'待记录';
 $('heroShowVenue').textContent=r.venue||'场馆未记录';
 $('heroOpen').firstChild.textContent=r.id?'查看这场演出 ':'记录第一场演出 ';
 $('heroCount').innerHTML=`${pad(heroIndex+1)} <i>/</i> ${pad(heroItems.length)}`;
 const caption=$('heroCaptionCopy');
 caption.classList.remove('animate');
 if(animate&&!HERO_REDUCED.matches){void caption.offsetWidth;caption.classList.add('animate');}
}
function createHeroCard(record,index){
 const btn=document.createElement('button');
 btn.type='button';btn.className='hero-stack-card';btn.dataset.index=String(index);
 btn.dataset.description=`${record.artist||'演唱会'}，${record.title||'现场记忆'}，${record.city||''}`;
 const art=document.createElement('span');art.className='hero-poster-art';art.append(imgDiv(record,index===0));
 btn.append(art);
 btn.addEventListener('click',()=>{
  if(index===heroIndex){if(record.id)showDetail(record.id);else openAdd()}
  else setHeroSlide(index);
 });
 return btn;
}
function layoutHeroCards(){
 const stage=$('heroCardStage'),width=stage.clientWidth||window.innerWidth;
 Array.from(stage.children).forEach((card,index)=>{
  const pose=window.LiveLogHeroSpace.posterPose(index,heroIndex,heroItems.length,width);
  card.classList.toggle('is-current',pose.offset===0);
  card.classList.toggle('is-hidden',!pose.visible);
  for(const [name,value] of Object.entries({tx:`${pose.x}px`,ty:`${pose.y}px`,tz:`${pose.depth}px`,scale:pose.scale,rotate:`${pose.rotate}deg`,rotateY:`${pose.rotateY}deg`,opacity:pose.opacity,z:pose.z}))card.style.setProperty(`--${name}`,value);
  card.setAttribute('aria-current',String(pose.offset===0));
  card.setAttribute('aria-hidden',String(!pose.visible));
  card.setAttribute('aria-label',`${pose.offset===0?'查看演出详情':'切换到'}：${card.dataset.description}`);
  card.tabIndex=pose.visible?0:-1;
  card.title=pose.offset===0?'点击查看演出详情':'点击切换演出';
 });
}
const heroSpace=window.LiveLogHeroSpace.mount({host:$('posterSpace'),stage:$('heroCardStage'),root:document.querySelector('.hero')});
function setHeroTracks(){
 const bars=heroBars();
 bars.forEach((fill,i)=>{
  const current=i===heroIndex;
  fill.style.transition='none';
  fill.style.transform=i<heroIndex?'scaleX(1)':'scaleX(0)';
  fill.parentElement.setAttribute('aria-current',String(current));
  if(current)fill.style.transform='scaleX(0)';
 });
}
function setHeroSlide(index){
 if(!heroItems.length)return;
 const next=(index+heroItems.length)%heroItems.length;
 const changed=next!==heroIndex;
 stopHeroClock();
 heroIndex=next;heroRemaining=HERO_DURATION;
 setHeroCaption(heroItems[heroIndex],changed);
 layoutHeroCards();
 setHeroTracks();
 startHeroClock();
}
function buildCarousel(){
 if(heroTimeout!==null){clearTimeout(heroTimeout);heroTimeout=null;}
 heroItems=[...ordered(data.filter(r=>!upcoming(r))),...ordered(data.filter(upcoming))];
 if(!heroItems.length)heroItems=[{art:0,artist:'Live, forever.',title:'你的下一段现场记忆，从这里开始',city:''}];
 heroIndex=0;heroRemaining=HERO_DURATION;
 const stage=$('heroCardStage');stage.replaceChildren();
 heroItems.forEach((record,index)=>stage.append(createHeroCard(record,index)));
 const tracks=$('heroTracks');tracks.replaceChildren();
 heroItems.forEach((r,i)=>{
  const button=document.createElement('button');button.type='button';button.className='hero-carousel-track';
  button.setAttribute('aria-label',`跳转第${i+1}张：${r.artist||'记忆'}`);button.setAttribute('aria-current',String(i===0));
  const fill=document.createElement('span');fill.className='fill';button.append(fill);
  button.addEventListener('click',()=>setHeroSlide(i));tracks.append(button);
 });
 $('heroCarouselArrows').hidden=heroItems.length<2;
 $('heroToggle').hidden=heroItems.length<2;
 setHeroCaption(heroItems[0],false);layoutHeroCards();setHeroTracks();startHeroClock();
}
$('heroOpen').addEventListener('click',()=>{const r=heroItems[heroIndex];if(r&&data.some(x=>x.id===r.id))showDetail(r.id);else openAdd()});
$('heroPrev').addEventListener('click',()=>setHeroSlide(heroIndex-1));
$('heroNext').addEventListener('click',()=>setHeroSlide(heroIndex+1));
$('heroToggle').addEventListener('click',()=>{heroPause('manual',!heroPauses.has('manual'));refreshHeroToggle();});
$('heroCarousel').addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')heroPause('hover',true)});
$('heroCarousel').addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')heroPause('hover',false)});
$('heroCarousel').addEventListener('focusin',()=>heroPause('focus',true));
$('heroCarousel').addEventListener('focusout',e=>{if(!$('heroCarousel').contains(e.relatedTarget))heroPause('focus',false)});
$('heroCarousel').addEventListener('keydown',e=>{
 if(e.key==='ArrowLeft'){e.preventDefault();setHeroSlide(heroIndex-1)}
 if(e.key==='ArrowRight'){e.preventDefault();setHeroSlide(heroIndex+1)}
});
let heroTouchX=0,heroTouchY=0;
$('posterSpace').addEventListener('touchstart',e=>{heroTouchX=e.changedTouches[0].screenX;heroTouchY=e.changedTouches[0].screenY},{passive:true});
$('posterSpace').addEventListener('touchend',e=>{
 const dx=e.changedTouches[0].screenX-heroTouchX,dy=e.changedTouches[0].screenY-heroTouchY;
 if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.4)setHeroSlide(heroIndex+(dx<0?1:-1));
},{passive:true});
document.addEventListener('visibilitychange',()=>heroPause('hidden',document.hidden));
if('IntersectionObserver' in window){
 const heroObserver=new IntersectionObserver(entries=>{
  for(const entry of entries)heroPause('offscreen',entry.intersectionRatio<.4);
 },{threshold:.4});
 heroObserver.observe($('heroCarousel'));
}
HERO_REDUCED.addEventListener?.('change',e=>heroPause('reduced',e.matches));
window.addEventListener('resize',()=>layoutHeroCards(),{passive:true});
if(HERO_REDUCED.matches)heroPause('reduced',true);
if(document.hidden)heroPause('hidden',true);
window.addEventListener('pagehide',()=>heroPause('page',true));
window.addEventListener('pageshow',()=>heroPause('page',false));
refreshHeroToggle();

function rerender(){stats();filters();gallery();timeline();buildCarousel()}
const focusBeforeModal=new Map();
const modalIds=['addModal','detailModal','photoModal'];
function topModal(){return modalIds.map($).filter(el=>el.classList.contains('show')).at(-1)}
function syncModals(){
 const top=topModal();
 modalIds.map($).forEach(el=>el.inert=Boolean(top&&el!==top));
 document.querySelectorAll('header,main,footer').forEach(el=>el.inert=Boolean(top));
 document.body.style.overflow=top?'hidden':'';
 heroPause('modal',Boolean(top));
 galleryModalOpen=Boolean(top);refreshGallerySlideshows();
}
function openModal(el){focusBeforeModal.set(el,document.activeElement);el.classList.add('show');syncModals();(el.querySelector('input')||el.querySelector('.modal-close'))?.focus()}
function closeModal(el){
 if(el.id==='photoModal')releasePhoto();
 if(el.id==='detailModal'){
  $('detailImage').replaceChildren();$('detailAlbum').replaceChildren();
  albumImages=[];albumRecord=null;
  releaseLivePhotos(albumLivePhotos);
 }
 el.classList.remove('show');syncModals();
 const opener=focusBeforeModal.get(el);
 focusBeforeModal.delete(el);
 if(el.id==='photoModal'&&opener?.classList.contains('album-photo')){
  $('detailAlbum').children[photoIndex]?.focus();
 }else opener?.focus();
}
let albumRecord=null, albumImages=[], photoIndex=0, activeLivePhoto=null;
function releasePhoto(){
 activeLivePhoto?.destroy();activeLivePhoto=null;
 $('viewerLocalPhotos').hidden=true;
 $('photoMedia').querySelectorAll('video').forEach(video=>{video.pause();video.removeAttribute('src');video.load()});
 $('photoMedia').replaceChildren();$('photoPanelPlayback')?.remove();
}
// Borrow the still already loaded by each thumbnail. The thumbnail owns its blob URL.
function selectDetailImage(index){
 photoIndex=index;
 const media=albumRecord.media||[], stage=$('detailImage'), src=albumImages[index];
 const poster=imageURL(albumRecord.poster||albumRecord.imageUrl);
 $('detailPoster').hidden=!poster||!src;
 stage.disabled=!media.length;
 stage.setAttribute('aria-label',media.length?'放大第 '+(index+1)+' 张现场影像':'演出海报');
 stage.classList.toggle('is-poster',!src);
 $('albumCount').textContent=media.length?(index+1)+' / '+media.length:'';
 const image=stage.querySelector('img');
 if(!src&&!poster)stage.replaceChildren(imgDiv(albumRecord,true));
 else if(!image||image.src!==(src||poster)){
  const next=document.createElement('img');next.alt='';
  next.addEventListener('error',()=>{
   if(stage.contains(next))stage.replaceChildren(imgDiv(albumRecord,true));
  });
  next.src=src||poster;stage.replaceChildren(next);
 }
 Array.from($('detailAlbum').children).forEach((button,i)=>{
  if(button.matches('button'))button.setAttribute('aria-current',String(i===index));
 });
}
function enlargePhoto(index){
 if(!albumRecord?.media?.length)return;
 selectDetailImage(index);renderPhoto();openModal($('photoModal'));
}
$('detailImage').addEventListener('click',()=>enlargePhoto(photoIndex));
function renderConcertDetail(r){
 releaseLivePhotos(albumLivePhotos);
 albumRecord=r;albumImages=[];
 $('albumLocalPhotos').hidden=true;
 $('detailPoster').replaceChildren(imgDiv(r,true));
 const facts=$('detailFacts');facts.replaceChildren();
 for(const [label,value] of [['状态',upcoming(r)?'待赴现场':'已看现场'],['座位',r.seat||'未记录'],['票价',r.price?'¥ '+r.price:'未记录']]){
  const item=document.createElement('div'), dt=document.createElement('dt'), dd=document.createElement('dd');
  dt.textContent=label;dd.textContent=value;item.append(dt,dd);facts.append(item);
 }
 const media=r.media||[], album=$('detailAlbum');album.replaceChildren();
 $('albumHelp').textContent=media.some(m=>m.kind==='live')?'放大后，悬停或按住 LIVE 图标播放。':'';
 if(!media.length){
  const empty=document.createElement('p');empty.className='album-empty';
  empty.textContent=upcoming(r)?'待赴现场':'暂无现场影像';album.append(empty);
 }
 media.forEach((item,index)=>{
  const button=document.createElement('button');button.type='button';button.className='album-photo';
  button.setAttribute('aria-label',`查看第 ${index+1} 张现场${item.kind==='live'?' Live Photo':item.kind==='video'?'视频':'照片'}`);
  const loaded=src=>{
   if(!album.contains(button))return;
   albumImages[index]=src;
   if(index===photoIndex)selectDetailImage(index);
  };
  if(item.kind==='live'){
   const preview=document.createElement('div');preview.className='album-live-preview';button.append(preview);
   albumLivePhotos.push(mountLivePhoto(preview,r,item,'albumLocalPhotos',{onImageReady:loaded}));
  }else if(item.image||r.poster){
   const img=document.createElement('img');img.alt='';img.loading='lazy';
   img.addEventListener('load',()=>{if(item.image)loaded(img.src)});
   img.addEventListener('error',()=>{img.remove();button.append('照片暂时无法显示')});
   img.src=imageURL(item.image||r.poster);button.append(img);
  }
  if(item.video){const badge=document.createElement('span');badge.className='media-badge';badge.textContent=item.kind==='live'?'◉ LIVE':'▶ 视频';button.append(badge)}
  // A stationary pointer over the closed viewer must not reset the selected photo.
  button.addEventListener('pointermove',()=>{if(photoIndex!==index)selectDetailImage(index)});
  button.addEventListener('focus',()=>selectDetailImage(index));
  button.addEventListener('click',()=>enlargePhoto(index));album.append(button);
 });
 selectDetailImage(0);
}
function renderPhoto(){
 releasePhoto();
 const media=albumRecord.media, item=media[photoIndex], box=$('photoMedia');
 $('photoTitle').textContent=`${albumRecord.artist} · ${displayDate(albumRecord.date)} · ${photoIndex+1} / ${media.length}`;
 $('photoStatus').textContent='';$('photoPrev').disabled=$('photoNext').disabled=media.length<2;
 if(item.kind==='live'){
  $('photoStatus').textContent='正在读取原始 HEIC 照片…';
  activeLivePhoto=mountLivePhoto(box,albumRecord,item,'viewerLocalPhotos',{
   preview:false,alt:albumRecord.artist+'实况照片',
   onStatus:message=>{$('photoStatus').textContent=message}
  });
  return;
 }
 const img=document.createElement('img');img.src=imageURL(item.image||albumRecord.poster);img.alt=`${albumRecord.artist}现场照片 ${photoIndex+1}`;
 img.addEventListener('error',()=>{$('photoStatus').textContent='照片暂时无法显示，请检查本地素材。'});box.append(img);
 $('photoPanelPlayback')?.remove();
 if(!item.video)return;
 const video=document.createElement('video');video.src=imageURL(item.video);video.poster=img.src;video.preload='metadata';video.playsInline=true;video.controls=true;video.muted=item.kind==='live';video.hidden=true;
 box.append(video);
 const play=document.createElement('button');play.type='button';play.id='photoPanelPlayback';play.className='btn live-play';play.textContent=item.kind==='live'?'◉ 播放 Live Photo':'▶ 播放现场视频';
 let failed=false;
 play.addEventListener('click',async()=>{
  if(!video.paused){video.pause();return}
  video.hidden=false;img.hidden=true;
  try{await video.play()}catch{if(!failed)$('photoStatus').textContent='播放未能开始，可重试或使用视频播放器。'}
 });
 video.addEventListener('play',()=>{play.textContent='Ⅱ 暂停播放'});
 video.addEventListener('pause',()=>{play.textContent=item.kind==='live'?'◉ 播放 Live Photo':'▶ 播放现场视频'});
 video.addEventListener('ended',()=>{video.hidden=true;img.hidden=false});
 video.addEventListener('error',()=>{failed=true;video.hidden=true;img.hidden=false;play.disabled=true;$('photoStatus').textContent='当前浏览器无法播放这段视频，仍可查看静态照片。'});
 $('photoStatus').before(play);
}
function movePhoto(offset){
 const length=albumRecord?.media?.length;
 if(!length)return;
 selectDetailImage((photoIndex+offset+length)%length);
 if(topModal()===$('photoModal'))renderPhoto();
 else if(document.activeElement.classList.contains('album-photo'))$('detailAlbum').children[photoIndex].focus();
}
$('closePhoto').addEventListener('click',()=>closeModal($('photoModal')));
$('photoPrev').addEventListener('click',()=>movePhoto(-1));
$('photoNext').addEventListener('click',()=>movePhoto(1));
function showDetail(id){
 const r=data.find(r=>r.id===id);if(!r)return;
 currentDetail=id;
 $('detailDate').textContent=[displayDate(r.date),r.city].filter(Boolean).join('　');
 $('detailTitle').textContent=r.title;
 $('detailTitle').classList.toggle('long-title',Array.from(r.title).length>=9);
 $('detailSub').textContent=[r.artist,r.venue].filter(Boolean).join('　');
 $('detailNote').textContent=r.note||'';
 renderConcertDetail(r);openModal($('detailModal'));
 $('detailModal').querySelector('.detail-body').scrollTop=0;
}
function openAdd(){$('addForm').reset();openModal($('addModal'))}
$('addRecord').addEventListener('click',openAdd);
for(const id of ['closeAdd','cancelAdd'])$(id).addEventListener('click',()=>closeModal($('addModal')));
for(const id of ['closeDetail','closeDetailBottom'])$(id).addEventListener('click',()=>closeModal($('detailModal')));
for(const id of ['addModal','detailModal','photoModal'])$(id).addEventListener('click',e=>{if(e.target===e.currentTarget)closeModal(e.currentTarget)});
document.addEventListener('keydown',e=>{
 const modal=topModal();if(!modal){if(e.key==='Escape'&&$('navigation').classList.contains('show')){$('navigation').classList.remove('show');$('menuBtn').setAttribute('aria-expanded','false');$('menuBtn').focus()}return;}
 if(e.key==='Escape'){e.preventDefault();closeModal(modal);return}
 if((modal.id==='photoModal'||modal.id==='detailModal')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();movePhoto(e.key==='ArrowLeft'?-1:1)}
 if(e.key==='Tab'){
  const elements=[...modal.querySelectorAll('button:not(:disabled),input,textarea,a[href],video[controls]')].filter(el=>el.getClientRects().length);
  const first=elements[0],last=elements.at(-1);
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
 }
});
$('addForm').addEventListener('submit',e=>{e.preventDefault();const v=new FormData(e.currentTarget);const r={id:(globalThis.crypto&&crypto.randomUUID?crypto.randomUUID():'record-'+Date.now()),artist:String(v.get('artist')).trim(),title:String(v.get('title')).trim(),date:String(v.get('date')),city:String(v.get('city')).trim(),venue:String(v.get('venue')||'').trim(),note:String(v.get('note')||'').trim(),imageUrl:imageURL(String(v.get('imageUrl')||'').trim()),art:Math.floor(Math.random()*6)};if(!r.artist||!r.title||!r.date||!r.city){toast('请填写完整的必填信息');return}data.push(r);persist();activeYear='全部';search='';$('searchInput').value='';rerender();closeModal($('addModal'));toast('演出记录已保存',true);setTimeout(()=>$('memories').scrollIntoView({behavior:HERO_REDUCED.matches?'instant':'smooth'}),100)});
$('deleteRecord').addEventListener('click',()=>{if(!currentDetail)return;if(!confirm('确定删除这条演出记录吗？此操作不可撤销。'))return;if(defaults.some(r=>r.id===currentDetail))deleted.push(currentDetail);data=data.filter(x=>x.id!==currentDetail);persist();rerender();closeModal($('detailModal'));currentDetail=null;toast('记录已删除')});
$('searchInput').addEventListener('input',e=>{search=e.target.value.trim();gallery()});
$('galleryToggle').addEventListener('click',()=>{
 galleryPaused=!galleryPaused;
 $('galleryToggle').textContent=galleryPaused?'继续轮播':'暂停轮播';
 $('galleryToggle').setAttribute('aria-pressed',String(galleryPaused));
 refreshGallerySlideshows();
});
$('exportBtn').addEventListener('click',()=>{const exportData=data;const blob=new Blob([JSON.stringify(exportData,null,2)],{type:'application/json;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='livelog-concert-memories.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),500);toast('记录已导出为 JSON 文件')});
$('menuBtn').addEventListener('click',()=>{const open=$('navigation').classList.toggle('show');$('menuBtn').setAttribute('aria-expanded',String(open))});
document.querySelectorAll('.navigation a').forEach(link=>link.addEventListener('click',()=>{$('navigation').classList.remove('show');$('menuBtn').setAttribute('aria-expanded','false');document.querySelectorAll('.navigation a').forEach(a=>a.classList.remove('active'));link.classList.add('active')}));
rerender();
})();
