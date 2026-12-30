import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import api, { clearApiCache } from '../utils/api';
import {
  Ticket,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  Trash2,
  History,
  CheckCircle2,
  XCircle,
  Copy,
  BadgePercent,
  Coins,
  Calendar,
  Users,
  TrendingUp,
  Loader2,
  X,
  Save
} from 'lucide-react';

const formatCurrency = (val) => {
  const num = Number(val || 0);
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(num) ? 0 : 2, maximumFractionDigits: 2 })}`;
};

const IST_TIME_ZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = 330 * 60 * 1000;

const toISTDateTimeLocalValue = (dateInput, fallbackDate = null) => {
  const d = dateInput ? new Date(dateInput) : fallbackDate;
  if (!d || isNaN(d.getTime())) return '';
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}`;
};

const toISTIsoString = (value, isEndOfDay = false) => {
  if (!value) return '';
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return `${raw}T${isEndOfDay ? '23:59:59.999' : '00:00:00.000'}+05:30`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) {
    return `${raw}:${isEndOfDay ? '59.999' : '00.000'}+05:30`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?$/.test(raw)) {
    return `${raw}+05:30`;
  }
  return raw;
};

const formatISTDateTime = (dateInput) => {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '-';
  return `${d.toLocaleString('en-IN', {
    timeZone: IST_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  })} IST`;
};

const defaultFormState = () => {
  const now = new Date();
  const istExpiryTarget = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000 + IST_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  const expiryDateStr = `${istExpiryTarget.getUTCFullYear()}-${pad(istExpiryTarget.getUTCMonth() + 1)}-${pad(istExpiryTarget.getUTCDate())}T23:59`;
  return {
    name: '',
    code: '',
    description: '',
    discountType: 'percentage',
    discountValue: '',
    minPurchaseAmount: '0',
    maxDiscountAmount: '',
    startDate: toISTDateTimeLocalValue(now),
    expiryDate: expiryDateStr,
    usageLimit: '100',
    perCustomerUsageLimit: '1',
    status: 'Active'
  };
};

