'use strict';
// Answers the reader's /api/* requests in the browser, from one exported data file.
(()=>{
 const LIMIT=24;
 const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const dataURL=document.body.dataset.questions;
 let ready=null;
 const load=()=>ready||=fetch(dataURL).then(r=>{if(!r.ok)throw Error('Não foi possível carregar as questões. / Could not load the questions.');return r.json();}).then(items=>{
  for(const q of items)q.search=fold([q.id,q.credit.author,q.credit.work.pt,q.credit.work.en,q.statement,q.statement_pt,q.statement_en].join(' '));
  return {items,byId:new Map(items.map(q=>[q.id,q]))};
 }).catch(e=>{ready=null;throw e;});
 function counts(items,values){
  const n=new Map();
  for(const q of items)for(const v of values(q))n.set(v,(n.get(v)||0)+1);
  return [...n].map(([id,count])=>({id,count})).sort((a,b)=>b.count-a.count);
 }
 window.gaalStaticApi=async path=>{
  const url=new URL(path,'http://static.invalid'),p=url.searchParams;
  if(url.pathname==='/api/config')return {reader:true,public:false,editor:false,moderation:false,community_preview:false};
  const {items,byId}=await load();
  if(url.pathname==='/api/question'){
   const q=byId.get(p.get('id'));if(!q)throw Error('Questão não encontrada. / Question not found.');return q;
  }
  const sources=p.getAll('source').filter(Boolean),topics=p.getAll('topic').filter(Boolean);
  const inSources=items.filter(q=>!sources.length||sources.includes(q.source_id));
  if(url.pathname==='/api/stats')return {total:items.length,statements:items.length,solutions:items.length,reviewed:items.length,mathjax:true,
   sources:counts(items,q=>[q.source_id]),topics:counts(inSources,q=>q.topics),languages:[...new Set(items.map(q=>q.language))].sort()};
  if(url.pathname!=='/api/questions')throw Error('Not available: '+url.pathname);
  const terms=fold(p.get('q')).slice(0,300).split(/\s+/).filter(Boolean);
  const found=inSources.filter(q=>(!topics.length||q.topics.some(t=>topics.includes(t)))&&terms.every(t=>q.search.includes(t)));
  const pages=Math.max(1,Math.ceil(found.length/LIMIT)),page=Math.min(pages,Math.max(1,parseInt(p.get('page'),10)||1));
  return {items:found.slice((page-1)*LIMIT,page*LIMIT),total:found.length,page,limit:LIMIT};
 };
})();
