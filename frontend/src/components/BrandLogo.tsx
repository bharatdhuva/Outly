import { Send } from "lucide-react";
import { Link } from "react-router-dom";

export function BrandLogo({ className = "", to = "/" }: { className?: string; to?: string }) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-[9px] no-underline select-none hover:opacity-80 transition-opacity duration-150 ${className}`}
      aria-label="Outly home"
    >
      <span
        className="grid place-items-center w-[30px] h-[30px] rounded-[9px] text-white shrink-0"
        style={{
          background: "linear-gradient(135deg, #16b0a0 0%, #0d8579 100%)",
          boxShadow: "0 3px 10px rgba(17, 155, 141, 0.28)",
        }}
      >
        <Send size={15} strokeWidth={2} />
      </span>
      <span style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: 18, fontWeight: 700, letterSpacing: '-0.03em', color: '#151716', lineHeight: 1 }}>Outly</span>
    </Link>
  );
}

