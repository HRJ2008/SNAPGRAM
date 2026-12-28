import { createContext, useContext } from "react";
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
  return (
    <span aria-hidden className={"avatar color" + (name.codePointAt(0) % 5)}>
      {Array.from(name)[0]?.toUpperCase()}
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
