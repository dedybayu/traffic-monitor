'use client';

import { Activity, Wifi, WifiOff, Sun, Moon } from 'lucide-react';
import { useEffect, useState } from 'react';

interface DashboardHeaderProps {
  isConnected: boolean;
  reconnectAttempts: number;
}

export default function DashboardHeader({
  isConnected,
  reconnectAttempts,
}: DashboardHeaderProps) {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <header className="card bg-base-100 shadow-md border border-base-200/50 px-6 py-4 flex flex-row items-center justify-between">
      {/* Logo & Title */}
      <div className="flex items-center gap-3">
        <div className="p-2 bg-primary/20 rounded-xl">
          <Activity className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent tracking-tight">
            Traffic Monitor
          </h1>
          <p className="text-xs text-base-content/50 font-medium">
            MikroTik NetFlow v9 — Real-time Dashboard
          </p>
        </div>
      </div>

      {/* Status & Controls */}
      <div className="flex items-center gap-4">
        {/* Connection Status */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-base-300/50">
          {isConnected ? (
            <>
              <div className="w-2 h-2 rounded-full bg-success animate-ping" />
              <Wifi className="w-4 h-4 text-success" />
              <span className="text-xs font-semibold text-success">
                Connected
              </span>
            </>
          ) : (
            <>
              <div className="w-2 h-2 rounded-full bg-error animate-ping" />
              <WifiOff className="w-4 h-4 text-error" />
              <span className="text-xs font-semibold text-error">
                Disconnected
                {reconnectAttempts > 0 && ` (retry ${reconnectAttempts})`}
              </span>
            </>
          )}
        </div>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          className="btn btn-ghost btn-sm btn-circle"
          aria-label="Toggle theme"
          id="theme-toggle"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
}
