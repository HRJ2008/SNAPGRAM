import { useState } from "react";
import { Pin, PinOff, Heart, HeartOff } from "lucide-react";
import { read, save, useApp } from "../../ui";
import { isAndroid } from "../../lib/platform";

const empty = { pins: [], favorites: [] };
export function useInboxMarks(notify) {
  const { user, t } = useApp();
  const key = "inbox:" + user.id;
  const [marks, setMarks] = useState(() =>
    isAndroid ? read(key, empty) : empty,
  );

  function persist(next) {
    if (save(key, next)) setMarks(next);
    else notify(t("Couldn’t save on this device.", "डिवाइस पर सेव नहीं हुआ।"));
  }
  function toggle(id, type) {
    const list = marks[type];
    if (!list.includes(id) && list.length >= (type === "pins" ? 3 : 32)) {
      notify(
        type === "pins"
          ? t(
              "Unpin one of your 3 chats first.",
              "पहले अपनी 3 चैट में से एक का पिन हटाएँ।",
            )
          : t(
              "Remove one of your 32 favourites first.",
              "पहले 32 पसंदीदा चैट में से एक हटाएँ।",
            ),
      );
      return;
    }
    persist({
      ...marks,
      [type]: list.includes(id) ? list.filter((x) => x !== id) : [id, ...list],
    });
  }
  function forget(ids) {
    if (!isAndroid) return;
    persist({
      pins: marks.pins.filter((id) => !ids.has(id)),
      favorites: marks.favorites.filter((id) => !ids.has(id)),
    });
  }
  function actions(id) {
    if (!isAndroid) return [];
    const pinned = marks.pins.includes(id),
      favorite = marks.favorites.includes(id);
    return [
      [
        pinned ? PinOff : Pin,
        pinned ? t("Unpin chat", "चैट का पिन हटाएँ") : t("Pin chat", "चैट पिन करें"),
        () => toggle(id, "pins"),
      ],
      [
        favorite ? HeartOff : Heart,
        favorite
          ? t("Remove from favourites", "पसंदीदा से हटाएँ")
          : t("Add to favourites", "पसंदीदा में जोड़ें"),
        () => toggle(id, "favorites"),
      ],
    ];
  }
  return { ...marks, actions, forget };
}
