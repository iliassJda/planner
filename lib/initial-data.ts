const used = new WeakSet<object>();

/**
 * The data the server sent along with the page, or a fresh load when that data
 * was already shown once. The browser keeps a visited page and puts it back on
 * "back", with its old data: opening the planner that way must not bring back
 * shifts from before the last save.
 */
export async function initialOrFresh<T>(initial: Promise<T>, load: () => Promise<T>): Promise<T> {
  if (used.has(initial)) return load();
  used.add(initial);
  return await initial;
}
