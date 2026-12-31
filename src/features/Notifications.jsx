import {useState,useEffect} from "react";
import {Bell,Eye} from "lucide-react";
import {db,query} from "../lib/supabase";
import {useApp,read,save} from "../ui";
import {availability} from "./messages/useSignals";

const supported=()=> "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const subscription=async()=> (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();

export async function disablePush(user){
  if(read("pushUser",null)!==user)return;
  const device=await subscription().catch(()=>null);
  if(device){
    await query(db.rpc("register_push",{device:device.toJSON(),enabled:false})).catch(()=>{});
    await device.unsubscribe().catch(()=>{});
  }
  save("pushUser",null);
}

export default function Notifications(){
  const {user,t}=useApp();
  const [visible,setVisible]=useState(null);
  const [enabled,setEnabled]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    if(!db)return;
    availability(true).then(row=>setVisible(row.visible)).catch(()=>setError(t("Unable to load settings.","सेटिंग्स लोड नहीं हुईं।")));
    if(supported()&&read("pushUser",null)===user.id)subscription().then(sub=>setEnabled(!!sub)).catch(()=>{});
  },[user.id]);
  async function toggle(kind){
    setError("");setBusy(true);
    try{
      if(kind==="status"){
        const row=await availability(true,!visible);setVisible(row.visible);
      }else if(enabled){
        await disablePush(user.id);setEnabled(false);
      }else{
        if(await Notification.requestPermission()!=="granted")throw Error();
        const key=await query(db.rpc("push_key"));
        const registration=await navigator.serviceWorker.ready;
        const device=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
        await query(db.rpc("register_push",{device:device.toJSON(),enabled:true}));
        save("pushUser",user.id);setEnabled(true);
      }
    }catch{setError(t("Check browser permissions and your connection, then try again.","ब्राउज़र की अनुमति और कनेक्शन जाँचें।"));}
    finally{setBusy(false);}
  }
  return <>
    <button className="row" role="switch" disabled={busy||visible===null} aria-checked={!!visible} onClick={()=>toggle("status")}>
      <Eye/>{t("Online and last seen","ऑनलाइन और लास्ट सीन")}<span className="switch"/>
    </button>
    <p>{t("Show your activity to direct chat contacts.","सीधी चैट के संपर्कों को अपनी गतिविधि दिखाएँ।")}</p>
    <button className="row" role="switch" disabled={busy||!supported()} aria-checked={enabled} onClick={()=>toggle("push")}>
      <Bell/>{t("Message and call alerts","मैसेज और कॉल अलर्ट")}<span className="switch"/>
    </button>
    <p>{supported()?t("Receive alerts on this browser, including when the tab is closed. Message content stays hidden.","टैब बंद होने पर भी इस ब्राउज़र में अलर्ट पाएँ। मैसेज का टेक्स्ट छिपा रहेगा।"):t("Open Snapgram in a browser that supports Web Push.","Web Push वाले ब्राउज़र में Snapgram खोलें।")}</p>
    {error&&<p role="alert">{error}</p>}
  </>;
}
