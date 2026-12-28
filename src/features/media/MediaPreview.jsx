import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useApp } from "../../ui";
export default function Thumbnail({ file, remove }) {
  const { t } = useApp();
  const [url, setUrl] = useState(null);
  useEffect(() => {
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return (
    <button
      type="button"
      onClick={remove}
      aria-label={t("Remove ", "हटाएँ ") + file.name}
    >
      <img src={url} alt="" />
      <X size={18} />
    </button>
  );
}
