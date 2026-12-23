'use strict';
// Google Tag Manager runs only after the reader accepts, and only on the published address.
(()=>{
 if(location.hostname!=='lsbjordao.github.io')return;
 const KEY='gaal-analytics';
 const read=()=>{try{return localStorage.getItem(KEY);}catch{return null;}};
 const save=v=>{try{localStorage.setItem(KEY,v);}catch{}};
 const start=()=>{
  if(window.dataLayer)return;
  window.dataLayer=[{'gtm.start':Date.now(),event:'gtm.js'}];
  const tag=document.createElement('script');tag.async=true;tag.src='https://www.googletagmanager.com/gtm.js?id=GTM-MNJWBTLP';
  document.head.append(tag);
 };
 const clearCookies=()=>{for(const c of document.cookie.split(';')){const name=c.split('=')[0].trim();if(/^_ga/.test(name))for(const domain of ['','; domain='+location.hostname])for(const path of ['/','/gaal-questoes/'])document.cookie=name+'=; max-age=0; path='+path+domain;}};
 const choose=v=>{save(v);document.querySelector('.cookie-notice')?.remove();if(v==='yes')start();else if(window.dataLayer||/(^|;\s*)_ga/.test(document.cookie)){clearCookies();location.reload();}};
 const ask=()=>{
  if(document.querySelector('.cookie-notice'))return;
  const en=UI_LANG==='en',box=document.createElement('section'),text=document.createElement('p'),more=document.createElement('a'),actions=document.createElement('div');
  box.className='cookie-notice';box.setAttribute('aria-label',en?'Cookie notice':'Aviso de cookies');
  more.href='sobre.html#'+(en?'privacy':'privacidade');more.textContent=en?'Learn more':'Saiba mais';
  text.append(en?'May we use Google Analytics cookies to count visits and improve this page? The questions work either way. ':'Podemos usar cookies do Google Analytics para contar visitas e melhorar a página? As questões funcionam do mesmo jeito se você recusar. ',more);
  for(const [v,label] of [['no',en?'Decline':'Recusar'],['yes',en?'Accept':'Aceitar']]){const b=document.createElement('button');b.type='button';b.className='outline';b.textContent=label;b.onclick=()=>choose(v);actions.append(b);}
  box.append(text,actions);document.body.append(box);
 };
 if(read()==='yes')start();
 document.addEventListener('DOMContentLoaded',()=>{
  if(!read())ask();
  for(const b of document.querySelectorAll('[data-cookie-choice]')){b.hidden=false;b.onclick=ask;}
 });
})();
