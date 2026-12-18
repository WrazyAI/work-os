(() => {
  "use strict";

  const DATA = window.WORK_OS_PROTOTYPE_DATA;
  const root = document.getElementById("prototype-root");

  /* ── Tiny utilities ──────────────────────────────────────────────────── */

  const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ESCAPES[char]);
  const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

  function parseTime(label) {
    const match = /(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(label);
    if (!match) return 0;
    let hour = Number(match[1]) % 12;
    if (/pm/i.test(match[3])) hour += 12;
    return hour * 60 + Number(match[2]);
  }

  function addDays(iso, days) {
    const date = new Date(`${iso}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function formatShortDate(iso) {
    if (!iso) return "—";
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
      .format(new Date(`${iso}T12:00:00Z`));
  }

  function relativeUpdated(timestamp) {
    const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    return `${Math.round(minutes / 60)} hr ago`;
  }

  function formatClock(seconds) {
    return `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
  }

  /* ── Icons ───────────────────────────────────────────────────────────── */

  const ICONS = {
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronsUpDown: '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>',
    arrowUp: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
    arrowDown: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    externalLink: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    github: '<path fill="currentColor" stroke="none" d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.1 11.1 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.68.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/>',
    cable: '<path d="M17 21v-2a1 1 0 0 1-1-1v-1a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1"/><path d="M19 15V6.5a1 1 0 0 0-7 0v11a1 1 0 0 1-7 0V9"/><path d="M21 21v-2h-4"/><path d="M3 5h4V3"/><path d="M7 5a1 1 0 0 1 1 1v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a1 1 0 0 1 1-1h4z"/>',
    video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
    imageOff: '<path d="m2 2 20 20"/><path d="M9 9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M5 5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2"/>',
    volume2: '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
    square: '<rect width="15" height="15" x="4.5" y="4.5" rx="2"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    messageCircle: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    squarePen: '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    fileText: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    listChecks: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    layoutDashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    sliders: '<line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/>',
    briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/><path d="M16 12h3"/>',
    shieldCheck: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    link2: '<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" x2="16" y1="12" y2="12"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    rotateCcw: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    alertTriangle: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    listFilter: '<path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/>',
  };

  function icon(name, size = 16, className = "") {
    const body = ICONS[name] || ICONS.info;
    return `<svg${className ? ` class="${className}"` : ""} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
  }

  /* ── Evidence frame illustrations ────────────────────────────────────── */

  const FRAME_BAR = '<rect width="160" height="11" fill="#e7ebe2"/><circle cx="7" cy="5.5" r="1.5" fill="#c5cec1"/><circle cx="12" cy="5.5" r="1.5" fill="#c5cec1"/><circle cx="17" cy="5.5" r="1.5" fill="#c5cec1"/><rect x="23" y="3" width="52" height="5" rx="2.5" fill="#f7f8f4"/>';

  const FRAME_VISUALS = {
    sheet: `
      <rect width="160" height="100" fill="#f7f8f2"/>${FRAME_BAR}
      <rect x="8" y="19" width="42" height="5" rx="2.5" fill="#c4cec0"/>
      <rect x="8" y="30" width="144" height="9" rx="2" fill="#e9ede5"/>
      <rect x="8" y="43" width="144" height="11" rx="2" fill="#dff0c6"/>
      <rect x="8" y="43" width="3" height="11" rx="1.5" fill="#6e9f3a"/>
      <rect x="8" y="58" width="144" height="9" rx="2" fill="#eef1e9"/>
      <rect x="8" y="71" width="144" height="9" rx="2" fill="#eef1e9"/>
      <rect x="8" y="84" width="144" height="9" rx="2" fill="#e9ede5"/>
      <g fill="#aebba8"><rect x="14" y="33" width="30" height="3.5" rx="1.7"/><rect x="62" y="33" width="24" height="3.5" rx="1.7"/><rect x="104" y="33" width="30" height="3.5" rx="1.7"/></g>
      <g fill="#81997a"><rect x="14" y="47" width="36" height="3.5" rx="1.7"/><rect x="62" y="47" width="26" height="3.5" rx="1.7"/><rect x="104" y="47" width="30" height="3.5" rx="1.7"/></g>
      <g fill="#b7c2b2"><rect x="14" y="61" width="38" height="3.5" rx="1.7"/><rect x="62" y="61" width="20" height="3.5" rx="1.7"/><rect x="104" y="61" width="26" height="3.5" rx="1.7"/><rect x="14" y="74" width="32" height="3.5" rx="1.7"/><rect x="62" y="74" width="28" height="3.5" rx="1.7"/><rect x="104" y="74" width="22" height="3.5" rx="1.7"/></g>`,
    chat: `
      <rect width="160" height="100" fill="#f4f6f0"/>
      <rect width="36" height="100" fill="#e8ece4"/>
      <circle cx="18" cy="18" r="6" fill="#cfd8cb"/><rect x="8" y="31" width="20" height="4" rx="2" fill="#c5cec1"/><rect x="8" y="40" width="16" height="4" rx="2" fill="#d6ddd2"/><rect x="8" y="49" width="20" height="4" rx="2" fill="#d6ddd2"/>
      <rect x="44" y="14" width="58" height="5" rx="2.5" fill="#bcc8b8"/>
      <rect x="44" y="28" width="72" height="19" rx="8" fill="#ffffff"/><rect x="51" y="34" width="46" height="3.5" rx="1.7" fill="#c8d2c4"/><rect x="51" y="40" width="32" height="3.5" rx="1.7" fill="#d7dfd3"/>
      <rect x="62" y="53" width="76" height="19" rx="8" fill="#d9e9c6"/><rect x="69" y="59" width="50" height="3.5" rx="1.7" fill="#78966e"/><rect x="69" y="65" width="34" height="3.5" rx="1.7" fill="#9ab190"/>
      <rect x="44" y="78" width="64" height="14" rx="7" fill="#ffffff"/><rect x="51" y="83" width="40" height="3.5" rx="1.7" fill="#c8d2c4"/>
      <circle cx="146" cy="72" r="7" fill="#f0f3ed" stroke="#d5ddd0"/>`,
    code: `
      <rect width="160" height="100" fill="#1c2521"/>
      <rect width="160" height="11" fill="#27312c"/><circle cx="7" cy="5.5" r="1.5" fill="#5d6a63"/><circle cx="12" cy="5.5" r="1.5" fill="#5d6a63"/><circle cx="17" cy="5.5" r="1.5" fill="#5d6a63"/>
      <rect x="8" y="20" width="26" height="4" rx="2" fill="#4c5a53"/>
      <g fill="#3a4741"><rect x="8" y="31" width="7" height="4" rx="2"/><rect x="8" y="41" width="7" height="4" rx="2"/><rect x="8" y="51" width="7" height="4" rx="2"/><rect x="8" y="61" width="7" height="4" rx="2"/><rect x="8" y="71" width="7" height="4" rx="2"/><rect x="8" y="81" width="7" height="4" rx="2"/></g>
      <g><rect x="22" y="31" width="42" height="4" rx="2" fill="#a8f15b"/><rect x="68" y="31" width="26" height="4" rx="2" fill="#7e9fb5"/><rect x="28" y="41" width="56" height="4" rx="2" fill="#d5ddd3"/><rect x="28" y="51" width="36" height="4" rx="2" fill="#d9b979"/><rect x="68" y="51" width="22" height="4" rx="2" fill="#7e9fb5"/><rect x="28" y="61" width="64" height="4" rx="2" fill="#a9b8ad"/><rect x="22" y="71" width="24" height="4" rx="2" fill="#d9b979"/><rect x="50" y="71" width="46" height="4" rx="2" fill="#d5ddd3"/><rect x="22" y="81" width="19" height="4" rx="2" fill="#7e9fb5"/><rect x="45" y="81" width="54" height="4" rx="2" fill="#8cb879"/></g>
      <rect x="22" y="76" width="96" height="11" rx="2" fill="#22352b" opacity="0.8"/>`,
    diff: `
      <rect width="160" height="100" fill="#f7f8f3"/>${FRAME_BAR}
      <rect x="8" y="19" width="52" height="5" rx="2.5" fill="#bcc8b8"/>
      <rect x="8" y="30" width="144" height="13" rx="2" fill="#f4dcd7"/><rect x="12" y="35" width="118" height="3.5" rx="1.7" fill="#c58a81"/>
      <rect x="8" y="45" width="144" height="13" rx="2" fill="#e0f0cc"/><rect x="12" y="50" width="88" height="3.5" rx="1.7" fill="#729a62"/><rect x="102" y="50" width="30" height="3.5" rx="1.7" fill="#a4bd98"/>
      <rect x="8" y="60" width="144" height="13" rx="2" fill="#e0f0cc"/><rect x="12" y="65" width="104" height="3.5" rx="1.7" fill="#729a62"/><rect x="118" y="65" width="22" height="3.5" rx="1.7" fill="#a4bd98"/>
      <rect x="8" y="75" width="144" height="13" rx="2" fill="#eef1e9"/><rect x="12" y="80" width="72" height="3.5" rx="1.7" fill="#b7c2b2"/><rect x="104" y="80" width="34" height="3.5" rx="1.7" fill="#c9d2c5"/>`,
    figma: `
      <rect width="160" height="100" fill="#e9ece5"/>
      <rect x="0" y="0" width="30" height="100" fill="#f7f8f3"/><rect x="0" y="0" width="30" height="1" fill="#d9ded5"/>
      <rect x="8" y="10" width="14" height="14" rx="4" fill="#dce2d8"/><rect x="8" y="30" width="14" height="14" rx="4" fill="#d5ddd0"/><rect x="8" y="50" width="14" height="14" rx="4" fill="#d5ddd0"/><rect x="8" y="70" width="14" height="14" rx="4" fill="#cfe2b9"/>
      <rect x="40" y="12" width="50" height="66" rx="4" fill="#ffffff" stroke="#cbd4c7"/>
      <rect x="46" y="19" width="20" height="4" rx="2" fill="#b9c5b5"/><rect x="46" y="29" width="38" height="22" rx="4" fill="#eef1e9"/><circle cx="65" cy="40" r="6" fill="#c9d6c2"/><rect x="46" y="57" width="30" height="4" rx="2" fill="#cfd8cb"/><rect x="46" y="65" width="20" height="5" rx="2.5" fill="#a8f15b"/>
      <rect x="100" y="12" width="48" height="32" rx="4" fill="#ffffff" stroke="#cbd4c7"/>
      <rect x="106" y="19" width="24" height="5" rx="2.5" fill="#d3dcd0"/><rect x="106" y="29" width="16" height="9" rx="2" fill="#e3c27a"/><rect x="126" y="29" width="16" height="9" rx="2" fill="#a8f15b"/>
      <rect x="100" y="52" width="48" height="36" rx="4" fill="#f5f6f1" stroke="#cbd4c7"/>
      <rect x="106" y="58" width="36" height="6" rx="2" fill="#d8e0d5"/><rect x="106" y="68" width="24" height="6" rx="2" fill="#b7c9ae"/><rect x="106" y="78" width="16" height="4" rx="2" fill="#c4cfc0"/>`,
    doc: `
      <rect width="160" height="100" fill="#f3f5ef"/>${FRAME_BAR}
      <rect x="38" y="19" width="84" height="70" rx="4" fill="#ffffff" stroke="#d5ddd1"/>
      <rect x="46" y="27" width="38" height="6" rx="3" fill="#95a68f"/><rect x="46" y="39" width="64" height="3.5" rx="1.7" fill="#c3cdc0"/><rect x="46" y="46" width="56" height="3.5" rx="1.7" fill="#cfd8cb"/><rect x="46" y="53" width="60" height="3.5" rx="1.7" fill="#c3cdc0"/>
      <rect x="44" y="62" width="64" height="9" rx="2" fill="#e9e2cd"/><rect x="48" y="65" width="40" height="3" rx="1.5" fill="#b79e6a"/>
      <rect x="46" y="77" width="52" height="3.5" rx="1.7" fill="#cfd8cb"/>
      <rect x="108" y="42" width="32" height="14" rx="7" fill="#f7f8f2" stroke="#d5ddd1"/><circle cx="117" cy="49" r="3" fill="#d8b36e"/><rect x="123" y="47" width="11" height="3" rx="1.5" fill="#c3cdc0"/>`,
    loom: `
      <rect width="160" height="100" fill="#1c2521"/>
      <rect width="160" height="11" fill="#27312c"/><circle cx="7" cy="5.5" r="1.5" fill="#5d6a63"/><circle cx="12" cy="5.5" r="1.5" fill="#5d6a63"/><circle cx="17" cy="5.5" r="1.5" fill="#5d6a63"/>
      <rect x="8" y="17" width="144" height="62" rx="5" fill="#2a3630"/>
      <rect x="16" y="25" width="58" height="29" rx="4" fill="#3d4d44"/><rect x="22" y="31" width="34" height="4" rx="2" fill="#93a79a"/><rect x="22" y="39" width="24" height="4" rx="2" fill="#6f8578"/>
      <rect x="82" y="25" width="62" height="29" rx="4" fill="#24302b"/><rect x="88" y="31" width="20" height="4" rx="2" fill="#a8f15b"/><rect x="88" y="39" width="36" height="4" rx="2" fill="#70857a"/><rect x="88" y="46" width="28" height="4" rx="2" fill="#5b6e64"/>
      <circle cx="80" cy="82" r="8" fill="#f7f8f3"/><path d="m78 78 5 4-5 4z" fill="#1c2521"/>
      <rect x="96" y="77" width="52" height="3" rx="1.5" fill="#53655c"/><rect x="96" y="77" width="20" height="3" rx="1.5" fill="#a8f15b"/>
      <circle cx="142" cy="88" r="3" fill="#c96e5f"/>`,
  };

  function frameVisual(kind) {
    const body = FRAME_VISUALS[kind] || FRAME_VISUALS.doc;
    return `<svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${body}</svg>`;
  }

  /* ── Fixture helpers ─────────────────────────────────────────────────── */

  const STATUS_LABEL = {
    confirmed: "Confirmed by employee",
    amended: "Corrected by employee",
    auto: "Auto-approved for payroll",
    awaiting: "AI-inferred, not reviewed",
  };

  const PERSON_KEYS = Object.keys(DATA.people);
  const personOf = (recap) => DATA.people[recap.personKey];

  const RECAPS_SORTED = [...DATA.recaps].sort((left, right) => {
    if (left.dayOffset !== right.dayOffset) return left.dayOffset - right.dayOffset;
    return parseTime(right.startLabel) - parseTime(left.startLabel);
  });

  function getRecap(id) {
    return DATA.recaps.find((recap) => recap.id === id) || null;
  }

  function recapLoadIndex(id) {
    const index = RECAPS_SORTED.findIndex((recap) => recap.id === id);
    return index >= 0 ? index + 1 : 0;
  }

  function ensureRecapLoaded(id) {
    const needed = recapLoadIndex(id);
    if (needed > state.recapLimit) state.recapLimit = needed;
  }

  function recapEvidencePairs(recap, options = {}) {
    const pairs = [];
    const screenCount = recap.screenshots.length;
    if (screenCount > 0) pairs.push({ icon: "camera", count: screenCount, noun: "screenshot", label: plural(screenCount, "screenshot") });
    if (recap.github.length > 0) pairs.push({ icon: "github", count: recap.github.length, noun: "GitHub event", label: plural(recap.github.length, "GitHub event") });
    if (recap.ghl.length > 0) pairs.push({ icon: "cable", count: recap.ghl.length, noun: "GHL action", label: plural(recap.ghl.length, "GoHighLevel action") });
    if (recap.looms.length > 0) pairs.push({ icon: "video", count: recap.looms.length, noun: "recording", label: plural(recap.looms.length, "recording") });
    if (!pairs.length) return `<span class="evidence-pair">No attached evidence</span>`;
    return pairs.map((pair) => `<span class="evidence-pair" title="${esc(pair.label)}">${icon(pair.icon, 12)} ${pair.count}<span class="sr-only"> ${esc(pair.noun)}${pair.count === 1 ? "" : "s"}</span></span>`).join("");
  }

  function recapEvidenceSummary(recap) {
    const parts = [];
    parts.push(plural(recap.screenshots.length, "screenshot"));
    if (recap.github.length) parts.push(plural(recap.github.length, "GitHub event"));
    if (recap.ghl.length) parts.push(plural(recap.ghl.length, "GHL action"));
    if (recap.looms.length) parts.push(plural(recap.looms.length, "recording"));
    return parts.join(" · ");
  }

  /* ── State ───────────────────────────────────────────────────────────── */

  let toastSequence = 0;
  let toastTimer = null;
  let folioTimer = null;
  let ottoTimer = null;
  let pendingFocus = null;
  let animateOttoNext = true;

  const SURFACES = ["workspace", "floating", "in-app"];

  function defaultOpenSections(recap) {
    return {
      activities: true,
      screenshots: true,
      github: recap.github.length > 0,
      ghl: recap.ghl.length > 0,
      work: false,
      provenance: false,
    };
  }

  function ensureOpenSections(recap) {
    if (!state.openSections[recap.id]) state.openSections[recap.id] = defaultOpenSections(recap);
    ensureRecapLoaded(recap.id);
  }

  function blankTaskDraft() {
    return { title: "", description: "", assignee: "", dueDate: "", priority: "" };
  }

  function readLocation() {
    const params = new URLSearchParams(window.location.search);
    const surfaceParam = params.get("surface");
    const surface = surfaceParam === "floating" ? "floating" : surfaceParam === "in-app" ? "in-app" : "workspace";
    const view = params.get("view") === "tasks" ? "tasks" : "recaps";
    const recapParam = params.get("recap");
    const recapId = recapParam && getRecap(recapParam) ? recapParam : null;
    const defaultRecap = surface === "workspace" && view === "recaps" && !params.has("recap") && window.innerWidth >= 1180 ? RECAPS_SORTED[0].id : null;
    return { surface, view, recapId: recapId || defaultRecap, hasRecapParam: params.has("recap") };
  }

  function createInitialState() {
    const located = readLocation();
    const initial = {
      surface: located.surface,
      view: located.view,
      selectedRecapId: located.recapId,
      selectedTaskId: null,
      addTaskOpen: false,
      lightbox: null,
      folioPlayback: null,
      ottoPlayback: null,
      ottoTab: "recaps",
      ottoView: "inbox",
      ottoDetailRecapId: null,
      ottoPersonFilter: "all",
      ottoLimit: 4,
      ottoListened: {},
      ottoSeen: {},
      ottoUnread: 2,
      ottoRefreshing: false,
      ottoRefreshedAt: Date.now() - 4 * 60 * 1000,
      refreshing: false,
      refreshedAt: Date.now() - 6 * 60 * 1000,
      recapLimit: 8,
      openSections: {},
      toast: null,
      tasks: DATA.tasks.map((task) => ({ ...task, assignees: [...task.assignees], labels: [...task.labels] })),
      taskDraft: blankTaskDraft(),
      taskFormError: null,
      taskFilters: {
        status: "open",
        search: "",
        person: "all",
        project: "all",
        sort: { key: "created", dir: -1 },
      },
      recapFilters: {
        search: "",
        person: "all",
        status: "all",
        range: "7",
      },
    };
    const selected = getRecap(initial.selectedRecapId);
    if (selected) {
      initial.openSections[selected.id] = defaultOpenSections(selected);
      initial.recapLimit = Math.max(initial.recapLimit, recapLoadIndex(selected.id));
    }
    return initial;
  }

  let state = createInitialState();

  /* ── Derived data ────────────────────────────────────────────────────── */

  function rangeDays() {
    return state.recapFilters.range === "today" ? 1 : 7;
  }

  function visibleRecaps() {
    const filters = state.recapFilters;
    let list = RECAPS_SORTED.filter((recap) => recap.dayOffset < rangeDays());
    if (filters.person !== "all") list = list.filter((recap) => recap.personKey === filters.person);
    if (filters.status !== "all") list = list.filter((recap) => recap.statusKey === filters.status);
    const query = filters.search.trim().toLowerCase();
    if (query) {
      list = list.filter((recap) => {
        const haystack = [
          personOf(recap).name,
          recap.headline,
          recap.detail,
          recap.employeeNote || "",
          ...recap.activities.map((entry) => entry.text),
          ...recap.screenshots.map((entry) => `${entry.app} ${entry.summary}`),
          ...recap.github.map((entry) => entry.title),
        ].join(" ").toLowerCase();
        return haystack.includes(query);
      });
    }
    return list;
  }

  function recapsInRange() {
    return RECAPS_SORTED.filter((recap) => recap.dayOffset < rangeDays());
  }

  function effectiveDue(task) {
    return task.dueDate || addDays(task.createdAt, 1);
  }

  function taskState(task) {
    if (task.completed) return "done";
    return effectiveDue(task) < DATA.today ? "overdue" : "open";
  }

  function taskStateLabel(task) {
    const value = taskState(task);
    return value === "done" ? "Done" : value === "overdue" ? "Overdue" : "Open";
  }

  function taskStats() {
    const open = state.tasks.filter((task) => !task.completed);
    const overdue = open.filter((task) => effectiveDue(task) < DATA.today);
    const completed = state.tasks.filter((task) => task.completed);
    return { open: open.length, overdue: overdue.length, completed: completed.length };
  }

  function projectNames() {
    return [...new Set(state.tasks.map((task) => task.project))].sort((left, right) => left.localeCompare(right));
  }

  function filteredTasks() {
    const filters = state.taskFilters;
    let list = [...state.tasks];
    if (filters.status === "open") list = list.filter((task) => !task.completed);
    if (filters.status === "completed") list = list.filter((task) => task.completed);
    if (filters.person !== "all") {
      const name = DATA.people[filters.person]?.name;
      list = list.filter((task) => task.assignees.includes(name));
    }
    if (filters.project !== "all") list = list.filter((task) => task.project === filters.project);
    const query = filters.search.trim().toLowerCase();
    if (query) {
      list = list.filter((task) => [task.title, task.description, task.project, task.assignees.join(" "), task.labels.join(" ")].join(" ").toLowerCase().includes(query));
    }
    const { key, dir } = filters.sort;
    const naturalStatusRank = (task) => (taskState(task) === "overdue" ? 0 : taskState(task) === "open" ? 1 : 2);
    const value = (task) => {
      if (key === "title") return task.title.toLowerCase() || null;
      if (key === "assignees") return task.assignees.join(", ").toLowerCase() || null;
      if (key === "created") return task.createdAt || null;
      if (key === "due") return effectiveDue(task) || null;
      return naturalStatusRank(task);
    };
    list.sort((left, right) => {
      const a = value(left);
      const b = value(right);
      if (a == null && b == null) return left.title.localeCompare(right.title);
      if (a == null) return 1;
      if (b == null) return -1;
      const compared = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
      if (compared) return compared * dir;
      return left.title.localeCompare(right.title) || left.id.localeCompare(right.id);
    });
    return list;
  }

  function ottoPersonRecaps(personKey) {
    const list = RECAPS_SORTED.filter((recap) => recap.dayOffset < 7);
    return personKey === "all" ? list : list.filter((recap) => recap.personKey === personKey);
  }

  function ottoTotalAwaiting() {
    return RECAPS_SORTED.filter((recap) => recap.dayOffset < 7 && recap.statusKey === "awaiting").length;
  }

  /* ── Toast + playback ────────────────────────────────────────────────── */

  function clearToast() {
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = null;
    state.toast = null;
  }

  function setToast(message, options = {}) {
    if (toastTimer) window.clearTimeout(toastTimer);
    const toast = { id: ++toastSequence, message, actionLabel: options.actionLabel || null, action: options.action || null };
    state.toast = toast;
    toastTimer = window.setTimeout(() => {
      if (state.toast && state.toast.id === toast.id) {
        state.toast = null;
        render();
      }
    }, options.duration || 4200);
  }

  function updatePlaybackDom(prefix, playback, duration) {
    if (!playback) return;
    const pct = Math.max(0, Math.min(100, playback.progress * 100));
    root.querySelectorAll(`[data-${prefix}-progress]`).forEach((element) => {
      element.style.width = `${pct}%`;
      const track = element.closest('[role="progressbar"]');
      if (track) track.setAttribute("aria-valuenow", String(Math.round(pct)));
    });
    root.querySelectorAll(`[data-${prefix}-time]`).forEach((element) => {
      element.textContent = `${formatClock(playback.progress * duration)} / ${formatClock(duration)}`;
    });
  }

  function clearFolioPlayback() {
    if (folioTimer) window.clearInterval(folioTimer);
    folioTimer = null;
    state.folioPlayback = null;
  }

  function clearOttoPlayback() {
    if (ottoTimer) window.clearInterval(ottoTimer);
    ottoTimer = null;
    state.ottoPlayback = null;
  }

  function startFolioPlayback(recapId) {
    if (folioTimer) window.clearInterval(folioTimer);
    const duration = 20;
    state.folioPlayback = { recapId, progress: 0, status: "playing" };
    render({ url: "none" });
    folioTimer = window.setInterval(() => {
      const playback = state.folioPlayback;
      if (!playback || playback.recapId !== recapId || playback.status !== "playing") {
        window.clearInterval(folioTimer);
        folioTimer = null;
        return;
      }
      playback.progress = Math.min(1, playback.progress + 0.18 / duration);
      updatePlaybackDom("folio", playback, duration);
      if (playback.progress >= 1) {
        window.clearInterval(folioTimer);
        folioTimer = null;
        playback.status = "finished";
        render({ url: "none" });
      }
    }, 180);
  }

  function startOttoPlayback(recapId) {
    if (ottoTimer) window.clearInterval(ottoTimer);
    const duration = 18;
    state.ottoPlayback = { recapId, progress: 0, status: "playing" };
    state.ottoListened[recapId] = true;
    render({ url: "none" });
    ottoTimer = window.setInterval(() => {
      const playback = state.ottoPlayback;
      if (!playback || playback.recapId !== recapId || playback.status !== "playing") {
        window.clearInterval(ottoTimer);
        ottoTimer = null;
        return;
      }
      playback.progress = Math.min(1, playback.progress + 0.18 / duration);
      updatePlaybackDom("otto", playback, duration);
      if (playback.progress >= 1) {
        window.clearInterval(ottoTimer);
        ottoTimer = null;
        playback.status = "finished";
        render({ url: "none" });
      }
    }, 180);
  }

  function stopAllPlayback() {
    clearFolioPlayback();
    clearOttoPlayback();
  }

  /* ── Frame illustrations are built above ─────────────────────────────── */

  /* ── Shared markup bits ──────────────────────────────────────────────── */

  function statusPill(recap) {
    return `<span class="status-pill st-${recap.statusKey}">${esc(STATUS_LABEL[recap.statusKey])}</span>`;
  }

  function selectField({ value, options, dataFilter, focusKey, ariaLabel, active = false }) {
    const opts = options.map(([optionValue, optionLabel]) => `<option value="${esc(optionValue)}"${optionValue === value ? " selected" : ""}>${esc(optionLabel)}</option>`).join("");
    return `<span class="select-wrap${active ? " is-active" : ""}"><select data-filter="${esc(dataFilter)}" data-focus-key="${esc(focusKey)}" aria-label="${esc(ariaLabel)}">${opts}</select>${icon("chevronDown", 13, "select-chevron")}</span>`;
  }

  function renderProtoBar() {
    const labels = { workspace: "Workspace", floating: "Floating Otto", "in-app": "In-app Otto" };
    return `
      <header class="proto-bar">
        <div class="proto-brand">
          <span class="proto-brand-mark">${icon("listChecks", 11)}</span>
          <span class="proto-brand-title">Work OS prototype</span>
          <span class="proto-brand-sep">/</span>
          <span class="proto-brand-sub">Tasks &amp; Recaps</span>
        </div>
        <div class="proto-switch" role="tablist" aria-label="Prototype surface">
          ${SURFACES.map((surface) => `<button type="button" role="tab" aria-selected="${state.surface === surface}" data-action="set-surface" data-surface="${surface}">${labels[surface]}</button>`).join("")}
        </div>
        <div class="proto-right">
          <span class="proto-hint">Try “View in App” from Otto Recaps</span>
          <button type="button" class="proto-reset" data-action="reset-prototype">Reset</button>
        </div>
      </header>`;
  }

  /* ── Workspace chrome ────────────────────────────────────────────────── */

  function renderRail() {
    const items = [
      ["Overview", "layoutDashboard", null],
      ["People", "users", null],
      ["Tasks & Recaps", "listChecks", null],
      ["EOD Review", "fileText", "2"],
      ["Payroll", "wallet", null],
      ["Insights", "activity", null],
      ["Evidence", "shieldCheck", null],
      ["Settings", "sliders", null],
    ];
    return `
      <aside class="rail" aria-label="Work OS navigation">
        <div class="rail-brand">
          <img src="./assets/work-os-mark.svg" width="26" height="26" alt="">
          <span>Work OS</span>
        </div>
        <button type="button" class="rail-workspace" data-action="nav-stub" data-label="Workspace switcher">
          <span class="rail-workspace-copy"><span>Workspace</span><strong>${esc(DATA.workspace)}</strong></span>
          ${icon("chevronsUpDown", 13)}
        </button>
        <p class="rail-label">Workspace</p>
        <nav class="rail-nav" aria-label="Workspace sections">
          ${items.map(([label, iconName, badge]) => {
            const active = label === "Tasks & Recaps";
            return `<button type="button" class="rail-item" ${active ? 'aria-current="page"' : ""} data-action="${active ? "nav-stub" : "nav-stub"}" data-label="${esc(label)}" title="${esc(label)}">
              ${icon(iconName, 15)}<span class="rail-item-label">${esc(label)}</span>${badge ? `<span class="rail-badge" aria-label="${badge} awaiting review">${badge}</span>` : ""}
            </button>`;
          }).join("")}
        </nav>
        <div class="rail-spacer"></div>
        <div class="rail-viewer">
          <span class="avatar">${esc(DATA.viewer.initials)}</span>
          <span class="rail-viewer-copy"><strong>${esc(DATA.viewer.name)}</strong><span>${esc(DATA.viewer.role)}</span></span>
        </div>
      </aside>`;
  }

  function renderMasthead() {
    return `
      <header class="masthead">
        <div>
          <h1>Tasks &amp; Recaps</h1>
          <div class="masthead-meta">
            <span>Thursday, December 17</span>
            <span>${esc(DATA.workspace)}</span>
            <span class="meta-dot">Workspace ready</span>
          </div>
        </div>
        <div class="mast-actions">
          <button type="button" class="ask-otto" data-action="open-inapp-otto" data-focus-key="ask-otto" title="Open Admin Otto" aria-label="Ask Otto">
            ${icon("messageCircle", 14)}<span>Ask Otto</span>
          </button>
          <button type="button" class="icon-button${state.refreshing ? " is-spinning" : ""}" data-action="refresh" data-focus-key="mast-refresh" aria-label="Refresh ${state.view === "tasks" ? "tasks" : "recaps"}" title="Refresh this view"${state.refreshing ? " disabled" : ""}>
            ${icon("refresh", 15)}
          </button>
          <span class="avatar mast-avatar" aria-hidden="true">${esc(DATA.viewer.initials)}</span>
        </div>
      </header>`;
  }

  function renderViewBar() {
    const stats = taskStats();
    const inRange = recapsInRange();
    const awaiting = inRange.filter((recap) => recap.statusKey === "awaiting").length;
    const daysLabel = state.recapFilters.range === "today" ? "today" : "in the last 7 days";
    const summary = state.view === "tasks"
      ? `<span><strong>${stats.open}</strong> open</span><span class="view-summary-dot" aria-hidden="true"></span><span class="${stats.overdue ? "is-warn" : ""}"><strong>${stats.overdue}</strong> overdue</span><span class="view-summary-dot" aria-hidden="true"></span><span><strong>${stats.completed}</strong> completed this week</span>`
      : `<span><strong>${inRange.length}</strong> ${inRange.length === 1 ? "recap" : "recaps"} ${daysLabel}</span><span class="view-summary-dot" aria-hidden="true"></span><span class="${awaiting ? "is-warn" : ""}"><strong>${awaiting}</strong> awaiting review</span>`;
    return `
      <div class="view-bar">
        <div class="view-tabs" role="tablist" aria-label="Tasks and recaps views">
          <button type="button" class="view-tab" role="tab" id="view-tab-tasks" aria-selected="${state.view === "tasks"}" aria-controls="view-panel" tabindex="${state.view === "tasks" ? "0" : "-1"}" data-action="switch-view" data-view="tasks" data-focus-key="view-tab-tasks">
            ${icon("listChecks", 15)}Tasks<span class="tab-count">${stats.open}</span>
          </button>
          <button type="button" class="view-tab" role="tab" id="view-tab-recaps" aria-selected="${state.view === "recaps"}" aria-controls="view-panel" tabindex="${state.view === "recaps" ? "0" : "-1"}" data-action="switch-view" data-view="recaps" data-focus-key="view-tab-recaps">
            ${icon("activity", 15)}Recaps<span class="tab-count">${inRange.length}</span>
          </button>
        </div>
        <div class="view-summary">${summary}</div>
      </div>`;
  }

  /* ── Recaps ──────────────────────────────────────────────────────────── */

  function renderRecapsToolbar() {
    const filters = state.recapFilters;
    const personOptions = [["all", "All people"], ...PERSON_KEYS.map((key) => [key, DATA.people[key].name])];
    const statusOptions = [
      ["all", "All statuses"],
      ["awaiting", "Awaiting review"],
      ["confirmed", "Confirmed"],
      ["amended", "Corrected"],
      ["auto", "Auto-approved"],
    ];
    const rangeOptions = [["7", "Last 7 days"], ["today", "Today"]];
    const filtersActive = filters.search || filters.person !== "all" || filters.status !== "all" || filters.range !== "7";
    return `
      <div class="toolbar" role="search" aria-label="Filter recaps">
        <label class="search-field">
          ${icon("search", 14)}
          <input type="search" value="${esc(filters.search)}" placeholder="Search recaps" aria-label="Search recaps" data-filter="recap-search" data-focus-key="recap-search" autocomplete="off">
        </label>
        ${selectField({ value: filters.person, options: personOptions, dataFilter: "recap-person", focusKey: "recap-person-filter", ariaLabel: "Filter recaps by person", active: filters.person !== "all" })}
        ${selectField({ value: filters.status, options: statusOptions, dataFilter: "recap-status", focusKey: "recap-status-filter", ariaLabel: "Filter recaps by review status", active: filters.status !== "all" })}
        ${selectField({ value: filters.range, options: rangeOptions, dataFilter: "recap-range", focusKey: "recap-range-filter", ariaLabel: "Recap date range", active: filters.range !== "7" })}
        ${filtersActive ? `<button type="button" class="link-button" data-action="clear-recap-filters" data-focus-key="clear-recap-filters">Clear filters</button>` : ""}
        <span class="toolbar-spacer"></span>
        <span class="updated-note" role="status">${state.refreshing ? "Refreshing…" : `Updated ${relativeUpdated(state.refreshedAt)}`}</span>
        <button type="button" class="icon-button${state.refreshing ? " is-spinning" : ""}" data-action="refresh" data-focus-key="refresh-recaps" aria-label="Refresh recaps" title="Refresh recaps"${state.refreshing ? " disabled" : ""}>${icon("refresh", 15)}</button>
      </div>`;
  }

  function dayHeading(recap, dayCount) {
    const prefix = recap.dayOffset === 0 ? "Today · " : recap.dayOffset === 1 ? "Yesterday · " : "";
    return `<h3 class="ledger-day"><span>${esc(prefix + recap.dateLabel)}</span><span>${plural(dayCount, "recap")}</span></h3>`;
  }

  function renderLedger() {
    const list = visibleRecaps();
    const shown = list.slice(0, state.recapLimit);
    if (!shown.length) {
      return `
        <div class="empty-panel">
          <span class="empty-icon">${icon("search", 15)}</span>
          <h3>No recaps match these filters</h3>
          <p>Try a different person, status, or date range. Recaps appear after Otto summarizes a ready work interval.</p>
          <button type="button" class="btn btn-sm" data-action="clear-recap-filters">Clear filters</button>
        </div>`;
    }
    const groups = [];
    shown.forEach((recap) => {
      const last = groups[groups.length - 1];
      if (last && last.dayOffset === recap.dayOffset) last.items.push(recap);
      else groups.push({ dayOffset: recap.dayOffset, items: [recap] });
    });
    const rows = groups.map((group) => {
      const first = group.items[0];
      return `
        ${dayHeading(first, group.items.length)}
        <ul class="ledger-list">
          ${group.items.map((recap) => {
            const person = personOf(recap);
            const selected = state.selectedRecapId === recap.id;
            return `
              <li class="ledger-item">
                <button type="button" class="recap-row${selected ? " is-selected" : ""}" data-action="select-recap" data-recap-id="${recap.id}" data-recap-row="${recap.id}" data-focus-key="recap-row-${recap.id}" aria-pressed="${selected}" aria-label="Open recap for ${esc(person.name)}: ${esc(recap.headline)}">
                  <span class="recap-time">
                    <span class="recap-time-main">${esc(recap.windowShort)}</span>
                    <span class="recap-time-zone">${esc(recap.timeSuffix)}</span>
                  </span>
                  <span class="recap-main">
                    <span class="recap-topline">
                      <span class="recap-person">${esc(person.name)}</span>
                      ${statusPill(recap)}
                    </span>
                    <span class="recap-headline">${esc(recap.headline)}</span>
                    <span class="recap-detail">${esc(recap.detail)}</span>
                    <span class="recap-evidence">
                      ${recapEvidencePairs(recap)}
                      <span class="recap-review-note">${esc(recap.reviewedShort)}</span>
                    </span>
                  </span>
                  <span class="recap-chevron">${icon("chevronRight", 16)}</span>
                </button>
              </li>`;
          }).join("")}
        </ul>`;
    }).join("");
    const footer = list.length > shown.length
      ? `<div class="ledger-footer"><span>Showing ${shown.length} of ${list.length} matching recaps</span><button type="button" class="btn btn-sm" data-action="load-more-recaps" data-focus-key="load-more-recaps">Load ${Math.min(4, list.length - shown.length)} more</button></div>`
      : `<div class="ledger-footer"><span>Showing ${shown.length} of ${list.length} ${list.length === 1 ? "recap" : "recaps"}</span></div>`;
    return `<div class="ledger-panel">${rows}</div>${footer}`;
  }

  function renderFolioEmpty() {
    const inRange = recapsInRange();
    const frames = inRange.reduce((sum, recap) => sum + recap.screenshots.length, 0);
    const github = inRange.reduce((sum, recap) => sum + recap.github.length, 0);
    const ghl = inRange.reduce((sum, recap) => sum + recap.ghl.length, 0);
    return `
      <aside class="folio" aria-label="Recap folio">
        <div class="folio-empty">
          <div class="folio-empty-head">
            <h2>Recap folio</h2>
            <span class="folio-empty-mark">${icon("fileText", 16)}</span>
          </div>
          <div class="folio-empty-copy">
            <h3>Open a recap to read its evidence</h3>
            <p>Choose a recap from the ledger. Its summary, captured frames, provider events, linked work, and provenance stay together here.</p>
          </div>
          <dl class="folio-stats">
            <div><dt>Recaps in range</dt><dd>${inRange.length}</dd></div>
            <div><dt>Frames analyzed</dt><dd>${frames}</dd></div>
            <div><dt>GitHub events</dt><dd>${github}</dd></div>
            <div><dt>GHL actions</dt><dd>${ghl}</dd></div>
          </dl>
          <p class="folio-empty-note">Every recap is evidence-bounded. Screenshots and provider events are context, never proof of completion or attendance.</p>
        </div>
      </aside>`;
  }

  function renderPlaybackStrip(prefix, playback, duration, onStopAction = "toggle-folio-listen") {
    if (!playback) return "";
    if (playback.status === "finished") {
      return `
        <div class="playback-strip is-finished" role="status">
          ${icon("check", 13)}
          <span class="playback-label">Read complete. The recap is still here.</span>
        </div>`;
    }
    return `
      <div class="playback-strip" role="status" aria-live="polite">
        ${icon("volume2", 13)}
        <span class="playback-label">Otto is reading</span>
        <div class="playback-progress" role="progressbar" aria-label="Recap reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(playback.progress * 100)}">
          <div class="playback-fill" data-${prefix}-progress style="width:${Math.round(playback.progress * 100)}%"></div>
        </div>
        <span class="playback-time" data-${prefix}-time>${formatClock(playback.progress * duration)} / ${formatClock(duration)}</span>
        <button type="button" class="link-button" data-action="${onStopAction}" data-focus-key="${prefix}-playback-stop">Stop</button>
      </div>`;
  }

  function renderSection({ recap, key, title, iconName, count, open, content, extraClass = "" }) {
    const bodyId = `folio-section-${recap.id}-${key}`;
    return `
      <section class="folio-section${open ? " is-open" : ""}${extraClass ? ` ${extraClass}` : ""}" data-section="${key}">
        <button type="button" class="folio-section-toggle" data-action="toggle-section" data-section="${key}" data-focus-key="section-${key}" aria-expanded="${open}" aria-controls="${bodyId}">
          <span class="section-icon">${icon(iconName, 14)}</span>
          <span class="section-title">${esc(title)}</span>
          ${count ? `<span class="section-count">${esc(count)}</span>` : ""}
          <span class="section-chevron">${icon("chevronDown", 15)}</span>
        </button>
        <div class="folio-section-body" id="${bodyId}"${open ? "" : " inert"}>
          <div class="folio-section-inner"><div class="section-content">${content}</div></div>
        </div>
      </section>`;
  }

  function renderFolio(recap) {
    ensureOpenSections(recap);
    const person = personOf(recap);
    const open = state.openSections[recap.id];
    const firstName = person.name.split(" ")[0];
    const playback = state.folioPlayback && state.folioPlayback.recapId === recap.id ? state.folioPlayback : null;
    const isPlaying = playback?.status === "playing";
    const isFinished = playback?.status === "finished";
    const currentList = visibleRecaps();
    const navigationList = currentList.some((item) => item.id === recap.id) ? currentList : RECAPS_SORTED;
    const navIndex = navigationList.findIndex((item) => item.id === recap.id);
    const navCount = navigationList.length;
    const sectionKeys = ["activities", "screenshots", "github", "ghl", "work", "provenance"];
    const anyOpen = sectionKeys.some((key) => key in open && open[key]);

    const activitiesContent = `
      ${recap.statusKey === "awaiting" ? `<div class="pending-note">${icon("info", 13)}<span>AI-inferred from ${recap.coverage.analyzed} of ${recap.coverage.recorded} recorded frames. The employee has not reviewed this recap yet.</span></div>` : ""}
      <ul class="activity-list">
        ${recap.activities.map((entry) => `<li class="activity-item"><span class="activity-time">${esc(entry.time)}</span><span class="activity-text">${esc(entry.text)}</span></li>`).join("")}
      </ul>
      ${recap.flow.length > 1 ? `<div class="flow-row"><span class="flow-label">Flow</span>${recap.flow.map((phase, index) => `${index > 0 ? `<span class="flow-sep">${icon("chevronRight", 11)}</span>` : ""}<span class="flow-chip">${esc(phase)}</span>`).join("")}</div>` : ""}
      ${recap.employeeNote ? `<div class="employee-note"><strong>Employee correction</strong><p>${esc(recap.employeeNote)}</p></div>` : ""}`;

    const screenshotsContent = `
      <div class="frame-list">
        ${recap.screenshots.map((frame, index) => {
          if (!frame.retained) {
            return `
              <div class="frame-row is-expired">
                <span class="frame-thumb is-expired">${icon("imageOff", 16)}</span>
                <span class="frame-copy">
                  <span class="frame-meta"><span class="frame-time">${esc(frame.time)}</span><span class="app-chip">${esc(frame.app)}</span></span>
                  <span class="frame-summary">${esc(frame.summary)}</span>
                  <span class="frame-retention">Image expired · summary retained</span>
                </span>
              </div>`;
          }
          return `
            <button type="button" class="frame-row" data-action="open-frame" data-recap-id="${recap.id}" data-frame-index="${index}" data-frame-open="${recap.id}-${index}" data-focus-key="frame-${index}" aria-label="Open screenshot captured at ${esc(frame.time)} in ${esc(frame.app)}: ${esc(frame.summary)}">
              <span class="frame-thumb">${frameVisual(frame.visual)}</span>
              <span class="frame-copy">
                <span class="frame-meta"><span class="frame-time">${esc(frame.time)}</span><span class="app-chip">${esc(frame.app)}</span>${frame.usedInModel ? '<span class="frame-retention">Used in recap</span>' : ""}</span>
                <span class="frame-summary">${esc(frame.summary)}</span>
                <span class="frame-retention">Retained for 30 days · select to inspect</span>
              </span>
            </button>`;
        }).join("")}
      </div>`;

    const githubContent = `
      <div class="provider-list">
        ${recap.github.map((item) => `
          <div class="provider-item">
            <span class="provider-icon">${icon("github", 14)}</span>
            <div class="provider-copy">
              <span class="relation-tag${item.relation === "performed" ? " is-performed" : ""}">${item.relation === "performed" ? `Performed by ${esc(firstName)}` : `Triggered by ${esc(firstName)}’s work`}</span>
              <span class="provider-title">${esc(item.title)}</span>
              <span class="provider-meta">${esc(item.meta)}</span>
            </div>
            <a class="provider-open" href="${esc(item.url)}" target="_blank" rel="noreferrer">Open ${icon("externalLink", 11)}</a>
          </div>`).join("")}
      </div>
      <p class="section-note">Recorded by GitHub. Context for this interval, not task completion.</p>`;

    const ghlContent = `
      <div class="provider-list">
        ${recap.ghl.map((item) => `
          <div class="provider-item">
            <span class="provider-icon">${icon("cable", 14)}</span>
            <div class="provider-copy">
              <span class="relation-tag${item.relation === "performed" ? " is-performed" : ""}">${item.relation === "performed" ? `Performed by ${esc(firstName)}` : "Shared context"}</span>
              <span class="provider-title">${esc(item.title)}</span>
              <span class="provider-meta">${esc(item.meta)}</span>
            </div>
          </div>`).join("")}
      </div>
      <p class="section-note">Recorded by GoHighLevel. Shared or contextual items never count as personal output.</p>`;

    const linkedTaskCount = recap.workRecord.tasks.length + recap.workRecord.completions.length;
    const workContent = `
      <div class="record-stack">
        <div class="record-block">
          <span class="record-label">Day focus</span>
          <p class="record-focus">${esc(recap.workRecord.focus)}</p>
        </div>
        ${recap.workRecord.tasks.length ? `<div class="record-block">
          <span class="record-label">Linked tasks · task record</span>
          <div class="record-task-list">
            ${recap.workRecord.tasks.map((task) => `<div class="record-task"><span class="record-task-copy">${esc(task.title)}<small>${esc(task.meta)}</small></span><span class="task-status${task.status === "Done" ? " is-done" : task.status === "Overdue" ? " is-overdue" : ""}">${esc(task.status)}</span></div>`).join("")}
          </div>
        </div>` : ""}
        ${recap.workRecord.completions.length ? `<div class="record-block">
          <span class="record-label">Completions recorded</span>
          ${recap.workRecord.completions.map((entry) => `<div class="record-completion">${icon("check", 13)}<span>${esc(entry.title)}<small>${esc(entry.time)} · ${esc(entry.meta)}</small></span></div>`).join("")}
        </div>` : `<div class="record-block"><span class="record-label">Task completions</span><p class="record-none">No task completions were recorded in this window. Screenshots alone never set completion.</p></div>`}
        ${recap.looms.length ? `<div class="record-block">
          <span class="record-label">Recordings</span>
          <div class="record-task-list">
            ${recap.looms.map((loom) => `<div class="record-task"><span class="record-task-copy">${esc(loom.title)}<small>${esc(loom.meta)}</small></span><span class="task-status">${esc(loom.length)}</span></div>`).join("")}
          </div>
        </div>` : ""}
      </div>`;

    const memoryLine = recap.coverage.memoryUsed ? "Used for day focus and confirmed context; never screenshot evidence." : "Not used for this interval.";
    const provenanceContent = `
      <dl class="prov-grid">
        <dt>Review state</dt><dd>${esc(STATUS_LABEL[recap.statusKey])}</dd>
        <dt>${recap.statusKey === "awaiting" ? "Reviewed" : "Reviewed / approved"}</dt><dd>${recap.reviewedLong ? esc(recap.reviewedLong) : "Not yet reviewed"}</dd>
        <dt>Generated</dt><dd>Otto · ${esc(recap.provenance.generatedAt)}</dd>
        <dt>Window</dt><dd>${esc(recap.dateLabel)} · ${esc(recap.windowRange)} (${esc(person.timezone)})</dd>
        <dt>Coverage</dt><dd>${recap.coverage.analyzed} of ${recap.coverage.recorded} frames analyzed${recap.coverage.githubEvents ? ` · ${plural(recap.coverage.githubEvents, "GitHub event")} considered` : ""}${recap.coverage.ghlEvents ? ` · ${plural(recap.coverage.ghlEvents, "GHL action")} considered` : ""}</dd>
        <dt>Memory context</dt><dd>${esc(memoryLine)}</dd>
        <dt>Retention</dt><dd>Screenshots retained for 30 days; summaries remain after images expire.</dd>
        ${recap.provenance.payDate ? `<dt>Payroll auto-approval</dt><dd>${esc(recap.provenance.payDate)} · a system decision, not an employee confirmation.</dd>` : ""}
        <dt>Review version</dt><dd>v${recap.provenance.reviewVersion}</dd>
      </dl>
      <p class="prov-note">Observed activity is context. It does not establish task completion, attendance, productivity, or pay eligibility.</p>`;

    return `
      <aside class="folio" aria-label="Recap details for ${esc(person.name)}" tabindex="-1" data-scroll-key="folio-scroll">
        <header class="folio-head">
          <span class="folio-head-label">Recap detail</span>
          <div class="folio-head-actions">
            <button type="button" class="icon-button is-quiet" data-action="step-recap" data-dir="-1" data-focus-key="step-recap-prev" aria-label="Previous recap" title="Previous recap"${navCount <= 1 ? " disabled" : ""}>${icon("chevronLeft", 15)}</button>
            <button type="button" class="icon-button is-quiet" data-action="step-recap" data-dir="1" data-focus-key="step-recap-next" aria-label="Next recap" title="Next recap"${navCount <= 1 ? " disabled" : ""}>${icon("chevronRight", 15)}</button>
            <span class="head-divider" aria-hidden="true"></span>
            <button type="button" class="icon-button is-quiet" data-action="close-recap" data-focus-key="close-recap" aria-label="Close recap details" title="Close recap details">${icon("x", 15)}</button>
          </div>
        </header>
        <div class="folio-body">
          <div class="folio-person">
            <span class="avatar is-lg">${esc(person.initials)}</span>
            <span class="folio-person-copy"><strong>${esc(person.name)}</strong><span>${esc(person.role)} · ${esc(person.timezone)}</span></span>
            ${statusPill(recap)}
          </div>
          <p class="folio-window">${icon("calendar", 13)}<span>${esc(recap.dateLabel)} · ${esc(recap.windowRange)}</span></p>
          <h2 class="folio-headline" id="folio-title" tabindex="-1">${esc(recap.headline)}</h2>
          <p class="folio-detail">${esc(recap.detail)}</p>
          <div class="folio-actions">
            <button type="button" class="btn btn-listen${isPlaying ? " is-playing" : ""}" data-action="toggle-folio-listen" data-recap-id="${recap.id}" data-focus-key="folio-listen" aria-pressed="${isPlaying}" aria-label="${isPlaying ? `Stop reading the recap for ${person.name}` : `${isFinished ? "Listen again" : "Listen"} to the recap for ${person.name}`}">
              ${icon(isPlaying ? "square" : "volume2", 14)} ${isPlaying ? "Stop" : isFinished ? "Listen again" : "Listen"}
            </button>
            <button type="button" class="btn btn-quiet" data-action="copy-recap-link" data-recap-id="${recap.id}" data-focus-key="copy-link">${icon("link", 13)} Copy link</button>
            <span class="folio-evidence-count">${escapeCounts(recap)}</span>
          </div>
          ${renderPlaybackStrip("folio", playback, 20, "toggle-folio-listen")}
          <div class="folio-sections">
            <div class="folio-sections-head">
              <span>Details &amp; evidence</span>
              <button type="button" class="link-button" data-action="toggle-all-sections" data-focus-key="toggle-all-sections">${anyOpen ? "Collapse all" : "Expand all"}</button>
            </div>
            ${renderSection({ recap, key: "activities", title: "Observed activity", iconName: "activity", count: plural(recap.activities.length, "item"), open: open.activities, content: activitiesContent })}
            ${renderSection({ recap, key: "screenshots", title: "Screenshots", iconName: "camera", count: plural(recap.screenshots.length, "frame"), open: open.screenshots, content: screenshotsContent })}
            ${recap.github.length ? renderSection({ recap, key: "github", title: "GitHub activity", iconName: "github", count: plural(recap.github.length, "event"), open: open.github, content: githubContent }) : ""}
            ${recap.ghl.length ? renderSection({ recap, key: "ghl", title: "GoHighLevel activity", iconName: "cable", count: plural(recap.ghl.length, "action"), open: open.ghl, content: ghlContent }) : ""}
            ${renderSection({ recap, key: "work", title: "Work record", iconName: "briefcase", count: linkedTaskCount ? `${linkedTaskCount} linked` : "Context", open: open.work, content: workContent })}
            ${renderSection({ recap, key: "provenance", title: "Source & provenance", iconName: "shieldCheck", count: "", open: open.provenance, content: provenanceContent })}
          </div>
          <p class="folio-footnote">${icon("info", 12)}<span>Observed activity is context, not task completion or attendance.</span></p>
        </div>
      </aside>`;
  }

  function escapeCounts(recap) {
    return recapEvidenceSummary(recap);
  }

  function renderRecapsBody() {
    const selected = getRecap(state.selectedRecapId);
    return `
      <div class="recaps-split${selected ? " has-selection" : ""}" id="view-panel" role="tabpanel" aria-labelledby="view-tab-recaps">
        <div class="ledger-scroll" data-scroll-key="ledger-scroll">${renderLedger()}</div>
        <div class="folio-shell">
          ${selected ? '<button type="button" class="folio-scrim" data-action="close-recap" aria-label="Close recap details"></button>' : ""}
          ${selected ? renderFolio(selected) : renderFolioEmpty()}
        </div>
      </div>`;
  }

  /* ── Tasks ───────────────────────────────────────────────────────────── */

  function renderTasksToolbar() {
    const filters = state.taskFilters;
    const statuses = [["open", "Open"], ["completed", "Completed"], ["all", "All"]];
    const personOptions = [["all", "All people"], ...PERSON_KEYS.map((key) => [key, DATA.people[key].name])];
    const projectOptions = [["all", "All projects"], ...projectNames().map((name) => [name, name])];
    const filtersActive = filters.search || filters.person !== "all" || filters.project !== "all" || filters.status !== "open";
    return `
      <div class="toolbar" role="search" aria-label="Filter tasks">
        <div class="mini-seg" role="group" aria-label="Task status filter">
          ${statuses.map(([value, label]) => `<button type="button" aria-pressed="${filters.status === value}" data-action="set-task-status" data-status="${value}" data-focus-key="task-status-${value}">${label}</button>`).join("")}
        </div>
        <label class="search-field">
          ${icon("search", 14)}
          <input type="search" value="${esc(filters.search)}" placeholder="Search tasks" aria-label="Search tasks" data-filter="task-search" data-focus-key="task-search" autocomplete="off">
        </label>
        ${selectField({ value: filters.person, options: personOptions, dataFilter: "task-person", focusKey: "task-person-filter", ariaLabel: "Filter tasks by person", active: filters.person !== "all" })}
        ${selectField({ value: filters.project, options: projectOptions, dataFilter: "task-project", focusKey: "task-project-filter", ariaLabel: "Filter tasks by project", active: filters.project !== "all" })}
        ${filtersActive ? `<button type="button" class="link-button" data-action="clear-task-filters" data-focus-key="clear-task-filters">Clear filters</button>` : ""}
        <span class="toolbar-spacer"></span>
        <button type="button" class="btn btn-primary" data-action="open-add-task" data-focus-key="add-task-open">${icon("plus", 14)} Add task</button>
      </div>`;
  }

  function sortHeader(key, label) {
    const sort = state.taskFilters.sort;
    const active = sort.key === key;
    const direction = sort.dir === 1 ? "ascending" : "descending";
    const nextDirection = active && sort.dir === 1 ? "descending" : active ? "ascending" : (key === "created" ? "newest first" : key === "due" ? "earliest first" : key === "status" ? "overdue first" : "A to Z");
    const ariaLabel = active ? `${label}, sorted ${direction}. Activate to sort ${nextDirection}.` : `Sort by ${label}, ${nextDirection}.`;
    return `<th scope="col"${active ? ` aria-sort="${direction}"` : ""}><button type="button" class="sort-btn${active ? " is-active" : ""}" data-action="sort-tasks" data-sort-key="${key}" data-focus-key="sort-${key}" aria-label="${esc(ariaLabel)}">${esc(label)}${icon(active ? (sort.dir === 1 ? "arrowUp" : "arrowDown") : "chevronsUpDown", 11)}</button></th>`;
  }

  function renderTasksBody() {
    const rows = filteredTasks();
    const table = rows.length ? `
      <div class="tasks-panel">
        <table class="task-table">
          <colgroup>
            <col class="col-main"><col class="col-assignees"><col class="col-created"><col class="col-due"><col class="col-status"><col class="col-action">
          </colgroup>
          <thead>
            <tr>
              ${sortHeader("title", "Task")}
              ${sortHeader("assignees", "Assignees")}
              ${sortHeader("created", "Created")}
              ${sortHeader("due", "Due")}
              ${sortHeader("status", "Status")}
              <th scope="col"><span class="sr-only">Open source</span></th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((task) => {
              const stateName = taskState(task);
              const due = effectiveDue(task);
              const dueRecorded = Boolean(task.dueDate);
              const assignees = task.assignees.length ? task.assignees.join(", ") : "Unassigned";
              const metaBits = [task.project || "No project"];
              if (task.priority) metaBits.push(`${task.priority} priority`);
              if (task.labels.length) metaBits.push(task.labels.join(", "));
              return `
                <tr tabindex="0" data-action="open-task" data-task-id="${task.id}" data-focus-key="task-row-${task.id}" aria-label="Open task ${esc(task.title)}">
                  <td data-label="Task">
                    <div class="task-title-cell">
                      <button type="button" class="complete-btn${task.completed ? " is-done" : ""}" data-action="toggle-task" data-task-id="${task.id}" data-focus-key="task-complete-${task.id}" aria-label="${task.completed ? `Reopen ${esc(task.title)}` : `Complete ${esc(task.title)}`}" title="${task.completed ? "Reopen task" : "Mark complete"}">
                        ${icon("check", 11)}
                      </button>
                      <span class="task-copy">
                        <span class="task-title${task.completed ? " is-done" : ""}">${esc(task.title)}</span>
                        ${task.description ? `<span class="task-desc">${esc(task.description)}</span>` : ""}
                        <span class="task-meta-line">${esc(metaBits.join(" · "))}</span>
                      </span>
                    </div>
                  </td>
                  <td data-label="Assignees"><span class="${task.assignees.length ? "" : "task-quiet"}">${esc(assignees)}</span></td>
                  <td data-label="Created"><span class="task-date">${esc(formatShortDate(task.createdAt))}</span></td>
                  <td data-label="Due" data-due="${dueRecorded ? "date" : "none"}">
                    ${dueRecorded
                      ? `<span class="task-date${stateName === "overdue" ? " is-overdue" : ""}">${esc(formatShortDate(task.dueDate))}</span>`
                      : `<span class="task-date is-default" title="Defaults to one day after creation: ${esc(formatShortDate(due))}">No due date</span>`}
                  </td>
                  <td data-label="Status"><span class="task-pill${stateName === "done" ? " is-done" : stateName === "overdue" ? " is-overdue" : ""}">${taskStateLabel(task)}</span></td>
                  <td class="task-action-cell">
                    ${task.url ? `<a class="task-ext" href="${esc(task.url)}" target="_blank" rel="noreferrer" aria-label="Open ${esc(task.title)} in its provider" title="Open in provider">${icon("externalLink", 13)}</a>` : ""}
                  </td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
      <div class="tasks-footer">
        <span>Showing ${rows.length} ${rows.length === 1 ? "task" : "tasks"}${rows.length !== state.tasks.length ? ` of ${state.tasks.length}` : ""}. Search and sorting apply to the loaded record.</span>
        <span>${taskStats().open} open · ${taskStats().overdue} overdue · ${taskStats().completed} completed</span>
      </div>`
      : `<div class="tasks-panel"><div class="tasks-empty"><div class="empty-panel" style="border:0;padding:0;background:transparent">
          <span class="empty-icon">${icon("listChecks", 15)}</span>
          <h3>${state.taskFilters.status === "open" ? "No open tasks match" : "No tasks match these filters"}</h3>
          <p>Change the filters, clear the search, or add a task.</p>
          <button type="button" class="btn btn-sm" data-action="clear-task-filters">Clear filters</button>
        </div></div></div>`;

    return `<div class="tasks-scroll" id="view-panel" role="tabpanel" aria-labelledby="view-tab-tasks" data-scroll-key="tasks-scroll">${table}</div>`;
  }

  /* ── Task drawers ────────────────────────────────────────────────────── */

  function taskById(id) {
    return state.tasks.find((task) => task.id === id) || null;
  }

  function renderTaskOverlays() {
    let markup = "";
    if (state.addTaskOpen) {
      const draft = state.taskDraft;
      const assigneeOptions = [["", "Unassigned"], ...PERSON_KEYS.map((key) => [key, DATA.people[key].name])];
      markup += `
        <div class="overlay">
          <button type="button" class="overlay-scrim" data-action="close-add-task" aria-label="Close add task"></button>
          <section class="drawer" role="dialog" aria-modal="true" aria-labelledby="add-task-title">
            <header class="drawer-head">
              <div>
                <h2 id="add-task-title">Add a task</h2>
                <p>It lands in the TASKS project and the organization record immediately.</p>
              </div>
              <button type="button" class="icon-button is-quiet" data-action="close-add-task" aria-label="Close add task" data-focus-key="add-task-close">${icon("x", 15)}</button>
            </header>
            <div class="drawer-body">
              <form id="add-task-form" class="form-stack" novalidate>
                <label class="form-field">Title
                  <input id="add-task-title-input" type="text" value="${esc(draft.title)}" placeholder="What needs to be done?" data-task-field="title" autocomplete="off">
                </label>
                <label class="form-field">Description
                  <textarea placeholder="Context, links, or acceptance notes." data-task-field="description">${esc(draft.description)}</textarea>
                </label>
                <div class="form-grid">
                  <label class="form-field">Assignee
                    <select data-task-field="assignee">
                      ${assigneeOptions.map(([value, label]) => `<option value="${esc(value)}"${draft.assignee === value ? " selected" : ""}>${esc(label)}</option>`).join("")}
                    </select>
                  </label>
                  <label class="form-field">Due date
                    <input type="date" value="${esc(draft.dueDate)}" data-task-field="dueDate">
                  </label>
                </div>
                <label class="form-field">Priority
                  <select data-task-field="priority">
                    ${[["", "None"], ["Low", "Low"], ["Medium", "Medium"], ["High", "High"]].map(([value, label]) => `<option value="${esc(value)}"${draft.priority === value ? " selected" : ""}>${esc(label)}</option>`).join("")}
                  </select>
                </label>
                ${state.taskFormError ? `<p class="form-error" role="alert">${esc(state.taskFormError)}</p>` : ""}
                <p class="form-hint">Prototype only — no request leaves this page.</p>
              </form>
            </div>
            <footer class="drawer-foot">
              <button type="button" class="btn" data-action="close-add-task">Cancel</button>
              <button type="submit" form="add-task-form" class="btn btn-primary" data-focus-key="create-task">${icon("plus", 14)} Create task</button>
            </footer>
          </section>
        </div>`;
    }
    const selectedTask = taskById(state.selectedTaskId);
    if (selectedTask) {
      const stateName = taskState(selectedTask);
      const due = effectiveDue(selectedTask);
      const assignees = selectedTask.assignees.length ? selectedTask.assignees.join(", ") : "Unassigned";
      markup += `
        <div class="overlay">
          <button type="button" class="overlay-scrim" data-action="close-task-detail" aria-label="Close task details"></button>
          <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="task-detail-title">
            <header class="drawer-head">
              <div>
                <h2>Task</h2>
                <p>${esc(selectedTask.project)} · organization task record</p>
              </div>
              <button type="button" class="icon-button is-quiet" data-action="close-task-detail" data-focus-key="task-detail-close" aria-label="Close task details">${icon("x", 15)}</button>
            </header>
            <div class="drawer-body" data-scroll-key="task-detail-scroll">
              <p style="margin:0 0 8px"><span class="task-pill${stateName === "done" ? " is-done" : stateName === "overdue" ? " is-overdue" : ""}">${taskStateLabel(selectedTask)}</span></p>
              <h3 class="detail-title" id="task-detail-title" tabindex="-1">${esc(selectedTask.title)}</h3>
              <p class="detail-desc">${esc(selectedTask.description || "No description was added.")}</p>
              <div class="kv-grid">
                <div class="kv"><span>Assignees</span><strong>${esc(assignees)}</strong></div>
                <div class="kv"><span>Project</span><strong>${esc(selectedTask.project)}</strong></div>
                <div class="kv"><span>Created</span><strong>${esc(formatShortDate(selectedTask.createdAt))}</strong></div>
                <div class="kv"><span>Due</span><strong>${selectedTask.dueDate ? esc(formatShortDate(selectedTask.dueDate)) : `No recorded due date · defaults to ${esc(formatShortDate(due))}`}</strong></div>
                <div class="kv"><span>Priority</span><strong>${esc(selectedTask.priority || "—")}</strong></div>
                <div class="kv"><span>Labels</span><strong>${esc(selectedTask.labels.join(", ") || "—")}</strong></div>
              </div>
              <div class="detail-actions">
                <button type="button" class="btn ${selectedTask.completed ? "" : "btn-primary"}" data-action="toggle-task" data-task-id="${selectedTask.id}" data-focus-key="task-detail-toggle">${icon(selectedTask.completed ? "rotateCcw" : "check", 14)} ${selectedTask.completed ? "Reopen task" : "Mark complete"}</button>
                ${selectedTask.url ? `<a class="btn" href="${esc(selectedTask.url)}" target="_blank" rel="noreferrer">${icon("externalLink", 13)} Open in Nifty</a>` : ""}
              </div>
              <p class="form-hint" style="margin-top:18px">Completing or reopening here updates the loaded record immediately and shows a receipt. No request leaves this prototype.</p>
            </div>
          </aside>
        </div>`;
    }
    return markup;
  }

  /* ── Lightbox ────────────────────────────────────────────────────────── */

  function renderLightbox() {
    const lightbox = state.lightbox;
    if (!lightbox) return "";
    const recap = getRecap(lightbox.recapId);
    if (!recap) return "";
    const retained = recap.screenshots.map((frame, index) => ({ frame, index })).filter((entry) => entry.frame.retained);
    if (!retained.length) return "";
    const position = retained.findIndex((entry) => entry.index === lightbox.index);
    const current = retained[position < 0 ? 0 : position];
    const frame = current.frame;
    const person = personOf(recap);
    return `
      <div class="lightbox" role="dialog" aria-modal="true" aria-label="Screenshot details">
        <button type="button" class="lightbox-scrim" data-action="close-lightbox" aria-label="Close screenshot preview"></button>
        <div class="lightbox-card">
          <header class="lightbox-head">
            <div class="lightbox-title">Screenshot · ${esc(frame.app)}<span>${esc(person.name)} · ${esc(recap.dateLabel)} · ${esc(frame.time)}</span></div>
            <button type="button" class="icon-button is-quiet" data-action="close-lightbox" data-focus-key="close-lightbox" aria-label="Close screenshot preview">${icon("x", 15)}</button>
          </header>
          <div class="lightbox-visual">${frameVisual(frame.visual)}</div>
          <footer class="lightbox-foot">
            <div class="lightbox-caption">
              <p>${esc(frame.summary)}</p>
              <small>${current.index + 1} of ${recap.screenshots.length} frame${recap.screenshots.length === 1 ? "" : "s"} included in this recap. Retained for 30 days; visual above is an illustrative prototype preview.</small>
            </div>
            <div class="lightbox-nav">
              <button type="button" class="btn btn-sm" data-action="step-lightbox" data-dir="-1" data-focus-key="lightbox-prev"${retained.length <= 1 ? " disabled" : ""}>${icon("chevronLeft", 13)} Previous</button>
              <button type="button" class="btn btn-sm" data-action="step-lightbox" data-dir="1" data-focus-key="lightbox-next"${retained.length <= 1 ? " disabled" : ""}>Next ${icon("chevronRight", 13)}</button>
            </div>
          </footer>
        </div>
      </div>`;
  }

  /* ── Otto surfaces ───────────────────────────────────────────────────── */

  function renderGhost(kind, options = {}) {
    const isAdmin = kind === "admin";
    const navItems = isAdmin
      ? ["Overview", "People", "Tasks & Recaps", "EOD Review", "Payroll", "Insights", "Evidence", "Settings"]
      : ["Today", "Tasks", "EOD Review", "Insights", "Settings"];
    const activeLabel = isAdmin ? "Tasks & Recaps" : "Today";
    return `
      <div class="ghost-app${options.fill ? " is-backdrop-fill" : ""}" aria-hidden="true">
        <div class="ghost-rail">
          <div class="ghost-brand"><img src="./assets/work-os-mark.svg" width="22" height="22" alt=""><span>Work OS</span></div>
          <div class="ghost-nav">
            ${navItems.map((label) => `<div class="ghost-nav-item${label === activeLabel ? " is-active" : ""}"><span class="ghost-nav-dot"></span><span>${esc(label)}</span></div>`).join("")}
          </div>
        </div>
        <div class="ghost-main">
          <div class="ghost-mast">
            <span>${isAdmin ? "Workspace" : "Thursday, December 17"}</span>
            <h2>${isAdmin ? "Tasks &amp; Recaps" : "Today"}</h2>
            <p>${isAdmin ? "Main workspace behind Admin Otto" : `Main workspace behind ${esc(options.behind || "floating Otto")}`}</p>
          </div>
          <div class="ghost-tabs"><span></span><span></span></div>
          ${isAdmin ? `
            <div class="ghost-rows">
              <div class="ghost-row"><div class="ghost-line is-strong"></div><div class="ghost-line is-mid"></div><div class="ghost-line is-short"></div></div>
              <div class="ghost-row"><div class="ghost-line is-strong"></div><div class="ghost-line is-mid"></div><div class="ghost-line is-short"></div></div>
              <div class="ghost-row"><div class="ghost-line is-strong"></div><div class="ghost-line is-mid"></div><div class="ghost-line is-short"></div></div>
            </div>` : `
            <div class="ghost-card-row">
              <div class="ghost-card is-lead"><strong>Today’s focus</strong><p>Harden payout retries before the Friday payroll run.</p><div class="ghost-line is-mid"></div><div class="ghost-line is-short"></div></div>
              <div class="ghost-card"><strong>Open tasks</strong><p>8 open · 2 overdue</p></div>
              <div class="ghost-card"><strong>Recent activity</strong><p>5 recaps today</p></div>
            </div>`}
        </div>
      </div>`;
  }

  function ottoPlaybackStrip() {
    const playback = state.ottoPlayback;
    if (!playback) return "";
    const recap = getRecap(playback.recapId);
    if (!recap) return "";
    const person = personOf(recap);
    if (playback.status === "finished") {
      return `<p class="otto-status-line" role="status">Read complete. The recap is still here.</p>`;
    }
    return `
      <div class="otto-reading-strip" role="status" aria-live="polite">
        ${icon("volume2", 13)}
        <span class="playback-label">Otto is reading ${esc(person.name.split(" ")[0])}</span>
        <div class="playback-progress" role="progressbar" aria-label="Recap reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(playback.progress * 100)}">
          <div class="playback-fill" data-otto-progress style="width:${Math.round(playback.progress * 100)}%"></div>
        </div>
        <span class="playback-time" data-otto-time>${formatClock(playback.progress * 18)} / ${formatClock(18)}</span>
        <button type="button" class="link-button" data-action="stop-otto-listen" data-focus-key="otto-playback-stop">Stop</button>
      </div>`;
  }

  function ottoListenButton(recap, options = {}) {
    const person = personOf(recap);
    const playback = state.ottoPlayback && state.ottoPlayback.recapId === recap.id ? state.ottoPlayback : null;
    const playing = playback?.status === "playing";
    const finished = playback?.status === "finished";
    const label = playing ? "Stop" : finished ? "Listen again" : "Listen";
    return `<button type="button" class="otto-pill${playing ? " is-strong" : ""}" data-action="otto-listen" data-recap-id="${recap.id}" data-focus-key="otto-listen-${recap.id}" aria-label="${playing ? `Stop reading the recap for ${esc(person.name)}` : `${finished ? "Listen again" : "Listen"} to the recap for ${esc(person.name)}`}" aria-pressed="${playing}">${icon(playing ? "square" : "volume2", 13)}${label}</button>`;
  }

  function ottoViewInAppButton(recap) {
    const person = personOf(recap);
    return `<button type="button" class="otto-pill otto-view-app" data-action="view-in-app" data-recap-id="${recap.id}" data-focus-key="otto-view-in-app-${recap.id}" aria-label="View ${esc(person.name)}’s recap in the app">${icon("externalLink", 13)}View in App</button>`;
  }

  function renderOttoChat() {
    return `
      <div class="otto-chat">
        <div class="otto-chat-welcome">
          <p>Ask about work, people, EOD reports, or recaps.</p>
          <p>Answers come from records you can already open. Any task change is shown for your confirmation first.</p>
        </div>
        <div class="otto-msg is-user"><p>What did Ada work on this afternoon?</p></div>
        <div class="otto-msg is-assistant">
          <p>Ada’s 1:30–2:30 PM recap is in your Recaps inbox. She confirmed it at 2:41 PM.</p>
          <button type="button" class="otto-pill" data-action="otto-tab" data-tab="recaps">Open Recaps</button>
        </div>
        <div class="otto-composer-stub"><span>Ask about work, people, or recaps…</span><kbd>Prototype</kbd></div>
      </div>`;
  }

  function renderOttoInbox() {
    const totalInRange = RECAPS_SORTED.filter((recap) => recap.dayOffset < 7).length;
    const awaiting = ottoTotalAwaiting();
    const allForPerson = ottoPersonRecaps(state.ottoPersonFilter);
    const shown = allForPerson.slice(0, state.ottoLimit);
    const selectedPerson = state.ottoPersonFilter === "all" ? null : DATA.people[state.ottoPersonFilter];
    const filterOptions = ["all", ...PERSON_KEYS];
    const body = shown.length ? `
      <ol class="otto-inbox-list">
        ${shown.map((recap) => {
          const person = personOf(recap);
          const active = state.ottoPlayback?.recapId === recap.id && state.ottoPlayback.status === "playing";
          const meta = `${state.ottoListened[recap.id] ? "Listened" : "Not listened"}, ${state.ottoSeen[recap.id] ? "seen" : "unread"}`;
          return `
            <li>
              <article class="otto-card" aria-label="Recap for ${esc(person.name)}">
                <header class="otto-card-head">
                  <strong>${esc(person.name)}</strong>
                  ${statusPill(recap)}
                </header>
                <p class="otto-card-when">${esc(recap.dateLabel)} · ${esc(recap.windowRange)}</p>
                <p class="otto-card-headline">${esc(recap.headline)}</p>
                <p class="otto-card-detail">${esc(recap.detail)}</p>
                <p class="otto-card-meta">${meta}</p>
                <footer class="otto-card-actions">
                  <button type="button" class="otto-pill" data-action="otto-view-recap" data-recap-id="${recap.id}" data-focus-key="otto-view-${recap.id}">View recap</button>
                  ${ottoListenButton(recap)}
                  ${ottoViewInAppButton(recap)}
                </footer>
              </article>
            </li>`;
        }).join("")}
      </ol>`
      : `<div class="otto-empty"><p>No recaps from ${esc(selectedPerson?.name ?? "this employee")} in this view.</p><p class="otto-quiet">Show every employee to see the full loaded inbox.</p><button type="button" class="otto-pill" data-action="otto-clear-person">Show all employees</button></div>`;
    const footer = shown.length ? `
      <footer class="otto-inbox-footer">
        <span>${selectedPerson ? `Showing ${shown.length} from ${esc(selectedPerson.name)}` : `Showing ${shown.length} of ${totalInRange}`}</span>
        ${allForPerson.length > shown.length ? `<button type="button" class="otto-pill is-quiet" data-action="otto-load-more" data-focus-key="otto-load-more">Load ${Math.min(4, allForPerson.length - shown.length)} more</button>` : ""}
      </footer>` : "";
    return `
      <div class="otto-recaps-head">
        <div>
          <h2>Recaps</h2>
          <p>${totalInRange} recaps · ${awaiting} awaiting employee review</p>
        </div>
        <div class="otto-recaps-actions">
          <span class="otto-filter">
            ${icon("listFilter", 13, "otto-filter-icon")}
            <select data-filter="otto-person" data-focus-key="otto-person-filter" aria-label="Filter recaps by employee">
              ${filterOptions.map((key) => `<option value="${key}"${state.ottoPersonFilter === key ? " selected" : ""}>${esc(key === "all" ? "All people" : DATA.people[key].name)}</option>`).join("")}
            </select>
            ${icon("chevronDown", 11, "select-chevron")}
          </span>
          <button type="button" class="otto-pill" data-action="otto-refresh" data-focus-key="otto-refresh" aria-label="Refresh recaps" title="Refresh recaps"${state.ottoRefreshing ? " disabled" : ""}>
            ${icon("refresh", 13, state.ottoRefreshing ? "is-spinning-icon" : "")}${state.ottoRefreshing ? "Refreshing" : "Refresh"}
          </button>
        </div>
      </div>
      ${ottoPlaybackStrip()}
      ${body}
      ${footer}`;
  }

  function renderOttoDetail(recap) {
    const person = personOf(recap);
    const playback = state.ottoPlayback && state.ottoPlayback.recapId === recap.id ? state.ottoPlayback : null;
    const amended = recap.statusKey === "amended";
    const awaiting = recap.statusKey === "awaiting";
    const reviewLine = awaiting
      ? "Awaiting employee review. Generated by Otto; not yet reviewed."
      : recap.statusKey === "auto"
        ? `Auto-approved for ${recap.provenance.payDate || "payroll"} at ${recap.provenance.generatedAt}.`
        : `Reviewed ${recap.reviewedLong || "by the employee"}.`;
    const sectionTitle = awaiting ? "AI-inferred recap" : amended ? "Original recap" : "Reviewed recap";
    const provenanceNote = awaiting
      ? "AI-inferred from screenshots. The employee has not reviewed this recap yet. Observed activity is context, not task completion or attendance."
      : recap.statusKey === "auto"
        ? "Auto-approved for payroll. This is a system decision, not an employee confirmation. Observed activity is context, not task completion or attendance."
        : `Reviewed by ${recap.provenance.reviewedBy === "Employee" ? "the employee" : "an administrator"}. Observed activity is context, not task completion or attendance.`;
    return `
      <div class="otto-detail">
        <button type="button" class="otto-back" data-action="otto-back" data-focus-key="otto-back">${icon("chevronLeft", 13)} Back to inbox</button>
        <article class="otto-recap-view" aria-label="Recap for ${esc(person.name)}">
          <header class="otto-recap-head">
            <div>
              <p class="otto-kicker">Recap</p>
              <h2>${esc(person.name)}</h2>
              <p class="otto-when">${esc(recap.dateLabel)} · ${esc(recap.windowRange)} <span>· ${esc(person.timezone)}</span></p>
            </div>
            ${statusPill(recap)}
          </header>
          <p class="otto-reviewed">${esc(reviewLine)}</p>
          ${ottoPlaybackStrip()}
          <section class="otto-recap-section">
            <h3>${esc(sectionTitle)}</h3>
            ${amended ? '<p class="otto-quiet">Original AI summary.</p>' : ""}
            <p class="otto-recap-headline">${esc(recap.headline)}</p>
            <p>${esc(recap.detail)}</p>
            <ul class="otto-activity-list">${recap.activities.map((entry) => `<li>${esc(entry.time)} · ${esc(entry.text)}</li>`).join("")}</ul>
          </section>
          ${amended ? `
            <section class="otto-correction">
              <strong>Employee correction</strong>
              <p>${esc(recap.employeeNote || "No correction text was recorded.")}</p>
            </section>` : ""}
          <footer class="otto-recap-footer">
            <p>${esc(provenanceNote)}</p>
            <div class="otto-card-actions">
              ${ottoListenButton(recap)}
              ${ottoViewInAppButton(recap)}
            </div>
          </footer>
        </article>
      </div>`;
  }

  function renderOttoRecaps() {
    if (state.ottoView === "detail" && state.ottoDetailRecapId) {
      const recap = getRecap(state.ottoDetailRecapId);
      if (recap) return renderOttoDetail(recap);
    }
    return renderOttoInbox();
  }

  function renderOttoSurface(surface, showUnread) {
    const tabs = [
      { id: "chat", label: "Chat" },
      { id: "recaps", label: "Recaps", count: showUnread ? state.ottoUnread : 0 },
    ];
    const entering = animateOttoNext;
    animateOttoNext = false;
    return `
      <section class="otto-surface${entering ? " is-entering" : ""}" data-surface="${surface}" role="dialog" aria-label="Admin Otto" aria-modal="${surface === "in-app" ? "true" : "false"}">
        <header class="otto-head">
          <span class="otto-mark" aria-hidden="true"><img src="./assets/studio-otto-mark.svg" alt=""></span>
          <div class="otto-title">
            <div class="otto-title-row"><strong>Otto</strong><span class="otto-admin-chip">Admin</span></div>
            <span class="otto-sub">Administration</span>
          </div>
          <div class="otto-tabs" role="tablist" aria-label="Admin Otto views">
            ${tabs.map((tab) => `<button type="button" class="otto-tab" role="tab" id="otto-tab-${tab.id}" aria-controls="otto-panel" aria-selected="${state.ottoTab === tab.id}" data-action="otto-tab" data-tab="${tab.id}" data-focus-key="otto-tab-${tab.id}">${esc(tab.label)}${tab.id === "recaps" && tab.count ? `<span class="tab-count" aria-label="${tab.count} unread">${tab.count}</span>` : ""}</button>`).join("")}
          </div>
          <div class="otto-head-actions">
            <button type="button" class="icon-button is-quiet" data-action="otto-new-chat" aria-label="New chat" title="New chat — discard this conversation" data-focus-key="otto-new-chat">${icon("squarePen", 14)}</button>
            <button type="button" class="icon-button is-quiet" data-action="close-otto" aria-label="Close Admin Otto" title="Close" data-focus-key="otto-close">${icon("x", 15)}</button>
          </div>
        </header>
        <div class="otto-body" id="otto-panel" role="tabpanel" aria-labelledby="otto-tab-${state.ottoTab}" data-scroll-key="otto-scroll">
          ${state.ottoTab === "chat" ? renderOttoChat() : renderOttoRecaps()}
        </div>
      </section>`;
  }

  function renderOttoStage() {
    const surface = state.surface;
    if (surface === "floating") {
      return `
        <div class="otto-stage is-floating">
          <div class="otto-backdrop">${renderGhost("employee")}</div>
          ${renderOttoSurface("floating", true)}
        </div>`;
    }
    return `
      <div class="otto-stage is-inapp">
        <div class="otto-backdrop">${renderGhost("admin", { fill: true })}</div>
        <button type="button" class="otto-backdrop-scrim" data-action="close-otto" aria-label="Close Admin Otto"></button>
        ${renderOttoSurface("in-app", true)}
      </div>`;
  }

  /* ── Toast ───────────────────────────────────────────────────────────── */

  function renderToast() {
    const toast = state.toast;
    if (!toast) return "";
    return `
      <div class="toast-host" aria-live="polite" aria-atomic="true">
        <div class="toast" role="status">
          <span class="toast-message">${esc(toast.message)}</span>
          ${toast.actionLabel ? `<button type="button" class="toast-action" data-action="toast-action">${esc(toast.actionLabel)}</button>` : ""}
        </div>
      </div>`;
  }

  /* ── Render root ─────────────────────────────────────────────────────── */

  function renderApp() {
    return `
      ${renderProtoBar()}
      ${state.surface === "workspace" ? `${renderWorkspace()}${renderLightbox()}` : renderOttoStage()}
      ${renderToast()}`;
  }

  function renderWorkspace() {
    const overlays = renderTaskOverlays();
    return `
      <div class="workspace-shell">
        ${renderRail()}
        <div class="stage">
          <div class="stage-head">
            ${renderMasthead()}
            ${renderViewBar()}
            ${state.view === "tasks" ? renderTasksToolbar() : renderRecapsToolbar()}
          </div>
          ${state.view === "tasks" ? renderTasksBody() : renderRecapsBody()}
        </div>
      </div>
      ${overlays}`;
  }

  function syncUrl(mode) {
    if (mode === "none") return;
    const params = new URLSearchParams();
    if (state.surface !== "workspace") {
      params.set("surface", state.surface);
    } else {
      params.set("view", state.view);
      if (state.view === "recaps" && state.selectedRecapId) params.set("recap", state.selectedRecapId);
    }
    const query = params.toString();
    const next = `${window.location.pathname}${query ? `?${query}` : ""}`;
    try {
      if (mode === "push") window.history.pushState({ prototype: true }, "", next);
      else window.history.replaceState({ prototype: true }, "", next);
    } catch {
      /* file:// in some browsers rejects history writes; the prototype still works. */
    }
  }

  function render(options = {}) {
    const active = document.activeElement;
    const focusKey = active && active instanceof HTMLElement ? active.dataset.focusKey || null : null;
    const selectionStart = active && typeof active.selectionStart === "number" ? active.selectionStart : null;
    const selectionEnd = active && typeof active.selectionEnd === "number" ? active.selectionEnd : null;
    const scrolls = {};
    root.querySelectorAll("[data-scroll-key]").forEach((element) => {
      scrolls[element.dataset.scrollKey] = element.scrollTop;
    });
    const resetScroll = new Set(options.resetScroll || []);
    root.innerHTML = renderApp();
    Object.entries(scrolls).forEach(([key, top]) => {
      if (resetScroll.has(key)) return;
      root.querySelectorAll(`[data-scroll-key="${key}"]`).forEach((element) => {
        element.scrollTop = top;
      });
    });
    const requestedFocus = pendingFocus;
    pendingFocus = null;
    if (requestedFocus) {
      const target = typeof requestedFocus === "string" ? root.querySelector(requestedFocus) : requestedFocus;
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    } else if (focusKey) {
      const target = root.querySelector(`[data-focus-key="${cssEscape(focusKey)}"]`);
      if (target instanceof HTMLElement) {
        target.focus({ preventScroll: true });
        if (selectionStart != null && typeof target.setSelectionRange === "function") {
          try {
            target.setSelectionRange(selectionStart, selectionEnd);
          } catch {
            /* Some input types (date) do not support selection ranges. */
          }
        }
      }
    }
    syncUrl(options.url || "replace");
    if (state.folioPlayback?.status === "playing") updatePlaybackDom("folio", state.folioPlayback, 20);
    if (state.ottoPlayback?.status === "playing") updatePlaybackDom("otto", state.ottoPlayback, 18);
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === "function") return window.CSS.escape(value);
    return value.replace(/["\\]/g, "\\$&");
  }

  /* ── Navigation helpers ──────────────────────────────────────────────── */

  function ensureSelectedSections() {
    const selected = getRecap(state.selectedRecapId);
    if (selected) ensureOpenSections(selected);
  }

  function openRecap(recapId, urlMode = "push") {
    const recap = getRecap(recapId);
    if (!recap) return;
    clearFolioPlayback();
    state.selectedRecapId = recap.id;
    ensureOpenSections(recap);
    pendingFocus = "#folio-title";
    render({ resetScroll: ["folio-scroll"], url: urlMode });
  }

  function closeRecap() {
    const previousId = state.selectedRecapId;
    clearFolioPlayback();
    state.selectedRecapId = null;
    if (previousId) pendingFocus = `[data-recap-row="${previousId}"]`;
    render({ resetScroll: ["folio-scroll"], url: "push" });
  }

  function stepRecap(direction) {
    const current = state.selectedRecapId;
    const currentList = visibleRecaps();
    const list = currentList.some((recap) => recap.id === current) ? currentList : RECAPS_SORTED;
    if (list.length < 2) return;
    const index = list.findIndex((recap) => recap.id === current);
    const nextIndex = (index + direction + list.length) % list.length;
    openRecap(list[nextIndex].id, "replace");
  }

  function switchView(view) {
    if (state.view === view) return;
    stopAllPlayback();
    clearToast();
    state.view = view;
    state.selectedTaskId = null;
    state.addTaskOpen = false;
    state.taskFormError = null;
    state.selectedRecapId = null;
    state.lightbox = null;
    pendingFocus = view === "tasks" ? '[data-focus-key="view-tab-tasks"]' : '[data-focus-key="view-tab-recaps"]';
    render({ resetScroll: view === "tasks" ? ["tasks-scroll"] : ["ledger-scroll", "folio-scroll"], url: "push" });
  }

  function setSurface(surface) {
    if (!SURFACES.includes(surface) || state.surface === surface) return;
    stopAllPlayback();
    clearToast();
    state.surface = surface;
    state.lightbox = null;
    state.selectedTaskId = null;
    state.addTaskOpen = false;
    state.ottoTab = "recaps";
    state.ottoView = "inbox";
    state.ottoDetailRecapId = null;
    animateOttoNext = true;
    pendingFocus = surface === "workspace" ? '[data-focus-key="view-tab-recaps"]' : '[data-focus-key="otto-tab-recaps"]';
    render({ url: "push" });
  }

  function goWorkspace() {
    stopAllPlayback();
    clearToast();
    state.surface = "workspace";
    state.ottoView = "inbox";
    state.ottoDetailRecapId = null;
    pendingFocus = '[data-focus-key="view-tab-recaps"]';
    render({ url: "push" });
  }

  function viewInApp(recapId) {
    const recap = getRecap(recapId);
    if (!recap) return;
    const source = state.surface === "floating" ? "floating Otto" : state.surface === "in-app" ? "in-app Otto" : "Otto";
    stopAllPlayback();
    state.surface = "workspace";
    state.view = "recaps";
    state.selectedTaskId = null;
    state.addTaskOpen = false;
    state.lightbox = null;
    state.selectedRecapId = recap.id;
    state.recapFilters = { search: "", person: "all", status: "all", range: "7" };
    state.recapLimit = Math.max(state.recapLimit, RECAPS_SORTED.findIndex((item) => item.id === recap.id) + 1);
    ensureOpenSections(recap);
    state.ottoView = "inbox";
    state.ottoDetailRecapId = null;
    pendingFocus = "#folio-title";
    setToast(`Opened ${personOf(recap).name}’s recap from ${source}.`);
    render({ resetScroll: ["ledger-scroll", "folio-scroll", "otto-scroll"], url: "push" });
  }

  function resetPrototype() {
    if (folioTimer) window.clearInterval(folioTimer);
    if (ottoTimer) window.clearInterval(ottoTimer);
    if (toastTimer) window.clearTimeout(toastTimer);
    folioTimer = null;
    ottoTimer = null;
    toastTimer = null;
    state = createInitialState();
    state.selectedRecapId = null;
    if (window.innerWidth >= 1180) {
      state.selectedRecapId = RECAPS_SORTED[0].id;
      ensureSelectedSections();
    }
    state.folioPlayback = null;
    state.ottoPlayback = null;
    setToast("Prototype reset to the Recaps ledger.");
    pendingFocus = null;
    render({ resetScroll: ["ledger-scroll", "folio-scroll", "tasks-scroll", "otto-scroll"], url: "replace" });
  }

  /* ── Event handlers ──────────────────────────────────────────────────── */

  function toggleTask(taskId) {
    const task = taskById(taskId);
    if (!task) return;
    const wasCompleted = task.completed;
    task.completed = !task.completed;
    const personNames = task.assignees.length ? task.assignees.join(", ") : "Unassigned";
    setToast(
      wasCompleted
        ? `“${task.title}” was reopened.`
        : `“${task.title}” was marked complete. Assigned to ${personNames}.`,
      wasCompleted ? {} : {
        actionLabel: "Undo",
        action: () => {
          task.completed = false;
          setToast("Completion undone.");
          pendingFocus = '[data-focus-key="task-search"]';
          render();
        },
      },
    );
    if (state.selectedTaskId === taskId) pendingFocus = '[data-focus-key="task-detail-toggle"]';
    else if (state.taskFilters.status !== "all") pendingFocus = '[data-focus-key="task-search"]';
    render();
  }

  function openAddTask() {
    clearToast();
    state.addTaskOpen = true;
    state.taskDraft = blankTaskDraft();
    state.taskFormError = null;
    pendingFocus = "#add-task-title-input";
    render();
  }

  function closeAddTask() {
    if (!state.addTaskOpen) return;
    state.addTaskOpen = false;
    state.taskFormError = null;
    pendingFocus = '[data-focus-key="add-task-open"]';
    render();
  }

  function submitTask() {
    const draft = state.taskDraft;
    const title = draft.title.trim();
    if (!title) {
      state.taskFormError = "Add a title before creating the task.";
      pendingFocus = "#add-task-title-input";
      render();
      return;
    }
    const assigneeName = draft.assignee ? DATA.people[draft.assignee]?.name : null;
    const task = {
      id: `t-new-${Date.now()}`,
      title,
      description: draft.description.trim(),
      project: "TASKS",
      assignees: assigneeName ? [assigneeName] : [],
      createdAt: DATA.today,
      dueDate: draft.dueDate || null,
      completed: false,
      priority: draft.priority || null,
      labels: [],
      url: null,
    };
    state.tasks = [task, ...state.tasks];
    state.taskFilters.status = state.taskFilters.status === "completed" ? "open" : state.taskFilters.status;
    state.addTaskOpen = false;
    state.taskDraft = blankTaskDraft();
    state.taskFormError = null;
    pendingFocus = '[data-focus-key="add-task-open"]';
    setToast(`“${task.title}” was added to the TASKS project.`);
    render({ resetScroll: ["tasks-scroll"], url: "replace" });
  }

  function openTask(taskId) {
    const task = taskById(taskId);
    if (!task) return;
    clearToast();
    state.selectedTaskId = task.id;
    pendingFocus = ".detail-title";
    render();
  }

  function closeTaskDetail() {
    const id = state.selectedTaskId;
    state.selectedTaskId = null;
    if (id && root.querySelector(`[data-focus-key="task-row-${id}"]`)) pendingFocus = `[data-focus-key="task-row-${id}"]`;
    else pendingFocus = '[data-focus-key="task-search"]';
    render();
  }

  function clearRecapFilters() {
    state.recapFilters = { search: "", person: "all", status: "all", range: "7" };
    state.recapLimit = 8;
    if (state.selectedRecapId && !visibleRecaps().some((recap) => recap.id === state.selectedRecapId)) {
      state.selectedRecapId = null;
    }
    pendingFocus = '[data-focus-key="recap-search"]';
    render();
  }

  function clearTaskFilters() {
    state.taskFilters = { ...state.taskFilters, search: "", person: "all", project: "all", status: "open" };
    pendingFocus = '[data-focus-key="task-search"]';
    render();
  }

  function updateRecapFilter(name, value) {
    state.recapFilters[name] = value;
    state.recapLimit = 8;
    if (state.selectedRecapId) {
      const stillVisible = visibleRecaps().some((recap) => recap.id === state.selectedRecapId);
      if (!stillVisible) state.selectedRecapId = null;
    }
    render({ resetScroll: ["ledger-scroll"] });
  }

  function refreshRecaps() {
    if (state.refreshing) return;
    state.refreshing = true;
    render();
    window.setTimeout(() => {
      state.refreshing = false;
      state.refreshedAt = Date.now();
      setToast("Recaps refreshed.");
      render();
    }, 650);
  }

  function refreshOtto() {
    if (state.ottoRefreshing) return;
    state.ottoRefreshing = true;
    render();
    window.setTimeout(() => {
      state.ottoRefreshing = false;
      state.ottoRefreshedAt = Date.now();
      render();
    }, 650);
  }

  function openFrame(recapId, index) {
    state.lightbox = { recapId, index };
    pendingFocus = '[data-focus-key="close-lightbox"]';
    render();
  }

  function closeLightbox(returnFocus = true) {
    const previous = state.lightbox;
    state.lightbox = null;
    if (previous && returnFocus) pendingFocus = `[data-frame-open="${previous.recapId}-${previous.index}"]`;
    render();
  }

  function stepLightbox(direction) {
    const lightbox = state.lightbox;
    if (!lightbox) return;
    const recap = getRecap(lightbox.recapId);
    if (!recap) return;
    const retained = recap.screenshots.map((frame, index) => ({ frame, index })).filter((entry) => entry.frame.retained);
    if (retained.length < 2) return;
    const currentPos = retained.findIndex((entry) => entry.index === lightbox.index);
    const nextPos = (Math.max(0, currentPos) + direction + retained.length) % retained.length;
    state.lightbox = { recapId: lightbox.recapId, index: retained[nextPos].index };
    pendingFocus = '[data-focus-key="close-lightbox"]';
    render();
  }

  function toggleSection(sectionKey, button) {
    const recap = getRecap(state.selectedRecapId);
    if (!recap) return;
    ensureOpenSections(recap);
    const open = state.openSections[recap.id];
    open[sectionKey] = !open[sectionKey];
    const section = button.closest(".folio-section");
    if (section) {
      section.classList.toggle("is-open", open[sectionKey]);
      button.setAttribute("aria-expanded", String(open[sectionKey]));
      const body = section.querySelector(".folio-section-body");
      if (body) {
        if (open[sectionKey]) body.removeAttribute("inert");
        else body.setAttribute("inert", "");
      }
    }
    const allKeys = ["activities", "screenshots", "github", "ghl", "work", "provenance"];
    const anyOpen = allKeys.some((key) => key in open && open[key]);
    const toggleAll = root.querySelector('[data-action="toggle-all-sections"]');
    if (toggleAll) toggleAll.textContent = anyOpen ? "Collapse all" : "Expand all";
  }

  function toggleAllSections() {
    const recap = getRecap(state.selectedRecapId);
    if (!recap) return;
    ensureOpenSections(recap);
    const open = state.openSections[recap.id];
    const allKeys = ["activities", "screenshots", "github", "ghl", "work", "provenance"];
    const anyOpen = allKeys.some((key) => key in open && open[key]);
    allKeys.forEach((key) => {
      open[key] = !anyOpen;
    });
    pendingFocus = '[data-focus-key="toggle-all-sections"]';
    render();
  }

  function toggleFolioListen(recapId) {
    const current = state.folioPlayback;
    if (current && current.recapId === recapId) {
      if (current.status === "playing") {
        clearFolioPlayback();
        render();
        return;
      }
      if (current.status === "finished") {
        startFolioPlayback(recapId);
        return;
      }
    }
    startFolioPlayback(recapId);
  }

  function toggleOttoListen(recapId) {
    const current = state.ottoPlayback;
    if (current && current.recapId === recapId) {
      if (current.status === "playing") {
        clearOttoPlayback();
        render();
        return;
      }
      if (current.status === "finished") {
        startOttoPlayback(recapId);
        return;
      }
    }
    startOttoPlayback(recapId);
  }

  function copyRecapLink(recapId) {
    const recap = getRecap(recapId);
    if (!recap) return;
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = `${base}?view=recaps&recap=${encodeURIComponent(recapId)}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => undefined);
    }
    setToast("Recap link copied.");
    render();
  }

  /* ── Delegated events ────────────────────────────────────────────────── */

  root.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest("a")) return;
    const actionEl = target.closest("[data-action]");
    if (!actionEl || !(actionEl instanceof HTMLElement)) return;
    const action = actionEl.dataset.action;

    if (action === "toggle-task") {
      event.stopPropagation();
      toggleTask(actionEl.dataset.taskId);
      return;
    }

    switch (action) {
      case "set-surface":
        setSurface(actionEl.dataset.surface);
        break;
      case "reset-prototype":
        resetPrototype();
        break;
      case "nav-stub":
        setToast(`Prototype scope: this flow covers Tasks & Recaps. “${actionEl.dataset.label || "Section"}” is not wired here.`);
        render();
        break;
      case "open-inapp-otto":
        stopAllPlayback();
        clearToast();
        state.surface = "in-app";
        state.ottoTab = "chat";
        state.ottoView = "inbox";
        state.ottoDetailRecapId = null;
    animateOttoNext = true;
    pendingFocus = '[data-focus-key="otto-tab-chat"]';
    render({ url: "push" });
        break;
      case "refresh":
        if (state.view === "tasks") {
          if (state.refreshing) break;
          state.refreshing = true;
          render();
          window.setTimeout(() => {
            state.refreshing = false;
            state.refreshedAt = Date.now();
            setToast("Tasks refreshed.");
            render();
          }, 600);
        } else {
          refreshRecaps();
        }
        break;
      case "switch-view":
        switchView(actionEl.dataset.view);
        break;
      case "select-recap":
        openRecap(actionEl.dataset.recapId);
        break;
      case "close-recap":
        closeRecap();
        break;
      case "step-recap":
        stepRecap(Number(actionEl.dataset.dir));
        break;
      case "load-more-recaps":
        state.recapLimit += 4;
        render();
        break;
      case "clear-recap-filters":
        clearRecapFilters();
        break;
      case "clear-task-filters":
        clearTaskFilters();
        break;
      case "toggle-section":
        toggleSection(actionEl.dataset.section, actionEl);
        break;
      case "toggle-all-sections":
        toggleAllSections();
        break;
      case "toggle-folio-listen":
        toggleFolioListen(actionEl.dataset.recapId || state.selectedRecapId);
        break;
      case "copy-recap-link":
        copyRecapLink(actionEl.dataset.recapId || state.selectedRecapId);
        break;
      case "open-frame":
        openFrame(actionEl.dataset.recapId, Number(actionEl.dataset.frameIndex));
        break;
      case "close-lightbox":
        closeLightbox(true);
        break;
      case "step-lightbox":
        stepLightbox(Number(actionEl.dataset.dir));
        break;
      case "set-task-status":
        state.taskFilters.status = actionEl.dataset.status;
        state.taskFilters.sort = state.taskFilters.sort || { key: "created", dir: -1 };
        pendingFocus = `[data-focus-key="task-status-${actionEl.dataset.status}"]`;
        render({ resetScroll: ["tasks-scroll"] });
        break;
      case "sort-tasks": {
        const key = actionEl.dataset.sortKey;
        const sort = state.taskFilters.sort;
        const natural = key === "created" ? -1 : 1;
        state.taskFilters.sort = sort.key === key ? { key, dir: sort.dir === 1 ? -1 : 1 } : { key, dir: natural };
        pendingFocus = `[data-focus-key="sort-${key}"]`;
        render();
        break;
      }
      case "open-add-task":
        openAddTask();
        break;
      case "close-add-task":
        closeAddTask();
        break;
      case "open-task":
        openTask(actionEl.dataset.taskId);
        break;
      case "close-task-detail":
        closeTaskDetail();
        break;
      case "toast-action":
        if (state.toast?.action) state.toast.action();
        break;
      case "otto-tab":
        state.ottoTab = actionEl.dataset.tab === "chat" ? "chat" : "recaps";
        state.ottoView = "inbox";
        state.ottoDetailRecapId = null;
        pendingFocus = `[data-focus-key="otto-tab-${state.ottoTab}"]`;
        render({ resetScroll: ["otto-scroll"], url: "none" });
        break;
      case "otto-new-chat":
        stopAllPlayback();
        state.ottoTab = "chat";
        state.ottoView = "inbox";
        state.ottoDetailRecapId = null;
        setToast("Prototype: New chat would discard this conversation.");
        pendingFocus = '[data-focus-key="otto-tab-chat"]';
        render({ url: "none" });
        break;
      case "close-otto":
        goWorkspace();
        break;
      case "otto-view-recap":
        state.ottoSeen[actionEl.dataset.recapId] = true;
        state.ottoView = "detail";
        state.ottoDetailRecapId = actionEl.dataset.recapId;
        clearOttoPlayback();
        pendingFocus = '[data-focus-key="otto-back"]';
        render({ resetScroll: ["otto-scroll"], url: "none" });
        break;
      case "otto-back":
        state.ottoView = "inbox";
        state.ottoDetailRecapId = null;
        clearOttoPlayback();
        pendingFocus = '[data-focus-key="otto-tab-recaps"]';
        render({ resetScroll: ["otto-scroll"], url: "none" });
        break;
      case "otto-listen":
        toggleOttoListen(actionEl.dataset.recapId);
        break;
      case "stop-otto-listen":
        clearOttoPlayback();
        render({ url: "none" });
        break;
      case "otto-clear-person":
        state.ottoPersonFilter = "all";
        state.ottoLimit = 4;
        pendingFocus = '[data-focus-key="otto-person-filter"]';
        render({ resetScroll: ["otto-scroll"], url: "none" });
        break;
      case "otto-load-more":
        state.ottoLimit += 4;
        pendingFocus = '[data-focus-key="otto-load-more"]';
        render({ url: "none" });
        break;
      case "otto-refresh":
        refreshOtto();
        break;
      case "view-in-app":
        if (state.addTaskOpen || state.selectedTaskId || state.lightbox) break;
        viewInApp(actionEl.dataset.recapId);
        break;
      default:
        break;
    }
  });

  root.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const filter = target.dataset.filter;
    if (filter === "recap-search") {
      updateRecapFilter("search", target.value);
      return;
    }
    if (filter === "task-search") {
      state.taskFilters.search = target.value;
      render({ resetScroll: ["tasks-scroll"] });
      return;
    }
    const field = target.dataset.taskField;
    if (field && field in state.taskDraft) {
      state.taskDraft[field] = target.value;
      if (state.taskFormError) {
        state.taskFormError = null;
        const error = root.querySelector(".form-error");
        if (error) error.remove();
      }
    }
  });

  root.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    const filter = target.dataset.filter;
    if (filter === "recap-person") updateRecapFilter("person", target.value);
    else if (filter === "recap-status") updateRecapFilter("status", target.value);
    else if (filter === "recap-range") updateRecapFilter("range", target.value);
    else if (filter === "task-person") {
      state.taskFilters.person = target.value;
      render({ resetScroll: ["tasks-scroll"] });
    } else if (filter === "task-project") {
      state.taskFilters.project = target.value;
      render({ resetScroll: ["tasks-scroll"] });
    } else if (filter === "otto-person") {
      state.ottoPersonFilter = target.value;
      state.ottoLimit = 4;
      render({ resetScroll: ["otto-scroll"], url: "none" });
    } else if (target.dataset.taskField && target.dataset.taskField in state.taskDraft) {
      state.taskDraft[target.dataset.taskField] = target.value;
    }
  });

  root.addEventListener("submit", (event) => {
    if (event.target instanceof HTMLFormElement && event.target.id === "add-task-form") {
      event.preventDefault();
      submitTask();
    }
  });

  root.addEventListener("keydown", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if ((event.key === "Enter" || event.key === " ") && target.matches('tr[data-action="open-task"]')) {
      if ((event.target instanceof HTMLElement) && event.target.closest("button, a, input, select, textarea")) return;
      event.preventDefault();
      openTask(target.dataset.taskId);
      return;
    }
    if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && target.matches('[role="tab"][data-action="switch-view"]')) {
      event.preventDefault();
      switchView(state.view === "tasks" ? "recaps" : "tasks");
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (state.lightbox) {
        event.preventDefault();
        closeLightbox(true);
        return;
      }
      if (state.surface === "workspace" && state.addTaskOpen) {
        event.preventDefault();
        closeAddTask();
        return;
      }
      if (state.surface === "workspace" && state.selectedTaskId) {
        event.preventDefault();
        closeTaskDetail();
        return;
      }
      if (state.surface === "workspace" && state.selectedRecapId) {
        event.preventDefault();
        closeRecap();
        return;
      }
      if (state.surface !== "workspace") {
        event.preventDefault();
        goWorkspace();
      }
      return;
    }
    if (state.lightbox && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      event.preventDefault();
      stepLightbox(event.key === "ArrowRight" ? 1 : -1);
      return;
    }
    if (event.key === "Tab" && (state.lightbox || (state.surface === "workspace" && (state.addTaskOpen || state.selectedTaskId)))) {
      const container = state.lightbox
        ? root.querySelector(".lightbox-card")
        : root.querySelector(".drawer");
      if (!container) return;
      const focusable = [...container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter((element) => element instanceof HTMLElement && !element.closest("[inert]") && element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  window.addEventListener("popstate", () => {
    stopAllPlayback();
    const located = readLocation();
    state.surface = located.surface;
    state.view = located.view;
    state.selectedRecapId = located.recapId;
    state.selectedTaskId = null;
    state.addTaskOpen = false;
    state.lightbox = null;
    state.taskFormError = null;
    state.ottoTab = "recaps";
    state.ottoView = "inbox";
    state.ottoDetailRecapId = null;
    ensureSelectedSections();
    render({ url: "none" });
  });

  /* ── Go ──────────────────────────────────────────────────────────────── */

  render({ url: "replace" });
  document.documentElement.dataset.prototypeReady = "true";
})();
