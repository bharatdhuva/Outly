import { useState } from "react";

function PixelCloudSvg({ width, height }: { width: number; height: number }) {
  return (
    <svg
      viewBox="0 0 24 10"
      width={width}
      height={height}
      shapeRendering="crispEdges"
      aria-hidden="true"
      style={{ display: "block", width: "100%", height: "100%" }}
    >
      <rect x="0" y="6" width="24" height="4" fill="#cfe8f9" />
      <rect x="3" y="4" width="18" height="2" fill="#cfe8f9" />
      <rect x="0" y="5" width="24" height="4" fill="#ffffff" />
      <rect x="3" y="3" width="17" height="3" fill="#ffffff" />
      <rect x="6" y="1" width="9" height="3" fill="#ffffff" />
      <rect x="15" y="2" width="4" height="2" fill="#ffffff" />
    </svg>
  );
}

function PixelBoatSvg() {
  return (
    <svg
      viewBox="0 0 16 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
      style={{ display: "block", width: "100%", height: "100%" }}
    >
      <rect x="7" y="1" width="1" height="7" fill="#dceefa" />
      <rect x="8" y="1" width="2" height="1" fill="#ffffff" />
      <rect x="8" y="2" width="3" height="1" fill="#ffffff" />
      <rect x="8" y="3" width="4" height="1" fill="#ffffff" />
      <rect x="8" y="4" width="5" height="1" fill="#ffffff" />
      <rect x="8" y="5" width="6" height="2" fill="#ffffff" />
      <rect x="4" y="4" width="3" height="3" fill="#eef8ff" />
      <rect x="5" y="3" width="2" height="1" fill="#eef8ff" />
      <rect x="1" y="8" width="14" height="1" fill="#ffffff" />
      <rect x="2" y="9" width="12" height="1" fill="#ffffff" />
      <rect x="3" y="10" width="10" height="1" fill="#d3ebf8" />
    </svg>
  );
}

export function MinecraftPlanLandscape() {
  const [sunBlink, setSunBlink] = useState(false);

  const blinkSun = () => {
    setSunBlink(true);
    window.setTimeout(() => setSunBlink(false), 220);
  };

  return (
    <div className="pixel-landscape mc-landscape">
      {/* Subtle low-opacity pixel noise overlay on the sky */}
      <span className="mc-sky-noise" aria-hidden="true" />

      {/* Chunky Minecraft-style pixelated clouds */}
      <span className="pixel-cloud mc-cloud cloud-a">
        <PixelCloudSvg width={96} height={40} />
      </span>
      <span className="pixel-cloud mc-cloud cloud-b">
        <PixelCloudSvg width={78} height={32} />
      </span>
      <span className="pixel-cloud mc-cloud cloud-c">
        <PixelCloudSvg width={72} height={30} />
      </span>

      {/* Blocky glowing sun with blinking eyes */}
      <span
        className={`pixel-sun mc-sun ${sunBlink ? "sun-blink" : ""}`}
        onClick={blinkSun}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            blinkSun();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Blinking sun"
      />

      {/* Classic stepped green pixel hills with faint pixel texture */}
      <span className="pixel-hill hill-a mc-hill" />
      <span className="pixel-hill hill-b mc-hill" />

      {/* Water horizon */}
      <span className="pixel-water mc-water" />

      {/* Strict square-pixel sailboats */}
      <span className="pixel-boat mc-boat boat-a">
        <PixelBoatSvg />
      </span>
      <span className="pixel-boat mc-boat boat-b">
        <PixelBoatSvg />
      </span>

      {/* Classic flat yellow sand ground with subtle pixel texture */}
      <span className="pixel-sand mc-sand" />
    </div>
  );
}
