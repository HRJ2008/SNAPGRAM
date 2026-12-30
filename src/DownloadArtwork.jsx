export default function DownloadArtwork() {
  return (
    <svg
      className="download-art"
      viewBox="0 0 420 238"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="display" x2="1" y2="1">
          <stop stopColor="#f6fff9" />
          <stop offset="1" stopColor="#aff2d4" />
        </linearGradient>
        <linearGradient id="chassis" x2="0" y2="1">
          <stop stopColor="#386e61" />
          <stop offset="1" stopColor="#123f37" />
        </linearGradient>
        <filter id="device-shadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow
            dx="0"
            dy="6"
            stdDeviation="6"
            floodColor="#073d2d"
            floodOpacity=".15"
          />
        </filter>
        <clipPath id="app-icon">
          <rect x="30" y="35" width="66" height="66" rx="17" />
        </clipPath>
      </defs>

      <ellipse
        cx="209"
        cy="207"
        rx="163"
        ry="10"
        fill="#a1dbbb"
        opacity=".36"
      />
      <path
        d="M52 162C-47 78 281-27 366 70S316 189 270 184"
        stroke="#76c8a3"
        strokeDasharray="4 7"
        strokeLinecap="round"
      />
      <g fill="#00b978">
        <path d="M119 9q1 13 13 14-12 1-13 14-1-13-13-14 12-1 13-14M387 135q1 10 10 11-9 1-10 11-1-10-10-11 9-1 10-11" />
        <circle cx="31" cy="127" r="4" />
        <circle cx="372" cy="93" r="3" />
      </g>

      <g filter="url(#device-shadow)">
        <rect
          x="75"
          y="48"
          width="251"
          height="155"
          rx="15"
          fill="url(#chassis)"
        />
        <rect
          x="83"
          y="56"
          width="235"
          height="139"
          rx="9"
          fill="url(#display)"
        />
        <path d="M51 193h299v3q0 11-16 11H67q-16 0-16-11z" fill="#6fa496" />
        <path d="M51 193h299v4H51z" fill="#a9d8c6" />
        <path d="M174 193h54q0 6-7 6h-40q-7 0-7-6" fill="#48776c" />
      </g>
      <path
        d="M123 85a12 12 0 0 1 12-12h81a12 12 0 0 1 12 12v15a12 12 0 0 1-12 12h-93z"
        fill="white"
      />
      <path
        d="M139 88h69m-69 10h42"
        stroke="#91c9b4"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M171 133a12 12 0 0 1 12-12h73a12 12 0 0 1 12 12v26h-85a12 12 0 0 1-12-12z"
        fill="#009b66"
      />
      <path
        d="M187 135h63m-63 10h36"
        stroke="#abf6d2"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <rect x="123" y="154" width="39" height="20" rx="10" fill="white" />
      {[135, 143, 151].map((x) => (
        <circle key={x} cx={x} cy="164" r="2.3" fill="#40b087" />
      ))}

      <g transform="rotate(7 314 156)" filter="url(#device-shadow)">
        <rect x="280" y="89" width="72" height="131" rx="15" fill="#153c34" />
        <rect x="285" y="94" width="62" height="121" rx="11" fill="#f5fff9" />
        <rect x="305" y="98" width="22" height="5" rx="2.5" fill="#153c34" />
        <circle cx="316" cy="132" r="17" fill="#c5f5df" />
        <path
          d="M316 123v15m-6-6 6 6 6-6"
          stroke="#008459"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M300 161h32m-27 7h22"
          stroke="#aacbbc"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <rect x="297" y="180" width="38" height="12" rx="6" fill="#00af71" />
      </g>
      <g transform="rotate(-12 63 68)" filter="url(#device-shadow)">
        <rect x="26" y="31" width="74" height="74" rx="21" fill="white" />
        <image
          href="/snapgram.png"
          x="30"
          y="35"
          width="66"
          height="66"
          clipPath="url(#app-icon)"
        />
      </g>
      <path d="m317 28 56-14-22 45-9-17z" fill="#52d8a2" />
      <path d="m342 42 31-28-26 31-7 10z" fill="#008f60" />
    </svg>
  );
}
