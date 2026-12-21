const { createElement: h, useState, useEffect, useRef } = React;

const iconShapes = {
  book: [['path', {d:'M12 7c-2-2-5-2.5-9-2v14c4-.5 7 0 9 2 2-2 5-2.5 9-2V5c-4-.5-7 0-9 2Zm0 0v14'}]],
  user: [['circle',{cx:12,cy:8,r:4}],['path',{d:'M4 21v-2a8 8 0 0 1 16 0v2Z'}]],
  plus: [['circle',{cx:10,cy:8,r:4}],['path',{d:'M2 21v-2a8 8 0 0 1 13-6M19 14v7m-3.5-3.5h7'}]],
  cap: [['path',{d:'m2 9 10-5 10 5-10 5L2 9Zm4 3v5c3 3 9 3 12 0v-5m4-3v7'}]],
  clock: [['circle',{cx:12,cy:12,r:10}],['path',{d:'M12 6v6l4 3'}]],
  laptop: [['rect',{x:4,y:3,width:16,height:13,rx:1}],['path',{d:'M2 19h20l-1 2H3l-1-2Z'}]],
  shield: [['path',{d:'M12 2 3 5v6c0 5 3 9 9 11 6-2 9-6 9-11V5l-9-3Zm-4 10 3 3 5-6'}]],
  moon: [['path',{d:'M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z'}]],
  sun: [['circle',{cx:12,cy:12,r:4}],['path',{d:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19'}]]
};
function Icon({name}) {
  return h('svg', {viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true}, iconShapes[name].map(([tag,props],i)=>h(tag,{...props,key:i})));
}
function AccountButton({signup=false, className=''}) {
  return h('button', {className, type:'button', 'data-dialog':signup?'Sign Up':'Login', onClick:()=>{location.href='/auth.html'+(signup?'#signup':'#login');}}, h(Icon,{name:signup?'plus':'user'}), h('span',null,signup?'Sign Up':'Login'));
}
function Header({theme,onThemeChange}) {
  const label=theme==='dark'?'Switch to light mode':'Switch to dark mode';
  return h('header',null,
    h('a',{className:'brand',href:'#home'},h('span',{className:'book'},h(Icon,{name:'book'})),' ',h('strong',null,'Libra')),
    h('nav',null,['Home','About','Help','Contact'].map(name=>h('a',{key:name,href:'#'+name.toLowerCase()},name))),
    h('div',{className:'header-actions'},h('button',{className:'theme-toggle',type:'button','aria-label':label,title:label,onClick:onThemeChange},h(Icon,{name:theme==='dark'?'sun':'moon'})),h(AccountButton),h(AccountButton,{signup:true,className:'red'})));
}
const benefits=[['cap','All-in-One','Study Platform'],['clock','24/7','Access'],['laptop','Learn','Anytime, Anywhere'],['shield','Safe & Secure','Access']];
function Footer() {
  return h('footer',{id:'contact'},h('div',{className:'footer-inner'},
    h('div',null,h('h3',null,h(Icon,{name:'book'}),' Libra'),h('p',null,'A modern platform for learning,',h('br'), 'research and academic growth.')),
    h('div',null,h('h3',null,'Quick Links'),['Home','About','Help','Contact'].map(name=>h('a',{key:name,href:'#'+name.toLowerCase()},name))),
    h('div',null,h('h3',null,'Get in Touch'),h('a',{href:'mailto:support@digitallibrary.com'},'✉   support@digitallibrary.com'),h('a',{href:'tel:+911234567890'},'♧   +91 12345 67890'))));
}
function LandingPage() {
  const [theme,setTheme]=useState(()=>{try{return localStorage.getItem('library-theme')||'light'}catch{return 'light'}});
  useEffect(()=>{document.documentElement.dataset.theme=theme;try{localStorage.setItem('library-theme',theme)}catch{}},[theme]);
  return h(React.Fragment,null,h(Header,{theme,onThemeChange:()=>setTheme(value=>value==='dark'?'light':'dark')}),
    h('main',{id:'home'},h('section',{className:'hero'},h('div',{className:'hero-copy'},h('h1',null,h('strong',null,'Libra')),h('p',null,'A modern platform for learning, research',h('br'),'and academic growth.'),h('div',{className:'hero-actions'},h(AccountButton,{className:'red'}),h(AccountButton,{className:'peach',signup:true}))),h('div',{className:'hero-photo',role:'img','aria-label':'Students studying in a library'})),
      h('section',{className:'resources',id:'about'},h('h2',null,'Study Resources for Your College'),h('div',{className:'college-card'},h('div',{className:'college-copy'},h('h3',null,'Select Your College'),h('p',null,'Find study materials and paper patterns according to your college.')),h('div',{className:'coursebooks-label'},'Get Your Subject Coursebooks'))),
      h('section',{className:'benefits',id:'help'},benefits.map(([icon,title,description])=>h('div',{key:icon},h('span',null,h(Icon,{name:icon})),h('p',null,h('strong',null,title),h('br'),description))))),h(Footer));
}
function AuthHeader(){return h('header',{className:'auth-header'},h('a',{className:'auth-brand',href:'/','aria-label':'Libra home'},h(Icon,{name:'book'}),'Libra'),h('a',{className:'back-link',href:'/'},h('span',{'aria-hidden':true},'←'),' Back to home'));}
function AuthForm({signup,active,onSwitch,configured,onSignup,onLogin,onForgot}) {
  const ref=useRef(null);
  const [values,setValues]=useState({name:'',email:'',password:''});
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{if(ref.current) ref.current.inert=!active},[active]);
  const prefix=signup?'signup':'login';
  const fields=signup?[['name','Name','text','Enter your name','name'],['email','Email','email','Enter your email','email'],['password','Password','password','Create a password','new-password']]:[['email','Email','email','Enter your email','email'],['password','Password','password','Enter your password','current-password']];
  async function submit(event) {
    event.preventDefault();
    setMessage('');
    setBusy(true);
    try {
      if (signup) await onSignup(values);
      else await onLogin(values);
      if (signup) setMessage('If this email can be registered, a verification code has been sent.');
      else setValues(old=>({...old,password:''}));
    } catch (error) {
      setMessage(error.message || 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return h('section',{ref,className:'form-panel '+prefix+'-panel','aria-labelledby':prefix+'-title'},h('form',{id:prefix+'-form',onSubmit:submit},
    h('p',{className:'eyebrow'},signup?'START YOUR JOURNEY':'WELCOME BACK'),h('h1',{id:prefix+'-title'},signup?'Create account':'Sign in'),h('p',{className:'subtitle'},signup?'Join Libra to get started':'Sign in to your account'),
    fields.map(([key,label,type,placeholder,autoComplete])=>h(React.Fragment,{key},h('label',{htmlFor:prefix+'-'+key},label),h('input',{id:prefix+'-'+key,name:key,type,placeholder,autoComplete,required:true,maxLength:key==='password'?128:key==='email'?254:100,minLength:signup&&key==='password'?8:undefined,value:values[key],onChange:event=>setValues(old=>({...old,[key]:event.target.value}))}))),
    !signup&&h('button',{type:'button',className:'forgot-link',disabled:!configured,onClick:()=>onForgot(values.email)},'Forgot password?'),
    h('button',{className:'submit',type:'submit',disabled:!configured||busy},busy?'Please wait…':signup?'SIGN UP →':'SIGN IN →'),
    !signup&&h('div',{className:'google-auth'},h('a',{className:'google-button'+(configured?'':' disabled'),href:configured?'/api/auth/google/start':undefined,'aria-disabled':!configured,onClick:event=>{if(!configured)event.preventDefault()}},h('span',{'aria-hidden':true},'G'),' Continue with Google')),
    h('p',{className:'mobile-switch'},signup?'Already have an account? ':'New to Libra? ',h('button',{type:'button',onClick:()=>onSwitch(!signup)},signup?'Sign in':'Sign up')),
    message&&h('p',{className:'form-message',role:'alert'},message),
    !configured&&h('p',{className:'google-status'},'Sign-in is unavailable until Supabase is configured.')));
}
function WelcomePanel({onSwitch}) {
  return h('aside',{className:'welcome-panel'},
    h('div',{className:'welcome-copy welcome-signup'},h('span',{className:'welcome-mark','aria-hidden':true},'✦'),h('h2',null,'Hello, Friend!'),h('p',null,'Start your learning journey with Libra. Create an account to get started.'),h('button',{type:'button',onClick:()=>onSwitch(true)},'SIGN UP ',h('span',{'aria-hidden':true},'→'))),
    h('div',{className:'welcome-copy welcome-login'},h('span',{className:'welcome-mark','aria-hidden':true},'✦'),h('h2',null,'Welcome Back!'),h('p',null,'Already have an account? Sign in and continue your journey with Libra.'),h('button',{type:'button',onClick:()=>onSwitch(false)},'SIGN IN ',h('span',{'aria-hidden':true},'→'))));
}
async function postAuth(path,body) {
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  let data;
  try { data=await response.json(); } catch { throw new Error('The sign-in service returned an invalid response.'); }
  if(!response.ok) throw new Error(data.error||'Please try again.');
  return data;
}
function OtpDialog({email,onClose,onVerified,google=false}) {
  const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  async function submit(event) {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try {
      const data=await postAuth(google?'/api/auth/google/verify':'/api/auth/signup/verify',{email,code});
      onVerified(data.profile,data.recovery);
    } catch(error) { setError(error.message||'Unable to verify this code.'); }
    finally { setBusy(false); }
  }
  async function resend() {
    setError(''); setNotice(''); setBusy(true);
    try { await postAuth(google?'/api/auth/google/resend':'/api/auth/signup/resend',{email}); setNotice('If this account is awaiting verification, a new code has been sent.'); }
    catch(error) { setError(error.message||'Could not resend the code.'); }
    finally { setBusy(false); }
  }
  return h('div',{className:'otp-overlay'},h('div',{className:'otp-dialog',role:'dialog','aria-modal':true,'aria-labelledby':'otp-title'},
    h('button',{type:'button',className:'otp-close','aria-label':'Close',onClick:onClose},'×'),h('h2',{id:'otp-title'},'Verify your email'),
    h('p',null,'Enter the verification code Supabase sent to ',h('strong',null,email),'.'),
    h('form',{onSubmit:submit},h('label',{htmlFor:'otp-code'},'Email verification code'),h('input',{id:'otp-code',type:'text',value:code,required:true,inputMode:'numeric',pattern:'[0-9]{6,10}',autoComplete:'one-time-code',onChange:e=>setCode(e.target.value)}),
      error&&h('p',{className:'otp-error',role:'alert'},error),notice&&h('p',{className:'otp-notice',role:'status'},notice),h('button',{className:'submit',type:'submit',disabled:busy},busy?'Please wait…':'Verify email'),
      h('button',{className:'otp-change',type:'button',disabled:busy,onClick:resend},'Resend code'))));
}
function ForgotDialog({email,onClose}) {
  const [value,setValue]=useState(email||''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[sent,setSent]=useState(false);
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true);
    try { await postAuth('/api/auth/password/forgot',{email:value}); setSent(true); }
    catch(error) { setError(error.message||'Could not send a reset link.'); }
    finally { setBusy(false); }
  }
  return h('div',{className:'otp-overlay'},h('div',{className:'otp-dialog',role:'dialog','aria-modal':true,'aria-labelledby':'forgot-title'},
    h('button',{type:'button',className:'otp-close','aria-label':'Close',onClick:onClose},'×'),
    h('h2',{id:'forgot-title'},'Reset your password'),
    h('p',null,sent?'If an account exists for this address, a password reset link has been sent.':'Enter your email and we will send a password reset link.'),
    !sent&&h('form',{onSubmit:submit},h('label',{htmlFor:'forgot-email'},'Email'),h('input',{id:'forgot-email',type:'email',autoComplete:'email',required:true,value,onChange:event=>setValue(event.target.value)}),
      error&&h('p',{className:'otp-error',role:'alert'},error),h('button',{className:'submit',type:'submit',disabled:busy},busy?'Please wait…':'Send reset link'))));
}
function PasswordDialog({onClose,onUpdated}) {
  const [password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true);
    try { await postAuth('/api/auth/password/update',{password}); onUpdated(); }
    catch(error) { setError(error.message||'Could not update your password.'); }
    finally { setBusy(false); }
  }
  return h('div',{className:'otp-overlay'},h('div',{className:'otp-dialog',role:'dialog','aria-modal':true,'aria-labelledby':'password-title'},
    h('button',{type:'button',className:'otp-close','aria-label':'Close',onClick:onClose},'×'),
    h('h2',{id:'password-title'},'Choose a new password'),
    h('p',null,'Use at least 8 characters.'),
    h('form',{onSubmit:submit},h('label',{htmlFor:'new-password'},'New password'),h('input',{id:'new-password',type:'password',autoComplete:'new-password',minLength:8,maxLength:128,required:true,value:password,onChange:event=>setPassword(event.target.value)}),
      error&&h('p',{className:'otp-error',role:'alert'},error),h('button',{className:'submit',type:'submit',disabled:busy},busy?'Please wait…':'Update password'))));
}
function AuthPage() {
  const [signup,setSignup]=useState(()=>location.hash==='#signup');
  const [status,setStatus]=useState({configured:false,authenticated:false,profile:null});
  const [dialog,setDialog]=useState('');
  const [pendingEmail,setPendingEmail]=useState('');
  const [notice,setNotice]=useState('');
  const [recoveryReady,setRecoveryReady]=useState(false);
  useEffect(()=>{
    let live=true;
    async function initialize() {
      const params=new URLSearchParams(location.search);
      const code=params.get('code');
      try {
        if(params.get('oauth')==='callback') {
          history.replaceState(null,'','/auth.html');
          if(!code) throw new Error(params.get('error_description')||'Google sign-in was not completed.');
          const result=await postAuth('/api/auth/google/callback',{code});
          if(live) {
            if(result.verificationRequired) { setPendingEmail(result.email); setDialog('google-otp'); }
            else { setStatus(old=>({...old,authenticated:true,profile:result.profile})); setNotice('Signed in with Google.'); }
          }
        } else if(params.get('recovery')==='1') {
          history.replaceState(null,'','/auth.html');
          if(!code) throw new Error('This password reset link is invalid or expired. Request a new one.');
          const result=await postAuth('/api/auth/password/recovery',{code});
          if(live) {
            if(result.verificationRequired) { setPendingEmail(result.email); setDialog('google-otp'); }
            else { setRecoveryReady(true); setDialog('password'); }
          }
        }
      } catch(error) {
        if(live) setNotice(error.message||'Authentication could not be completed.');
      }
      try {
        const response=await fetch('/api/auth/status');
        const data=await response.json();
        if(!response.ok) throw new Error(data.error||'Could not check sign-in status.');
        if(live) setStatus(data);
      } catch(error) {
        if(live) setNotice(error.message||'Could not check sign-in status.');
      }
    }
    initialize();
    return()=>{live=false};
  },[]);
  useEffect(()=>{const handle=()=>setSignup(location.hash==='#signup');window.addEventListener('hashchange',handle);return()=>window.removeEventListener('hashchange',handle)},[]);
  useEffect(()=>{document.title=(signup?'Sign up':'Sign in')+' | Libra'},[signup]);
  const change=next=>{history.replaceState(null,'',next?'#signup':'#login');setSignup(next)};
  async function startSignup(values) {
    await postAuth('/api/auth/signup',values);
    setPendingEmail(values.email.trim());
    setDialog('otp');
  }
  async function login(values) {
    const result=await postAuth('/api/auth/password/login',values);
    if(result.verificationRequired) { setPendingEmail(result.email); setDialog('google-otp'); return; }
    setStatus(old=>({...old,authenticated:true,profile:result.profile}));
    setNotice('Signed in successfully.');
  }
  function forgot(email) { setPendingEmail(email||''); setDialog('forgot'); }
  async function signOut() {
    try {
      await postAuth('/api/auth/logout',{});
      setStatus(old=>({...old,authenticated:false,profile:null}));
      setNotice('You have signed out.');
    } catch(error) { setNotice(error.message||'Could not sign out.'); }
  }
  const formProps={onSwitch:change,configured:status.configured,onSignup:startSignup,onLogin:login,onForgot:forgot};
  return h(React.Fragment,null,h(AuthHeader),h('main',{id:'auth-box',className:'auth-box'+(signup?' show-signup':'')},h(AuthForm,{...formProps,signup:false,active:!signup}),h(AuthForm,{...formProps,signup:true,active:signup}),h(WelcomePanel,{onSwitch:change})),
    notice&&h('div',{className:'auth-notice',role:'status'},notice),
    status.authenticated&&h('div',{className:'session-status',role:'status'},'Signed in as '+(status.profile?.name||status.profile?.email||'user'),h('button',{type:'button',onClick:signOut},'Sign out')),
    (dialog==='otp'||dialog==='google-otp')&&h(OtpDialog,{google:dialog==='google-otp',email:pendingEmail,onClose:()=>setDialog(''),onVerified:(profile,recovery)=>{setStatus(old=>({...old,authenticated:true,profile}));if(recovery){setRecoveryReady(true);setDialog('password');}else{setDialog('');setNotice('Email verified. You are signed in.');}}}),
    dialog==='forgot'&&h(ForgotDialog,{email:pendingEmail,onClose:()=>setDialog('')}),
    dialog==='password'&&recoveryReady&&h(PasswordDialog,{onClose:()=>{setDialog('');setRecoveryReady(false)},onUpdated:()=>{setDialog('');setRecoveryReady(false);setStatus(old=>({...old,authenticated:true}));setNotice('Password updated successfully.')}}));
}
ReactDOM.createRoot(document.getElementById('root')).render(h(location.pathname==='/auth.html'?AuthPage:LandingPage));
