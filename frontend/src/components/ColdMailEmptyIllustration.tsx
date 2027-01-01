type ColdMailIllustrationVariant = "idle" | "csv";

interface Props {
  variant?: ColdMailIllustrationVariant;
}

/**
 * Anchored SVG illustrations for Cold Mail empty/draft-pending and CSV import states.
 */
export default function ColdMailEmptyIllustration({ variant = "idle" }: Props) {
  if (variant === "csv") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 260 270"
        width="260"
        height="270"
        role="img"
        aria-label="CSV bulk import preview"
        className="cm-empty-svg"
      >
        <style>{`
          .cm-csv-beam{animation:cmCsvSweep 4.2s infinite}
          .cm-csv-lit{opacity:0;animation:cmCsvLit 4.2s ease-out infinite}
          .cm-csv-1{animation-delay:.7s}
          .cm-csv-2{animation-delay:1.25s}
          .cm-csv-3{animation-delay:1.8s}
          @keyframes cmCsvSweep{
            0%{transform:translateY(24px);opacity:0}
            8%{transform:translateY(24px);opacity:1;animation-timing-function:cubic-bezier(.45,0,.25,1)}
            68%{transform:translateY(236px);opacity:1}
            78%,100%{transform:translateY(236px);opacity:0}
          }
          @keyframes cmCsvLit{
            0%{opacity:0;transform:scale(.8)}
            14%,82%{opacity:1;transform:scale(1)}
            94%,100%{opacity:0;transform:scale(.95)}
          }
          @media (prefers-reduced-motion:reduce){
            .cm-csv-beam,.cm-csv-lit{animation:none!important}
            .cm-csv-beam{display:none}
            .cm-csv-lit{opacity:1}
          }
        `}</style>
        <defs>
          <linearGradient id="cm-csv-trail" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3a9d90" stopOpacity="0" />
            <stop offset="1" stopColor="#3a9d90" stopOpacity=".22" />
          </linearGradient>
          <linearGradient id="cm-csv-line">
            <stop offset="0" stopColor="#2f8f83" stopOpacity="0" />
            <stop offset=".5" stopColor="#2f8f83" />
            <stop offset="1" stopColor="#2f8f83" stopOpacity="0" />
          </linearGradient>
          <pattern id="cm-dots-csv" width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.4" fill="#d8dcde" />
          </pattern>
          <radialGradient id="cm-fade-csv">
            <stop offset=".4" stopColor="#fff" />
            <stop offset="1" stopColor="#000" />
          </radialGradient>
          <mask id="cm-mask-csv">
            <rect width="260" height="270" fill="url(#cm-fade-csv)" />
          </mask>
          <clipPath id="cm-card-csv">
            <rect x="44" y="24" width="172" height="212" rx="12" />
          </clipPath>
          <filter id="cm-sh-csv" x="-30%" y="-20%" width="160%" height="150%">
            <feDropShadow dx="0" dy="8" stdDeviation="9" floodColor="#1d3b37" floodOpacity=".10" />
          </filter>
        </defs>

        <rect width="260" height="270" fill="url(#cm-dots-csv)" mask="url(#cm-mask-csv)" />
        <path d="M28 24V10a4 4 0 0 1 4-4h14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M214 6h14a4 4 0 0 1 4 4v14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M28 236v14a4 4 0 0 0 4 4h14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M214 254h14a4 4 0 0 0 4-4v-14" fill="none" stroke="#7fbab2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        <g>
          <rect x="44" y="24" width="172" height="212" rx="12" fill="#fff" stroke="#d5d9db" strokeWidth="1.5" filter="url(#cm-sh-csv)" />
          <rect x="62" y="44" width="54" height="8" rx="4" fill="#4b4f52" />
          <rect x="122" y="44" width="38" height="8" rx="4" fill="#d0d4d6" />
          <rect x="166" y="44" width="32" height="8" rx="4" fill="#9ecbc5" />
          <path d="M62 64H198" stroke="#e8ebeb" strokeWidth="1.2" />

          <rect x="62" y="78" width="136" height="36" rx="6" fill="#f6f7f7" />
          <rect x="72" y="88" width="52" height="5" rx="2.5" fill="#7c8487" />
          <rect x="72" y="99" width="84" height="4.5" rx="2.2" fill="#c3c7c9" />
          <g className="cm-csv-lit cm-csv-1" transform="translate(182 96)">
            <circle r="7" fill="#2f8f83" />
            <path d="M-3 0l2 2 4-4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </g>

          <rect x="62" y="124" width="136" height="36" rx="6" fill="#f6f7f7" />
          <rect x="72" y="134" width="60" height="5" rx="2.5" fill="#7c8487" />
          <rect x="72" y="145" width="76" height="4.5" rx="2.2" fill="#c3c7c9" />
          <g className="cm-csv-lit cm-csv-2" transform="translate(182 142)">
            <circle r="7" fill="#2f8f83" />
            <path d="M-3 0l2 2 4-4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </g>

          <rect x="62" y="170" width="136" height="36" rx="6" fill="#f6f7f7" />
          <rect x="72" y="180" width="46" height="5" rx="2.5" fill="#7c8487" />
          <rect x="72" y="191" width="80" height="4.5" rx="2.2" fill="#c3c7c9" />
          <g className="cm-csv-lit cm-csv-3" transform="translate(182 188)">
            <circle r="7" fill="#2f8f83" />
            <path d="M-3 0l2 2 4-4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </g>

          <g clipPath="url(#cm-card-csv)">
            <g className="cm-csv-beam">
              <rect x="44" y="-44" width="172" height="44" fill="url(#cm-csv-trail)" />
              <rect x="44" y="-1" width="172" height="2" fill="url(#cm-csv-line)" />
            </g>
          </g>
        </g>
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 320 260"
      width="320"
      height="260"
      role="img"
      aria-label="A cold email being written, sealed and sent"
      className="cm-empty-mail-svg"
    >
      <style>{`
        .cm-mail-svg text{font:9px ui-sans-serif,system-ui,sans-serif}
        .cm-c{transform-box:fill-box;transform-origin:right;transform:scaleX(0)}
        .cm-flap{transform-origin:160px 130px}
        .cm-back{transform:scaleY(-1)}.cm-front{transform:scaleY(0)}
        .cm-c,.cm-letter,.cm-flap,.cm-send-grp{animation-duration:9.0s;animation-iteration-count:infinite;animation-timing-function:cubic-bezier(.6,0,.3,1)}
        .cm-c{animation-timing-function:linear}
        .cm-letter{animation-name:cmLetter}.cm-back{animation-name:cmBack}.cm-front{animation-name:cmFront}.cm-send-grp{animation-name:cmSend}
        .cm-c0{animation-name:cmC0}@keyframes cmC0{0%{transform:scaleX(1)}4%{transform:scaleX(1)}11%{transform:scaleX(0)}92%{transform:scaleX(0)}93%{transform:scaleX(1)}100%{transform:scaleX(1)}}
        .cm-c1{animation-name:cmC1}@keyframes cmC1{0%{transform:scaleX(1)}13%{transform:scaleX(1)}21%{transform:scaleX(0)}92%{transform:scaleX(0)}93%{transform:scaleX(1)}100%{transform:scaleX(1)}}
        .cm-c2{animation-name:cmC2}@keyframes cmC2{0%{transform:scaleX(1)}22%{transform:scaleX(1)}31%{transform:scaleX(0)}92%{transform:scaleX(0)}93%{transform:scaleX(1)}100%{transform:scaleX(1)}}
        .cm-c3{animation-name:cmC3}@keyframes cmC3{0%{transform:scaleX(1)}33%{transform:scaleX(1)}41%{transform:scaleX(0)}92%{transform:scaleX(0)}93%{transform:scaleX(1)}100%{transform:scaleX(1)}}
        .cm-c4{animation-name:cmC4}@keyframes cmC4{0%{transform:scaleX(1)}42%{transform:scaleX(1)}50%{transform:scaleX(0)}92%{transform:scaleX(0)}93%{transform:scaleX(1)}100%{transform:scaleX(1)}}
        @keyframes cmLetter{0%{transform:translateY(0)}56%{transform:translateY(0)}66%{transform:translateY(102px)}92%{transform:translateY(102px)}93%{transform:translateY(0)}100%{transform:translateY(0)}}
        @keyframes cmBack{0%{transform:scaleY(-1)}66%{transform:scaleY(-1)}70%{transform:scaleY(0)}92%{transform:scaleY(0)}93%{transform:scaleY(-1)}100%{transform:scaleY(-1)}}
        @keyframes cmFront{0%{transform:scaleY(0)}70%{transform:scaleY(0)}74%{transform:scaleY(1)}92%{transform:scaleY(1)}93%{transform:scaleY(0)}100%{transform:scaleY(0)}}
        @keyframes cmSend{0%{transform:translate(0,0);opacity:1}77%{transform:translate(0,0);opacity:1}80%{transform:translate(-9px,2px);opacity:1}89%{transform:translate(120px,-34px);opacity:0}92%{transform:translate(0,12px);opacity:0}100%{transform:translate(0,0);opacity:1}}
        @media (prefers-reduced-motion:reduce){.cm-mail-svg *{animation:none!important}.cm-c{transform:scaleX(0)}}
      `}</style>
      <defs>
        <clipPath id="cm-mail-inside">
          <rect x="0" y="0" width="320" height="231" />
        </clipPath>
      </defs>
      <g className="cm-mail-svg">
        <path d="M76 244H244" stroke="#d5dddc" strokeWidth="2" strokeLinecap="round" />
        <g className="cm-send-grp" strokeLinejoin="round">
          <rect x="70" y="130" width="180" height="102" rx="3" fill="#0b5953" />
          <path className="cm-flap cm-back" d="M70 130L160 192L250 130Z" fill="#0b5953" />
          <g clipPath="url(#cm-mail-inside)">
            <g className="cm-letter">
              <rect x="90" y="36" width="140" height="160" rx="3" fill="#fff" stroke="#c9d3d2" />
              <text x="104" y="58" fill="#1f2a2a" fontWeight="600">
                Hi Priya,
              </text>
              <rect className="cm-c cm-c0" x="102" y="48" width="118" height="13" fill="#fff" />
              <text x="104" y="76" fill="#4b5858" fontWeight="400">
                I saw your team is
              </text>
              <rect className="cm-c cm-c1" x="102" y="66" width="118" height="13" fill="#fff" />
              <text x="104" y="89" fill="#0f766e" fontWeight="600">
                hiring React devs.
              </text>
              <rect className="cm-c cm-c2" x="102" y="79" width="118" height="13" fill="#fff" />
              <text x="104" y="107" fill="#4b5858" fontWeight="400">
                I've built with it, and
              </text>
              <rect className="cm-c cm-c3" x="102" y="97" width="118" height="13" fill="#fff" />
              <text x="104" y="120" fill="#4b5858" fontWeight="400">
                I'd love to talk.
              </text>
              <rect className="cm-c cm-c4" x="102" y="110" width="118" height="13" fill="#fff" />
            </g>
          </g>
          <path
            d="M70 130L160 190L250 130V229q0 3-3 3H73q-3 0-3-3Z"
            fill="#0f766e"
          />
          <path
            d="M71 231L137 175M249 231L183 175"
            stroke="#0b5953"
            strokeWidth="1.5"
            fill="none"
          />
          <path className="cm-flap cm-front" d="M70 130L160 192L250 130Z" fill="#14857b" />
        </g>
      </g>
    </svg>
  );
}
