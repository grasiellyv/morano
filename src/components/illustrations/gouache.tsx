import { useId } from "react";

/**
 * Ilustrações "gouache" do pacote de design (obj-v2.jsx): gradientes radiais, grão de papel e
 * formas à mão. Decorativas (aria-hidden); os ids são únicos por instância.
 */
export type GouacheName = "planta" | "sol" | "nuvem" | "lua";

const LEAF_PATH = "M0-24C13-17 15 2 0 24C-15 2-13-17 0-24Z";

type Stop = [number, string];
type Key = (k: string) => string;

function Radial({ id, stops }: { id: string; stops: Stop[] }) {
  return (
    <radialGradient id={id} cx="34%" cy="26%" r="82%">
      {stops.map(([offset, color]) => (
        <stop key={offset} offset={offset} stopColor={color} />
      ))}
    </radialGradient>
  );
}

function Leaf({ x, y, r, s, fill }: { x: number; y: number; r: number; s: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <path d={LEAF_PATH} fill={fill} />
      <path d="M0-19V19" stroke="rgba(255,255,255,.5)" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  );
}

const ART: Record<GouacheName, (k: Key, url: Key) => { defs: React.ReactNode; body: React.ReactNode }> = {
  planta: (k, url) => ({
    defs: (
      <>
        <Radial id={k("pot")} stops={[[0, "#FFEDD9"], [0.52, "#F9C6A2"], [1, "#E2795B"]]} />
        <linearGradient id={k("rim")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFEBD6" />
          <stop offset="1" stopColor="#F5AF8B" />
        </linearGradient>
        <Radial id={k("leafA")} stops={[[0, "#EAF3C7"], [0.55, "#BED695"], [1, "#86A857"]]} />
        <Radial id={k("leafB")} stops={[[0, "#DCEBB0"], [0.6, "#AEC97A"], [1, "#7C9F4C"]]} />
        <Radial id={k("leafC")} stops={[[0, "#FFE3DE"], [0.55, "#F5B7AF"], [1, "#DC827A"]]} />
      </>
    ),
    body: (
      <>
        {["M50 62C47 47 40 38 31 31", "M50 62C55 46 63 37 72 30", "M50 62V27"].map((d) => (
          <path key={d} d={d} stroke="#8FAE62" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        ))}
        <Leaf x={31} y={30} r={-38} s={0.86} fill={url("leafA")} />
        <Leaf x={72} y={28} r={42} s={0.8} fill={url("leafB")} />
        <Leaf x={50} y={20} r={2} s={0.92} fill={url("leafC")} />
        <Leaf x={62} y={44} r={64} s={0.58} fill={url("leafA")} />
        <path d="M25 56h50l-5.6 25.4c-1 4.6-9.7 7.6-19.4 7.6s-18.4-3-19.4-7.6L25 56Z" fill={url("pot")} />
        <ellipse cx="50" cy="57" rx="25" ry="6.4" fill={url("rim")} />
        <circle cx="41" cy="72" r="3.4" fill="#FFFFFF" opacity=".26" />
      </>
    ),
  }),
  // "sol" no desenho é o par de frutas no galho.
  sol: (k, url) => ({
    defs: (
      <>
        <Radial id={k("f1")} stops={[[0, "#FFF6E4"], [0.42, "#FBCB93"], [0.78, "#F0895E"], [1, "#E2543F"]]} />
        <Radial id={k("f2")} stops={[[0, "#FFF1F6"], [0.42, "#FBC2D1"], [0.78, "#EC7BA0"], [1, "#DE4F7E"]]} />
        <Radial id={k("lf")} stops={[[0, "#E9F2C8"], [0.55, "#B9D28D"], [1, "#7E9E4E"]]} />
      </>
    ),
    body: (
      <>
        <path d="M8 45C26 39 44 33 74 23" stroke="#8BAA60" strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <Leaf x={70} y={20} r={36} s={1.05} fill={url("lf")} />
        <Leaf x={40} y={26} r={-22} s={0.62} fill={url("lf")} />
        <path d="M33 47v-6" stroke="#8BAA60" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M63 39v-5" stroke="#8BAA60" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="33" cy="63" r="19" fill={url("f1")} />
        <circle cx="64" cy="53" r="13.6" fill={url("f2")} />
        <circle cx="26" cy="55" r="4.2" fill="#FFF9EC" opacity=".5" />
        <circle cx="59" cy="47" r="3" fill="#FFF3F7" opacity=".55" />
      </>
    ),
  }),
  nuvem: (k, url) => ({
    defs: (
      <>
        <Radial id={k("a")} stops={[[0, "#FBF7FF"], [0.55, "#DCD2F3"], [1, "#B4A3DE"]]} />
        <Radial id={k("b")} stops={[[0, "#EFF5FF"], [0.6, "#C6D6EE"], [1, "#8FA9D4"]]} />
        <Radial id={k("c")} stops={[[0, "#FFF3F7"], [0.6, "#F6CFDD"], [1, "#E39FBA"]]} />
      </>
    ),
    body: (
      <>
        <ellipse cx="38" cy="58" rx="26" ry="15" fill={url("a")} />
        <ellipse cx="63" cy="51" rx="21" ry="13.5" fill={url("b")} />
        <ellipse cx="55" cy="66" rx="23" ry="12" fill={url("c")} />
        <circle cx="34" cy="52" r="4" fill="#fff" opacity=".4" />
      </>
    ),
  }),
  lua: (k, url) => ({
    defs: (
      <>
        <Radial id={k("m")} stops={[[0, "#FDF5FF"], [0.5, "#E4D3F8"], [1, "#AE8FE0"]]} />
        <mask id={k("cut")}>
          <rect width="100" height="100" fill="#fff" />
          <circle cx="68" cy="40" r="21" fill="#000" />
        </mask>
        <Radial id={k("st")} stops={[[0, "#FFFCF0"], [1, "#F6D98A"]]} />
      </>
    ),
    body: (
      <>
        <circle cx="50" cy="50" r="26" fill={url("m")} mask={url("cut")} />
        <path d="M74 62c.9 3.2 1.8 4.1 5 5-3.2.9-4.1 1.8-5 5-.9-3.2-1.8-4.1-5-5 3.2-.9 4.1-1.8 5-5Z" fill={url("st")} />
        <path d="M78 27c.7 2.4 1.3 3 3.7 3.7-2.4.7-3 1.3-3.7 3.7-.7-2.4-1.3-3-3.7-3.7 2.4-.7 3-1.3 3.7-3.7Z" fill={url("st")} />
        <circle cx="27" cy="34" r="2.4" fill="#FFFFFF" opacity=".55" />
      </>
    ),
  }),
};

export function Gouache({ name, size = 80, className }: { name: GouacheName; size?: number; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const k: Key = (key) => `o2${uid}${key}`;
  const art = ART[name](k, (key) => `url(#${k(key)})`);
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      style={{ display: "block", flexShrink: 0 }}
    >
      <defs>
        {art.defs}
        <filter id={k("gr")} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="1.25" numOctaves="3" seed="7" stitchTiles="stitch" result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 .18  0 0 0 0 .10  0 0 0 0 .22  0 0 0 .13 0" result="speck" />
          <feComposite in="speck" in2="SourceAlpha" operator="in" result="clipd" />
          <feComposite in="clipd" in2="SourceGraphic" operator="over" />
        </filter>
      </defs>
      <g transform="translate(50 50) scale(1.12) translate(-50 -50)">
        <g filter={`url(#${k("gr")})`}>{art.body}</g>
      </g>
    </svg>
  );
}
