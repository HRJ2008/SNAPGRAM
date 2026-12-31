import { useEffect, useRef, useState } from "react";
import { db, query } from "../../lib/supabase";

const stun = [{ urls: "stun:stun.cloudflare.com:3478" }];
async function iceServers() {
  try {
    const { data } = await db.auth.getSession();
    const response = await fetch("/api/calls/ice", {
      method: "POST",
      headers: { Authorization: "Bearer " + data.session.access_token },
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (response.ok) return [...stun, ...(await response.json()).iceServers];
  } catch {
    // Local Vite and static hosting have no relay credential endpoint.
  }
  return stun;
}

function signal(session, action, sdp = null) {
  return query(db.rpc("signal_call", {
    target_chat: session.chat, call_id: session.call,
    action, video: session.video, sdp,
  }));
}

// Send a single description with the gathered ICE candidates. This avoids
// writing a database broadcast for every network interface.
async function describe(pc, description) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== "complete") {
    await new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        pc.removeEventListener("icegatheringstatechange", check);
        resolve();
      };
      const check = () => { if (pc.iceGatheringState === "complete") finish(); };
      const timer = setTimeout(finish, 5000);
      pc.addEventListener("icegatheringstatechange", check);
      check();
    });
  }
  return pc.localDescription.sdp;
}

function stop(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

// One session per inbox, independent of the chat currently visible.
export function useCalls(userId) {
  const [state, setState] = useState(null);
  const [recent, setRecent] = useState([]);
  const actions = useRef(null);
  useEffect(() => {
    if (!db) return;
    let active = null;
    let online = false;
    let disposed = false;
    // Immediate UI while the database records the call outcome.
    function remember({ call, chat, name, username, video, incoming }) {
      const entry = { call, chat, name, username, video, incoming, at: Date.now() };
      setRecent((items) => [entry, ...items.filter((item) => item.call !== call)].slice(0, 40));
    }
    function update(session, phase) {
      if (session !== active) return;
      session.phase = phase;
      setState({ ...session });
    }
    function finish(reason, notify = false) {
      const s = active;
      if (!s) return;
      active = null;
      clearTimeout(s.timer);
      if (notify && s.signaled) {
        const action = s.phase === "incoming" ? "decline" : "end";
        signal(s, action).catch(() => {});
      }
      s.pc?.close();
      stop(s.local);
      stop(s.remote);
      if (!disposed) setState(reason ? { phase: "finished", reason, name: s.name } : null);
    }
    function deadline(s, seconds, reason) {
      clearTimeout(s.timer);
      s.timer = setTimeout(() => {
        if (active === s) finish(reason, true);
      }, seconds * 1000);
    }
    function watchConnection(s, pc) {
      pc.ontrack = ({track,streams}) => {
        if (s !== active) return;
        s.remote ??= streams[0] || new MediaStream();
        if (!s.remote.getTrackById(track.id)) s.remote.addTrack(track);
        update(s, s.phase);
      };
      pc.onconnectionstatechange = () => {
        if (s !== active) return;
        switch (pc.connectionState) {
          case "connected":
            clearTimeout(s.timer);
            s.started ??= Date.now();
            update(s, "connected");
            break;
          case "disconnected":
            update(s, "reconnecting");
            deadline(s, 12, "lost");
            break;
          case "failed":
          case "closed":
            finish("lost", true);
        }
      };
    }
    async function prepare(s) {
      update(s, "permission");
      deadline(s, 45, "timeout");
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
        finish("unsupported", true);
        return;
      }
      try {
        const servers = iceServers();
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: s.video ? { facingMode: "user", width: {ideal: 960}, height: {ideal: 540} } : false,
        });
        if (s !== active) return stop(stream);
        s.local = stream;
        update(s, "connecting");
        deadline(s, 25, "lost");
        const ice = await servers;
        if (s !== active) return;
        const pc = s.pc = new RTCPeerConnection({iceServers: ice});
        watchConnection(s, pc);
        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream);
          track.onended = () => { if (s === active) finish("device", true); };
        }
        if (s.incoming) await pc.setRemoteDescription({type:"offer",sdp:s.sdp});
        const description = s.incoming ? await pc.createAnswer() : await pc.createOffer();
        const sdp = await describe(pc, description);
        if (s !== active) return;
        s.signaled = true;
        if (!s.incoming) {
          remember(s);
          update(s, "calling");
          deadline(s, 40, "timeout");
        }
        await signal(s, description.type, sdp);
        if (s !== active) signal(s,"end").catch(() => {});
      } catch (err) {
        if (s !== active) return;
        const reason = err.code === "P0001" ? "slow" :
          err.name === "NotAllowedError" ? "denied" :
          s.local ? "lost" : "device";
        finish(reason, true);
      }
    }
    async function receive({ payload }) {
      if (disposed || !payload?.call || !payload.chat) return;
      const s = active;
      if (payload.action === "offer") {
        if (Date.now()/1000 - payload.sent > 40) return;
        if (s) {
          if (s.call !== payload.call) signal(payload, "busy").catch(() => {});
          return;
        }
        active = { ...payload, incoming: true, signaled: true };
        remember(active);
        update(active, "incoming");
        deadline(active, 40, null);
        return;
      }
      if (!s || s.call !== payload.call || s.chat !== payload.chat) return;
      switch (payload.action) {
        case "dismiss":
          if (s.phase === "incoming") finish(null);
          break;
        case "end": finish("ended"); break;
        case "decline":
        case "busy":
          if (s.phase === "calling") finish(payload.action);
          break;
        case "answer":
          if (s.phase !== "calling" || s.incoming) return;
          update(s, "connecting");
          deadline(s, 25, "lost");
          try {
            await s.pc.setRemoteDescription({type:"answer",sdp:payload.sdp});
          } catch {
            if (s === active) finish("lost", true);
          }
      }
    }
    const channel = db.channel("calls:" + userId, {config:{private:true}})
      .on("broadcast", {event:"signal"}, receive)
      .subscribe((status) => {
        online = status === "SUBSCRIBED";
        if(online && new URL(location.href).searchParams.has("ring")){
          window.history.replaceState(null,"",location.pathname);
          query(db.rpc("current_invite")).then(payload=>{if(!active&&payload)receive({payload});}).catch(()=>{});
        }
      });
    actions.current = {
      start(chat, video) {
        if (active) return;
        if (!online) {
          setState({phase:"finished",reason:"offline",name:chat.peer.display_name});
          return;
        }
        active = {chat:chat.chat_id,call:crypto.randomUUID(),video,
          name:chat.peer.display_name,username:chat.peer.snapgram_id};
        prepare(active);
      },
      accept() { if (active?.phase === "incoming") prepare(active); },
      end() {
        if (active) finish(null, true);
        else setState(null);
      },
      toggle(kind) {
        const s = active;
        const track = s?.local?.getTracks().find((t) => t.kind === kind);
        if (!track) return;
        track.enabled = !track.enabled;
        update(s, s.phase);
      },
    };
    const leave = () => finish(null, true);
    window.addEventListener("pagehide",leave);
    return () => {
      disposed = true;
      window.removeEventListener("pagehide",leave);
      leave();
      db.removeChannel(channel);
    };
  }, [userId]);
  return {state, recent, ...actions.current, start: (chat,video) => actions.current?.start(chat,video)};
}
