/**
 * Anchored SVG illustration for the Applications / Job Tracker empty state.
 * Outer card and corner brackets stay stationary while inner pipeline stage cards animate.
 */
export default function AppsEmptyIllustration() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 260 270"
      width="260"
      height="270"
      role="img"
      aria-label="Application pipeline ready"
      className="apps-empty-svg"
    >
      <style>{`
        .apps-card-move{animation:appsMove 5.2s cubic-bezier(.65,0,.35,1) infinite}
        .apps-dot-1{animation:appsLit1 5.2s ease-out infinite}
        .apps-dot-2{animation:appsLit2 5.2s ease-out infinite}
        .apps-dot-3{animation:appsLit3 5.2s ease-out infinite}
        @keyframes appsMove{
          0%,14%{transform:translate(0,0)}
          32%,48%{transform:translate(50px,0)}
          66%,86%{transform:translate(100px,0)}
          95%,100%{transform:translate(0,0)}
        }
        @keyframes appsLit1{
          0%,20%{opacity:1}
          34%,90%{opacity:.4}
          100%{opacity:1}
        }
        @keyframes appsLit2{
          0%,26%{opacity:.3}
          36%,54%{opacity:1}
          68%,100%{opacity:.3}
        }
        @keyframes appsLit3{
          0%,60%{opacity:.3}
          70%,88%{opacity:1}
          96%,100%{opacity:.3}
        }
        @media (prefers-reduced-motion:reduce){
          .apps-card-move,.apps-dot-1,.apps-dot-2,.apps-dot-3{animation:none!important}
        }
      `}</style>
      <defs>
        <pattern id="apps-dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.4" fill="#d8dcde" />
        </pattern>
        <radialGradient id="apps-fade">
          <stop offset=".4" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <mask id="apps-mask">
          <rect width="260" height="270" fill="url(#apps-fade)" />
        </mask>
        <filter id="apps-sh" x="-30%" y="-20%" width="160%" height="150%">
          <feDropShadow dx="0" dy="8" stdDeviation="9" floodColor="#1d3b37" floodOpacity=".10" />
        </filter>
      </defs>

      <rect width="260" height="270" fill="url(#apps-dots)" mask="url(#apps-mask)" />
      <path d="M24 24V10a4 4 0 0 1 4-4h14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M218 6h14a4 4 0 0 1 4 4v14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 236v14a4 4 0 0 0 4 4h14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M218 254h14a4 4 0 0 0 4-4v-14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      <g>
        <rect x="40" y="24" width="180" height="212" rx="12" fill="#fff" stroke="#d5d9db" strokeWidth="1.5" filter="url(#apps-sh)" />

        {/* Board top title lines */}
        <rect x="56" y="42" width="54" height="7" rx="3.5" fill="#4b4f52" />
        <rect x="172" y="42" width="32" height="7" rx="3.5" fill="#e2e6e7" />
        <path d="M56 60H204" stroke="#eceeef" strokeWidth="1.2" />

        {/* 3 Kanban columns */}
        <rect x="56" y="72" width="44" height="146" rx="6" fill="#f7f8f8" />
        <circle className="apps-dot-1" cx="65" cy="83" r="3" fill="#71717a" />
        <rect x="72" y="80.5" width="20" height="5" rx="2.5" fill="#c3c7c9" />

        <rect x="108" y="72" width="44" height="146" rx="6" fill="#f7f8f8" />
        <circle className="apps-dot-2" cx="117" cy="83" r="3" fill="#0f766e" />
        <rect x="124" y="80.5" width="20" height="5" rx="2.5" fill="#9ecbc5" />

        <rect x="160" y="72" width="44" height="146" rx="6" fill="#f7f8f8" />
        <circle className="apps-dot-3" cx="169" cy="83" r="3" fill="#0f766e" />
        <rect x="176" y="80.5" width="20" height="5" rx="2.5" fill="#9ecbc5" />

        {/* Static placeholder cards */}
        <rect x="61" y="136" width="34" height="28" rx="4" fill="#fff" stroke="#e2e5e6" strokeWidth="1" />
        <rect x="66" y="143" width="22" height="4" rx="2" fill="#d0d4d6" />
        <rect x="66" y="151" width="14" height="3.5" rx="1.75" fill="#e4e6e7" />

        <rect x="113" y="136" width="34" height="28" rx="4" fill="#fff" stroke="#e2e5e6" strokeWidth="1" />
        <rect x="118" y="143" width="24" height="4" rx="2" fill="#d0d4d6" />
        <rect x="118" y="151" width="16" height="3.5" rx="1.75" fill="#e4e6e7" />

        {/* Active card moving across pipeline */}
        <g className="apps-card-move">
          <rect x="60" y="96" width="36" height="32" rx="5" fill="#eef7f5" stroke="#2f8f83" strokeWidth="1.2" />
          <rect x="65" y="103" width="24" height="4.5" rx="2.25" fill="#1f5f56" />
          <rect x="65" y="111" width="16" height="3.5" rx="1.75" fill="#63a89f" />
          <rect x="65" y="119" width="12" height="3" rx="1.5" fill="#9ecbc5" />
        </g>
      </g>
    </svg>
  );
}
