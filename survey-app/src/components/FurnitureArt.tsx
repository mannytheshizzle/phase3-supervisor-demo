import type { ReactNode } from 'react'

const furniture: Record<string, ReactNode> = {
  desk: <>
    <path d="M13 38h74l-7 13H20z" fill="#b88361"/>
    <rect x="13" y="27" width="74" height="17" rx="3" fill="#dfb98d"/>
    <path d="M20 48v12m60-12v12" stroke="#805b48" strokeWidth="5"/>
    <path d="M48 25v-5m-10 5h20" stroke="#3c5158" strokeWidth="3"/>
    <rect x="32" y="8" width="32" height="13" rx="2" fill="#507780" stroke="#354c52"/>
    <path d="M71 26l5-13 11 4m-12 9h11" stroke="#806453" fill="none" strokeWidth="2"/>
  </>,
  'open-shelf': <>
    <rect x="21" y="6" width="58" height="52" rx="3" fill="#9a6b50"/>
    <rect x="26" y="10" width="48" height="42" rx="1" fill="#f5dfbd"/>
    <path d="M26 27h48m-48 15h48" stroke="#9a6b50" strokeWidth="4"/>
    <path d="M31 25V14h4v11m4 0V13h5v12m6 0l-3-11 5-1 3 12" fill="#577774" stroke="#577774"/>
    <path d="M60 38h9m-9-4h9" stroke="#98694e" strokeWidth="3"/>
  </>,
  drawer: <>
    <rect x="17" y="8" width="66" height="45" rx="4" fill="#a97b60"/>
    <path d="M22 13h56v14H22z" fill="#d1a988"/>
    <path d="M27 25h46l9 20H18z" fill="#815b50"/>
    <path d="M22 44h56v13H22z" fill="#e2bd99"/>
    <path d="M46 19h8m-8 31h8" stroke="#533f3b" strokeWidth="2.5"/>
  </>,
  'side-table': <>
    <path d="M24 32l5 27m47-27-5 27M50 35v23" stroke="#8b5f4d" strokeWidth="4"/>
    <ellipse cx="50" cy="30" rx="31" ry="11" fill="#a8775f"/>
    <ellipse cx="50" cy="27" rx="31" ry="9" fill="#dfb995"/>
    <path d="M51 23l5-16h12l7 16z" fill="#9a6f53"/>
    <path d="M63 23v5m-7 0h14" stroke="#6d503e" strokeWidth="2"/>
  </>,
  cabinet: <>
    <rect x="23" y="5" width="54" height="54" rx="3" fill="#94654e"/>
    <path d="M28 10h44v43H28z" fill="#e0b698"/>
    <path d="M50 10v43m-7-24v7m14-7v7" stroke="#765344" strokeWidth="2.5"/>
    <path d="M29 14h16v35H29zm26 0h16v35H55z" fill="none" stroke="#bd8f75"/>
  </>,
  counter: <>
    <rect x="12" y="24" width="76" height="34" rx="2" fill="#92aaa1"/>
    <path d="M15 33h29v22H15zm37 0h33v22H52z" fill="#bcd0c1"/>
    <path d="M36 39h4m17 0h5" stroke="#496963" strokeWidth="2"/>
    <rect x="8" y="20" width="84" height="9" rx="3" fill="#d9d4bc"/>
    <rect x="18" y="17" width="28" height="7" rx="3" fill="#788d89"/>
    <path d="M29 18V9q0-7 8-7t8 7" fill="none" stroke="#46665e" strokeWidth="2.5"/>
    <path d="M66 19l-3-13h13l-2 13" fill="#bf775e"/>
  </>,
  cupboard: <>
    <rect x="20" y="5" width="60" height="54" rx="3" fill="#66897d"/>
    <path d="M25 10h22v43H25zm28 0h22v43H53z" fill="#abc3b5"/>
    <path d="M30 15h12v33H30zm28 0h12v33H58z" fill="none" stroke="#86a398"/>
    <path d="M43 30v7m14-7v7" stroke="#435d55" strokeWidth="3"/>
  </>,
  trolley: <>
    <path d="M21 10h60v9H21zm0 19h60v8H21zm0 17h60v8H21z" fill="#8aa89a"/>
    <path d="M27 12v43m48-43v43m3-40h11V7" fill="none" stroke="#56776d" strokeWidth="3"/>
    <circle cx="28" cy="57" r="4" fill="#435754"/><circle cx="74" cy="57" r="4" fill="#435754"/>
    <path d="M42 9l-3-6h19l-2 6" fill="#ba7a62"/>
  </>,
  'coffee-table': <>
    <ellipse cx="50" cy="46" rx="42" ry="13" fill="#e6c2a7"/>
    <path d="M27 36v16m46-16v16" stroke="#815b51" strokeWidth="4"/>
    <ellipse cx="50" cy="32" rx="36" ry="14" fill="#b78166"/>
    <ellipse cx="50" cy="28" rx="36" ry="13" fill="#edc49f"/>
    <path d="M27 26q21-10 44 0m-31 6q12 5 28 0" fill="none" stroke="#c89875"/>
  </>,
  'tv-stand': <>
    <rect x="27" y="5" width="46" height="30" rx="3" fill="#385057"/>
    <rect x="31" y="9" width="38" height="22" rx="1" fill="#739091"/>
    <path d="M33 27l20-14m-13 17 23-16" stroke="#87a3a1" strokeWidth="2"/>
    <path d="M50 35v7" stroke="#384e52" strokeWidth="4"/>
    <rect x="13" y="41" width="74" height="14" rx="3" fill="#b68166"/>
    <path d="M18 45h28v6H18zm36 0h28v6H54z" fill="#e5b69d"/>
  </>,
  sofa: <>
    <rect x="14" y="11" width="72" height="37" rx="11" fill="#956b79"/>
    <path d="M20 43v13m60-13v13" stroke="#765948" strokeWidth="4"/>
    <path d="M18 17h29v19H18zm35 0h29v19H53z" fill="#c49daa"/>
    <rect x="11" y="33" width="78" height="17" rx="7" fill="#ae8292"/>
    <rect x="10" y="24" width="12" height="22" rx="5" fill="#c39ba6"/><rect x="78" y="24" width="12" height="22" rx="5" fill="#c39ba6"/>
    <path d="M28 24l9-7 7 10-9 7" fill="#e9c99f"/>
  </>,
  'side-cabinet': <>
    <rect x="20" y="12" width="60" height="41" rx="4" fill="#91684f"/>
    <rect x="24" y="16" width="52" height="33" rx="2" fill="#cc9c79"/>
    <path d="M50 17v31m-6-18v7m12-7v7" stroke="#77523d" strokeWidth="2"/>
    <path d="M25 52v6m50-6v6" stroke="#77523d" strokeWidth="4"/>
    <path d="M58 12l-1-6h15l-1 6" fill="#a96659"/>
    <path d="M64 7V1m3 5 4-4" stroke="#6b875c" strokeWidth="2"/>
  </>,
}

export function FurnitureArt({ destination }: { destination: string }) {
  return <svg className="furniture-art" viewBox="0 0 100 62" aria-hidden="true" focusable="false">
    {furniture[destination]}
  </svg>
}

export function RoomBackdrop() {
  return <svg className="room-backdrop" viewBox="0 0 30 30" aria-hidden="true" focusable="false">
    <path d="M3 3h13v13H3z" fill="#c5dde0" stroke="#7c9a9b" strokeWidth="1.5"/>
    <path d="M9.5 3v13M3 9.5h13" stroke="#7c9a9b" strokeWidth="1.5"/>
    <path d="M23 26v-9m0 5-4-4m4 5 4-5" stroke="#718f66" strokeWidth="1.5" strokeLinecap="round"/>
    <path d="M20 25h7l-1 4h-5z" fill="#bf8469"/>
  </svg>
}
