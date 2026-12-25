import "server-only";

export const authFetch: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(8_000);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, signal, cache: "no-store", redirect: "error" });
};
