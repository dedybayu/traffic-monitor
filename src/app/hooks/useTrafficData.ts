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

export interface TrafficDataState extends TrafficDataStateBase {
  availableRouters: string[];
}

interface TrafficDataStateBase {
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

const INITIAL_BASE_STATE: TrafficDataStateBase = {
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
 * Supports multiple routers by segregating data by routerIp.
 */
export function useTrafficData() {
  const [selectedRouter, setSelectedRouter] = useState<string | 'all'>('all');
  const [availableRouters, setAvailableRouters] = useState<string[]>([]);
  const [data, setData] = useState<TrafficDataStateBase>(INITIAL_BASE_STATE);

  // Aggregates stored per router IP + 'all'
  const routerDataRef = useRef<Record<string, {
    flowBuffer: ClassifiedFlow[];
    allFlows: ClassifiedFlow[];
    appTotals: Record<string, { bytes: number; packets: number; count: number }>;
    userTotals: Record<string, UserTrafficSummary>;
    timeSeries: BandwidthDataPoint[];
    knownApps: Set<string>;
    stats: TrafficDataStateBase['stats'];
  }>>({
    all: {
      flowBuffer: [],
      allFlows: [],
      appTotals: {},
      userTotals: {},
      timeSeries: [],
      knownApps: new Set(),
      stats: { ...INITIAL_BASE_STATE.stats }
    }
  });

  // Ensure router entry exists
  const getRouterRef = (routerIp: string) => {
    if (!routerDataRef.current[routerIp]) {
      routerDataRef.current[routerIp] = {
        flowBuffer: [],
        allFlows: [],
        appTotals: {},
        userTotals: {},
        timeSeries: [],
        knownApps: new Set(),
        stats: { ...INITIAL_BASE_STATE.stats }
      };
      setAvailableRouters(Object.keys(routerDataRef.current).filter(k => k !== 'all'));
    }
    return routerDataRef.current[routerIp];
  };

  // Chart interval: periodically compute bandwidth time-series for ALL routers
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      const timeStr = new Date(now).toLocaleTimeString('id-ID', {
        hour: '2-digit', minute: '2-digit', second: '2-digit',
      });

      for (const routerIp of Object.keys(routerDataRef.current)) {
        const rRef = routerDataRef.current[routerIp];
        const buffered = rRef.flowBuffer.splice(0);
        const totalBytes = buffered.reduce((sum, f) => sum + f.bytes, 0);

        const appBreakdown: Record<string, number> = {};
        for (const f of buffered) {
          appBreakdown[f.application] = (appBreakdown[f.application] || 0) + f.bytes;
          rRef.knownApps.add(f.application);
        }

        const filledBreakdown: Record<string, number> = {};
        for (const app of rRef.knownApps) {
          filledBreakdown[app] = appBreakdown[app] || 0;
        }

        const point: BandwidthDataPoint = {
          timestamp: now,
          label: timeStr,
          totalBytes,
          ...filledBreakdown,
        };

        rRef.timeSeries = [
          ...rRef.timeSeries.slice(-(MAX_CHART_POINTS - 1)),
          point,
        ];
      }

      // Update current view if it was the time series
      const activeRef = routerDataRef.current[selectedRouter];
      if (activeRef) {
        setData((prev) => ({
          ...prev,
          bandwidthTimeSeries: [...activeRef.timeSeries],
        }));
      }
    }, CHART_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [selectedRouter]);

  // Sync data when selectedRouter changes
  useEffect(() => {
    const activeRef = routerDataRef.current[selectedRouter];
    if (activeRef) {
      // Re-calculate summaries for the view
      const appSummary = Object.entries(activeRef.appTotals)
        .map(([application, d]) => ({
          application,
          totalBytes: d.bytes,
          totalPackets: d.packets,
          flowCount: d.count,
          color: APP_COLORS[application] || APP_COLORS['Other'],
        }))
        .sort((a, b) => b.totalBytes - a.totalBytes);

      const userSummary = Object.values(activeRef.userTotals)
        .sort((a, b) => b.totalBytes - a.totalBytes);

      setData({
        recentFlows: [...activeRef.allFlows],
        appSummary,
        userSummary,
        bandwidthTimeSeries: [...activeRef.timeSeries],
        stats: activeRef.stats,
      });
    }
  }, [selectedRouter]);

