import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  LockKeyhole,
  Archive,
  ArchiveRestore,
  Clock,
  Timer,
  Download,
  Wallpaper,
  Pin,
  Search,
  UserRound,
  X,
  Phone,
  Video,
  Bell,
  BellOff,
  CheckSquare,
  Flag,
  Ban,
  Trash2,
  LogOut,
  Star,
  Copy,
} from "lucide-react";
import { groupContacts, starMessages } from "./actions";
import MoreActions from "./MoreActions";
import { useApp, Avatar, IconButton } from "../../ui";
import { db } from "../../lib/supabase";
import { changeMessage } from "../messages/messages";
import MessageActions from "../messages/MessageActions";
import { useSignals } from "../messages/useSignals";
import { useRealtimeMessages } from "../messages/useRealtimeMessages";
import { ChatTools, timerLabel } from "../messages/ChatTools.jsx";
import { sendExtra, pinnedMessage, live } from "../messages/chatTools";
import { useHistorySearch, useExpiry } from "../messages/useHistorySearch";
import MessageList from "../messages/MessageList";
import { useEncryptedText, EncryptionSettings } from "../messages/Encryption";
import { deviceDB } from "../messages/deviceStore";
import { trustKey } from "../messages/sealed";
import MessageComposer from "../messages/MessageComposer";
import { useAndroidBack } from "../../lib/androidBack";
import { isAndroid } from "../../lib/platform";
import ChatPattern from "../android/ChatPattern";
export default function ChatView({
  marks,
  covered,
  chat,
  exit,
  localSend,
  drafts,
  calls,
  cache,
  onChange,
  preference,
  onShared,
  contacts,
  outbox,
  latestSent,
  more,
  paging,
  loadMore,
}) {
  const { t, open, user, settings } = useApp();
  const secure = useEncryptedText(user.id, chat.chat_id);
  const history = useRealtimeMessages(chat, cache, covered);
  const [members, setMembers] = useState({});
  useEffect(() => {
    if (chat.group_name)
      cache
        .contacts(chat.chat_id, groupContacts)
        .then((rows) =>
          setMembers(
            Object.fromEntries(rows.map((m) => [m.id, m.display_name])),
          ),
        )
        .catch(() => {});
  }, [chat.chat_id]);
  const signals = useSignals(
    chat,
    user.id,
    t,
    settings.lang,
    chat.group_name ? members : null,
  );
  const [actionId, setActionId] = useState(null);
  const [context, setContext] = useState(null);
  const [tool, setTool] = useState(null);
  const [lifetime, setLifetime] = useState(0);
  const [pin, setPin] = useState(null);
  const [search, setSearch] = useState(null);
  useExpiry(history.list);
  const visible = useHistorySearch(chat, search, history);
  const actionMessage = visible.list.find(
    (m) => m.id === actionId && !m.deleted_at && live(m),
  );
  const pinned =
    history.list.find((m) => m.id === chat.pinned_id) ??
    (pin?.id === chat.pinned_id ? pin : null);
  useEffect(() => {
    let active = true;
    if (chat.pinned_id && !history.list.some((m) => m.id === chat.pinned_id))
      pinnedMessage(chat.pinned_id)
        .then((row) => {
          if (active) setPin(row);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [chat.pinned_id, chat.content_version]);
  useEffect(() => {
    if (context?.message?.expires_at && !live(context.message))
      setContext(null);
  });
  async function share(extra, file, content) {
    const m = await sendExtra(
      chat.chat_id,
      user.id,
      extra,
      file,
      lifetime,
      content,
      context?.message.id,
    );
    onShared(m);
    setContext(null);
    setSearch(null);
  }
  const previousSend = useRef(latestSent);
  useEffect(() => {
    if (
      previousSend.current !== latestSent &&
      latestSent?.chat_id === chat.chat_id
    )
      history.append(latestSent);
    previousSend.current = latestSent;
  }, [latestSent]);
  const pending = outbox.items.filter(
    (m) =>
      m.chat_id === chat.chat_id &&
      !history.list.some((row) => row.client_id === m.client_id),
  );
  async function change(message, action, content) {
    const updated = await changeMessage(message.id, action, content);
    history.append(updated);
    return updated;
  }
  const [checked, setChecked] = useState(null);
  useAndroidBack(
    !covered,
    () => {
      if (checked) setChecked(null);
      else if (search !== null) setSearch(null);
      else if (context) setContext(null);
      else exit();
    },
    1,
  );
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  function toggle(id) {
    setChecked((old) =>
      old.includes(id) ? old.filter((i) => i !== id) : [...old, id],
    );
  }
  async function selectedAction(star) {
    setBusy(true);
    try {
      if (star) await starMessages(checked);
      else
        await navigator.clipboard.writeText(
          visible.list
            .filter((m) => checked.includes(m.id) && live(m))
            .map((m) => m.body)
            .join("\n"),
        );
      setChecked(null);
      setFeedback(
        star
          ? t("Messages starred", "स्टार लगाया गया")
          : t("Copied", "कॉपी किया"),
      );
    } catch {
      setFeedback(t("Could not complete action.", "कार्रवाई पूरी नहीं हुई।"));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 2500);
    return () => clearTimeout(timer);
  }, [feedback]);
  function saveSetting(name, value) {
    preference(name, value).catch(() =>
      setFeedback(t("Could not save changes.", "बदलाव सेव नहीं हुए।")),
    );
  }
  async function send(body) {
    if (db && (secure.trusted === undefined || secure.error))
      throw Error("Device storage unavailable");
    if (
      db &&
      !secure.trusted &&
      (await (await deviceDB()).get("trusted", trustKey(user.id, chat.chat_id)))
    )
      throw Error("Encryption preference changed");
    if (db && secure.trusted) {
      const sealed = await secure.encrypt(body);
      await outbox.send(chat.chat_id, "Encrypted text", null, false, sealed);
    } else if (context?.kind === "edit")
      await change(context.message, "edit", body);
    else if (db && lifetime) await share({ kind: "text" }, null, body);
    else if (db)
      await outbox.send(chat.chat_id, body, context?.message.id ?? null);
    else localSend(body);
    setContext(null);
    setSearch(null);
  }
  return (
    <section className="chat" data-wall={chat.wallpaper || "default"}>
      {isAndroid && (!chat.wallpaper || chat.wallpaper === "default") && (
        <ChatPattern />
      )}
      <header className="chat-head">
        <IconButton
          icon={ArrowLeft}
          label={t("Back to chats", "चैट सूची")}
          onClick={exit}
        />
        <button className="person" onClick={() => open("info")}>
          <Avatar name={chat.peer.icon || chat.peer.display_name} />
          <span className="cell">
            <strong>{chat.peer.display_name}</strong>
            {signals.label && (
              <span className={signals.typing ? "typing" : ""} role="status">
                {signals.label}
              </span>
            )}
            {isAndroid && db && !signals.label && !chat.blocked && (
              <span>
                {chat.group_name
                  ? Object.values(members).join(", ")
                  : chat.peer.snapgram_id && "@" + chat.peer.snapgram_id}
              </span>
            )}
            {!db && <span>{t("No delivery", "मैसेज नहीं भेजे जाएँगे")}</span>}
          </span>
        </button>
        {db && !chat.blocked && !chat.group_name && (
          <>
            <IconButton
              icon={Phone}
              label={t("Voice call", "वॉइस कॉल")}
              onClick={() => calls.start(chat, false)}
            />
            <IconButton
              icon={Video}
              label={t("Video call", "वीडियो कॉल")}
              onClick={() => calls.start(chat, true)}
            />
          </>
        )}
        <IconButton
          className={isAndroid ? "icon search-toggle" : "icon"}
          aria-expanded={search !== null}
          icon={search === null ? Search : X}
          label={t("Search messages", "मैसेज खोजें")}
          onClick={() => setSearch(search === null ? "" : null)}
        />
        <MoreActions
          label={t("Chat options", "चैट के विकल्प")}
          items={[
            [
              UserRound,
              t("Contact info", "संपर्क की जानकारी"),
              () => open("info"),
            ],
            [Search, t("Search", "खोजें"), () => setSearch("")],
            ...marks.actions(chat.chat_id),
            [CheckSquare, t("Select messages", "मैसेज चुनें"), () => setChecked([])],
            [
              chat.muted ? Bell : BellOff,
              chat.muted
                ? t("Unmute notifications", "म्यूट हटाएँ")
                : t("Mute notifications", "नोटिफ़िकेशन म्यूट करें"),
              () => onChange(chat.muted ? "unmute" : "mute", [chat.chat_id]),
            ],
            ...(db
              ? [
                  [
                    chat.archived ? ArchiveRestore : Archive,
                    chat.archived
                      ? t("Unarchive chat", "आर्काइव से निकालें")
                      : t("Archive chat", "आर्काइव करें"),
                    () => saveSetting("archive", !chat.archived),
                  ],
                  [
                    Wallpaper,
                    t("Chat wallpaper", "चैट वॉलपेपर"),
                    () => setTool("wallpaper"),
                  ],
                  [
                    Download,
                    t("Export chat", "चैट एक्सपोर्ट करें"),
                    () => setTool("export"),
                  ],
                  [
                    LockKeyhole,
                    t("Encrypted text", "एन्क्रिप्टेड टेक्स्ट"),
                    () => setTool("encryption"),
                  ],
                  ...(!chat.blocked && !secure.trusted
                    ? [
                        [
                          Clock,
                          t("Schedule message", "मैसेज शेड्यूल करें"),
                          () => setTool("schedule"),
                        ],
                        [
                          Timer,
                          t("Disappearing messages", "गायब होने वाले मैसेज"),
                          () => setTool("timer"),
                        ],
                      ]
                    : []),
                ]
              : []),
            [X, t("Close chat", "चैट बंद करें"), exit],
            [Flag, t("Report", "रिपोर्ट करें"), () => open("report")],
            chat.group_name
              ? [LogOut, t("Leave group", "ग्रुप छोड़ें"), () => open("leaveGroup")]
              : [
                  Ban,
                  chat.blocked
                    ? t("Unblock", "अनब्लॉक करें")
                    : t("Block", "ब्लॉक करें"),
                  () =>
                    chat.blocked
                      ? onChange("unblock", [chat.chat_id])
                      : open("block"),
                ],
            [Trash2, t("Delete chat", "चैट हटाएँ"), () => open("delete")],
          ]}
        />
      </header>
      {pinned && !pinned.deleted_at && (
        <div className="chat-strip">
          <Pin size={16} />
          <span>{pinned.body}</span>
          <IconButton
            icon={X}
            label={t("Unpin", "पिन हटाएँ")}
            onClick={() => saveSetting("pin", null)}
          />
        </div>
      )}
      {tool === "encryption" && (
        <EncryptionSettings
          chat={chat.chat_id}
          state={secure}
          close={() => {
            setTool(null);
            setContext(null);
            setLifetime(0);
          }}
        />
      )}
      {tool && tool !== "encryption" && (
        <ChatTools
          {...{
            tool,
            chat,
            contacts,
            more,
            loadMore,
            paging,
            preference,
            lifetime,
            setLifetime,
            members,
            share,
          }}
          close={() => setTool(null)}
        />
      )}
      {search !== null && (
        <input
          className="find"
          autoFocus
          type="search"
          maxLength={200}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            db
              ? t("Search entire chat", "पूरी चैट खोजें")
              : t("Search loaded messages", "लोड किए मैसेज खोजें")
          }
          aria-label={
            db
              ? t("Search entire chat", "पूरी चैट खोजें")
              : t("Search loaded messages", "लोड किए मैसेज खोजें")
          }
          onKeyDown={(e) => {
            if (e.key === "Escape") setSearch(null);
          }}
        />
      )}
      <MessageList
        reply={
          isAndroid &&
          db &&
          !chat.blocked &&
          secure.trusted === null &&
          !secure.error &&
          !context
            ? (message) => setContext({ kind: "reply", message })
            : null
        }
        history={{
          ...visible,
          list: [...visible.list.filter(live), ...pending],
        }}
        actions={db ? (m) => setActionId(m.id) : null}
        outbox={outbox}
        change={change}
        signals={signals}
        search={search}
        checked={checked}
        toggle={toggle}
        members={chat.group_name ? members : null}
      />
      {actionMessage && (
        <MessageActions
          pinned={chat.pinned_id === actionMessage.id}
          pin={() =>
            preference(
              "pin",
              chat.pinned_id === actionMessage.id ? null : actionMessage.id,
            )
          }
          message={actionMessage}
          signals={signals}
          members={chat.group_name ? members : null}
          encrypted={!!secure.trusted}
          blocked={chat.blocked}
          close={() => setActionId(null)}
          compose={(kind) => {
            setContext({ kind, message: actionMessage });
            setActionId(null);
          }}
          change={change}
          contacts={contacts}
          more={more}
          paging={paging}
          loadMore={loadMore}
          forward={async (target, body) => {
            if (
              await (await deviceDB()).get("trusted", trustKey(user.id, target))
            )
              throw Error("Forward disabled");
            await outbox.send(target, body, null, true);
            setFeedback(t("Forward queued", "आगे भेजा जा रहा है"));
          }}
        />
      )}
      {feedback && (
        <div className="toast" role="status">
          {feedback}
        </div>
      )}
      {secure.error && db && (
        <div role="alert">
          {t("Device storage unavailable.", "स्टोरेज उपलब्ध नहीं है।")}
        </div>
      )}
      {secure.trusted && (
        <button className="chat-strip" onClick={() => setTool("encryption")}>
          <LockKeyhole size={16} />
          {t("Sending end-to-end encrypted text", "एन्क्रिप्टेड टेक्स्ट भेज रहे हैं")}
        </button>
      )}
      {!!lifetime && (
        <div className="chat-strip">
          <Timer size={16} />
          <span>
            {t("Disappears after ", "गायब होगा ")}
            {timerLabel(lifetime, t)}
          </span>
          <IconButton
            icon={X}
            label={t("Turn off timer", "टाइमर बंद करें")}
            onClick={() => setLifetime(0)}
          />
        </div>
      )}
      {checked ? (
        <div className="selection">
          <IconButton
            icon={X}
            label={t("Cancel selection", "चयन हटाएँ")}
            onClick={() => setChecked(null)}
          />
          <strong>{checked.length}</strong>
          <IconButton
            icon={Copy}
            label={t("Copy messages", "मैसेज कॉपी करें")}
            disabled={!checked.length || busy}
            onClick={() => selectedAction(false)}
          />
          {db && (
            <IconButton
              icon={Star}
              label={t("Star messages", "स्टार लगाएँ")}
              disabled={!checked.length || busy}
              onClick={() => selectedAction(true)}
            />
          )}
        </div>
      ) : chat.blocked ? (
        <button
          className="secondary"
          onClick={() => onChange("unblock", [chat.chat_id])}
        >
          {t("Unblock contact", "संपर्क अनब्लॉक करें")}
        </button>
      ) : (
        <MessageComposer
          key={context?.kind + ":" + context?.message.id}
          attach={db && !secure.trusted ? () => setTool("attach") : null}
          record={
            db && secure.trusted === null && !secure.error
              ? () => setTool("voice")
              : null
          }
          camera={
            db && secure.trusted === null && !secure.error
              ? () => setTool("camera")
              : null
          }
          signal={signals.signal}
          context={context}
          cancel={() => setContext(null)}
          id={chat.chat_id}
          send={send}
          drafts={drafts}
        />
      )}
    </section>
  );
}
