import { memo } from "react";
import {
  Heart,
  Camera,
  Headphones,
  Paperclip,
  MessageCircle,
  Send,
  Star,
  Smile,
  Music2,
  Sparkles,
  Cloud,
  Sun,
  Globe2,
  Plane,
  Compass,
  Coffee,
} from "lucide-react";

const drawings = [
  [Send, 10, 14, 23, 10],
  [Star, 85, 4, 16, -15],
  [Coffee, 146, 20, 21, 12],
  [Heart, 224, 4, 18, -14],
  [Camera, 44, 62, 22, 15],
  [Music2, 112, 73, 15, 9],
  [MessageCircle, 192, 59, 24, -12],
  [Sparkles, 254, 49, 19, 10],
  [Cloud, 5, 120, 17, 0],
  [Smile, 77, 132, 20, -8],
  [Plane, 149, 114, 24, 12],
  [Sun, 226, 122, 19, 0],
  [Headphones, 41, 180, 20, 14],
  [Globe2, 110, 183, 21, -18],
  [Paperclip, 188, 168, 17, -12],
  [Compass, 251, 181, 23, 12],
];
export default memo(function ChatPattern() {
  return (
    <svg className="chat-pattern" aria-hidden="true" width="100%" height="100%">
      <defs>
        <pattern
          id="snap-sketch"
          width="300"
          height="230"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-9)"
        >
          {drawings.map(([Icon, x, y, size, angle], i) => (
            <g key={i} transform={`translate(${x},${y}) rotate(${angle})`}>
              <Icon size={size} strokeWidth={1.5} />
              <circle cx="34" cy="23" r="1.65" fill="currentColor" />
            </g>
          ))}
          <path
            d="M35 29q25 25 48 6m44 94q-11 20 13 20t20-10m67-47q18 8 24-11M68 202q13-16 22-8"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="3 5"
            fill="none"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#snap-sketch)" />
    </svg>
  );
});
