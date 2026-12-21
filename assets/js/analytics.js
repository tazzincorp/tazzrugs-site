(() => {
  'use strict';
  const disabled=location.protocol==='file:'||location.hostname==='localhost'||location.hostname==='127.0.0.1'||navigator.doNotTrack==='1';
  const key='tazz-analytics-session';
  let session='';
  try{session=localStorage.getItem(key)||crypto.randomUUID();localStorage.setItem(key,session)}catch(_){session=crypto.randomUUID()}
  const device=()=>{const w=Math.max(window.innerWidth||0,screen.width||0);return w<640?'mobile':w<1024?'tablet':'desktop'};
  const referrer=()=>{try{return document.referrer?new URL(document.referrer).hostname:''}catch(_){return ''}};
  function send(event,data={}){
    if(disabled)return;
    const payload={event:String(event||'event').slice(0,80),path:location.pathname.slice(0,180),session:session.slice(0,80),referrer:referrer().slice(0,180),device:device(),data};
    const body=JSON.stringify(payload);
    try{if(navigator.sendBeacon){navigator.sendBeacon('./api/track',new Blob([body],{type:'application/json'}));return}}catch(_){}
    fetch('./api/track',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
  }
  window.TazzAnalytics={track:send};
  send('page_view',{title:document.title.slice(0,160)});
})();
