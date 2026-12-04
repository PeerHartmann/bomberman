// Loads a module below packages/controller/src. A missing module fails with a plain message instead of an import error.
export async function loadSrc<T>(name: string): Promise<T> {
  const path = `../../src/${name}`;
  try {
    return (await import(/* @vite-ignore */ path)) as T;
  } catch (cause) {
    throw new Error(`packages/controller/src/${name}.ts fehlt oder lässt sich nicht laden (${String(cause)})`);
  }
}
