'use client';

import { useState, useEffect } from 'react';
import { Wifi, WifiOff, AlertCircle } from 'lucide-react';

export default function ConnectionStatus() {
  const [isOnline, setIsOnline] = useState(true);
  const [showWarning, setShowWarning] = useState(false);

  useEffect(() => {
    // Check initial status
    setIsOnline(navigator.onLine);

    // Listen for online/offline events
    const handleOnline = () => {
      setIsOnline(true);
      setShowWarning(false);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setShowWarning(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Check Firestore connection periodically
    const checkConnection = async () => {
      try {
        // Simple connectivity check
        const response = await fetch('https://www.google.com/favicon.ico', {
          method: 'HEAD',
          mode: 'no-cors',
          cache: 'no-cache',
        });
        setIsOnline(true);
        setShowWarning(false);
      } catch (error) {
        // If fetch fails, we might be offline
        if (!navigator.onLine) {
          setIsOnline(false);
          setShowWarning(true);
        }
      }
    };

    // Check every 30 seconds
    const interval = setInterval(checkConnection, 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, []);

  if (!showWarning && isOnline) {
    return null;
  }

  return (
    <div className={`fixed bottom-4 right-4 z-50 p-3 rounded-lg shadow-lg flex items-center gap-2 ${
      isOnline 
        ? 'bg-yellow-50 border border-yellow-200 text-yellow-800' 
        : 'bg-red-50 border border-red-200 text-red-800'
    }`}>
      {isOnline ? (
        <>
          <AlertCircle className="w-5 h-5" />
          <span className="text-sm font-medium">Connection issues detected</span>
        </>
      ) : (
        <>
          <WifiOff className="w-5 h-5" />
          <span className="text-sm font-medium">You're offline. Some features may not work.</span>
        </>
      )}
      <button
        onClick={() => setShowWarning(false)}
        className="ml-2 text-current opacity-70 hover:opacity-100"
        aria-label="Dismiss"
      >
        ×
      </button>
    </div>
  );
}

