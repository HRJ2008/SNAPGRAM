import { useEffect, useId, useRef, useState } from "react";
import { EllipsisVertical } from "lucide-react";
import { IconButton } from "../../ui";
import { useAndroidBack } from "../../lib/androidBack";

export default function MoreActions({ label, items }) {
  const [expanded, setExpanded] = useState(false);
  const root = useRef(null);
  const id = useId();
  useAndroidBack(expanded, close, 4);
  useEffect(() => {
    if (!expanded) return;
    function dismiss(event) {
      if (!root.current?.contains(event.target)) setExpanded(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [expanded]);

  function close() {
    root.current.querySelector("button").focus();
    setExpanded(false);
  }

  return (
    <div
      className="more-actions"
      ref={root}
      onKeyDown={(event) => {
        if (event.key === "Escape" && expanded) close();
      }}
    >
      <IconButton
        icon={EllipsisVertical}
        label={label}
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        onClick={() => setExpanded(!expanded)}
      />
      {expanded && (
        <div className="action-list" id={id} role="group" aria-label={label}>
          {items.map(([Icon, text, action]) => (
            <button
              key={text}
              onClick={() => {
                close();
                action();
              }}
            >
              <Icon size={18} />
              {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
