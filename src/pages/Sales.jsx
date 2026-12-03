import React, { useState, useEffect } from 'react';
import api, { IMAGE_BASE_URL } from '../utils/api';
import {
  Users, UserPlus, Key, Shield, Loader2, CheckCircle2,
  AlertCircle, MapPin, Settings, Trash2, X, Lock, Phone, Download, ShoppingBag, Building2, Eye
} from 'lucide-react';
import * as XLSX from 'xlsx';

const Sales = () => {
  const [admins, setAdmins] = useState([]);
  const [locations, setLocations] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState({ type: '', message: '' });
  const [editingAdmin, setEditingAdmin] = useState(null);
  const [availablePincodes, setAvailablePincodes] = useState([]);
  const [loadingPincodes, setLoadingPincodes] = useState(false);
  const [selectedSalesRep, setSelectedSalesRep] = useState(null);
  const [salesRepTab, setSalesRepTab] = useState('customers');
  const [repCustomers, setRepCustomers] = useState([]);
  const [repOrders, setRepOrders] = useState([]);
  const [loadingRepData, setLoadingRepData] = useState(false);
  const [allSalesOrders, setAllSalesOrders] = useState([]);
  const [loadingSalesOrders, setLoadingSalesOrders] = useState(false);
  const [selectedSalesOrder, setSelectedSalesOrder] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [updatingOrderAction, setUpdatingOrderAction] = useState(false);
  const [orderFilters, setOrderFilters] = useState({
    salesAssociateId: 'All',
    customerName: '',
    orderDate: '',
    orderStatus: 'All',
    paymentStatus: 'All',
    deliveryStatus: 'All'
  });
  const currentUser = JSON.parse(localStorage.getItem('zudo_admin_user') || '{}');
  const currentLocId = localStorage.getItem('zudo_admin_location') || currentUser.locationId || '';

  const [createData, setCreateData] = useState({
    name: '', email: '', phone: '', password: '', role: 'sales',
    locationId: currentLocId, permissions: [], pincodes: []
  });
  const [passData, setPassData] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  const exportSales = () => {
    const exportData = admins.map(admin => ({
      ID: admin._id,
      Name: admin.name,
      Email: admin.email,
      Phone: admin.phone || '-',
      Role: admin.role ? admin.role.replace('_', ' ').toUpperCase() : '',
      'Location Assigned': admin.locationId ? (admin.locationId.name || admin.locationId.city) : 'Global Access',
      City: admin.locationId ? admin.locationId.city : 'All',
      Pincodes: admin.pincodes && admin.pincodes.length > 0 ? admin.pincodes.join(', ') : 'No Pincodes'
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sales Team");
    XLSX.writeFile(wb, "Zudo_Sales_Team_Report.xlsx");
  };


  const roles = [
    { value: 'super_admin', label: 'Super Admin' },
    { value: 'normal_admin', label: 'Normal Admin' },
    { value: 'sales', label: 'Sales' },
    { value: 'accounting', label: 'Accounting' },
    { value: 'manager', label: 'Manager' },
    { value: 'logistics', label: 'Logistics' },
    { value: 'cash_collector', label: 'Cash Collector' }
  ];



  useEffect(() => {
    fetchData();
  }, [showCreate, showEdit]);

  useEffect(() => {
    const locId = showCreate ? createData.locationId : (showEdit && editingAdmin ? editingAdmin.locationId : null);
    if (locId && locId !== 'global') {
      fetchPincodes(locId);
    } else {
      setAvailablePincodes([]);
    }
  }, [showCreate, showEdit, createData.locationId, editingAdmin?.locationId]);

  const fetchPincodes = async (locId) => {
    if (!locId || locId === 'global') {
      setAvailablePincodes([]);
      return;
    }
    setLoadingPincodes(true);
    try {
      const { data } = await api.get(`/locations/${locId}/pincodes`, { skipCache: true });
      setAvailablePincodes(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch pincodes:', err);
      setAvailablePincodes([]);
    } finally {
      setLoadingPincodes(false);
    }
  };

  const fetchData = async () => {
    try {
      // Fetch Admins
      try {
        const { data } = await api.get('/auth/sales');
        setAdmins(data);
      } catch (err) {
        console.error('Failed to fetch admins:', err);
      }

      // Fetch Locations
      try {
        const { data } = await api.get('/locations');
        setLocations(data);
      } catch (err) {
        console.error('Failed to fetch locations:', err);
      }

      // Fetch All Sales B2B Orders
      setLoadingSalesOrders(true);
      try {
        const { data } = await api.get('/sales/b2b-orders', { skipCache: true });
        setAllSalesOrders(data?.orders || []);
      } catch (err) {
        console.error('Failed to fetch sales orders:', err);
      } finally {
        setLoadingSalesOrders(false);
      }

      // Fetch Drivers for Sales Order dispatch management
      try {
        const { data } = await api.get('/drivers');
        setDrivers(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error('Failed to fetch drivers:', err);
      }
    } catch (err) {
      console.error('Final error in fetchData:', err);
    } finally {
      setLoading(false);
    }
  };



  const resolveProductImage = (item) => {
    const raw = item?.image || item?.product?.imageUrl || item?.product?.image || item?.productId?.imageUrl || item?.productId?.image || '';
    if (!raw) return 'https://placehold.co/64x64/6366f1/ffffff?text=Item';
    if (String(raw).startsWith('http')) return raw;
    return `${IMAGE_BASE_URL}${String(raw).startsWith('/') ? '' : '/'}${raw}`;
  };

  const filteredSalesOrders = allSalesOrders.filter((ord) => {
    const execId = ord.salesExecutive?._id || ord.salesAssociateId || '';
    if (orderFilters.salesAssociateId !== 'All' && String(execId) !== orderFilters.salesAssociateId) {
      return false;
    }
    if (orderFilters.customerName.trim()) {
      const q = orderFilters.customerName.trim().toLowerCase();
      const cname = (ord.customerDetails?.name || ord.userId?.name || ord.shippingAddress?.name || '').toLowerCase();
      const bname = (ord.customerDetails?.businessName || ord.userId?.businessName || '').toLowerCase();
      if (!cname.includes(q) && !bname.includes(q)) return false;
    }
    if (orderFilters.orderDate) {
      const ordDateStr = ord.createdAt ? new Date(ord.createdAt).toISOString().slice(0, 10) : '';
      if (ordDateStr !== orderFilters.orderDate) return false;
    }
    if (orderFilters.orderStatus !== 'All' && ord.orderStatus !== orderFilters.orderStatus) {
      return false;
    }
    if (orderFilters.paymentStatus !== 'All' && ord.paymentStatus !== orderFilters.paymentStatus) {
      return false;
    }
    const delivStatus = ord.deliveryStatus || ord.orderStatus;
    if (orderFilters.deliveryStatus !== 'All' && delivStatus !== orderFilters.deliveryStatus) {
      return false;
    }
    return true;
  });

  const handleSalesOrderStatusUpdate = async (orderId, newStatus) => {
    setUpdatingOrderAction(true);
    setStatus({ type: '', message: '' });
    try {
      await api.put(`/orders/${orderId}/status`, { status: newStatus });
      const { data } = await api.get(`/sales/b2b-orders/${orderId}`, { skipCache: true });
      if (data?.order) {
        setSelectedSalesOrder(data.order);
        setAllSalesOrders(prev => prev.map(o => (o._id === orderId ? data.order : o)));
      }
      setStatus({ type: 'success', message: `Sales Order status updated to ${newStatus}.` });
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to update order status.' });
    } finally {
      setUpdatingOrderAction(false);
    }
  };

  const handleAssignSalesOrderDriver = async (orderId) => {
    if (!selectedDriverId) {
      setStatus({ type: 'error', message: 'Please select a driver to dispatch this Sales Order.' });
      return;
    }
    setUpdatingOrderAction(true);
    setStatus({ type: '', message: '' });
    try {
      await api.put(`/orders/${orderId}/ship`, { driverId: selectedDriverId });
      const { data } = await api.get(`/sales/b2b-orders/${orderId}`, { skipCache: true });
      if (data?.order) {
        setSelectedSalesOrder(data.order);
        setAllSalesOrders(prev => prev.map(o => (o._id === orderId ? data.order : o)));
      }
      setSelectedDriverId('');
      setStatus({ type: 'success', message: 'Driver assigned and Sales Order dispatched.' });
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to assign driver.' });
    } finally {
      setUpdatingOrderAction(false);
    }
  };

  const handleDeleteSalesOrder = async (orderId, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this Sales B2B Order? This action cannot be undone.')) return;
    setUpdatingOrderAction(true);
    setStatus({ type: '', message: '' });
    try {
      try {
        await api.delete(`/sales/b2b-orders/${orderId}`);
      } catch (primaryErr) {
        if (primaryErr.response?.status === 404) {
          await api.delete(`/orders/admin/${orderId}`);
        } else {
          throw primaryErr;
        }
      }
      setAllSalesOrders(prev => prev.filter(o => o._id !== orderId));
      setRepOrders(prev => prev.filter(o => o._id !== orderId));
      if (selectedSalesOrder?._id === orderId) {
        setSelectedSalesOrder(null);
      }
      setStatus({ type: 'success', message: 'Sales Order deleted successfully!' });
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to delete Sales Order.' });
    } finally {
      setUpdatingOrderAction(false);
    }
  };

  const openSalesRepDetails = async (salesAdmin) => {
    setSelectedSalesRep(salesAdmin);
    setSalesRepTab('customers');
    setLoadingRepData(true);
    try {
      const [custRes, ordRes] = await Promise.all([
        api.get(`/sales/b2b-customers?salesAssociateId=${salesAdmin._id}`, { skipCache: true }),
        api.get(`/sales/b2b-orders?salesAssociateId=${salesAdmin._id}`, { skipCache: true })
      ]);
      setRepCustomers(custRes.data?.customers || []);
      setRepOrders(ordRes.data?.orders || []);
    } catch (err) {
      console.error('Failed to load sales rep customers/orders:', err);
      setRepCustomers([]);
      setRepOrders([]);
    } finally {
      setLoadingRepData(false);
    }
  };

  const handleEdit = (admin) => {
    setEditingAdmin({
      ...admin,
      locationId: admin.locationId?._id || admin.locationId || '',
      password: '' // Don't show current password
    });
    setShowEdit(true);
    setShowCreate(false);
    setShowPassword(false);
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatus({ type: '', message: '' });
    try {
      // Ensure pincodes are saved correctly
      const updatedData = {
        ...editingAdmin,
        pincodes: editingAdmin.pincodes || []
      };
      await api.put(`/auth/sales/${editingAdmin._id}`, updatedData);
      setStatus({ type: 'success', message: 'Sales account updated successfully!' });
      setShowEdit(false);
      setEditingAdmin(null);
      fetchData();
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to update admin.' });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this admin? This action cannot be undone.')) return;

    setLoading(true);
    setStatus({ type: '', message: '' });
    try {
      await api.delete(`/auth/sales/${id}`);
      setStatus({ type: 'success', message: 'Sales account deleted successfully!' });
      fetchData();
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to delete admin.' });
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatus({ type: '', message: '' });
    try {
      const dataToSubmit = {
        ...createData,
        pincodes: createData.pincodes || []
      };
      await api.post('/auth/sales', dataToSubmit);
      setStatus({ type: 'success', message: 'New sales account created successfully!' });
      setShowCreate(false);
      setCreateData({ name: '', email: '', phone: '', password: '', role: 'sales', locationId: currentLocId, permissions: [], pincodes: [] });
      fetchData();
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to create admin.' });
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passData.newPassword !== passData.confirmPassword) {
      return setStatus({ type: 'error', message: 'Passwords do not match.' });
    }
    setLoading(true);
    setStatus({ type: '', message: '' });
    try {
      await api.put('/auth/change-password', passData);
      setStatus({ type: 'success', message: 'Password updated successfully!' });
      setShowPassword(false);
      setPassData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to update password.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-extrabold text-[var(--text-main)] m-0">Sales Team</h1>
          <p className="text-sm text-[var(--text-dim)] mt-1">Manage sales executive accounts, locations and pincode assignments</p>
        </div>
        <button 
          onClick={exportSales} 
          className="btn-primary" 
          style={{ 
            background: 'var(--glass-bg)', 
            color: 'var(--text-main)', 
            border: '1px solid var(--glass-border)', 
            display: 'flex', 
            alignItems: 'center', 
            gap: '8px',
            height: '42px',
            padding: '0 20px',
            borderRadius: '12px'
          }}
        >
          <Download size={18} /> Export
        </button>
      </div>

      {status.message && (
        <div style={{
          background: status.type === 'success' ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
          border: `1px solid ${status.type === 'success' ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)'}`,
          color: status.type === 'success' ? '#22c55e' : '#ef4444',
          padding: '16px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '12px'
        }}>
          {status.type === 'success' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
          <span style={{ fontSize: '14px' }}>{status.message}</span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))', gap: '24px' }}>

        {/* Create Admin (Only for Super Admin) */}
        {currentUser.role === 'super_admin' && (
          <div className="glass-card" style={{ padding: '32px', borderRadius: '24px', maxWidth: '400px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
              <div style={{ padding: '12px', background: 'rgba(99, 102, 241, 0.1)', borderRadius: '12px', color: '#6366f1' }}>
                <UserPlus size={24} />
              </div>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 700 }}>New Sales Executive</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Create sales account and assign pincodes</p>
              </div>
            </div>
            <button className="btn-primary" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }} onClick={() => { setShowCreate(true); setShowPassword(false); }}>
              <UserPlus size={18} />
              <span>Create Sales Account</span>
            </button>
          </div>
        )}
      </div>

      {/* Admin List */}
      <div className="glass-card" style={{ borderRadius: '24px', overflow: 'hidden' }}>
        <div style={{ padding: '24px', borderBottom: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Users size={20} style={{ color: 'var(--primary)' }} />
          <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Sales Team Members</h3>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--card-bg)' }}>
                <th style={{ padding: '16px 24px', textAlign: 'left', color: 'var(--text-dim)', fontSize: '12px' }}>NAME</th>
                <th style={{ padding: '16px 24px', textAlign: 'left', color: 'var(--text-dim)', fontSize: '12px' }}>PHONE</th>
                <th style={{ padding: '16px 24px', textAlign: 'left', color: 'var(--text-dim)', fontSize: '12px' }}>ROLE</th>
                <th style={{ padding: '16px 24px', textAlign: 'left', color: 'var(--text-dim)', fontSize: '12px' }}>LOCATION</th>
                <th style={{ padding: '16px 24px', textAlign: 'right', color: 'var(--text-dim)', fontSize: '12px' }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {admins.map(admin => (
                <tr key={admin._id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                  <td style={{ padding: '16px 24px' }}>
                    <div style={{ fontWeight: 600 }}>{admin.name}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{admin.email}</div>
                  </td>
                  <td style={{ padding: '16px 24px' }}>
                    <div style={{ fontSize: '13px' }}>{admin.phone || '-'}</div>
                  </td>
                  <td style={{ padding: '16px 24px' }}>
                    <span style={{
                      padding: '4px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 700,
                      background: admin.role === 'super_admin' ? 'rgba(99, 102, 241, 0.1)' : 'var(--glass-bg)',
                      color: admin.role === 'super_admin' ? 'var(--primary)' : 'var(--text-main)',
                      textTransform: 'uppercase'
                    }}>
                      {admin.role.replace('_', ' ')}
                    </span>
                  </td>
                  <td style={{ padding: '16px 24px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'var(--glass-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>
                        <MapPin size={16} />
                      </div>
                      <div>
                        <div style={{ fontSize: '13px', fontWeight: 700 }}>{admin.locationId ? (admin.locationId.name || admin.locationId.city) : 'Global Access'}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)', maxWidth: '400px', wordBreak: 'break-all' }}>
                          {admin.locationId ? (
                            <>
                              <span style={{ fontWeight: 600 }}>{admin.locationId.city}</span>
                              {admin.pincodes && admin.pincodes.length > 0 ? ` (${admin.pincodes.join(', ')})` : ' (No Pincodes)'}
                            </>
                          ) : 'All Locations'}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td style={{ padding: '16px 24px', textAlign: 'right' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', alignItems: 'center' }}>
                      <button
                        onClick={() => openSalesRepDetails(admin)}
                        title="View B2B Customers & Orders"
                        style={{ padding: '8px 12px', background: 'rgba(16, 185, 129, 0.12)', color: '#10b981', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Building2 size={14} />
                        Customers & Orders
                      </button>
                      {currentUser.role === 'super_admin' && (
                        <>
                          <button
                            onClick={() => handleEdit(admin)}
                            style={{ padding: '8px', background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', border: 'none', borderRadius: '8px', cursor: 'pointer' }}
                          >
                            <Settings size={16} />
                          </button>
                          {admin._id !== currentUser._id && (
                            <button
                              onClick={() => handleDelete(admin._id)}
                              style={{ padding: '8px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', borderRadius: '8px', cursor: 'pointer' }}
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sales Orders & Delivery Tracking Section */}
      <div className="glass-card" style={{ borderRadius: '24px', overflow: 'hidden' }}>
        <div style={{ padding: '24px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <ShoppingBag size={20} style={{ color: 'var(--primary)' }} />
            <div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>Sales B2B Orders ({filteredSalesOrders.length})</h3>
              <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '2px 0 0' }}>Orders placed by Sales Executives (excluded from Seller Panels)</p>
            </div>
          </div>
          <button
            onClick={() => setOrderFilters({ salesAssociateId: 'All', customerName: '', orderDate: '', orderStatus: 'All', paymentStatus: 'All', deliveryStatus: 'All' })}
            style={{ padding: '8px 14px', borderRadius: '10px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg)', color: 'var(--text-main)', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
          >
            Reset Filters
          </button>
        </div>

        {/* Sales Financial & Payment Summary (Sales Module Only) */}
        <div style={{ padding: '14px 24px', borderBottom: '1px solid var(--glass-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', background: 'rgba(99, 102, 241, 0.03)' }}>
          <div style={{ padding: '10px 14px', borderRadius: '12px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)' }}>
            <div style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Total Sales Order Value</div>
            <div style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-main)', marginTop: '2px' }}>
              ₹{filteredSalesOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0).toLocaleString('en-IN')}
            </div>
          </div>
          <div style={{ padding: '10px 14px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
            <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#10b981', textTransform: 'uppercase' }}>Paid / Completed</div>
            <div style={{ fontSize: '17px', fontWeight: 800, color: '#10b981', marginTop: '2px' }}>
              ₹{filteredSalesOrders.filter(o => ['Completed', 'Paid'].includes(o.paymentStatus)).reduce((s, o) => s + Number(o.totalAmount || 0), 0).toLocaleString('en-IN')}
            </div>
          </div>
          <div style={{ padding: '10px 14px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
            <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase' }}>Pending / COD Payments</div>
            <div style={{ fontSize: '17px', fontWeight: 800, color: '#f59e0b', marginTop: '2px' }}>
              ₹{filteredSalesOrders.filter(o => !['Completed', 'Paid', 'Cancelled'].includes(o.paymentStatus)).reduce((s, o) => s + Number(o.totalAmount || 0), 0).toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Filters */}
        <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--glass-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', background: 'rgba(255,255,255,0.01)' }}>
          <select
            className="input-field"
            value={orderFilters.salesAssociateId}
            onChange={e => setOrderFilters({ ...orderFilters, salesAssociateId: e.target.value })}
          >
            <option value="All">All Sales Executives</option>
            {admins.map(a => (
              <option key={a._id} value={a._id}>{a.name}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Filter by Customer Name..."
            className="input-field"
            value={orderFilters.customerName}
            onChange={e => setOrderFilters({ ...orderFilters, customerName: e.target.value })}
          />
          <input
            type="date"
            className="input-field"
            value={orderFilters.orderDate}
            onChange={e => setOrderFilters({ ...orderFilters, orderDate: e.target.value })}
          />
          <select
            className="input-field"
            value={orderFilters.orderStatus}
            onChange={e => setOrderFilters({ ...orderFilters, orderStatus: e.target.value })}
          >
            <option value="All">All Order Statuses</option>
            {['Pending', 'Packed', 'Picked Up', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returned'].map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            className="input-field"
            value={orderFilters.paymentStatus}
            onChange={e => setOrderFilters({ ...orderFilters, paymentStatus: e.target.value })}
          >
            <option value="All">All Payment Statuses</option>
            {['Pending', 'Completed', 'Paid', 'Cancelled'].map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            className="input-field"
            value={orderFilters.deliveryStatus}
            onChange={e => setOrderFilters({ ...orderFilters, deliveryStatus: e.target.value })}
          >
            <option value="All">All Delivery Statuses</option>
            {['Pending', 'Packed', 'Picked Up', 'Out for Delivery', 'Delivered'].map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div style={{ overflowX: 'auto' }}>
          {loadingSalesOrders ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)' }}>
              <Loader2 className="animate-spin inline mr-2" size={18} /> Loading Sales Orders...
            </div>
          ) : filteredSalesOrders.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '13px' }}>
              No matching Sales Orders found.
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--card-bg)' }}>
                  <th style={{ padding: '14px 20px', textAlign: 'left', color: 'var(--text-dim)', fontSize: '11px' }}>ORDER</th>
                  <th style={{ padding: '14px 20px', textAlign: 'left', color: 'var(--text-dim)', fontSize: '11px' }}>SALES EXECUTIVE</th>
                  <th style={{ padding: '14px 20px', textAlign: 'left', color: 'var(--text-dim)', fontSize: '11px' }}>CUSTOMER</th>
                  <th style={{ padding: '14px 20px', textAlign: 'left', color: 'var(--text-dim)', fontSize: '11px' }}>ITEMS / TOTAL</th>
                  <th style={{ padding: '14px 20px', textAlign: 'left', color: 'var(--text-dim)', fontSize: '11px' }}>PAYMENT</th>
                  <th style={{ padding: '14px 20px', textAlign: 'left', color: 'var(--text-dim)', fontSize: '11px' }}>STATUS / DELIVERY</th>
                  <th style={{ padding: '14px 20px', textAlign: 'right', color: 'var(--text-dim)', fontSize: '11px' }}>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {filteredSalesOrders.map(ord => {
                  const cust = ord.customerDetails || {};
                  const exec = ord.salesExecutive || admins.find(a => a._id === ord.salesAssociateId);
                  const totalQty = ord.totalQuantity ?? (ord.items || []).reduce((s, i) => s + (Number(i.quantity) || 0), 0);
                  const totalProds = ord.totalProducts ?? (ord.items || []).length;
                  return (
                    <tr key={ord._id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontWeight: 700, fontSize: '13px' }}>{ord.orderRef || `#${String(ord._id).slice(-6).toUpperCase()}`}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{ord.createdAt ? new Date(ord.createdAt).toLocaleString('en-IN') : ''}</div>
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontWeight: 600, fontSize: '13px' }}>{exec?.name || 'Sales Executive'}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{exec?.branchName || exec?.locationId?.city || 'Global'}</div>
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontWeight: 600, fontSize: '13px' }}>{cust.businessName || cust.name || ord.shippingAddress?.name || 'Customer'}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{cust.name} • {cust.phone}</div>
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontWeight: 700, fontSize: '13px', color: '#10b981' }}>₹{Number(ord.totalAmount || 0).toLocaleString('en-IN')}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{totalProds} product(s) • {totalQty} qty</div>
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontSize: '12px', fontWeight: 700 }}>{ord.paymentMethod || 'COD'}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{ord.paymentStatus || 'Pending'}</div>
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        <span style={{ padding: '4px 10px', borderRadius: '8px', fontSize: '11px', fontWeight: 700, background: 'var(--glass-bg)' }}>
                          {ord.deliveryStatus || ord.orderStatus}
                        </span>
                      </td>
                      <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
                          <button
                            onClick={() => setSelectedSalesOrder(ord)}
                            style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: 'rgba(99, 102, 241, 0.12)', color: 'var(--primary)', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                          >
                            <Eye size={14} /> View Details
                          </button>
                          {currentUser.role !== 'sales' && (
                            <button
                              onClick={(e) => handleDeleteSalesOrder(ord._id, e)}
                              disabled={updatingOrderAction}
                              title="Delete Sales Order"
                              style={{ padding: '7px 10px', borderRadius: '8px', border: 'none', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modals */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '700px', borderRadius: '32px', overflow: 'hidden' }}>
            <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '20px', fontWeight: 800 }}>Create Sales Account</h3>
              <button onClick={() => setShowCreate(false)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={24} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ padding: '32px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <input type="text" placeholder="Full Name" className="input-field" required value={createData.name} onChange={e => setCreateData({ ...createData, name: e.target.value })} />
                <input type="email" placeholder="Email Address" className="input-field" required value={createData.email} onChange={e => setCreateData({ ...createData, email: e.target.value })} />
                <div className="relative">
                  <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-dim)]" />
                  <input type="text" placeholder="Phone Number" className="input-field pl-12 input-with-icon" value={createData.phone} onChange={e => setCreateData({ ...createData, phone: e.target.value })} />
                </div>
                <input type="password" placeholder="Password" className="input-field" required value={createData.password} onChange={e => setCreateData({ ...createData, password: e.target.value })} />
                
                <select
                  className="input-field"
                  value={createData.locationId}
                  onChange={e => setCreateData({ ...createData, locationId: e.target.value })}
                  disabled={!!currentLocId}
                  style={{ opacity: currentLocId ? 0.7 : 1, cursor: currentLocId ? 'not-allowed' : 'pointer' }}
                >
                  {!currentLocId && <option value="">All Locations (Global)</option>}
                  {locations
                    .filter(loc => currentLocId ? loc._id === currentLocId : true)
                    .map(loc => (
                    <option key={loc._id} value={loc._id}>{loc.city} ({loc.name})</option>
                  ))}
                </select>
              </div>

              {/* Pincodes Selection for Create */}
              {createData.locationId && (
                <div style={{ marginTop: '8px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px' }}>
                    Assigned Pincodes (Optional)
                  </label>
                  {loadingPincodes ? (
                    <div style={{ fontSize: '13px', color: 'var(--text-dim)' }}><Loader2 size={14} className="animate-spin inline mr-2" /> Fetching database pincodes...</div>
                  ) : availablePincodes.length === 0 ? (
                    <div style={{ fontSize: '13px', color: '#ef4444' }}>No pincodes found in this database.</div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '8px', maxHeight: '150px', overflowY: 'auto', padding: '4px' }}>
                      {availablePincodes.map(pc => {
                        const isSelected = createData.pincodes?.includes(pc.code);
                        return (
                          <div
                            key={pc.code}
                            onClick={() => {
                              const newPincodes = isSelected
                                ? createData.pincodes.filter(p => p !== pc.code)
                                : [...(createData.pincodes || []), pc.code];
                              setCreateData({ ...createData, pincodes: newPincodes });
                            }}
                            style={{
                              padding: '10px',
                              borderRadius: '12px',
                              textAlign: 'center',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--glass-border)'}`,
                              background: isSelected ? 'var(--primary)' : 'var(--glass-bg)',
                              color: isSelected ? '#fff' : 'var(--text-main)',
                              transition: '0.2s'
                            }}
                          >
                            {pc.code}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', gap: '12px', marginTop: '12px' }}>
                <button type="button" onClick={() => setShowCreate(false)} className="btn-primary" style={{ flex: 1, background: 'var(--glass-bg)', color: 'var(--text-main)' }}>Cancel</button>
                <button type="submit" disabled={loading} className="btn-primary" style={{ flex: 2 }}>
                  {loading ? <Loader2 className="animate-spin" /> : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEdit && editingAdmin && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '700px', borderRadius: '32px', overflow: 'hidden' }}>
            <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '20px', fontWeight: 800 }}>Edit Sales Account</h3>
              <button onClick={() => setShowEdit(false)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={24} /></button>
            </div>
            <form onSubmit={handleUpdate} style={{ padding: '32px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <input type="text" placeholder="Full Name" className="input-field" required value={editingAdmin.name} onChange={e => setEditingAdmin({ ...editingAdmin, name: e.target.value })} />
                <input type="email" placeholder="Email Address" className="input-field" required value={editingAdmin.email} onChange={e => setEditingAdmin({ ...editingAdmin, email: e.target.value })} />
                <div className="relative">
                  <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-dim)]" />
                  <input type="text" placeholder="Phone Number" className="input-field pl-12 input-with-icon" value={editingAdmin.phone} onChange={e => setEditingAdmin({ ...editingAdmin, phone: e.target.value })} />
                </div>
                <input type="password" placeholder="New Password (leave blank to keep current)" className="input-field" value={editingAdmin.password} onChange={e => setEditingAdmin({ ...editingAdmin, password: e.target.value })} />
                
                <select
                  className="input-field"
                  value={editingAdmin.locationId}
                  onChange={e => setEditingAdmin({ ...editingAdmin, locationId: e.target.value })}
                  disabled={!!currentLocId}
                  style={{ opacity: currentLocId ? 0.7 : 1, cursor: currentLocId ? 'not-allowed' : 'pointer' }}
                >
                  {!currentLocId && <option value="">All Locations (Global)</option>}
                  {locations
                    .filter(loc => currentLocId ? loc._id === currentLocId : true)
                    .map(loc => (
                    <option key={loc._id} value={loc._id}>{loc.city} ({loc.name})</option>
                  ))}
                </select>
              </div>

              {/* Pincodes Selection for Edit */}
              {editingAdmin?.locationId && (
                <div style={{ marginTop: '8px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px' }}>
                    Assigned Pincodes (Optional)
                  </label>
                  {loadingPincodes ? (
                    <div style={{ fontSize: '13px', color: 'var(--text-dim)' }}><Loader2 size={14} className="animate-spin inline mr-2" /> Fetching database pincodes...</div>
                  ) : availablePincodes.length === 0 ? (
                    <div style={{ fontSize: '13px', color: '#ef4444' }}>No pincodes found in this database.</div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '8px', maxHeight: '150px', overflowY: 'auto', padding: '4px' }}>
                      {availablePincodes.map(pc => {
                        const isSelected = editingAdmin.pincodes?.includes(pc.code);
                        return (
                          <div
                            key={pc.code}
                            onClick={() => {
                              const newPincodes = isSelected
                                ? editingAdmin.pincodes.filter(p => p !== pc.code)
                                : [...(editingAdmin.pincodes || []), pc.code];
                              setEditingAdmin({ ...editingAdmin, pincodes: newPincodes });
                            }}
                            style={{
                              padding: '10px',
                              borderRadius: '12px',
                              textAlign: 'center',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--glass-border)'}`,
                              background: isSelected ? 'var(--primary)' : 'var(--glass-bg)',
                              color: isSelected ? '#fff' : 'var(--text-main)',
                              transition: '0.2s'
                            }}
                          >
                            {pc.code}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', gap: '12px', marginTop: '12px' }}>
                <button type="button" onClick={() => setShowEdit(false)} className="btn-primary" style={{ flex: 1, background: 'var(--glass-bg)', color: 'var(--text-main)' }}>Cancel</button>
                <button type="submit" disabled={loading} className="btn-primary" style={{ flex: 2 }}>
                  {loading ? <Loader2 className="animate-spin" /> : 'Update Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPassword && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '400px', borderRadius: '32px', overflow: 'hidden' }}>
            <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '20px', fontWeight: 800 }}>Update Password</h3>
              <button onClick={() => setShowPassword(false)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={24} /></button>
            </div>
            <form onSubmit={handleChangePassword} style={{ padding: '32px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <input type="password" placeholder="Current Password" className="input-field" required value={passData.currentPassword} onChange={e => setPassData({ ...passData, currentPassword: e.target.value })} />
              <input type="password" placeholder="New Password" className="input-field" required value={passData.newPassword} onChange={e => setPassData({ ...passData, newPassword: e.target.value })} />
              <input type="password" placeholder="Confirm New Password" className="input-field" required value={passData.confirmPassword} onChange={e => setPassData({ ...passData, confirmPassword: e.target.value })} />
              <button type="submit" className="btn-primary" disabled={loading} style={{ marginTop: '12px' }}>
                {loading ? <Loader2 className="animate-spin" /> : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}
      {selectedSalesRep && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '860px', maxHeight: '88vh', borderRadius: '28px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '20px 28px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>{selectedSalesRep.name} — B2B Customers & Orders</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '4px 0 0' }}>{selectedSalesRep.email} {selectedSalesRep.phone ? `• ${selectedSalesRep.phone}` : ''}</p>
              </div>
              <button onClick={() => setSelectedSalesRep(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={22} /></button>
            </div>

            <div style={{ padding: '12px 28px', borderBottom: '1px solid var(--glass-border)', display: 'flex', gap: '10px' }}>
              <button
                onClick={() => setSalesRepTab('customers')}
                style={{
                  padding: '8px 16px', borderRadius: '10px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: 700,
                  background: salesRepTab === 'customers' ? 'var(--primary)' : 'var(--glass-bg)',
                  color: salesRepTab === 'customers' ? '#fff' : 'var(--text-main)',
                  display: 'flex', alignItems: 'center', gap: '6px'
                }}
              >
                <Building2 size={14} /> B2B Customers ({repCustomers.length})
              </button>
              <button
                onClick={() => setSalesRepTab('orders')}
                style={{
                  padding: '8px 16px', borderRadius: '10px', border: 'none', cursor: 'pointer', fontSize: '13px', fontWeight: 700,
                  background: salesRepTab === 'orders' ? 'var(--primary)' : 'var(--glass-bg)',
                  color: salesRepTab === 'orders' ? '#fff' : 'var(--text-main)',
                  display: 'flex', alignItems: 'center', gap: '6px'
                }}
              >
                <ShoppingBag size={14} /> B2B Orders ({repOrders.length})
              </button>
            </div>

            <div style={{ padding: '24px 28px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {loadingRepData ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-dim)' }}>
                  <Loader2 className="animate-spin inline mr-2" size={18} /> Loading sales data...
                </div>
              ) : salesRepTab === 'customers' ? (
                <>
                  {repCustomers.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-dim)', fontSize: '13px' }}>No B2B customers assigned to this sales executive yet.</div>
                  ) : (
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {repCustomers.map(cust => (
                        <div key={cust._id} style={{ padding: '14px 18px', borderRadius: '14px', border: '1px solid var(--glass-border)', background: 'var(--card-bg)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '14px' }}>{cust.businessName || cust.name} <span style={{ fontWeight: 500, fontSize: '12px', color: 'var(--text-dim)' }}>({cust.name})</span></div>
                            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>{cust.phone} {cust.email ? `• ${cust.email}` : ''}</div>
                            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>{[cust.address, cust.city, cust.state, cust.pincode].filter(Boolean).join(', ')}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : repOrders.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-dim)', fontSize: '13px' }}>No B2B orders placed by this sales executive yet.</div>
              ) : (
                <div style={{ display: 'grid', gap: '12px' }}>
                  {repOrders.map(ord => (
                    <div
                      key={ord._id}
                      onClick={() => setSelectedSalesOrder(ord)}
                      style={{ padding: '16px', borderRadius: '14px', border: '1px solid var(--glass-border)', background: 'var(--card-bg)', cursor: 'pointer' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ fontWeight: 800, fontSize: '14px' }}>
                          {ord.orderRef || `#${String(ord._id).slice(-6).toUpperCase()}`} — {ord.customerDetails?.businessName || ord.userId?.businessName || ord.userId?.name || ord.shippingAddress?.name || 'Customer'}
                        </div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#10b981' }}>₹{Number(ord.totalAmount || 0).toLocaleString('en-IN')}</span>
                          <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '6px', background: 'var(--glass-bg)' }}>{ord.orderStatus}</span>
                          <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--primary)' }}>View →</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: 'var(--text-dim)' }}>
                        {(ord.items || []).map((it, i) => (
                          <div key={i}>
                            • <strong style={{ color: 'var(--text-main)' }}>{it.name}</strong> × {it.quantity} {it.variantSize ? `(${it.variantSize})` : ''}
                            {it.note ? <span style={{ color: '#f59e0b', marginLeft: '8px' }}>Note: {it.note}</span> : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Individual Sales Order Detail Modal */}
      {selectedSalesOrder && (() => {
        const ord = selectedSalesOrder;
        const exec = ord.salesExecutive || admins.find(a => a._id === ord.salesAssociateId) || {};
        const cust = ord.customerDetails || {};
        const ship = ord.shippingAddress || {};
        const items = Array.isArray(ord.items) ? ord.items : [];
        const totalProds = ord.totalProducts ?? items.length;
        const totalQty = ord.totalQuantity ?? items.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
        const branchLabel = exec.branchName || (exec.locationId ? (exec.locationId.city || exec.locationId.name) : 'Global');
        const pincodeList = Array.isArray(exec.pincodes) && exec.pincodes.length > 0 ? exec.pincodes.join(', ') : 'None';

        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '24px' }}>
            <div className="glass-card" style={{ width: '100%', maxWidth: '920px', maxHeight: '90vh', borderRadius: '28px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '20px 28px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0 }}>
                    Sales Order {ord.orderRef || `#${String(ord._id).slice(-6).toUpperCase()}`}
                  </h3>
                  <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '4px 0 0' }}>
                    Order ID: {ord._id} • {ord.createdAt ? new Date(ord.createdAt).toLocaleString('en-IN') : ''}
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {currentUser.role !== 'sales' && (
                    <button
                      onClick={() => handleDeleteSalesOrder(ord._id)}
                      disabled={updatingOrderAction}
                      style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Trash2 size={14} /> Delete Order
                    </button>
                  )}
                  <button onClick={() => setSelectedSalesOrder(null)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><X size={22} /></button>
                </div>
              </div>

              <div style={{ padding: '24px 28px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                  {/* A. Sales Executive Details */}
                  <div style={{ padding: '16px', borderRadius: '16px', border: '1px solid var(--glass-border)', background: 'var(--card-bg)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', marginBottom: '10px' }}>Sales Executive Details</div>
                    <div style={{ fontSize: '13px', display: 'grid', gap: '4px' }}>
                      <div><strong>Name:</strong> {exec.name || 'N/A'}</div>
                      <div><strong>ID:</strong> <code style={{ fontSize: '11px' }}>{exec._id || ord.salesAssociateId || 'N/A'}</code></div>
                      <div><strong>Assigned Branch:</strong> {branchLabel}</div>
                      <div><strong>Assigned Pincodes:</strong> {pincodeList}</div>
                    </div>
                  </div>

                  {/* B. Customer Details */}
                  <div style={{ padding: '16px', borderRadius: '16px', border: '1px solid var(--glass-border)', background: 'var(--card-bg)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', marginBottom: '10px' }}>Customer & Delivery Details</div>
                    <div style={{ fontSize: '13px', display: 'grid', gap: '4px' }}>
                      <div><strong>Customer Name:</strong> {cust.name || ship.name || ord.userId?.name || 'N/A'}</div>
                      <div><strong>Business / Shop:</strong> {cust.businessName || ord.userId?.businessName || 'N/A'}</div>
                      <div><strong>Phone:</strong> {cust.phone || ship.phone || ord.userId?.phone || 'N/A'}</div>
                      <div><strong>Email:</strong> {cust.email || ord.userId?.email || 'N/A'}</div>
                      <div><strong>Address:</strong> {cust.address || ship.address || 'N/A'}</div>
                      <div><strong>City / State / Pincode:</strong> {[cust.city || ship.city, cust.state || ship.state, cust.pincode || ship.pincode].filter(Boolean).join(', ') || 'N/A'}</div>
                    </div>
                  </div>

                  {/* D. Order & Payment Details */}
                  <div style={{ padding: '16px', borderRadius: '16px', border: '1px solid var(--glass-border)', background: 'var(--card-bg)' }}>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', marginBottom: '10px' }}>Order, Payment & Delivery</div>
                    <div style={{ fontSize: '13px', display: 'grid', gap: '4px' }}>
                      <div><strong>Order Status:</strong> {ord.orderStatus}</div>
                      <div><strong>Delivery Status:</strong> {ord.deliveryStatus || ord.orderStatus}{ord.deliveredAt ? ` (${new Date(ord.deliveredAt).toLocaleString('en-IN')})` : ''}</div>
                      <div><strong>Payment Method:</strong> {ord.paymentMethod || 'COD'}</div>
                      <div><strong>Payment Status:</strong> {ord.paymentStatus || 'Pending'}</div>
                      <div><strong>Total Products / Qty:</strong> {totalProds} / {totalQty}</div>
                      <div><strong>Total Amount:</strong> <span style={{ color: '#10b981', fontWeight: 800 }}>₹{Number(ord.totalAmount || 0).toLocaleString('en-IN')}</span></div>
                    </div>
                  </div>
                </div>

                {/* Admin Management Controls for Sales Orders */}
                {currentUser.role !== 'sales' && !['Delivered', 'Cancelled', 'Returned'].includes(ord.orderStatus) && (
                  <div style={{ padding: '16px', borderRadius: '16px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg)', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      {ord.orderStatus === 'Pending' && (
                        <button
                          onClick={() => handleSalesOrderStatusUpdate(ord._id, 'Packed')}
                          disabled={updatingOrderAction}
                          className="btn-primary"
                          style={{ padding: '8px 14px', fontSize: '12px' }}
                        >
                          Mark Packed
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <select
                        className="input-field"
                        value={selectedDriverId}
                        onChange={e => setSelectedDriverId(e.target.value)}
                        style={{ minWidth: '200px', padding: '8px 12px', fontSize: '12px' }}
                      >
                        <option value="">Select Driver to Dispatch...</option>
                        {drivers.map(d => (
                          <option key={d._id} value={d._id}>{d.name} ({d.phone || d.vehicleNo || 'Driver'})</option>
                        ))}
                      </select>
                      <button
                        onClick={() => handleAssignSalesOrderDriver(ord._id)}
                        disabled={updatingOrderAction || !selectedDriverId}
                        className="btn-primary"
                        style={{ padding: '8px 14px', fontSize: '12px', background: '#10b981' }}
                      >
                        Assign Driver & Ship
                      </button>
                    </div>
                  </div>
                )}

                {/* C. Product Details */}
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '10px' }}>
                    Product Details ({items.length})
                  </div>
                  <div style={{ display: 'grid', gap: '10px' }}>
                    {items.map((item, idx) => {
                      const unitPrice = Number(item.price || item.unitCustomerPrice || 0);
                      const qty = Number(item.quantity || 1);
                      const lineTotal = Number(item.finalCustomerAmount || (unitPrice * qty));
                      return (
                        <div key={idx} style={{ padding: '14px 16px', borderRadius: '14px', border: '1px solid var(--glass-border)', background: 'var(--card-bg)', display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
                          <img
                            src={resolveProductImage(item)}
                            alt={item.name}
                            onError={(e) => { e.currentTarget.src = 'https://placehold.co/64x64/6366f1/ffffff?text=Item'; }}
                            style={{ width: '56px', height: '56px', borderRadius: '10px', objectFit: 'cover', border: '1px solid var(--glass-border)' }}
                          />
                          <div style={{ flex: 1, minWidth: '200px' }}>
                            <div style={{ fontWeight: 700, fontSize: '14px' }}>{item.name}</div>
                            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>
                              Size / Variant: <strong style={{ color: 'var(--text-main)' }}>{item.variantSize || item.sizeName || 'Standard'}</strong> • Qty: <strong style={{ color: 'var(--text-main)' }}>{qty}</strong> • Unit Price: ₹{unitPrice.toLocaleString('en-IN')}
                            </div>
                            {item.note && (
                              <div style={{ marginTop: '6px', padding: '6px 10px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.25)', fontSize: '12px', color: '#f59e0b' }}>
                                Note: <span style={{ color: 'var(--text-main)' }}>{item.note}</span>
                              </div>
                            )}
                          </div>
                          <div style={{ textAlign: 'right', fontWeight: 800, fontSize: '15px', color: '#10b981' }}>
                            ₹{lineTotal.toLocaleString('en-IN')}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default Sales;
