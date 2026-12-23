'use strict';
document.body.classList.toggle('dark',localStorage.getItem('gaal-theme')==='dark');
document.title=UI_LANG==='en'?'About and licenses · GAAL':'Sobre e licenças · GAAL';
for(const b of document.querySelectorAll('[data-language]'))b.onclick=()=>{localStorage.setItem('gaal-ui-language',b.dataset.language);location.reload();};
