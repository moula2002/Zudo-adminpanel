import toast from 'react-hot-toast';
import React, { useState, useEffect } from 'react';
import api, { clearApiCache } from '../utils/api';
import { getFullUrl } from '../utils/media_utils';
import { User, Mail, Shield, UserCheck, ShieldAlert, FileText, ShoppingBag, MessageSquare, ExternalLink, Search, Loader2, Calendar, Edit, Trash2, Ban, Download } from 'lucide-react';
import * as XLSX from 'xlsx';
import { useSocket } from '../context/SocketContext';


const Users = () => {
  const user = JSON.parse(localStorage.getItem('zudo_admin_user') || '{}');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(user.targetSegment && user.targetSegment !== 'Both' ? user.targetSegment.toLowerCase() : 'b2b');
  const [searchTerm, setSearchTerm] = useState('');
  const { refreshFlag } = useSocket();
  
  const [editingUser, setEditingUser] = useState(null);
  const [editFormData, setEditFormData] = useState({ name: '', email: '', phone: '', password: '' });
  const [confirmActionModal, setConfirmActionModal] = useState(null);
  const [actionSubmitting, setActionSubmitting] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, [refreshFlag]);

  const fetchUsers = async () => {
    try {
      const { data } = await api.get('/auth/users');
      setUsers(data);
    } catch (error) {
      console.error('Error fetching users:', error);
    } finally {
      setLoading(false);
    }
  };

  const viewDocuments = (user) => {

    const gstUrl = getFullUrl(user.gstPdf);
    const panUrl = getFullUrl(user.panPdf);

    if (gstUrl) window.open(gstUrl, '_blank');
    if (panUrl) window.open(panUrl, '_blank');
  };

  const handleEdit = (user) => {
    setEditingUser(user);
    setEditFormData({ name: user.name || '', email: user.email || '', phone: user.phone || '', password: '' });
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/auth/users/${editingUser._id}`, editFormData);
      setEditingUser(null);
      fetchUsers();
    } catch (error) {
      console.error('Error updating user:', error);
      toast.error(error.response?.data?.message || 'Error updating user');
    }
  };

  const handleDelete = (targetUserOrId) => {
    const targetUser = typeof targetUserOrId === 'object'
      ? targetUserOrId
      : users.find(u => u._id === targetUserOrId) || { _id: targetUserOrId };
    if (!targetUser?._id || actionSubmitting) return;
    setConfirmActionModal({ type: 'delete', user: targetUser });
  };

  const handleToggleBlock = (targetUserOrId, isBlocked) => {
    const targetUser = typeof targetUserOrId === 'object'
      ? targetUserOrId
      : users.find(u => u._id === targetUserOrId) || { _id: targetUserOrId, isBlocked };
    if (!targetUser?._id || actionSubmitting) return;
    setConfirmActionModal({
      type: targetUser.isBlocked ? 'unblock' : 'block',
      user: targetUser,
    });
  };

  const executeConfirmAction = async () => {
    if (!confirmActionModal?.user?._id || actionSubmitting) return;
    const { type, user: targetUser } = confirmActionModal;
    setActionSubmitting(true);
    try {
      if (type === 'delete') {
        await api.delete(`/auth/users/${targetUser._id}`);
        clearApiCache('/auth/users');
        setUsers(prev => prev.filter(u => u._id !== targetUser._id));
        toast.success(`User "${targetUser.name || targetUser.email || 'Account'}" deleted successfully!`);
      } else {
        await api.put(`/auth/users/${targetUser._id}/block`);
        clearApiCache('/auth/users');
        toast.success(`User "${targetUser.name || targetUser.email || 'Account'}" ${type === 'unblock' ? 'unblocked' : 'blocked'} successfully!`);
      }
      setConfirmActionModal(null);
      fetchUsers();
    } catch (error) {
      console.error('Error performing user action:', error);
      toast.error(error.response?.data?.message || `Error ${type === 'delete' ? 'deleting' : 'updating'} user`);
    } finally {
      setActionSubmitting(false);
    }
  };

  const filteredUsers = users.filter(user =>
    user.role?.toLowerCase() === activeTab.toLowerCase() &&
    (user.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email?.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const exportUsers = () => {
    const exportData = filteredUsers.map(user => {
      const addressString = user.address?.street || (typeof user.address === 'string' ? user.address : 'N/A');
      return {
        'Customer ID': user._id,
        'Name': user.name || 'N/A',
        'Mobile Number': user.phone || user.savedAddresses?.find(a => a?.phone)?.phone || 'N/A',
        'Email Address': user.email || 'N/A',
        'Profile Image': user.profilePicture ? getFullUrl(user.profilePicture) : 'N/A',
        'Gender': user.gender || 'N/A',
        'Date of Birth': user.dob ? new Date(user.dob).toLocaleDateString() : 'N/A',
        'Address': addressString,
        'City': user.address?.city || user.city || 'N/A',
        'State': user.address?.state || user.state || 'N/A',
        'Country': user.address?.country || user.country || 'N/A',
        'Pincode': user.address?.pincode || user.address?.zip || user.pincode || 'N/A',
        'Registration Date': user.createdAt ? new Date(user.createdAt).toLocaleString() : 'N/A',
        'Last Login': user.lastLogin ? new Date(user.lastLogin).toLocaleString() : 'N/A',
        'Account Status': user.isBlocked ? 'Blocked' : 'Active',
        'Wallet Balance': user.walletBalance || 0,
        'Reward Points': user.rewardPoints || 0,
        'Total Orders': user.totalOrders || 0,
        'Total Spending': user.totalSpending || 0,
        'Referral Details': user.referredBy ? `Referred by ${user.referredBy}` : (user.referralCode || 'N/A'),
        'Preferred Location': user.preferredLocation || 'N/A',
        'Business Name': user.businessName || 'N/A',
        'GST Number': user.gstNumber || 'N/A',
        'Role/Type': user.role || 'N/A',
        'Verified': user.isVerified ? 'YES' : 'NO'
      };
    });
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Customer Details");
    XLSX.writeFile(wb, "Zudo_Customer_Details_Report.xlsx");
  };


  if (loading) return (
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '60vh', gap: '16px' }}>
      <Loader2 className="animate-spin" style={{ color: 'var(--primary)' }} size={40} />
      <div style={{ color: 'var(--text-dim)', fontWeight: 500 }}>Loading User Directory...</div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ position: 'relative', width: '300px' }}>
          <Search size={18} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-dim)' }} />
          <input
            type="text"
            placeholder="Search users..."
            className="input-field"
            style={{ paddingLeft: '40px', paddingBottom: '10px', paddingTop: '10px' }}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button onClick={exportUsers} className="btn-primary" style={{ background: 'var(--glass-bg)', color: 'var(--text-main)', border: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Download size={18} /> Export
          </button>
          {(!user.targetSegment || user.targetSegment === 'Both') && (
            <div style={{ display: 'flex', background: 'var(--glass-bg)', padding: '4px', borderRadius: '16px', border: '1px solid var(--glass-border)' }}>
              <button
                onClick={() => setActiveTab('b2b')}
                style={{
                  padding: '8px 20px', borderRadius: '12px', fontSize: '13px', fontWeight: 700, border: 'none', cursor: 'pointer', transition: '0.3s',
                  background: activeTab === 'b2b' ? '#f59e0b' : 'transparent',
                  color: activeTab === 'b2b' ? 'white' : 'var(--text-dim)'
                }}
              >
                Business (B2B)
              </button>
              <button
                onClick={() => setActiveTab('b2c')}
                style={{
                  padding: '8px 20px', borderRadius: '12px', fontSize: '13px', fontWeight: 700, border: 'none', cursor: 'pointer', transition: '0.3s',
                  background: activeTab === 'b2c' ? 'var(--primary)' : 'transparent',
                  color: activeTab === 'b2c' ? 'white' : 'var(--text-dim)'
                }}
              >
                Personal (B2C)
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="glass-card" style={{ borderRadius: '24px', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--glass-border)', background: 'var(--card-bg)' }}>
              <th style={{ padding: '16px 24px', color: 'var(--text-dim)', fontWeight: 600 }}>User Identity</th>
              {activeTab === 'b2b' && <th style={{ padding: '16px 24px', color: 'var(--text-dim)', fontWeight: 600 }}>Business Info</th>}
              <th style={{ padding: '16px 24px', color: 'var(--text-dim)', fontWeight: 600 }}>Communication</th>
              <th style={{ padding: '16px 24px', color: 'var(--text-dim)', fontWeight: 600 }}>Status</th>
              <th style={{ padding: '16px 24px', color: 'var(--text-dim)', fontWeight: 600, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map((user) => (
              <tr key={user._id} style={{ borderBottom: '1px solid var(--glass-border)' }} className="hover-row">
                <td style={{ padding: '16px 24px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', overflow: 'hidden'
                    }}>
                      {user.profilePicture ? (
                        <img src={getFullUrl(user.profilePicture)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        user.name ? user.name[0].toUpperCase() : 'U'
                      )}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontWeight: 600 }}>{user.name}</span>
                      <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>Joined {new Date(user.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </td>

                {activeTab === 'b2b' && (
                  <td style={{ padding: '16px 24px' }}>
                    <div style={{ fontWeight: 600, fontSize: '14px' }}>{user.businessName || 'N/A'}</div>
                    <div style={{ fontSize: '11px', color: 'var(--primary)' }}>GST: {user.gstNumber || 'N/A'}</div>
                  </td>
                )}

                <td style={{ padding: '16px 24px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--text-dim)' }}><Mail size={12} /> {user.email}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--text-dim)' }}>📱 {user.phone || user.savedAddresses?.find(a => a?.phone)?.phone || 'N/A'}</div>
                  </div>
                </td>

                <td style={{ padding: '16px 24px' }}>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {user.isVerified ? (
                    <span style={{ padding: '4px 12px', borderRadius: '20px', fontSize: '11px', fontWeight: 600, background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e' }}>
                      VERIFIED
                    </span>
                  ) : (
                    <span style={{ padding: '4px 12px', borderRadius: '20px', fontSize: '11px', fontWeight: 600, background: 'var(--glass-bg)', color: 'var(--text-dim)' }}>
                      PENDING
                    </span>
                  )}
                  {user.isBlocked && (
                    <span style={{ padding: '4px 12px', borderRadius: '20px', fontSize: '11px', fontWeight: 600, background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
                      BLOCKED
                    </span>
                  )}
                  </div>
                </td>

                <td style={{ padding: '16px 24px', textAlign: 'right' }}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    {activeTab === 'b2b' && (
                      <button
                        onClick={() => viewDocuments(user)}
                        title="View Documents"
                        style={{ padding: '8px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.1)', border: 'none', color: '#f59e0b', cursor: 'pointer' }}
                      >
                        <FileText size={18} />
                      </button>
                    )}
                    <button onClick={() => handleEdit(user)} title="Edit User" style={{ padding: '8px', borderRadius: '8px', background: 'rgba(59, 130, 246, 0.1)', border: 'none', color: '#3b82f6', cursor: 'pointer' }}>
                      <Edit size={18} />
                    </button>
                    <button onClick={() => handleToggleBlock(user, user.isBlocked)} title={user.isBlocked ? "Unblock User" : "Block User"} style={{ padding: '8px', borderRadius: '8px', background: 'rgba(234, 179, 8, 0.1)', border: 'none', color: '#eab308', cursor: 'pointer' }}>
                      <Ban size={18} />
                    </button>
                    <button onClick={() => handleDelete(user)} title="Delete User" style={{ padding: '8px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.1)', border: 'none', color: '#ef4444', cursor: 'pointer' }}>
                      <Trash2 size={18} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filteredUsers.length === 0 && (
          <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-dim)' }}>
            <User size={48} style={{ margin: '0 auto 16px', opacity: 0.2 }} />
            <p>No records found matching your search</p>
          </div>
        )}
      </div>
      
      {/* Edit User Modal */}
      {editingUser && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div className="glass-card" style={{ width: '400px', padding: '24px', borderRadius: '24px' }}>
            <h2 style={{ margin: '0 0 24px 0' }}>Edit User</h2>
            <form onSubmit={handleUpdateUser} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-dim)', fontSize: '13px' }}>Name</label>
                <input
                  type="text"
                  value={editFormData.name}
                  onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                  className="input-field"
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-dim)', fontSize: '13px' }}>Email</label>
                <input
                  type="email"
                  value={editFormData.email}
                  onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                  className="input-field"
                  required
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-dim)', fontSize: '13px' }}>Phone</label>
                <input
                  type="text"
                  value={editFormData.phone}
                  onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-dim)', fontSize: '13px' }}>New Password (leave blank to keep current)</label>
                <input
                  type="password"
                  value={editFormData.password}
                  onChange={(e) => setEditFormData({ ...editFormData, password: e.target.value })}
                  className="input-field"
                />
              </div>
              <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                <button type="button" onClick={() => setEditingUser(null)} style={{ flex: 1, padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'transparent', color: 'var(--text-dim)', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" style={{ flex: 1, padding: '12px', borderRadius: '12px', border: 'none', background: 'var(--primary)', color: 'var(--text-main)', cursor: 'pointer' }}>Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Delete / Block User Confirmation Modal */}
      {confirmActionModal && (
        <div
          onClick={() => {
            if (!actionSubmitting) setConfirmActionModal(null);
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
              width: '420px',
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
                background: confirmActionModal.type === 'delete' ? 'rgba(239, 68, 68, 0.12)' : 'rgba(245, 158, 11, 0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
                color: confirmActionModal.type === 'delete' ? '#ef4444' : '#f59e0b',
              }}
            >
              {confirmActionModal.type === 'delete' ? <Trash2 size={24} /> : <Ban size={24} />}
            </div>
            <h3 style={{ fontSize: '19px', fontWeight: 800, color: 'var(--text-main)', margin: '0 0 8px' }}>
              {confirmActionModal.type === 'delete'
                ? 'Confirm User Deletion'
                : confirmActionModal.type === 'unblock'
                ? 'Confirm Unblock User'
                : 'Confirm Block User'}
            </h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '14px', marginBottom: '24px', lineHeight: 1.5 }}>
              Are you sure you want to {confirmActionModal.type === 'delete' ? 'permanently delete' : confirmActionModal.type}{' '}
              {confirmActionModal.user?.name ? (
                <strong style={{ color: 'var(--text-main)' }}>"{confirmActionModal.user.name}"</strong>
              ) : (
                'this user'
              )}
              {confirmActionModal.type === 'delete' ? '? This action cannot be undone.' : '?'}
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                disabled={actionSubmitting}
                onClick={() => setConfirmActionModal(null)}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--input-bg)',
                  color: 'var(--text-main)',
                  fontWeight: 600,
                  cursor: actionSubmitting ? 'not-allowed' : 'pointer',
                  opacity: actionSubmitting ? 0.6 : 1,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionSubmitting}
                onClick={executeConfirmAction}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  border: 'none',
                  background: confirmActionModal.type === 'delete' ? '#ef4444' : '#f59e0b',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: actionSubmitting ? 'not-allowed' : 'pointer',
                  opacity: actionSubmitting ? 0.8 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                {actionSubmitting ? <Loader2 size={16} className="animate-spin" /> : null}
                {actionSubmitting
                  ? 'Processing...'
                  : confirmActionModal.type === 'delete'
                  ? 'Delete User'
                  : confirmActionModal.type === 'unblock'
                  ? 'Unblock'
                  : 'Block'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Users;
