type JobsIllustrationVariant = "idle" | "searching";

interface Props {
  variant?: JobsIllustrationVariant;
}

/**
 * Anchored SVG illustration for Job Search empty and live-portal scanning states.
 * Keeps the outer card and corner brackets stationary while animating inner match signals.
 */
export default function JobsEmptyIllustration({ variant = "idle" }: Props) {
  if (variant === "searching") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 260 270"
        width="260"
        height="270"
        role="img"
        aria-label="Searching live job portals"
        className="jobs-empty-svg"
      >
        <style>{`
          .jobs-beam{animation:jobsSweep 3.8s infinite}
          .jobs-row{opacity:0;animation:jobsRowIn 3.8s ease-out infinite}
          .jobs-r1{animation-delay:.45s}
          .jobs-r2{animation-delay:1.15s}
          .jobs-r3{animation-delay:1.85s}
          @keyframes jobsSweep{
            0%{transform:translateY(24px);opacity:0}
            8%{transform:translateY(24px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.25,1)}
            70%{transform:translateY(236px);opacity:1}
            80%,100%{transform:translateY(236px);opacity:0}
          }
          @keyframes jobsRowIn{
            0%{opacity:0;transform:translateX(-3px)}
            14%,82%{opacity:1;transform:translateX(0)}
            94%,100%{opacity:0;transform:translateX(0)}
          }
          @media (prefers-reduced-motion:reduce){
            .jobs-beam,.jobs-row{animation:none!important}
            .jobs-row{opacity:1}
            .jobs-beam{display:none}
          }
        `}</style>
        <defs>
          <linearGradient id="jobs-trail" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3a9d90" stopOpacity="0" />
            <stop offset="1" stopColor="#3a9d90" stopOpacity=".22" />
          </linearGradient>
          <linearGradient id="jobs-line">
            <stop offset="0" stopColor="#2f8f83" stopOpacity="0" />
            <stop offset=".5" stopColor="#2f8f83" />
            <stop offset="1" stopColor="#2f8f83" stopOpacity="0" />
          </linearGradient>
          <pattern id="jobs-dots-s" width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.4" fill="#d8dcde" />
          </pattern>
          <radialGradient id="jobs-fade-s">
            <stop offset=".4" stopColor="#fff" />
            <stop offset="1" stopColor="#000" />
          </radialGradient>
          <mask id="jobs-mask-s">
            <rect width="260" height="270" fill="url(#jobs-fade-s)" />
          </mask>
          <clipPath id="jobs-card-clip">
            <rect x="44" y="24" width="172" height="212" rx="12" />
          </clipPath>
          <filter id="jobs-sh-s" x="-30%" y="-20%" width="160%" height="150%">
            <feDropShadow dx="0" dy="8" stdDeviation="9" floodColor="#1d3b37" floodOpacity=".10" />
          </filter>
        </defs>

        <rect width="260" height="270" fill="url(#jobs-dots-s)" mask="url(#jobs-mask-s)" />
        <path d="M28 24V10a4 4 0 0 1 4-4h14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M214 6h14a4 4 0 0 1 4 4v14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M28 236v14a4 4 0 0 0 4 4h14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M214 254h14a4 4 0 0 0 4-4v-14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        <g>
          <rect x="44" y="24" width="172" height="212" rx="12" fill="#fff" stroke="#d5d9db" strokeWidth="1.5" filter="url(#jobs-sh-s)" />
          <rect x="60" y="42" width="140" height="22" rx="6" fill="#f3f5f5" />
          <circle cx="72" cy="53" r="4" fill="none" stroke="#2f8f83" strokeWidth="1.6" />
          <rect x="82" y="50" width="70" height="6" rx="3" fill="#b4d7d2" />

          {/* Base skeleton rows */}
          <rect x="60" y="76" width="140" height="40" rx="7" fill="#f7f8f8" />
          <rect x="70" y="86" width="20" height="20" rx="5" fill="#e2e6e7" />
          <rect x="98" y="87" width="72" height="6" rx="3" fill="#d0d4d6" />
          <rect x="98" y="98" width="48" height="5" rx="2.5" fill="#e1e3e4" />

          <rect x="60" y="126" width="140" height="40" rx="7" fill="#f7f8f8" />
          <rect x="70" y="136" width="20" height="20" rx="5" fill="#e2e6e7" />
          <rect x="98" y="137" width="80" height="6" rx="3" fill="#d0d4d6" />
          <rect x="98" y="148" width="54" height="5" rx="2.5" fill="#e1e3e4" />

          <rect x="60" y="176" width="140" height="40" rx="7" fill="#f7f8f8" />
          <rect x="70" y="186" width="20" height="20" rx="5" fill="#e2e6e7" />
          <rect x="98" y="187" width="66" height="6" rx="3" fill="#d0d4d6" />
          <rect x="98" y="198" width="50" height="5" rx="2.5" fill="#e1e3e4" />

          {/* Animated highlighted matches */}
          <g className="jobs-row jobs-r1">
            <rect x="60" y="76" width="140" height="40" rx="7" fill="#eef7f5" stroke="#bfe0db" strokeWidth="1" />
            <rect x="70" y="86" width="20" height="20" rx="5" fill="#2f8f83" />
            <rect x="98" y="87" width="72" height="6" rx="3" fill="#1f5f56" />
            <rect x="98" y="98" width="48" height="5" rx="2.5" fill="#63a89f" />
          </g>
          <g className="jobs-row jobs-r2">
            <rect x="60" y="126" width="140" height="40" rx="7" fill="#eef7f5" stroke="#bfe0db" strokeWidth="1" />
            <rect x="70" y="136" width="20" height="20" rx="5" fill="#2f8f83" />
            <rect x="98" y="137" width="80" height="6" rx="3" fill="#1f5f56" />
            <rect x="98" y="148" width="54" height="5" rx="2.5" fill="#63a89f" />
          </g>
          <g className="jobs-row jobs-r3">
            <rect x="60" y="176" width="140" height="40" rx="7" fill="#eef7f5" stroke="#bfe0db" strokeWidth="1" />
            <rect x="70" y="186" width="20" height="20" rx="5" fill="#2f8f83" />
            <rect x="98" y="187" width="66" height="6" rx="3" fill="#1f5f56" />
            <rect x="98" y="198" width="50" height="5" rx="2.5" fill="#63a89f" />
          </g>

          <g clipPath="url(#jobs-card-clip)">
            <g className="jobs-beam">
              <rect x="44" y="-44" width="172" height="44" fill="url(#jobs-trail)" />
              <rect x="44" y="-1" width="172" height="2" fill="url(#jobs-line)" />
            </g>
          </g>
        </g>
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 260 270"
      width="260"
      height="270"
      role="img"
      aria-label="Job search workspace ready"
      className="jobs-empty-svg"
    >
      <style>{`
        .jobs-card-dot{animation:jobsPulse 4.6s ease-in-out infinite}
        .jobs-card-dot2{animation:jobsPulse 4.6s ease-in-out infinite .8s}
        .jobs-card-dot3{animation:jobsPulse 4.6s ease-in-out infinite 1.6s}
        .jobs-caret{animation:jobsCaret 1.2s steps(2,end) infinite}
        @keyframes jobsPulse{
          0%,15%{opacity:.35;transform:scale(.96)}
          35%,60%{opacity:1;transform:scale(1)}
          85%,100%{opacity:.35;transform:scale(.96)}
        }
        @keyframes jobsCaret{
          0%,100%{opacity:1}
          50%{opacity:0}
        }
        @media (prefers-reduced-motion:reduce){
          .jobs-card-dot,.jobs-card-dot2,.jobs-card-dot3,.jobs-caret{animation:none!important}
        }
      `}</style>
      <defs>
        <pattern id="jobs-dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.4" fill="#d8dcde" />
        </pattern>
        <radialGradient id="jobs-fade">
          <stop offset=".4" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <mask id="jobs-mask">
          <rect width="260" height="270" fill="url(#jobs-fade)" />
        </mask>
        <filter id="jobs-sh" x="-30%" y="-20%" width="160%" height="150%">
          <feDropShadow dx="0" dy="8" stdDeviation="9" floodColor="#1d3b37" floodOpacity=".10" />
        </filter>
      </defs>

      <rect width="260" height="270" fill="url(#jobs-dots)" mask="url(#jobs-mask)" />
      <path d="M28 24V10a4 4 0 0 1 4-4h14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M214 6h14a4 4 0 0 1 4 4v14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M28 236v14a4 4 0 0 0 4 4h14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M214 254h14a4 4 0 0 0 4-4v-14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      <g>
        <rect x="44" y="24" width="172" height="212" rx="12" fill="#fff" stroke="#d5d9db" strokeWidth="1.5" filter="url(#jobs-sh)" />

        {/* Search input header inside card */}
        <rect x="60" y="42" width="140" height="24" rx="6" fill="#f6f7f7" stroke="#e4e7e8" strokeWidth="1" />
        <circle cx="73" cy="54" r="4.2" fill="none" stroke="#2f8f83" strokeWidth="1.6" />
        <path d="M76.5 57.5l2.5 2.5" stroke="#2f8f83" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="85" y="51" width="54" height="6" rx="3" fill="#4b4f52" />
        <rect className="jobs-caret" x="142" y="49" width="1.5" height="10" rx=".75" fill="#2f8f83" />

        {/* Row 1 */}
        <g className="jobs-card-dot">
          <rect x="60" y="80" width="140" height="40" rx="7" fill="#f6f7f7" />
          <rect x="70" y="90" width="18" height="18" rx="4" fill="#dfecea" />
          <circle cx="79" cy="99" r="3.5" fill="#2f8f83" />
          <rect x="96" y="91" width="66" height="6" rx="3" fill="#7c8487" />
          <rect x="96" y="102" width="44" height="5" rx="2.5" fill="#c3c7c9" />
          <rect x="170" y="94" width="20" height="10" rx="4" fill="#e6f2f0" />
        </g>

        {/* Row 2 */}
        <g className="jobs-card-dot2">
          <rect x="60" y="130" width="140" height="40" rx="7" fill="#f6f7f7" />
          <rect x="70" y="140" width="18" height="18" rx="4" fill="#dfecea" />
          <circle cx="79" cy="149" r="3.5" fill="#2f8f83" />
          <rect x="96" y="141" width="76" height="6" rx="3" fill="#7c8487" />
          <rect x="96" y="152" width="50" height="5" rx="2.5" fill="#c3c7c9" />
          <rect x="170" y="144" width="20" height="10" rx="4" fill="#e6f2f0" />
        </g>

        {/* Row 3 */}
        <g className="jobs-card-dot3">
          <rect x="60" y="180" width="140" height="40" rx="7" fill="#f6f7f7" />
          <rect x="70" y="190" width="18" height="18" rx="4" fill="#dfecea" />
          <circle cx="79" cy="199" r="3.5" fill="#2f8f83" />
          <rect x="96" y="191" width="58" height="6" rx="3" fill="#7c8487" />
          <rect x="96" y="202" width="40" height="5" rx="2.5" fill="#c3c7c9" />
          <rect x="170" y="194" width="20" height="10" rx="4" fill="#e6f2f0" />
        </g>
      </g>
    </svg>
  );
}
