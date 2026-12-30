import React, { useState, useEffect } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { BASE_DOMAIN } from '../utils/api';

const OfflineBanner = () => {
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [checking, setChecking] = useState(false);
  const wasOfflineRef = React.useRef(isOffline);

  useEffect(() => {
    const goOffline = () => {
      wasOfflineRef.current = true;
      setIsOffline(true);
    };

    const goOnline = () => {
      const wasOffline = wasOfflineRef.current;
      wasOfflineRef.current = false;
      setIsOffline(false);
      if (wasOffline) {
        toast.success('Internet connected. You are back online.');
      }
    };

    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    window.addEventListener('zudo:network-offline', goOffline);
    window.addEventListener('zudo:network-online', goOnline);

    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('zudo:network-offline', goOffline);
      window.removeEventListener('zudo:network-online', goOnline);
    };
  }, []);

  const handleRetryConnection = async () => {
    if (checking) return;
    setChecking(true);
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        toast.error('Still offline. Please check your internet connection.');
        return;
      }
      const res = await fetch(`${BASE_DOMAIN}/health`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (res.ok || res.status < 500) {
        wasOfflineRef.current = false;
        setIsOffline(false);
        toast.success('Internet connected. You are back online.');
      } else {
        toast.error('Unable to reach server. Please check your internet.');
      }
    } catch {
      toast.error('Still offline. Please check your internet connection.');
    } finally {
      setChecking(false);
    }
  };

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      className="dropdown-smooth"
      style={{
        position: 'fixed',
        top: '16px',
        left: 0,
        right: 0,
        marginInline: 'auto',
        zIndex: 10000,
        width: 'calc(100% - 32px)',
        maxWidth: '520px',
        background: 'var(--bg-sidebar, #ffffff)',
        border: '1px solid rgba(239, 68, 68, 0.35)',
        borderRadius: '18px',
        padding: '14px 18px',
        boxShadow: '0 20px 45px rgba(15, 23, 42, 0.24)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '14px',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: 'rgba(239, 68, 68, 0.12)',
            color: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <WifiOff size={20} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-main)' }}>
            You are offline
          </div>
          <div style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--text-dim)', marginTop: '2px' }}>
            Please check your internet connection.
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={handleRetryConnection}
        disabled={checking}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '8px 14px',
          borderRadius: '10px',
          border: 'none',
          background: '#ef4444',
          color: '#ffffff',
          fontSize: '12.5px',
          fontWeight: 700,
          cursor: checking ? 'not-allowed' : 'pointer',
          opacity: checking ? 0.75 : 1,
          flexShrink: 0,
        }}
      >
        <RefreshCw size={14} className={checking ? 'animate-spin' : ''} />
        {checking ? 'Checking...' : 'Retry'}
      </button>
    </div>
  );
};

export default OfflineBanner;
