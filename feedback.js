'use strict';
// "Report or suggest" dialog. The page has no server: the text goes to a GitHub issue that the person reviews and submits there.
window.gaalFeedbackButton=q=>{
 const ISSUES='https://github.com/lsbjordao/gaal-questoes/issues/new';
 const KINDS=[['error','Erro na questão','Error in the question'],['suggestion','Sugestão','Suggestion'],['criticism','Reclamação ou crítica','Complaint or criticism'],['removal','Pedido de remoção ou de crédito','Removal or credit request']];
 const PARTS=[['question','Enunciado','Question text'],['choices','Alternativas ou gabarito','Choices or answer key'],['solution','Resolução','Solution'],['calculator','Calculadora','Calculator'],['translation','Tradução','Translation'],['general','Geral','General']];
 const field=(label,node)=>{const w=el('label','feedback-field');w.append(el('span','',label),node);return w;};
 const select=list=>{const s=el('select');for(const [v,pt,en] of list)option(s,v,bi(pt,en));return s;};
 const text=(list,v)=>{const [,pt,en]=list.find(x=>x[0]===v);return bi(pt,en);};
 const open=()=>{
  const dialog=el('dialog','feedback-dialog'),form=el('form'),title=el('h2','',bi('Comentar esta questão','Comment on this question'));
  title.id='feedback-title';dialog.setAttribute('aria-labelledby',title.id);
  const kind=select(KINDS),part=select(PARTS),msg=el('textarea');msg.required=true;msg.maxLength=1500;msg.rows=6;
  msg.placeholder=bi('Conte o que está errado ou o que poderia melhorar.','Tell us what is wrong or what could be better.');
  const status=el('p','feedback-status');status.setAttribute('role','status');
  const send=el('button','primary',bi('Continuar no GitHub','Continue on GitHub')),cancel=el('button','outline',bi('Cancelar','Cancel'));
  send.type='submit';cancel.type='button';cancel.onclick=()=>dialog.close();
  const actions=el('div','feedback-actions');actions.append(cancel,send);
  form.append(title,el('p','muted',(sourceNames[q.source_id]||q.source_id)+' · '+questionTitle(q)),field(bi('Tipo','Type'),kind),field(bi('Parte da questão','Part of the question'),part),field(bi('Mensagem','Message'),msg),
   el('p','feedback-note',bi('O GitHub abre em outra aba com o texto pronto, e você confirma o envio lá. É preciso ter uma conta gratuita. A mensagem fica pública, com seu nome de usuário: não inclua dados pessoais.','GitHub opens in another tab with the text ready, and you confirm there. A free account is required. The message is public and shows your username: do not include personal data.')),status,actions);
  form.onsubmit=e=>{
   e.preventDefault();
   const body=msg.value.trim();if(!body){msg.value='';msg.reportValidity();return;}
   const link=new URL('?'+new URLSearchParams({q:q.id}),location.href).href;
   const url=ISSUES+'?'+new URLSearchParams({title:text(KINDS,kind.value)+' · '+q.id.slice(0,q.id.indexOf(':')+8),
    body:body+'\n\n---\n'+bi('Questão','Question')+': '+link+'\nID: `'+q.id+'`\n'+bi('Parte','Part')+': '+text(PARTS,part.value)});
   if(url.length>7500){status.textContent=bi('O texto ficou longo demais para o envio. Encurte um pouco.','The text is too long to send. Please shorten it.');return;}
   window.open(url,'_blank','noopener');
   status.textContent=bi('Confirme o envio na aba do GitHub. Se ela não abriu, permita pop-ups e tente de novo.','Confirm on the GitHub tab. If it did not open, allow pop-ups and try again.');
  };
  dialog.onclick=e=>{if(e.target===dialog&&!msg.value)dialog.close();};
  dialog.onclose=()=>dialog.remove();
  dialog.append(form);document.body.append(dialog);dialog.showModal();kind.focus();
 };
 const button=el('button','outline feedback-open',bi('Comentar ou apontar erro','Comment or report an error'));button.type='button';button.onclick=open;
 return button;
};
