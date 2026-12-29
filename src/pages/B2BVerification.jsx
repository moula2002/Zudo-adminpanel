import toast from 'react-hot-toast';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api, { getImageUrl } from '../utils/api';
import * as XLSX from 'xlsx';
import { getFullUrl } from '../utils/media_utils';
import { 
  Users, 
  FileText, 
  Check, 
  X, 
  Loader2, 
  ExternalLink,
  ShieldCheck,
  Building2,
  Mail,
  Phone,
  Download,
  XCircle,
  Ban,
  CheckCircle2,
  Trash2,
  Image,
  Pencil
} from 'lucide-react';

const B2BVerification = () => {
  const [pendingUsers, setPendingUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [modalState, setModalState] = useState({ isOpen: false, type: '', user: null });
  const [selectedPdf, setSelectedPdf] = useState(null);
  const [activeTab, setActiveTab] = useState('Pending');
  const [showImageModal, setShowImageModal] = useState(null);
  const [counts, setCounts] = useState({ pending: 0, verified: 0 });
  const [toastMessage, setToastMessage] = useState('');
  const [editingPhoneUser, setEditingPhoneUser] = useState(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);

  const location = localStorage.getItem('zudo_admin_location') || localStorage.getItem('zudo_admin_db_name');
  const headers = useMemo(() => location ? { 'x-location': location } : undefined, [location]);

  const getDisplayPhone = (user) => {
    return user?.phone || user?.mobile || user?.phoneNumber || user?.contactNumber || user?.savedAddresses?.find(a => a && a.phone)?.phone || user?.savedAddresses?.[0]?.phone || 'N/A';
  };

  const openEditPhoneModal = (user) => {
    setEditingPhoneUser(user);
    const existing = getDisplayPhone(user);
    setPhoneInput(existing === 'N/A' ? '' : existing);
  };

  const handleSavePhone = async (e) => {
    if (e) e.preventDefault();
    if (!editingPhoneUser) return;
    setSavingPhone(true);
    try {
      await api.put(`/auth/users/${editingPhoneUser._id}`, { phone: phoneInput.trim() }, { headers });
      toast.success('Mobile number updated successfully!');
      setEditingPhoneUser(null);
      fetchPendingUsers();
    } catch (err) {
      toast.error('Failed to update mobile number');
    } finally {
      setSavingPhone(false);
    }
  };

  const fetchPendingUsers = useCallback(async (signal) => {
    setLoading(true);
    try {
      const config = { headers, signal, skipCache: true };
      const [pendingRes, verifiedRes] = await Promise.all([
        api.get('/auth/b2b-pending', config),
        api.get('/auth/b2b-verified', config)
      ]);
      if (signal?.aborted) return;
      setPendingUsers(activeTab === 'Pending' ? pendingRes.data : verifiedRes.data);
      setCounts({ pending: pendingRes.data.length, verified: verifiedRes.data.length });
    } catch (err) {
      if (signal?.aborted) return;
      setPendingUsers([]);
      setCounts({ pending: 0, verified: 0 });
      toast.error(err.response?.data?.message || 'Failed to load B2B applications');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [activeTab, headers]);

  useEffect(() => {
    const controller = new AbortController();
    fetchPendingUsers(controller.signal);
    return () => controller.abort();
  }, [fetchPendingUsers]);

  const openModal = (type, user) => {
    setModalState({ isOpen: true, type, user });
  };

  const confirmAction = async () => {
    const { type, user } = modalState;
    if (!user) return;
    
    setActionLoading(user._id);
    setModalState({ isOpen: false, type: '', user: null });

    try {
      if (type === 'verify') {
        await api.put(`/auth/verify-b2b/${user._id}`, undefined, { headers });
        setToastMessage('Business verified successfully! Notification sent.');
      } else if (type === 'reject') {
        await api.put(`/auth/reject-b2b/${user._id}`, undefined, { headers });
        setToastMessage('Business rejected successfully! Notification sent.');
      } else if (type === 'block') {
        await api.put(`/auth/block-b2b/${user._id}`, undefined, { headers });
        setToastMessage('Business blocked successfully! Notification sent.');
      } else if (type === 'delete') {
        await api.delete(`/auth/users/${user._id}`, { headers });
        setToastMessage('Business deleted successfully!');
      }
      fetchPendingUsers();
      setTimeout(() => setToastMessage(''), 3000);
    } catch (err) {
      toast.error(`Failed to ${type} user`);
    } finally {
      setActionLoading(null);
    }
  };


  const openPdfModal = (path) => {
    setSelectedPdf(getImageUrl(path));
  };

  const downloadFile = (url) => {
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', url.split('/').pop());
    link.setAttribute('target', '_blank');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExport = () => {
    if (!pendingUsers || pendingUsers.length === 0) {
      toast.error(`No B2B ${activeTab.toLowerCase()} applications to export!`);
      return;
    }

    const mappedData = pendingUsers.map(user => ({
      "User ID": user._id,
      "Business Name": user.businessName,
      "Owner Name": user.name,
      "Role": user.role,
      "GST Number": user.gstNumber || 'N/A',
      "PAN Number": user.panNumber || 'N/A',
      "Aadhaar Number": user.aadhaarNumber || 'N/A',
      "Email": user.email,
      "Phone": getDisplayPhone(user),
      "Business Address": user.businessAddress || 'N/A',
      "Applied Date": new Date(user.createdAt).toLocaleDateString(),
      "Verification Status": activeTab === 'Pending' ? 'PENDING REVIEW' : 'VERIFIED'
    }));

    const ws = XLSX.utils.json_to_sheet(mappedData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `${activeTab} Applications`);
    XLSX.writeFile(wb, `Zudo_B2B_Verification_${activeTab}_Applications.xlsx`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div>
          <h3 style={{ fontSize: '18px', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldCheck size={20} />
            B2B Identity Management
          </h3>
        </div>
        <button
          onClick={handleExport}
          className="btn-primary"
          style={{
            background: 'var(--glass-bg)',
            color: 'var(--text-main)',
            border: '1px solid var(--glass-border)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <Download size={18} />
          <span>Export {activeTab} Applications</span>
        </button>
      </div>

      {toastMessage && (
        <div style={{ padding: '16px', background: 'rgba(34, 197, 94, 0.1)', border: '1px solid #22c55e', color: '#22c55e', borderRadius: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CheckCircle2 size={18} /> {toastMessage}
        </div>
      )}

      <div style={{ display: 'flex', gap: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '12px' }}>
        {['Pending', 'Verified'].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              background: 'transparent', border: 'none', color: activeTab === tab ? '#6366f1' : '#64748b',
              fontSize: '14px', fontWeight: 700, cursor: 'pointer', padding: '8px 16px',
              borderBottom: activeTab === tab ? '2px solid #6366f1' : 'none', transition: '0.3s',
              display: 'flex', alignItems: 'center', gap: '8px'
            }}
          >
            {tab} Applications
            <span style={{ 
              fontSize: '10px', background: activeTab === tab ? 'rgba(99, 102, 241, 0.1)' : 'rgba(255,255,255,0.05)', 
              padding: '2px 8px', borderRadius: '6px', color: activeTab === tab ? '#6366f1' : '#94a3b8' 
            }}>
              {tab === 'Pending' ? counts.pending : counts.verified}
            </span>
          </button>
        ))}
      </div>

      <div className="glass-card" style={{ borderRadius: '24px', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', background: 'var(--card-bg)' }}>
              <th style={{ padding: '16px 24px', color: 'var(--text-dim)', fontWeight: 600 }}>Business Info</th>
              <th style={{ padding: '16px 24px', color: 'var(--text-dim)', fontWeight: 600 }}>Documents</th>
              <th style={{ padding: '16px 24px', color: 'var(--text-dim)', fontWeight: 600 }}>ID Credentials</th>
              <th style={{ padding: '16px 24px', color: 'var(--text-dim)', fontWeight: 600 }}>Created At</th>
              <th style={{ padding: '16px 24px', color: 'var(--text-dim)', fontWeight: 600 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="5" style={{ padding: '48px', textAlign: 'center' }}>
                  <Loader2 className="animate-spin" style={{ margin: '0 auto', color: '#6366f1' }} />
                </td>
              </tr>
            ) : pendingUsers.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-dim)' }}>
                  No {activeTab.toLowerCase()} B2B users found
                </td>
              </tr>
            ) : pendingUsers.map((user) => (
              <tr key={user._id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }} className="hover:bg-white/2">
                <td style={{ padding: '20px 24px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      {user.storePic && (
                        <img 
                          src={getImageUrl(user.storePic)} 
                          alt="Store" 
                          style={{ width: '48px', height: '48px', borderRadius: '12px', objectFit: 'cover', border: '1px solid var(--glass-border)' }}
                        />
                      )}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: 'var(--text-main)' }}>
                          <Building2 size={16} color="#6366f1" />
                          {user.businessName}
                          <span style={{ 
                            fontSize: '10px', background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', 
                            padding: '2px 8px', borderRadius: '6px', textTransform: 'uppercase', marginLeft: '4px' 
                          }}>
                            {user.role}
                          </span>
                        </div>
                        <div style={{ fontSize: '13px', color: 'var(--text-dim)' }}>{user.name} (Owner)</div>
                        {user.gstNumber && (
                          <div style={{ fontSize: '11px', color: '#22c55e', fontWeight: 600 }}>GST: {user.gstNumber}</div>
                        )}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-dim)' }}>
                          <Mail size={12} /> {user.email}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-dim)' }}>
                          <Phone size={12} style={{ color: (user.phone || user.savedAddresses?.find(a => a?.phone)?.phone) ? '#22c55e' : 'inherit' }} />
                          <span style={{ fontWeight: (user.phone || user.savedAddresses?.find(a => a?.phone)?.phone) ? 600 : 400, color: (user.phone || user.savedAddresses?.find(a => a?.phone)?.phone) ? 'var(--text-main)' : 'var(--text-dim)' }}>
                            {getDisplayPhone(user)}
                          </span>
                          <button
                            onClick={() => openEditPhoneModal(user)}
                            title="Edit Mobile Number"
                            style={{
                              background: 'rgba(99, 102, 241, 0.1)',
                              border: 'none',
                              color: '#6366f1',
                              cursor: 'pointer',
                              padding: '2px 5px',
                              borderRadius: '4px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              marginLeft: '4px',
                              transition: 'all 0.2s'
                            }}
                          >
                            <Pencil size={10} />
                          </button>
                        </div>
                      </div>
                    </div>
                </td>
                <td style={{ padding: '20px 24px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {user.gstPdf && (
                      <button 
                        onClick={() => openPdfModal(user.gstPdf)}
                        style={{ 
                          display: 'flex', alignItems: 'center', gap: '6px', 
                          background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1',
                          padding: '4px 10px', borderRadius: '8px', border: 'none',
                          fontSize: '11px', cursor: 'pointer', fontWeight: 600
                        }}
                      >
                        <FileText size={14} /> GST Doc
                      </button>
                    )}
                    {user.panPdf && (
                      <button 
                        onClick={() => openPdfModal(user.panPdf)}
                        style={{ 
                          display: 'flex', alignItems: 'center', gap: '6px', 
                          background: 'rgba(236, 72, 153, 0.1)', color: '#ec4899',
                          padding: '4px 10px', borderRadius: '8px', border: 'none',
                          fontSize: '11px', cursor: 'pointer', fontWeight: 600
                        }}
                      >
                        <FileText size={14} /> PAN Doc
                      </button>
                    )}
                    {user.storePic && (
                      <button 
                        onClick={() => setShowImageModal(user.storePic)}
                        style={{ 
                          display: 'flex', alignItems: 'center', gap: '6px', 
                          background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e',
                          padding: '4px 10px', borderRadius: '8px', border: 'none',
                          fontSize: '11px', cursor: 'pointer', fontWeight: 600
                        }}
                      >
                        <ExternalLink size={14} /> Store Pic
                      </button>
                    )}
                  </div>
                </td>
                <td style={{ padding: '20px 24px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
                    <div style={{ color: 'var(--text-dim)', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <span>GST:</span>
                      <span style={{ color: 'var(--text-main)', fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.5px' }}>{user.gstNumber || 'N/A'}</span>
                    </div>
                    <div style={{ color: 'var(--text-dim)', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <span>PAN:</span>
                      <span style={{ color: 'var(--text-main)', fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.5px' }}>{user.panNumber || 'N/A'}</span>
                    </div>
                    <div style={{ color: 'var(--text-dim)', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <span>Aadhaar:</span>
                      <span style={{ color: 'var(--text-main)', fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.5px' }}>{user.aadhaarNumber || 'N/A'}</span>
                    </div>
                    {user.businessAddress && (
                      <div style={{ color: 'var(--text-dim)', fontSize: '11px', marginTop: '4px', borderTop: '1px solid var(--glass-border)', paddingTop: '4px' }}>
                        📍 {user.businessAddress}
                      </div>
                    )}
                  </div>
                </td>
                <td style={{ padding: '20px 24px', color: 'var(--text-dim)', fontSize: '13px' }}>
                  {new Date(user.createdAt).toLocaleDateString()}
                </td>
                {activeTab === 'Pending' ? (
                  <td style={{ padding: '20px 24px' }}>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button 
                        onClick={() => openModal('verify', user)}
                        disabled={actionLoading === user._id}
                        title="Verify"
                        style={{ 
                          width: '36px', height: '36px', borderRadius: '10px', border: 'none',
                          background: '#22c55e', color: 'var(--text-main)', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}
                      >
                        {actionLoading === user._id ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                      </button>
                      <button 
                        onClick={() => openModal('reject', user)}
                        disabled={actionLoading === user._id}
                        title="Reject"
                        style={{ 
                          width: '36px', height: '36px', borderRadius: '10px', border: 'none',
                          background: '#ef4444', color: 'var(--text-main)', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}
                      >
                        {actionLoading === user._id ? <Loader2 size={18} className="animate-spin" /> : <X size={18} />}
                      </button>
                      <button 
                        onClick={() => openModal('delete', user)}
                        disabled={actionLoading === user._id}
                        title="Delete Business"
                        style={{ 
                          width: '36px', height: '36px', borderRadius: '10px', border: 'none',
                          background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}
                      >
                        {actionLoading === user._id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                      </button>
                    </div>
                  </td>
                ) : (
                  <td style={{ padding: '20px 24px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span style={{ 
                        padding: '6px 12px', borderRadius: '10px', fontSize: '11px', fontWeight: 800,
                        background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', textTransform: 'uppercase',
                        display: 'inline-flex', alignItems: 'center', gap: '4px'
                      }}>
                        <Check size={14} /> Verified
                      </span>
                      <button 
                        onClick={() => openModal('block', user)}
                        disabled={actionLoading === user._id}
                        title="Block Business"
                        style={{ 
                          width: '36px', height: '36px', borderRadius: '10px', border: 'none',
                          background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}
                      >
                        {actionLoading === user._id ? <Loader2 size={16} className="animate-spin" /> : <Ban size={16} />}
                      </button>
                      <button 
                        onClick={() => openModal('delete', user)}
                        disabled={actionLoading === user._id}
                        title="Delete Business"
                        style={{ 
                          width: '36px', height: '36px', borderRadius: '10px', border: 'none',
                          background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}
                      >
                        {actionLoading === user._id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Image Viewer Modal */}
      {showImageModal && (
        <div 
          onClick={() => setShowImageModal(null)}
          style={{ 
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, 
            background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
            padding: '40px'
          }}
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            style={{ 
              width: '100%', maxWidth: '1000px', height: '100%', 
              display: 'flex', flexDirection: 'column', gap: '16px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ color: '#fff', fontSize: '20px', fontWeight: 700 }}>Store Picture Preview</h3>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button 
                  onClick={() => downloadFile(getImageUrl(showImageModal))}
                  style={{ 
                    padding: '10px 20px', borderRadius: '12px', border: 'none', 
                    background: '#6366f1', color: '#fff', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600
                  }}
                >
                  <Download size={18} /> Download
                </button>
                <button 
                  onClick={() => setShowImageModal(null)}
                  style={{ 
                    padding: '10px', borderRadius: '12px', border: 'none', 
                    background: 'rgba(239, 68, 68, 0.2)', border: '1px solid rgba(239, 68, 68, 0.4)', color: '#ef4444', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}
                  title="Close Preview"
                >
                  <XCircle size={24} />
                </button>
              </div>
            </div>
            
            <div style={{ flex: 1, background: '#000', borderRadius: '20px', overflow: 'hidden', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
              <img 
                src={getImageUrl(showImageModal)} 
                alt="Store Picture" 
                style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: '12px' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* PDF Viewer Modal */}
      {selectedPdf && (
        <div style={{ 
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, 
          background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(8px)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
          padding: '40px'
        }}>
          <div style={{ 
            width: '100%', maxWidth: '1000px', height: '100%', 
            display: 'flex', flexDirection: 'column', gap: '16px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ color: '#fff', fontSize: '20px', fontWeight: 700 }}>Document Preview</h3>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button 
                  onClick={() => downloadFile(selectedPdf)}
                  style={{ 
                    padding: '10px 20px', borderRadius: '12px', border: 'none', 
                    background: '#6366f1', color: '#fff', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600
                  }}
                >
                  <Download size={18} /> Download
                </button>
                <button 
                  onClick={() => setSelectedPdf(null)}
                  style={{ 
                    padding: '10px', borderRadius: '12px', border: 'none', 
                    background: 'rgba(239, 68, 68, 0.2)', border: '1px solid rgba(239, 68, 68, 0.4)', color: '#ef4444', cursor: 'pointer'
                  }}
                >
                  <XCircle size={24} />
                </button>
              </div>
            </div>
            
            <div style={{ flex: 1, background: '#fff', borderRadius: '20px', overflow: 'hidden', position: 'relative' }}>
              <iframe 
                src={selectedPdf} 
                style={{ width: '100%', height: '100%', border: 'none' }}
                title="PDF Viewer"
              />
            </div>
          </div>
        </div>
      )}

      {/* Universal Action Modal */}
      {modalState.isOpen && modalState.user && (
        <div style={{ 
          position: 'fixed', inset: 0, 
          background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 
        }}>
          <div style={{ 
            background: 'var(--card-bg)', padding: '24px', borderRadius: '24px',
            border: '1px solid var(--glass-border)', width: '400px', maxWidth: '90%',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', textAlign: 'center'
          }}>
            <div style={{ 
              width: '48px', height: '48px', borderRadius: '24px', 
              background: modalState.type === 'verify' ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px',
              color: modalState.type === 'verify' ? '#22c55e' : '#ef4444'
            }}>
              {modalState.type === 'verify' && <Check size={24} />}
              {modalState.type === 'reject' && <X size={24} />}
              {modalState.type === 'block' && <Ban size={24} />}
              {modalState.type === 'delete' && <Trash2 size={24} />}
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '8px', textTransform: 'capitalize' }}>
              {modalState.type} Business Account?
            </h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '14px', marginBottom: '24px', lineHeight: '1.5' }}>
              {modalState.type === 'verify' && `Are you sure you want to verify `}
              {modalState.type === 'reject' && `Are you sure you want to reject `}
              {modalState.type === 'block' && `Are you sure you want to block `}
              {modalState.type === 'delete' && `Are you sure you want to permanently delete `}
              <strong>{modalState.user.businessName}</strong>? 
              {modalState.type === 'block' && ' They will lose access to B2B features.'}
              {modalState.type === 'delete' && ' This action cannot be undone.'}
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button 
                onClick={() => setModalState({ isOpen: false, type: '', user: null })}
                style={{ 
                  flex: 1, padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)',
                  background: 'transparent', color: 'var(--text-main)', fontWeight: 600, cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button 
                onClick={confirmAction}
                style={{ 
                  flex: 1, padding: '12px', borderRadius: '12px', border: 'none',
                  background: modalState.type === 'verify' ? '#22c55e' : '#ef4444', 
                  color: modalState.type === 'verify' ? 'var(--text-main)' : '#fff', 
                  fontWeight: 600, cursor: 'pointer', textTransform: 'capitalize'
                }}
              >
                {modalState.type}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Edit Phone Modal */}
      {editingPhoneUser && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            background: 'var(--card-bg, #1e1e2d)',
            border: '1px solid var(--glass-border, rgba(255,255,255,0.1))',
            borderRadius: '20px',
            width: '100%',
            maxWidth: '440px',
            padding: '24px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(99, 102, 241, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6366f1' }}>
                  <Phone size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>Update Mobile Number</h3>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{editingPhoneUser.businessName || editingPhoneUser.name}</div>
                </div>
              </div>
              <button 
                onClick={() => setEditingPhoneUser(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSavePhone} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-dim)', marginBottom: '6px', fontWeight: 600 }}>
                  Mobile / Phone Number
                </label>
                <div style={{ position: 'relative' }}>
                  <Phone size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Enter 10-digit mobile number"
                    autoFocus
                    style={{
                      width: '100%',
                      padding: '12px 14px 12px 38px',
                      borderRadius: '12px',
                      background: 'rgba(255, 255, 255, 0.05)',
                      border: '1px solid var(--glass-border, rgba(255,255,255,0.1))',
                      color: 'var(--text-main)',
                      fontSize: '14px',
                      fontWeight: 600,
                      outline: 'none'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button
                  type="button"
                  onClick={() => setEditingPhoneUser(null)}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '10px',
                    border: '1px solid var(--glass-border, rgba(255,255,255,0.1))',
                    background: 'transparent',
                    color: 'var(--text-dim)',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: 600
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPhone}
                  style={{
                    padding: '10px 20px',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#6366f1',
                    color: '#fff',
                    cursor: savingPhone ? 'not-allowed' : 'pointer',
                    fontSize: '13px',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)'
                  }}
                >
                  {savingPhone ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  Save Mobile Number
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default B2BVerification;
