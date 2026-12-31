import { useState, useEffect } from "react";
import {
  Settings,
  SquarePen,
  Search,
  Monitor,
  Phone,
  Users,
  Star,
  ListChecks,
  CheckCheck,
  LockKeyhole,
  LogOut,
  X,
  BellOff,
  CheckCircle2,
  Circle,
  MessageCircle,
  MessageSquarePlus,
  MessagesSquare,
  Pin,
  Archive,
  Mail,
  Heart,
  Bell,
  Check,
} from "lucide-react";
import { isAndroid } from "../../lib/platform";
import { Sheet } from "../messages/Media";
import { useChatTouch } from "../android/useChatTouch";
import { useAndroidBack } from "../../lib/androidBack";
import { useApp, Brand, IconButton, Avatar } from "../../ui";
import { useExpiry } from "../messages/useHistorySearch";
import { live } from "../messages/chatTools";
import { db } from "../../lib/supabase";
import { validUsername, searchUsername } from "../contacts/contacts";
import { IdSearch } from "../contacts/ContactList";
import MoreActions from "./MoreActions";
import { SettingsMenu } from "../../Panels";
import CallsPane from "../calls/CallsPane";

export default function ChatList({
  marks,
  drafts,
  compact,
  settingsPage,
  profile,
  pending,
  calls,
  cache,
  onChange,
  chats,
  select,
  selected,
  more,
  paging,
  loadMore,
  loaded,
  create,
}) {
  const { open, t, settings, leave, close, showSetting, user } = useApp();
  const [held, hold] = useState(null);
  const touch = useChatTouch();
  const active = held && chats.find((c) => c.chat_id === held);
  const [filter, setFilter] = useState("");
  const [category, setCategory] = useState("all");
  const archived = category === "archived";
  const [checked, setChecked] = useState(null);
  function toggle(id) {
    setChecked((prev) =>
      prev.includes(id)
        ? prev.filter((i) => i !== id)
        : prev.length < 100
          ? [...prev, id]
          : prev,
    );
  }
  async function bulk(action) {
    if (await onChange(action, checked)) setChecked(null);
  }
  const [showCalls, setShowCalls] = useState(false);
  useAndroidBack(
    !selected &&
      !settingsPage &&
      (showCalls || checked || filter || category !== "all"),
    () => {
      if (showCalls) setShowCalls(false);
      else if (checked) setChecked(null);
      else if (filter) setFilter("");
      else setCategory("all");
    },
  );
  useEffect(() => {
    const row = chats.find((c) => c.chat_id === selected);
    if (!row) return;
    setShowCalls(false);
    if (row.archived) setCategory("archived");
    else if (archived || !row.last) setCategory("all");
    if (!row.last) {
      setFilter("");
    }
  }, [selected]);
  useExpiry(chats.flatMap((c) => (c.last ? [c.last] : [])));
  const term = filter.trim().toLowerCase();
  const username = searchUsername(filter);
  const normalized = username.toLowerCase();
  const results = chats.filter(
    (c) =>
      !!c.archived === archived &&
      (category !== "unread" || c.unread) &&
      (category !== "groups" || c.group_name) &&
      (category !== "favorites" || marks.favorites.includes(c.chat_id)) &&
      ([c.peer.display_name, c.last && live(c.last) ? c.last.body : ""].some(
        (v) => v?.toLowerCase().includes(term),
      ) ||
        (normalized && c.peer.snapgram_id?.toLowerCase().includes(normalized))),
  );
  if (isAndroid && marks.pins.length) {
    const rank = (c) =>
      marks.pins.includes(c.chat_id)
        ? marks.pins.indexOf(c.chat_id)
        : marks.pins.length;
    results.sort((a, b) => rank(a) - rank(b));
  }
  const lookup =
    db &&
    validUsername(username) &&
    !results.some((c) => c.peer.snapgram_id?.toLowerCase() === normalized);
  const profileButton = profile && (
    <button
      className="me"
      title={t("Profile", "प्रोफ़ाइल")}
      aria-label={t("Profile", "प्रोफ़ाइल")}
      aria-pressed={settingsPage === "profile"}
      onClick={() => {
        setShowCalls(false);
        showSetting("profile");
      }}
    >
      <Avatar name={profile.display_name} />
    </button>
  );
  const rail = compact ? (
    <nav
      className="mobile-tabs"
      aria-label={t("Main navigation", "मुख्य नेविगेशन")}
    >
      {[
        [
          MessageCircle,
          t("Chats", "चैट"),
          !settingsPage && !showCalls,
          () => {
            close();
            setShowCalls(false);
          },
        ],
        [
          Phone,
          t("Calls", "कॉल"),
          !settingsPage && showCalls,
          () => {
            close();
            setShowCalls(true);
          },
        ],
        [
          Settings,
          t("Settings", "सेटिंग्स"),
          !!settingsPage,
          () => {
            setShowCalls(false);
            showSetting();
          },
        ],
      ].map(([Icon, label, active, go]) => (
        <button
          key={label}
          aria-current={active ? "page" : undefined}
          onClick={() => {
            setChecked(null);
            select(null);
            go();
          }}
        >
          <span>
            <Icon size={23} />
          </span>
          {label}
        </button>
      ))}
    </nav>
  ) : (
    <div className="rail-head">
      <Brand />
      <IconButton
        label={t("Calls", "कॉल")}
        icon={Phone}
        aria-pressed={showCalls && !settingsPage}
        onClick={() => {
          close();
          setShowCalls(!!settingsPage || !showCalls);
        }}
      />
      <IconButton
        label={t("Settings", "सेटिंग्स")}
        icon={Settings}
        aria-pressed={!!settingsPage && settingsPage !== "profile"}
        onClick={() => {
          setShowCalls(false);
          if (settingsPage === "settings") close();
          else showSetting();
        }}
      />
      {profileButton}
    </div>
  );
  if (settingsPage) {
    return (
      <>
        {rail}
        <SettingsMenu profile={profile} current={settingsPage} />
      </>
    );
  }
  return (
    <>
      {rail}
      {isAndroid && active && (
        <Sheet title={active.peer.display_name} close={() => hold(null)}>
          <div>
            {[
              ...marks.actions(held),
              [
                active.muted ? Bell : BellOff,
                active.muted ? t("Unmute", "म्यूट हटाएँ") : t("Mute", "म्यूट करें"),
                () => onChange(active.muted ? "unmute" : "mute", [held]),
              ],
              ...(active.unread
                ? [
                    [
                      CheckCheck,
                      t("Mark as read", "पढ़ा मानें"),
                      () => onChange("read", [held]),
                    ],
                  ]
                : []),
              [
                ListChecks,
                t("Select chats", "चैट चुनें"),
                () => setChecked([held]),
              ],
            ].map(([Icon, label, run]) => (
              <button
                className="row"
                key={label}
                onClick={() => {
                  hold(null);
                  run();
                }}
              >
                <Icon size={21} />
                {label}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      <div className="conversation-pane">
        {showCalls ? (
          <CallsPane
            calls={calls}
            chats={chats}
            back={() => setShowCalls(false)}
            more={more}
            paging={paging}
            loadMore={loadMore}
          />
        ) : (
          <>
            <div className="tools">
              <div className="title">
                {compact ? (
                  <>
                    <Brand />
                    <h1 className="sr">{t("Chats", "चैट")}</h1>
                    {profileButton}
                  </>
                ) : (
                  <h1>{t("Chats", "चैट")}</h1>
                )}
                <MoreActions
                  label={t("Chats menu", "चैट मेन्यू")}
                  items={[
                    [Users, t("New group", "नया ग्रुप"), () => open("group")],
                    [
                      Star,
                      t("Starred messages", "स्टार वाले मैसेज"),
                      () => open("stars"),
                    ],
                    [
                      ListChecks,
                      t("Select chats", "चैट चुनें"),
                      () => setChecked([]),
                    ],
                    [
                      CheckCheck,
                      t("Mark all as read", "सभी को पढ़ा मानें"),
                      () => onChange("read_all"),
                    ],
                    [LockKeyhole, t("App lock", "ऐप लॉक"), () => open("lock")],
                    [LogOut, t("Log out", "लॉग आउट"), leave],
                  ]}
                />
              </div>
              <label className="search">
                <Search size={18} />
                <input
                  type="search"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder={
                    isAndroid && !compact
                      ? t("Search chats", "चैट खोजें")
                      : t("Search chats or username", "चैट या यूज़रनेम खोजें")
                  }
                  aria-label={t("Search chats", "चैट खोजें")}
                />
              </label>
              {checked ? (
                <div className="selection">
                  <IconButton
                    icon={X}
                    label={t("Cancel selection", "चयन हटाएँ")}
                    onClick={() => setChecked(null)}
                  />
                  <strong>{checked.length}</strong>
                  <IconButton
                    icon={CheckCheck}
                    disabled={!checked.length}
                    label={t("Mark as read", "पढ़ा मानें")}
                    onClick={() => bulk("read")}
                  />
                  <IconButton
                    icon={BellOff}
                    disabled={!checked.length}
                    label={t("Mute notifications", "नोटिफ़िकेशन म्यूट करें")}
                    onClick={() => bulk("mute")}
                  />
                </div>
              ) : (
                <div className="filters">
                  {[
                    ["all", t("All", "सभी")],
                    ["unread", t("Unread", "बिना पढ़े")],
                    ...(isAndroid
                      ? [["favorites", t("Favourites", "पसंदीदा")]]
                      : []),
                    ...(db
                      ? [
                          ["groups", t("Groups", "ग्रुप")],
                          ["archived", t("Archived", "आर्काइव")],
                        ]
                      : []),
                  ].map(([key, label]) => {
                    const Icon =
                      isAndroid &&
                      (key === "archived" || !compact) &&
                      {
                        archived: Archive,
                        groups: Users,
                        favorites: Heart,
                        unread: Mail,
                      }[key];
                    return (
                      <button
                        key={key}
                        title={Icon ? label : undefined}
                        aria-pressed={category === key}
                        onClick={() => setCategory(key)}
                      >
                        {Icon ? (
                          <>
                            <Icon size={17} />
                            <span className="sr">{label}</span>
                          </>
                        ) : (
                          label
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <nav className="chat-list" aria-label={t("Conversations", "चैट")}>
              {lookup && (
                <IdSearch
                  key={normalized}
                  value={username}
                  ownId={profile.snapgram_id}
                  create={async (id) => {
                    await create(id);
                    setFilter("");
                    setCategory("all");
                  }}
                />
              )}
              {results.map((c) => {
                const draft = isAndroid && drafts.get(c.chat_id)?.trim();
                const queued = pending.findLast((m) => m.chat_id === c.chat_id);
                const date = c.last && new Date(c.last.created_at);
                const indicators = (
                  <>
                    {c.muted && (
                      <BellOff size={15} aria-label={t("Muted", "म्यूट")} />
                    )}
                    {c.unread && !c.muted && (
                      <span
                        className="unread"
                        role="img"
                        aria-label={t("Unread", "बिना पढ़े")}
                      />
                    )}
                  </>
                );
                return (
                  <button
                    className="entry"
                    {...(isAndroid && !checked ? touch(c.chat_id, hold) : {})}
                    key={c.chat_id}
                    aria-current={c.chat_id === selected}
                    aria-pressed={
                      checked ? checked.includes(c.chat_id) : undefined
                    }
                    onPointerEnter={
                      db && !checked ? () => cache.warm(c) : undefined
                    }
                    onPointerLeave={cache.cancel}
                    onFocus={db && !checked ? () => cache.warm(c) : undefined}
                    onBlur={cache.cancel}
                    onClick={() =>
                      checked ? toggle(c.chat_id) : select(c.chat_id)
                    }
                  >
                    {checked &&
                      (checked.includes(c.chat_id) ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <Circle size={18} />
                      ))}
                    <Avatar name={c.peer.icon || c.peer.display_name} />
                    <span className="cell">
                      <strong>{c.peer.display_name}</strong>
                      <span>
                        {draft ? (
                          <>
                            <b className="draft-label">
                              {t("Draft", "ड्राफ़्ट")} ·{" "}
                            </b>
                            {draft}
                          </>
                        ) : queued ? (
                          (queued.failed
                            ? t("Failed · ", "विफल · ")
                            : t("Sending · ", "भेज रहे हैं · ")) + queued.body
                        ) : c.last && !live(c.last) ? (
                          t("Message expired", "मैसेज समाप्त हुआ")
                        ) : isAndroid &&
                          c.last?.sender_id === user.id &&
                          !c.last.deleted_at ? (
                          <>
                            <Check size={15} className="preview-sent" />{" "}
                            {c.last.body}
                          </>
                        ) : (
                          c.last?.body ||
                          t("No messages yet", "अभी कोई मैसेज नहीं")
                        )}
                      </span>
                    </span>
                    <span className="meta">
                      {date &&
                        (date.toDateString() === new Date().toDateString()
                          ? date.toLocaleTimeString(settings.lang, {
                              hour: "numeric",
                              minute: "2-digit",
                            })
                          : date.toLocaleDateString(settings.lang, {
                              day: "numeric",
                              month: "short",
                            }))}
                      {isAndroid ? (
                        <span className="chat-badges">
                          {marks.pins.includes(c.chat_id) && (
                            <Pin
                              size={14}
                              aria-label={t("Pinned", "पिन की गई")}
                            />
                          )}
                          {marks.favorites.includes(c.chat_id) && (
                            <Heart
                              size={14}
                              fill="currentColor"
                              aria-label={t("Favourite", "पसंदीदा")}
                            />
                          )}
                          {indicators}
                        </span>
                      ) : (
                        indicators
                      )}
                    </span>
                  </button>
                );
              })}
              {!lookup && !results.length && (
                <div className="empty">
                  {compact && loaded && !term && category === "all" && (
                    <MessagesSquare size={44} aria-hidden />
                  )}
                  {!loaded
                    ? null
                    : term
                      ? t(
                          "No matches in loaded chats",
                          "लोड की गई चैट में कुछ नहीं मिला",
                        )
                      : category === "favorites"
                        ? t(
                            "Long-press a chat to add it to favourites.",
                            "पसंदीदा में जोड़ने के लिए चैट को दबाकर रखें।",
                          )
                        : archived
                          ? t(
                              "No archived chats on this page",
                              "इस पेज पर आर्काइव चैट नहीं हैं",
                            )
                          : category === "groups"
                            ? t(
                                "No groups on this page",
                                "इस पेज पर कोई ग्रुप नहीं है",
                              )
                            : category === "unread"
                              ? t("All caught up", "सभी पढ़े गए")
                              : t(
                                  "No chats yet. Start a new chat.",
                                  "अभी कोई चैट नहीं। नई चैट शुरू करें।",
                                )}
                </div>
              )}
              {more && (
                <button
                  className="secondary"
                  disabled={paging}
                  onClick={loadMore}
                >
                  {t("Load more chats", "और चैट लोड करें")}
                </button>
              )}
            </nav>
          </>
        )}
        {(!compact || (!showCalls && !checked)) && (
          <div className="list-bottom">
            {!db && (
              <div className="demo">
                <Monitor size={17} />
                {t("Only on this device", "सिर्फ़ इस डिवाइस पर")}
              </div>
            )}
            <IconButton
              className="icon new-chat"
              label={t("New chat", "नई चैट")}
              icon={compact ? MessageSquarePlus : SquarePen}
              onClick={() => open("create")}
            />
          </div>
        )}
      </div>
    </>
  );
}
