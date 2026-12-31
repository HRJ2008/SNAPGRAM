import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  Search,
  Video,
} from "lucide-react";
import { Avatar, IconButton, useApp } from "../../ui";
import { db,query } from "../../lib/supabase";

export default function CallsPane({
  calls,
  chats,
  back,
  more,
  paging,
  loadMore,
}) {
  const { t, settings,user } = useApp();
  const [filter, setFilter] = useState("");
  const term = filter.trim().replace(/^@/, "").toLowerCase();
  const matches = (name, username) =>
    [name, username].some((value) => value?.toLowerCase().includes(term));
  const contacts = chats.filter(
    ({ peer, group_name, blocked }) =>
      !group_name && !blocked && matches(peer.display_name, peer.snapgram_id),
  );
  const [saved,setSaved]=useState([]);
  const [moreHistory,setMoreHistory]=useState(false);
  const [loading,setLoading]=useState(false);
  const [failed,setFailed]=useState(false);
  async function loadHistory(before) {
    if(!db)return;
    setLoading(true);
    try{
      let req=db.from("call_history").select("*,from_contact:profiles!caller(display_name,snapgram_id),to_contact:profiles!recipient(display_name,snapgram_id)").order("started_at",{ascending:false}).limit(40);
      if(before)req=req.lt("started_at",before);
      const rows=await query(req);
      setMoreHistory(rows.length===40);
      const entries=rows.map(row=>{
        const incoming=user.id===row.recipient;
        const peer=incoming?row.from_contact:row.to_contact;
        if(!peer)return null;
        return {incoming,call:row.id,chat:row.chat_id,name:peer.display_name,username:peer.snapgram_id,video:row.video,at:Date.parse(row.started_at),stamp:row.started_at,outcome:row.outcome};
      }).filter(Boolean);
      setSaved(old=>before?[...old,...entries]:entries);setFailed(false);
    }catch{setFailed(true);}finally{setLoading(false);}
  }
  useEffect(()=>{if(!calls.state)loadHistory();},[calls.state?.phase]);
  const recent = [...new Map([...calls.recent,...saved].map(c=>[c.call,c])).values()].sort((a,b)=>b.at-a.at).filter((item) =>
    matches(item.name, item.username),
  );
  const voice = t("Voice call", "वॉइस कॉल");
  const video = t("Video call", "वीडियो कॉल");

  return (
    <>
      <div className="tools">
        <div className="inline">
          <IconButton
            icon={ArrowLeft}
            label={t("Back to chats", "चैट सूची")}
            onClick={back}
          />
          <h1>{t("Calls", "कॉल")}</h1>
        </div>
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t("Search by name or username", "नाम या यूज़रनेम खोजें")}
            aria-label={t("Search calls", "कॉल खोजें")}
          />
        </label>
      </div>
      <section className="chat-list call-list">
        {recent.length > 0 && (
          <>
            <h2>{t("Call history", "कॉल इतिहास")}</h2>
            {recent.map((item) => {
              const missed=item.outcome==="missed" || (item.outcome==="ringing" && Date.now()-item.at>40000);
              const Direction = item.incoming ? ArrowDownLeft : ArrowUpRight;
              const direction = item.incoming
                ? t("Incoming", "इनकमिंग")
                : t("Outgoing", "आउटगोइंग");
              const chat = {
                chat_id: item.chat,
                peer: { display_name: item.name, snapgram_id: item.username },
              };
              return (
                <div className="call-row" key={item.call}>
                  <Avatar name={item.name} />
                  <span className="cell">
                    <strong>{item.name}</strong>
                    <span>
                      <Direction size={15} aria-label={direction} role="img" />
                      {missed?<b className="danger">{item.incoming?t("Missed","मिस्ड कॉल"):t("No answer","जवाब नहीं")} · </b>:item.outcome==="decline"?t("Declined · ","अस्वीकृत · "):item.outcome==="busy"?t("Busy · ","व्यस्त · "):""}
                      {new Date(item.at).toLocaleString(settings.lang, {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </span>
                  <IconButton
                    icon={item.video ? Video : Phone}
                    label={(item.video ? video : voice) + " · " + item.name}
                    onClick={() => calls.start(chat, item.video)}
                  />
                </div>
              );
            })}
          </>
        )}
        {failed&&<button className="link" onClick={()=>loadHistory()}>{t("Retry call history","कॉल इतिहास फिर लोड करें")}</button>}
        {moreHistory&&<button className="secondary" disabled={loading} onClick={()=>loadHistory(saved.at(-1)?.stamp)}>{t("Older calls","पुरानी कॉल")}</button>}
        <h2>{t("Contacts", "संपर्क")}</h2>
        {!db && (
          <p>{t("Sign in to make calls.", "कॉल करने के लिए साइन इन करें।")}</p>
        )}
        {db && !contacts.length && (
          <p>
            {term
              ? t("No matching contacts", "कोई संपर्क नहीं मिला")
              : t(
                  "Start a chat to call someone.",
                  "कॉल करने के लिए पहले चैट शुरू करें।",
                )}
          </p>
        )}
        {db &&
          contacts.map((chat) => (
            <div className="call-row" key={chat.chat_id}>
              <Avatar name={chat.peer.display_name} />
              <span className="cell">
                <strong>{chat.peer.display_name}</strong>
                {chat.peer.snapgram_id && <span>@{chat.peer.snapgram_id}</span>}
              </span>
              <IconButton
                icon={Phone}
                label={voice + " · " + chat.peer.display_name}
                onClick={() => calls.start(chat, false)}
              />
              <IconButton
                icon={Video}
                label={video + " · " + chat.peer.display_name}
                onClick={() => calls.start(chat, true)}
              />
            </div>
          ))}
        {more && (
          <button className="secondary" disabled={paging} onClick={loadMore}>
            {t("Load more contacts", "और संपर्क लोड करें")}
          </button>
        )}
      </section>
    </>
  );
}
