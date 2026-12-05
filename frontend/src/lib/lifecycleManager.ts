import { App } from '@capacitor/app';
import { Network } from '@capacitor/network';
import { useSessionStore } from '@/store/sessionStore';
import { queryClient } from '@/App'; // We will need to export queryClient from App.tsx

export const LifecycleManager = {
  init: async () => {
    // 1. Handle App State Changes (Foreground/Background)
    await App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        console.log('App resumed: Triggering silent background refresh');
        // Use refetchQueries instead of invalidateQueries to avoid triggering
        // loading states in components using keepPreviousData
        queryClient.refetchQueries({
          queryKey: ['scans'],
          type: 'active'
        });
        queryClient.refetchQueries({
          queryKey: ['scanSummary'],
          type: 'active'
        });
      }
    });

    // 2. Handle Network Changes
    await Network.addListener('networkStatusChange', (status) => {
      console.log(`Network status changed: ${status.connected ? 'Online' : 'Offline'}`);
      if (status.connected) {
        // When coming back online, refresh session and roles to ensure no stale subscription state
        // This prevents the "Pro -> Free" flicker when connectivity is unstable
        queryClient.refetchQueries({ type: 'active' });
      }
    });
  },

  // Method to force a full app state sync
  async syncAppState() {
    await Promise.all([
      queryClient.refetchQueries({ queryKey: ['scans'] }),
      queryClient.refetchQueries({ queryKey: ['scanSummary'] }),
    ]);
  }
};
