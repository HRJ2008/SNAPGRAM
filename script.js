const dialog=document.getElementById('account');
document.querySelectorAll('[data-dialog]').forEach(button=>button.addEventListener('click',()=>{window.location.href='/auth.html'+(button.dataset.dialog==='Sign Up'?'#signup':'#login')}));
dialog.querySelector('.close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});

const paths={book:'<path d="M12 7c-2-2-5-2.5-9-2v14c4-.5 7 0 9 2 2-2 5-2.5 9-2V5c-4-.5-7 0-9 2Zm0 0v14"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2Z"/>',plus:'<circle cx="10" cy="8" r="4"/><path d="M2 21v-2a8 8 0 0 1 13-6M19 14v7m-3.5-3.5h7"/>',play:'<rect x="2" y="4" width="20" height="16" rx="4"/><path d="m10 8 6 4-6 4Z"/>',notes:'<path d="M14 2H5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M14 2l5 5h-5V2ZM7 9h5M7 13h5M7 17h4m3 1 6-6 2 2-6 6-3 1Z"/>',paper:'<rect x="4" y="4" width="16" height="18" rx="2"/><path d="M9 4V2h6v2M8 10l1 1 2-2m2 1h4M8 16l1 1 2-2m2 1h4"/>',stack:'<path d="m12 2 10 5-10 5L2 7l10-5Zm-10 9 10 5 10-5M2 15l10 5 10-5"/>',cap:'<path d="m2 9 10-5 10 5-10 5L2 9Zm4 3v5c3 3 9 3 12 0v-5m4-3v7"/>',clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 3"/>',laptop:'<rect x="4" y="3" width="16" height="13" rx="1"/><path d="M2 19h20l-1 2H3l-1-2Z"/>',shield:'<path d="M12 2 3 5v6c0 5 3 9 9 11 6-2 9-6 9-11V5l-9-3Zm-4 10 3 3 5-6"/>',moon:'<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>'};
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
document.querySelector('.book').innerHTML=icon('book');
document.querySelectorAll('.card .icon').forEach((el,i)=>el.innerHTML=icon(['play','notes','paper','stack'][i]));
document.querySelectorAll('.benefits>div>span').forEach((el,i)=>el.innerHTML=icon(['cap','clock','laptop','shield'][i]));
document.querySelectorAll('[data-dialog]').forEach(button=>{const sign=button.dataset.dialog==='Sign Up';button.innerHTML=icon(sign?'plus':'user')+`<span>${sign?'Sign Up':'Login'}</span>`});
document.querySelector('.footer-inner h3').innerHTML=icon('book')+' Libra';
const theme=document.createElement('button');theme.className='theme-toggle';theme.type='button';document.querySelector('.header-actions').prepend(theme);
function updateTheme(){const dark=document.documentElement.dataset.theme==='dark';theme.innerHTML=icon(dark?'sun':'moon');theme.setAttribute('aria-label',dark?'Switch to light mode':'Switch to dark mode');theme.title=theme.getAttribute('aria-label')}
theme.addEventListener('click',()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=next;try{localStorage.setItem('library-theme',next)}catch(e){}updateTheme()});updateTheme();
