import { m } from "motion/react";

type EmptyVariant = "scan" | "ready" | "findings" | "keywords" | "vault" | "links" | "check";

interface StudioEmptyIllustrationProps {
  variant: EmptyVariant;
}

const litDelays = [
  { y: 50, w: 62, h: 10, delay: "1.07s" },
  { y: 68, w: 98, h: 6, delay: "1.17s" },
  { y: 106, w: 42, h: 6, delay: "1.35s" },
  { y: 122, w: 118, h: 6, delay: "1.42s" },
  { y: 135, w: 101, h: 6, delay: "1.49s" },
  { y: 160, w: 50, h: 6, delay: "1.62s" },
  { y: 176, w: 113, h: 6, delay: "1.73s" },
  { y: 189, w: 90, h: 6, delay: "1.84s" },
  { y: 202, w: 108, h: 6, delay: "1.98s" },
];

/** Minimalist hairline vector illustrations with subtle looping motion for Studio empty states. */
export default function StudioEmptyIllustration({ variant }: StudioEmptyIllustrationProps) {
  if (variant === "scan" || variant === "ready") {
    return (
      <div className="relative mx-auto mb-3 flex items-center justify-center select-none pointer-events-none">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 260 270"
          width="210"
          height="218"
          role="img"
          aria-label="Resume waiting to be scanned"
        >
          <style>{`
            .ats-svg-beam { animation: ats-svg-sweep 4.8s infinite; }
            .ats-svg-lit {
              fill: #2f8f83;
              opacity: 0;
              transform-box: fill-box;
              transform-origin: left;
              animation: ats-svg-lit 4.8s ease-out infinite;
            }
            .ats-svg-c {
              fill: none;
              stroke: #7fbab2;
              stroke-width: 2.5;
              stroke-linecap: round;
              stroke-linejoin: round;
            }
            .ats-svg-edge { opacity: 0; animation: ats-svg-done 4.8s ease-out infinite; }
            @keyframes ats-svg-sweep {
              0% { transform: translateY(24px); opacity: 0; }
              6% { transform: translateY(24px); opacity: 0; }
              10% { transform: translateY(24px); opacity: 1; animation-timing-function: cubic-bezier(0.45, 0, 0.25, 1); }
              62% { transform: translateY(236px); opacity: 1; }
              68%, 100% { transform: translateY(236px); opacity: 0; }
            }
            @keyframes ats-svg-lit {
              0% { opacity: 0; transform: scaleX(0); }
              5% { opacity: .75; transform: scaleX(1); }
              22% { opacity: .55; transform: scaleX(1); }
              38%, 100% { opacity: 0; transform: scaleX(1); }
            }
            @keyframes ats-svg-done {
              0%, 60% { opacity: 0; }
              68% { opacity: 1; }
              86%, 100% { opacity: 0; }
            }
            @media (prefers-reduced-motion: reduce) {
              .ats-svg-beam, .ats-svg-lit, .ats-svg-edge { animation: none !important; }
              .ats-svg-beam { display: none; }
            }
          `}</style>
          <defs>
            <linearGradient id="ats-scan-trail" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3a9d90" stopOpacity="0" />
              <stop offset="1" stopColor="#3a9d90" stopOpacity=".22" />
            </linearGradient>
            <linearGradient id="ats-scan-line">
              <stop offset="0" stopColor="#2f8f83" stopOpacity="0" />
              <stop offset=".5" stopColor="#2f8f83" />
              <stop offset="1" stopColor="#2f8f83" stopOpacity="0" />
            </linearGradient>
            <pattern id="ats-scan-dots" width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.4" fill="#d8dcde" />
            </pattern>
            <radialGradient id="ats-scan-fade">
              <stop offset=".4" stopColor="#fff" />
              <stop offset="1" stopColor="#000" />
            </radialGradient>
            <mask id="ats-scan-m">
              <rect width="260" height="270" fill="url(#ats-scan-fade)" />
            </mask>
            <clipPath id="ats-scan-paper">
              <rect x="52" y="24" width="156" height="212" rx="12" />
            </clipPath>
            <filter id="ats-scan-sh" x="-30%" y="-20%" width="160%" height="150%">
              <feDropShadow dx="0" dy="8" stdDeviation="9" floodColor="#1d3b37" floodOpacity=".10" />
            </filter>
          </defs>
          <rect width="260" height="270" fill="url(#ats-scan-dots)" mask="url(#ats-scan-m)" />
          <path className="ats-svg-c" d="M34 24V10a4 4 0 0 1 4-4H52" />
          <path className="ats-svg-c" d="M208 6h14a4 4 0 0 1 4 4V24" />
          <path className="ats-svg-c" d="M34 236v14a4 4 0 0 0 4 4H52" />
          <path className="ats-svg-c" d="M208 254h14a4 4 0 0 0 4-4V236" />
          <g>
            <rect
              x="52"
              y="24"
              width="156"
              height="212"
              rx="12"
              fill="#fff"
              stroke="#d5d9db"
              strokeWidth="1.5"
              filter="url(#ats-scan-sh)"
            />
            <rect x="74" y="50" width="62" height="10" rx="2" fill="#4b4f52" />
            <rect x="74" y="68" width="98" height="6" rx="2" fill="#c3c7c9" />
            <rect x="74" y="106" width="42" height="6" rx="2" fill="#9ecbc5" />
            <rect x="74" y="122" width="118" height="6" rx="2" fill="#d0d4d6" />
            <rect x="74" y="135" width="101" height="6" rx="2" fill="#e1e3e4" />
            <rect x="74" y="160" width="50" height="6" rx="2" fill="#9ecbc5" />
            <rect x="74" y="176" width="113" height="6" rx="2" fill="#d0d4d6" />
            <rect x="74" y="189" width="90" height="6" rx="2" fill="#e1e3e4" />
            <rect x="74" y="202" width="108" height="6" rx="2" fill="#e1e3e4" />
            <rect x="74" y="87" width="112" height="1.5" fill="#e4e6e7" />
            {litDelays.map((row) => (
              <rect
                key={row.y}
                className="ats-svg-lit"
                style={{ animationDelay: row.delay }}
                x="74"
                y={row.y}
                width={row.w}
                height={row.h}
                rx="2"
              />
            ))}
            <g clipPath="url(#ats-scan-paper)">
              <g className="ats-svg-beam">
                <rect x="52" y="-44" width="156" height="44" fill="url(#ats-scan-trail)" />
                <rect x="52" y="-1" width="156" height="2" fill="url(#ats-scan-line)" />
              </g>
            </g>
            <rect
              className="ats-svg-edge"
              x="52"
              y="24"
              width="156"
              height="212"
              rx="12"
              fill="none"
              stroke="#3a9d90"
              strokeWidth="1.5"
            />
          </g>
        </svg>
      </div>
    );
  }

  if (variant === "findings") {
    return (
      <div className="relative mx-auto mb-3 flex items-center justify-center select-none pointer-events-none">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 260 270"
          width="210"
          height="218"
          role="img"
          aria-label="Findings will appear here"
        >
          <style>{`
            .ats-f-c {
              fill: none;
              stroke: #7fbab2;
              stroke-width: 2.5;
              stroke-linecap: round;
              stroke-linejoin: round;
            }
            .ats-f-a {
              transform-box: fill-box;
              transform-origin: center;
              animation-duration: 4.8s;
              animation-iteration-count: infinite;
              animation-fill-mode: both;
            }
            .ats-f-glass { animation: ats-f-glass 4.8s cubic-bezier(.65,0,.35,1) infinite; }
            @keyframes ats-f-glass {
              0%, 6% { transform: translate(0, 0); }
              24%, 32% { transform: translate(0, 48px); }
              50%, 58% { transform: translate(0, 96px); }
              90%, 100% { transform: translate(0, 0); }
            }
            @keyframes ats-f-i0 {
              0%, 8% { opacity: 0; transform: scale(.4); }
              14% { opacity: 1; transform: scale(1.12); }
              18%, 88% { opacity: 1; transform: scale(1); }
              95%, 100% { opacity: 0; transform: scale(.9); }
            }
            @keyframes ats-f-b0 {
              0%, 8% { opacity: 0; }
              15%, 88% { opacity: 1; }
              95%, 100% { opacity: 0; }
            }
            @keyframes ats-f-i1 {
              0%, 32% { opacity: 0; transform: scale(.4); }
              38% { opacity: 1; transform: scale(1.12); }
              42%, 88% { opacity: 1; transform: scale(1); }
              95%, 100% { opacity: 0; transform: scale(.9); }
            }
            @keyframes ats-f-b1 {
              0%, 32% { opacity: 0; }
              39%, 88% { opacity: 1; }
              95%, 100% { opacity: 0; }
            }
            @keyframes ats-f-i2 {
              0%, 56% { opacity: 0; transform: scale(.4); }
              62% { opacity: 1; transform: scale(1.12); }
              66%, 88% { opacity: 1; transform: scale(1); }
              95%, 100% { opacity: 0; transform: scale(.9); }
            }
            @keyframes ats-f-b2 {
              0%, 56% { opacity: 0; }
              63%, 88% { opacity: 1; }
              95%, 100% { opacity: 0; }
            }
            @media (prefers-reduced-motion: reduce) {
              .ats-f-a, .ats-f-glass { animation: none !important; }
              .ats-f-motion { display: none; }
            }
          `}</style>
          <defs>
            <pattern id="ats-f-dots" width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.4" fill="#d8dcde" />
            </pattern>
            <radialGradient id="ats-f-fade">
              <stop offset=".4" stopColor="#fff" />
              <stop offset="1" stopColor="#000" />
            </radialGradient>
            <mask id="ats-f-m">
              <rect width="260" height="270" fill="url(#ats-f-fade)" />
            </mask>
            <filter id="ats-f-sh" x="-30%" y="-20%" width="160%" height="150%">
              <feDropShadow dx="0" dy="8" stdDeviation="9" floodColor="#1d3b37" floodOpacity=".10" />
            </filter>
          </defs>
          <rect width="260" height="270" fill="url(#ats-f-dots)" mask="url(#ats-f-m)" />
          <path className="ats-f-c" d="M34 24V10a4 4 0 0 1 4-4H52" />
          <path className="ats-f-c" d="M208 6h14a4 4 0 0 1 4 4V24" />
          <path className="ats-f-c" d="M34 236v14a4 4 0 0 0 4 4H52" />
          <path className="ats-f-c" d="M208 254h14a4 4 0 0 0 4-4V236" />
          <g>
            <rect
              x="52"
              y="24"
              width="156"
              height="212"
              rx="12"
              fill="#fff"
              stroke="#d5d9db"
              strokeWidth="1.5"
              filter="url(#ats-f-sh)"
            />
            <rect x="68" y="42" width="64" height="9" rx="4.5" fill="#4b4f52" />
            <rect x="68" y="57" width="40" height="5" rx="2.5" fill="#c3c7c9" />

            {/* Row 1 */}
            <rect x="64" y="70" width="132" height="38" rx="8" fill="#f6f7f7" />
            <rect className="ats-f-a" style={{ animationName: "ats-f-b0" }} x="64" y="70" width="132" height="38" rx="8" fill="#eef7f5" />
            <circle cx="82" cy="89" r="9" fill="#dfe2e3" />
            <g transform="translate(82 89)">
              <g className="ats-f-a" style={{ animationName: "ats-f-i0" }}>
                <circle r="9" fill="#2f8f83" />
                <path d="M-4 0l3 3 5-6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            </g>
            <rect x="99" y="81" width="78" height="6" rx="3" fill="#d0d4d6" />
            <rect x="99" y="93" width="54" height="6" rx="3" fill="#e1e3e4" />

            {/* Row 2 */}
            <rect x="64" y="118" width="132" height="38" rx="8" fill="#f6f7f7" />
            <rect className="ats-f-a" style={{ animationName: "ats-f-b1" }} x="64" y="118" width="132" height="38" rx="8" fill="#fdf5e8" />
            <circle cx="82" cy="137" r="9" fill="#dfe2e3" />
            <g transform="translate(82 137)">
              <g className="ats-f-a" style={{ animationName: "ats-f-i1" }}>
                <circle r="9" fill="#c98a2b" />
                <path d="M0-4v5M0 4.5v.1" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
              </g>
            </g>
            <rect x="99" y="129" width="66" height="6" rx="3" fill="#d0d4d6" />
            <rect x="99" y="141" width="70" height="6" rx="3" fill="#e1e3e4" />

            {/* Row 3 */}
            <rect x="64" y="166" width="132" height="38" rx="8" fill="#f6f7f7" />
            <rect className="ats-f-a" style={{ animationName: "ats-f-b2" }} x="64" y="166" width="132" height="38" rx="8" fill="#fcefee" />
            <circle cx="82" cy="185" r="9" fill="#dfe2e3" />
            <g transform="translate(82 185)">
              <g className="ats-f-a" style={{ animationName: "ats-f-i2" }}>
                <circle r="9" fill="#c9605a" />
                <path d="M-3-3l6 6M3-3l-6 6" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
              </g>
            </g>
            <rect x="99" y="177" width="84" height="6" rx="3" fill="#d0d4d6" />
            <rect x="99" y="189" width="48" height="6" rx="3" fill="#e1e3e4" />
          </g>
          <g className="ats-f-motion ats-f-glass">
            <g transform="translate(188 88)">
              <path d="M11 11l14 14" stroke="#2f8f83" strokeWidth="6" strokeLinecap="round" />
              <circle r="17" fill="#bfe3dd" fillOpacity=".3" stroke="#2f8f83" strokeWidth="3.5" />
              <path d="M-9-3a10 10 0 0 1 7-7" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          </g>
        </svg>
      </div>
    );
  }

  if (variant === "keywords") {
    const chips = [
      { x: 64, y: 74, w: 60, text: "React", cx: 75, cy: 85, tx: 94, txActive: 101, ty: 89, anim: "ats-kw-k0", missing: false },
      { x: 130, y: 74, w: 66, text: "Node.js", cx: 141, cy: 85, tx: 163, txActive: 170, ty: 89, anim: "ats-kw-k1", missing: false },
      { x: 64, y: 104, w: 76, text: "MongoDB", cx: 75, cy: 115, tx: 102, txActive: 109, ty: 119, anim: "ats-kw-k2", missing: false },
      { x: 146, y: 104, w: 50, text: "JWT", cx: 157, cy: 115, tx: 171, txActive: 178, ty: 119, anim: "ats-kw-k3", missing: false },
      { x: 64, y: 134, w: 64, text: "Docker", cx: 75, cy: 145, tx: 96, txActive: 103, ty: 149, anim: "ats-kw-k4", missing: true },
      { x: 134, y: 134, w: 58, text: "Redis", cx: 145, cy: 145, tx: 163, txActive: 170, ty: 149, anim: "ats-kw-k5", missing: false },
      { x: 64, y: 164, w: 54, text: "REST", cx: 75, cy: 175, tx: 91, txActive: 98, ty: 179, anim: "ats-kw-k6", missing: false },
      { x: 124, y: 164, w: 72, text: "AWS", cx: 135, cy: 175, tx: 160, txActive: 167, ty: 179, anim: "ats-kw-k7", missing: true },
    ];
    return (
      <div className="relative mx-auto mb-3 flex items-center justify-center select-none pointer-events-none">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 260 270"
          width="210"
          height="218"
          role="img"
          aria-label="Keyword matches will appear here"
        >
          <style>{`
            .ats-kw-c {
              fill: none;
              stroke: #7fbab2;
              stroke-width: 2.5;
              stroke-linecap: round;
              stroke-linejoin: round;
            }
            .ats-kw-a {
              transform-box: fill-box;
              transform-origin: center;
              animation-duration: 4.8s;
              animation-iteration-count: infinite;
              animation-fill-mode: both;
            }
            .ats-kw-meter {
              transform-box: fill-box;
              transform-origin: left;
              animation-name: ats-kw-meter;
              animation-timing-function: ease-out;
            }
            .ats-kw-text { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }
            @keyframes ats-kw-k0 { 0%,6%{opacity:0;transform:scale(.4)} 12%{opacity:1;transform:scale(1.12)} 16%,88%{opacity:1;transform:scale(1)} 95%,100%{opacity:0;transform:scale(.9)} }
            @keyframes ats-kw-k1 { 0%,13%{opacity:0;transform:scale(.4)} 19%{opacity:1;transform:scale(1.12)} 23%,88%{opacity:1;transform:scale(1)} 95%,100%{opacity:0;transform:scale(.9)} }
            @keyframes ats-kw-k2 { 0%,20%{opacity:0;transform:scale(.4)} 26%{opacity:1;transform:scale(1.12)} 30%,88%{opacity:1;transform:scale(1)} 95%,100%{opacity:0;transform:scale(.9)} }
            @keyframes ats-kw-k3 { 0%,27%{opacity:0;transform:scale(.4)} 33%{opacity:1;transform:scale(1.12)} 37%,88%{opacity:1;transform:scale(1)} 95%,100%{opacity:0;transform:scale(.9)} }
            @keyframes ats-kw-k4 { 0%,34%{opacity:0;transform:scale(.4)} 40%{opacity:1;transform:scale(1.12)} 44%,88%{opacity:1;transform:scale(1)} 95%,100%{opacity:0;transform:scale(.9)} }
            @keyframes ats-kw-k5 { 0%,41%{opacity:0;transform:scale(.4)} 47%{opacity:1;transform:scale(1.12)} 51%,88%{opacity:1;transform:scale(1)} 95%,100%{opacity:0;transform:scale(.9)} }
            @keyframes ats-kw-k6 { 0%,48%{opacity:0;transform:scale(.4)} 54%{opacity:1;transform:scale(1.12)} 58%,88%{opacity:1;transform:scale(1)} 95%,100%{opacity:0;transform:scale(.9)} }
            @keyframes ats-kw-k7 { 0%,55%{opacity:0;transform:scale(.4)} 61%{opacity:1;transform:scale(1.12)} 65%,88%{opacity:1;transform:scale(1)} 95%,100%{opacity:0;transform:scale(.9)} }
            @keyframes ats-kw-meter { 0%,8%{transform:scaleX(0)} 66%,88%{transform:scaleX(.75)} 96%,100%{transform:scaleX(0)} }
            @media (prefers-reduced-motion: reduce) {
              .ats-kw-a, .ats-kw-meter { animation: none !important; }
            }
          `}</style>
          <defs>
            <pattern id="ats-kw-dots" width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.4" fill="#d8dcde" />
            </pattern>
            <radialGradient id="ats-kw-fade">
              <stop offset=".4" stopColor="#fff" />
              <stop offset="1" stopColor="#000" />
            </radialGradient>
            <mask id="ats-kw-m">
              <rect width="260" height="270" fill="url(#ats-kw-fade)" />
            </mask>
            <filter id="ats-kw-sh" x="-30%" y="-20%" width="160%" height="150%">
              <feDropShadow dx="0" dy="8" stdDeviation="9" floodColor="#1d3b37" floodOpacity=".10" />
            </filter>
          </defs>
          <rect width="260" height="270" fill="url(#ats-kw-dots)" mask="url(#ats-kw-m)" />
          <path className="ats-kw-c" d="M34 24V10a4 4 0 0 1 4-4H52" />
          <path className="ats-kw-c" d="M208 6h14a4 4 0 0 1 4 4V24" />
          <path className="ats-kw-c" d="M34 236v14a4 4 0 0 0 4 4H52" />
          <path className="ats-kw-c" d="M208 254h14a4 4 0 0 0 4-4V236" />
          <g>
            <rect
              x="52"
              y="24"
              width="156"
              height="212"
              rx="12"
              fill="#fff"
              stroke="#d5d9db"
              strokeWidth="1.5"
              filter="url(#ats-kw-sh)"
            />
            <rect x="68" y="42" width="64" height="9" rx="4.5" fill="#4b4f52" />
            <rect x="68" y="57" width="40" height="5" rx="2.5" fill="#c3c7c9" />
            {chips.map((chip) => (
              <g key={chip.text}>
                <rect x={chip.x} y={chip.y} width={chip.w} height="22" rx="7" fill="#f3f5f5" />
                <text
                  className="ats-kw-text"
                  x={chip.tx}
                  y={chip.ty}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill="#a3aaad"
                >
                  {chip.text}
                </text>
                <g className="ats-kw-a" style={{ animationName: chip.anim }}>
                  <rect
                    x={chip.x}
                    y={chip.y}
                    width={chip.w}
                    height="22"
                    rx="7"
                    fill={chip.missing ? "#fdf5e8" : "#eef7f5"}
                  />
                  <g transform={`translate(${chip.cx} ${chip.cy})`}>
                    <circle r="6" fill={chip.missing ? "#c98a2b" : "#2f8f83"} />
                    {chip.missing ? (
                      <path d="M-3 0h6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
                    ) : (
                      <g transform="scale(.7)">
                        <path
                          d="M-4 0l3 3 5-6"
                          fill="none"
                          stroke="#fff"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    )}
                  </g>
                  <text
                    className="ats-kw-text"
                    x={chip.txActive}
                    y={chip.ty}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fill={chip.missing ? "#8a5a16" : "#1f5f56"}
                  >
                    {chip.text}
                  </text>
                </g>
              </g>
            ))}
            <rect x="68" y="208" width="124" height="7" rx="3.5" fill="#e6eaea" />
            <rect className="ats-kw-a ats-kw-meter" x="68" y="208" width="124" height="7" rx="3.5" fill="#2f8f83" />
          </g>
        </svg>
      </div>
    );
  }

  if (variant === "vault") {
    return (
      <div className="mx-auto mb-4 w-[160px] h-[118px] flex items-center justify-center select-none pointer-events-none">
        <svg width="160" height="118" viewBox="0 0 112 82" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="18" y="12" width="64" height="58" rx="5" fill="#fafafa" stroke="#e4e4e7" strokeWidth="1.2" />
          <g>
            <rect x="28" y="18" width="64" height="56" rx="5" fill="#ffffff" stroke="#d4d4d8" strokeWidth="1.2" />
            <rect x="37" y="28" width="22" height="3.5" rx="1.5" fill="#18181b" fillOpacity="0.75" />
            <rect x="37" y="36" width="44" height="2.5" rx="1.2" fill="#e4e4e7" />
            <rect x="37" y="42" width="38" height="2.5" rx="1.2" fill="#e4e4e7" />
            <rect x="37" y="52" width="16" height="2.5" rx="1.2" fill="#0f766e" fillOpacity="0.65" />
            <rect x="37" y="58" width="42" height="2.5" rx="1.2" fill="#d4d4d8" />
            <m.circle
              cx="83"
              cy="29"
              r="3"
              fill="#0f766e"
              fillOpacity="0.16"
              stroke="#0f766e"
              strokeWidth="1.2"
              animate={{ scale: [1, 1.25, 1], opacity: [0.6, 1, 0.6] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
            />
          </g>
        </svg>
      </div>
    );
  }

  if (variant === "links") {
    return (
      <div className="mx-auto mb-3.5 w-[144px] h-[90px] flex items-center justify-center select-none pointer-events-none">
        <svg width="144" height="90" viewBox="0 0 104 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect x="10" y="14" width="28" height="36" rx="4" fill="#ffffff" stroke="#d4d4d8" strokeWidth="1.2" />
          <rect x="15" y="22" width="14" height="2.5" rx="1" fill="#0f766e" fillOpacity="0.6" />
          <rect x="15" y="28" width="18" height="2.5" rx="1" fill="#e4e4e7" />
          <rect x="15" y="34" width="15" height="2.5" rx="1" fill="#e4e4e7" />

          <rect x="66" y="14" width="28" height="36" rx="4" fill="#ffffff" stroke="#d4d4d8" strokeWidth="1.2" />
          <rect x="71" y="22" width="16" height="2.5" rx="1" fill="#71717a" fillOpacity="0.5" />
          <rect x="71" y="28" width="18" height="2.5" rx="1" fill="#e4e4e7" />
          <rect x="71" y="34" width="13" height="2.5" rx="1" fill="#e4e4e7" />

          <m.path
            d="M38 32H66"
            stroke="#0f766e"
            strokeWidth="1.3"
            strokeDasharray="3 3"
            strokeLinecap="round"
            animate={{ strokeDashoffset: [0, -12] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }}
          />
          <circle cx="52" cy="32" r="4" fill="#ffffff" stroke="#0f766e" strokeWidth="1.2" />
          <circle cx="52" cy="32" r="1.5" fill="#0f766e" />
        </svg>
      </div>
    );
  }

  return (
    <div className="mx-auto mb-3.5 w-[124px] h-[90px] flex items-center justify-center select-none pointer-events-none">
      <svg width="124" height="90" viewBox="0 0 88 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="20" y="8" width="48" height="48" rx="6" fill="#fafafa" stroke="#e4e4e7" strokeWidth="1.2" />
        <m.circle
          cx="44"
          cy="32"
          r="12"
          stroke="#0f766e"
          strokeOpacity="0.3"
          strokeWidth="1.2"
          animate={{ scale: [1, 1.08, 1], opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
        />
        <path
          d="M39 32.5L42.5 36L49.5 28.5"
          stroke="#0f766e"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
