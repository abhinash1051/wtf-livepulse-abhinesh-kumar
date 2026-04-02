import React, { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import { useWebSocket } from '../hooks/useWebSocket';
import { Users, IndianRupee, AlertTriangle, Activity, MapPin, Zap } from 'lucide-react';
import Skeleton from '../components/Skeleton';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api';
const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:3001';

const Dashboard = () => {
  const [gyms, setGyms] = useState([]);
  const [selectedGymId, setSelectedGymId] = useState(null);
  const [liveData, setLiveData] = useState(null);
  const [totals, setTotals] = useState(null);
  const [activity, setActivity] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [loading, setLoading] = useState(true);

  const { lastMessage, isConnected } = useWebSocket(WS_URL);
  const prevOccupancy = useRef(0);
  const prevRevenue = useRef(0);

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    if (selectedGymId) {
      fetchGymLive(selectedGymId);
    }
  }, [selectedGymId]);

  useEffect(() => {
    if (lastMessage) {
      handleWsMessage(lastMessage);
    }
  }, [lastMessage]);

  const fetchInitialData = async () => {
    try {
      const [gymsRes, totalsRes, activityRes, anomaliesRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/gyms`),
        axios.get(`${API_BASE_URL}/gyms/totals`),
        axios.get(`${API_BASE_URL}/gyms/activity`),
        axios.get(`${API_BASE_URL}/anomalies`)
      ]);
      setGyms(gymsRes.data);
      setTotals(totalsRes.data);
      setActivity(activityRes.data);
      setAnomalies(anomaliesRes.data);
      if (gymsRes.data.length > 0) setSelectedGymId(gymsRes.data[0].id);
      setLoading(false);
    } catch (err) {
      console.error('Fetch error:', err);
    }
  };

  const fetchGymLive = async (id) => {
    try {
      const res = await axios.get(`${API_BASE_URL}/gyms/${id}/live`);
      setLiveData(res.data);
    } catch (err) {
      console.error('Gym live fetch error:', err);
    }
  };

  const handleWsMessage = (msg) => {
    // Update Global Totals & Activity
    if (['CHECKIN_EVENT', 'CHECKOUT_EVENT', 'PAYMENT_EVENT'].includes(msg.type)) {
      updateGlobalMetrics(msg);
    }

    // Update Selected Gym Live Data
    if (selectedGymId && msg.gym_id === selectedGymId) {
      updateLocalMetrics(msg);
    }

    // Handle Anomalies
    if (msg.type === 'ANOMALY_DETECTED') {
      setAnomalies(prev => [msg, ...prev]);
      setTotals(prev => ({ ...prev, activeAnomalies: prev.activeAnomalies + 1 }));
    } else if (msg.type === 'ANOMALY_RESOLVED') {
      setAnomalies(prev => prev.filter(a => a.id !== msg.anomaly_id));
      setTotals(prev => ({ ...prev, activeAnomalies: Math.max(0, prev.activeAnomalies - 1) }));
    }
  };

  const updateGlobalMetrics = (msg) => {
    if (msg.type === 'CHECKIN_EVENT') {
      setTotals(prev => ({ ...prev, totalOccupancy: prev.totalOccupancy + 1 }));
      setActivity(prev => [{ member_name: msg.member_name, gym_name: msg.gym_name || 'Gym', type: 'check-in', timestamp: msg.timestamp }, ...prev.slice(0, 19)]);
    } else if (msg.type === 'CHECKOUT_EVENT') {
      setTotals(prev => ({ ...prev, totalOccupancy: Math.max(0, prev.totalOccupancy - 1) }));
      setActivity(prev => [{ member_name: msg.member_name, gym_name: msg.gym_name || 'Gym', type: 'check-out', timestamp: msg.timestamp }, ...prev.slice(0, 19)]);
    } else if (msg.type === 'PAYMENT_EVENT') {
      setTotals(prev => ({ ...prev, totalRevenue: prev.totalRevenue + msg.amount }));
    }
  };

  const updateLocalMetrics = (msg) => {
    setLiveData(prev => {
      if (!prev) return null;
      if (msg.type === 'CHECKIN_EVENT' || msg.type === 'CHECKOUT_EVENT') {
        return { ...prev, current_occupancy: msg.current_occupancy };
      }
      if (msg.type === 'PAYMENT_EVENT') {
        return { ...prev, today_revenue: msg.today_total };
      }
      return prev;
    });
  };

  const dismissAnomaly = async (id) => {
    try {
      await axios.patch(`${API_BASE_URL}/anomalies/${id}/dismiss`);
      setAnomalies(prev => prev.filter(a => a.id !== id));
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to dismiss anomaly');
    }
  };

  return (
    <div className="space-y-8 font-sans">
      {/* KPI Header */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <KPICard title="TOTAL OCCUPANCY" value={totals?.totalOccupancy} icon={<Users className="text-accent" />} loading={loading} />
        <KPICard title="TOTAL REVENUE" value={totals?.totalRevenue} icon={<IndianRupee className="text-accent" />} isCurrency loading={loading} />
        <KPICard title="ACTIVE ANOMALIES" value={totals?.activeAnomalies} icon={<AlertTriangle className="text-red-500" />} color="text-red-500" loading={loading} />
        <div className="bg-card p-4 border border-slate-800 rounded flex flex-col justify-between shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black text-secondary tracking-widest">WS STATUS</span>
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 shadow-[0_0_8px_#22c55e]' : 'bg-red-500 shadow-[0_0_8px_#ef4444]'} ${isConnected ? 'animate-pulse' : ''}`}></div>
          </div>
          <div className={`text-2xl font-black ${isConnected ? 'text-accent' : 'text-red-500'}`}>
            {isConnected ? 'COMMAND_LINK_ACTIVE' : 'LINK_INTERRUPTED'}
          </div>
        </div>
      </div>

      {/* Main Dashboard Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Selection & Main Metrics */}
        <div className="lg:col-span-8 space-y-8">
          <div className="bg-card border border-slate-800 p-6 rounded-sm shadow-2xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
              <div className="flex items-center gap-3">
                <MapPin className="text-accent" size={20} />
                <select 
                  value={selectedGymId || ''} 
                  onChange={(e) => setSelectedGymId(e.target.value)}
                  className="bg-background border border-slate-800 text-primary font-mono text-lg p-2 outline-none focus:border-accent min-w-[250px]"
                >
                  {gyms.map(gym => (
                    <option key={gym.id} value={gym.id}>{gym.name.toUpperCase()}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-4 text-[10px] font-black tracking-widest text-secondary">
                <span className="flex items-center gap-1"><Zap size={12} className="text-yellow-500" /> LIVE_FEED</span>
                <span>ID: {selectedGymId?.slice(0, 8)}...</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
              <div className="text-center md:text-left">
                <div className="text-[10px] font-black text-secondary tracking-widest mb-2">CURRENT OCCUPANCY</div>
                {loading ? <Skeleton className="h-16 w-32" /> : (
                  <div className="flex items-baseline gap-2 justify-center md:justify-start">
                    <span className="text-6xl font-black text-primary tabular-nums animate-value leading-none">
                      {liveData?.current_occupancy || 0}
                    </span>
                    <span className="text-secondary font-mono">/ {liveData?.capacity}</span>
                  </div>
                )}
                <div className="mt-4 w-full bg-slate-900 h-1">
                  <div 
                    className="h-full bg-accent transition-all duration-1000 shadow-[0_0_10px_#00F5FF]" 
                    style={{ width: `${(liveData?.current_occupancy / liveData?.capacity) * 100}%` }}
                  ></div>
                </div>
              </div>

              <div className="text-center md:text-left">
                <div className="text-[10px] font-black text-secondary tracking-widest mb-2">REVENUE TODAY</div>
                {loading ? <Skeleton className="h-16 w-48" /> : (
                  <div className="text-5xl font-black text-accent tabular-nums animate-value leading-none">
                    ₹{liveData?.today_revenue?.toLocaleString()}
                  </div>
                )}
                <div className="mt-4 text-[10px] font-mono text-secondary">REAL-TIME SETTLEMENTS</div>
              </div>
            </div>
          </div>

          {/* Anomaly Table */}
          <div className="bg-card border border-slate-800 rounded-sm overflow-hidden">
            <div className="bg-slate-900/50 p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-black tracking-widest text-primary">ANOMALY_DETECTION_LOG</h3>
              <span className="text-[9px] font-mono text-red-500 animate-pulse">MONITORING_ACTIVE</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="text-secondary bg-slate-900/30">
                  <tr>
                    <th className="p-4">TIME</th>
                    <th className="p-4">GYM</th>
                    <th className="p-4">TYPE</th>
                    <th className="p-4">SEVERITY</th>
                    <th className="p-4 text-right">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {anomalies.map((a) => (
                    <tr key={a.id || a.anomaly_id} className="hover:bg-slate-800/20 group">
                      <td className="p-4 text-secondary">{new Date(a.detected_at || a.timestamp).toLocaleTimeString()}</td>
                      <td className="p-4 font-bold">{a.gym_name}</td>
                      <td className="p-4 uppercase">{a.type || a.anomaly_type}</td>
                      <td className="p-4">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${a.severity === 'critical' ? 'bg-red-500/10 text-red-500 border border-red-500/20' : 'bg-yellow-500/10 text-yellow-500 border border-yellow-500/20'}`}>
                          {a.severity}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        {a.severity === 'warning' && !a.dismissed && (
                          <button 
                            onClick={() => dismissAnomaly(a.id || a.anomaly_id)}
                            className="text-accent hover:underline uppercase text-[9px] font-black"
                          >
                            DISMISS
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {anomalies.length === 0 && (
                    <tr><td colSpan="5" className="p-8 text-center text-secondary italic uppercase tracking-widest">No alerts detected</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Activity Feed */}
        <div className="lg:col-span-4">
          <div className="bg-card border border-slate-800 h-full rounded-sm flex flex-col">
            <div className="bg-slate-900/50 p-4 border-b border-slate-800">
              <h3 className="text-xs font-black tracking-widest text-primary uppercase">Activity_Stream</h3>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
              {activity.map((ev, i) => (
                <div key={i} className="flex gap-3 items-start border-l-2 border-slate-800 pl-4 py-1 hover:border-accent transition-colors">
                  <div className="flex-1">
                    <div className="text-[11px] font-black uppercase text-primary">{ev.member_name}</div>
                    <div className="text-[10px] text-secondary font-mono mt-0.5 uppercase">
                      {ev.type === 'check-in' ? 'Entered' : 'Exited'} {ev.gym_name}
                    </div>
                    <div className="text-[9px] text-slate-600 font-mono mt-1 italic">{new Date(ev.timestamp).toLocaleTimeString()}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const KPICard = ({ title, value, icon, isCurrency, color = "text-primary", loading }) => (
  <div className="bg-card p-4 border border-slate-800 rounded shadow-lg">
    <div className="flex items-center justify-between mb-2">
      <span className="text-[10px] font-black text-secondary tracking-widest uppercase">{title}</span>
      <div className="opacity-50">{icon}</div>
    </div>
    {loading ? <Skeleton className="h-8 w-24" /> : (
      <div className={`text-2xl font-black tabular-nums ${color}`}>
        {isCurrency && '₹'}{value?.toLocaleString()}
      </div>
    )}
  </div>
);

export default Dashboard;
