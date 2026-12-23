'use strict';
const $=id=>document.getElementById(id);
const fmt=n=>Number(n).toLocaleString(UI_LANG==='en'?'en-US':'pt-BR');
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
// Topic ids are stored without accents; these are their display names.
const topicNames={
 autovalores:['Autovalores e autovetores','Eigenvalues and eigenvectors'],
 conicas:['Cônicas','Conics'],
 determinantes:['Determinantes','Determinants'],
 espacos_vetoriais:['Espaços vetoriais','Vector spaces'],
 matrizes:['Matrizes','Matrices'],
 nao_classificado:['Não classificado','Unclassified'],
 ortogonalidade:['Ortogonalidade','Orthogonality'],
 quadricas:['Quádricas','Quadrics'],
 retas_planos:['Retas e planos','Lines and planes'],
 sistemas_lineares:['Sistemas lineares','Linear systems'],
 transformacoes:['Transformações lineares','Linear transformations'],
 vetores:['Vetores','Vectors']
};
const label=s=>Object.hasOwn(topicNames,s)?bi(...topicNames[s]):String(s||'').replaceAll('_',' ').replace(/^./,x=>x.toUpperCase());
const sourceNames={austin:'David Austin',hefferon:'Jim Hefferon',beezer:'Robert Beezer',webwork:'WeBWorK',estacio:'Ana Lucia de Sousa'};
const statusNames={pending:tr('Pendente'),reviewed:tr('Revisada'),needs_fix:tr('Precisa de correção'),theoretical:tr('Teórica'),deleted:bi('Excluída','Deleted')};
let appConfig={public:false};
const readerHiddenFilters=document.body.classList.contains('reader-app')?['solution','language']:[];
const filters=['q','source','topic','kind','solution','language','status','translation'].filter(k=>!readerHiddenFilters.includes(k));
let page=1,selected=null,listRequest=0,detailRequest=0,mathReady=false,mathChain=Promise.resolve(),timer,selectedTopics=[],selectedSources=[],topicCatalog=[];
// The published study page has no server: static-api.js answers from its data file.
const api=async(path,opts)=>{if(window.gaalStaticApi)return window.gaalStaticApi(path);const res=await fetch(path,opts);const data=await res.json();if(!res.ok)throw Error(data.error||tr('Falha na consulta'));return data;};
const getDetailElement=()=>document.body.classList.contains('reader-app')?$('detail-modal')?.querySelector('#detail'):$('detail');
const getItemsElement=()=>document.body.classList.contains('reader-app')?$('items-single'):$('items');
const showDetailModal=(show)=>{if(!document.body.classList.contains('reader-app')){const modal=$('detail-modal');if(modal)modal.hidden=!show;}};
function message(s){$('message').textContent=s||'';}
function reportError(e){message(e.message||String(e));}
function option(parent,value,text){const opt=el('option','',text);opt.value=value;parent.append(opt);}
function safeLink(url,text){try{const u=new URL(url);if(!['https:','http:'].includes(u.protocol))return el('span','muted',text);const a=el('a','',text);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a;}catch{return el('span','muted',text);}}
function tags(items){const div=el('div','tags');for(const s of items.filter(Boolean))div.append(el('span','tag',s));return div;}
function xmlDoc(raw){return new DOMParser().parseFromString('<root>'+raw+'</root>','application/xml');}
function xmlPlain(raw){const doc=xmlDoc(raw);return doc.querySelector('parsererror')?raw:doc.documentElement.textContent;}
function preview(raw,format){if(!raw)return tr('Referência a um exercício na fonte original.');return (format==='pretext-xml'?xmlPlain(raw):raw).replace(/\[[xX]\]/g,'[ ]').replace(/\\(?:CorrectChoice|correctchoice)\b/g,'\\choice').replace(/\s+/g,' ').trim();}
function renderXML(raw,root){
 const doc=xmlDoc(raw);if(doc.querySelector('parsererror')){root.append(el('pre','',raw));return;}
 const walk=(node,parent)=>{
  if(node.nodeType===3){parent.append(document.createTextNode(node.nodeValue));return;}
  if(node.nodeType!==1)return;
  const name=node.localName;
  if(['m','me','men','md','mdn','mrow'].includes(name)){
   const display=name!=='m';
   const rows=Array.from(node.children).filter(x=>x.localName==='mrow');
   const tex=(rows.length?rows.map(x=>x.textContent).join(' \\\\ '):node.textContent).replace(/\\amp(?![A-Za-z])/g,'&');
   const text=rows.length?'\\begin{aligned}'+tex+'\\end{aligned}':tex;
   parent.append(document.createTextNode((display?'\\[':'\\(')+text+(display?'\\]':'\\)')));return;
  }
  if(['image','figure','video','interactive','xref','var','webwork'].includes(name)){
   parent.append(el('span','warn',' ['+name+': consulte a fonte original] '));return;
  }
  const map={p:'p',ol:'ol',ul:'ul',li:'li',em:'em',term:'strong',title:'strong',c:'code',pre:'pre',blockquote:'blockquote',task:'div',statement:'div',solution:'div',answer:'div'};
  const child=map[name]?el(map[name]):parent;
  if(child!==parent)parent.append(child);
  for(const c of node.childNodes)walk(c,child);
 };
 for(const node of doc.documentElement.childNodes)walk(node,root);
}
function normalizeTex(s){
 return s.replace(/\\begin\{equation\*?\}/g,'\\[').replace(/\\end\{equation\*?\}/g,'\\]')
 .replace(/\\begin\{align\*?\}/g,'\\[\\begin{aligned}').replace(/\\end\{align\*?\}/g,'\\end{aligned}\\]')
 .replace(/\\begin\{(?:enumerate|itemize|exparts)\}(?:\[[^\]]*\])?/g,'\n').replace(/\\end\{(?:enumerate|itemize|exparts)\}/g,'\n')
 .replace(/\\(?:partsitem|item)\b/g,'\n• ').replace(/\\label\{[^}]*\}/g,'');
}
// Render supported Markdown prose using DOM nodes; preserve TeX for MathJax.
function appendMarkdownInline(parent,raw,depth=0){
 if(depth>8){parent.append(document.createTextNode(raw));return;}
 const tokens=/\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$\$[\s\S]*?(?<!\\)\$\$|(?<!\\)\$(?!\$)[^\n]*?(?<!\\)\$|\\[*_]|`[^`\n]+`|\*\*(?=\S)[\s\S]+?(?<=\S)\*\*|__(?=\S)[\s\S]+?(?<=\S)__|(?<!\*)\*(?!\*|\s)[^*\n]+?(?<=\S)\*(?!\*)|(?<![\w_])_(?!_|\s)[^_\n]+?(?<=\S)_(?![\w_])/g;
 let cursor=0;
 for(const m of raw.matchAll(tokens)){
  if(m.index>cursor)parent.append(document.createTextNode(raw.slice(cursor,m.index)));
  const t=m[0];
  if(t.startsWith('$')||t.startsWith('\\(')||t.startsWith('\\[')){
   parent.append(document.createTextNode(t));
  }else if(t.startsWith('\\')){
   parent.append(document.createTextNode(t.slice(1)));
  }else if(t.charCodeAt(0)===96){
   parent.append(el('code','',t.slice(1,-1)));
  }else{
   const bold=t.startsWith('**')||t.startsWith('__'),size=bold?2:1;
   const node=el(bold?'strong':'em');appendMarkdownInline(node,t.slice(size,-size),depth+1);parent.append(node);
  }
  cursor=m.index+t.length;
 }
 if(cursor<raw.length)parent.append(document.createTextNode(raw.slice(cursor)));
}
function renderMarkdown(raw,root){
 const protectedMath=/\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$/g;
 let start=0;
 const appendProse=(text)=>{
  for(const block of text.split(/\n[ \t]*\n/)){
   if(!block.trim())continue;
   const heading=block.match(/^ {0,3}(#{1,6})[ \t]+(.+)$/);
   const node=el(heading?'h'+Math.min(6,heading[1].length+2):'p');
   node.style.whiteSpace='pre-wrap';appendMarkdownInline(node,heading?heading[2]:block);root.append(node);
  }
 };
 for(const m of raw.matchAll(protectedMath)){
  appendProse(raw.slice(start,m.index));
  const node=el('p','math-block',m[0]);root.append(node);start=m.index+m[0].length;
 }
 appendProse(raw.slice(start));
}

function renderContent(raw,format){
 const root=el('div','content');
 if(!raw){root.append(el('p','muted',tr('Não disponível neste registro.')));return root;}
 if(format==='pretext-xml'){renderXML(raw,root);if(!root.textContent.trim())root.append(el('pre','raw',raw));}
 else if(format==='markdown')renderMarkdown(raw,root);
 else for(const p of normalizeTex(raw).split(/\n\s*\n/)){const node=el('p','',p);node.style.whiteSpace='pre-wrap';root.append(node);}
 return root;
}
function questionTitle(q){
 if(Number.isInteger(q.display_number)&&q.display_number>0)return tr('Questão ')+q.display_number;
 const status=q.review_status||q.status;
 if(status==='deleted')return bi('Questão excluída','Deleted question');
 if(status==='theoretical')return bi('Questão teórica','Theoretical question');
 return q.preview===null||q.statement===null?bi('Referência','Reference'):bi('Questão','Question');
}
function renderChoices(view,format){
 const root=el('div','choice-panel');
 if(!view?.choices?.length)return root;
 const field=el('fieldset','choice-group');
 const known=view.answer_key_known===true,multi=view.selection!=='single';
 field.append(el('legend','choice-legend',multi?tr('Selecione as alternativas'):tr('Selecione uma alternativa')));
 const group='choice-'+Math.random().toString(36).slice(2);
 const options=view.choices.map((choice,index)=>{
  const label=el('label','choice-option');
  const input=el('input','choice-input');input.type=multi?'checkbox':'radio';input.name=group;input.value=choice.id;
  const letter=el('span','choice-letter',choice.id||String.fromCharCode(65+index));
  const text=renderContent(choice.text,choice.format||format);text.classList.add('choice-content');
  const state=el('span','choice-state');
  label.append(input,letter,text,state);field.append(label);
  return {choice,label,input,state};
 });
 const feedback=el('p','choice-feedback');feedback.setAttribute('role','status');
 const check=el('button','primary',tr('Verificar resposta')),reset=el('button','outline',tr('Limpar'));
 check.type=reset.type='button';check.disabled=true;
 const clearMarks=()=>{for(const x of options){x.label.classList.remove('correct','incorrect','missed');x.state.textContent='';}feedback.textContent='';feedback.className='choice-feedback';};
 const update=()=>{clearMarks();check.disabled=!known||!options.some(x=>x.input.checked);};
 for(const x of options)x.input.addEventListener('change',update);
 check.onclick=()=>{
  if(!known)return;
  const exact=options.every(x=>x.input.checked===x.choice.correct);
  for(const x of options){
   if(x.choice.correct){x.label.classList.add(x.input.checked?'correct':'missed');x.state.textContent=x.input.checked?tr('✓ Correta'):tr('✓ Resposta correta');}
   else if(x.input.checked){x.label.classList.add('incorrect');x.state.textContent=tr('✕ Incorreta');}
  }
  feedback.textContent=exact?tr('Resposta correta!'):tr('Revise sua resposta. O gabarito da fonte está destacado.');
  feedback.className='choice-feedback '+(exact?'success':'retry');
 };
 reset.onclick=()=>{for(const x of options)x.input.checked=false;update();};
 root.append(field);const actions=el('div','actions');
 if(known)actions.append(check);actions.append(reset);root.append(actions,feedback);
 if(!known)root.append(el('p','warn',tr('Gabarito não informado na fonte. As alternativas podem ser selecionadas, mas não corrigidas automaticamente.')));
 return root;
}

function typeset(root){
 if(mathReady)mathChain=mathChain.catch(()=>{}).then(()=>root.isConnected?window.MathJax.typesetPromise([root]):undefined).catch(()=>message(tr('Algumas fórmulas não puderam ser renderizadas. Consulte o original.')));
}
async function loadStats(first=false){
 const statsParams=new URLSearchParams({reading_language:UI_LANG});for(const source of selectedSources)statsParams.append('source',source);
 const s=await api('/api/stats?'+statsParams);
 const statsEl=$('stats');if(!statsEl)return;
 statsEl.replaceChildren();
 for(const [name,n,sub] of [[tr('Registros'),s.total,tr('Acervo catalogado')],[tr('Enunciados'),s.statements,tr('Texto extraído')],[tr('Com solução'),s.solutions,tr('Resposta ou resolução original')],[tr('Traduzidas'),UI_LANG==='en'?s.translated_english:s.translated_statements,bi('Enunciados em português','Questions in English')]]){
  const node=el('div','metric');node.append(el('span','',name),el('strong','',fmt(n)),el('small','',sub));statsEl.append(node);
 }
 if(first){
  const collections=[...s.sources].sort((a,b)=>Number(b.id==='estacio')-Number(a.id==='estacio'));
  const sourceEl=$('source');const collectionsEl=$('collections');
  for(const src of collections){
   if(sourceEl)option(sourceEl,src.id,(sourceNames[src.id]||src.id)+' · '+fmt(src.count));
   const b=el('button','source-filter-option');b.type='button';b.dataset.source=src.id;b.setAttribute('aria-pressed','false');
   b.append(el('span','',sourceNames[src.id]||src.id),el('small','',fmt(src.count)));
   b.onclick=()=>toggleSourceFilter(src.id);if(collectionsEl)collectionsEl.append(b);
  }
 }
 if(first)topicCatalog=s.topics;
 const topicCounts=new Map(s.topics.map(topic=>[topic.id,topic.count]));
 renderTopicFilters(topicCatalog.map(topic=>({...topic,count:topicCounts.get(topic.id)||0})));
 if(!first)return;
 const topicEl=$('topic');for(const t of s.topics)if(topicEl)option(topicEl,t.id,label(t.id)+' · '+fmt(t.count));
 if(!readerHiddenFilters.includes('language')){const langEl=$('language');for(const lang of s.languages)if(langEl)option(langEl,lang,lang==='en'?tr('Inglês'):lang==='pt-BR'?tr('Português'):lang);}
 if(s.mathjax){
  const script=el('script');script.src='mathjax/tex-chtml.js';
  script.onload=()=>window.MathJax.startup.promise.then(()=>{mathReady=true;const detailEl=getDetailElement();if(detailEl)typeset(detailEl);if(document.body.classList.contains('reader-app'))typeset(getItemsElement());}).catch(reportError);
  script.onerror=()=>message(tr('MathJax não pôde ser carregado. Exibindo o texto original.'));
  document.head.append(script);
 }else message(tr('Para renderizar fórmulas, instale MathJax: npm install --prefix gaal/web --no-save --package-lock=false mathjax@3.2.2'));
}
function syncQuestionURL(id=selected,mode='replace'){
 const url=new URL(location.href);
 for(const k of readerHiddenFilters)url.searchParams.delete(k);
 for(const k of filters){if(k==='topic'||k==='source')continue;const control=$(k);if(control){const value=control.value;if(value)url.searchParams.set(k,value);else url.searchParams.delete(k);}}
 url.searchParams.delete('source');for(const source of selectedSources)url.searchParams.append('source',source);
 url.searchParams.delete('topic');for(const topic of selectedTopics)url.searchParams.append('topic',topic);
 const dupControl=$('duplicate');if(dupControl&&dupControl.checked)url.searchParams.set('duplicate','yes');else url.searchParams.delete('duplicate');
 url.searchParams.set('page',String(page));
 if(id)url.searchParams.set('id',id);else url.searchParams.delete('id');
 if(url.href!==location.href)history[mode==='push'?'pushState':'replaceState'](null,'',url);
}
function stateFromURL(){
 const p=new URLSearchParams(location.search);
 return {id:p.get('id'),page:Math.max(1,Number(p.get('page'))||1),filters:Object.fromEntries(filters.filter(k=>k!=='topic'&&k!=='source'&&p.has(k)).map(k=>[k,p.get(k)])),sources:p.getAll('source'),topics:p.getAll('topic'),duplicate:p.get('duplicate')==='yes'};
}
function restoreFilters(state){
 for(const k of filters){
  if(k==='topic'||k==='source')continue;
  const control=$(k);
  if(control){
    const value=state.filters?.[k]??(k==='kind'?'statement':'');
    if(value&&control.tagName==='SELECT'&&!Array.from(control.options).some(o=>o.value===value))option(control,value,(k==='source'?(sourceNames[value]||value):label(value))+' · 0');
    control.value=value;
  }
 }
 selectedSources=state.sources||[state.filters?.source].filter(Boolean);selectedTopics=state.topics||[state.filters?.topic].filter(Boolean);updateSourceFilterState();renderTopicFilters();
 const dupControl=$('duplicate');if(dupControl)dupControl.checked=!!state.duplicate;page=Math.max(1,Number(state.page)||1);
}
function params(){const p=new URLSearchParams({page,reading_language:UI_LANG});for(const k of filters){if(k==='topic'||k==='source')continue;const control=$(k);if(control&&control.value)p.set(k,control.value);}for(const source of selectedSources)p.append('source',source);for(const topic of selectedTopics)p.append('topic',topic);const dupEl=$('duplicate');if(dupEl&&dupEl.checked)p.set('duplicate','yes');return p;}
function renderTopicFilters(topics=topicCatalog){
 const root=$('topic-sidebar');if(!root)return;
 const scrollArea=document.querySelector('.sidebar-scroll'),scrollTop=scrollArea?.scrollTop||0;
 root.replaceChildren();
 for(const topic of topics||[]){
  const button=el('button','topic-filter-option');button.type='button';button.dataset.topic=topic.id;button.setAttribute('aria-pressed',String(selectedTopics.includes(topic.id)));
  button.append(el('span','',label(topic.id)),el('small','',fmt(topic.count)));
  button.onclick=()=>toggleTopicFilter(topic.id);
  root.append(button);
 }
 updateTopicFilterState();
 if(scrollArea)scrollArea.scrollTop=scrollTop;
}
function updateTopicFilterState(){
 const clear=$('clear-topics');if(clear)clear.hidden=selectedTopics.length===0;
 const root=$('topic-sidebar');if(root)for(const button of root.querySelectorAll('[data-topic]'))button.setAttribute('aria-pressed',String(selectedTopics.includes(button.dataset.topic)));
}
function updateSourceFilterState(){
 const root=$('collections');if(root)for(const button of root.querySelectorAll('[data-source]'))button.setAttribute('aria-pressed',String(selectedSources.includes(button.dataset.source)));
}
function toggleSourceFilter(id){
 selectedSources=selectedSources.includes(id)?selectedSources.filter(source=>source!==id):[...selectedSources,id];
 page=1;updateSourceFilterState();syncQuestionURL();
 Promise.all([loadStats(),loadList()]).catch(reportError);
}
function toggleTopicFilter(id){
 selectedTopics=selectedTopics.includes(id)?selectedTopics.filter(topic=>topic!==id):[...selectedTopics,id];
 page=1;syncQuestionURL();updateTopicFilterState();loadList().catch(reportError);
}

function renderReaderCard(q){
 const card=el('div','reader-expanded-card');
 card.dataset.id=q.id;card.dataset.topics=(q.topics||[]).join('|');
 
 // Header with source and a copy-only identifier control.
 const header=el('div','reader-card-header');
 const headerMeta=el('div','reader-card-meta');
 const sourceBadge=safeLink(q.source_url,sourceNames[q.source_id]||q.source_id);
 sourceBadge.className='source-badge'+(sourceBadge.tagName==='A'?'':' source-badge-unlinked');
 sourceBadge.title=q.source_url?bi('Abrir fonte original','Open original source'):bi('Fonte original sem link disponível','Original source link unavailable');
 headerMeta.append(sourceBadge);
 const copyId=el('button','question-id-copy');
 copyId.type='button';
 copyId.setAttribute('aria-label',bi('Copiar ID da questão','Copy question ID'));
 copyId.title=bi('Copiar ID da questão','Copy question ID');
 copyId.append(el('span','', 'ID'));
 const copyIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');
 copyIcon.setAttribute('viewBox','0 0 24 24');
 copyIcon.setAttribute('aria-hidden','true');
 copyIcon.setAttribute('focusable','false');
 const copyBack=document.createElementNS('http://www.w3.org/2000/svg','rect');
 copyBack.setAttribute('x','8');copyBack.setAttribute('y','8');copyBack.setAttribute('width','12');copyBack.setAttribute('height','12');copyBack.setAttribute('rx','2');
 const copyFront=document.createElementNS('http://www.w3.org/2000/svg','path');
 copyFront.setAttribute('d','M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3');
 copyIcon.append(copyBack,copyFront);copyId.append(copyIcon);
 let copyFeedbackTimer;
 copyId.onclick=async()=>{
  try{
   await navigator.clipboard.writeText(q.id);
   const checkPath=document.createElementNS('http://www.w3.org/2000/svg','path');
   checkPath.setAttribute('d','m5 12 4 4L19 6');
   copyIcon.replaceChildren(checkPath);
   copyId.classList.add('copied');
   copyId.setAttribute('aria-label',bi('ID copiado','ID copied'));
   copyId.title=bi('ID copiado','ID copied');
   message(bi('ID copiado para a área de transferência.','Question ID copied to clipboard.'));
   window.clearTimeout(copyFeedbackTimer);
   copyFeedbackTimer=window.setTimeout(()=>{
    if(!copyId.isConnected)return;
    copyIcon.replaceChildren(copyBack,copyFront);
    copyId.classList.remove('copied');
    copyId.setAttribute('aria-label',bi('Copiar ID da questão','Copy question ID'));
    copyId.title=bi('Copiar ID da questão','Copy question ID');
   },1500);
  }catch(error){
   console.error('Could not copy question ID:',error);
   message(bi('Não foi possível copiar o ID. Verifique a permissão da área de transferência.','Could not copy the ID. Check clipboard permissions.'));
  }
 };
 headerMeta.append(copyId);
 header.append(headerMeta);
 header.append(el('h2','',questionTitle(q)));
 header.append(el('p','muted',(q.source_id==='estacio'?q.institution||'Estácio':q.source_title)||''));
 // The reader shows only the interface language: the list is already filtered by it.
 const sourcePT=String(q.language||'').toLowerCase().startsWith('pt');
 const wantsTranslation=sourcePT?UI_LANG==='en':UI_LANG==='pt';
 const translatedStatement=wantsTranslation?(sourcePT?q.statement_en:q.statement_pt):null;
 const translatedView=wantsTranslation?(sourcePT?q.presentation_en:q.presentation_pt):null;
 const view=translatedView||q.presentation;
 const statementText=translatedStatement||q.statement;
 const translatedSolution=wantsTranslation?(sourcePT?q.solution_en:q.solution_pt):null;
 if((q.topics||[]).length)header.append(tags(q.topics.map(label)));
 card.append(header);
 
 // Statement section
 const statementSec=section(tr('Enunciado'));
 const statementContent=el('div','content');
 if(view?.choices?.length){
  if(view.text.trim())statementContent.append(renderContent(view.text,q.format));
  statementContent.append(renderChoices(view,q.format));
 }else statementContent.append(renderContent(view?.text??statementText,q.format));
 statementSec.append(statementContent);
 card.append(statementSec);
 
 // Resolution section - collapsible in reader mode
 const originalSolution=wantsTranslation?null:(q.display_solution||q.solution);
 const hasResolution=q.curated_resolution?.[UI_LANG]||translatedSolution||originalSolution;
 if(hasResolution){
  const resolutionDetails=el('details','reader-resolution');
  const resolutionSummary=el('summary','reader-resolution-summary',tr('Resolução'));
  resolutionDetails.append(resolutionSummary);
  const multiple=Array.isArray(q.alternative_methods)&&q.alternative_methods.length>0;
  const primary=multiple?solutionRoute(q,0,q.primary_method_title?.[UI_LANG]||bi('Método por etapas','Step-by-step method'),null,true):null;
  const resolutionContent=primary?primary.prose:resolutionDetails;
  
  // Resolution content
  if(q.curated_resolution?.[UI_LANG]){
   const curated=el('div','curated-resolution');
   curated.append(renderContent(q.curated_resolution[UI_LANG],'markdown'));
   resolutionContent.append(curated);
  }else if(translatedSolution||originalSolution){
   const resContent=el('div','resolution-content');
   resContent.append(renderContent(translatedSolution||originalSolution,q.solution_format||q.format));
   resolutionContent.append(resContent);
  }
  
  // Calculator panel inside resolution if available
  if(primary){
   resolutionDetails.append(primary.block,...additionalSolutionRoutes(q));
  }else if(typeof calculatorPanel==='function'){
   const calcPanel=calculatorPanel(q);
   if(calcPanel)resolutionDetails.append(calcPanel);
  }
  
  card.append(resolutionDetails);
 }
 
 if(q.credit)card.append(creditLine(q));

 getItemsElement().append(card);
 if(mathReady)window.MathJax.typesetPromise?.([card]);
}

// Attribution shown on every card of the published study page.
function creditLine(q){
 const c=q.credit,foot=el('footer','credit-line');
 const work=el('p'),author=typeof c.author==='string'?c.author:c.author[UI_LANG];
 work.append(bi('Adaptada de ','Adapted from '),author+', ',c.url?safeLink(c.url,c.work[UI_LANG]):el('span','',c.work[UI_LANG]),'. ');
 if(c.license_url)work.append(bi('Licença: ','License: '),safeLink(c.license_url,c.license));
 else work.append(c.license[UI_LANG]);
 work.append('.');foot.append(work);
 if(c.reference)foot.append(el('p','',bi('Referência citada no livro: ','Reference cited in the book: ')+c.reference));
 if(c.reconstructed)foot.append(el('p','',bi('Enunciado reconstruído a partir da resolução original.','Question text reconstructed from the original solution.')));
 const link=el('a','',bi('Link desta questão','Link to this question'));link.href='?'+new URLSearchParams({q:q.id});foot.append(link);
 if(window.gaalFeedbackButton)foot.append(window.gaalFeedbackButton(q));
 return foot;
}

async function loadList(restore=null){
 const req=++listRequest;
 const data=await api('/api/questions?'+params());if(req!==listRequest)return;
 page=data.page;const pages=Math.max(1,Math.ceil(data.total/data.limit));
 const countEl=$('count');if(countEl)countEl.textContent=fmt(data.total)+tr(' registros encontrados');const pageEl=$('page');if(pageEl)pageEl.textContent=page+' / '+pages;
 $('prev').disabled=page<=1;$('next').disabled=page>=pages;getItemsElement().replaceChildren();
 
 // In reader mode, load and display full question details inline
 if(appConfig.reader){
  for(const q of data.items){
   try{
    const qDetail=await api('/api/question?'+new URLSearchParams({id:q.id,reading_language:UI_LANG}));
    if(req!==listRequest)return; // Check if still current request
    renderReaderCard(qDetail);
   }catch(e){
    console.error('Error loading question detail:',e);
   }
  }
 }else{
  // Original curation mode behavior
  for(const q of data.items){
   const b=el('button','item'+(q.id===selected?' selected':''));b.dataset.id=q.id;
   const head=el('div','item-head');head.append(el('span','',sourceNames[q.source_id]||q.source_id),el('span','',q.has_solution?tr('✓ Com solução'):q.preview?tr('Enunciado'):tr('Referência')));
   const cardTags=tags(q.topics.slice(0,2).map(label));
   if(!appConfig.reader&&!appConfig.public){
    const status=Object.hasOwn(statusNames,q.status)?q.status:'pending';
    const badge=el('span','tag review-tag review-tag-'+status,statusNames[status]);
    badge.title=bi('Status da curadoria','Curation status');
    cardTags.append(badge);
   }
   b.append(head,el('strong','',questionTitle(q)),el('div','preview',preview((UI_LANG==='en'?q.preview_en:q.preview_pt)||q.preview,q.format)),cardTags);
   b.onclick=()=>openQuestion(q.id,true,'push').catch(reportError);getItemsElement().append(b);
  }
 }
 
 if(!data.items.length)getItemsElement().append(el('div','empty',bi('Nenhuma questão disponível neste idioma com os filtros selecionados.','No questions are available in this language with the selected filters.')));
 if(restore?.id){
  // Keep the exact current record even when excluded from the language-filtered list.
  await openQuestion(restore.id,false);
 }else if(!data.items.length){
  selected=null;syncQuestionURL(null);++detailRequest;disposeCommunity();const detailEl1=getDetailElement();if(detailEl1)detailEl1.replaceChildren(el('div','empty',bi('Nenhuma questão disponível neste idioma.','No questions available in this language.')));showDetailModal(true);
 }else if(!appConfig.reader&&!data.items.some(q=>q.id===selected)){
  await openQuestion(data.items[0].id,false);
 }else{
  syncQuestionURL();
  // Renumber the open question after a review or deletion updates the list.
  const current=data.items.find(q=>q.id===selected),detailEl2=getDetailElement(),heading=detailEl2?.querySelector('h2');
  if(current&&heading)heading.textContent=questionTitle(current);
 }
}
function apply(){page=1;loadList().catch(reportError);}
function section(title){const node=el('section','section');node.append(el('h3','',title));return node;}
function rawView(raw){const d=el('details','details-toggle');d.append(el('summary','',tr('Ver conteúdo original')),el('pre','raw',raw));return d;}
// A deliberately small set of operations with explicit, verifiable input fields.
function matrixField(mode,operation,key){
 return (mode==='matrices'&&['a','b','c'].includes(key))||
 (['systems','transform'].includes(mode)&&key==='a')||
 (mode==='constraints'&&operation==='complete'&&['a','b'].includes(key));
}
function normalizeMatrixInput(value){
 return String(value).replace(/\]\s*,\s*\[/g,'\n').replace(/[\[\]]/g,'').split(/[;\r\n]+/).map(x=>x.trim()).filter(Boolean).join('\n');
}
function normalizeField(mode,operation,key,value){
 return matrixField(mode,operation,key)?normalizeMatrixInput(value):String(value);
}
// Readable names for the inputs of "Equation from its elements" (labels as in the calculator).
const conicFieldLabels={
 conicData:bi('Dados do enunciado','Given data'),
 elCenter:bi('Centro','Center'),
 elFocus:bi('Foco','Focus'),
 elFocus2:bi('Outro foco','Other focus'),
 elVertex:bi('Vértice','Vertex'),
 elPoint:bi('Ponto A','Point A'),
 elPoint2:bi('Ponto B','Point B'),
 elPoint3:bi('Ponto C','Point C'),
 elRadius:bi('Raio','Radius'),
 elA:bi('Semieixo a','Semi-axis a'),
 elB:bi('Semieixo b','Semi-axis b'),
 elDirectrix:bi('Diretriz','Directrix'),
 elTangent:bi('Reta tangente','Tangent line'),
 elAsymptote:bi('Assíntota','Asymptote'),
 elAsymptote2:bi('Outra assíntota','Other asymptote'),
 elLength:bi('Comprimento do eixo real','Length of the transverse axis'),
 elAxis:bi('Direção do eixo','Axis direction'),
 elAxisVector:bi('Vetor do eixo','Axis vector')
};
const conicValueLabels={
 hyperbolaCenterFocusVertex:bi('Hipérbole: centro, foco e vértice','Hyperbola: center, focus and vertex'),
 hyperbolaFociVertex:bi('Hipérbole: dois focos e um vértice','Hyperbola: two foci and a vertex'),
 hyperbolaFociPoint:bi('Hipérbole: dois focos e um ponto','Hyperbola: two foci and a point'),
 hyperbolaCenterAxes:bi('Hipérbole: centro e semieixos','Hyperbola: center and semi-axes'),
 hyperbolaAsymptotes:bi('Hipérbole: assíntotas e eixo real','Hyperbola: asymptotes and transverse axis'),
 ellipseCenterFocusVertex:bi('Elipse: centro, foco e vértice','Ellipse: center, focus and vertex'),
 ellipseFociVertex:bi('Elipse: dois focos e um vértice','Ellipse: two foci and a vertex'),
 ellipseFociPoint:bi('Elipse: dois focos e um ponto','Ellipse: two foci and a point'),
 ellipseCenterAxes:bi('Elipse: centro e semieixos','Ellipse: center and semi-axes'),
 parabolaFocusDirectrix:bi('Parábola: foco e diretriz','Parabola: focus and directrix'),
 parabolaVertexFocus:bi('Parábola: vértice e foco','Parabola: vertex and focus'),
 parabolaVertexDirectrix:bi('Parábola: vértice e diretriz','Parabola: vertex and directrix'),
 circleCenterRadius:bi('Circunferência: centro e raio','Circle: center and radius'),
 circleCenterPoint:bi('Circunferência: centro e um ponto','Circle: center and a point'),
 circleCenterTangent:bi('Circunferência: centro e reta tangente','Circle: center and tangent line'),
 circleDiameter:bi('Circunferência: extremos do diâmetro','Circle: endpoints of a diameter'),
 circlePoints:bi('Circunferência: três pontos','Circle: three points'),
 horizontal:bi('Horizontal','Horizontal'),
 vertical:bi('Vertical','Vertical'),
 oblique:bi('Inclinada','Slanted')
};
function calculatorInputPreview(mode,key,value){
 if(mode==='conics'&&(key==='conicData'||key==='elAxis'))return conicValueLabels[value]||value;
 if(mode==='graphical-analysis'&&key==='scene'){
  try{
   const scene=JSON.parse(value);
   return [...scene.expressions,...Object.entries(scene.parameters||{}).map(([name,p])=>name+' = '+fmt(p.value)+' ('+bi('mínimo: ','minimum: ')+fmt(p.min)+'; '+bi('máximo: ','maximum: ')+fmt(p.max)+'; '+bi('incremento: ','step: ')+fmt(p.step)+')')].join('\n');
  }catch{}
 }
 return value;
}
// Keep in sync with OPERATIONS/OPTIONAL in gaal/agla.py (checked by tests/test_agla.py).
const PROTOCOL_OPERATIONS={
 matrices:{inv:['a'],det:['a'],matmul:['a','b'],expression:['a','b','c','expression'],classify:['a'],transpose:['a'],rank:['a'],rref:['a'],eigen:['a'],diagonalize:['a'],orthDiagonalize:['a'],gramSchmidt:['a'],projection:['a','b']},
 vectors:{dot:['a','b'],norm:['a'],angle:['a','b'],triple:['a','b','c'],cross:['a','b'],proj:['a','b']},
 systems:{solve:['a','b'],consistency:['a'],cramer:['equations'],discuss:['paramEquations','parameter']},
 transform:{apply:['a','b'],identify:['a']},
 conics:{analyze:['equation'],fromElements:['conicData'],metricRelations:['metricType'],tangentParameter:['tangentConic','tangentLine','tangentSymbol'],ellipseEquilateral:[],hyperbolaEquilateral:[]},
 constraints:{complete:['a','propertyA','b','propertyB','expression'],dimensions:['nRows','nCols','pCols'],expressionDeterminant:['exprOrder','exprDetA','exprDet']},
 parameters:{
  orthogonal:['u','vectorV','symbol'],coplanar:['u','vectorV','w','symbol'],
  angle:['u','vectorV','symbol','angle'],norm:['u','vectorV','symbol','normOffset'],
  directed:['u','direction','magnitude','sign','alpha','beta'],interpretTriple:['tripleCondition']
 },
 spatial:{
  intersect:['point','direction','plane'],
  distancePlane:['point','plane'],
  distanceLine:['point','point2','direction'],
  angle:['direction','direction2'],
  linePoints:['point','point2'],
  planeRelation:['plane','plane2'],
  lineAnalysis:['lineR','lineS','intersectionExpression']
 },
 graph3d:{plane:['a','b','c']},
 'graphical-analysis':{plot:['scene']},
 scientific:{evaluate:['expression']}
};
// Optional inputs are sent only when filled in.
const PROTOCOL_OPTIONAL={conics:{fromElements:['elCenter','elFocus','elFocus2','elVertex','elPoint','elPoint2','elPoint3','elRadius','elA','elB','elDirectrix','elTangent','elAsymptote','elAsymptote2','elLength','elAxis','elAxisVector']},constraints:{expressionDeterminant:['exprDetB','exprDetC','exprSymmetric']}};
const operationLabels={"rank":bi("Posto e nulidade","Rank and nullity"),"expression":UI_LANG==='en'?"Expression with A, B and C":"Expressão com A, B e C","inv":tr("Matriz inversa"),"det":tr("Determinante"),"matmul":tr("Multiplicação de matrizes"),"classify":tr("Classificar matriz"),"transpose":tr("Transposta"),"dot":tr("Produto escalar"),"norm":tr("Norma"),"angle":tr("Ângulo"),"triple":tr("Produto misto"),"solve":tr("Resolver sistema Ax = b"),"apply":tr("Aplicar transformação"),"identify":tr("Identificar transformação"),"analyze":tr("Analisar cônica"),"metricRelations":tr("Relações métricas"),"tangentParameter":tr("Tangência com parâmetro"),"ellipseEquilateral":tr("Elipse equilátera"),"hyperbolaEquilateral":tr("Hipérbole equilátera"),"complete":tr("Completar matrizes"),"dimensions":tr("Dimensões de produto"),"orthogonal":tr("Ortogonalidade"),"coplanar":tr("Coplanaridade"),"directed":tr("Vetor direcionado"),"interpretTriple":tr("Interpretar produto misto"),"intersect":tr("Interseção reta/plano"),"distancePlane":tr("Distância ponto/plano"),"distanceLine":tr("Distância ponto/reta"),"linePoints":tr("Reta por dois pontos"),"planeRelation":tr("Posição relativa de planos"),"lineAnalysis":tr("Análise de retas"),"plane":tr("Plano por três pontos")};
const modeLabels={"matrices":tr("Matrizes"),"vectors":tr("Vetores"),"systems":tr("Sistemas lineares"),"transform":tr("Transformações"),"conics":tr("Cônicas"),"constraints":tr("Restrições"),"parameters":tr("Parâmetros"),"spatial":tr("Geometria espacial"),"graph3d":tr("Gráfico 3D")};
modeLabels['graphical-analysis']=bi('Análise Gráfica','Graphical Analysis');
modeLabels.scientific=bi('Calculadora científica','Scientific calculator');
Object.assign(operationLabels,{
 rref:bi('Forma escalonada reduzida','Reduced row echelon form'),eigen:bi('Autovalores e autovetores','Eigenvalues and eigenvectors'),
 diagonalize:bi('Diagonalização (P e D)','Diagonalization (P and D)'),orthDiagonalize:bi('Diagonalização ortogonal (Q e D)','Orthogonal diagonalization (Q and D)'),
 gramSchmidt:bi('Gram–Schmidt (linhas de A)','Gram–Schmidt (rows of A)'),projection:bi('Projeção sobre o espaço gerado pelas linhas de A','Projection onto the span of the rows of A'),
 cross:bi('Produto vetorial','Cross product'),proj:bi('Projeção de u sobre v','Projection of u onto v'),
 consistency:bi('Condições sobre b para haver solução','Conditions on b for a solution to exist'),cramer:bi('Regra de Cramer','Cramer’s rule'),
 discuss:bi('Discutir sistema com parâmetro','Discuss a system with a parameter'),expressionDeterminant:bi('Determinante de expressão','Determinant of an expression'),
 evaluate:bi('Calcular expressão','Evaluate expression'),fromElements:bi('Equação pelos elementos','Equation from its elements')
});
operationLabels.plot=bi('Parábola e reta com parâmetro','Parabola and parameterized line');
const operations=Object.entries(PROTOCOL_OPERATIONS).flatMap(([mode,ops])=>Object.entries(ops).map(([op,fields])=>[mode,op,modeLabels[mode]+' · '+(operationLabels[op]||op),fields,PROTOCOL_OPTIONAL[mode]?.[op]||[]]));
function suggest(q){
 const raw=q.format==='pretext-xml'?xmlPlain(q.statement||''):q.statement||'';
 // Only recognize a single explicit numeric TeX matrix and an unambiguous instruction.
 const matrices=[...raw.matchAll(/\\begin\{(?:[pbvBV]?matrix|array)\}(?:\{[clr|]+\})?\s*([\s\S]*?)\\end\{(?:[pbvBV]?matrix|array)\}/g)];
 if(matrices.length!==1)return null;
 const matrix=matrices[0][1].trim().split(/\\\\/).map(row=>row.trim().split('&').map(x=>x.trim())).filter(row=>row.some(Boolean));
 if(!matrix.length||matrix.length>12||matrix.some(row=>row.length!==matrix[0].length||row.length>12||row.some(x=>!/^[-+]?\d+(?:\.\d+)?(?:\/[-+]?\d+)?$/.test(x))))return null;
 const prompt=raw.slice(0,matrices[0].index).toLowerCase();
 const matches=[['det',/\b(?:determinant|determinante)\b/],['inv',/\b(?:inverse|inversa)\b/],['transpose',/\b(?:transpose|transposta)\b/]].filter(x=>x[1].test(prompt));
 if(matches.length!==1||/\b(?:prove|show|explain|verify|without|demonstre|mostre|justifique|sem|and| e )\b/i.test(prompt))return null;
 return {operation:matches[0][0],a:matrix.map(row=>row.join(', ')).join('\n')};
}
function mappingNotes(mapping){
 const notes=UI_LANG==='en'?(mapping.notes_en||mapping.notes):mapping.notes;
 return String(notes||'').replace(/[ \t]+(?=(?:Etapa|Step)\s+\d+\s*:)/gi,'\n');
}
function stepExplanation(step){
 return UI_LANG==='en'?(step.explanation_en||step.explanation):step.explanation;
}
// The reader chooses the calculator once, in the sidebar; curation chooses it in each panel.
const calculatorTargetKey='gaal-destination-v2';
function readerCalculatorTarget(){
 const stored=localStorage.getItem(calculatorTargetKey);
 return stored==='online'||stored==='native'?stored:document.body.dataset.defaultCalculator||'native';
}
function setReaderCalculatorTarget(target){
 localStorage.setItem(calculatorTargetKey,target);
 updateCalculatorTargetButtons();
 for(const panel of document.querySelectorAll('[data-calculator-panel]'))panel.dispatchEvent(new Event('calculator-target'));
}
function updateCalculatorTargetButtons(){for(const button of document.querySelectorAll('[data-calculator-target]'))button.setAttribute('aria-pressed',String(button.dataset.calculatorTarget===readerCalculatorTarget()));}
for(const button of document.querySelectorAll('[data-calculator-target]'))button.onclick=()=>setReaderCalculatorTarget(button.dataset.calculatorTarget);
updateCalculatorTargetButtons();
function calculatorPanel(q,panelId='calculator-panel',independent=false){
 const root=section(tr('Resolver na AGLA Calculator'));root.id=panelId;root.dataset.calculatorPanel='';
 const readOnly=document.body.classList.contains('reader-app');
 if(!q.statement){root.append(el('p','muted',tr('Este registro ainda não tem enunciado renderizado.')));return root;}
 const select=el('select');select.setAttribute('aria-label',tr('Operação na calculadora'));option(select,'',tr('Selecione uma operação compatível'));
 operations.forEach((op,i)=>{if(!independent||(q.agla_mapping?.steps||[]).some(s=>s.mode===op[0]&&s.operation===op[1]))option(select,String(i),op[2]);});
 const form=el('div'),hint=el('div','step-explanation'),operationPreview=el('p','calculator-operation');let autoRun=true;
 const controls={};
 const update=(prefill={})=>{form.replaceChildren();operationPreview.textContent='';for(const k of Object.keys(controls))delete controls[k];const op=operations[Number(select.value)];if(select.value==='')return;
  operationPreview.textContent=op[2];
  for(const key of [...op[3],...op[4]]){
   const optional=op[4].includes(key);
   if(optional&&readOnly&&!prefill[key])continue;
   const row=el('div','field-row'),control=el(readOnly?'pre':'textarea',readOnly?'raw calculator-input-preview':'');
   control.id=panelId+'-field-'+key;
   const value=normalizeField(op[0],op[1],key,prefill[key]??'');
   if(readOnly){control.dataset.protocolValue=value;control.textContent=calculatorInputPreview(op[0],key,value);}
   else{control.value=value;control.placeholder=key==='equations'?tr('Uma equação por linha, ex.: 2x+y=5'):matrixField(op[0],op[1],key)?'2, 1\n1, 3':'1, 2';}
   const l=el(readOnly?'span':'label',readOnly?'muted':'',key==='scene'?bi('Expressões e parâmetros','Expressions and parameters'):key==='equations'?tr('Equações do sistema'):conicFieldLabels[key]?conicFieldLabels[key]:key.toUpperCase()+(optional?bi(' (opcional)',' (optional)'):''));
   if(readOnly){l.id=control.id+'-label';control.setAttribute('aria-labelledby',l.id);}else l.htmlFor=control.id;
   row.append(l,control);form.append(row);controls[key]=control;
  }
 };
 select.onchange=()=>{if(mathReady)window.MathJax.typesetClear?.([hint]);hint.replaceChildren();autoRun=true;update();};
 const mapping=q.agla_mapping;
 if(mapping){
  const panel=el('div','notice');
  const status={full:tr('Cobertura integral (catálogo)'),partial:tr('Cobertura parcial — conferir'),unsupported:tr('Não suportada'),unmapped:tr('Ainda não mapeada')}[mapping.coverage]||tr('Ainda não mapeada');
  // Catalog coverage is curation information; the published page leaves it out.
  if(!q.credit)panel.append(el('strong','',(mapping.origin==='estacio_catalog'?tr('Integração Estácio'):tr('Reconhecimento automático'))+' · '+status));
  if(mappingNotes(mapping))panel.append(renderContent(mappingNotes(mapping),'markdown'));
  const steps=Array.isArray(mapping.steps)?mapping.steps:[];
  const valid=steps.map((step,index)=>({step,index,op:operations.findIndex(o=>o[0]===step.mode&&o[1]===step.operation)})).filter(x=>x.op>=0);
  const pick=({step,op})=>{
   select.value=String(op);autoRun=step.autoRun!==false;update(step.inputs||{});
   if(mathReady)window.MathJax.typesetClear?.([hint]);hint.replaceChildren();
   const explanation=stepExplanation(step);
   if(explanation){hint.append(renderContent(explanation,'markdown'));typeset(hint);}
   else hint.append(el('p','muted',mapping.origin==='estacio_catalog'?tr('Dados do catálogo particular. Confira antes de calcular.'):tr('Dados extraídos automaticamente do enunciado. Confira antes de calcular.')));
  };
  const stepButtons=el('div','agla-step-buttons');
  stepButtons.style.display='flex';stepButtons.style.flexWrap='wrap';stepButtons.style.gap='8px';stepButtons.style.marginTop='8px';
  for(const x of valid){const btn=el('button','outline',tr('Etapa ')+(x.index+1)+' · '+operations[x.op][2]);btn.dataset.aglaStep=String(x.index);btn.type='button';btn.onclick=()=>pick(x);stepButtons.append(btn);}
  if(valid.length)panel.append(stepButtons);
  if(valid.length)pick(valid[0]);
  root.append(panel);
 }
 const destination=el('select');destination.setAttribute('aria-label',tr('Destino da calculadora'));option(destination,'native',tr('Aplicativo — agla://'));option(destination,'local',tr('Navegador — AGLA local (porta 8000)'));option(destination,'online',tr('Navegador — AGLA online'));
 destination.value=readOnly?readerCalculatorTarget():localStorage.getItem(calculatorTargetKey)||'native';if(!destination.value)destination.value='native';destination.onchange=()=>localStorage.setItem(calculatorTargetKey,destination.value);
 const go=el('a','primary',tr('↗ Enviar à calculadora'));
 const feedback=el('p','notice');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 const copy=el('button','outline',tr('Copiar URI'));copy.type='button';
 const uriText=el('code','warn');uriText.style.overflowWrap='anywhere';
 const requirement=el('p','warn',bi('Requer a AGLA Calculator 1.1.0 ou mais recente instalada.','Requires AGLA Calculator 1.1.0 or later installed.'));
 let currentURI='';
 function refreshLink(){
  currentURI='';go.removeAttribute('href');go.setAttribute('aria-disabled','true');go.tabIndex=-1;go.style.opacity='.45';copy.disabled=true;requirement.hidden=destination.value!=='native';uriText.textContent='';
  if(select.value===''){feedback.textContent=readOnly?bi('Esta questão ainda não tem uma operação disponível para envio à calculadora.','This question does not yet have an operation available to send to the calculator.'):tr('Não foi possível reconhecer automaticamente a operação desta questão. Selecione uma operação e preencha os dados matemáticos para habilitar o envio.');return;}
  const op=operations[Number(select.value)], inputs=Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,normalizeField(op[0],op[1],k,(readOnly?v.dataset.protocolValue:v.value).trim())]).filter(([k,v])=>v||!op[4].includes(k)));
  if(op[3].some(k=>!inputs[k])){feedback.textContent=(readOnly?bi('Dados indisponíveis nesta etapa: ','Inputs unavailable for this step: '):tr('Preencha os campos obrigatórios: '))+op[3].filter(k=>!inputs[k]).join(', ')+'.';return;}
  if(Object.values(inputs).some(v=>v.length>256||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(v)||(v.match(/[;,]/g)||[]).length>63||(v.match(/\n/g)||[]).length>7)){feedback.textContent=tr('Dados fora dos limites do protocolo (256 caracteres por campo).');return;}
  const run=autoRun?'1':'0';const native=new URLSearchParams({v:'1',...inputs,run});
  const uri='agla://'+op[0]+'/'+op[1]+'?'+native;
  if(new TextEncoder().encode(uri).length>4096){feedback.textContent=tr('URI excede 4096 bytes.');return;}
  let target=uri;
  if(destination.value!=='native'){
   const base=destination.value==='local'?'http://127.0.0.1:8000/':'https://lsbjordao.github.io/agla-calc/';
   const fragment=new URLSearchParams({v:'1',mode:op[0],operation:op[1],...inputs,run});
   if(new TextEncoder().encode('#'+fragment).length>4096){feedback.textContent=tr('Fragmento excede 4096 bytes.');return;}
   target=base+'#'+fragment;
   go.target='_blank';go.rel='noopener noreferrer';
  }else{go.removeAttribute('target');go.removeAttribute('rel');}
  currentURI=uri;go.href=target;go.removeAttribute('aria-disabled');go.tabIndex=0;go.style.opacity='';copy.disabled=false;uriText.textContent=uri;
  feedback.textContent=destination.value==='native'?tr('Link pronto. Clique para abrir a AGLA instalada; o navegador poderá pedir autorização.'):tr('Link pronto para abrir a calculadora no navegador.');
 }
 go.onclick=e=>{if(!currentURI){e.preventDefault();return;}feedback.textContent=destination.value==='native'?tr('Solicitação enviada ao navegador. Se o aplicativo não abrir, confirme a autorização e o registro de agla:// no sistema.'):tr('Abertura solicitada no navegador.');};
 copy.onclick=async()=>{if(!currentURI)return;try{await navigator.clipboard.writeText(currentURI);feedback.textContent=tr('URI copiada.');}catch{feedback.textContent=tr('Copie manualmente a URI exibida abaixo.');}};
 select.addEventListener('change',refreshLink);
 form.addEventListener('input',refreshLink);
 // Pilot steps update the fields programmatically.
 root.addEventListener('click',e=>{if(e.target.closest('button')&&e.target!==copy)refreshLink();});
 destination.addEventListener('change',refreshLink);
 if(readOnly)root.addEventListener('calculator-target',()=>{destination.value=readerCalculatorTarget();refreshLink();});
 const actions=el('div','actions');
 if(readOnly)actions.append(go);else actions.append(destination,go,copy);
 root.append(readOnly?operationPreview:select,hint,form,actions,feedback);
 if(!readOnly)root.append(uriText);
 // "Equation from its elements" arrived in 1.3.0; every other operation works from 1.1.0.
 if((mapping?.steps||[]).some(step=>step.operation==='fromElements'))requirement.textContent=bi('Requer a AGLA Calculator 1.3.0 ou mais recente instalada.','Requires AGLA Calculator 1.3.0 or later installed.');
 if(readOnly)root.append(requirement);
 else root.append(el('p','warn',tr('Requer a versão com suporte ao protocolo AGLA URI v1. A versão web precisa estar atualizada separadamente.')));
 refreshLink();return root;
}
function resolutionSteps(q,panelId='calculator-panel'){
 const mapping=q.agla_mapping,steps=Array.isArray(mapping?.steps)?mapping.steps:[];
 const block=el('div','resolution-steps');
 if(mapping&&mappingNotes(mapping)&&!q.curated_resolution?.[UI_LANG]){
  block.append(el('h4','',bi('Orientação para resolução','Solution guidance')),renderContent(mappingNotes(mapping),'markdown'));
 }
 if(!steps.length)return block;
 block.append(el('h4','',bi('Etapas na AGLA Calculator','Steps in AGLA Calculator')));
 steps.forEach((step,i)=>{
  const operation=operations.find(o=>o[0]===step.mode&&o[1]===step.operation);
  if(!operation)console.warn('AGLA: unsupported step',q.id,step.mode,step.operation);
  const row=el('div','proposal-step');
  row.append(el('strong','',tr('Etapa ')+(i+1)+' · '+(operation?.[2]||step.mode+'/'+step.operation)));
  if(stepExplanation(step))row.append(renderContent(stepExplanation(step),'markdown'));
  else row.append(el('p','muted',bi('Executar a operação com os parâmetros abaixo. Confira sua relação com o enunciado e a explicação matemática.','Run the operation with the inputs below. Check their relationship to the question and mathematical explanation.')));
  const data=el('dl','metadata');
  for(const [name,value] of Object.entries(step.inputs||{}))data.append(el('dt','',name==='scene'?bi('Gráfico','Graph'):name),el('dd',matrixField(step.mode,step.operation,name)||name==='scene'?'matrix-input-preview':'',calculatorInputPreview(step.mode,name,normalizeField(step.mode,step.operation,name,value))));
  if(data.childElementCount)row.append(data);
  if(!operation){row.append(el('p','warn',bi('Esta etapa não pode ser enviada à calculadora por aqui.','This step cannot be sent to the calculator from here.')));block.append(row);return;}
  const open=el('button','outline',bi('Preparar esta etapa na calculadora','Prepare this step in the calculator'));open.type='button';
  open.onclick=()=>{const panel=document.getElementById(panelId);const button=panel?.querySelector('[data-agla-step="'+i+'"]');if(button){button.click();panel.scrollIntoView({behavior:'smooth',block:'start'});}};
  row.append(open);block.append(row);
 });
 return block;
}

// A solution route owns its prose, ordered operations and calculator controls.
function solutionRoute(q,index,title,markdown,primary=false){
 const panelId='calculator-panel-'+index;
 const block=el('article','solution-method');
 block.dataset.solutionMethod=String(index);
 const heading=el('h4','solution-method-title',bi('Solução ','Solution ')+(index+1)+(title?' — '+title:''));
 block.append(heading);
 const prose=el('div','solution-method-prose');
 if(markdown)prose.append(renderContent(markdown,'markdown'));
 block.append(prose);
 const steps=resolutionSteps(q,panelId);
 if(steps.childElementCount)block.append(steps);
 if(q.agla_mapping?.steps?.length||primary)block.append(calculatorPanel(q,panelId,true));
 return {block,prose};
}
function additionalSolutionRoutes(q){
 return (q.alternative_methods||[]).map((method,index)=>{
  const mapping=method.mapping||{coverage:'full',origin:'estacio_catalog',steps:method.steps|| (method.step?[method.step]:[])};
  const routeQuestion={...q,agla_mapping:mapping,curated_resolution:method.markdown,alternative_methods:[]};
  return solutionRoute(routeQuestion,index+1,method.title?.[UI_LANG]||'',method.markdown?.[UI_LANG]||'').block;
 });
}

// The reader never relies on the browser's remembered <details> state.
function mountReaderResolution(sectionNode,answer,calculator){
 const heading=el('h3','reader-resolution-heading');
 const toggle=el('button','reader-resolution-toggle',tr('Resolução'));
 toggle.type='button';
 toggle.setAttribute('aria-expanded','false');
 toggle.setAttribute('aria-controls','reader-resolution-content');
 const content=el('div','reader-resolution-content');
 content.id='reader-resolution-content';
 content.hidden=true;
 content.append(answer);
 if(calculator)content.append(calculator);
 heading.append(toggle);
 sectionNode.replaceChildren(heading,content);
 toggle.onclick=()=>{
  const expanded=content.hidden;
  content.hidden=!expanded;
  toggle.setAttribute('aria-expanded',String(expanded));
  if(expanded)typeset(content);
 };
 return content;
}

async function openQuestion(id,scroll=true,historyMode='replace'){
 const request=++detailRequest;selected=id;
 for(const item of getItemsElement().querySelectorAll('.item'))item.classList.toggle('selected',item.dataset.id===id);
 const q=await api('/api/question?'+new URLSearchParams({id,reading_language:UI_LANG}));if(request!==detailRequest)return;
 syncQuestionURL(id,historyMode);
 const root=getDetailElement();if(!root)return;disposeCommunity();if(mathReady)window.MathJax.typesetClear?.([root]);root.replaceChildren();showDetailModal(true);
 root.append(el('div','eyebrow',sourceNames[q.source_id]||q.source_id),el('h2','',questionTitle(q)),el('p','muted',(q.source_id==='estacio'?q.institution||'Estácio':q.source_title)||''),tags([...(q.topics||[]).map(label),appConfig.reader?null:statusNames[q.review_status],appConfig.reader?null:q.policy==='private'?tr('Coleção privada'):null]));
 if(!q.available_languages?.includes(UI_LANG)){
  const missing=el('div','empty');
  missing.append(el('div','empty-icon','∅'),el('h2','',bi('Questão ainda não traduzida','Question not translated yet')),el('p','',bi('Este enunciado ainda não está disponível em português. Selecione English para acessar a versão original, quando disponível.','This question is not yet available in English. Select Português to access the original version, when available.')));
  if(appConfig.editor&&q.review_status!=='deleted'&&typeof attachEditor==='function'&&q.statement){const edit=section(tr('Enunciado'));edit.append(missing);attachEditor(edit,q,'question');root.append(edit);}else root.append(missing);
  return;
 }
 const body=section(tr('Enunciado')), solution=section(tr('Resolução'));
 if(!appConfig.reader&&(q.curated_question_file||q.curated_resolution_file)){
  const files=el('details');files.append(el('summary','',bi('Arquivos de edição','Editable source files')));
  if(q.curated_question_file)files.append(el('p','',bi('Enunciado: ','Question: ')),el('code','',q.curated_question_file));
  if(q.curated_resolution_file)files.append(el('p','',bi('Resolução: ','Solution: ')),el('code','',q.curated_resolution_file));
  const path=(q.curated_resolution_file||q.curated_question_file).replace(/[^/]+$/,'');
  if(q.curated_resolution_file)files.append(el('p','',bi('Operações e URIs: ','Operations and URIs: ')),el('code','',path+'manifest.json'));
  if(q.curated_question_file)files.append(el('p','',bi('Índice de enunciados: ','Question index: ')),el('code','',q.curated_question_file.replace(/[^/]+$/,'')+'questions.json'));
  root.append(files);
 }
 const sourcePT=String(q.language||'').toLowerCase().startsWith('pt');
 const content=el('div'), answer=el('div');
 function showLanguage(lang){
  if(mathReady)window.MathJax.typesetClear?.([content,answer]);
  content.replaceChildren();answer.replaceChildren();
  const wantsTranslation=sourcePT?lang==='en':lang==='pt';
  const translated=wantsTranslation&&(sourcePT?q.statement_en:q.statement_pt);
  const translatedAnswer=wantsTranslation&&(sourcePT?q.solution_en:q.solution_pt);
  const translatedView=sourcePT?q.presentation_en:q.presentation_pt;
  const view=translated&&translatedView?translatedView:q.presentation;
  if(view?.choices?.length){
   if(view.text.trim())content.append(renderContent(view.text,q.format));
   content.append(renderChoices(view,q.format));
   if(translated&&!translatedView)content.append(el('p','warn',tr('Alternativas no original: estrutura da tradução não confirmada.')));
  }else content.append(renderContent(view?.text??(translated||q.statement),q.format));
  if(translated&&(!q.presentation?.choices?.length||translatedView))content.append(el('p','warn',tr('Tradução · ')+q.statement_translation_engine+tr(' · não revisada.')));
  else if(wantsTranslation&&!translated&&q.statement)content.append(el('p','notice',tr('Tradução ainda indisponível. Exibindo original em ')+(sourcePT?tr('português'):tr('inglês'))+'.'));
  if(q.statement){if(!appConfig.reader&&!wantsTranslation&&!view?.choices?.length)content.append(rawView(q.statement));}
  else content.append(el('p','notice',tr('Exercício dinâmico ou referência. Abra a fonte para consultar o material.')));
  const multiple=Array.isArray(q.alternative_methods)&&q.alternative_methods.length>0;
  const primary=multiple?solutionRoute(q,0,q.primary_method_title?.[UI_LANG]||bi('Método por etapas','Step-by-step method'),null,true):null;
  const solutionText=primary?primary.prose:answer;
  if(q.curated_resolution?.[UI_LANG]){
   const curated=el('div','curated-resolution');
   curated.append(renderContent(q.curated_resolution[UI_LANG],'markdown'));
   solutionText.append(curated);
   if(q.curated_steps_match===false)solutionText.append(el('p','warn',bi('O catálogo de operações mudou. As explicações das etapas antigas não foram associadas; confira a sequência atual.','The operation catalog changed. Old step explanations were not attached; verify the current sequence.')));
  }else{
  if(q.solution&&(!wantsTranslation||translatedAnswer)){
   const d=appConfig.reader?el('div'):el('details');if(!appConfig.reader)d.append(el('summary','',tr('Mostrar resposta / resolução')));d.append(renderContent(translatedAnswer||q.display_solution||q.solution,q.solution_format||q.format));if(!appConfig.reader&&!wantsTranslation)d.append(rawView(q.solution));
   solutionText.append(d,el('p','warn',translatedAnswer?tr('Tradução da solução original · ')+q.solution_translation_engine+tr(' · não revisada.'):tr('Extraída da fonte; não validada matematicamente.')));
  }else if(q.solution&&wantsTranslation)solutionText.append(el('p','notice',bi('Resolução ainda não traduzida.','Solution not translated yet.')));
  else if(!q.recovered_explanation&&!q.agla_mapping?.steps?.length)solutionText.append(el('p','muted',tr('Nenhuma resolução extraída.')));
  if(q.recovered_explanation&&UI_LANG==='pt'){
   const d=el('details');d.append(el('summary','',bi('Explicação matemática original','Original mathematical explanation')),renderContent(q.recovered_explanation,'markdown'));
   solutionText.append(d,el('p','muted',bi('Recuperada do QMD de origem.','Recovered from the original QMD (Portuguese).')));
  }
  if(q.recovered_explanation&&UI_LANG==='en')solutionText.append(el('p','notice','Mathematical explanation not translated yet.'));
  }
  if(primary){answer.append(primary.block,...additionalSolutionRoutes(q));}
  else{const steps=resolutionSteps(q);if(steps.childElementCount)answer.append(steps);}
  typeset(content);if(!appConfig.reader&&!document.body.classList.contains('reader-app'))typeset(answer);
 }
 body.append(content);
 if(appConfig.reader||document.body.classList.contains('reader-app')){
  mountReaderResolution(solution,answer,(q.alternative_methods||[]).length?null:calculatorPanel(q));
 }else solution.append(answer);
 root.append(body,solution);
 if(appConfig.editor&&q.review_status!=='deleted'&&typeof attachEditor==='function'&&q.statement){attachEditor(body,q,'question');attachEditor(solution,q,'resolution');}
 if(!appConfig.reader&&!document.body.classList.contains('reader-app')&&!(q.alternative_methods||[]).length)root.append(calculatorPanel(q));
 showLanguage(UI_LANG);
 const provenance=section(tr('Procedência'));const dl=el('dl','metadata');
 const meta=[[tr('Autor'),q.author],[tr('Instituição'),q.institution],[tr('Licença'),q.license],[tr('Arquivo'),q.source_path],[tr('Localizador'),q.source_locator],[tr('Linha'),q.line],[tr('Página'),q.page],[tr('Revisão'),q.revision],[tr('Formato'),q.format],[tr('Duplicatas'),q.duplicate_candidates],['ID',q.id]];
 for(const [k,v] of meta)if(v!==undefined&&v!==null){dl.append(el('dt','',k),el('dd','',String(v)));}
 provenance.append(dl);const links=el('div','actions');if(q.source_url)links.append(safeLink(q.source_url,tr('Abrir fonte original ↗')));if(q.license_url)links.append(safeLink(q.license_url,tr('Consultar licença ↗')));provenance.append(links);root.append(provenance);
 if(appConfig.public||appConfig.community_preview){root.append(communityPanel(q));}if(!appConfig.public&&!appConfig.reader){
 const review=section(tr('Curadoria local'));const controls=el('div','review-fields');const st=el('select');st.setAttribute('aria-label',tr('Status da curadoria'));for(const [k,v] of Object.entries(statusNames))option(st,k,v);st.value=q.review_status;const notes=el('textarea');notes.setAttribute('aria-label',tr('Anotações'));notes.placeholder=tr('Anotações sobre qualidade, tradução ou correções…');notes.value=q.notes||'';const save=el('button','primary',tr('Salvar revisão'));
 save.onclick=async()=>{save.disabled=true;try{await api('/api/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:q.id,status:st.value,notes:notes.value})});message(tr('Revisão salva no banco local.'));await Promise.all([loadStats(),loadList()]);}catch(e){reportError(e);}finally{save.disabled=false;}};

 controls.append(st,notes,save);
 const deleted=q.review_status==='deleted';
 const remove=el('button',deleted?'outline':'outline danger',deleted?bi('Restaurar questão','Restore question'):bi('Excluir questão','Delete question'));
 remove.type='button';
 if(deleted){save.hidden=true;notes.disabled=true;st.disabled=true;}
 remove.onclick=async()=>{
  if(!window.confirm(deleted?bi('Restaurar esta questão como pendente?','Restore this question as pending?'):bi('Excluir esta questão do acervo ativo? Ela poderá ser restaurada pelo filtro Excluídas.','Remove this question from the active collection? It can be restored using the Deleted filter.')))return;
  remove.disabled=save.disabled=true;
  try{
   await api('/api/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:q.id,status:deleted?'pending':'deleted',notes:notes.value})});
   if(selected===q.id){selected=null;++detailRequest;disposeCommunity();syncQuestionURL(null);}
   await Promise.all([loadStats(),loadList()]);
   message(deleted?bi('Questão restaurada como pendente.','Question restored as pending.'):bi('Questão excluída do acervo ativo.','Question removed from the active collection.'));
  }catch(e){reportError(e);}finally{remove.disabled=save.disabled=false;}
 };
 controls.append(remove);review.append(controls);root.append(review);}
 if(scroll&&matchMedia('(max-width:1050px)').matches)root.scrollIntoView({behavior:'smooth',block:'start'});
}
const filtersForm=$('filters');if(filtersForm)filtersForm.onsubmit=e=>{e.preventDefault();apply();};
const qInput=$('q');if(qInput){
 qInput.oninput=()=>{clearTimeout(timer);timer=setTimeout(apply,250);};
 qInput.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(timer);apply();}};
}
for(const k of [...filters.slice(1),'duplicate']){const c=$(k);if(c)c.onchange=apply;}
function turnPage(step){page+=step;loadList().then(()=>{if(document.body.classList.contains('reader-app'))getItemsElement().scrollIntoView({block:'start'});}).catch(reportError);}
const prevBtn=$('prev');if(prevBtn)prevBtn.onclick=()=>turnPage(-1);
const nextBtn=$('next');if(nextBtn)nextBtn.onclick=()=>turnPage(1);
function selectCollection(id){toggleSourceFilter(id);}
function closeDetail(){if(document.body.classList.contains('reader-app'))showDetailModal(false);}
// Setup modal event listeners for reader mode
if(document.body.classList.contains('reader-app')){
 const modal=$('detail-modal');
 const backdrop=modal?.querySelector('.detail-modal-backdrop');
 const closeBtn=modal?.querySelector('.detail-modal-close');
 if(backdrop)backdrop.addEventListener('click',closeDetail);
 if(closeBtn)closeBtn.addEventListener('click',closeDetail);
}
function reset(){for(const k of filters){const c=$(k);if(c)c.value='';}selectedSources=[];selectedTopics=[];updateSourceFilterState();updateTopicFilterState();const kindEl=$('kind');if(kindEl)kindEl.value='statement';const dupEl=$('duplicate');if(dupEl)dupEl.checked=false;apply();loadStats().catch(reportError);}
const resetBtn=$('reset'),allBtn=$('all'),reviewBtn=$('review'),dupBtn=$('duplicates');
if(resetBtn)resetBtn.onclick=reset;
if(allBtn)allBtn.onclick=reset;
if(reviewBtn)reviewBtn.onclick=()=>{const statusEl=$('status');if(statusEl)statusEl.value='reviewed';const kindEl=$('kind');if(kindEl)kindEl.value='';apply();};
if(dupBtn)dupBtn.onclick=()=>{const dupEl=$('duplicate');if(dupEl)dupEl.checked=true;apply();};
const themeBtn=$('theme');function updateThemeButton(){if(themeBtn)themeBtn.setAttribute('aria-pressed',String(document.body.classList.contains('dark')));}
if(themeBtn)themeBtn.onclick=()=>{document.body.classList.toggle('dark');localStorage.setItem('gaal-theme',document.body.classList.contains('dark')?'dark':'light');updateThemeButton();};
document.body.classList.toggle('dark',localStorage.getItem('gaal-theme')==='dark');updateThemeButton();
// Keep the active record and list context when changing the UI language.
function changeUiLanguage(language){
 if(language===UI_LANG)return;
 syncQuestionURL();
 const state={id:selected,page,filters:Object.fromEntries(filters.filter(k=>k!=='topic'&&k!=='source').map(k=>{const c=$(k);return [k,c?c.value:''];})),sources:selectedSources,topics:selectedTopics,duplicate:$('duplicate')?.checked||false,scrollY:window.scrollY,listScroll:getItemsElement().scrollTop};
 try{sessionStorage.setItem('gaal-language-restore',JSON.stringify(state));}catch{}
 localStorage.setItem('gaal-ui-language',language);
 location.reload();
}
for(const button of document.querySelectorAll('[data-language]')){
 button.setAttribute('aria-pressed',String(button.dataset.language===UI_LANG));
 button.onclick=()=>changeUiLanguage(button.dataset.language);
}
const clearTopicsBtn=$('clear-topics');if(clearTopicsBtn)clearTopicsBtn.onclick=()=>{selectedTopics=[];updateTopicFilterState();page=1;syncQuestionURL();loadList().catch(reportError);};
function takeLanguageRestore(){
 try{const raw=sessionStorage.getItem('gaal-language-restore');sessionStorage.removeItem('gaal-language-restore');return raw?JSON.parse(raw):null;}catch{return null;}
}
const languageRestore=takeLanguageRestore();
const configUrl=document.body.classList.contains('reader-app')?'/api/config?reader=1':'/api/config';
api(configUrl).then(config=>{appConfig=config;if(config.reader){document.body.classList.add('reader-app');const h1=document.querySelector('.top h1');if(h1)h1.textContent=bi('Consulta de questões','Question library');document.title=bi('GAAL · Questões','GAAL · Questions');}else if(config.editor){const h1=document.querySelector('.top h1');if(h1)h1.textContent=bi('Curadoria de questões','Question curation');}if(config.moderation&&!config.public){const b=el('button','nav',bi('✉  Contribuições','✉  Contributions'));b.onclick=showModeration;const dupBtn=$('duplicates');if(dupBtn)dupBtn.after(b);}if(config.public){const localEl=document.querySelector('.local');if(localEl)localEl.replaceChildren(el('span','dot'),document.createTextNode(tr('Acervo público')),el('small','',tr('Sugestões moderadas pela equipe')));}return loadStats(true);}).then(async()=>{
 const state=languageRestore||stateFromURL();
 restoreFilters(state);
 if(selectedSources.length)await loadStats();
 await loadList(state);
 if(languageRestore)requestAnimationFrame(()=>{getItemsElement().scrollTop=Number(state.listScroll)||0;window.scrollTo(0,Number(state.scrollY)||0);});
}).catch(reportError);
window.addEventListener('popstate',()=>{const state=stateFromURL();restoreFilters(state);loadList(state).catch(reportError);});
