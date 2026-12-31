// Run locally after 0013. Private keys never enter the browser bundle or local files.
import {generateKeyPairSync,randomBytes} from "node:crypto";
import {readFile} from "node:fs/promises";
process.loadEnvFile(".env.local");
const origin=new URL(process.env.VITE_SUPABASE_URL).origin;
const ref=origin.match(/^https:\/\/([a-z0-9]{20})\.supabase\.co$/)?.[1];
const token=process.env.SUPABASE_ACCESS_TOKEN;
if(!ref||!token)throw Error("Missing Supabase configuration");
async function api(path,body){
  const form=body instanceof FormData;
  const res=await fetch("https://api.supabase.com/v1/projects/"+ref+path,{method:"POST",headers:{Authorization:"Bearer "+token,...(form?{}:{"Content-Type":"application/json"})},body:form?body:JSON.stringify(body),redirect:"error"});
  if(!res.ok)throw Error(path+" "+res.status);
  const text=await res.text();
  return text?JSON.parse(text):null;
}
const name="snapgram-notify";
const url=origin+"/functions/v1/"+name;
const form=new FormData();
form.append("metadata",JSON.stringify({name,entrypoint_path:"index.ts",verify_jwt:false}));
form.append("file",new Blob([await readFile("supabase/functions/"+name+"/index.ts")],{type:"application/typescript"}),"index.ts");
await api("/functions/deploy?slug="+name,form);
console.log("Function deployed");
const [current]=await api("/database/query",{query:"select token,public_key from private.push_settings where singleton"});
let hook=current?.token;
if(!current){
  hook=randomBytes(32).toString("hex");
  const {x,y,d}=generateKeyPairSync("ec",{namedCurve:"prime256v1"}).privateKey.export({format:"jwk"});
  const key=Buffer.concat([Buffer.from([4]),Buffer.from(x,"base64url"),Buffer.from(y,"base64url")]).toString("base64url");
  await api("/secrets",[{name:"SNAPGRAM_HOOK",value:hook},{name:"SNAPGRAM_VAPID_PUBLIC",value:key},{name:"SNAPGRAM_VAPID_PRIVATE",value:d}]);
  await api("/database/query",{query:`insert into private.push_settings(handler,token,public_key) values('${url}','${hook}','${key}')`});
}
for(let i=0;i<6;i++){
  const res=await fetch(url,{method:"POST",headers:{"x-snapgram-hook":hook,"Content-Type":"application/json"},body:JSON.stringify({kind:"check"}),redirect:"error"});
  if(res.ok && (await res.json()).ready){ console.log("Push handler ready");process.exit(0); }
  console.log("Waiting for deployment",res.status);
  await new Promise(resolve=>setTimeout(resolve,3500));
}
throw Error("Check edge deployment");
