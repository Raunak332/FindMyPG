let refreshPromise: Promise<string | null> | null = null;

export function createRefreshMutex(refreshFn: () => Promise<string | null>) {
  return {
    async refresh(): Promise<string | null> {
      if (refreshPromise) {
        return refreshPromise;
      }
      refreshPromise = refreshFn().finally(() => {
        refreshPromise = null;
      });
      return refreshPromise;
    },
  };
}
