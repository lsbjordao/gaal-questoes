'use strict';
let activeCommunity=null,turnstileLoader=null;
const bi=(pt,en)=>UI_LANG==='en'?en:pt;
function disposeCommunity(){
 if(activeCommunity){activeCommunity.dispose();activeCommunity=null;}
}
function loadTurnstile(){
 if(window.turnstile)return Promise.resolve(window.turnstile);
 if(!turnstileLoader)turnstileLoader=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
  script.onload=()=>window.turnstile?resolve(window.turnstile):reject(new Error('captcha'));
  script.onerror=()=>{script.remove();turnstileLoader=null;reject(new Error('captcha'));};document.head.append(script);
 });
 return turnstileLoader;
}
function communityPanel(q){
 const preview=appConfig.community_preview===true&&!appConfig.public;
 const sectionNode=section(bi('Curadoria comunitária','Community curation'));
 const intro=el('p','notice',bi('Ajude a melhorar esta questão. Sua contribuição será revisada antes de qualquer mudança no acervo.','Help improve this question. Your contribution will be reviewed before any changes are made.'));
 const expand=el('details','community-details');expand.append(el('summary','',bi('Enviar uma sugestão','Submit a suggestion')));
 const form=el('form','community-form');let token=preview?'local-preview':'',widget=null,disposed=false,loading=false;
 const rows=[];
 const input=(type,max,placeholder='')=>{const n=el('input');n.type=type;n.maxLength=max;n.placeholder=placeholder;return n;};
 const field=(label,node)=>{const wrap=el('label','field-row');wrap.append(el('span','',label),node);return wrap;};
 const name=input('text',100),email=input('email',254);
 name.autocomplete='name';email.autocomplete='email';
 const category=el('select');for(const [value,pt,en] of [['statement','Enunciado','Question text'],['translation','Tradução','Translation'],['answer','Gabarito','Answer key'],['solution','Resolução','Solution'],['calculator','Etapas AGLA','AGLA steps'],['source','Fonte','Source'],['other','Outro','Other']])option(category,value,bi(pt,en));
 const kind=el('select');for(const [value,pt,en] of [['comment','Comentário','Comment'],['edit','Propor edição de texto','Propose a text edit'],['steps','Propor etapas de resolução','Propose solution steps']])option(kind,value,bi(pt,en));
 const msg=el('textarea');msg.required=true;msg.minLength=15;msg.maxLength=4000;msg.rows=4;
 const edit=el('div','proposal-editor'),editField=el('select'),editText=el('textarea');editText.maxLength=10000;editText.rows=7;
 const fields=[['statement','Enunciado original','Original question'],['statement_pt','Enunciado em português','Portuguese question'],['statement_en','Enunciado em inglês','English question'],['solution','Resolução original','Original solution'],['solution_pt','Resolução em português','Portuguese solution'],['solution_en','Resolução em inglês','English solution'],['answer','Gabarito','Answer key'],['source','Fonte','Source']];
 for(const [v,p,e] of fields)option(editField,v,bi(p,e));
 const fill=()=>{editText.value=typeof q[editField.value]==='string'?q[editField.value]:'';};
 editField.onchange=fill;fill();edit.append(field(bi('Campo a editar','Field to edit'),editField),field(bi('Texto proposto (Markdown/LaTeX)','Proposed text (Markdown/LaTeX)'),editText));
 const stepsBox=el('div','proposal-editor'),action=el('select');option(action,'append',bi('Adicionar etapas às existentes','Append steps to existing steps'));option(action,'replace',bi('Substituir etapas existentes','Replace existing steps'));
 const stepsList=el('div'),add=el('button','outline',bi('+ Adicionar etapa','+ Add step'));add.type='button';
 function addStep(initial){
  if(rows.length>=12)return;
  const row=el('div','proposal-step'),opSelect=el('select'),fieldsBox=el('div'),auto=el('input');auto.type='checkbox';auto.checked=initial?.autoRun!==false;
  option(opSelect,'',bi('Selecione uma operação','Select an operation'));operations.forEach((op,i)=>option(opSelect,String(i),op[2]));
  const entry={row,opSelect,auto,inputs:{}};
  const update=(prefill={})=>{fieldsBox.replaceChildren();entry.inputs={};if(opSelect.value==='')return;
   const op=operations[Number(opSelect.value)];for(const key of op[3]){const n=el('textarea');n.maxLength=256;n.rows=2;n.value=prefill[key]||'';n.required=true;entry.inputs[key]=n;fieldsBox.append(field(key,n));}
  };
  opSelect.onchange=()=>update();
  if(initial){const i=operations.findIndex(op=>op[0]===initial.mode&&op[1]===initial.operation);if(i>=0){opSelect.value=String(i);update(initial.inputs||{});}}
  const remove=el('button','outline',bi('Remover etapa','Remove step'));remove.type='button';remove.onclick=()=>{rows.splice(rows.indexOf(entry),1);row.remove();add.disabled=false;};
  row.append(field(bi('Operação','Operation'),opSelect),fieldsBox,field(bi('Executar ao abrir','Run on opening'),auto),remove);
  rows.push(entry);stepsList.append(row);add.disabled=rows.length>=12;
 }
 add.onclick=()=>addStep();
 const copyExisting=el('button','outline',bi('Carregar etapas atuais para editar','Load current steps for editing'));copyExisting.type='button';
 copyExisting.onclick=()=>{const current=q.agla_mapping?.steps||[];if(!current.length)return;rows.splice(0);stepsList.replaceChildren();action.value='replace';for(const step of current.slice(0,12))addStep(step);};
 copyExisting.disabled=!(q.agla_mapping?.steps?.length);
 stepsBox.append(field(bi('Alteração','Change'),action),copyExisting,stepsList,add);addStep();
 const updateKind=()=>{edit.hidden=kind.value!=='edit';stepsBox.hidden=kind.value!=='steps';editText.required=kind.value==='edit';for(const row of rows)for(const n of Object.values(row.inputs))n.required=kind.value==='steps';};
 kind.onchange=()=>{if(kind.value==='steps')category.value='calculator';updateKind();};updateKind();
 const privacy=el('details','privacy-note');privacy.append(el('summary','',bi('Privacidade e uso dos dados','Privacy and data use')),el('p','',bi('Nome e e-mail são opcionais e servem apenas ao contato sobre sua sugestão. Não são publicados. A contribuição e os dados de contato são armazenados para moderação, com acesso restrito. O CAPTCHA usa Cloudflare Turnstile; endereços de rede são enviados ao serviço de verificação e identificadores pseudonimizados são usados contra abuso. Você pode pedir acesso, correção ou exclusão pelo contato abaixo.','Name and email are optional and used only to contact you about your suggestion. They are not published. Submissions and contact details are stored for moderation with restricted access. CAPTCHA uses Cloudflare Turnstile; network addresses are sent to the verification service and pseudonymous identifiers are used to prevent abuse. You may request access, correction or deletion using the contact below.')),el('p','',appConfig.contact||''));if(preview){privacy.replaceChildren(el('summary','',bi('Prévia local','Local preview')),el('p','',bi('Os dados de teste são gravados apenas no banco de contribuições local.','Test submissions are stored only in the local feedback database.')));}
 const consent=el('input');consent.type='checkbox';consent.required=true;
 const consentLabel=el('label','check');consentLabel.append(consent,document.createTextNode(bi('Li o aviso de privacidade e autorizo o tratamento desta contribuição.','I have read the privacy notice and agree to the processing of this submission.')));
 const trap=input('text',100);trap.name='website';trap.tabIndex=-1;trap.autocomplete='off';const trapWrap=field('Website',trap);trapWrap.hidden=true;
 const captcha=el('div','captcha-container');if(preview){captcha.className='notice';captcha.textContent=bi('Prévia local: CAPTCHA desativado. Não exponha este servidor à internet.','Local preview: CAPTCHA disabled. Do not expose this server to the internet.');}const feedback=el('p','notice');feedback.setAttribute('role','status');
 const send=el('button','primary',bi('Enviar para revisão','Submit for review'));send.type='submit';send.disabled=!preview;
 const errors={invalid:bi('Confira os campos e os dados da proposta.','Check the fields and proposed inputs.'),captcha:bi('Verificação inválida ou expirada. Tente novamente.','Verification invalid or expired. Try again.'),rate_limit:bi('Limite de envios atingido. Tente mais tarde.','Submission limit reached. Try again later.'),captcha_unavailable:bi('Verificação temporariamente indisponível.','Verification temporarily unavailable.'),unavailable:bi('Serviço temporariamente indisponível.','Service temporarily unavailable.')};
 function resetCaptcha(){if(preview){token='local-preview';send.disabled=false;return;}token='';send.disabled=true;if(widget!==null)window.turnstile?.reset(widget);}
 expand.ontoggle=async()=>{if(preview||!expand.open||widget!==null||loading||disposed)return;loading=true;
  try{const service=await loadTurnstile();if(disposed||!captcha.isConnected)return;widget=service.render(captcha,{sitekey:appConfig.sitekey,action:'feedback',language:UI_LANG==='en'?'en':'pt-br',callback:t=>{token=t;send.disabled=false;},'expired-callback':()=>{token='';send.disabled=true;},'error-callback':()=>{token='';send.disabled=true;feedback.textContent=errors.captcha_unavailable;}});}
  catch{feedback.textContent=errors.captcha_unavailable;}finally{loading=false;}
 };
 form.onsubmit=async e=>{
  e.preventDefault();if(!token||!form.reportValidity())return;
  let proposal={};
  if(kind.value==='edit')proposal={kind:'edit',field:editField.value,text:editText.value};
  if(kind.value==='steps'){
   if(!rows.length||rows.some(r=>r.opSelect.value==='')){feedback.textContent=bi('Escolha ao menos uma operação válida.','Select at least one valid operation.');return;}
   proposal={kind:'steps',action:action.value,steps:rows.map(r=>{const op=operations[Number(r.opSelect.value)];return {mode:op[0],operation:op[1],inputs:Object.fromEntries(Object.entries(r.inputs).map(([key,n])=>[key,n.value.trim()])),autoRun:r.auto.checked};})};
  }
  send.disabled=true;
  try{const result=await api('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question_id:q.id,category:category.value,message:msg.value,name:name.value,email:email.value,language:UI_LANG,consent:consent.checked,captcha:token,website:trap.value,proposal})});
   feedback.textContent=bi('Sugestão recebida. Protocolo: ','Suggestion received. Reference: ')+result.id;
   msg.value='';editText.value='';consent.checked=false;kind.value='comment';updateKind();
  }catch(err){feedback.textContent=errors[err.message]||errors.unavailable;}finally{resetCaptcha();}
 };
 form.append(field(bi('Nome (opcional)','Name (optional)'),name),field(bi('E-mail (opcional)','Email (optional)'),email),field(bi('Categoria','Category'),category),field(bi('Tipo de contribuição','Contribution type'),kind),edit,stepsBox,field(bi('Justificativa / comentário','Rationale / comment'),msg),privacy,consentLabel,trapWrap,captcha,send,feedback);
 expand.append(form);sectionNode.append(intro,expand);
 activeCommunity={dispose:()=>{disposed=true;if(widget!==null)window.turnstile?.remove(widget);}};
 return sectionNode;
}

function showModeration(){
 disposeCommunity();++detailRequest;selected=null;
 const root=$('detail');if(mathReady)window.MathJax.typesetClear?.([root]);root.replaceChildren();
 const panel=section(bi('Fila de contribuições','Contribution queue'));
 const status=el('select');const statuses=[['pending','Pendentes','Pending'],['accepted','Aceitas','Accepted'],['rejected','Rejeitadas','Rejected'],['resolved','Resolvidas','Resolved']];
 for(const [v,p,e] of statuses)option(status,v,bi(p,e));
 const list=el('div'),feedback=el('p','notice');feedback.setAttribute('role','status');
 const refresh=el('button','outline',bi('Atualizar','Refresh'));refresh.onclick=load;
 let generation=0;
 async function load(){
  const seq=++generation;list.replaceChildren();feedback.textContent=bi('Carregando…','Loading…');
  try{
   const data=await api('/api/moderation?'+new URLSearchParams({status:status.value}));if(seq!==generation||!panel.isConnected)return;
   feedback.textContent=data.items.length+' '+bi('contribuições (até 100).','contributions (up to 100).');
   if(!data.items.length)list.append(el('p','muted',bi('Nenhuma contribuição nesta fila.','No contributions in this queue.')));
   for(const item of data.items){
    const row=el('div','proposal-step');
    row.append(el('strong','',item.question_id+' · '+item.category),el('p','muted',new Date(item.created_at*1000).toLocaleString()),el('p','',item.message));
    if(item.name||item.email)row.append(el('p','muted',[item.name,item.email].filter(Boolean).join(' · ')));
    const hash=el('details');hash.append(el('summary','',bi('Identificação da questão','Question identity')),el('code','',item.question_hash));row.append(hash);
    if(item.proposal?.kind){const pre=el('pre','raw',JSON.stringify(item.proposal,null,2));row.append(pre);}
    const open=el('button','outline',bi('Abrir questão','Open question'));open.onclick=()=>openQuestion(item.question_id).catch(reportError);
    const select=el('select');for(const [v,p,e] of statuses)option(select,v,bi(p,e));select.value=item.status;
    const note=el('textarea');note.maxLength=4000;note.placeholder=bi('Nota do moderador','Moderator note');note.value=item.moderator_note||'';
    const save=el('button','primary',bi('Salvar decisão','Save decision'));
    save.onclick=async()=>{save.disabled=true;try{await api('/api/moderation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item.id,status:select.value,note:note.value})});await load();}catch(e){feedback.textContent=bi('Não foi possível salvar.','Unable to save.');}finally{save.disabled=false;}};
    row.append(open,select,note,save,el('p','warn',bi('Aceitar registra a decisão; não altera automaticamente o acervo.','Accepting records the decision; it does not automatically change the collection.')));list.append(row);
   }
  }catch(e){feedback.textContent=bi('Não foi possível carregar a fila.','Unable to load the queue.');}
 }
 status.onchange=load;const actions=el('div','actions');actions.append(status,refresh);
 panel.append(actions,feedback,list);root.append(panel);load();
}
