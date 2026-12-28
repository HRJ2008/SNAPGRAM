import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { useApp } from "../../ui";
import Thumbnail from "./MediaPreview";
import { validFiles, accepted } from "./media";
export default function MediaPicker({ files, onChange }) {
  const { t } = useApp();
  const [error, setError] = useState(false);
  function add(e) {
    const added = Array.from(e.target.files);
    e.target.value = "";
    if (!validFiles([...files, ...added])) {
      setError(true);
      return;
    }
    setError(false);
    onChange([...files, ...added]);
  }
  return (
    <fieldset>
      <legend>
        {t("Add screenshots (optional)", "स्क्रीनशॉट जोड़ें (वैकल्पिक)")}
      </legend>
      <div className="uploads">
        {files.map((file, i) => (
          <Thumbnail
            key={i}
            file={file}
            remove={() => onChange(files.filter((_, j) => i !== j))}
          />
        ))}
        {Array.from({ length: 3 - files.length }, (_, i) => (
          <label key={i}>
            <ImagePlus />
            <input
              type="file"
              multiple
              accept={accepted}
              aria-label={t("Add screenshot", "स्क्रीनशॉट जोड़ें") + " " + (i + 1)}
              onChange={add}
            />
          </label>
        ))}
      </div>
      <p className="small" role={error ? "alert" : undefined}>
        {t(
          "Up to 3 PNG, JPEG or WebP files, 5 MB each.",
          "अधिकतम 3 PNG, JPEG या WebP फ़ाइलें, हर एक 5 MB तक।",
        )}
      </p>
    </fieldset>
  );
}
