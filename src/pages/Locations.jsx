import toast from 'react-hot-toast';
import React, { useState, useEffect } from 'react';
import api, { clearApiCache } from '../utils/api';
import { MapPin, Plus, Edit2, Trash2, Loader2, CheckCircle2, AlertCircle, X, Building2, Cog } from 'lucide-react';
import { indiaData as locationData } from '../data/indiaData';

const Locations = () => {
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteLocationTarget, setDeleteLocationTarget] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingLocation, setEditingLocation] = useState(null);
  const [formData, setFormData] = useState({ city: '', state: '', pincode: '' });
  const [fetchingLocation, setFetchingLocation] = useState(false);
  const [status, setStatus] = useState({ type: '', message: '' });
  const [pinSearch, setPinSearch] = useState('');
  const [manualPincode, setManualPincode] = useState('');
  const [isCustomState, setIsCustomState] = useState(false);
  const [isCustomCity, setIsCustomCity] = useState(false);


  useEffect(() => {
    fetchLocations();
  }, []);

  const fetchLocations = async (forceRefresh = false) => {
    try {
      const { data } = await api.get('/locations', { skipCache: forceRefresh });
      setLocations(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (editingLocation) {
        await api.put(`/locations/${editingLocation._id}`, formData);
        setStatus({ type: 'success', message: 'Location updated successfully!' });
      } else {
        await api.post('/locations', formData);
        setStatus({ type: 'success', message: 'New location added successfully!' });
      }
      clearApiCache('/locations');
      window.dispatchEvent(new Event('locationsUpdated'));
      setShowForm(false);
      setEditingLocation(null);
      setFormData({ city: '', state: '', pincode: '' });
      await fetchLocations(true);
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Action failed.' });
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAllPincodes = () => {
    if (formData.state && formData.city) {
      const allPins = (locationData[formData.state] || {})[formData.city] || [];
      const currentPins = formData.pincode ? formData.pincode.split(',').map(p => p.trim()) : [];

      if (currentPins.length === allPins.length && allPins.length > 0) {
        setFormData({ ...formData, pincode: '' });
      } else {
        setFormData({ ...formData, pincode: allPins.join(', ') });
      }
    }
  };

  const handlePincodeToggle = (pin) => {
    const currentPins = formData.pincode ? formData.pincode.split(',').map(p => p.trim()).filter(p => p !== '') : [];
    let newPins;
    if (currentPins.includes(pin)) {
      newPins = currentPins.filter(p => p !== pin);
    } else {
      newPins = [...currentPins, pin];
    }
    setFormData({ ...formData, pincode: newPins.join(', ') });
  };

  const handleManualAdd = () => {
    const trimmed = manualPincode.trim();
    if (!trimmed) return;
    const currentPins = formData.pincode ? formData.pincode.split(',').map(p => p.trim()).filter(p => p !== '') : [];
    if (currentPins.includes(trimmed)) {
      setStatus({ type: 'error', message: `Pincode ${trimmed} is already selected.` });
      setTimeout(() => {
        setStatus(prev => prev.message?.includes(trimmed) ? { type: '', message: '' } : prev);
      }, 3000);
      return;
    }
    const newPins = [...currentPins, trimmed];
    setFormData({ ...formData, pincode: newPins.join(', ') });
    setManualPincode('');
    setStatus({ type: 'success', message: `Custom pincode ${trimmed} added successfully!` });
    setTimeout(() => {
      setStatus(prev => prev.message?.includes(trimmed) ? { type: '', message: '' } : prev);
    }, 3000);
  };

  const handleEdit = (loc) => {
    setEditingLocation(loc);
    setFormData({
      city: loc.city || '',
      state: loc.state || '',
      pincode: loc.pincode || ''
    });
    setShowForm(true);
  };

  const handleDelete = (locOrId) => {
    if (deletingId) return;
    const target = typeof locOrId === 'object'
      ? locOrId
      : locations.find(l => l._id === locOrId) || { _id: locOrId };
    if (!target?._id) return;
    setDeleteLocationTarget(target);
  };

  const confirmDeleteLocation = async () => {
    if (!deleteLocationTarget?._id || deletingId) return;
    const id = deleteLocationTarget._id;
    setDeletingId(id);
    try {
      await api.delete(`/locations/${id}`);
      clearApiCache('/locations');
      if (localStorage.getItem('zudo_admin_location') === id) {
        localStorage.setItem('zudo_admin_location', 'global');
        localStorage.setItem('zudo_admin_db_name', 'global');
      }
      window.dispatchEvent(new Event('locationsUpdated'));
      setDeleteLocationTarget(null);
      await fetchLocations(true);
      toast.success('Location permanently deleted');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete location');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px', maxWidth: '1440px', margin: '0 auto' }}>
      {/* Premium Header Bar */}
      <div
        className="glass-card no-hover-lift"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
          padding: '22px 26px',
          borderRadius: '22px',
          border: '1px solid var(--glass-border)',
          boxShadow: '0 8px 28px -8px rgba(15, 23, 42, 0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '50px',
              height: '50px',
              borderRadius: '16px',
              background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.16), rgba(139, 92, 246, 0.16))',
              border: '1px solid rgba(99, 102, 241, 0.25)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Building2 size={24} />
          </div>
          <div>
            <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.02em' }}>
              Location Management
            </h1>
            <p style={{ fontSize: '14px', color: 'var(--text-dim)', marginTop: '4px', marginBottom: 0 }}>
              Add and manage business locations/branches
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            setShowForm(true);
            setEditingLocation(null);
            setFormData({ city: '', state: '', pincode: '' });
          }}
          className="btn-primary"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '12px 20px',
            borderRadius: '14px',
            fontSize: '14px',
            fontWeight: 700,
            boxShadow: '0 8px 20px -4px rgba(99, 102, 241, 0.4)',
          }}
        >
          <Plus size={19} />
          <span>Add New Location</span>
        </button>
      </div>

      {status.message && (
        <div
          className="dropdown-smooth"
          style={{
            background: status.type === 'success' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
            border: `1px solid ${status.type === 'success' ? 'rgba(16, 185, 129, 0.28)' : 'rgba(239, 68, 68, 0.28)'}`,
            color: status.type === 'success' ? '#10b981' : '#ef4444',
            padding: '14px 18px',
            borderRadius: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontWeight: 600,
            boxShadow: '0 4px 14px rgba(0, 0, 0, 0.04)',
          }}
        >
          {status.type === 'success' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
          <span style={{ fontSize: '14px' }}>{status.message}</span>
        </div>
      )}

      {/* Locations Cards Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '22px' }}>
        {loading && locations.length === 0 ? (
          <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '64px 20px' }}>
            <Loader2 className="animate-spin" size={40} style={{ margin: '0 auto', color: 'var(--primary)' }} />
          </div>
        ) : locations.map(loc => {
          const pinList = loc.pincode
            ? String(loc.pincode).split(',').map(p => p.trim()).filter(Boolean)
            : [];
          return (
            <div
              key={loc._id}
              className="glass-card"
              style={{
                padding: '24px',
                borderRadius: '24px',
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                border: '1px solid var(--glass-border)',
                boxShadow: '0 10px 30px -10px rgba(15, 23, 42, 0.08)',
                overflow: 'hidden',
              }}
            >
              {/* Subtle top accent bar */}
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: '4px',
                  background: 'linear-gradient(90deg, var(--primary), var(--accent))',
                  opacity: 0.85,
                }}
              />

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '18px', marginTop: '2px' }}>
                  <div
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '14px',
                      background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.14), rgba(139, 92, 246, 0.12))',
                      border: '1px solid rgba(99, 102, 241, 0.22)',
                      color: 'var(--primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <MapPin size={22} />
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => handleEdit(loc)}
                      title="Edit Location"
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        background: 'rgba(99, 102, 241, 0.08)',
                        color: 'var(--primary)',
                        border: '1px solid rgba(99, 102, 241, 0.18)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Edit2 size={15} />
                    </button>
                    <button
                      onClick={() => handleDelete(loc)}
                      disabled={deletingId === loc._id}
                      title="Delete Location"
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        background: 'rgba(239, 68, 68, 0.09)',
                        color: '#ef4444',
                        border: '1px solid rgba(239, 68, 68, 0.2)',
                        cursor: deletingId === loc._id ? 'not-allowed' : 'pointer',
                        opacity: deletingId === loc._id ? 0.5 : 1,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {deletingId === loc._id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                    </button>
                  </div>
                </div>

                <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)', margin: '0 0 6px', letterSpacing: '-0.01em' }}>
                  {loc.city}
                </h3>
                <p style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--text-dim)', margin: '0 0 16px' }}>
                  {loc.state}
                </p>
              </div>

              <div style={{ borderTop: '1px solid var(--glass-border)', paddingTop: '14px' }}>
                {pinList.length > 0 ? (
                  <div
                    className="custom-scrollbar"
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '6px',
                      maxHeight: '108px',
                      overflowY: 'auto',
                      paddingRight: '4px',
                    }}
                  >
                    {pinList.map((pin, idx) => (
                      <span
                        key={`${pin}-${idx}`}
                        style={{
                          fontSize: '11.5px',
                          fontWeight: 700,
                          fontFamily: 'monospace',
                          padding: '4px 9px',
                          borderRadius: '8px',
                          background: 'var(--input-bg)',
                          color: 'var(--text-main)',
                          border: '1px solid var(--glass-border)',
                        }}
                      >
                        {pin}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>—</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Location Modal */}
      {showForm && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '24px',
          }}
        >
          <div
            className="glass-card no-hover-lift dropdown-smooth"
            style={{
              width: '100%',
              maxWidth: '620px',
              borderRadius: '28px',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              maxHeight: 'calc(100vh - 48px)',
              background: 'var(--bg-sidebar, #ffffff)',
              border: '1px solid var(--glass-border)',
              boxShadow: '0 25px 60px rgba(15, 23, 42, 0.28)',
            }}
          >
            <div
              style={{
                padding: '22px 28px',
                borderBottom: '1px solid var(--glass-border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '11px',
                    background: 'rgba(99, 102, 241, 0.12)',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <MapPin size={19} />
                </div>
                <h3 style={{ fontSize: '19px', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                  {editingLocation ? 'Edit Location' : 'Add New Location'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  background: 'var(--input-bg)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-dim)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1, minHeight: 0 }}>
              <div className="custom-scrollbar" style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '20px', overflowY: 'auto', flex: 1 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', display: 'block', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      State
                    </label>
                    {!isCustomState ? (
                      <select
                        className="input-field"
                        required
                        value={formData.state}
                        onChange={e => {
                          if (e.target.value === 'custom') {
                            setIsCustomState(true);
                            setFormData({ ...formData, state: '', city: '', pincode: '' });
                            setIsCustomCity(true);
                          } else {
                            setFormData({ ...formData, state: e.target.value, city: '', pincode: '' });
                            setIsCustomCity(false);
                          }
                        }}
                      >
                        <option value="">Select State</option>
                        {Object.keys(locationData).sort().map(state => (
                          <option key={state} value={state}>{state}</option>
                        ))}
                        <option value="custom">+ Custom State</option>
                      </select>
                    ) : (
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input
                          type="text"
                          placeholder="Enter custom state"
                          className="input-field"
                          required
                          value={formData.state}
                          onChange={e => setFormData({ ...formData, state: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => { setIsCustomState(false); setIsCustomCity(false); setFormData({ ...formData, state: '', city: '', pincode: '' }); }}
                          style={{
                            padding: '0 12px',
                            borderRadius: '10px',
                            border: '1px solid var(--glass-border)',
                            background: 'var(--input-bg)',
                            color: 'var(--text-main)',
                            cursor: 'pointer',
                          }}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', display: 'block', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      City
                    </label>
                    {!isCustomCity ? (
                      <select
                        className="input-field"
                        required
                        disabled={!formData.state && !isCustomState}
                        value={formData.city}
                        onChange={e => {
                          if (e.target.value === 'custom') {
                            setIsCustomCity(true);
                            setFormData({ ...formData, city: '', pincode: '' });
                          } else {
                            setFormData({ ...formData, city: e.target.value, pincode: '' });
                          }
                        }}
                      >
                        <option value="">Select City</option>
                        {formData.state && locationData[formData.state] && Object.keys(locationData[formData.state]).sort().map(city => (
                          <option key={city} value={city}>{city}</option>
                        ))}
                        <option value="custom">+ Custom City</option>
                      </select>
                    ) : (
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input
                          type="text"
                          placeholder="Enter custom city"
                          className="input-field"
                          required
                          value={formData.city}
                          onChange={e => setFormData({ ...formData, city: e.target.value })}
                        />
                        {!isCustomState && (
                          <button
                            type="button"
                            onClick={() => { setIsCustomCity(false); setFormData({ ...formData, city: '', pincode: '' }); }}
                            style={{
                              padding: '0 12px',
                              borderRadius: '10px',
                              border: '1px solid var(--glass-border)',
                              background: 'var(--input-bg)',
                              color: 'var(--text-main)',
                              cursor: 'pointer',
                            }}
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div style={{ gridColumn: '1/-1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                        Select Pincodes
                      </label>
                      {formData.city && (
                        <button
                          type="button"
                          onClick={handleSelectAllPincodes}
                          style={{
                            background: 'rgba(99, 102, 241, 0.1)',
                            border: 'none',
                            color: 'var(--primary)',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: '4px 10px',
                            borderRadius: '8px',
                          }}
                        >
                          {formData.pincode && formData.pincode.split(',').filter(p => p.trim()).length === ((locationData[formData.state]?.[formData.city]) || []).length ? 'Deselect All' : 'Select All'}
                        </button>
                      )}
                    </div>

                    {formData.city ? (
                      <div
                        style={{
                          padding: '16px',
                          borderRadius: '16px',
                          background: 'var(--input-bg)',
                          border: '1px solid var(--glass-border)',
                        }}
                      >
                        <input
                          type="text"
                          placeholder="Search pincodes..."
                          className="input-field"
                          style={{ marginBottom: '12px', padding: '9px 12px', fontSize: '13px', background: 'var(--bg-sidebar, #ffffff)' }}
                          value={pinSearch}
                          onChange={e => setPinSearch(e.target.value)}
                        />
                        <div
                          className="custom-scrollbar"
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(105px, 1fr))',
                            gap: '8px',
                            maxHeight: '180px',
                            overflowY: 'auto',
                            padding: '4px',
                            marginBottom: '16px',
                          }}
                        >
                          {((locationData[formData.state]?.[formData.city]) || [])
                            .filter(pin => pin.includes(pinSearch))
                            .map(pin => {
                              const isSelected = formData.pincode ? formData.pincode.split(',').map(p => p.trim()).includes(pin) : false;
                              return (
                                <div
                                  key={pin}
                                  onClick={() => handlePincodeToggle(pin)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    padding: '8px 10px',
                                    borderRadius: '10px',
                                    background: isSelected ? 'rgba(99, 102, 241, 0.14)' : 'var(--bg-sidebar, #ffffff)',
                                    cursor: 'pointer',
                                    border: `1px solid ${isSelected ? 'rgba(99, 102, 241, 0.45)' : 'var(--glass-border)'}`,
                                    transition: 'all 0.18s ease',
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    readOnly
                                    style={{ cursor: 'pointer', accentColor: 'var(--primary)' }}
                                  />
                                  <span style={{ fontSize: '13px', fontWeight: isSelected ? 700 : 500, fontFamily: 'monospace', color: isSelected ? 'var(--primary)' : 'var(--text-main)' }}>
                                    {pin}
                                  </span>
                                </div>
                              );
                            })}
                        </div>

                        {/* Manual Add Pincode Option */}
                        <div
                          style={{
                            paddingTop: '14px',
                            borderTop: '1px solid var(--glass-border)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                          }}
                        >
                          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                            Add custom pincode manually
                          </label>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <input
                              type="text"
                              placeholder="e.g. 560099"
                              className="input-field"
                              style={{ flex: 1, padding: '9px 12px', fontSize: '13px', margin: 0, background: 'var(--bg-sidebar, #ffffff)' }}
                              value={manualPincode}
                              onChange={e => setManualPincode(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleManualAdd();
                                }
                              }}
                            />
                            <button
                              type="button"
                              onClick={handleManualAdd}
                              className="btn-primary"
                              style={{
                                padding: '8px 16px',
                                fontSize: '12px',
                                fontWeight: 700,
                                borderRadius: '12px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                cursor: 'pointer',
                              }}
                            >
                              <Plus size={14} />
                              <span>Add</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div style={{ padding: '24px', textAlign: 'center', border: '1px dashed var(--glass-border)', borderRadius: '16px', color: 'var(--text-dim)', fontSize: '13px', background: 'var(--input-bg)' }}>
                        Select a city first to see pincodes
                      </div>
                    )}

                    <div style={{ marginTop: '14px' }}>
                      <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', display: 'block', marginBottom: '6px' }}>
                        Selected Summary (Manual editing allowed)
                      </label>
                      <input
                        type="text"
                        className="input-field"
                        value={formData.pincode}
                        onChange={e => setFormData({ ...formData, pincode: e.target.value })}
                        placeholder="Selected pincodes will appear here..."
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: '12px',
                  padding: '18px 28px',
                  borderTop: '1px solid var(--glass-border)',
                  background: 'var(--bg-sidebar, #ffffff)',
                  flexShrink: 0,
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  style={{
                    flex: 1,
                    padding: '11px 18px',
                    borderRadius: '12px',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--input-bg)',
                    color: 'var(--text-main)',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button type="submit" disabled={loading} className="btn-primary" style={{ flex: 2, borderRadius: '12px' }}>
                  {loading ? <Loader2 className="animate-spin" style={{ margin: '0 auto' }} /> : editingLocation ? 'Update Location' : 'Save Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Delete Location Confirmation Modal */}
      {deleteLocationTarget && (
        <div
          onClick={() => {
            if (!deletingId) setDeleteLocationTarget(null);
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
              Confirm Location Deletion
            </h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '14px', marginBottom: '24px', lineHeight: 1.5 }}>
              Are you sure you want to permanently delete{' '}
              {deleteLocationTarget.city ? (
                <strong style={{ color: 'var(--text-main)' }}>
                  "{deleteLocationTarget.city}{deleteLocationTarget.state ? `, ${deleteLocationTarget.state}` : ''}"
                </strong>
              ) : (
                'this location'
              )}
              ? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => setDeleteLocationTarget(null)}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--input-bg)',
                  color: 'var(--text-main)',
                  fontWeight: 600,
                  cursor: deletingId ? 'not-allowed' : 'pointer',
                  opacity: deletingId ? 0.6 : 1,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={confirmDeleteLocation}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#ef4444',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: deletingId ? 'not-allowed' : 'pointer',
                  opacity: deletingId ? 0.8 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                {deletingId ? <Loader2 size={16} className="animate-spin" /> : null}
                {deletingId ? 'Deleting...' : 'Delete Location'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


export default Locations;
