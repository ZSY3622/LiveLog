/* LiveLog lifecycle/accessibility adapter for vendored @thun888/live-photo 1.2.0. */
(() => {
 'use strict';
 const decodedPhotos=new Map();
 const localPhotos=new Map();
 const localPhotosChanged='livelog-local-photos-changed';
 const escapeHTML=value=>String(value||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 class ConcertLivePhoto extends window.LivePhoto.Player {
  constructor(host,{imageSrc,videoSrc,alt,preview=false,onStatus=()=>{},onState=()=>{},onLocalFilesNeeded,onImageReady}){
   super(host,{imageSrc,videoSrc,alt:escapeHTML(alt),mute:preview});
   this.preview=preview;this.onStatus=onStatus;this.onState=onState;
   this.onLocalFilesNeeded=onLocalFilesNeeded;
   this.onImageReady=onImageReady;
   this.disposed=false;this.wantsPlayback=false;this.generation=0;
   this.events=new AbortController();
   this.container.classList.add('thun-live-host');
   this.container.classList.toggle('thun-live-preview',preview);
  }
  init(){if(!this.disposed)super.init()}
  render(){
   const videoSrc=this.options.videoSrc;
   // Set the MOV source only when playback is requested, including on Safari.
   this.options.videoSrc='';
   try{super.render()}finally{this.options.videoSrc=videoSrc}
   this.elements.video.preload='none';
   this.elements.video.removeAttribute('src');
  }
  loadAndroidLivePhoto(src){
   if(!/\.(heic|heif)(?:[?#]|$)/i.test(src))return super.loadAndroidLivePhoto(src);
   // Native image loading works for file:// in Safari; fetch(file://) does not.
   // Try the actual image rather than guessing decoder support from the UA.
   const {image}=this.elements;
   this.nativeImagePending=true;
   const cleanup=()=>{image.removeEventListener('load',loaded);image.removeEventListener('error',failed);this.cancelNativeImage=null};
   const loaded=()=>{this.nativeImagePending=false;cleanup()};
   const failed=()=>{
    this.nativeImagePending=false;cleanup();
    if(this.disposed)return;
    if(new URL(src,document.baseURI).protocol==='file:'){
     if(this.onLocalFilesNeeded)this.loadLocalHeic(src);
     else this.onStatus('此浏览器无法直接显示本地 HEIC，请用 Safari 17 或更新版本打开本地页面。');
     return;
    }
    // Keep the upstream decoder for browsers without native HEIC support.
    this.onStatus('正在解码原始 HEIC 照片…');
    image.removeAttribute('src');this.imageSettled=false;this.isFinished=false;
    this.elements.wrapper.classList.add('loading');
    super.loadAndroidLivePhoto(src);
   };
   image.addEventListener('load',loaded);
   image.addEventListener('error',failed);
   this.cancelNativeImage=cleanup;
   image.src=src;
  }
  loadLocalHeic(src){
   const load=()=>{
    const file=localPhotos.get(src);
    if(!file){
     this.onLocalFilesNeeded();
     this.onStatus('请选择项目的 public/concert 文件夹，读取本地实况照片。');
     return;
    }
    document.removeEventListener(localPhotosChanged,load);
    const {image,wrapper}=this.elements;
    image.removeAttribute('src');this.imageSettled=false;this.isFinished=false;
    wrapper.classList.add('loading');
    this.onStatus('正在解码原始 HEIC 照片…');
    const pending=file.arrayBuffer().then(buffer=>{
     if(!this.disposed)return this.decodeHeic(buffer,file);
    }).then(blob=>{
     if(!this.disposed)image.src=URL.createObjectURL(blob);
    }).catch(()=>{
     if(this.disposed)return;
     this.markImageSettled();
     document.addEventListener(localPhotosChanged,load,{signal:this.events.signal});
     this.onLocalFilesNeeded();
    });
    void this.trackLoad(pending);
   };
   document.addEventListener(localPhotosChanged,load,{signal:this.events.signal});
   load();
  }
  async decodeHeic(buffer,key=this.options.imageSrc){
   if(!decodedPhotos.has(key)){
    const pending=super.decodeHeic(buffer);
    decodedPhotos.set(key,pending);
    pending.catch(()=>{if(decodedPhotos.get(key)===pending)decodedPhotos.delete(key)});
    if(decodedPhotos.size>8)decodedPhotos.delete(decodedPhotos.keys().next().value);
   }
   return decodedPhotos.get(key);
  }
  trackLoad(promise){
   const tracked=super.trackLoad(promise);
   const finish=()=>{
    if(this.disposed)this.releaseMedia();
    else if(!this.elements.image.getAttribute('src'))this.reportImageFailure();
   };
   tracked.then(finish,finish);
   return tracked;
  }
  reportImageFailure(){
   if(this.disposed)return;
   const message=window.location?.protocol==='file:'
    ?this.onLocalFilesNeeded
     ?'本地实况照片加载失败，请检查原片或重新选择素材文件夹。'
     :'本地实况照片加载失败，请检查原片和路径，或用 Safari 17 或更新版本打开页面。'
    :'原始照片加载失败，请检查 HEIC 文件和资源路径。';
   if(!this.preview)this.showWarning(message);
   this.onStatus(message);
  }
  bindEvents(){
   super.bindEvents();
   const listen=(target,name,handler)=>target.addEventListener(name,handler,{signal:this.events.signal});
   listen(this.elements.image,'load',()=>{
    if(this.disposed)return;
    this.container.classList.add('live-ready');
    this.onImageReady?.(this.elements.image.src);
    this.positionControls();
    this.onStatus('悬停或按住照片左上角的 LIVE 图标播放，点击声音图标切换声音。');
   });
   listen(this.elements.image,'error',()=>{if(!this.nativeImagePending)this.reportImageFailure()});
   if(this.preview)return;
   const {icon,volumeControl,video}=this.elements;
   if(typeof ResizeObserver!=='undefined'){
    this.layoutObserver=new ResizeObserver(()=>this.positionControls());
    this.layoutObserver.observe(this.container);
   }
   this.positionControls();
   icon.setAttribute('role','button');icon.tabIndex=0;icon.setAttribute('aria-label','播放实况');
   volumeControl.setAttribute('role','button');volumeControl.tabIndex=0;volumeControl.setAttribute('aria-label','关闭声音');
   listen(icon,'click',event=>{if(video.paused)void this.handleStart(event)});
   listen(icon,'keydown',event=>{
    if([' ','Enter'].includes(event.key)){event.preventDefault();if(!event.repeat)void this.handleStart(event)}
   });
   listen(icon,'keyup',event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();this.handleStop()}});
   listen(icon,'blur',()=>this.handleStop());
   listen(volumeControl,'keydown',event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();volumeControl.click()}});
   listen(volumeControl,'click',()=>this.reportState());
   listen(this.elements.wrapper,'touchcancel',()=>this.handleStop());
   listen(video,'playing',()=>{if(this.disposed||!this.wantsPlayback)this.handleStop();else this.reportState()});
   listen(video,'pause',()=>this.reportState());
   listen(video,'ended',()=>this.handleStop());
   listen(video,'error',()=>{
    if(this.disposed)return;
    this.handleStop();
    const message='当前浏览器无法播放这段原始视频，仍可查看实况照片。';
    this.showWarning(message);this.onStatus(message);this.reportState(true);
   });
   listen(document,'visibilitychange',()=>{if(document.hidden)this.handleStop()});
   listen(window,'blur',()=>this.handleStop());
   this.reportState();
  }
  positionControls(){
   if(this.disposed||this.preview)return;
   const {image,wrapper}=this.elements,controls=wrapper.querySelector?.('.controls');
   if(!controls||!image.naturalWidth||!image.naturalHeight)return;
   const scale=Math.min(wrapper.clientWidth/image.naturalWidth,wrapper.clientHeight/image.naturalHeight);
   controls.style.left=`${(wrapper.clientWidth-image.naturalWidth*scale)/2+14}px`;
   controls.style.top=`${(wrapper.clientHeight-image.naturalHeight*scale)/2+14}px`;
  }
  reportState(failed=false){
   if(this.disposed||this.preview)return;
   const playing=!this.elements.video.paused;
   this.elements.icon.setAttribute('aria-pressed',String(playing));
   this.elements.volumeControl.setAttribute('aria-label',this.isMuted?'开启声音':'关闭声音');
   this.elements.volumeControl.setAttribute('aria-pressed',String(!this.isMuted));
   this.onState({playing,muted:this.isMuted,failed});
   if(!failed&&playing)this.onStatus('实况播放中 · '+(this.isMuted?'静音':'声音已开启'));
  }
  async handleStart(event={cancelable:false}){
   if(this.disposed||this.preview)return;
   if(event.type==='mouseenter'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const generation=++this.generation;this.wantsPlayback=true;
   this.onStatus('正在加载原始实况…');
   if(!this.elements.video.getAttribute('src'))this.elements.video.setAttribute('src',this.options.videoSrc);
   await super.handleStart(event);
   if(this.disposed){this.releaseMedia();return}
   if(generation!==this.generation){if(!this.wantsPlayback)super.handleStop();return}
   if(this.elements.video.paused){this.wantsPlayback=false;this.onStatus('播放未能开始，请点击照片左上角的 LIVE 图标重试。')}
   this.reportState();
  }
  handleStop(){
   this.generation++;this.wantsPlayback=false;
   if(this.elements)super.handleStop();
   if(!this.disposed&&!this.preview){this.reportState();this.onStatus('悬停或按住照片左上角的 LIVE 图标播放，点击声音图标切换声音。')}
  }
  toggle(){if(!this.elements)return;if(this.elements.video.paused)void this.handleStart();else this.handleStop()}
  toggleSound(){this.elements?.volumeControl.click()}
  releaseMedia(){
   if(!this.elements)return;
   const {video,image}=this.elements;
   video.pause();
   for(const element of [image,video]){
    const src=element.getAttribute('src');
    if(src?.startsWith('blob:'))URL.revokeObjectURL(src);
    element.removeAttribute('src');
   }
   video.load();this.elements.wrapper.classList.remove('zoom');
  }
  destroy(){
   this.disposed=true;this.handleStop();this.observer?.disconnect();this.layoutObserver?.disconnect();this.events.abort();
   this.cancelNativeImage?.();
   this.releaseMedia();this.container.replaceChildren();
   this.container.classList.remove('thun-live-host','thun-live-preview','live-ready');
  }
 }
 window.mountConcertLivePhoto=(options)=>new ConcertLivePhoto(options.host,options);
 window.setLocalConcertPhotos=files=>{
  if(window.location.protocol!=='file:')return false;
  const photos=new Map();
  for(const file of files){
   if(!/^concert\/\d{4}-\d{2}-\d{2}\/live\/.+\.(heic|heif)$/i.test(file.webkitRelativePath))continue;
   const relativePath=file.webkitRelativePath.split('/').map(encodeURIComponent).join('/');
   photos.set(new URL(`public/${relativePath}`,document.baseURI).href,file);
  }
  if(!photos.size)return false;
  for(const [src,file] of photos)localPhotos.set(src,file);
  document.dispatchEvent(new Event(localPhotosChanged));
  return true;
 };
})();
