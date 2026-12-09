import toast from 'react-hot-toast';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import axios from '../utils/api';
import {
  Plus,
  Search,
  Filter,
  CreditCard,
  User,
  Phone,
  Mail,
  Building2,
  ChevronRight,
  X,
  ArrowUpRight,
  ArrowDownLeft,
  IndianRupee,
  Clock,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  Wallet,
  Smartphone,
  CheckCircle,
  AlertCircle,
  AlertTriangle,
  FileText,
  Download,
  Edit3,
  Trash2,
  Eye,
  RefreshCcw,
  LayoutGrid,
  Table,
  Copy,
  Check,
  MapPin
} from 'lucide-react';
import * as XLSX from 'xlsx';

const getTaskStatus = ({ collectionStatus, paymentStatus, pendingAmount, onlineVerificationPending }) => {
  if (onlineVerificationPending) return 'Pending';
  if (collectionStatus === 'Failed' || collectionStatus === 'Cancelled') return collectionStatus;
  if (Number(pendingAmount) > 0 || collectionStatus === 'Partial') return 'Pending';
  return collectionStatus || (['Paid', 'Completed'].includes(paymentStatus) ? 'Completed' : 'Pending');
};

const getTaskStatusLabel = (task, status) => {
  if (task.onlineVerificationPending) return 'Online payment pending';
  if (status === 'Pending' && task.assignedRole === 'Cash Collector') return 'Pending CC';
  if (status !== 'Completed') return status;

  const method = task.paymentMethod?.trim().toLowerCase();
  if (['cash', 'cod', 'cash at delivery'].includes(method)) return 'Paid Cash';
  if (task.onlineTransactionId || task.onlinePaymentStatus === 'Verified' ||
      ['online', 'upi', 'upi at delivery', 'razorpay', 'phonepe', 'cashfree', 'bank transfer'].includes(method)) {
    return 'Paid online';
  }
  return 'Paid';
};

const canVerifyOnlinePayment = (task) =>
  task?.onlineVerificationPending === true &&
  task.paymentStatus === 'Pending' &&
  task.onlinePaymentStatus === 'Pending' &&
  Boolean(task.onlineTransactionId?.trim()) &&
  !['Cancelled', 'Returned', 'Rejected', 'Rejected by Seller'].includes(task.orderStatus);