const Coupons = () => {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [formData, setFormData] = useState(defaultFormState);

  // Usage History Modal
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState(null);

  // Delete Confirmation Modal
  const [deleteCouponTarget, setDeleteCouponTarget] = useState(null);
  const [deletingCoupon, setDeletingCoupon] = useState(false);

  const fetchCoupons = async (skipCache = false) => {
    setLoading(true);
    try {
      const { data } = await api.get('/coupons', {
        skipCache: true,
        ...(skipCache ? { headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } } : {})
      });
      setCoupons(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching coupons:', err);
      toast.error(err?.response?.data?.message || 'Failed to load coupons');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
  }, []);

  const stats = useMemo(() => {
    const now = new Date();
    const total = coupons.length;
    const active = coupons.filter(c => c.status === 'Active' && (!c.expiryDate || new Date(c.expiryDate) >= now)).length;
    const totalRedemptions = coupons.reduce((sum, c) => sum + Number(c.usedCount || 0), 0);
    const totalDiscountGiven = coupons.reduce((sum, c) => sum + Number(c.totalDiscountGiven || 0), 0);
    return { total, active, totalRedemptions, totalDiscountGiven };
  }, [coupons]);

  const filteredCoupons = useMemo(() => {
    const now = new Date();
    const q = searchQuery.trim().toLowerCase();
    return coupons.filter(c => {
      const isExpired = c.expiryDate ? now > new Date(c.expiryDate) : false;
      if (statusFilter === 'Active' && (c.status !== 'Active' || isExpired)) return false;
      if (statusFilter === 'Inactive' && c.status !== 'Inactive') return false;
      if (statusFilter === 'Expired' && !isExpired) return false;
      if (q) {
        const match =
          String(c.name || '').toLowerCase().includes(q) ||
          String(c.code || '').toLowerCase().includes(q) ||
          String(c.description || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [coupons, statusFilter, searchQuery]);

  const openCreateModal = () => {
    setEditingCoupon(null);
    setFormData(defaultFormState());
    setModalOpen(true);
  };

  const openEditModal = (coupon) => {
    setEditingCoupon(coupon);
    setFormData({
      name: coupon.name || '',
      code: coupon.code || '',
      description: coupon.description || '',
      discountType: coupon.discountType || 'percentage',
      discountValue: coupon.discountValue ?? '',
      minPurchaseAmount: coupon.minPurchaseAmount ?? '0',
      maxDiscountAmount: coupon.maxDiscountAmount ?? '',
      startDate: toISTDateTimeLocalValue(coupon.startDate),
      expiryDate: toISTDateTimeLocalValue(coupon.expiryDate),
      usageLimit: coupon.usageLimit ?? '100',
      perCustomerUsageLimit: coupon.perCustomerUsageLimit ?? '1',
      status: coupon.status || 'Active'
    });
    setModalOpen(true);
  };

  const handleSaveCoupon = async (e) => {
    e.preventDefault();
    const payload = {
      name: String(formData.name || '').trim(),
      code: String(formData.code || '').trim().toUpperCase().replace(/\s+/g, ''),
      description: String(formData.description || '').trim(),
      discountType: formData.discountType,
      discountValue: Number(formData.discountValue),
      minPurchaseAmount: formData.minPurchaseAmount === '' ? 0 : Number(formData.minPurchaseAmount),
      maxDiscountAmount: formData.discountType === 'percentage' && formData.maxDiscountAmount !== ''
        ? Number(formData.maxDiscountAmount)
        : null,
      startDate: toISTIsoString(formData.startDate, false),
      expiryDate: toISTIsoString(formData.expiryDate, true),
      usageLimit: Number(formData.usageLimit),
      perCustomerUsageLimit: Number(formData.perCustomerUsageLimit || 1),
      status: formData.status
    };

    if (!payload.name || !payload.code) {
      toast.error('Coupon name and coupon code are required.');
      return;
    }
    if (!Number.isFinite(payload.discountValue) || payload.discountValue <= 0) {
      toast.error('Discount value must be greater than 0.');
      return;
    }
    if (payload.discountType === 'percentage' && payload.discountValue > 100) {
      toast.error('Percentage discount cannot exceed 100%.');
      return;
    }
    if (new Date(payload.expiryDate) < new Date(payload.startDate)) {
      toast.error('Expiry date must be equal to or after the start date.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingCoupon?._id) {
        await api.put(`/coupons/${editingCoupon._id}`, payload);
        toast.success(`Coupon "${payload.code}" updated successfully`);
      } else {
        await api.post('/coupons', payload);
        toast.success(`Coupon "${payload.code}" created successfully`);
      }
      clearApiCache('/coupons');
      setModalOpen(false);
      await fetchCoupons(true);
    } catch (err) {
      console.error('Save coupon error:', err);
      toast.error(err?.response?.data?.message || 'Failed to save coupon');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (coupon) => {
    const nextStatus = coupon.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await api.patch(`/coupons/${coupon._id}/status`, { status: nextStatus });
      clearApiCache('/coupons');
      toast.success(`Coupon "${coupon.code}" ${nextStatus === 'Active' ? 'activated' : 'deactivated'}`);
      await fetchCoupons(true);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update coupon status');
    }
  };

  const handleDeleteCoupon = (coupon) => {
    if (!coupon?._id || deletingCoupon) return;
    setDeleteCouponTarget(coupon);
  };

  const confirmDeleteCoupon = async () => {
    if (!deleteCouponTarget?._id || deletingCoupon) return;
    setDeletingCoupon(true);
    try {
      await api.delete(`/coupons/${deleteCouponTarget._id}`);
      clearApiCache('/coupons');
      toast.success(`Coupon "${deleteCouponTarget.code}" deleted`);
      setDeleteCouponTarget(null);
      await fetchCoupons(true);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete coupon');
    } finally {
      setDeletingCoupon(false);
    }
  };

  const handleOpenHistory = async (coupon) => {
    setHistoryModalOpen(true);
    setHistoryLoading(true);
    setHistoryData(null);
    try {
      const { data } = await api.get(`/coupons/${coupon._id}/usage-history`, { skipCache: true });
      setHistoryData(data);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load usage history');
      setHistoryModalOpen(false);
    } finally {
      setHistoryLoading(false);
    }
  };

  const copyCode = (code) => {
    navigator.clipboard?.writeText(code);
    toast.success(`Copied "${code}"`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, margin: 0, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Ticket size={26} style={{ color: '#6366f1' }} />
            Price-Based Coupon Management
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: '4px 0 0 0' }}>
            Create and manage global cart-subtotal discount coupons available across all customer locations.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={openCreateModal}
            className="btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '8px', height: '42px', padding: '0 18px', borderRadius: '12px', fontSize: '13px' }}
          >
            <Plus size={16} /> Create Coupon
          </button>

          <button
            onClick={() => fetchCoupons(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'var(--glass-bg)',
              color: 'var(--text-main)',
              border: '1px solid var(--glass-border)',
              cursor: 'pointer'
            }}
            title="Refresh Coupons"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px' }}>
        {[
          { label: 'Total Coupons', val: stats.total, icon: Ticket, color: '#6366f1', sub: 'Configured offers' },
          { label: 'Active Coupons', val: stats.active, icon: CheckCircle2, color: '#10b981', sub: 'Live in customer cart' },
          { label: 'Total Redemptions', val: stats.totalRedemptions, icon: Users, color: '#8b5cf6', sub: 'Orders using coupons' },
          { label: 'Total Discount Given', val: formatCurrency(stats.totalDiscountGiven), icon: TrendingUp, color: '#f59e0b', sub: 'Across applied orders' }
        ].map((kpi, idx) => (
          <div key={idx} className="glass-card" style={{ padding: '18px 20px', borderRadius: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {kpi.label}
              </span>
              <div style={{ padding: '7px', borderRadius: '10px', background: `${kpi.color}18`, color: kpi.color }}>
                <kpi.icon size={16} />
              </div>
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)' }}>{kpi.val}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Filter & Search Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '420px' }}>
          <Search size={16} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
          <input
            type="text"
            placeholder="Search by coupon name, code, or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field"
            style={{ paddingLeft: '40px', height: '42px', fontSize: '13px', borderRadius: '12px', width: '100%' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '6px', background: 'var(--glass-bg)', padding: '5px', borderRadius: '12px', border: '1px solid var(--glass-border)', flexWrap: 'wrap' }}>
          {['All', 'Active', 'Inactive', 'Expired'].map(tab => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              style={{
                padding: '7px 14px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: statusFilter === tab ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'transparent',
                color: statusFilter === tab ? '#fff' : 'var(--text-dim)'
              }}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Coupons Table */}
      <div className="glass-card" style={{ borderRadius: '20px', overflow: 'hidden' }}>
        <style>{`
          .coupons-table th,
          .coupons-table td {
            white-space: normal !important;
            word-break: break-word;
          }
        `}</style>
        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-dim)' }}>
            <Loader2 className="animate-spin" size={28} style={{ margin: '0 auto 12px' }} />
            <div>Loading coupons...</div>
          </div>
        ) : filteredCoupons.length === 0 ? (
          <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-dim)' }}>
            <Ticket size={36} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
            <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-main)' }}>No Coupons Found</div>
            <div style={{ fontSize: '12px', marginTop: '4px' }}>Create your first price-based coupon or adjust filters.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="coupons-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'rgba(255, 255, 255, 0.03)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ padding: '14px 14px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '185px' }}>Coupon &amp; Code</th>
                  <th style={{ padding: '14px 14px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '140px' }}>Discount</th>
                  <th style={{ padding: '14px 14px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '115px' }}>Min. Purchase</th>
                  <th style={{ padding: '14px 14px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '175px' }}>Validity</th>
                  <th style={{ padding: '14px 14px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '130px' }}>Usage &amp; Limits</th>
                  <th style={{ padding: '14px 14px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '110px' }}>Status</th>
                  <th style={{ padding: '14px 14px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', textAlign: 'right', minWidth: '180px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCoupons.map(c => {
                  const isExpired = c.expiryDate ? new Date() > new Date(c.expiryDate) : false;
                  const isExhausted = Number(c.usedCount || 0) >= Number(c.usageLimit || 0);
                  return (
                    <tr key={c._id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '14px', verticalAlign: 'top' }}>
                        <div style={{ fontWeight: 800, fontSize: '14px', color: 'var(--text-main)' }}>{c.name}</div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '5px', padding: '3px 9px', borderRadius: '7px', background: 'rgba(99, 102, 241, 0.14)', border: '1px dashed rgba(99, 102, 241, 0.45)', color: '#6366f1', fontFamily: 'monospace', fontWeight: 800, fontSize: '12px' }}>
                          <span>{c.code}</span>
                          <button
                            type="button"
                            onClick={() => copyCode(c.code)}
                            style={{ background: 'none', border: 'none', color: '#6366f1', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                            title="Copy code"
                          >
                            <Copy size={11} />
                          </button>
                        </div>
                        {c.description && (
                          <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '5px', lineHeight: 1.35 }}>
                            {c.description}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '14px', verticalAlign: 'top' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 800, fontSize: '13px', color: '#10b981' }}>
                          {c.discountType === 'percentage' ? <BadgePercent size={14} /> : <Coins size={14} />}
                          <span>
                            {c.discountType === 'percentage' ? `${c.discountValue}% OFF` : `${formatCurrency(c.discountValue)} OFF`}
                          </span>
                        </div>
                        {c.discountType === 'percentage' && c.maxDiscountAmount ? (
                          <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '3px' }}>
                            Max Discount: {formatCurrency(c.maxDiscountAmount)}
                          </div>
                        ) : (
                          <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '3px' }}>
                            {c.discountType === 'percentage' ? 'No max cap' : 'Flat discount'}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '14px', verticalAlign: 'top', fontWeight: 700, fontSize: '13px', color: 'var(--text-main)' }}>
                        {formatCurrency(c.minPurchaseAmount)}
                      </td>

                      <td style={{ padding: '14px', verticalAlign: 'top', fontSize: '11.5px', color: 'var(--text-dim)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-main)', fontWeight: 600 }}>
                          <Calendar size={12} /> Start: {formatISTDateTime(c.startDate)}
                        </div>
                        <div style={{ marginTop: '3px' }}>
                          Expiry: {formatISTDateTime(c.expiryDate)}
                        </div>
                        {isExpired && (
                          <span style={{ display: 'inline-block', marginTop: '4px', padding: '2px 7px', borderRadius: '6px', background: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', fontSize: '10px', fontWeight: 800 }}>
                            EXPIRED
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '14px', verticalAlign: 'top' }}>
                        <div style={{ fontWeight: 800, fontSize: '13px', color: isExhausted ? '#ef4444' : 'var(--text-main)' }}>
                          {c.usedCount || 0} / {c.usageLimit} used
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                          {c.perCustomerUsageLimit} per customer
                        </div>
                        {Number(c.totalDiscountGiven || 0) > 0 && (
                          <div style={{ fontSize: '11px', color: '#f59e0b', fontWeight: 700, marginTop: '2px' }}>
                            Saved: {formatCurrency(c.totalDiscountGiven)}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '14px', verticalAlign: 'top' }}>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(c)}
                          style={{
                            padding: '5px 11px',
                            borderRadius: '8px',
                            fontSize: '11px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            background: c.status === 'Active' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(148, 163, 184, 0.15)',
                            color: c.status === 'Active' ? '#10b981' : '#94a3b8',
                            border: c.status === 'Active' ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(148, 163, 184, 0.35)'
                          }}
                          title="Click to activate / deactivate"
                        >
                          {c.status === 'Active' ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                          {c.status}
                        </button>
                      </td>

                      <td style={{ padding: '14px', verticalAlign: 'top', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenHistory(c)}
                            style={{ padding: '6px 10px', borderRadius: '8px', background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6', border: '1px solid rgba(139, 92, 246, 0.3)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            title="View Usage History"
                          >
                            <History size={13} /> Usage
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            style={{ padding: '6px 10px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.14)', color: '#6366f1', border: '1px solid rgba(99, 102, 241, 0.3)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            title="Edit Coupon"
                          >
                            <Edit3 size={13} /> Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteCoupon(c)}
                            style={{
                              padding: '6px 9px',
                              borderRadius: '8px',
                              background: 'rgba(239, 68, 68, 0.12)',
                              color: '#ef4444',
                              border: '1px solid rgba(239, 68, 68, 0.3)',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center'
                            }}
                            title="Delete Coupon"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Coupon Modal */}
      {modalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', borderRadius: '24px', border: '1px solid var(--glass-border)', background: 'var(--bg-sidebar)' }}>
            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Ticket size={18} style={{ color: '#6366f1' }} />
                  {editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : 'Create Price-Based Coupon'}
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-dim)' }}>
                  Applies across all locations based on total product subtotal.
                </p>
              </div>
              <button onClick={() => setModalOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveCoupon} style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Coupon Name *
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="e.g. Mega Shopping Offer"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Coupon Code *
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="e.g. MEGA20"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase().replace(/\s+/g, '') })}
                    style={{ fontFamily: 'monospace', fontWeight: 800, letterSpacing: '0.5px' }}
                    required
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Discount Type *
                  </label>
                  <select
                    className="input-field"
                    value={formData.discountType}
                    onChange={(e) => setFormData({
                      ...formData,
                      discountType: e.target.value,
                      maxDiscountAmount: e.target.value === 'flat' ? '' : formData.maxDiscountAmount
                    })}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="flat">Flat Amount (₹)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Discount Value ({formData.discountType === 'percentage' ? '%' : '₹'}) *
                  </label>
                  <input
                    type="number"
                    className="input-field"
                    placeholder={formData.discountType === 'percentage' ? 'e.g. 20' : 'e.g. 500'}
                    value={formData.discountValue}
                    onChange={(e) => setFormData({ ...formData, discountValue: e.target.value })}
                    min="0.01"
                    max={formData.discountType === 'percentage' ? '100' : undefined}
                    step="any"
                    required
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Minimum Purchase Amount (₹) *
                  </label>
                  <input
                    type="number"
                    className="input-field"
                    placeholder="e.g. 10000"
                    value={formData.minPurchaseAmount}
                    onChange={(e) => setFormData({ ...formData, minPurchaseAmount: e.target.value })}
                    min="0"
                    step="any"
                    required
                  />
                </div>

                {formData.discountType === 'percentage' && (
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                      Maximum Discount Amount (₹)
                    </label>
                    <input
                      type="number"
                      className="input-field"
                      placeholder="Optional cap e.g. 2000"
                      value={formData.maxDiscountAmount}
                      onChange={(e) => setFormData({ ...formData, maxDiscountAmount: e.target.value })}
                      min="1"
                      step="any"
                    />
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Start Date &amp; Time (IST) *
                  </label>
                  <input
                    type="datetime-local"
                    className="input-field"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    required
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Expiry Date &amp; Time (IST) *
                  </label>
                  <input
                    type="datetime-local"
                    className="input-field"
                    value={formData.expiryDate}
                    onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                    required
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Total Usage Limit *
                  </label>
                  <input
                    type="number"
                    className="input-field"
                    placeholder="e.g. 500"
                    value={formData.usageLimit}
                    onChange={(e) => setFormData({ ...formData, usageLimit: e.target.value })}
                    min="1"
                    step="1"
                    required
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Per Customer Limit *
                  </label>
                  <input
                    type="number"
                    className="input-field"
                    placeholder="e.g. 1"
                    value={formData.perCustomerUsageLimit}
                    onChange={(e) => setFormData({ ...formData, perCustomerUsageLimit: e.target.value })}
                    min="1"
                    step="1"
                    required
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Status *
                  </label>
                  <select
                    className="input-field"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                  Description (Optional)
                </label>
                <textarea
                  className="input-field"
                  rows="2"
                  placeholder="Describe this offer for customers..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>

              {formData.code && formData.discountValue && (
                <div style={{ padding: '12px 14px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)', fontSize: '12px', color: 'var(--text-main)' }}>
                  <strong>Offer Preview:</strong> Use code <strong>{formData.code}</strong> to get{' '}
                  {formData.discountType === 'percentage'
                    ? `${formData.discountValue}% off${formData.maxDiscountAmount ? ` (up to ${formatCurrency(formData.maxDiscountAmount)})` : ''}`
                    : `${formatCurrency(formData.discountValue)} off`}{' '}
                  on cart product subtotal of {formatCurrency(formData.minPurchaseAmount || 0)}+. Delivery charges remain unchanged.
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '8px', borderTop: '1px solid var(--glass-border)' }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={{ padding: '10px 18px', borderRadius: '12px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', fontWeight: 700, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px', borderRadius: '12px' }}
                >
                  {submitting ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                  <span>{editingCoupon ? 'Update Coupon' : 'Publish Coupon'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Usage History Modal */}
      {historyModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '780px', maxHeight: '88vh', overflowY: 'auto', borderRadius: '24px', border: '1px solid var(--glass-border)', background: 'var(--bg-sidebar)' }}>
            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <History size={18} style={{ color: '#8b5cf6' }} />
                  Coupon Usage History {historyData?.coupon?.code ? `— ${historyData.coupon.code}` : ''}
                </h3>
              </div>
              <button onClick={() => setHistoryModalOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '20px 24px' }}>
              {historyLoading ? (
                <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)' }}>
                  <Loader2 size={26} className="animate-spin" style={{ margin: '0 auto 10px' }} />
                  Loading redemption records...
                </div>
              ) : !historyData ? null : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                    {[
                      { label: 'Active Redemptions', val: `${historyData.summary.totalRedemptions} / ${historyData.summary.usageLimit}` },
                      { label: 'Reversed / Cancelled', val: historyData.summary.totalReversed },
                      { label: 'Total Discount', val: formatCurrency(historyData.summary.totalDiscountGiven) },
                      { label: 'Order Revenue', val: formatCurrency(historyData.summary.totalOrderRevenue) }
                    ].map((m, idx) => (
                      <div key={idx} style={{ padding: '12px 14px', borderRadius: '14px', background: 'var(--input-bg)', border: '1px solid var(--glass-border)' }}>
                        <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>{m.label}</div>
                        <div style={{ fontSize: '16px', fontWeight: 800, marginTop: '4px', color: 'var(--text-main)' }}>{m.val}</div>
                      </div>
                    ))}
                  </div>

                  {historyData.usages.length === 0 ? (
                    <div style={{ padding: '36px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '13px', border: '1px dashed var(--glass-border)', borderRadius: '14px' }}>
                      This coupon has not been used on any order yet.
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--glass-border)', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>
                            <th style={{ padding: '10px 8px' }}>Order</th>
                            <th style={{ padding: '10px 8px' }}>Customer</th>
                            <th style={{ padding: '10px 8px' }}>Location</th>
                            <th style={{ padding: '10px 8px' }}>Subtotal</th>
                            <th style={{ padding: '10px 8px' }}>Discount</th>
                            <th style={{ padding: '10px 8px' }}>Final Payable</th>
                            <th style={{ padding: '10px 8px' }}>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {historyData.usages.map(u => (
                            <tr key={u._id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                              <td style={{ padding: '10px 8px', fontWeight: 700 }}>
                                <div>#{u.orderRef || String(u.orderId).slice(-6).toUpperCase()}</div>
                                <div style={{ fontSize: '10.5px', color: 'var(--text-dim)', fontWeight: 500 }}>
                                  {formatISTDateTime(u.usedAt)}
                                </div>
                              </td>
                              <td style={{ padding: '10px 8px' }}>
                                <div style={{ fontWeight: 700 }}>{u.customerName || 'Customer'}</div>
                                <div style={{ fontSize: '10.5px', color: 'var(--text-dim)' }}>{u.customerPhone || u.customerEmail}</div>
                              </td>
                              <td style={{ padding: '10px 8px' }}>{u.locationName || '-'}</td>
                              <td style={{ padding: '10px 8px' }}>{formatCurrency(u.originalProductSubtotal)}</td>
                              <td style={{ padding: '10px 8px', color: '#10b981', fontWeight: 700 }}>-{formatCurrency(u.discountAmount)}</td>
                              <td style={{ padding: '10px 8px', fontWeight: 800 }}>{formatCurrency(u.finalPayableAmount)}</td>
                              <td style={{ padding: '10px 8px' }}>
                                <span style={{
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  fontSize: '10.5px',
                                  fontWeight: 800,
                                  background: u.status === 'Applied' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
                                  color: u.status === 'Applied' ? '#10b981' : '#ef4444'
                                }}>
                                  {u.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Coupon Confirmation Modal */}
      {deleteCouponTarget && (
        <div
          onClick={() => {
            if (!deletingCoupon) setDeleteCouponTarget(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '20px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="dropdown-smooth"
            style={{
              background: 'var(--bg-sidebar, #ffffff)',
              padding: '28px',
              borderRadius: '24px',
              border: '1px solid var(--glass-border)',
              width: '440px',
              maxWidth: '100%',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.28)',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '26px',
                background: 'rgba(239, 68, 68, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
                color: '#ef4444',
              }}
            >
              <Trash2 size={24} />
            </div>
            <h3 style={{ fontSize: '19px', fontWeight: 800, color: 'var(--text-main)', margin: '0 0 8px' }}>
              Confirm Coupon Deletion
            </h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '14px', marginBottom: '24px', lineHeight: 1.55 }}>
              {Number(deleteCouponTarget.usedCount || 0) > 0 ? (
                <>
                  Delete coupon <strong style={{ color: 'var(--text-main)' }}>"{deleteCouponTarget.code}"</strong> ({deleteCouponTarget.name})? It has been used{' '}
                  <strong style={{ color: 'var(--text-main)' }}>{Number(deleteCouponTarget.usedCount)}</strong> time(s). Existing order records will keep their discount snapshot, and this coupon code will be permanently removed.
                </>
              ) : (
                <>
                  Are you sure you want to permanently delete coupon{' '}
                  <strong style={{ color: 'var(--text-main)' }}>"{deleteCouponTarget.code}"</strong> ({deleteCouponTarget.name})? This cannot be undone.
                </>
              )}
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                disabled={deletingCoupon}
                onClick={() => setDeleteCouponTarget(null)}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--input-bg)',
                  color: 'var(--text-main)',
                  fontWeight: 600,
                  cursor: deletingCoupon ? 'not-allowed' : 'pointer',
                  opacity: deletingCoupon ? 0.6 : 1,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingCoupon}
                onClick={confirmDeleteCoupon}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#ef4444',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: deletingCoupon ? 'not-allowed' : 'pointer',
                  opacity: deletingCoupon ? 0.8 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                {deletingCoupon ? <Loader2 size={16} className="animate-spin" /> : null}
                {deletingCoupon ? 'Deleting...' : 'Delete Coupon'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Coupons;
