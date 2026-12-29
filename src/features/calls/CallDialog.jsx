import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import { Avatar, IconButton, useApp } from "../../ui";
import { validUsername } from "../contacts/contacts";
import "./calls.css";

function Media({stream, local = false, audioOnly = false}) {
  const ref = useRef(null);
  const [blocked,setBlocked] = useState(false);
  const {t} = useApp();
  useEffect(() => {
    const el = ref.current;
    el.srcObject = stream;
    el.play().catch(() => { if (!local && el.srcObject) setBlocked(true); });
    return () => { el.srcObject = null; };
  },[stream,local]);
  return <>
    {audioOnly ? <audio ref={ref} className="peer-view" autoPlay onPlaying={()=>setBlocked(false)} /> :
      <video ref={ref} className={local ? "self-view" : "peer-view"}
        autoPlay playsInline muted={local} onPlaying={()=>setBlocked(false)} />}
    {blocked && <button className="secondary play-call" onClick={()=>ref.current.play().catch(()=>{})}>
      {t("Play call audio","कॉल की आवाज़ सुनें")}
    </button>}
  </>;
}

function Duration({start}) {
  const [now,setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(()=>setNow(Date.now()),1000);
    return () => clearInterval(timer);
  },[]);
  const seconds = Math.max(0,Math.floor((now-start)/1000));
  return <span className="call-time">{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</span>;
}

export default function CallDialog({calls}) {
  const {t} = useApp();
  const dialog = useRef(null);
  const {phase,reason,name,username,local,remote,video,started} = calls.state;
  const incoming = phase === "incoming";
  const finished = phase === "finished";
  const muted = local && !local.getAudioTracks()[0]?.enabled;
  const camera = local?.getVideoTracks()[0]?.enabled;
  useEffect(()=>{
    const el = dialog.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  useEffect(()=>{
    if (!incoming) return;
    const title = document.title;
    document.title = t("Incoming call","कॉल आ रही है") + " · " + name;
    return ()=>{document.title = title;};
  },[incoming,name]);
  const messages = {
    incoming:video ? t("Incoming video call","वीडियो कॉल आ रही है") : t("Incoming voice call","वॉइस कॉल आ रही है"),
    permission:video ? t("Allow microphone and camera access","माइक और कैमरे की अनुमति दें") : t("Allow microphone access","माइक की अनुमति दें"),
    calling:t("Calling…","कॉल कर रहे हैं…"),
    connecting:t("Connecting…","कनेक्ट हो रहा है…"),
    connected:video ? t("Video call","वीडियो कॉल") : t("Voice call","वॉइस कॉल"),
    reconnecting:t("Reconnecting…","फिर से कनेक्ट हो रहा है…"),
    busy:t("Already on another call","दूसरी कॉल पर हैं"),
    decline:t("Call declined","कॉल अस्वीकार की गई"),
    ended:t("Call ended","कॉल समाप्त हुई"),
    timeout:t("No answer","जवाब नहीं मिला"),
    slow:t("Please wait a few seconds before calling again.","दोबारा कॉल करने से पहले कुछ सेकंड रुकें।"),
    denied:t("Allow microphone or camera access in site settings and try again.","साइट की सेटिंग में माइक या कैमरे की अनुमति देकर फिर कोशिश करें।"),
    device:t("Check your microphone and camera, then try again.","माइक और कैमरा जाँचकर फिर कोशिश करें।"),
    offline:t("Call service is connecting. Try again shortly.","कॉल सेवा से कनेक्ट हो रहे हैं। थोड़ी देर बाद फिर कोशिश करें।"),
    unsupported:t("Calls need HTTPS and a browser with WebRTC.","कॉल के लिए HTTPS और WebRTC वाला ब्राउज़र चाहिए।"),
    lost:t("Call connection failed. Check your network or try another connection.","कॉल कनेक्ट नहीं हुई। नेटवर्क जाँचें या दूसरा नेटवर्क आज़माएँ।"),
  };
  return (
    <dialog ref={dialog} className="call" aria-labelledby="call-name" aria-describedby="call-status"
      onCancel={e=>{e.preventDefault();calls.end();}}>
      <div className="call-body">
        <div className="call-heading">
          <h2 id="call-name">{name}</h2>
          {validUsername(username) && <span>@{username}</span>}
          <p id="call-status" role="status">{messages[reason || phase]}</p>
          {started && <Duration start={started} />}
        </div>
        {!finished && <div className="call-stage">
          {(!video || !started) && <Avatar name={name}/>}
          {remote && <Media stream={remote} audioOnly={!video} />}
          {camera && <Media stream={local} local />}
        </div>}
        <div className="call-actions">
          {finished ? <button className="primary" onClick={calls.end}>{t("Close","बंद करें")}</button> : <>
            {local && <IconButton icon={muted ? MicOff : Mic}
              label={muted ? t("Unmute","माइक चालू करें") : t("Mute","माइक बंद करें")}
              onClick={()=>calls.toggle("audio")} />}
            {local && video && <IconButton icon={camera ? Video : VideoOff}
              label={camera ? t("Turn camera off","कैमरा बंद करें") : t("Turn camera on","कैमरा चालू करें")}
              onClick={()=>calls.toggle("video")} />}
            <button className="call-stop" onClick={calls.end}><PhoneOff size={22}/>{incoming ? t("Decline","अस्वीकार करें") : t("End call","कॉल काटें")}</button>
            {incoming && <button className="call-answer" onClick={calls.accept}>
              {video ? <Video size={22}/> : <Phone size={22}/>}{t("Accept","स्वीकार करें")}
            </button>}
          </>}
        </div>
      </div>
    </dialog>
  );
}