const Cash = () => {
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [locations, setLocations] = useState([]);
  const [editId, setEditId] = useState(null);
  const [deleteModalData, setDeleteModalData] = useState({ show: false, id: null });
  const [viewingTransaction, setViewingTransaction] = useState(null);
  const [copiedTxId, setCopiedTxId] = useState(null);

  // Search, Filter & View States
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [locationFilter, setLocationFilter] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [viewMode, setViewMode] = useState(() => (typeof window !== 'undefined' && window.innerWidth <= 768 ? 'cards' : 'table'));
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 768);

  const [formData, setFormData] = useState({
    type: 'B2B',
    name: '',
    phone: '',
    email: '',
    password: '',
    otp: '',
    orderId: '',
    collectorKey: '',
    description: '',
    paymentMethod: 'Cash',
    locationId: ''
  });

  const [reconciliation, setReconciliation] = useState({
    summary: {
      totalExpectedCash: 0,
      totalCashCollected: 0,
      totalPendingCash: 0,
      collectionProgress: 0,
      totalAssignedTasks: 0,
      completedCount: 0,
      failedCancelledCount: 0
    },
    collectorSummaries: [],
    tasks: [],
    eligibleOrders: [],
    collectors: []
  });
  const [taskFilter, setTaskFilter] = useState('All');
  const [selectedDriverFilter, setSelectedDriverFilter] = useState('All');
  const [taskSegmentFilter, setTaskSegmentFilter] = useState('All');
  const [taskSearch, setTaskSearch] = useState('');
  const [activeSection, setActiveSection] = useState('all'); // 'all' | 'reconciliation' | 'history'
  const [historyModalTask, setHistoryModalTask] = useState(null);
  const [verifyingOrderId, setVerifyingOrderId] = useState(null);
  const verificationInFlight = useRef(false);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    fetchTransactions();
    fetchLocations();
    fetchReconciliation();
  }, []);

  const fetchReconciliation = async () => {
    try {
      const { data } = await axios.get('/cashcollectors/reconciliation', { skipCache: true });
      if (data && data.summary) {
        setReconciliation(data);
        return data;
      }
    } catch (error) {
      console.error('Error fetching cash reconciliation:', error);
    }
    return null;
  };

  const handleVerifyOnlinePayment = async (task) => {
    if (verificationInFlight.current || !canVerifyOnlinePayment(task)) return;

    verificationInFlight.current = true;
    setVerifyingOrderId(task._id);
    try {
      const current = await fetchReconciliation();
      if (!current) {
        toast.error('Could not refresh the payment. Try again.');
        return;
      }

      const latest = current.tasks?.find((order) => order._id === task._id);
      if (!canVerifyOnlinePayment(latest)) {
        toast.error('This payment is no longer pending verification.');
        return;
      }
      if (latest.onlineTransactionId !== task.onlineTransactionId ||
          latest.expectedAmount !== task.expectedAmount) {
        toast.error('Payment details changed. Review the updated transaction before verifying.');
        return;
      }

      const amount = Number(latest.expectedAmount).toLocaleString('en-IN', {
        style: 'currency',
        currency: 'INR'
      });
      if (!window.confirm(
        'Mark order #' + latest.orderRef + ' as paid online?\n\n' +
        'Confirm that transaction ' + latest.onlineTransactionId + ' for ' + amount +
        ' matches your bank or payment provider record.'
      )) return;

      await axios.put('/payments/online-orders/' + latest._id + '/status', {
        action: 'VERIFY_PAYMENT'
      });

      const updated = await fetchReconciliation();
      toast.success(updated ? 'Online payment verified.' : 'Payment verified. Refresh to update the list.');
    } catch (error) {
      await fetchReconciliation();
      toast.error(error.response?.data?.message || 'Could not confirm the payment. Check the latest status.');
    } finally {
      verificationInFlight.current = false;
      setVerifyingOrderId(null);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        fetchTransactions(),
        fetchLocations(),
        fetchReconciliation()
      ]);
      toast.success('Cash collection records updated');
    } catch (e) {
      toast.error('Failed to refresh data');
    } finally {
      setRefreshing(false);
    }
  };

  const fetchLocations = async () => {
    try {
      const { data } = await axios.get('locations/active');
      setLocations(Array.isArray(data) ? data : []);
    } catch (error) {
      console.warn('Error fetching active locations:', error);
    }
  };

  const fetchTransactions = async () => {
    try {
      const { data } = await axios.get('cash');
      setTransactions(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching transactions:', error);
    }
  };

  // Safe Date Formatter
  const formatDateTime = (dateVal) => {
    if (!dateVal) return { date: '—', time: '—', full: '—' };
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return { date: '—', time: '—', full: '—' };
    return {
      date: d.toLocaleDateString(),
      time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      full: d.toLocaleString()
    };
  };

  // Status Badge Helper
  const getStatusBadge = (status) => {
    const s = (status || 'Settled').toLowerCase();
    if (s === 'settled' || s === 'completed' || s === 'verified' || s === 'active') {
      return {
        bg: 'rgba(34, 197, 94, 0.12)',
        color: '#22c55e',
        label: status === 'active' ? 'Settled' : (status || 'Settled')
      };
    }
    if (s === 'pending') {
      return {
        bg: 'rgba(245, 158, 11, 0.12)',
        color: '#f59e0b',
        label: 'Pending'
      };
    }
    return {
      bg: 'rgba(148, 163, 184, 0.12)',
      color: '#94a3b8',
      label: status || 'Recorded'
    };
  };

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedTxId(id);
    toast.success(`Copied ${text}`);
    setTimeout(() => setCopiedTxId(null), 2000);
  };

  const handleEditClick = (t) => {
    setEditId(t._id || t.id);
    setFormData({
      type: t.type === 'B2C (Driver)' || t.type === 'B2C Driver' ? 'B2C (Driver)' : t.type,
      name: t.name,
      phone: t.phone || '',
      email: t.email || '',
      password: '',
      otp: t.otp || '',
      amount: t.amount,
      description: t.description || '',
      paymentMethod: t.paymentMethod || 'Cash',
      status: t.status || 'Settled',
      locationId: t.locationId || t.location?._id || ''
    });
    setShowForm(true);
  };

  const confirmDelete = async () => {
    try {
      await axios.delete(`cash/${deleteModalData.id}`);
      setTransactions(transactions.filter(t => (t._id || t.id) !== deleteModalData.id));
      if (viewingTransaction && (viewingTransaction._id || viewingTransaction.id) === deleteModalData.id) {
        setViewingTransaction(null);
      }
      setDeleteModalData({ show: false, id: null });
      toast.success('Transaction removed successfully');
    } catch (error) {
      toast.error('Failed to delete transaction');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (!editId && formData.orderId && formData.collectorKey) {
        if (!eligibleOrders.some(order => order._id === formData.orderId)) {
          toast.error('This order is no longer eligible for collection assignment.');
          return;
        }
        const [collectorType, collectorId] = String(formData.collectorKey).split(':');
        await axios.post('cashcollectors/assign', {
          orderId: formData.orderId,
          collectorId,
          collectorType: collectorType || 'cash_collector',
          notes: formData.description || ''
        });
        toast.success('Cash collection assigned (expected amount synced from order)');
        setShowForm(false);
        await Promise.all([fetchReconciliation(), fetchTransactions()]);
      } else {
        const sanitizedPayload = {
          type: formData.type || 'B2B',
          name: formData.name,
          phone: formData.phone || '9999999999',
          description: formData.description || '',
          paymentMethod: formData.paymentMethod || 'Cash'
        };
        if (formData.orderId) sanitizedPayload.orderId = formData.orderId;
        if (formData.email) sanitizedPayload.email = formData.email;
        if (formData.password) sanitizedPayload.password = formData.password;

        if (editId) {
          const { data: updatedTx } = await axios.put(`cash/${editId}`, sanitizedPayload);
          setTransactions(transactions.map(t => (t._id || t.id) === editId ? updatedTx : t));
          setShowForm(false);
          setEditId(null);
          toast.success('Collection record updated');
        } else {
          const { data: transaction } = await axios.post('cash', sanitizedPayload);
          setTransactions([transaction, ...transactions]);
          setShowForm(false);
          toast.success('Cash collector record created (pending collection confirmation)');
        }
      }
      setFormData({
        type: 'B2B',
        name: '',
        phone: '',
        email: '',
        password: '',
        otp: '',
        orderId: '',
        collectorKey: '',
        description: '',
        paymentMethod: 'Cash',
        status: 'Pending',
        locationId: ''
      });
    } catch (error) {
      toast.error(error.response?.data?.message || (editId ? 'Failed to update record' : 'Failed to create collection assignment'));
    } finally {
      setLoading(false);
    }
  };

  // Filtered & Sorted Transactions (Cash Collector & manual receipts only; exclude Delivery Driver & Sales records)
  const filteredTransactions = useMemo(() => {
    let result = transactions.filter(t => !(
      t.type === 'B2C (Driver)' ||
      t.type === 'B2C Driver' ||
      Boolean(t.driverId) ||
      Boolean(t.salesAssociateId) ||
      Boolean(t.placedBySalesAssociate) ||
      String(t.source || t.module || '').toLowerCase() === 'sales'
    ));

    if (filterType !== 'All') {
      if (filterType === 'B2C') {
        result = result.filter(t => t.type === 'B2C');
      } else if (filterType === 'B2B') {
        result = result.filter(t => t.type === 'B2B');
      } else {
        result = result.filter(t => (t.type || '').toLowerCase() === filterType.toLowerCase());
      }
    }

    if (statusFilter !== 'All') {
      result = result.filter(t => {
        const s = (t.status || 'Settled').toLowerCase();
        if (statusFilter === 'Settled') {
          return s === 'settled' || s === 'completed' || s === 'verified' || s === 'active';
        }
        return s === statusFilter.toLowerCase();
      });
    }

    if (locationFilter !== 'All') {
      result = result.filter(t => {
        const loc = (t.locationName || t.location?.city || t.locationId || '').toString().toLowerCase();
        return loc.includes(locationFilter.toLowerCase());
      });
    }

    if (paymentMethodFilter !== 'All') {
      result = result.filter(t => (t.paymentMethod || 'Cash').toLowerCase() === paymentMethodFilter.toLowerCase());
    }

    if (dateFrom) {
      const fromTs = new Date(`${dateFrom}T00:00:00`).getTime();
      result = result.filter(t => {
        const ts = new Date(t.date || t.createdAt || 0).getTime();
        return !Number.isNaN(ts) && ts >= fromTs;
      });
    }

    if (dateTo) {
      const toTs = new Date(`${dateTo}T23:59:59.999`).getTime();
      result = result.filter(t => {
        const ts = new Date(t.date || t.createdAt || 0).getTime();
        return !Number.isNaN(ts) && ts <= toTs;
      });
    }

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      result = result.filter(t => {
        const name = (t.name || '').toLowerCase();
        const driverName = (t.driverId?.name || '').toLowerCase();
        const phone = (t.phone || t.driverId?.phone || '').toLowerCase();
        const email = (t.email || '').toLowerCase();
        const desc = (t.description || '').toLowerCase();
        const type = (t.type || '').toLowerCase();
        const status = (t.status || '').toLowerCase();
        const method = (t.paymentMethod || '').toLowerCase();
        const location = (t.locationName || t.location?.city || '').toLowerCase();
        const otp = String(t.otp || '');
        const amount = String(t.amount || '');
        const id = String(t._id || t.id || '').toLowerCase();
        return name.includes(term) || driverName.includes(term) || phone.includes(term) || email.includes(term) || desc.includes(term) || type.includes(term) || status.includes(term) || method.includes(term) || location.includes(term) || otp.includes(term) || amount.includes(term) || id.includes(term);
      });
    }

    result.sort((a, b) => {
      const dateA = new Date(a.date || a.createdAt || 0).getTime();
      const dateB = new Date(b.date || b.createdAt || 0).getTime();
      if (sortBy === 'oldest') {
        return dateA - dateB;
      } else if (sortBy === 'highest') {
        return Number(b.amount || 0) - Number(a.amount || 0);
      } else if (sortBy === 'lowest') {
        return Number(a.amount || 0) - Number(b.amount || 0);
      }
      // 'newest' default
      return dateB - dateA;
    });

    return result;
  }, [transactions, filterType, statusFilter, paymentMethodFilter, dateFrom, dateTo, locationFilter, searchTerm, sortBy]);

  const collectorSummaries = (reconciliation.collectorSummaries || []).filter(cs => cs.role !== 'Driver' || cs.assignedTasks > 0);
  const eligibleOrders = (reconciliation.eligibleOrders || []).filter(order => !order.onlineVerificationPending);
  const pendingTasks = useMemo(
    () => (reconciliation.tasks || []).filter(task => getTaskStatus(task) === 'Pending'),
    [reconciliation.tasks]
  );

  const filteredReconciliationTasks = useMemo(() => {
    const query = taskSearch.trim().toLowerCase();
    return (reconciliation.tasks || [])
      .filter(t => {
        if (selectedDriverFilter !== 'All' && String(t.assignedCollectorId) !== selectedDriverFilter) return false;
        if (taskSegmentFilter !== 'All' && (t.customerSegment || '').toUpperCase() !== taskSegmentFilter) return false;
        const status = getTaskStatus(t);
        if (taskFilter === 'Failed / Cancelled') {
          if (status !== 'Failed' && status !== 'Cancelled') return false;
        } else if (taskFilter !== 'All' && status !== taskFilter) {
          return false;
        }
        if (query) {
          const orderRef = String(t.orderRef || '').toLowerCase();
          const customerName = String(t.customerName || '').toLowerCase();
          const customerPhone = String(t.customerPhone || '').toLowerCase();
          const collectorName = String(t.assignedCollectorName || '').toLowerCase();
          if (!orderRef.includes(query) && !customerName.includes(query) && !customerPhone.includes(query) && !collectorName.includes(query)) {
            return false;
          }
        }
        return true;
      });
  }, [reconciliation.tasks, selectedDriverFilter, taskSegmentFilter, taskFilter, taskSearch]);

  const exportTransactions = () => {
    if (filteredTransactions.length === 0) {
      toast.error('No transactions available to export');
      return;
    }
    const exportData = filteredTransactions.map((t, index) => {
      const dt = formatDateTime(t.date || t.createdAt);
      return {
        'SL No': index + 1,
        'Transaction ID': t._id || t.id,
        'Client / Payee': t.name,
        'Phone Number': t.phone || '—',
        'Email': t.email || '—',
        'Flow Type': t.type,
        'Date & Time': dt.full,
        'Verification': t.type === 'B2B' ? 'Password Verified' : (t.otp ? `OTP: ${t.otp}` : (t.verification || 'Verified')),
        'Settlement Status': t.status || 'Settled',
        'Amount (₹)': Number(t.amount || 0),
        'Payment Method': t.paymentMethod || 'Cash',
        'Description / Notes': t.description || '—'
      };
    });
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Cash_Logs");
    XLSX.writeFile(wb, `Zudo_Cash_Collection_Logs_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success('Cash collection logs exported');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? '20px' : '32px', width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
      {/* Header Section */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', flexDirection: isMobile ? 'column' : 'row', gap: '16px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h1 style={{ fontSize: isMobile ? '22px' : '28px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>Cash Collection Logs</h1>
            <span style={{ fontSize: '11px', fontWeight: 800, padding: '3px 10px', borderRadius: '12px', background: 'rgba(34, 197, 94, 0.12)', color: '#22c55e' }}>
              Financial Audit
            </span>
          </div>
          <p style={{ fontSize: isMobile ? '12px' : '14px', color: 'var(--text-dim)', marginTop: '4px' }}>Assign, verify, and monitor B2B and B2C cash collections by Cash Collectors</p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', width: isMobile ? '100%' : 'auto' }}>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="btn-primary"
            style={{
              background: 'var(--glass-bg)',
              color: 'var(--text-main)',
              border: '1px solid var(--glass-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '14px',
              fontSize: '13px',
              flex: isMobile ? '1 1 calc(50% - 5px)' : 'none'
            }}
            title="Refresh All Records"
          >
            <RefreshCcw size={16} className={refreshing ? 'animate-spin' : ''} style={{ color: 'var(--primary)' }} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={exportTransactions}
            className="btn-primary"
            style={{
              background: 'var(--glass-bg)',
              color: 'var(--text-main)',
              border: '1px solid var(--glass-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '10px 18px',
              borderRadius: '14px',
              fontSize: '13px',
              flex: isMobile ? '1 1 calc(50% - 5px)' : 'none'
            }}
            title="Export to Excel Spreadsheet"
          >
            <Download size={16} /> <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditId(null);
              setFormData({ type: 'B2B', name: '', phone: '', email: '', password: '', otp: '', orderId: '', collectorKey: '', description: '', paymentMethod: 'Cash', status: 'Pending', locationId: '' });
              setShowForm(true);
            }}
            style={{
              padding: '10px 20px',
              borderRadius: '14px',
              border: 'none',
              background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '13px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              cursor: 'pointer',
              boxShadow: '0 8px 18px -6px rgba(99, 102, 241, 0.5)',
              transition: '0.2s',
              flex: isMobile ? '1 1 100%' : 'none'
            }}
          >
            <Plus size={18} />
            <span>Assign / Log Collection</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards - Cash Collector & Receipts */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: isMobile ? '12px' : '18px' }}>
        <div className="glass-card" style={{ padding: '20px', borderRadius: '20px', display: 'flex', alignItems: 'center', gap: '16px', borderTop: '3px solid #6366f1' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'rgba(99, 102, 241, 0.12)', color: '#6366f1', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Building2 size={24} />
          </div>
          <div>
            <p style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', margin: 0 }}>Total B2B Cash</p>
            <h2 style={{ fontSize: '21px', fontWeight: 800, margin: '2px 0 2px', color: 'var(--text-main)' }}>
              ₹{transactions.filter(t => (t.type || '').startsWith('B2B') && !t.driverId).reduce((acc, t) => acc + Number(t.amount || 0), 0).toLocaleString('en-IN')}
            </h2>
            <p style={{ fontSize: '11px', color: 'var(--text-dim)', margin: 0 }}>B2B seller &amp; order receipts</p>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '20px', borderRadius: '20px', display: 'flex', alignItems: 'center', gap: '16px', borderTop: '3px solid #22c55e' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'rgba(34, 197, 94, 0.12)', color: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <ArrowDownLeft size={24} />
          </div>
          <div>
            <p style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', margin: 0 }}>Total B2C Cash</p>
            <h2 style={{ fontSize: '21px', fontWeight: 800, margin: '2px 0 2px', color: 'var(--text-main)' }}>
              ₹{transactions.filter(t => t.type === 'B2C' && !t.driverId).reduce((acc, t) => acc + Number(t.amount || 0), 0).toLocaleString('en-IN')}
            </h2>
            <p style={{ fontSize: '11px', color: 'var(--text-dim)', margin: 0 }}>B2C customer cash receipts</p>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '20px', borderRadius: '20px', display: 'flex', alignItems: 'center', gap: '16px', borderTop: '3px solid #10b981' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'rgba(16, 185, 129, 0.12)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <CheckCircle2 size={24} />
          </div>
          <div>
            <p style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', margin: 0 }}>Collector Collected</p>
            <h2 style={{ fontSize: '21px', fontWeight: 800, margin: '2px 0 2px', color: '#10b981' }}>
              ₹{Number(reconciliation.summary.totalCashCollected || 0).toLocaleString('en-IN')}
            </h2>
            <p style={{ fontSize: '11px', color: 'var(--text-dim)', margin: 0 }}>
              {reconciliation.summary.completedCount || 0} completed order tasks
            </p>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '20px', borderRadius: '20px', display: 'flex', alignItems: 'center', gap: '16px', borderTop: '3px solid #f59e0b' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Clock size={24} />
          </div>
          <div>
            <p style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', margin: 0 }}>Pending Order Cash</p>
            <h2 style={{ fontSize: '21px', fontWeight: 800, margin: '2px 0 2px', color: '#f59e0b' }}>
              ₹{Number(reconciliation.summary.totalPendingCash || 0).toLocaleString('en-IN')}
            </h2>
            <p style={{ fontSize: '11px', color: 'var(--text-dim)', margin: 0 }}>
              {reconciliation.summary.collectionProgress || 0}% collected overall
            </p>
          </div>
        </div>
      </div>

      {/* Quick Section Switcher for Easy Admin Navigation */}
      <div className="glass-card" style={{
        padding: '8px',
        borderRadius: '16px',
        display: 'flex',
        gap: '8px',
        flexWrap: 'wrap',
        alignItems: 'center'
      }}>
        {[
          { id: 'all', label: 'All Sections', badge: null, badgeColor: 'var(--primary)' },
          {
            id: 'reconciliation',
            label: 'Collection Reconciliation',
            badge: pendingTasks.length,
            badgeLabel: 'pending',
            badgeColor: '#6366f1'
          },
          {
            id: 'history',
            label: 'Cash Collection History',
            badge: filteredTransactions.length,
            badgeLabel: 'logs',
            badgeColor: '#22c55e'
          }
        ].map(tab => {
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              style={{
                padding: '9px 16px',
                borderRadius: '12px',
                border: isActive ? 'none' : '1px solid transparent',
                background: isActive ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'transparent',
                color: isActive ? '#ffffff' : 'var(--text-dim)',
                fontWeight: 700,
                fontSize: '12.5px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: '0.2s'
              }}
            >
              <span>{tab.label}</span>
              {tab.badge !== null && (
                <span style={{
                  padding: '2px 8px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: 800,
                  background: isActive ? 'rgba(255,255,255,0.2)' : 'rgba(148,163,184,0.14)',
                  color: isActive ? '#ffffff' : tab.badgeColor
                }}>
                  {tab.badge} {tab.badgeLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Automatic Cash Collection & Reconciliation Overview */}
      {(activeSection === 'all' || activeSection === 'reconciliation') && (
      <div className="glass-card" style={{ padding: '22px 24px', borderRadius: '24px', border: '1px solid rgba(99, 102, 241, 0.28)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
              Automatic Cash Collection & Reconciliation
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '2px 0 0' }}>
              Collection balances update when cash collectors and drivers record payments.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#6366f1', background: 'rgba(99, 102, 241, 0.14)', padding: '5px 12px', borderRadius: '10px' }}>
              Collection Progress: {reconciliation.summary.collectionProgress}%
            </span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '14px' }}>
          <div style={{ padding: '14px', borderRadius: '14px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)' }}>
            <div style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Total Expected Cash</div>
            <div style={{ fontSize: '19px', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>₹{Number(reconciliation.summary.totalExpectedCash || 0).toLocaleString('en-IN')}</div>
          </div>
          <div style={{ padding: '14px', borderRadius: '14px', background: 'rgba(34, 197, 94, 0.08)', border: '1px solid rgba(34, 197, 94, 0.25)' }}>
            <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#22c55e', textTransform: 'uppercase' }}>Total Cash Collected</div>
            <div style={{ fontSize: '19px', fontWeight: 800, color: '#22c55e', marginTop: '4px' }}>₹{Number(reconciliation.summary.totalCashCollected || 0).toLocaleString('en-IN')}</div>
          </div>
          <div style={{ padding: '14px', borderRadius: '14px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
            <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase' }}>Total Pending Cash</div>
            <div style={{ fontSize: '19px', fontWeight: 800, color: '#f59e0b', marginTop: '4px' }}>₹{Number(reconciliation.summary.totalPendingCash || 0).toLocaleString('en-IN')}</div>
          </div>
          <div style={{ padding: '14px', borderRadius: '14px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)' }}>
            <div style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Tasks Breakdown</div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)', marginTop: '6px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ color: '#22c55e' }}>✓ {reconciliation.summary.completedCount} Done</span>
              <span style={{ color: '#f59e0b' }}>◷ {pendingTasks.length} Pending</span>
              <span style={{ color: '#ef4444' }}>✕ {reconciliation.summary.failedCancelledCount} Failed</span>
            </div>
          </div>
        </div>

        <div style={{ width: '100%', height: '8px', borderRadius: '999px', background: 'rgba(148, 163, 184, 0.16)', overflow: 'hidden', marginBottom: '20px' }}>
          <div style={{ width: `${reconciliation.summary.collectionProgress || 0}%`, height: '100%', background: 'linear-gradient(90deg, #6366f1, #22c55e)', transition: 'width 0.4s ease' }} />
        </div>

        {/* Collector and Driver Summary */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', margin: '0 0 10px' }}>
          <h4 style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>Collector and Driver Summary</h4>
          <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
            Tip: Click a collector row to filter their orders below
          </span>
        </div>
        <div style={{ overflowX: 'auto', marginBottom: '20px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--glass-border)' }}>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Assigned To</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Tasks</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Expected</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Collected</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Pending</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Done / Pending / Failed</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {collectorSummaries.filter(cs => selectedDriverFilter === 'All' || cs.collectorId === selectedDriverFilter).length === 0 ? (
                <tr><td colSpan={7} style={{ padding: '18px', textAlign: 'center', color: 'var(--text-dim)' }}>No assigned cash collection tasks yet.</td></tr>
              ) : collectorSummaries.filter(cs => selectedDriverFilter === 'All' || cs.collectorId === selectedDriverFilter).map(cs => {
                const isSelectedCollector = selectedDriverFilter === cs.collectorId;
                return (
                <tr
                  key={cs.collectorId}
                  onClick={() => setSelectedDriverFilter(prev => prev === cs.collectorId ? 'All' : cs.collectorId)}
                  style={{
                    borderBottom: '1px solid rgba(255,255,255,0.04)',
                    cursor: 'pointer',
                    background: isSelectedCollector ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                    transition: 'background 0.15s ease'
                  }}
                >
                  <td style={{ padding: '10px 12px' }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{cs.name}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{cs.role} • {cs.type} {cs.phone ? `• ${cs.phone}` : ''}</div>
                  </td>
                  <td style={{ padding: '10px 12px', fontWeight: 700 }}>{cs.assignedTasks}</td>
                  <td style={{ padding: '10px 12px', fontWeight: 700 }}>₹{Number(cs.totalExpected || 0).toLocaleString('en-IN')}</td>
                  <td style={{ padding: '10px 12px', fontWeight: 700, color: '#22c55e' }}>₹{Number(cs.totalCollected || 0).toLocaleString('en-IN')}</td>
                  <td style={{ padding: '10px 12px', fontWeight: 700, color: '#f59e0b' }}>₹{Number(cs.totalPending || 0).toLocaleString('en-IN')}</td>
                  <td style={{ padding: '10px 12px', fontSize: '11.5px' }}>
                    <span style={{ color: '#22c55e', fontWeight: 700 }}>{cs.completedCount}</span> /{' '}
                    <span style={{ color: '#f59e0b', fontWeight: 700 }}>{pendingTasks.filter(task => String(task.assignedCollectorId) === cs.collectorId).length}</span> /{' '}
                    <span style={{ color: '#ef4444', fontWeight: 700 }}>{cs.failedCancelledCount}</span>
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    <span style={{
                      padding: '3px 9px', borderRadius: '8px', fontSize: '11px', fontWeight: 700,
                      background: cs.overallStatus === 'Completed' ? 'rgba(34,197,94,0.14)' : 'rgba(245,158,11,0.14)',
                      color: cs.overallStatus === 'Completed' ? '#22c55e' : '#f59e0b'
                    }}>
                      {cs.overallStatus === 'Partial' ? 'Pending' : cs.overallStatus}
                    </span>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Order-wise Collection History */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h4 style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>Order-wise Collection History</h4>
            <span style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 600 }}>
              ({filteredReconciliationTasks.length})
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', width: isMobile ? '100%' : '180px' }}>
              <Search size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
              <input
                type="text"
                placeholder="Order #, customer, collector..."
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                className="input-field"
                style={{ height: '30px', fontSize: '11.5px', padding: '0 26px 0 28px', width: '100%', boxSizing: 'border-box' }}
              />
              {taskSearch && (
                <button
                  type="button"
                  onClick={() => setTaskSearch('')}
                  style={{ position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <select
              className="input-field"
              style={{ height: '30px', fontSize: '11.5px', padding: '0 10px', width: 'auto' }}
              value={taskSegmentFilter}
              onChange={(e) => setTaskSegmentFilter(e.target.value)}
            >
              <option value="All">All Segments</option>
              <option value="B2B">B2B</option>
              <option value="B2C">B2C</option>
            </select>
            <select
              className="input-field"
              style={{ height: '30px', fontSize: '11.5px', padding: '0 10px', width: 'auto', minWidth: '170px' }}
              value={selectedDriverFilter}
              onChange={(e) => setSelectedDriverFilter(e.target.value)}
            >
              <option value="All">All Collectors and Drivers</option>
              {collectorSummaries.map(cs => (
                <option key={cs.collectorId} value={cs.collectorId}>
                  {cs.name} ({cs.type})
                </option>
              ))}
            </select>
            {['All', 'Pending', 'Completed', 'Failed / Cancelled'].map(tab => (
              <button
                key={tab}
                onClick={() => setTaskFilter(tab)}
                style={{
                  padding: '5px 10px', borderRadius: '8px', fontSize: '11.5px', fontWeight: 700, border: 'none', cursor: 'pointer',
                  background: taskFilter === tab ? 'var(--primary)' : 'var(--glass-bg)',
                  color: taskFilter === tab ? '#fff' : 'var(--text-dim)'
                }}
              >
                {tab}
              </button>
            ))}
            {(selectedDriverFilter !== 'All' || taskFilter !== 'All' || taskSegmentFilter !== 'All' || taskSearch) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDriverFilter('All');
                  setTaskFilter('All');
                  setTaskSegmentFilter('All');
                  setTaskSearch('');
                }}
                style={{
                  padding: '5px 10px', borderRadius: '8px', fontSize: '11.5px', fontWeight: 700,
                  border: '1px solid var(--glass-border)', background: 'transparent',
                  color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px'
                }}
              >
                <X size={12} /> Clear
              </button>
            )}
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--glass-border)' }}>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Order</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Customer</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Assigned To</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Expected</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Collected</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Pending</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase' }}>Status</th>
                <th style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredReconciliationTasks.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '12.5px' }}>
                    No order-wise collection tasks match the selected filters.
                  </td>
                </tr>
              ) : filteredReconciliationTasks
                .slice(0, 25)
                .map(t => {
                  const status = getTaskStatus(t);
                  const failed = status === 'Failed' || status === 'Cancelled';
                  const remarks = status === 'Completed' ? '' : t.codRemarks?.trim();
                  return (
                  <tr key={t._id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 800, color: 'var(--primary)' }}>
                      #{t.orderRef} <span style={{ fontSize: '10px', opacity: 0.8 }}>({t.customerSegment})</span>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ fontWeight: 700 }}>{t.customerName}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{t.customerPhone}</div>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ fontWeight: 600 }}>{t.assignedCollectorName || 'Unassigned'}</div>
                      {t.assignedRole && <div style={{ fontSize: '10.5px', color: 'var(--text-dim)' }}>{t.assignedRole}</div>}
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: 700 }}>₹{Number(t.expectedAmount || 0).toLocaleString('en-IN')}</td>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: '#22c55e' }}>₹{Number(t.collectedAmount || 0).toLocaleString('en-IN')}</td>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: '#f59e0b' }}>₹{Number(t.pendingAmount || 0).toLocaleString('en-IN')}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', flexWrap: 'wrap', gap: '4px 8px' }}>
                        <span style={{
                          padding: '3px 9px', borderRadius: '8px', fontSize: '11px', fontWeight: 700, whiteSpace: 'nowrap',
                          background: status === 'Completed' ? 'rgba(34,197,94,0.14)' : failed ? 'rgba(239,68,68,0.14)' : 'rgba(245,158,11,0.14)',
                          color: status === 'Completed' ? '#22c55e' : failed ? '#ef4444' : '#f59e0b'
                        }}>
                          {getTaskStatusLabel(t, status)}
                        </span>
                        {(t.onlineTransactionId || remarks) && (
                          <div style={{ flex: '1 1 100px', minWidth: 0, paddingTop: '3px', fontSize: '11px', overflowWrap: 'anywhere' }}>
                            {t.onlineTransactionId && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span>Transaction ID {t.onlineTransactionId}</span>
                                {canVerifyOnlinePayment(t) && (
                                  <button
                                    type="button"
                                    title="Verify online payment"
                                    aria-label={'Verify online payment for ' + t.orderRef}
                                    disabled={verifyingOrderId !== null}
                                    onClick={() => handleVerifyOnlinePayment(t)}
                                    style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, padding: '3px', borderRadius: '5px', border: '1px solid rgba(34,197,94,0.35)', background: 'rgba(34,197,94,0.12)', color: '#22c55e', cursor: verifyingOrderId !== null ? 'wait' : 'pointer' }}
                                  >
                                    {verifyingOrderId === t._id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                                  </button>
                                )}
                              </div>
                            )}
                            {remarks && <div style={{ color: 'var(--text-dim)', whiteSpace: 'pre-wrap' }}>{remarks}</div>}
                          </div>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                        {!t.onlineVerificationPending && t.assignedRole !== 'Driver' && eligibleOrders.some(order => order._id === t._id) && (
                          <button
                            onClick={() => {
                              setEditId(null);
                              setFormData({
                                ...formData,
                                type: t.customerSegment || 'B2B',
                                name: t.customerName || '',
                                phone: t.customerPhone || '',
                                orderId: t._id,
                                collectorKey: t.assignedCollectorId ? `cash_collector:${t.assignedCollectorId}` : ''
                              });
                              setShowForm(true);
                            }}
                            style={{ padding: '4px 8px', borderRadius: '7px', border: '1px solid rgba(99,102,241,0.35)', background: 'rgba(99,102,241,0.12)', color: '#818cf8', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                          >
                            {t.assignedCollectorId ? 'Reassign' : 'Assign Collector'}
                          </button>
                        )}
                        <button
                          onClick={() => setHistoryModalTask(t)}
                          style={{ padding: '4px 8px', borderRadius: '7px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg)', color: 'var(--text-dim)', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
                        >
                          History
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Task Collection History Modal */}
      {historyModalTask && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1150, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '500px', borderRadius: '22px', padding: '22px', border: '1px solid var(--glass-border)', maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>Collection History #{historyModalTask.orderRef}</h4>
                <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{historyModalTask.customerName} • Expected ₹{historyModalTask.expectedAmount} • Pending ₹{historyModalTask.pendingAmount}</div>
              </div>
              <button onClick={() => setHistoryModalTask(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            {historyModalTask.onlineTransactionId && (
              <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '14px', overflowWrap: 'anywhere' }}>
                Online transaction ID <strong style={{ color: 'var(--text-main)' }}>{historyModalTask.onlineTransactionId}</strong>
              </div>
            )}
            {(historyModalTask.codCollectionHistory || []).length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '12.5px' }}>No collection events recorded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {historyModalTask.codCollectionHistory.map((h, i) => (
                  <div key={i} style={{ padding: '10px 12px', borderRadius: '12px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', fontSize: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                      <span>{h.collectorName || 'Collector'} ({h.collectorRole || 'Driver'}) — {h.status}</span>
                      <span style={{ color: '#22c55e' }}>+₹{Number(h.amount || 0).toLocaleString('en-IN')}</span>
                    </div>
                    {getTaskStatus(historyModalTask) !== 'Completed' && h.notes && (
                      <div style={{ color: 'var(--text-dim)', marginTop: '3px', fontSize: '11.5px' }}>{h.notes}</div>
                    )}
                    <div style={{ color: 'var(--text-dim)', marginTop: '3px', fontSize: '10.5px' }}>{h.collectedAt ? new Date(h.collectedAt).toLocaleString() : '-'}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Transactions & Cash Collection Logs Section */}
      {(activeSection === 'all' || activeSection === 'history') && (
      <div className="glass-card" style={{ borderRadius: '24px', overflow: 'hidden' }}>
        <div style={{
          padding: isMobile ? '16px' : '18px 24px',
          borderBottom: '1px solid var(--glass-border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '12px', background: 'rgba(34, 197, 94, 0.12)', color: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CreditCard size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>Cash Collection History</h3>
              <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '2px 0 0' }}>
                Showing {filteredTransactions.length} transaction {filteredTransactions.length === 1 ? 'entry' : 'entries'}
              </p>
            </div>
          </div>

          {/* View Mode Switcher */}
          <div style={{
            display: 'flex',
            gap: '4px',
            background: 'var(--glass-bg)',
            padding: '4px',
            borderRadius: '12px',
            border: '1px solid var(--glass-border)'
          }}>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: viewMode === 'table' ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'transparent',
                color: viewMode === 'table' ? '#ffffff' : 'var(--text-dim)'
              }}
            >
              <Table size={14} /> Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: viewMode === 'cards' ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'transparent',
                color: viewMode === 'cards' ? '#ffffff' : 'var(--text-dim)'
              }}
            >
              <LayoutGrid size={14} /> Cards
            </button>
          </div>
        </div>

        {/* Dedicated Filter Toolbar */}
        <div style={{
          padding: isMobile ? '12px 16px' : '12px 24px',
          borderBottom: '1px solid var(--glass-border)',
          background: 'rgba(255,255,255,0.015)',
          display: 'flex',
          gap: '10px',
          alignItems: 'center',
          flexWrap: 'wrap'
        }}>
          {/* Search Input */}
          <div style={{ position: 'relative', flex: isMobile ? '1 1 100%' : '1 1 210px', maxWidth: isMobile ? '100%' : '250px' }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
            <input
              type="text"
              placeholder="Search name, phone, OTP, ID..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                background: 'var(--input-bg)',
                border: '1px solid var(--glass-border)',
                borderRadius: '12px',
                padding: '8px 28px 8px 36px',
                color: 'var(--text-main)',
                fontSize: '12.5px',
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Type Filter */}
          <select
            value={filterType}
            onChange={e => setFilterType(e.target.value)}
            className="input-field"
            style={{ padding: '8px 12px', minHeight: 'auto', fontSize: '12.5px', width: isMobile ? '100%' : 'auto' }}
          >
            <option value="All">All Flow Types</option>
            <option value="B2B">B2B Sellers / Clients</option>
            <option value="B2C">B2C Customers</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="input-field"
            style={{ padding: '8px 12px', minHeight: 'auto', fontSize: '12.5px', width: isMobile ? '100%' : 'auto' }}
          >
            <option value="All">All Statuses</option>
            <option value="Settled">Settled / Verified</option>
            <option value="Pending">Pending</option>
          </select>

          {/* Payment Method Filter */}
          <select
            value={paymentMethodFilter}
            onChange={e => setPaymentMethodFilter(e.target.value)}
            className="input-field"
            style={{ padding: '8px 12px', minHeight: 'auto', fontSize: '12.5px', width: isMobile ? '100%' : 'auto' }}
          >
            <option value="All">All Methods</option>
            <option value="Cash">Cash</option>
            <option value="UPI">UPI</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Cheque">Cheque</option>
          </select>

          {/* Date Range Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', width: isMobile ? '100%' : 'auto' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700 }}>From</span>
            <input
              type="date"
              value={dateFrom}
              onChange={e => setDateFrom(e.target.value)}
              title="From Date"
              className="input-field"
              style={{ padding: '7px 10px', minHeight: 'auto', fontSize: '12px', width: isMobile ? 'calc(50% - 24px)' : 'auto' }}
            />
            <span style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700 }}>To</span>
            <input
              type="date"
              value={dateTo}
              onChange={e => setDateTo(e.target.value)}
              title="To Date"
              className="input-field"
              style={{ padding: '7px 10px', minHeight: 'auto', fontSize: '12px', width: isMobile ? 'calc(50% - 20px)' : 'auto' }}
            />
          </div>

          {/* Sorting */}
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
            className="input-field"
            style={{ padding: '8px 12px', minHeight: 'auto', fontSize: '12.5px', width: isMobile ? '100%' : 'auto' }}
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="highest">Highest Amount</option>
            <option value="lowest">Lowest Amount</option>
          </select>

          {(searchTerm || filterType !== 'All' || statusFilter !== 'All' || paymentMethodFilter !== 'All' || dateFrom || dateTo || sortBy !== 'newest') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setFilterType('All');
                setStatusFilter('All');
                setPaymentMethodFilter('All');
                setDateFrom('');
                setDateTo('');
                setSortBy('newest');
              }}
              style={{
                padding: '8px 12px', borderRadius: '10px', fontSize: '12px', fontWeight: 700,
                border: '1px solid var(--glass-border)', background: 'transparent',
                color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px'
              }}
            >
              <X size={13} /> Clear Filters
            </button>
          )}
        </div>

        {filteredTransactions.length === 0 ? (
          <div style={{ padding: '70px 40px', textAlign: 'center' }}>
            <div style={{ width: '70px', height: '70px', borderRadius: '20px', background: 'var(--card-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
              <CreditCard size={36} style={{ opacity: 0.25 }} />
            </div>
            <h4 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 6px' }}>
              {searchTerm || filterType !== 'All' || statusFilter !== 'All' || paymentMethodFilter !== 'All' || dateFrom || dateTo || locationFilter !== 'All' ? 'No matching logs found' : 'No Transactions Yet'}
            </h4>
            <p style={{ color: 'var(--text-dim)', fontSize: '13px', maxWidth: '340px', margin: '0 auto' }}>
              {searchTerm || filterType !== 'All' || statusFilter !== 'All' || paymentMethodFilter !== 'All' || dateFrom || dateTo || locationFilter !== 'All' ? 'Try adjusting your search query or filter options.' : 'Assigned Cash Collector collections and manual cash receipts will automatically appear in this audit log.'}
            </p>
          </div>
        ) : viewMode === 'table' ? (
          <div style={{ overflowX: 'auto' }} className="custom-scrollbar">
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '950px' }}>
              <thead>
                <tr style={{ background: 'var(--card-bg)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ padding: '14px 20px', textAlign: 'left', fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>Client / Payee</th>
                  <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>Flow Type</th>
                  <th style={{ padding: '14px 20px', textAlign: 'right', fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>Amount Collected (₹)</th>
                  <th style={{ padding: '14px 18px', textAlign: 'left', fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>Date & Time</th>
                  <th style={{ padding: '14px 18px', textAlign: 'left', fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>Verification</th>
                  <th style={{ padding: '14px 16px', textAlign: 'center', fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>Status</th>
                  <th style={{ padding: '14px 20px', textAlign: 'right', fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((t) => {
                  const txId = t._id || t.id;
                  const isB2B = t.type === 'B2B';
                  const dt = formatDateTime(t.date || t.createdAt);
                  const statusBadge = getStatusBadge(t.status);

                  return (
                    <tr key={txId} style={{ borderBottom: '1px solid var(--glass-border)' }} className="table-row-hover hover-row">
                      <td style={{ padding: '16px 20px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div style={{
                            width: '38px', height: '38px', borderRadius: '12px',
                            background: isB2B ? 'rgba(99, 102, 241, 0.12)' : 'rgba(236, 72, 153, 0.12)',
                            color: isB2B ? '#6366f1' : '#ec4899',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800,
                            flexShrink: 0
                          }}>
                            {t.name ? t.name[0] : 'C'}
                          </div>
                          <div>
                            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span>{t.name}</span>
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                              {t.phone || 'No phone'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '16px 16px' }}>
                        <span style={{
                          padding: '3px 10px', borderRadius: '12px', fontSize: '10.5px', fontWeight: 800,
                          background: isB2B ? 'rgba(99, 102, 241, 0.12)' : 'rgba(236, 72, 153, 0.12)',
                          color: isB2B ? '#6366f1' : '#ec4899'
                        }}>
                          {t.type}
                        </span>
                      </td>

                      {/* Explicit AMOUNT Column */}
                      <td style={{ padding: '16px 20px', textAlign: 'right' }}>
                        <div style={{ fontSize: '15.5px', fontWeight: 800, color: '#10b981', fontFamily: 'monospace' }}>
                          ₹{Number(t.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                          {t.paymentMethod || 'Cash'}
                        </div>
                      </td>

                      <td style={{ padding: '16px 18px' }}>
                        <div style={{ fontSize: '12.5px', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Clock size={13} />
                          {dt.date}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px', opacity: 0.8 }}>
                          {dt.time}
                        </div>
                      </td>

                      <td style={{ padding: '16px 18px' }}>
                        <div style={{ fontSize: '12px', color: '#10b981', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <ShieldCheck size={14} />
                          {isB2B ? 'Password Verified' : (t.otp ? `OTP: ${t.otp}` : (t.verification || 'Verified'))}
                        </div>
                      </td>

                      <td style={{ padding: '16px 16px', textAlign: 'center' }}>
                        <span style={{
                          padding: '4px 10px', borderRadius: '8px', fontSize: '11px', fontWeight: 800,
                          background: statusBadge.bg, color: statusBadge.color, textTransform: 'uppercase'
                        }}>
                          {statusBadge.label}
                        </span>
                      </td>

                      <td style={{ padding: '16px 20px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                          <button
                            onClick={() => setViewingTransaction(t)}
                            style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', border: 'none', padding: '7px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                            title="View Transaction Details"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            onClick={() => handleEditClick(t)}
                            style={{ background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', border: 'none', padding: '7px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                            title="Edit Transaction"
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            onClick={() => setDeleteModalData({ show: true, id: txId })}
                            style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', padding: '7px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                            title="Delete Transaction"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* Cards View */
          <div style={{ padding: isMobile ? '12px' : '20px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '14px' }}>
              {filteredTransactions.map((t) => {
                const txId = t._id || t.id;
                const isB2B = t.type === 'B2B';
                const dt = formatDateTime(t.date || t.createdAt);
                const statusBadge = getStatusBadge(t.status);

                return (
                  <div
                    key={txId}
                    style={{
                      padding: '16px',
                      borderRadius: '16px',
                      background: 'var(--glass-bg)',
                      border: '1px solid var(--glass-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '36px', height: '36px', borderRadius: '10px',
                          background: isB2B ? 'rgba(99, 102, 241, 0.15)' : 'rgba(236, 72, 153, 0.15)',
                          color: isB2B ? '#6366f1' : '#ec4899',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800
                        }}>
                          {t.name ? t.name[0] : 'C'}
                        </div>
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span>{t.name}</span>
                          </div>
                          <div style={{ fontSize: '11.5px', color: 'var(--text-dim)' }}>
                            {t.phone || 'No phone'}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                        <span style={{
                          padding: '3px 8px', borderRadius: '10px', fontSize: '10px', fontWeight: 800,
                          background: isB2B ? 'rgba(99, 102, 241, 0.15)' : 'rgba(236, 72, 153, 0.15)',
                          color: isB2B ? '#6366f1' : '#ec4899'
                        }}>
                          {t.type}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--card-bg)', padding: '10px 14px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                      <div>
                        <span style={{ fontSize: '10px', color: 'var(--text-dim)', textTransform: 'uppercase', display: 'block', fontWeight: 700 }}>Amount Collected</span>
                        <span style={{ fontSize: '17px', fontWeight: 800, color: '#10b981', fontFamily: 'monospace' }}>
                          ₹{Number(t.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: '10px', color: 'var(--text-dim)', textTransform: 'uppercase', display: 'block', fontWeight: 700 }}>Method</span>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>
                          {t.paymentMethod || 'Cash'}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', color: 'var(--text-dim)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} /> {dt.date} {dt.time}
                      </span>
                      <span style={{
                        padding: '2px 7px', borderRadius: '6px', fontSize: '10px', fontWeight: 800,
                        background: statusBadge.bg, color: statusBadge.color
                      }}>
                        {statusBadge.label}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--glass-border)', paddingTop: '10px' }}>
                      <button
                        onClick={() => setViewingTransaction(t)}
                        className="btn-primary"
                        style={{ flex: 1, padding: '7px', fontSize: '12px', background: 'rgba(99, 102, 241, 0.12)', color: 'var(--primary)', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                      >
                        <Eye size={14} /> Details
                      </button>
                      <button
                        onClick={() => handleEditClick(t)}
                        className="btn-secondary"
                        style={{ padding: '7px 12px', fontSize: '12px' }}
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        onClick={() => setDeleteModalData({ show: true, id: txId })}
                        className="btn-secondary"
                        style={{ padding: '7px 12px', fontSize: '12px', color: '#ef4444' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Transaction Details Modal */}
      {viewingTransaction && (() => {
        const dt = formatDateTime(viewingTransaction.date || viewingTransaction.createdAt);
        const statusBadge = getStatusBadge(viewingTransaction.status);
        const locName = viewingTransaction.locationName || viewingTransaction.location?.city || '';
        const txId = viewingTransaction._id || viewingTransaction.id;

        return (
          <div style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
            backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center',
            justifyContent: 'center', zIndex: 1200, padding: '16px'
          }}>
            <div className="glass-card" style={{
              width: '100%', maxWidth: '480px', borderRadius: '24px',
              overflow: 'hidden', border: '1px solid var(--glass-border)',
              boxShadow: '0 25px 60px rgba(0,0,0,0.6)',
              padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--glass-border)', paddingBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CreditCard size={20} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '17px', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>Cash Receipt Slip</h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                      <span style={{ fontSize: '11px', color: 'var(--text-dim)', fontFamily: 'monospace' }}>
                        Ref: {txId}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(txId, txId)}
                        style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                        title="Copy Reference ID"
                      >
                        {copiedTxId === txId ? <Check size={12} color="#22c55e" /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setViewingTransaction(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '6px' }}
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ background: 'rgba(34, 197, 94, 0.08)', borderRadius: '16px', padding: '16px', textAlign: 'center', border: '1px solid rgba(34, 197, 94, 0.2)' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-dim)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.5px' }}>Cash Amount Collected</span>
                <div style={{ fontSize: '28px', fontWeight: 900, color: '#10b981', margin: '4px 0 0', fontFamily: 'monospace' }}>
                  ₹{Number(viewingTransaction.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
                <span style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                  Payment Method: <strong style={{ color: 'var(--text-main)' }}>{viewingTransaction.paymentMethod || 'Cash'}</strong>
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div style={{ padding: '12px', background: 'var(--glass-bg)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontSize: '10.5px', color: 'var(--text-dim)', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>Client / Payee</span>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', marginTop: '2px', display: 'block' }}>{viewingTransaction.name}</span>
                  <span style={{ fontSize: '11.5px', color: 'var(--text-dim)' }}>{viewingTransaction.phone || '—'}</span>
                </div>

                <div style={{ padding: '12px', background: 'var(--glass-bg)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontSize: '10.5px', color: 'var(--text-dim)', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>Flow Type & Status</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: viewingTransaction.type === 'B2B' ? 'var(--primary)' : '#ec4899' }}>
                      {viewingTransaction.type}
                    </span>
                    <span style={{ padding: '1px 6px', borderRadius: '5px', fontSize: '10px', fontWeight: 800, background: statusBadge.bg, color: statusBadge.color }}>
                      {statusBadge.label}
                    </span>
                  </div>
                  <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 700, marginTop: '2px', display: 'block' }}>
                    {viewingTransaction.type === 'B2B' ? 'Password Verified' : (viewingTransaction.otp ? `OTP: ${viewingTransaction.otp}` : (viewingTransaction.verification || 'Verified'))}
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '12px' }}>
                <div style={{ padding: '12px', background: 'var(--glass-bg)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontSize: '10.5px', color: 'var(--text-dim)', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>Timestamp</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-main)', marginTop: '2px', display: 'block' }}>
                    {dt.full}
                  </span>
                </div>
              </div>

              {viewingTransaction.description && (
                <div style={{ padding: '12px', background: 'var(--glass-bg)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontSize: '10.5px', color: 'var(--text-dim)', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>Notes / Description</span>
                  <span style={{ fontSize: '12.5px', color: 'var(--text-main)', marginTop: '2px', display: 'block' }}>
                    {viewingTransaction.description}
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                <button
                  onClick={() => {
                    const t = viewingTransaction;
                    setViewingTransaction(null);
                    handleEditClick(t);
                  }}
                  className="btn-secondary"
                  style={{ padding: '8px 16px', fontSize: '12.5px' }}
                >
                  Edit
                </button>
                <button
                  onClick={() => setViewingTransaction(null)}
                  className="btn-primary"
                  style={{ padding: '8px 20px', fontSize: '12.5px' }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Transaction Form Modal */}
      {showForm && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)',
          backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', zIndex: 1100, padding: '16px'
        }}>
          <div className="glass-card" style={{
            width: '100%', maxWidth: '520px', borderRadius: '24px',
            overflow: 'hidden', border: '1px solid var(--glass-border)',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
            maxHeight: '90vh', overflowY: 'auto'
          }}>
            <div style={{
              padding: '20px 24px', borderBottom: '1px solid var(--glass-border)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              background: 'var(--card-bg)'
            }}>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>{editId ? 'Edit Collection Record' : 'Assign Cash Collection'}</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>{editId ? 'Update notes/details (amounts are auto-tracked)' : 'Assign an order to a Cash Collector — amount is synced automatically from the order'}</p>
              </div>
              <button
                onClick={() => { setShowForm(false); setEditId(null); }}
                style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'var(--input-bg)', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', background: 'var(--glass-bg)', padding: '4px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                {['B2B', 'B2C'].map(type => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setFormData({ ...formData, type })}
                    style={{
                      flex: 1, padding: '8px', borderRadius: '8px', border: 'none', cursor: 'pointer',
                      transition: '0.4s cubic-bezier(0.4, 0, 0.2, 1)', fontSize: '13px', fontWeight: 700,
                      background: formData.type === type ? 'var(--primary)' : 'transparent',
                      color: formData.type === type ? 'white' : 'var(--text-dim)',
                      boxShadow: formData.type === type ? '0 4px 12px rgba(99, 102, 241, 0.3)' : 'none'
                    }}
                  >
                    {type === 'B2B' ? <Building2 size={14} style={{ marginRight: '6px', display: 'inline' }} /> : <User size={14} style={{ marginRight: '6px', display: 'inline' }} />}
                    {type} Customer
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {formData.type === 'B2B' ? (
                  <>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Seller Credentials</label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div style={{ position: 'relative' }}>
                          <User size={14} style={{ position: 'absolute', left: '12px', top: '12px', color: '#6366f1' }} />
                          <input
                            className="input-field"
                            style={{ paddingLeft: '36px', height: '38px', fontSize: '13px' }}
                            placeholder="Full Name"
                            required
                            value={formData.name}
                            onChange={e => setFormData({ ...formData, name: e.target.value })}
                          />
                        </div>
                        <div style={{ position: 'relative' }}>
                          <Phone size={14} style={{ position: 'absolute', left: '12px', top: '12px', color: '#6366f1' }} />
                          <input
                            className="input-field"
                            style={{ paddingLeft: '36px', height: '38px', fontSize: '13px' }}
                            placeholder="Phone Number"
                            required
                            value={formData.phone}
                            onChange={e => setFormData({ ...formData, phone: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div style={{ position: 'relative' }}>
                        <Mail size={14} style={{ position: 'absolute', left: '12px', top: '12px', color: '#6366f1' }} />
                        <input
                          className="input-field"
                          style={{ paddingLeft: '36px', height: '38px', fontSize: '13px' }}
                          placeholder="Email Address"
                          required={!formData.orderId && !editId}
                          value={formData.email}
                          onChange={e => setFormData({ ...formData, email: e.target.value })}
                        />
                      </div>
                      <div style={{ position: 'relative' }}>
                        <div style={{ position: 'absolute', left: '12px', top: '10px', color: '#6366f1', fontWeight: 800, fontSize: '12px' }}>***</div>
                        <input
                          type="password"
                          className="input-field"
                          style={{ paddingLeft: '36px', height: '38px', fontSize: '13px' }}
                          placeholder="Password"
                          required={!formData.orderId && !editId}
                          value={formData.password}
                          onChange={e => setFormData({ ...formData, password: e.target.value })}
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div style={{ position: 'relative' }}>
                        <User size={14} style={{ position: 'absolute', left: '12px', top: '12px', color: '#6366f1' }} />
                        <input
                          className="input-field"
                          style={{ paddingLeft: '36px', height: '38px', fontSize: '13px' }}
                          placeholder="Customer Name"
                          required
                          value={formData.name}
                          onChange={e => setFormData({ ...formData, name: e.target.value })}
                        />
                      </div>
                      <div style={{ position: 'relative' }}>
                        <Phone size={14} style={{ position: 'absolute', left: '12px', top: '12px', color: '#6366f1' }} />
                        <input
                          className="input-field"
                          style={{ paddingLeft: '36px', height: '38px', fontSize: '13px' }}
                          placeholder="Phone Number"
                          required
                          value={formData.phone}
                          onChange={e => setFormData({ ...formData, phone: e.target.value })}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Collector Verification</label>
                      <div style={{ position: 'relative' }}>
                        <ShieldCheck size={14} style={{ position: 'absolute', left: '12px', top: '12px', color: '#6366f1' }} />
                        <input
                          className="input-field"
                          style={{ paddingLeft: '36px', height: '38px', fontSize: '13px' }}
                          placeholder="Enter Verification OTP"
                          required={!formData.orderId && !editId}
                          value={formData.otp}
                          onChange={e => setFormData({ ...formData, otp: e.target.value })}
                        />
                      </div>
                    </div>
                  </>
                )}

                {!editId && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', borderRadius: '14px', background: 'rgba(99, 102, 241, 0.06)', border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: '#818cf8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Assign Order & Cash Collector (Auto Expected Amount)
                    </label>
                    <select
                      className="input-field"
                      style={{ height: '38px', fontSize: '12.5px' }}
                      value={formData.orderId || ''}
                      onChange={e => {
                        const ord = eligibleOrders.find(o => o._id === e.target.value);
                        setFormData({
                          ...formData,
                          orderId: e.target.value,
                          type: ord?.customerSegment || formData.type,
                          name: ord?.customerName || formData.name,
                          phone: ord?.customerPhone || formData.phone
                        });
                      }}
                    >
                      <option value="">-- Optional: Select Order to Assign --</option>
                      {eligibleOrders.map(ord => (
                        <option key={ord._id} value={ord._id}>
                          #{ord.orderRef} • {ord.customerName} ({ord.customerSegment}) — Expected ₹{ord.expectedAmount} (Pending ₹{ord.pendingAmount})
                        </option>
                      ))}
                    </select>

                    {formData.orderId && (
                      <>
                        <select
                          className="input-field"
                          style={{ height: '38px', fontSize: '12.5px' }}
                          required
                          value={formData.collectorKey || ''}
                          onChange={e => setFormData({ ...formData, collectorKey: e.target.value })}
                        >
                          <option value="">-- Select Cash Collector --</option>
                          {(reconciliation.collectors || []).map(c => (
                            <option key={`cc_${c._id}`} value={`cash_collector:${c._id}`}>
                              Cash Collector: {c.name} ({c.type || 'B2B'}) {c.phone ? `• ${c.phone}` : ''}
                            </option>
                          ))}
                        </select>

                        {(() => {
                          const selOrd = eligibleOrders.find(o => o._id === formData.orderId);
                          if (!selOrd) return null;
                          return (
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '8px 10px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', fontWeight: 700 }}>
                              <span>Auto Expected: ₹{selOrd.expectedAmount}</span>
                              <span>Pending: ₹{selOrd.pendingAmount}</span>
                            </div>
                          );
                        })()}
                      </>
                    )}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '10px' }}>
                  <div style={{ position: 'relative' }}>
                    <CreditCard size={14} style={{ position: 'absolute', left: '12px', top: '12px', color: '#6366f1' }} />
                    <select
                      className="input-field"
                      style={{ paddingLeft: '36px', height: '38px', fontSize: '13px', appearance: 'none' }}
                      value={formData.paymentMethod}
                      onChange={e => setFormData({ ...formData, paymentMethod: e.target.value })}
                    >
                      <option value="Cash">Cash Payment</option>
                      <option value="UPI">UPI / Online</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </div>
                </div>

                <div style={{ position: 'relative' }}>
                  <FileText size={14} style={{ position: 'absolute', left: '12px', top: '12px', color: '#6366f1' }} />
                  <textarea
                    className="input-field"
                    style={{ paddingLeft: '36px', paddingTop: '10px', height: '60px', resize: 'none', fontSize: '13px' }}
                    placeholder="Transaction Notes / Description"
                    value={formData.description}
                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{
                  marginTop: '4px',
                  height: '42px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '14px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 8px 16px -6px rgba(99, 102, 241, 0.4)'
                }}
              >
                {loading ? <Loader2 className="animate-spin" size={18} /> : <><CheckCircle2 size={16} /> {editId ? 'Update Transaction' : 'Record Transaction'}</>}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Custom Delete Modal */}
      {deleteModalData.show && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200
        }}>
          <div className="glass-card" style={{ padding: '32px', borderRadius: '24px', width: '360px', textAlign: 'center', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px', color: '#ef4444' }}>
              <Trash2 size={32} />
            </div>
            <h3 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '8px', color: 'var(--text-main)' }}>Delete Transaction</h3>
            <p style={{ fontSize: '14px', color: 'var(--text-dim)', marginBottom: '24px', lineHeight: '1.5' }}>
              Are you sure you want to delete this cash collection log? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                onClick={() => setDeleteModalData({ show: false, id: null })}
                style={{ flex: 1, padding: '12px', borderRadius: '12px', background: 'transparent', border: '1px solid var(--glass-border)', color: 'var(--text-main)', fontWeight: 600, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                style={{ flex: 1, padding: '12px', borderRadius: '12px', background: '#ef4444', border: 'none', color: '#fff', fontWeight: 600, cursor: 'pointer', boxShadow: '0 4px 12px rgba(239, 68, 68, 0.3)' }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Cash;
