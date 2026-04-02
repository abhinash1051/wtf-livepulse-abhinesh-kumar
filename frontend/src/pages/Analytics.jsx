import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend
} from 'recharts';
import { TrendingUp, Users, AlertCircle, Map, Calendar } from 'lucide-react';
import Skeleton from '../components/Skeleton';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api';

const Analytics = () => {
  const [gyms, setGyms] = useState([]);
  const [selectedGymId, setSelectedGymId] = useState(null);
  const [dateRange, setDateRange] = useState('30d');
  const [analytics, setAnalytics] = useState(null);
  const [crossGym, setCrossGym] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchBaseData();
  }, []);

  useEffect(() => {
    if (selectedGymId) {
      fetchAnalyticsData(selectedGymId, dateRange);
    }
  }, [selectedGymId, dateRange]);

  const fetchBaseData = async () => {
    try {
      const [gymsRes, crossRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/gyms`),
        axios.get(`${API_BASE_URL}/analytics/cross-gym`)
      ]);
      setGyms(gymsRes.data);
      setCrossGym(crossRes.data.data);
      if (gymsRes.data.length > 0) setSelectedGymId(gymsRes.data[0].id);
    } catch (err) {
      console.error('Base data error:', err);
    }
  };

  const fetchAnalyticsData = async (id, range) => {
    setLoading(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/analytics/${id}/analytics?dateRange=${range}`);
      setAnalytics(res.data);
      setLoading(false);
    } catch (err) {
      console.error('Analytics fetch error:', err);
      setLoading(false);
    }
  };

  const COLORS = ['#00F5FF', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

  return (
    <div className="space-y-8 font-sans">
      {/* Selection Header */}
      <div className="bg-card border border-slate-800 p-4 rounded flex flex-wrap items-center gap-6 shadow-xl">
        <div className="flex items-center gap-3">
          <Map className="text-accent" size={16} />
          <select 
            value={selectedGymId || ''} 
            onChange={(e) => setSelectedGymId(e.target.value)}
            className="bg-background border border-slate-800 text-primary font-mono text-xs p-2 outline-none focus:border-accent"
          >
            {gyms.map(gym => (
              <option key={gym.id} value={gym.id}>{gym.name.toUpperCase()}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-3">
          <Calendar className="text-accent" size={16} />
          <select 
            value={dateRange} 
            onChange={(e) => setDateRange(e.target.value)}
            className="bg-background border border-slate-800 text-primary font-mono text-xs p-2 outline-none focus:border-accent"
          >
            <option value="7d">LAST 7 DAYS</option>
            <option value="30d">LAST 30 DAYS</option>
            <option value="90d">LAST 90 DAYS</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Peak Hours Heatmap */}
        <div className="lg:col-span-8 bg-card border border-slate-800 p-6 rounded-sm shadow-xl">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-xs font-black tracking-widest text-secondary uppercase">Peak_Traffic_Hours (MON-FRI)</h3>
            <div className="text-[10px] font-mono text-accent">DATA_SOURCE: GYM_HOURLY_STATS_MV</div>
          </div>
          <div className="h-80">
            {loading ? <Skeleton className="w-full h-full" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.peak_hours?.filter(h => h.day_of_week === 1) || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="hour_of_day" stroke="#475569" fontSize={10} tickFormatter={(v) => `${v}H`} />
                  <YAxis stroke="#475569" fontSize={10} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0D0D1A', border: '1px solid #1e293b', borderRadius: '0' }}
                    itemStyle={{ color: '#00F5FF', fontSize: '10px', fontWeight: 'bold' }}
                    cursor={{ fill: '#1e293b' }}
                  />
                  <Bar dataKey="checkin_count" fill="#00F5FF" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Revenue Breakdown */}
        <div className="lg:col-span-4 bg-card border border-slate-800 p-6 rounded-sm shadow-xl">
          <h3 className="text-xs font-black tracking-widest text-secondary uppercase mb-8">Revenue_By_Plan</h3>
          <div className="h-64">
            {loading ? <Skeleton className="w-full h-full rounded-full" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics?.revenue_breakdown || []}
                    dataKey="revenue"
                    nameKey="plan_type"
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={8}
                    stroke="none"
                  >
                    {analytics?.revenue_breakdown?.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#0D0D1A', border: '1px solid #1e293b' }} />
                  <Legend iconType="rect" wrapperStyle={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Churn Risk Panel */}
        <div className="lg:col-span-6 bg-card border border-slate-800 rounded-sm shadow-xl overflow-hidden">
          <div className="p-4 border-b border-slate-800 bg-slate-900/30 flex items-center justify-between">
            <h3 className="text-xs font-black tracking-widest text-primary uppercase">Churn_Risk_Detection</h3>
            <span className="text-[9px] font-black bg-red-500/10 text-red-500 px-2 py-0.5 rounded border border-red-500/20">PARTIAL_INDEX_ACTIVE</span>
          </div>
          <div className="overflow-y-auto max-h-80 custom-scrollbar">
            <table className="w-full text-left font-mono text-[11px]">
              <thead className="text-secondary bg-slate-900/20 sticky top-0">
                <tr>
                  <th className="p-4">MEMBER</th>
                  <th className="p-4">LAST_VISIT</th>
                  <th className="p-4 text-right">RISK</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {analytics?.churn_risk?.map((m, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/20">
                    <td className="p-4 font-bold">{m.name}</td>
                    <td className="p-4 text-secondary">{m.last_check_in ? new Date(m.last_check_in).toLocaleDateString() : 'NEVER'}</td>
                    <td className="p-4 text-right">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${m.risk_level === 'CRITICAL' ? 'bg-red-500 text-white' : 'bg-yellow-500 text-slate-900'}`}>
                        {m.risk_level}
                      </span>
                    </td>
                  </tr>
                ))}
                {(!analytics?.churn_risk || analytics.churn_risk.length === 0) && (
                  <tr><td colSpan="3" className="p-8 text-center text-secondary italic">NO_RISK_DETECTED</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cross Gym Performance */}
        <div className="lg:col-span-6 bg-card border border-slate-800 p-6 rounded-sm shadow-xl">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-xs font-black tracking-widest text-secondary uppercase">Cross_Gym_Revenue_Ranking</h3>
            <TrendingUp size={16} className="text-accent" />
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={crossGym || []} layout="vertical" margin={{ left: 40 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                <XAxis type="number" stroke="#475569" fontSize={10} tickFormatter={(v) => `₹${v/1000}K`} />
                <YAxis dataKey="gym_name" type="category" stroke="#475569" fontSize={9} width={80} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#0D0D1A', border: '1px solid #1e293b' }}
                  itemStyle={{ color: '#00F5FF', fontSize: '10px' }}
                  formatter={(v) => `₹${v.toLocaleString()}`}
                />
                <Bar dataKey="total_revenue" fill="#10b981" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Analytics;
