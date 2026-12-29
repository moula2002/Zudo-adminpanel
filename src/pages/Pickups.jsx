import React, { useState, useEffect, useMemo, useRef } from 'react';
import axios from '../utils/api';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import {
  MapPin,
  Package,
  Truck,
  KeyRound,
  Search,
  RefreshCw,
  Download,
  Printer,
  CheckCircle2,
  Clock,
  Eye,
  X,
  Phone,
  Store,
  Navigation,
  Loader2,
  RotateCcw,
  UserPlus,
  ExternalLink
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';

const STATUS_BADGE = {
  Pending: { bg: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.3)' },
  Confirmed: { bg: 'rgba(59, 130, 246, 0.14)', color: '#3b82f6', border: 'rgba(59, 130, 246, 0.3)' },
  Accepted: { bg: 'rgba(59, 130, 246, 0.14)', color: '#3b82f6', border: 'rgba(59, 130, 246, 0.3)' },
  Packed: { bg: 'rgba(139, 92, 246, 0.16)', color: '#8b5cf6', border: 'rgba(139, 92, 246, 0.3)' },
  Assigned: { bg: 'rgba(99, 102, 241, 0.16)', color: '#6366f1', border: 'rgba(99, 102, 241, 0.3)' },
  'Picked Up': { bg: 'rgba(16, 185, 129, 0.16)', color: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
  Shipped: { bg: 'rgba(14, 165, 233, 0.16)', color: '#0ea5e9', border: 'rgba(14, 165, 233, 0.3)' },
  'Out for Delivery': { bg: 'rgba(249, 115, 22, 0.16)', color: '#f97316', border: 'rgba(249, 115, 22, 0.3)' },
  Delivered: { bg: 'rgba(34, 197, 94, 0.16)', color: '#22c55e', border: 'rgba(34, 197, 94, 0.3)' },
  Cancelled: { bg: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' }
};

const getBadgeStyle = (status) => {
  return STATUS_BADGE[status] || {
    bg: 'rgba(148, 163, 184, 0.14)',
    color: '#94a3b8',
    border: 'rgba(148, 163, 184, 0.3)'
  };
};

const Pickups = () => {
  const { refreshFlag } = useSocket();
  const [pickups, setPickups] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [activeTab, setActiveTab] = useState('All');
  const [segmentFilter, setSegmentFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 768);

  // Modals
  const [selectedPickup, setSelectedPickup] = useState(null);
  const [showDriverModal, setShowDriverModal] = useState(false);
  const [assignTargetOrder, setAssignTargetOrder] = useState(null);
  const [otpInputMap, setOtpInputMap] = useState({});
  const printIframeRef = useRef(null);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    fetchData();
  }, [refreshFlag]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [pickupsRes, driversRes] = await Promise.all([
        axios.get('/orders/admin/pickups', { skipCache: true }),
        axios.get('/drivers', { skipCache: true })
      ]);
      const nextPickups = Array.isArray(pickupsRes.data) ? pickupsRes.data : [];
      setPickups(nextPickups);
      setDrivers(Array.isArray(driversRes.data) ? driversRes.data : []);
      if (selectedPickup) {
        const refreshedSel = nextPickups.find(x => x._id === selectedPickup._id);
        if (refreshedSel) setSelectedPickup(refreshedSel);
      }
    } catch (error) {
      console.error('Error fetching pickups:', error);
      toast.error('Failed to load pickup records');
    } finally {
      setLoading(false);
    }
  };

  // Exclude cancelled unless explicitly searching
  const activePickups = useMemo(() => {
    return pickups.filter(p => p.orderStatus !== 'Cancelled');
  }, [pickups]);

  const stats = useMemo(() => {
    const readyCount = activePickups.filter(p => ['Pending', 'Confirmed', 'Accepted', 'Packed', 'Assigned'].includes(p.orderStatus)).length;
    const pickedUpCount = activePickups.filter(p => p.orderStatus === 'Picked Up').length;
    const transitCount = activePickups.filter(p => ['Shipped', 'Out for Delivery'].includes(p.orderStatus)).length;
    const deliveredCount = activePickups.filter(p => p.orderStatus === 'Delivered').length;
    const returnCount = activePickups.filter(p => p.isReturnPickup).length;

    return {
      total: activePickups.length,
      readyCount,
      pickedUpCount,
      transitCount,
      deliveredCount,
      returnCount
    };
  }, [activePickups]);

  const filteredPickups = useMemo(() => {
    const list = activePickups.filter(p => {
      const seg = p.customerSegment || (p.customer?.role === 'b2b' ? 'B2B' : 'B2C');
      if (segmentFilter !== 'All' && seg !== segmentFilter) return false;

      // Tab filter
      if (activeTab === 'Ready for Pickup') {
        if (!['Pending', 'Confirmed', 'Accepted', 'Packed', 'Assigned'].includes(p.orderStatus)) return false;
      } else if (activeTab === 'Picked Up') {
        if (p.orderStatus !== 'Picked Up') return false;
      } else if (activeTab === 'Out for Delivery') {
        if (!['Shipped', 'Out for Delivery'].includes(p.orderStatus)) return false;
      } else if (activeTab === 'Delivered') {
        if (p.orderStatus !== 'Delivered') return false;
      } else if (activeTab === 'Return Pickups') {
        if (!p.isReturnPickup) return false;
      }

      // Search filter
      if (searchQuery.trim() !== '') {
        const q = searchQuery.trim().toLowerCase();
        const refMatch = (p.orderRef || '').toLowerCase().includes(q) || (p._id || '').toLowerCase().includes(q);
        const otpMatch = (p.pickupCode || '').toLowerCase().includes(q) ||
          (p.pickupPoints || []).some(pt => (pt.pickupCode || '').toLowerCase().includes(q));
        const sellerMatch = (p.pickupPoints || []).some(pt =>
          (pt.sellerName || '').toLowerCase().includes(q) ||
          (pt.sellerPhone || '').toLowerCase().includes(q) ||
          (pt.pickupAddress || '').toLowerCase().includes(q)
        );
        const driverMatch = (p.driverId?.name || '').toLowerCase().includes(q) || (p.driverId?.phone || '').toLowerCase().includes(q);
        const customerMatch = (p.customer?.name || '').toLowerCase().includes(q);

        return refMatch || otpMatch || sellerMatch || driverMatch || customerMatch;
      }

      return true;
    });

    // Prioritize B2B orders first, then newest first
    return [...list].sort((a, b) => {
      const aSeg = (a.customerSegment || (a.customer?.role === 'b2b' ? 'B2B' : 'B2C')) === 'B2B' ? 0 : 1;
      const bSeg = (b.customerSegment || (b.customer?.role === 'b2b' ? 'B2B' : 'B2C')) === 'B2B' ? 0 : 1;
      if (aSeg !== bSeg) return aSeg - bSeg;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }, [activePickups, activeTab, segmentFilter, searchQuery]);

  const handleUpdatePickupStatus = async (orderId, newStatus, sellerId = null) => {
    setActionLoadingId(orderId);
    try {
      await axios.put(`/orders/${orderId}/pickup-status`, {
        status: newStatus,
        ...(sellerId ? { sellerId } : {})
      });
      toast.success(`Pickup marked as ${newStatus}`);
      await fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update pickup status');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleVerifySellerPickupOtp = async (orderId, sellerId) => {
    const key = `${orderId}_${sellerId || 'global'}`;
    const otp = (otpInputMap[key] || '').trim();
    if (!otp) {
      toast.error('Please enter the 6-digit Seller Pickup OTP');
      return;
    }
    setActionLoadingId(orderId);
    try {
      await axios.post(`/orders/${orderId}/verify-pickup-otp`, {
        ...(sellerId ? { sellerId } : {}),
        otp
      });
      toast.success('Seller Pickup OTP verified');
      setOtpInputMap(prev => ({ ...prev, [key]: '' }));
      await fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'OTP verification failed');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleAssignDriver = async (driverId) => {
    if (!assignTargetOrder) return;
    setActionLoadingId(assignTargetOrder._id);
    try {
      if (assignTargetOrder.isReturnPickup) {
        await axios.put(`/orders/${assignTargetOrder._id}/assign-return-driver`, { driverId });
      } else {
        await axios.put(`/orders/${assignTargetOrder._id}/ship`, { driverId, outForDelivery: false });
      }
      toast.success('Driver assigned to pickup');
      setShowDriverModal(false);
      setAssignTargetOrder(null);
      await fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to assign driver');
    } finally {
      setActionLoadingId(null);
    }
  };

  const exportToExcel = () => {
    const rows = filteredPickups.map(p => ({
      'Segment': p.customerSegment || (p.customer?.role === 'b2b' ? 'B2B' : 'B2C'),
      'Order Ref': `#${p.orderRef}`,
      'Order Status': p.orderStatus,
      'Pickup OTP': p.pickupCode || 'N/A',
      'Pickup Point(s)': (p.pickupPoints || []).map(pt => `${pt.sellerName} (${pt.pickupAddress})`).join(' | '),
      'Assigned Driver': p.driverId?.name || 'Unassigned',
      'Driver Phone': p.driverId?.phone || '-',
      'Customer': p.customer?.name || 'Customer',
      'Amount (₹)': p.totalAmount || 0,
      'Date': p.createdAt ? new Date(p.createdAt).toLocaleString() : '-'
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Pickups');
    XLSX.writeFile(wb, 'Zudo_Pickups_Report.xlsx');
    toast.success('Exported pickups report');
  };

  const escapeHtml = (value) => {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  const triggerIframePrint = (html) => {
    const iframe = printIframeRef.current;
    if (!iframe || !iframe.contentWindow) {
      toast.error('Print frame is not ready');
      return;
    }
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (err) {
        console.error('Print trigger failed:', err);
        toast.error('Failed to open print dialog');
      }
    }, 250);
  };

  const handlePrintPickupsList = () => {
    if (filteredPickups.length === 0) {
      toast.error('No pickup records available to print');
      return;
    }

    const totalOrderAmount = filteredPickups.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
    const printedAt = new Date().toLocaleString('en-IN');

    const rowsHtml = filteredPickups.map((p, index) => {
      const seg = p.customerSegment || (p.customer?.role === 'b2b' ? 'B2B' : 'B2C');
      const points = p.pickupPoints || [];
      const pointsHtml = points.length === 0
        ? '<span style="color:#64748b;">No pickup points</span>'
        : points.map((pt) => {
          const itemsSummary = (pt.items || []).map(it =>
            `${escapeHtml(it.name)}${it.variantSize ? ` (${escapeHtml(it.variantSize)})` : ''} x${it.quantity || 1}`
          ).join(', ');
          return `
            <div style="margin-bottom:6px; padding-bottom:5px; border-bottom:1px dashed #e2e8f0;">
              <div style="font-weight:700; color:#0f172a;">
                ${escapeHtml(pt.sellerName || 'Merchant Partner')}
                ${pt.sellerPhone ? `<span style="font-weight:500; color:#475569;"> (${escapeHtml(pt.sellerPhone)})</span>` : ''}
              </div>
              <div style="font-size:10px; color:#475569; margin-top:1px;">${escapeHtml(pt.pickupAddress || 'No address')}</div>
              <div style="font-size:10px; color:#334155; margin-top:2px;"><strong>Items:</strong> ${itemsSummary || '-'}</div>
            </div>
          `;
        }).join('');

      const otpText = points.length > 1
        ? points.map(pt => escapeHtml(pt.pickupCode || p.pickupCode || 'N/A')).join('<br/>')
        : escapeHtml(points[0]?.pickupCode || p.pickupCode || 'N/A');

      const totalItems = points.reduce((sum, pt) => sum + (pt.items || []).reduce((s, it) => s + (it.quantity || 1), 0), 0);
      const activeDriver = p.isReturnPickup && p.returnDriverId ? p.returnDriverId : p.driverId;
      const driverHtml = activeDriver
        ? `<div style="font-weight:700; color:#0f172a;">${escapeHtml(activeDriver.name)}</div>
           <div style="font-size:10px; color:#475569;">${escapeHtml(activeDriver.phone || '')}</div>
           ${(activeDriver.vehicleNo || activeDriver.vehicleDetails) ? `<div style="font-size:10px; color:#4f46e5; font-weight:600;">${escapeHtml(activeDriver.vehicleNo || activeDriver.vehicleDetails)}</div>` : ''}`
        : '<span style="color:#b45309; font-weight:700;">Unassigned</span>';

      return `
        <tr>
          <td style="text-align:center; font-weight:700;">${index + 1}</td>
          <td>
            <div style="font-weight:800; color:#4f46e5; font-size:12px;">#${escapeHtml(p.orderRef)}</div>
            <div style="margin-top:2px;">
              <span class="seg-badge">${escapeHtml(seg)}</span>
              ${p.isReturnPickup ? '<span class="ret-badge">RETURN</span>' : ''}
            </div>
            <div style="font-size:10px; color:#64748b; margin-top:3px;">${p.createdAt ? escapeHtml(new Date(p.createdAt).toLocaleString('en-IN')) : '-'}</div>
          </td>
          <td>${pointsHtml}</td>
          <td style="font-family:monospace; font-weight:800; font-size:12px; color:#6d28d9; text-align:center;">${otpText}</td>
          <td style="text-align:center;">
            <div style="font-weight:700;">${totalItems}</div>
            <div style="font-size:10px; color:#475569;">&#8377;${Number(p.totalAmount || 0).toLocaleString('en-IN')}</div>
          </td>
          <td>${driverHtml}</td>
          <td>
            <div style="font-weight:700; color:#0f172a;">${escapeHtml(p.customer?.name || 'Customer')}</div>
            ${p.customer?.phone ? `<div style="font-size:10px; color:#475569;">${escapeHtml(p.customer.phone)}</div>` : ''}
            ${p.customer?.address ? `<div style="font-size:10px; color:#64748b; margin-top:2px;">${escapeHtml(p.customer.address)}</div>` : ''}
          </td>
          <td style="text-align:center;">
            <span class="status-pill">${escapeHtml(p.orderStatus)}</span>
          </td>
        </tr>
      `;
    }).join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>ZUDO Pickup Dispatch Report</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          * { box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
            color: #0f172a;
            margin: 0;
            padding: 0;
            font-size: 11px;
            line-height: 1.35;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            padding-bottom: 10px;
            border-bottom: 2px solid #0f172a;
            margin-bottom: 10px;
          }
          .brand { font-size: 20px; font-weight: 900; color: #4f46e5; margin: 0; letter-spacing: -0.3px; }
          .subtitle { font-size: 11px; color: #475569; margin: 2px 0 0; }
          .meta { text-align: right; font-size: 10.5px; color: #334155; }
          .summary-strip {
            display: flex;
            gap: 14px;
            flex-wrap: wrap;
            background: #f8fafc;
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            padding: 8px 12px;
            margin-bottom: 12px;
            font-size: 11px;
          }
          table { width: 100%; border-collapse: collapse; }
          th {
            background: #f1f5f9;
            color: #1e293b;
            font-size: 10px;
            font-weight: 800;
            text-transform: uppercase;
            padding: 7px 8px;
            border: 1px solid #cbd5e1;
            text-align: left;
          }
          td {
            border: 1px solid #cbd5e1;
            padding: 7px 8px;
            vertical-align: top;
          }
          tr { page-break-inside: avoid; }
          .seg-badge {
            display: inline-block;
            font-size: 9px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 4px;
            background: #e0e7ff;
            color: #3730a3;
          }
          .ret-badge {
            display: inline-block;
            font-size: 9px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 4px;
            background: #fce7f3;
            color: #be185d;
            margin-left: 3px;
          }
          .status-pill {
            display: inline-block;
            font-size: 10px;
            font-weight: 700;
            padding: 3px 7px;
            border-radius: 4px;
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            white-space: nowrap;
          }
          .footer {
            margin-top: 14px;
            display: flex;
            justify-content: space-between;
            font-size: 10px;
            color: #64748b;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1 class="brand">ZUDO — Pickup Points &amp; Dispatch Printout</h1>
            <p class="subtitle">Seller Pickup Manifest, Pickup OTP Verification &amp; Driver Dispatch Sheet</p>
          </div>
          <div class="meta">
            <div><strong>Printed On:</strong> ${escapeHtml(printedAt)}</div>
            <div><strong>Tab Filter:</strong> ${escapeHtml(activeTab)} | <strong>Segment:</strong> ${escapeHtml(segmentFilter)}</div>
            ${searchQuery.trim() ? `<div><strong>Search:</strong> &quot;${escapeHtml(searchQuery.trim())}&quot;</div>` : ''}
          </div>
        </div>

        <div class="summary-strip">
          <div><strong>Total Pickups:</strong> ${filteredPickups.length}</div>
          <div><strong>Ready for Pickup:</strong> ${stats.readyCount}</div>
          <div><strong>Picked Up:</strong> ${stats.pickedUpCount}</div>
          <div><strong>Out for Delivery:</strong> ${stats.transitCount}</div>
          <div><strong>Delivered:</strong> ${stats.deliveredCount}</div>
          <div><strong>Total Value:</strong> &#8377;${totalOrderAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:32px; text-align:center;">#</th>
              <th style="width:115px;">Order Ref</th>
              <th style="width:270px;">Pickup Point(s) &amp; Items</th>
              <th style="width:90px; text-align:center;">Pickup OTP</th>
              <th style="width:80px; text-align:center;">Qty / Amt</th>
              <th style="width:125px;">Assigned Driver</th>
              <th style="width:180px;">Drop Customer</th>
              <th style="width:95px; text-align:center;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="footer">
          <div>Generated from ZUDO Admin Panel (Pickups &amp; Dispatch)</div>
          <div>Dispatch Supervisor Signature: ________________________</div>
        </div>
      </body>
      </html>
    `;

    triggerIframePrint(html);
  };

  const handlePrintSinglePickup = (pickup) => {
    if (!pickup) return;
    const seg = pickup.customerSegment || (pickup.customer?.role === 'b2b' ? 'B2B' : 'B2C');
    const points = pickup.pickupPoints || [];
    const activeDriver = pickup.isReturnPickup && pickup.returnDriverId ? pickup.returnDriverId : pickup.driverId;

    const pointsHtml = points.length === 0
      ? '<div style="padding:12px; border:1px solid #cbd5e1; border-radius:6px; color:#64748b;">No seller pickup points available.</div>'
      : points.map((pt, idx) => {
        const itemsRows = (pt.items || []).map((it, i) => `
          <tr>
            <td style="text-align:center; width:36px;">${i + 1}</td>
            <td style="font-weight:600;">${escapeHtml(it.name)}</td>
            <td style="text-align:center; width:110px;">${escapeHtml(it.variantSize || '-')}</td>
            <td style="text-align:center; width:64px; font-weight:800;">x${it.quantity || 1}</td>
          </tr>
        `).join('');

        return `
          <div class="point-card">
            <div class="point-head">
              <div>
                <div style="font-size:13px; font-weight:800; color:#0f172a;">Pickup Point ${idx + 1}: ${escapeHtml(pt.sellerName || 'Merchant Partner')}</div>
                ${pt.sellerPhone ? `<div style="font-size:11px; color:#475569; margin-top:2px;">Phone: ${escapeHtml(pt.sellerPhone)}</div>` : ''}
                <div style="font-size:11px; color:#334155; margin-top:3px;">Address: ${escapeHtml(pt.pickupAddress || 'No address')}</div>
              </div>
              <div style="text-align:right;">
                <div class="otp-pill">Seller OTP: ${escapeHtml(pt.pickupCode || pickup.pickupCode || 'N/A')}</div>
                <div style="font-size:11px; font-weight:700; margin-top:4px; color:#334155;">Status: ${escapeHtml(pt.pickupStatus || pickup.orderStatus)}</div>
              </div>
            </div>
            <table>
              <thead>
                <tr>
                  <th style="text-align:center;">#</th>
                  <th>Item Name</th>
                  <th style="text-align:center;">Unit / Size</th>
                  <th style="text-align:center;">Qty</th>
                </tr>
              </thead>
              <tbody>${itemsRows || '<tr><td colspan="4" style="text-align:center; color:#64748b;">No items listed</td></tr>'}</tbody>
            </table>
          </div>
        `;
      }).join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Pickup Slip #${escapeHtml(pickup.orderRef)}</title>
        <style>
          @page { size: A4 portrait; margin: 12mm; }
          * { box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
            color: #0f172a;
            margin: 0;
            padding: 0;
            font-size: 11.5px;
            line-height: 1.4;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .top-bar {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            border-bottom: 2px solid #0f172a;
            padding-bottom: 10px;
            margin-bottom: 12px;
          }
          .brand { font-size: 22px; font-weight: 900; color: #4f46e5; margin: 0; }
          .slip-title {
            background: #0f172a;
            color: #ffffff;
            padding: 5px 10px;
            border-radius: 5px;
            font-size: 11px;
            font-weight: 800;
            display: inline-block;
            letter-spacing: 0.4px;
          }
          .grid-2 {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
            margin-bottom: 12px;
          }
          .box {
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            padding: 9px 11px;
            background: #f8fafc;
          }
          .box-label {
            font-size: 9.5px;
            font-weight: 800;
            color: #64748b;
            text-transform: uppercase;
            margin-bottom: 4px;
          }
          .otp-value {
            font-family: monospace;
            font-size: 18px;
            font-weight: 900;
            color: #4f46e5;
          }
          .point-card {
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            padding: 10px;
            margin-bottom: 12px;
            page-break-inside: avoid;
          }
          .point-head {
            display: flex;
            justify-content: space-between;
            gap: 12px;
            margin-bottom: 8px;
          }
          .otp-pill {
            font-family: monospace;
            font-weight: 800;
            font-size: 12px;
            background: #ede9fe;
            color: #5b21b6;
            padding: 4px 8px;
            border-radius: 5px;
            display: inline-block;
          }
          table { width: 100%; border-collapse: collapse; }
          th {
            background: #f1f5f9;
            font-size: 10px;
            font-weight: 800;
            text-transform: uppercase;
            padding: 5px 7px;
            border: 1px solid #cbd5e1;
            text-align: left;
          }
          td {
            border: 1px solid #cbd5e1;
            padding: 5px 7px;
            font-size: 11px;
          }
          .signatures {
            display: grid;
            grid-template-columns: 1fr 1fr 1fr;
            gap: 16px;
            margin-top: 34px;
          }
          .sig-line {
            border-top: 1px dashed #64748b;
            text-align: center;
            padding-top: 5px;
            font-size: 10px;
            font-weight: 700;
            color: #475569;
          }
        </style>
      </head>
      <body>
        <div class="top-bar">
          <div>
            <h1 class="brand">ZUDO</h1>
            <div style="font-size:11px; color:#475569;">Pickup Points &amp; Dispatch Verification Slip</div>
            ${pickup.locationName ? `<div style="font-size:10.5px; color:#4f46e5; font-weight:700; margin-top:2px;">Branch: ${escapeHtml(pickup.locationName)}</div>` : ''}
          </div>
          <div style="text-align:right;">
            <div class="slip-title">${pickup.isReturnPickup ? 'RETURN PICKUP SLIP' : 'PICKUP DISPATCH SLIP'}</div>
            <div style="font-size:14px; font-weight:900; margin-top:5px;">Order #${escapeHtml(pickup.orderRef)} (${escapeHtml(seg)})</div>
            <div style="font-size:10.5px; color:#475569;">Status: <strong>${escapeHtml(pickup.orderStatus)}</strong></div>
            <div style="font-size:10px; color:#64748b;">Printed: ${escapeHtml(new Date().toLocaleString('en-IN'))}</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="box">
            <div class="box-label">Seller Pickup OTP (Driver &harr; Seller)</div>
            <div class="otp-value">${escapeHtml(pickup.pickupCode || 'N/A')}</div>
          </div>
          <div class="box">
            <div class="box-label">${pickup.isReturnPickup ? 'Return Customer Pickup OTP' : 'Customer Delivery OTP'}</div>
            <div class="otp-value" style="color:#059669;">
              ${escapeHtml(pickup.isReturnPickup
                ? (pickup.returnCustomerOtp || 'Pending Driver')
                : (pickup.deliveryOtp || (pickup.orderStatus === 'Delivered' ? 'Verified' : 'Generated on Dispatch')))}
            </div>
          </div>
        </div>

        ${pointsHtml}

        <div class="grid-2">
          <div class="box">
            <div class="box-label">Assigned Driver</div>
            <div style="font-weight:800; font-size:12px;">${escapeHtml(activeDriver?.name || 'Unassigned')}</div>
            ${activeDriver?.phone ? `<div style="font-size:11px; color:#334155;">Phone: ${escapeHtml(activeDriver.phone)}</div>` : ''}
            ${(activeDriver?.vehicleNo || activeDriver?.vehicleDetails) ? `<div style="font-size:11px; color:#4f46e5; font-weight:700;">Vehicle: ${escapeHtml(activeDriver.vehicleNo || activeDriver.vehicleDetails)}</div>` : ''}
          </div>
          <div class="box">
            <div class="box-label">Drop Destination (Customer)</div>
            <div style="font-weight:800; font-size:12px;">${escapeHtml(pickup.customer?.name || 'Customer')}</div>
            ${pickup.customer?.phone ? `<div style="font-size:11px; color:#334155;">Phone: ${escapeHtml(pickup.customer.phone)}</div>` : ''}
            ${pickup.customer?.address ? `<div style="font-size:11px; color:#475569;">${escapeHtml(pickup.customer.address)}</div>` : ''}
            <div style="font-size:11px; font-weight:800; margin-top:4px;">Order Total: &#8377;${Number(pickup.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${escapeHtml(pickup.paymentMethod || 'COD')})</div>
          </div>
        </div>

        <div class="signatures">
          <div class="sig-line">Seller Handover Signature</div>
          <div class="sig-line">Driver Pickup Signature</div>
          <div class="sig-line">Admin / Dispatch Stamp</div>
        </div>
      </body>
      </html>
    `;

    triggerIframePrint(html);
  };

  const tabs = [
    { id: 'All', label: `All (${stats.total})` },
    { id: 'Ready for Pickup', label: `Ready for Pickup (${stats.readyCount})` },
    { id: 'Picked Up', label: `Picked Up (${stats.pickedUpCount})` },
    { id: 'Out for Delivery', label: `Out for Delivery (${stats.transitCount})` },
    { id: 'Delivered', label: `Delivered (${stats.deliveredCount})` },
    { id: 'Return Pickups', label: `Return Pickups (${stats.returnCount})` }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, margin: 0, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <MapPin size={26} style={{ color: '#6366f1' }} />
            Pickup Points & Dispatch
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: '4px 0 0 0' }}>
            Monitor seller pickup points, verify pickup OTPs, assign drivers, and track pickup completion
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={handlePrintPickupsList}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '0 16px',
              height: '42px',
              borderRadius: '12px',
              background: 'rgba(99, 102, 241, 0.14)',
              color: '#6366f1',
              border: '1px solid rgba(99, 102, 241, 0.3)',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer'
            }}
            title="Print Pickup Dispatch Report"
          >
            <Printer size={16} /> Printout
          </button>

          <button
            onClick={exportToExcel}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '0 16px',
              height: '42px',
              borderRadius: '12px',
              background: 'rgba(16, 185, 129, 0.14)',
              color: '#10b981',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer'
            }}
          >
            <Download size={16} /> Export Excel
          </button>

          <button
            onClick={fetchData}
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
            title="Refresh Pickups"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '14px' }}>
        {[
          { label: 'Ready for Pickup', val: stats.readyCount, icon: Clock, color: '#8b5cf6', sub: 'Packed & awaiting driver' },
          { label: 'Picked Up', val: stats.pickedUpCount, icon: CheckCircle2, color: '#10b981', sub: 'Collected from seller' },
          { label: 'Out for Delivery', val: stats.transitCount, icon: Truck, color: '#f97316', sub: 'In transit to customer' },
          { label: 'Delivered', val: stats.deliveredCount, icon: Package, color: '#22c55e', sub: 'Completed pickups' },
          { label: 'Return Pickups', val: stats.returnCount, icon: RotateCcw, color: '#ec4899', sub: 'Customer return pickups' }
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

      {/* Filter Tabs & Search Bar */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div
          className="custom-scrollbar"
          style={{
            display: 'flex',
            gap: '8px',
            overflowX: 'auto',
            padding: '6px',
            background: 'var(--glass-bg)',
            border: '1px solid var(--glass-border)',
            borderRadius: '14px'
          }}
        >
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '9px 16px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                background: activeTab === tab.id ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'transparent',
                color: activeTab === tab.id ? '#fff' : 'var(--text-dim)',
                boxShadow: activeTab === tab.id ? '0 2px 8px rgba(99, 102, 241, 0.3)' : 'none',
                transition: '0.2s'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <div style={{ position: 'relative', flex: '1 1 320px', maxWidth: '460px' }}>
            <Search size={16} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
            <input
              type="text"
              placeholder="Search by Order Ref, Pickup OTP, Seller Name, Address, or Driver..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input-field"
              style={{ paddingLeft: '40px', height: '42px', fontSize: '13px', borderRadius: '12px', width: '100%' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '6px', background: 'var(--glass-bg)', padding: '4px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
            {[
              { id: 'All', label: 'All Segments (B2B First)' },
              { id: 'B2B', label: 'B2B' },
              { id: 'B2C', label: 'B2C' }
            ].map(seg => (
              <button
                key={seg.id}
                onClick={() => setSegmentFilter(seg.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                  background: segmentFilter === seg.id ? (seg.id === 'B2B' ? '#6366f1' : 'var(--primary)') : 'transparent',
                  color: segmentFilter === seg.id ? '#fff' : 'var(--text-dim)'
                }}
              >
                {seg.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Pickups Table / Cards */}
      <div className="glass-card" style={{ borderRadius: '20px', overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-dim)' }}>
            <Loader2 className="animate-spin" size={28} style={{ margin: '0 auto 12px' }} />
            <div>Loading pickup points...</div>
          </div>
        ) : filteredPickups.length === 0 ? (
          <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-dim)' }}>
            <MapPin size={34} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
            <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-main)' }}>No Pickup Records Found</div>
            <div style={{ fontSize: '12px', marginTop: '4px' }}>Try adjusting your search or filter tab.</div>
          </div>
        ) : isMobile ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px' }}>
            {filteredPickups.map(p => {
              const badge = getBadgeStyle(p.orderStatus);
              const primaryPoint = p.pickupPoints?.[0];
              return (
                <div
                  key={p._id}
                  style={{
                    padding: '16px',
                    borderRadius: '16px',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid var(--glass-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 800, fontSize: '14px', color: 'var(--primary)' }}>#{p.orderRef}</span>
                    <span style={{
                      padding: '4px 10px',
                      borderRadius: '8px',
                      fontSize: '11px',
                      fontWeight: 700,
                      background: badge.bg,
                      color: badge.color,
                      border: `1px solid ${badge.border}`
                    }}>
                      {p.orderStatus}
                    </span>
                  </div>

                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)' }}>
                      {primaryPoint?.sellerName || 'Merchant Partner'}
                      {p.pickupPoints?.length > 1 && ` (+${p.pickupPoints.length - 1} more)`}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>
                      {primaryPoint?.pickupAddress || 'No address'}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                    <div>
                      <span style={{ color: 'var(--text-dim)' }}>Seller Pickup OTP: </span>
                      <strong style={{ fontFamily: 'monospace', color: '#8b5cf6', fontSize: '13px' }}>{p.pickupCode || 'N/A'}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--text-dim)' }}>Driver: </span>
                      <strong>{p.driverId?.name || 'Unassigned'}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', marginTop: '4px', flexWrap: 'wrap' }}>
                    {!p.driverId && (
                      <button
                        onClick={() => { setAssignTargetOrder(p); setShowDriverModal(true); }}
                        style={{ flex: 1, padding: '8px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.15)', color: '#6366f1', border: 'none', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Assign Driver
                      </button>
                    )}
                    {['Pending', 'Confirmed', 'Accepted', 'Packed', 'Assigned'].includes(p.orderStatus) && (
                      <button
                        onClick={() => handleUpdatePickupStatus(p._id, 'Picked Up')}
                        disabled={actionLoadingId === p._id}
                        style={{ flex: 1, padding: '8px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: 'none', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Mark Picked Up
                      </button>
                    )}
                    <button
                      onClick={() => handlePrintSinglePickup(p)}
                      style={{ padding: '8px 12px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.14)', color: '#6366f1', border: '1px solid rgba(99, 102, 241, 0.3)', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <Printer size={13} /> Print
                    </button>
                    <button
                      onClick={() => setSelectedPickup(p)}
                      style={{ padding: '8px 12px', borderRadius: '8px', background: 'var(--glass-bg)', color: 'var(--text-main)', border: '1px solid var(--glass-border)', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                    >
                      Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <style>{`
              .pickups-table th,
              .pickups-table td {
                white-space: normal !important;
                word-break: break-word;
              }
            `}</style>
            <table className="pickups-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'rgba(255, 255, 255, 0.03)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ padding: '14px 12px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '125px' }}>Order Ref</th>
                  <th style={{ padding: '14px 12px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '240px', maxWidth: '320px' }}>Pickup Point (Seller & Address)</th>
                  <th style={{ padding: '14px 12px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '120px' }}>Seller Pickup OTP</th>
                  <th style={{ padding: '14px 12px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '85px' }}>Items</th>
                  <th style={{ padding: '14px 12px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '130px' }}>Assigned Driver</th>
                  <th style={{ padding: '14px 12px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', minWidth: '115px' }}>Status</th>
                  <th style={{ padding: '14px 12px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', textAlign: 'right', minWidth: '175px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPickups.map(p => {
                  const badge = getBadgeStyle(p.orderStatus);
                  const points = p.pickupPoints || [];
                  const totalItemsCount = points.reduce((sum, pt) => sum + pt.items.reduce((s, it) => s + (it.quantity || 1), 0), 0);

                  return (
                    <tr key={p._id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                      <td style={{ padding: '14px 12px', verticalAlign: 'top' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontWeight: 800, fontSize: '14px', color: 'var(--primary)' }}>#{p.orderRef}</span>
                          <span style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '2px 6px',
                            borderRadius: '6px',
                            background: (p.customerSegment || 'B2C') === 'B2B' ? 'rgba(99, 102, 241, 0.18)' : 'rgba(148, 163, 184, 0.14)',
                            color: (p.customerSegment || 'B2C') === 'B2B' ? '#818cf8' : '#94a3b8'
                          }}>
                            {p.customerSegment || 'B2C'}
                          </span>
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '3px' }}>
                          {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : '-'}
                        </div>
                        {p.isReturnPickup && (
                          <span style={{ display: 'inline-block', marginTop: '4px', fontSize: '10px', fontWeight: 700, padding: '2px 6px', borderRadius: '6px', background: 'rgba(236, 72, 153, 0.15)', color: '#ec4899' }}>
                            RETURN PICKUP
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '14px 12px', verticalAlign: 'top', maxWidth: '320px' }}>
                        {points.length === 0 ? (
                          <span style={{ color: 'var(--text-dim)', fontSize: '12px' }}>No pickup points</span>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {points.map((pt, idx) => (
                              <div key={idx} style={{ fontSize: '12px' }}>
                                <div style={{ fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <Store size={13} style={{ color: '#6366f1', flexShrink: 0 }} />
                                  <span>{pt.sellerName}</span>
                                  {pt.sellerPhone && (
                                    <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--text-dim)' }}>({pt.sellerPhone})</span>
                                  )}
                                </div>
                                <div style={{ color: 'var(--text-dim)', fontSize: '11px', marginTop: '3px', lineHeight: '1.45', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                                  {pt.pickupAddress}
                                  {pt.lat != null && pt.lng != null && (
                                    <a
                                      href={`https://www.google.com/maps?q=${pt.lat},${pt.lng}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      style={{ marginLeft: '6px', color: '#3b82f6', display: 'inline-flex', alignItems: 'center', gap: '2px', textDecoration: 'none', fontWeight: 600 }}
                                    >
                                      Map <ExternalLink size={10} />
                                    </a>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '14px 12px', verticalAlign: 'top' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {points.length > 1 ? (
                            points.map((pt, i) => (
                              <span key={i} style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                background: 'rgba(139, 92, 246, 0.14)',
                                color: '#a78bfa',
                                fontFamily: 'monospace',
                                fontWeight: 800,
                                fontSize: '12px',
                                width: 'fit-content'
                              }}>
                                <KeyRound size={11} /> {pt.pickupCode || p.pickupCode || 'N/A'}
                              </span>
                            ))
                          ) : (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '4px 10px',
                              borderRadius: '8px',
                              background: 'rgba(139, 92, 246, 0.15)',
                              color: '#a78bfa',
                              border: '1px solid rgba(139, 92, 246, 0.3)',
                              fontFamily: 'monospace',
                              fontWeight: 800,
                              fontSize: '13px',
                              width: 'fit-content'
                            }}>
                              <KeyRound size={12} /> {points[0]?.pickupCode || p.pickupCode || 'N/A'}
                            </span>
                          )}
                        </div>
                      </td>

                      <td style={{ padding: '14px 12px', verticalAlign: 'top', fontSize: '12px' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap' }}>{totalItemsCount} item(s)</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px', whiteSpace: 'nowrap' }}>
                          ₹{Number(p.totalAmount || 0).toLocaleString('en-IN')}
                        </div>
                      </td>

                      <td style={{ padding: '14px 12px', verticalAlign: 'top' }}>
                        {p.driverId ? (
                          <div style={{ fontSize: '12px' }}>
                            <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{p.driverId.name}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{p.driverId.phone}</div>
                            {(p.driverId.vehicleNo || p.driverId.vehicleDetails) && (
                              <span style={{ fontSize: '10px', color: 'var(--primary)', fontWeight: 700 }}>
                                {p.driverId.vehicleNo || p.driverId.vehicleDetails}
                              </span>
                            )}
                          </div>
                        ) : (
                          <button
                            onClick={() => { setAssignTargetOrder(p); setShowDriverModal(true); }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '5px 10px',
                              borderRadius: '8px',
                              background: 'rgba(99, 102, 241, 0.14)',
                              color: '#6366f1',
                              border: '1px solid rgba(99, 102, 241, 0.3)',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            <UserPlus size={12} /> Assign Driver
                          </button>
                        )}
                      </td>

                      <td style={{ padding: '14px 12px', verticalAlign: 'top' }}>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '11px',
                          fontWeight: 700,
                          background: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`,
                          whiteSpace: 'nowrap',
                          display: 'inline-block'
                        }}>
                          {p.orderStatus}
                        </span>
                      </td>

                      <td style={{ padding: '14px 12px', verticalAlign: 'top', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                          {['Pending', 'Confirmed', 'Accepted', 'Packed', 'Assigned'].includes(p.orderStatus) && (
                            <button
                              onClick={() => handleUpdatePickupStatus(p._id, 'Picked Up')}
                              disabled={actionLoadingId === p._id}
                              style={{
                                padding: '6px 10px',
                                borderRadius: '8px',
                                background: 'rgba(16, 185, 129, 0.15)',
                                color: '#10b981',
                                border: '1px solid rgba(16, 185, 129, 0.3)',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap'
                              }}
                              title="Mark as Picked Up"
                            >
                              {actionLoadingId === p._id ? 'Updating...' : 'Mark Picked Up'}
                            </button>
                          )}

                          <button
                            onClick={() => handlePrintSinglePickup(p)}
                            style={{
                              padding: '6px 10px',
                              borderRadius: '8px',
                              background: 'rgba(99, 102, 241, 0.14)',
                              color: '#6366f1',
                              border: '1px solid rgba(99, 102, 241, 0.3)',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                            title="Print Pickup Slip"
                          >
                            <Printer size={13} /> Print
                          </button>

                          <button
                            onClick={() => setSelectedPickup(p)}
                            style={{
                              padding: '6px 10px',
                              borderRadius: '8px',
                              background: 'var(--glass-bg)',
                              color: 'var(--text-main)',
                              border: '1px solid var(--glass-border)',
                              fontSize: '11px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                            title="View Pickup Details"
                          >
                            <Eye size={13} /> Details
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

      {/* Pickup Details Modal */}
      {selectedPickup && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '20px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '680px', maxHeight: '88vh', overflowY: 'auto', borderRadius: '24px', padding: '24px', border: '1px solid var(--glass-border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '14px', borderBottom: '1px solid var(--glass-border)' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Pickup Details #{selectedPickup.orderRef}</h3>
                <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>
                  Order Status: <strong style={{ color: getBadgeStyle(selectedPickup.orderStatus).color }}>{selectedPickup.orderStatus}</strong>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  onClick={() => handlePrintSinglePickup(selectedPickup)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 12px',
                    borderRadius: '10px',
                    background: 'rgba(99, 102, 241, 0.14)',
                    color: '#6366f1',
                    border: '1px solid rgba(99, 102, 241, 0.3)',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <Printer size={14} /> Printout
                </button>
                <button onClick={() => setSelectedPickup(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
                  <X size={22} />
                </button>
              </div>
            </div>

            {/* OTP Types Breakdown */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', marginTop: '16px' }}>
              <div style={{ padding: '12px 14px', borderRadius: '14px', background: 'rgba(139, 92, 246, 0.1)', border: '1px solid rgba(139, 92, 246, 0.25)' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#a78bfa', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Seller Pickup OTP (Driver ↔ Seller)
                </div>
                <div style={{ fontSize: '18px', fontWeight: 900, fontFamily: 'monospace', color: 'var(--text-main)', marginTop: '4px' }}>
                  {selectedPickup.pickupCode || 'N/A'}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                  Driver verifies with seller at pickup point
                </div>
              </div>

              <div style={{ padding: '12px 14px', borderRadius: '14px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.22)' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Customer Delivery OTP (Driver ↔ Customer)
                </div>
                <div style={{ fontSize: '18px', fontWeight: 900, fontFamily: 'monospace', color: 'var(--text-main)', marginTop: '4px' }}>
                  {selectedPickup.deliveryOtp || (selectedPickup.orderStatus === 'Delivered' ? 'Verified' : 'Generated on Dispatch')}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                  Driver verifies with customer at drop-off
                </div>
              </div>

              {selectedPickup.isReturnPickup && (
                <>
                  <div style={{ padding: '12px 14px', borderRadius: '14px', background: 'rgba(236, 72, 153, 0.08)', border: '1px solid rgba(236, 72, 153, 0.22)' }}>
                    <div style={{ fontSize: '10px', fontWeight: 800, color: '#ec4899', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Return Customer Pickup OTP
                    </div>
                    <div style={{ fontSize: '18px', fontWeight: 900, fontFamily: 'monospace', color: 'var(--text-main)', marginTop: '4px' }}>
                      {selectedPickup.returnCustomerOtp || (['Out for Return', 'Returned', 'Partially Returned'].includes(selectedPickup.orderStatus) ? 'Verified' : 'Pending Driver')}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                      Return driver verifies with customer
                    </div>
                  </div>
                  {Array.isArray(selectedPickup.sellerReturnPickups) && selectedPickup.sellerReturnPickups.length > 0 && (
                    <div style={{ padding: '12px 14px', borderRadius: '14px', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.22)' }}>
                      <div style={{ fontSize: '10px', fontWeight: 800, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Seller Return Handover Status
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                        {selectedPickup.sellerReturnPickups.filter(sp => sp.status === 'Returned to Seller').length} / {selectedPickup.sellerReturnPickups.length} Handed Over to Seller
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                        {selectedPickup.sellerReturnPickups.every(sp => sp.status === 'Returned to Seller')
                          ? 'All returned items handed over to seller'
                          : ['Out for Return', 'Returned', 'Partially Returned'].includes(selectedPickup.orderStatus)
                            ? 'Pending seller handover OTP verification'
                            : 'Waiting for customer return pickup'}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '16px' }}>
              {/* Pickup Points List */}
              {(selectedPickup.pickupPoints || []).map((pt, idx) => (
                <div key={idx} style={{ padding: '16px', borderRadius: '16px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Store size={15} style={{ color: '#6366f1' }} /> {pt.sellerName}
                      </div>
                      {pt.sellerPhone && (
                        <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Phone size={12} /> {pt.sellerPhone}
                        </div>
                      )}
                      <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '4px' }}>
                        {pt.pickupAddress}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '12px', padding: '4px 10px', borderRadius: '8px', background: 'rgba(139, 92, 246, 0.16)', color: '#a78bfa' }}>
                        Seller Pickup OTP: {pt.pickupCode || (['Picked Up', 'Shipped', 'Out for Delivery', 'Delivered'].includes(pt.pickupStatus) ? 'Verified' : selectedPickup.pickupCode || 'N/A')}
                      </span>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: getBadgeStyle(pt.pickupStatus).color }}>
                        Status: {pt.pickupStatus}
                      </span>
                    </div>
                  </div>

                  {/* Items at this Pickup Point */}
                  <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '6px', textTransform: 'uppercase' }}>Items to Pick Up</div>
                    {pt.items.map((it, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '3px 0' }}>
                        <span>{it.name} {it.variantSize ? `(${it.variantSize})` : ''}</span>
                        <strong>x{it.quantity}</strong>
                      </div>
                    ))}
                  </div>

                  {pt.sellerId && ['Pending', 'Confirmed', 'Accepted', 'Packed', 'Assigned'].includes(pt.pickupStatus) && (
                    <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        maxLength={6}
                        placeholder="6-digit OTP"
                        value={otpInputMap[`${selectedPickup._id}_${pt.sellerId}`] || ''}
                        onChange={(e) => setOtpInputMap(prev => ({ ...prev, [`${selectedPickup._id}_${pt.sellerId}`]: e.target.value }))}
                        className="input-field"
                        style={{ width: '120px', height: '32px', fontSize: '12px', fontFamily: 'monospace', padding: '0 10px' }}
                      />
                      <button
                        onClick={() => handleVerifySellerPickupOtp(selectedPickup._id, pt.sellerId)}
                        disabled={actionLoadingId === selectedPickup._id}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '8px',
                          background: 'rgba(139, 92, 246, 0.16)',
                          color: '#a78bfa',
                          border: '1px solid rgba(139, 92, 246, 0.35)',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Verify Pickup OTP
                      </button>
                      <button
                        onClick={() => handleUpdatePickupStatus(selectedPickup._id, 'Picked Up', pt.sellerId)}
                        disabled={actionLoadingId === selectedPickup._id}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '8px',
                          background: 'rgba(16, 185, 129, 0.16)',
                          color: '#10b981',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Mark Picked Up
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {/* Customer & Driver Info */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div style={{ padding: '14px', borderRadius: '14px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Assigned Driver</div>
                  <div style={{ fontSize: '13px', fontWeight: 700, marginTop: '4px' }}>
                    {selectedPickup.driverId?.name || 'Unassigned'}
                  </div>
                  {selectedPickup.driverId?.phone && (
                    <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{selectedPickup.driverId.phone}</div>
                  )}
                  <button
                    onClick={() => { setAssignTargetOrder(selectedPickup); setShowDriverModal(true); }}
                    style={{
                      marginTop: '8px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      background: 'rgba(99, 102, 241, 0.14)',
                      color: '#6366f1',
                      border: 'none',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {selectedPickup.driverId ? 'Reassign Driver' : 'Assign Driver'}
                  </button>
                </div>

                <div style={{ padding: '14px', borderRadius: '14px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Drop Destination (Customer)</div>
                  <div style={{ fontSize: '13px', fontWeight: 700, marginTop: '4px' }}>{selectedPickup.customer?.name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{selectedPickup.customer?.phone}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>{selectedPickup.customer?.address}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Assign Driver Modal */}
      {showDriverModal && assignTargetOrder && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '20px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '420px', borderRadius: '24px', overflow: 'hidden', border: '1px solid var(--glass-border)' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Assign Pickup Driver</h3>
              <button onClick={() => { setShowDriverModal(false); setAssignTargetOrder(null); }} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <div style={{ padding: '18px', maxHeight: '380px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {drivers.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-dim)', fontSize: '13px' }}>No drivers available</div>
              ) : [...drivers].sort((a, b) => {
                const isOrderB2B = (assignTargetOrder.customerSegment || 'B2C') === 'B2B';
                if (isOrderB2B) {
                  const aB2B = String(a.type || '').toLowerCase() === 'b2b' ? 0 : 1;
                  const bB2B = String(b.type || '').toLowerCase() === 'b2b' ? 0 : 1;
                  if (aB2B !== bB2B) return aB2B - bB2B;
                }
                return 0;
              }).map(driver => (
                <button
                  key={driver._id}
                  onClick={() => handleAssignDriver(driver._id)}
                  disabled={actionLoadingId === assignTargetOrder._id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: '14px',
                    background: 'var(--card-bg)',
                    border: '1px solid var(--glass-border)',
                    color: 'var(--text-main)',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>
                    {driver.name?.[0] || 'D'}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>{driver.name}</span>
                      {driver.cashManagement ? (
                        <span style={{ fontSize: '10px', color: '#22c55e', background: 'rgba(34, 197, 94, 0.12)', padding: '2px 6px', borderRadius: '4px' }}>✓ Cash Mgmt</span>
                      ) : (
                        <span style={{ fontSize: '10px', color: '#94a3b8', background: 'rgba(148, 163, 184, 0.1)', padding: '2px 6px', borderRadius: '4px' }}>No Cash Mgmt</span>
                      )}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>
                      {driver.phone} {(driver.vehicleNo || driver.vehicleDetails) ? `• ${driver.vehicleNo || driver.vehicleDetails}` : ''}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <iframe ref={printIframeRef} style={{ display: 'none' }} title="Pickup Print Frame" />
    </div>
  );
};

export default Pickups;

