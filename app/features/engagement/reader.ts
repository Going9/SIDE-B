// No user account, fingerprint or cross-article identifier. Replace yesterday's entire map.
type Readers = { day: string; ids: Record<string, string> };
const key = "sideb.article-readers.v1";
let ephemeral: Readers | undefined;
export function readerId(
  postId: string,
  allowEphemeral = false,
): string | null {
  const day = new Date().toISOString().slice(0, 10);
  const make = (): Readers => ({ day, ids: {} });
  const uuid = (value: unknown) =>
    typeof value === "string" &&
    /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
  try {
    let state: Readers;
    try {
      state = JSON.parse(localStorage.getItem(key) || "null");
    } catch {
      state = make();
    }
    if (
      !state ||
      state.day !== day ||
      !state.ids ||
      typeof state.ids !== "object"
    )
      state = make();
    if (!uuid(state.ids[postId])) {
      state.ids[postId] = crypto.randomUUID();
      localStorage.setItem(key, JSON.stringify(state));
    }
    return state.ids[postId];
  } catch {
    // Do not inflate views when durable local storage is unavailable.
    if (!allowEphemeral) return null;
    if (ephemeral?.day !== day) ephemeral = make();
    return (ephemeral.ids[postId] ??= crypto.randomUUID());
  }
}
