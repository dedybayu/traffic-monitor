'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import type {
  ClassifiedFlow,
  AppTrafficSummary,
  UserTrafficSummary,
  BandwidthDataPoint,
  DashboardData,
  WSMessage,
} from '@/types/traffic';
import { APP_COLORS } from '@/types/traffic';

const MAX_FLOWS = 100;          // Max flows kept in memory
const MAX_CHART_POINTS = 30;    // Max time-series data points
const CHART_INTERVAL_MS = 2000; // Chart update interval

export interface TrafficDataState {
  recentFlows: ClassifiedFlow[];
  appSummary: AppTrafficSummary[];
  userSummary: UserTrafficSummary[];
  bandwidthTimeSeries: BandwidthDataPoint[];
  stats: {
    totalBytesPerSecond: number;
    activeUsers: number;
    topApplication: string;
    totalFlows: number;
  };
}

const INITIAL_STATE: TrafficDataState = {
  recentFlows: [],
  appSummary: [],
  userSummary: [],
  bandwidthTimeSeries: [],
  stats: {
    totalBytesPerSecond: 0,
    activeUsers: 0,
    topApplication: 'N/A',
    totalFlows: 0,
  },
};

/**
 * Hook that aggregates raw WebSocket flow data into dashboard-ready data.
 */
export function useTrafficData() {
  const [data, setData] = useState<TrafficDataState>(INITIAL_STATE);

  // Accumulate flows between chart intervals
  const flowBufferRef = useRef<ClassifiedFlow[]>([]);
  const allFlowsRef = useRef<ClassifiedFlow[]>([]);
  const appTotalsRef = useRef<Record<string, { bytes: number; packets: number; count: number }>>({});
  const userTotalsRef = useRef<Record<string, UserTrafficSummary>>({});
  const timeSeriesRef = useRef<BandwidthDataPoint[]>([]);

  // Track all application names ever seen for continuous chart lines
  const knownAppsRef = useRef<Set<string>>(new Set());

  // Chart interval: periodically compute bandwidth time-series
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      const buffered = flowBufferRef.current.splice(0);
      const totalBytes = buffered.reduce((sum, f) => sum + f.bytes, 0);

      // Build per-app breakdown for this interval
      const appBreakdown: Record<string, number> = {};
      for (const f of buffered) {
        appBreakdown[f.application] = (appBreakdown[f.application] || 0) + f.bytes;
        knownAppsRef.current.add(f.application);
      }

      // Fill 0 for all known apps that don't have traffic this interval
      // This prevents gaps/breaks in the stacked area chart
      const filledBreakdown: Record<string, number> = {};
      for (const app of knownAppsRef.current) {
        filledBreakdown[app] = appBreakdown[app] || 0;
      }

      const timeStr = new Date(now).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const point: BandwidthDataPoint = {
        timestamp: now,
        label: timeStr,
        totalBytes,
        ...filledBreakdown,
      };

      timeSeriesRef.current = [
        ...timeSeriesRef.current.slice(-(MAX_CHART_POINTS - 1)),
        point,
      ];

      // Trigger state update for chart
      setData((prev) => ({
        ...prev,
        bandwidthTimeSeries: [...timeSeriesRef.current],
      }));
    }, CHART_INTERVAL_MS);

    return () => clearInterval(timer);
  }, []);

  /**
   * Process a WebSocket message and update all aggregated data.
   */
  const processMessage = useCallback((message: WSMessage) => {
    if (message.type !== 'traffic_update') return;

    const update = message as DashboardData;
    const newFlows = update.flows;

    // Buffer for chart
    flowBufferRef.current.push(...newFlows);

    // Update recent flows (keep last MAX_FLOWS)
    allFlowsRef.current = [
      ...newFlows,
      ...allFlowsRef.current,
    ].slice(0, MAX_FLOWS);

    // Update per-app totals
    for (const f of newFlows) {
      const existing = appTotalsRef.current[f.application] || { bytes: 0, packets: 0, count: 0 };
      existing.bytes += f.bytes;
      existing.packets += f.packets;
      existing.count += 1;
      appTotalsRef.current[f.application] = existing;
    }

    // Update per-user totals
    for (const f of newFlows) {
      const existing = userTotalsRef.current[f.srcIp] || {
        srcIp: f.srcIp,
        totalBytes: 0,
        totalPackets: 0,
        flowCount: 0,
        topApplication: '',
        applications: {},
      };
      existing.totalBytes += f.bytes;
      existing.totalPackets += f.packets;
      existing.flowCount += 1;
      existing.applications[f.application] = (existing.applications[f.application] || 0) + f.bytes;

      // Recalculate top application
      let maxApp = '';
      let maxBytes = 0;
      for (const [app, bytes] of Object.entries(existing.applications)) {
        if (bytes > maxBytes) {
          maxApp = app;
          maxBytes = bytes;
        }
      }
      existing.topApplication = maxApp;
      userTotalsRef.current[f.srcIp] = existing;
    }

    // Compute sorted summaries
    const appSummary: AppTrafficSummary[] = Object.entries(appTotalsRef.current)
      .map(([application, data]) => ({
        application,
        totalBytes: data.bytes,
        totalPackets: data.packets,
        flowCount: data.count,
        color: APP_COLORS[application] || APP_COLORS['Other'],
      }))
      .sort((a, b) => b.totalBytes - a.totalBytes);

    const userSummary: UserTrafficSummary[] = Object.values(userTotalsRef.current)
      .sort((a, b) => b.totalBytes - a.totalBytes);

    setData((prev) => ({
      ...prev,
      recentFlows: [...allFlowsRef.current],
      appSummary,
      userSummary,
      stats: update.stats,
    }));
  }, []);

  return { data, processMessage };
}
