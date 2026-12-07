// Promotion tracking (SPEC 11 홍보 채널 측정): which channel a visitor came from and
// whether they pressed 분석하기, written to the class's Google Apps Script sheet. Only
// builds with VITE_TRACKING_URL (pnpm build:netlify) send anything.

const ENDPOINT = import.meta.env.VITE_TRACKING_URL as string | undefined;
const FIRST_CHANNEL_KEY = "jachwi-utm";
// The fake door's visitor cookie: same domain, so its visitors keep their id.
const VISITOR_COOKIE = "user";

type KeyValue = Pick<Storage, "getItem" | "setItem">;

// Letters, digits, - and _ only, so nothing can turn into a sheet formula.
export function channelOf(search: string): string | null {
  const utm = new URLSearchParams(search).get("utm");
  if (!utm) return null;
  return /^[A-Za-z0-9_-]{1,32}$/.test(utm) ? utm.toLowerCase() : "other";
}

// The channel in the link, else the first one this device came from.
export function firstChannel(storage: KeyValue, current: string | null): string | null {
  const stored = storage.getItem(FIRST_CHANNEL_KEY);
  if (current && !stored) storage.setItem(FIRST_CHANNEL_KEY, current);
  return current ?? stored;
}

// Without the hash: "#d=" carries the record link's secret token.
export function landingUrl(loc: Pick<Location, "origin" | "pathname" | "search">): string {
  return `${loc.origin}${loc.pathname}${loc.search}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

// "2026-12-07 14:05:09" in local time, the fake door's format.
export function timestamp(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function deviceOf(userAgent: string): "mobile" | "desktop" {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent)
    ? "mobile"
    : "desktop";
}

function visitorId(): string {
  const found = document.cookie.match(new RegExp(`(?:^|; )${VISITOR_COOKIE}=([^;]*)`))?.[1];
  if (found) return found;
  const id = Math.random().toString(36).substring(2, 8).toUpperCase();
  const expires = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toUTCString();
  // biome-ignore lint/suspicious/noDocumentCookie: the fake door's cookie; older Safari lacks Cookie Store
  document.cookie = `${VISITOR_COOKIE}=${id}; expires=${expires}; path=/; SameSite=Lax`;
  return id;
}

function channel(): string | null {
  try {
    return firstChannel(localStorage, channelOf(location.search));
  } catch {
    return channelOf(location.search); // storage can be blocked
  }
}

// Fire and forget: the response is never read, and a failure must not touch the app.
function send(table: string, data: Record<string, unknown>) {
  if (!ENDPOINT) return;
  const query = new URLSearchParams({ action: "insert", table, data: JSON.stringify(data) });
  fetch(`${ENDPOINT}?${query}`, { mode: "no-cors", keepalive: true }).catch(() => {});
}

export function trackVisit() {
  send("mvt_visitors", {
    id: visitorId(),
    landingUrl: landingUrl(location),
    referer: document.referrer,
    time_stamp: timestamp(new Date()),
    utm: channel(),
    device: deviceOf(navigator.userAgent),
  });
}

export function trackAnalyze(sample: boolean, pages: number) {
  send("mvt_analyze", {
    id: visitorId(),
    utm: channel(),
    sample,
    pages,
    time_stamp: timestamp(new Date()),
    device: deviceOf(navigator.userAgent),
  });
}
