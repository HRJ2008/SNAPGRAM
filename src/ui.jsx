import { createContext, useContext } from "react";
import { Users } from "lucide-react";
import { isAndroid } from "./lib/platform";
export const Context = createContext(null);
export const useApp = () => useContext(Context);
export function Brand() {
  return (
    <div className="brand">
      <img src="/snapgram.png" alt="" />
      Snapgram
    </div>
  );
}
export function IconButton({ icon: Icon, label, ...props }) {
  return (
    <button
      type="button"
      className="icon"
      aria-label={label}
      title={label}
      {...props}
    >
      <Icon size={21} />
    </button>
  );
}
export function Avatar({ name }) {
  const words = name.trim().split(/\s+/);
  const initial = (word) => Array.from(word)[0]?.toUpperCase() || "";
  return (
    <span aria-hidden className={"avatar color" + (name.codePointAt(0) % 5)}>
      {name === "👥" ? (
        <Users size={22} />
      ) : isAndroid && words.length > 1 ? (
        initial(words[0]) + initial(words.at(-1))
      ) : (
        initial(name)
      )}
    </span>
  );
}
export function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem("snapgram:" + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key, value) {
  try {
    localStorage.setItem("snapgram:" + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
