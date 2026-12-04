// The device's random token (SPEC 6 가입: no accounts). It lives in localStorage, and
// "내 기록 링크" carries it in the URL hash, which browsers never send to a server.

const KEY = "jachwi.device";
const HASH = /^#d=([A-Za-z0-9_-]{22,64})$/;

export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

type KeyValue = Pick<Storage, "getItem" | "setItem">;

// A token from an opened record link wins and replaces this device's own.
export function deviceToken(storage: KeyValue, hash: string): { token: string; fromLink: boolean } {
  const linked = hash.match(HASH)?.[1];
  if (linked) {
    storage.setItem(KEY, linked);
    return { token: linked, fromLink: true };
  }
  const saved = storage.getItem(KEY);
  if (saved) return { token: saved, fromLink: false };
  const token = newToken();
  storage.setItem(KEY, token);
  return { token, fromLink: false };
}

export const recordLink = (origin: string, token: string) => `${origin}/#d=${token}`;
