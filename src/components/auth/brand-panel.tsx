import Image from "next/image";
import logo from "@/assets/brand/logo-clear.webp";
import taki from "@/assets/brand/taki-mascot.webp";

/** Decorative candles: left edge, top of the wick, top of the body, body height, wick height. */
const CANDLES = [[806, 300, 316, 40, 74], [836, 278, 292, 32, 62], [866, 252, 268, 44, 76], [896, 232, 246, 34, 64], [926, 206, 220, 40, 72]];

/**
 * The left half of the sign-in pages, in separate layers: ground, chart decoration, the letters TAKI, logo, headline, mascot. The same in both
 * themes. TAKI's phone hand reaches over the divider; the panel takes no pointer, so nothing under the hand is blocked. Rules: docs/design/brand.md
 */
export function BrandPanel() {
  return (
    <div className="auth-art">
      <svg className="auth-chart" viewBox="0 0 960 1080" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
        <path d="M-40 470 50 418 71 435 124 369 260 440M700 392 814 251 861 266 927 193 1000 186" />
        {[[50, 418], [71, 435], [124, 369], [814, 251], [861, 266], [927, 193]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="4.5" />
        ))}
        {CANDLES.map(([x, wick, top, body, length]) => (
          <g key={x}>
            <rect x={x + 6} y={wick} width="2" height={length} />
            <rect x={x} y={top} width="14" height={body} rx="1" />
          </g>
        ))}
      </svg>
      <span className="auth-letters" aria-hidden="true">TAKI</span>
      <div className="auth-copy">
        <Image className="auth-logo" src={logo} alt="GoTradeBuddies" unoptimized />
        <p className="auth-headline">
          <span>Your personal</span> <span>trading buddy.</span>
        </p>
        <p className="auth-tagline">Track. Understand. Improve.</p>
      </div>
      <div className="auth-stage">
        {/* Loaded lazily, so a phone, which never shows it, never fetches it. */}
        <Image className="auth-taki" src={taki} alt="TAKI, the GoTradeBuddies wolf, holds a laptop and a phone with example charts." unoptimized />
      </div>
    </div>
  );
}
