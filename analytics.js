'use strict';
// Google Tag Manager runs only after the reader accepts, and only on the published address.
// The choice is shared with the web calculator, which lives at the same address.
(()=>{
 if(location.hostname!=='lsbjordao.github.io')return;
 const KEY='lsbjordao-analytics',OLD_KEY='gaal-analytics',VIEW_MS=3000;
 // An earlier refusal still counts; an earlier acceptance covered only this page, so ask again.
 const read=()=>{try{return localStorage.getItem(KEY)||(localStorage.getItem(OLD_KEY)==='no'?'no':null);}catch{return null;}};
 const save=v=>{try{localStorage.setItem(KEY,v);localStorage.removeItem(OLD_KEY);}catch{}};
 function gtag(){window.dataLayer.push(arguments);}
 const start=()=>{
  if(window.dataLayer)return;
  window.dataLayer=[{'gtm.start':Date.now(),event:'gtm.js'}];
  const tag=document.createElement('script');tag.async=true;tag.src='https://www.googletagmanager.com/gtm.js?id=GTM-MNJWBTLP';
  document.head.append(tag);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',measureQuestions);else measureQuestions();
 };
 // Three events: question_view, solution_open and calculator_send.
 const measureQuestions=()=>{
  const items=document.getElementById('items-single');if(!items)return;
  const sent=new Set();
  const report=(name,card,extra={})=>gtag('event',name,{question_id:card.dataset.id,question_topic:card.dataset.topics||'none',question_language:UI_LANG,...extra});
  const once=(name,card)=>{const key=name+' '+card.dataset.id;if(!sent.has(key)){sent.add(key);report(name,card);}};
  // A question counts as seen when half of its statement, or half of the screen, stays visible for 3 seconds.
  const timers=new Map();
  const seen=new IntersectionObserver(entries=>{for(const e of entries){
   const visible=e.intersectionRatio>=.5||e.intersectionRect.height>=innerHeight*.5;
   if(!visible){clearTimeout(timers.get(e.target));timers.delete(e.target);}
   else if(!timers.has(e.target))timers.set(e.target,setTimeout(()=>{if(e.target.isConnected&&!document.hidden)once('question_view',e.target.closest('.reader-expanded-card'));},VIEW_MS));
  }},{threshold:[0,.1,.2,.3,.4,.5,.6,.8,1]});
  const watch=node=>{const statement=node.matches?.('.reader-expanded-card')&&node.querySelector('.section');if(statement)seen.observe(statement);};
  [...items.children].forEach(watch);
  new MutationObserver(list=>{for(const m of list)m.addedNodes.forEach(watch);}).observe(items,{childList:true});
  items.addEventListener('toggle',e=>{if(e.target.matches('details.reader-resolution')&&e.target.open)once('solution_open',e.target.closest('.reader-expanded-card'));},true);
  const sendClick=e=>{
   const link=e.target.closest('[data-calculator-panel] a.primary[href]');if(!link||e.button>1)return;
   const local=link.protocol==='agla:',hash=new URLSearchParams(link.hash.slice(1));
   report('calculator_send',link.closest('.reader-expanded-card'),{calculator_operation:local?link.href.slice(7).split('?')[0]:hash.get('mode')+'/'+hash.get('operation'),calculator_target:local?'local':'web'});
  };
  items.addEventListener('click',sendClick);items.addEventListener('auxclick',sendClick);
 };
 const clearCookies=()=>{for(const c of document.cookie.split(';')){const name=c.split('=')[0].trim();if(/^_ga/.test(name))for(const domain of ['','; domain='+location.hostname])for(const path of ['/','/gaal-questoes/','/agla-calc/'])document.cookie=name+'=; max-age=0; path='+path+domain;}};
 const choose=v=>{save(v);document.querySelector('.cookie-notice')?.remove();if(v==='yes')start();else if(window.dataLayer||/(^|;\s*)_ga/.test(document.cookie)){clearCookies();location.reload();}};
 const ask=()=>{
  if(document.querySelector('.cookie-notice'))return;
  const en=UI_LANG==='en',box=document.createElement('section'),text=document.createElement('p'),more=document.createElement('a'),actions=document.createElement('div');
  box.className='cookie-notice';box.setAttribute('aria-label',en?'Cookie notice':'Aviso de cookies');
  more.href='sobre.html#'+(en?'privacy':'privacidade');more.textContent=en?'Learn more':'Saiba mais';
  text.append(en?'May we use Google Analytics cookies to see how the questions and the web calculator are used and improve them? Everything works either way. ':'Podemos usar cookies do Google Analytics para saber como as questões e a calculadora web são usadas e melhorá-las? Tudo funciona do mesmo jeito se você recusar. ',more);
  for(const [v,label] of [['no',en?'Decline':'Recusar'],['yes',en?'Accept':'Aceitar']]){const b=document.createElement('button');b.type='button';b.className='outline';b.textContent=label;b.onclick=()=>choose(v);actions.append(b);}
  box.append(text,actions);document.body.append(box);
 };
 if(read()==='yes')start();
 document.addEventListener('DOMContentLoaded',()=>{
  if(!read())ask();
  for(const b of document.querySelectorAll('[data-cookie-choice]')){b.hidden=false;b.onclick=ask;}
 });
})();
