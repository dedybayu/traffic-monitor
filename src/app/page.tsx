'use client';

import { useEffect } from 'react';
import { useWebSocket } from './hooks/useWebSocket';
import { useTrafficData } from './hooks/useTrafficData';
import DashboardHeader from './components/DashboardHeader';
import StatsCards from './components/StatsCards';
import TrafficChart from './components/TrafficChart';
import AppBreakdown from './components/AppBreakdown';
import LiveFlowTable from './components/LiveFlowTable';
import UserTable from './components/UserTable';
import DetailedFlowTable from './components/DetailedFlowTable';

export default function DashboardPage() {
  // Determine WebSocket URL based on current window location
  const wsUrl =
    typeof window !== 'undefined'
      ? `ws://${window.location.host}/ws`
      : 'ws://localhost:3000/ws';

  const { lastMessage, isConnected, reconnectAttempts } = useWebSocket({
    url: wsUrl,
  });

  const { data, processMessage } = useTrafficData();

  // Process incoming WebSocket messages
  useEffect(() => {
    if (lastMessage) {
      processMessage(lastMessage);
    }
  }, [lastMessage, processMessage]);

  return (
    <div className="min-h-screen p-4 md:p-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <DashboardHeader
        isConnected={isConnected}
        reconnectAttempts={reconnectAttempts}
      />

      {/* Stats Cards */}
      <div className="mt-6">
        <StatsCards
          totalBytesPerSecond={data.stats.totalBytesPerSecond}
          activeUsers={data.stats.activeUsers}
          topApplication={data.stats.topApplication}
          totalFlows={data.stats.totalFlows}
        />
      </div>

      {/* Charts Row */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <TrafficChart
            data={data.bandwidthTimeSeries}
            appSummary={data.appSummary}
          />
        </div>
        <div className="lg:col-span-1">
          <AppBreakdown data={data.appSummary} />
        </div>
      </div>

      {/* Tables Row */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <LiveFlowTable flows={data.recentFlows} />
        <UserTable users={data.userSummary} />
      </div>

      {/* Full Detailed Table Row */}
      <div className="mt-6">
        <DetailedFlowTable flows={data.recentFlows} />
      </div>

      {/* Footer */}
      <footer className="mt-8 mb-4 text-center text-xs text-base-content/30">
        Traffic Monitor v0.1.0 — MikroTik NetFlow v9 Collector
      </footer>
    </div>
  );
}