  /**
   * Process a WebSocket message and update segregated data.
   */
  const processMessage = useCallback((message: WSMessage) => {
    if (message.type !== 'traffic_update') return;

    const update = message as DashboardData;
    const flows = update.flows;

    // Process for each router mentioned in the batch + 'all' aggregate
    const routersInBatch = new Set(flows.map(f => f.routerIp));
    
    // We update 'all' and then each specific router
    const targets = ['all', ...Array.from(routersInBatch)];

    for (const target of targets) {
      const rRef = getRouterRef(target);
      const targetFlows = target === 'all' ? flows : flows.filter(f => f.routerIp === target);
      if (targetFlows.length === 0) continue;

      rRef.flowBuffer.push(...targetFlows);
      
      // Update recent flows, preventing duplicates by ID
      const existingIds = new Set(rRef.allFlows.map(f => f.id));
      const uniqueNewFlows = targetFlows.filter(f => !existingIds.has(f.id));
      
      if (uniqueNewFlows.length > 0) {
        rRef.allFlows = [...uniqueNewFlows, ...rRef.allFlows].slice(0, MAX_FLOWS);
      }

      for (const f of targetFlows) {
        // App totals
        const aT = rRef.appTotals[f.application] || { bytes: 0, packets: 0, count: 0 };
        aT.bytes += f.bytes;
        aT.packets += f.packets;
        aT.count += 1;
        rRef.appTotals[f.application] = aT;

        // User totals
        const uT = rRef.userTotals[f.srcIp] || {
          srcIp: f.srcIp, totalBytes: 0, totalPackets: 0, flowCount: 0, topApplication: '', applications: {},
        };
        uT.totalBytes += f.bytes;
        uT.totalPackets += f.packets;
        uT.flowCount += 1;
        uT.applications[f.application] = (uT.applications[f.application] || 0) + f.bytes;

        let maxApp = '', maxB = 0;
        for (const [app, b] of Object.entries(uT.applications)) {
          if (b > maxB) { maxApp = app; maxB = b; }
        }
        uT.topApplication = maxApp;
        rRef.userTotals[f.srcIp] = uT;
      }

      // Update stats for this target
      if (target === 'all') {
        rRef.stats = update.stats;
      } else {
        // Approximate stats for specific router
        rRef.stats = {
          ...rRef.stats,
          totalFlows: rRef.stats.totalFlows + targetFlows.length,
          activeUsers: Object.keys(rRef.userTotals).length,
          // totalBytesPerSecond and topApplication would ideally come from server per router
          // but we can estimate here
        };
      }
    }

    // Refresh view if current router was updated
    if (targets.includes(selectedRouter)) {
      const activeRef = routerDataRef.current[selectedRouter];
      const appSummary = Object.entries(activeRef.appTotals)
        .map(([application, d]) => ({
          application,
          totalBytes: d.bytes,
          totalPackets: d.packets,
          flowCount: d.count,
          color: APP_COLORS[application] || APP_COLORS['Other'],
        }))
        .sort((a, b) => b.totalBytes - a.totalBytes);

      setData((prev) => ({
        ...prev,
        recentFlows: [...activeRef.allFlows],
        appSummary,
        userSummary: Object.values(activeRef.userTotals).sort((a, b) => b.totalBytes - a.totalBytes),
        stats: activeRef.stats,
      }));
    }
  }, [selectedRouter]);

  return { data, processMessage, availableRouters, selectedRouter, setSelectedRouter };
}
