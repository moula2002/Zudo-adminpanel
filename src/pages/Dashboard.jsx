import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api';
import {
  Package, Layers, Truck, TrendingUp, ShoppingBag,
  CheckCircle, IndianRupee, Store, FileText, Download,
  ArrowUpRight, ArrowDownRight, Activity, ShieldAlert, MapPin, Clock, ChevronRight
} from 'lucide-react';
import {
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';
import * as XLSX from 'xlsx';
import { useSocket } from '../context/SocketContext';

const StatCard = ({ title, value, subValue, icon: Icon, color, bgTint, borderTint, trend, onClick, actionLabel = 'View' }) => {
  const isClickable = typeof onClick === 'function';
  return (
    <div
      className="glass-card"
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onClick={onClick}
      onKeyDown={isClickable ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      } : undefined}
      style={{
        flex: 1,
        padding: '20px 22px',
        borderRadius: '22px',
        position: 'relative',
        overflow: 'hidden',
        cursor: isClickable ? 'pointer' : 'default',
        background: bgTint || `linear-gradient(135deg, ${color}12 0%, var(--card-bg) 70%)`,
        border: `1px solid ${borderTint || `${color}30`}`,
        borderTop: `3px solid ${color}`,
        boxShadow: `0 8px 24px -10px ${color}33`,
        transition: 'transform 0.2s ease, box-shadow 0.2s ease'
      }}
      onMouseEnter={(e) => {
        if (isClickable) {
          e.currentTarget.style.transform = 'translateY(-3px)';
          e.currentTarget.style.boxShadow = `0 14px 28px -10px ${color}55`;
        }
      }}
      onMouseLeave={(e) => {
        if (isClickable) {
          e.currentTarget.style.transform = 'none';
          e.currentTarget.style.boxShadow = `0 8px 24px -10px ${color}33`;
        }
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
        <div style={{
          padding: '11px',
          background: `${color}22`,
          color: color,
          borderRadius: '14px',
          border: `1px solid ${color}35`,
          display: 'inline-flex'
        }}>
          <Icon size={22} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {trend && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
              fontSize: '11px',
              padding: '3px 8px',
              borderRadius: '999px',
              background: trend > 0 ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
              color: trend > 0 ? '#10b981' : '#ef4444',
              fontWeight: 700
            }}>
              {trend > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
              {Math.abs(trend)}%
            </div>
          )}
          {isClickable && (
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px',
              fontSize: '11px',
              fontWeight: 700,
              color: color,
              background: `${color}18`,
              padding: '3px 8px',
              borderRadius: '999px'
            }}>
              {actionLabel} <ChevronRight size={12} />
            </span>
          )}
        </div>
      </div>
      <p style={{ color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>{title}</p>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
        <h3 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-main)' }}>{value}</h3>
        {subValue && <span style={{ fontSize: '12px', fontWeight: 600, color }}>{subValue}</span>}
      </div>
      <div style={{ position: 'absolute', right: '-10px', bottom: '-10px', opacity: 0.08, color, transform: 'rotate(-15deg)', pointerEvents: 'none' }}>
        <Icon size={76} />
      </div>
    </div>
  );
};

const Dashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    products: 0, categories: 0, drivers: 0, deliveries: 0, pendingDeliveries: 0, totalDeliveries: 0,
    pendingPayments: 0, sellers: 0, b2bOrders: 0, b2cOrders: 0,
    totalRevenue: 0, locations: 0, dailyOrders: 0
  });
  const [chartData, setChartData] = useState([]);
  const [revenueData, setRevenueData] = useState([]);
  const [loading, setLoading] = useState(true);
  const user = JSON.parse(localStorage.getItem('zudo_admin_user') || '{}');
  const { refreshFlag } = useSocket();

  const COLORS = ['#6366f1', '#10b981', '#ec4899', '#f59e0b', '#3b82f6', '#8b5cf6'];

  const hasPerm = (perm) => user.role === 'super_admin' || user.role === 'manager' || (user.permissions && user.permissions.includes(perm));

  useEffect(() => {
    fetchStats();
    const interval = setInterval(() => {
      fetchStats();
    }, 15000);
    return () => clearInterval(interval);
  }, [refreshFlag]);

  const fetchStats = async () => {
    try {
      const safeGet = async (url) => {
        try {
          return await api.get(url);
        } catch (e) {
          return { data: [] };
        }
      };

      const p = hasPerm('manage_products') ? await safeGet('/products') : { data: [] };
      const c = hasPerm('manage_categories') ? await safeGet('/categories') : { data: [] };
      const d = hasPerm('manage_drivers') ? await safeGet('/drivers') : { data: [] };
      const o = hasPerm('manage_orders') ? await safeGet('/orders/admin/all') : { data: [] };
      const s = hasPerm('manage_sellers') ? await safeGet('/sellers') : { data: [] };
      const l = hasPerm('manage_locations') ? await safeGet('/locations') : { data: [] };

      const getArray = (res) => Array.isArray(res?.data) ? res.data : (Array.isArray(res?.data?.data) ? res.data.data : []);

      const productsList = getArray(p);
      const categoriesList = getArray(c);
      const driversList = getArray(d);
      const ordersList = getArray(o);
      const sellersList = getArray(s);
      const locationsList = getArray(l);

      const deliveries = ordersList.filter(order => order.orderStatus === 'Delivered').length;
      const pendingDeliveries = ordersList.filter(order => order.orderStatus !== 'Delivered' && order.orderStatus !== 'Cancelled' && order.orderStatus !== 'Returned').length;
      const totalDeliveries = deliveries + pendingDeliveries;
      const pendingPayments = ordersList.filter(order => order.paymentStatus === 'Pending').length;
      const b2bOrders = ordersList.filter(order => order.userId?.role === 'b2b' || order.type === 'b2b').length;
      const b2cOrders = ordersList.filter(order => (order.userId?.role || order.type || 'b2c') !== 'b2b').length;
      const totalRevenue = ordersList.reduce((sum, order) => sum + (order.orderStatus !== 'Cancelled' ? Number(order.totalAmount || 0) : 0), 0);

      const today = new Date();
      const dailyOrders = ordersList.filter(order => {
        const orderDate = new Date(order.createdAt);
        return orderDate.getDate() === today.getDate() &&
               orderDate.getMonth() === today.getMonth() &&
               orderDate.getFullYear() === today.getFullYear();
      }).length;

      setStats({
        products: productsList.length,
        categories: categoriesList.length,
        drivers: driversList.length,
        deliveries,
        pendingDeliveries,
        totalDeliveries,
        pendingPayments,
        sellers: sellersList.length,
        b2bOrders,
        b2cOrders,
        totalRevenue,
        locations: locationsList.length,
        dailyOrders
      });

      const catIdToName = {};
      categoriesList.forEach(cat => {
        if (cat?._id) catIdToName[String(cat._id)] = cat.name;
      });

      const categoryMap = {};
      productsList.forEach(prod => {
        const catIdStr = String(prod.categoryId?._id || prod.categoryId || '');
        const catName = prod.categoryId?.name || catIdToName[catIdStr] || 'Uncategorized';
        if (prod?._id) categoryMap[String(prod._id)] = catName;
      });

      const categorySales = {};
      ordersList.forEach(order => {
        if (order.orderStatus !== 'Cancelled') {
          (order.items || []).forEach(item => {
            const pIdStr = String(item.productId?._id || item.productId || '');
            const catName = categoryMap[pIdStr] || 'Other';
            if (!categorySales[catName]) categorySales[catName] = 0;
            categorySales[catName] += Number(item.finalCustomerAmount || (Number(item.price || 0) * Number(item.quantity || 1)));
          });
        }
      });

      const cData = Object.keys(categorySales).map(key => ({
        name: key,
        value: Math.round(categorySales[key])
      })).sort((a, b) => b.value - a.value);
      setChartData(cData);

      // Compute actual daily revenue over the last 7 calendar days from live orders
      const rData = [];
      for (let offset = 6; offset >= 0; offset--) {
        const dDate = new Date(today);
        dDate.setDate(today.getDate() - offset);
        const dayRevenue = ordersList.reduce((sum, order) => {
          if (order.orderStatus === 'Cancelled' || !order.createdAt) return sum;
          const oDate = new Date(order.createdAt);
          const sameDay = oDate.getDate() === dDate.getDate() &&
            oDate.getMonth() === dDate.getMonth() &&
            oDate.getFullYear() === dDate.getFullYear();
          return sameDay ? sum + Number(order.totalAmount || 0) : sum;
        }, 0);
        rData.push({
          name: dDate.toLocaleDateString('en-IN', { weekday: 'short' }),
          revenue: Math.round(dayRevenue)
        });
      }
      setRevenueData(rData);

    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const exportToExcel = () => {
    const data = [
      ['Metric', 'Value'],
      ['Total Revenue', `₹${stats.totalRevenue}`],
      ['B2B Orders', stats.b2bOrders],
      ['B2C Orders', stats.b2cOrders],
      ['Total Sellers', stats.sellers],
      ['Inventory Depth', stats.products],
      ['Active Locations', stats.locations]
    ];

    const ws = XLSX.utils.aoa_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sales Report");
    XLSX.writeFile(wb, `${user.name}_Sales_Dashboard.xlsx`);
  };

  const clickableSubCardStyle = (color) => ({
    padding: '20px 22px',
    borderRadius: '22px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '16px',
    cursor: 'pointer',
    background: `linear-gradient(135deg, ${color}12 0%, var(--card-bg) 72%)`,
    border: `1px solid ${color}30`,
    borderLeft: `4px solid ${color}`,
    boxShadow: `0 8px 24px -12px ${color}33`,
    transition: 'transform 0.2s ease, box-shadow 0.2s ease'
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
            {user.role === 'sales' ? 'Sales Intel Command' : 'Dashboard Overview'}
          </h1>
          <p style={{ fontSize: '14px', color: 'var(--text-dim)', marginTop: '4px' }}>
            {loading
              ? 'Loading live analytics...'
              : stats.locations > 0
                ? `Synchronized data from ${stats.locations} active business zone${stats.locations === 1 ? '' : 's'}`
                : 'Live operational analytics'}
          </p>
        </div>
        <button
          onClick={exportToExcel}
          className="btn-primary"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
            color: '#ffffff',
            border: 'none',
            boxShadow: '0 8px 20px -6px rgba(99, 102, 241, 0.45)'
          }}
        >
          <Download size={18} />
          <span>Export Analytics</span>
        </button>
      </div>

      {/* Main Stats Grid - Balanced 5 cards in one desktop row */}
      <div style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))', display: 'grid', gap: '18px' }}>
        {hasPerm('manage_orders') && (
          <StatCard
            title="Sales Revenue"
            value={`₹${stats.totalRevenue.toLocaleString()}`}
            icon={IndianRupee}
            color="#6366f1"
            onClick={() => navigate('/orders')}
            actionLabel="Orders"
          />
        )}

        {hasPerm('manage_orders') && (
          <StatCard
            title="Daily Orders"
            value={stats.dailyOrders}
            subValue="Today"
            icon={FileText}
            color="#2563eb"
            onClick={() => navigate('/orders')}
            actionLabel="Orders"
          />
        )}

        {hasPerm('manage_orders') && (!user.targetSegment || user.targetSegment === 'Both' || user.targetSegment === 'B2B') && (
          <StatCard
            title="B2B Traction"
            value={stats.b2bOrders}
            subValue="Orders"
            icon={ShoppingBag}
            color="#8b5cf6"
            onClick={() => navigate('/orders')}
            actionLabel="Orders"
          />
        )}

        {hasPerm('manage_sellers') && (
          <StatCard
            title="Partner Network"
            value={stats.sellers}
            subValue="Active Sellers"
            icon={Store}
            color="#f59e0b"
            onClick={() => navigate('/sellers')}
            actionLabel="Sellers"
          />
        )}

        {hasPerm('manage_products') && (
          <StatCard
            title="Catalog Depth"
            value={stats.products}
            subValue="SKUs"
            icon={Package}
            color="#10b981"
            onClick={() => navigate('/products')}
            actionLabel="Products"
          />
        )}
      </div>

      {/* Sub Stats Grid */}
      <div style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', display: 'grid', gap: '18px' }}>
        {hasPerm('manage_locations') && (
          <div
            className="glass-card"
            role="button"
            tabIndex={0}
            onClick={() => navigate('/locations')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/locations'); } }}
            style={clickableSubCardStyle('#0ea5e9')}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{ padding: '12px', background: 'rgba(14, 165, 233, 0.16)', color: '#0ea5e9', borderRadius: '14px', border: '1px solid rgba(14, 165, 233, 0.25)' }}>
                <MapPin size={22} />
              </div>
              <div>
                <p style={{ color: 'var(--text-dim)', fontSize: '12px', fontWeight: 600 }}>Operational Zones</p>
                <h4 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)' }}>{stats.locations} Locations</h4>
              </div>
            </div>
            <ChevronRight size={18} style={{ color: '#0ea5e9', flexShrink: 0 }} />
          </div>
        )}

        {hasPerm('manage_categories') && (
          <div
            className="glass-card"
            role="button"
            tabIndex={0}
            onClick={() => navigate('/categories')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/categories'); } }}
            style={clickableSubCardStyle('#9333ea')}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{ padding: '12px', background: 'rgba(147, 51, 234, 0.16)', color: '#9333ea', borderRadius: '14px', border: '1px solid rgba(147, 51, 234, 0.25)' }}>
                <Layers size={22} />
              </div>
              <div>
                <p style={{ color: 'var(--text-dim)', fontSize: '12px', fontWeight: 600 }}>Market Categories</p>
                <h4 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)' }}>{stats.categories} Depts</h4>
              </div>
            </div>
            <ChevronRight size={18} style={{ color: '#9333ea', flexShrink: 0 }} />
          </div>
        )}

        {hasPerm('manage_orders') && (!user.targetSegment || user.targetSegment === 'Both' || user.targetSegment === 'B2C') && (
          <StatCard
            title="Retail B2C"
            value={stats.b2cOrders}
            subValue="Orders"
            icon={TrendingUp}
            color="#ec4899"
            onClick={() => navigate('/orders')}
            actionLabel="Orders"
          />
        )}
      </div>

      {/* Delivery Status Overview */}
      {hasPerm('manage_orders') && (
        <div className="glass-card" style={{ padding: '24px', borderRadius: '24px', borderTop: '3px solid #6366f1' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>Delivery Status</h3>
            <button
              type="button"
              onClick={() => navigate('/pickups')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 12px',
                borderRadius: '10px',
                background: 'rgba(99, 102, 241, 0.12)',
                color: '#6366f1',
                border: '1px solid rgba(99, 102, 241, 0.25)',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Manage Pickups &amp; Dispatch <ChevronRight size={14} />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => navigate('/orders')}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/orders'); } }}
              style={{ padding: '20px', background: 'rgba(99, 102, 241, 0.08)', borderRadius: '18px', border: '1px solid rgba(99, 102, 241, 0.22)', borderLeft: '4px solid #6366f1', cursor: 'pointer', transition: 'transform 0.2s ease' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ padding: '10px', background: 'rgba(99, 102, 241, 0.16)', color: '#6366f1', borderRadius: '10px' }}>
                    <Package size={20} />
                  </div>
                  <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>Total Deliveries</span>
                </div>
                <ChevronRight size={16} style={{ color: '#6366f1' }} />
              </div>
              <h4 style={{ fontSize: '28px', fontWeight: 800, color: '#6366f1' }}>{stats.totalDeliveries}</h4>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => navigate('/orders')}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/orders'); } }}
              style={{ padding: '20px', background: 'rgba(16, 185, 129, 0.08)', borderRadius: '18px', border: '1px solid rgba(16, 185, 129, 0.22)', borderLeft: '4px solid #10b981', cursor: 'pointer', transition: 'transform 0.2s ease' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ padding: '10px', background: 'rgba(16, 185, 129, 0.16)', color: '#10b981', borderRadius: '10px' }}>
                    <CheckCircle size={20} />
                  </div>
                  <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>Delivered</span>
                </div>
                <ChevronRight size={16} style={{ color: '#10b981' }} />
              </div>
              <h4 style={{ fontSize: '28px', fontWeight: 800, color: '#10b981' }}>{stats.deliveries}</h4>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => navigate('/pickups')}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/pickups'); } }}
              style={{ padding: '20px', background: 'rgba(245, 158, 11, 0.09)', borderRadius: '18px', border: '1px solid rgba(245, 158, 11, 0.24)', borderLeft: '4px solid #f59e0b', cursor: 'pointer', transition: 'transform 0.2s ease' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ padding: '10px', background: 'rgba(245, 158, 11, 0.18)', color: '#d97706', borderRadius: '10px' }}>
                    <Clock size={20} />
                  </div>
                  <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>Pending Deliveries</span>
                </div>
                <ChevronRight size={16} style={{ color: '#d97706' }} />
              </div>
              <h4 style={{ fontSize: '28px', fontWeight: 800, color: '#d97706' }}>{stats.pendingDeliveries}</h4>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '4px', height: '10px', borderRadius: '6px', overflow: 'hidden', marginTop: '22px', background: 'var(--input-bg)' }}>
            <div style={{ width: `${stats.totalDeliveries > 0 ? (stats.deliveries / stats.totalDeliveries) * 100 : 0}%`, background: '#10b981', transition: 'width 0.5s ease' }} title="Delivered"></div>
            <div style={{ width: `${stats.totalDeliveries > 0 ? (stats.pendingDeliveries / stats.totalDeliveries) * 100 : 0}%`, background: '#f59e0b', transition: 'width 0.5s ease' }} title="Pending"></div>
          </div>
        </div>
      )}

      {/* Visual Analytics */}
      <div className="grid-responsive" style={{ display: 'grid', gridTemplateColumns: hasPerm('manage_products') ? '2fr 1fr' : '1fr', gap: '24px' }}>
        {hasPerm('manage_orders') && (
          <div className="glass-card" style={{ padding: '28px', borderRadius: '24px', borderTop: '3px solid #6366f1' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>Revenue Trajectory</h3>
              <button
                type="button"
                onClick={() => navigate('/reports')}
                style={{ fontSize: '12px', fontWeight: 700, color: '#6366f1', background: 'rgba(99, 102, 241, 0.1)', border: 'none', borderRadius: '8px', padding: '5px 10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
              >
                Full Reports <ChevronRight size={13} />
              </button>
            </div>
            <div style={{ height: '300px', width: '100%', minHeight: '300px' }}>
              <ResponsiveContainer width="100%" height={300} debounce={100} minWidth={0}>
                <AreaChart data={revenueData}>
                  <defs>
                    <linearGradient id="revenueAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--text-dim)" axisLine={false} tickLine={false} />
                  <YAxis stroke="var(--text-dim)" axisLine={false} tickLine={false} tickFormatter={(val) => `₹${Math.round(val / 1000)}k`} />
                  <Tooltip
                    formatter={(val) => [`₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`, 'Revenue']}
                    contentStyle={{ background: 'var(--bg-sidebar)', border: '1px solid var(--glass-border)', borderRadius: '12px' }}
                  />
                  <Area type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={3} fill="url(#revenueAreaFill)" dot={{ fill: '#6366f1', strokeWidth: 2, r: 4 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {hasPerm('manage_products') && (
          <div className="glass-card" style={{ padding: '28px', borderRadius: '24px', borderTop: '3px solid #10b981', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>Sales Contribution</h3>
              <button
                type="button"
                onClick={() => navigate('/categories')}
                style={{ fontSize: '12px', fontWeight: 700, color: '#10b981', background: 'rgba(16, 185, 129, 0.1)', border: 'none', borderRadius: '8px', padding: '5px 10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
              >
                Categories <ChevronRight size={13} />
              </button>
            </div>
            {chartData.length === 0 ? (
              <div style={{ height: '240px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-dim)', fontSize: '13px' }}>
                No sales data available yet
              </div>
            ) : (
              <>
                <div style={{ height: '210px', width: '100%', minHeight: '210px' }}>
                  <ResponsiveContainer width="100%" height={210} debounce={100} minWidth={0}>
                    <PieChart>
                      <Pie data={chartData} cx="50%" cy="50%" innerRadius={55} outerRadius={78} paddingAngle={4} dataKey="value">
                        {chartData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(val) => [`₹${Number(val || 0).toLocaleString('en-IN')}`, 'Sales']} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '10px', maxHeight: '110px', overflowY: 'auto' }}>
                  {chartData.slice(0, 5).map((entry, index) => (
                    <div key={entry.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', color: 'var(--text-main)', fontWeight: 600 }}>
                        <span style={{ width: '9px', height: '9px', borderRadius: '3px', background: COLORS[index % COLORS.length], display: 'inline-block' }} />
                        {entry.name}
                      </span>
                      <span style={{ fontWeight: 700, color: 'var(--text-dim)' }}>₹{Number(entry.value || 0).toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Footer Stats - Clickable & Color Accented */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px' }}>
        {hasPerm('manage_drivers') && (
          <div
            className="glass-card"
            role="button"
            tabIndex={0}
            onClick={() => navigate('/drivers')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/drivers'); } }}
            style={{
              padding: '24px',
              borderRadius: '24px',
              textAlign: 'center',
              cursor: 'pointer',
              background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.12) 0%, var(--card-bg) 75%)',
              border: '1px solid rgba(79, 70, 229, 0.25)',
              borderTop: '3px solid #4f46e5'
            }}
          >
            <div style={{ width: '44px', height: '44px', borderRadius: '14px', background: 'rgba(79, 70, 229, 0.15)', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <Truck size={22} />
            </div>
            <h4 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)' }}>{stats.drivers}</h4>
            <p style={{ fontSize: '12px', fontWeight: 600, color: '#4f46e5', marginTop: '4px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
              Fleet Drivers <ChevronRight size={13} />
            </p>
          </div>
        )}

        {hasPerm('manage_cash') && (
          <div
            className="glass-card"
            role="button"
            tabIndex={0}
            onClick={() => navigate('/cash')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('/cash'); } }}
            style={{
              padding: '24px',
              borderRadius: '24px',
              textAlign: 'center',
              cursor: 'pointer',
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, var(--card-bg) 75%)',
              border: '1px solid rgba(245, 158, 11, 0.28)',
              borderTop: '3px solid #f59e0b'
            }}
          >
            <div style={{ width: '44px', height: '44px', borderRadius: '14px', background: 'rgba(245, 158, 11, 0.16)', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <Activity size={22} />
            </div>
            <h4 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)' }}>{stats.pendingPayments}</h4>
            <p style={{ fontSize: '12px', fontWeight: 600, color: '#d97706', marginTop: '4px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
              Pending Collections <ChevronRight size={13} />
            </p>
          </div>
        )}
      </div>

      {!hasPerm('view_dashboard') && (
        <div style={{ padding: '80px', textAlign: 'center', background: 'rgba(239, 68, 68, 0.05)', borderRadius: '32px', border: '1px dashed #ef4444' }}>
          <ShieldAlert size={48} style={{ color: '#ef4444', margin: '0 auto 16px' }} />
          <h3 style={{ fontSize: '20px', fontWeight: 800, color: '#ef4444' }}>Access Restricted</h3>
          <p style={{ color: 'var(--text-dim)', marginTop: '8px' }}>Security Clearance Required</p>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
