import { useEffect } from 'react';
import { tokenStorage } from '@/services/tokenStorage';
import { useDeepLinkStore } from '@/store';
import { navigationRef } from '@/navigation/RootNavigator';

export function usePendingDeepLink() {
  useEffect(() => {
    void (async () => {
      const pending = (await tokenStorage.getPendingDeepLink()) ?? useDeepLinkStore.getState().pending;
      if (!pending || !navigationRef.isReady()) return;

      await tokenStorage.clearPendingDeepLink();
      useDeepLinkStore.getState().setPending(null);

      if (pending.route === 'PgDetail' && pending.params.pgId) {
        navigationRef.navigate('Main', {
          screen: 'BrowseTab',
          params: {
            screen: 'PgDetail',
            params: { pgId: pending.params.pgId },
          },
        });
      } else if (pending.route === 'Search' && pending.params.cityId) {
        navigationRef.navigate('Main', {
          screen: 'SearchTab',
          params: {
            screen: 'SearchHome',
            params: { cityId: Number(pending.params.cityId) },
          },
        });
      }
    })();
  }, []);
}
