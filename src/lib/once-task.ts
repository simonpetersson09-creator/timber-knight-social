/** One intent shares its result across effect replays; a new intent gets a new task. */
export function createOnceTask<T>() {
  let result: Promise<T> | null = null;
  return (task: () => Promise<T>): Promise<T> => {
    result ??= Promise.resolve().then(task);
    return result;
  };
}