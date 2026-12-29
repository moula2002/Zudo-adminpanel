import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import api, { clearApiCache } from '../utils/api';
import {
  CalendarDays,
  MapPin,
  FileText,
  Save,
  Edit3,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  Plus,
  X,
  Info,
} from 'lucide-react';

const DEFAULT_DELIVERY_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const DistrictDeliveryInfo = () => {
  const [days, setDays] = useState(DEFAULT_DELIVERY_DAYS);
  const [locations, setLocations] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Step 1 -> Step 2 -> Step 3 -> Step 4 workflow state
  const [selectedDay, setSelectedDay] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [deliveryInfoText, setDeliveryInfoText] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [editingRecordId, setEditingRecordId] = useState(null);

  // Filter / UI state
  const [locationSearch, setLocationSearch] = useState('');
  const [listDayFilter, setListDayFilter] = useState('All');
  const [listLocationFilter, setListLocationFilter] = useState('All');
  const [listSearch, setListSearch] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const formCardRef = React.useRef(null);

  const adminUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('zudo_admin_user') || '{}');
    } catch {
      return {};
    }
  }, []);

  const isGlobalOrSuperAdmin = useMemo(() => {
    const role = String(adminUser?.role || '').toLowerCase();
    return role === 'super_admin' || role === 'superadmin' || role === 'manager' || !adminUser?.locationId;
  }, [adminUser]);

  const fetchInitialData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      clearApiCache('/district-delivery-info');
      const [daysRes, locRes, infoRes] = await Promise.all([
        api.get('/district-delivery-info/days').catch(() => ({ data: { days: DEFAULT_DELIVERY_DAYS } })),
        api.get('/locations/active').catch(() => api.get('/locations')),
        api.get('/district-delivery-info?includeInactive=true'),
      ]);

      const fetchedDays = Array.isArray(daysRes?.data?.days) && daysRes.data.days.length > 0
        ? daysRes.data.days
        : DEFAULT_DELIVERY_DAYS;
      setDays(fetchedDays);

      let activeLocations = Array.isArray(locRes?.data)
        ? locRes.data
        : (Array.isArray(locRes?.data?.locations) ? locRes.data.locations : []);
      activeLocations = activeLocations.filter((l) => l && l.isActive !== false);

      if (!isGlobalOrSuperAdmin && adminUser?.locationId) {
        activeLocations = activeLocations.filter(
          (l) => String(l._id) === String(adminUser.locationId)
        );
      }
      setLocations(activeLocations);

      const items = Array.isArray(infoRes?.data?.items) ? infoRes.data.items : [];
      setRecords(items);
    } catch (error) {
      console.error('Error loading district delivery management data:', error);
      toast.error(error?.response?.data?.message || 'Failed to load district delivery information.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  // Map existing records for fast lookup by `${deliveryDay}::${locationId}`
  const recordByDayAndLocation = useMemo(() => {
    const map = new Map();
    records.forEach((rec) => {
      if (rec?.deliveryDay && rec?.locationId) {
        map.set(`${rec.deliveryDay}::${String(rec.locationId)}`, rec);
      }
    });
    return map;
  }, [records]);

  // Count configured locations per delivery day
  const countByDay = useMemo(() => {
    const counts = {};
    days.forEach((d) => {
      counts[d] = 0;
    });
    records.forEach((rec) => {
      if (rec?.deliveryDay) {
        counts[rec.deliveryDay] = (counts[rec.deliveryDay] || 0) + 1;
      }
    });
    return counts;
  }, [days, records]);

  const selectedLocationObj = useMemo(
    () => locations.find((l) => String(l._id) === String(selectedLocationId)) || null,
    [locations, selectedLocationId]
  );

  const filteredSelectableLocations = useMemo(() => {
    const q = locationSearch.trim().toLowerCase();
    if (!q) return locations;
    return locations.filter((loc) => {
      const city = String(loc.city || loc.name || '').toLowerCase();
      const state = String(loc.state || '').toLowerCase();
      return city.includes(q) || state.includes(q);
    });
  }, [locations, locationSearch]);

  const filteredRecords = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return records.filter((rec) => {
      if (listDayFilter !== 'All' && rec.deliveryDay !== listDayFilter) return false;
      if (listLocationFilter !== 'All' && String(rec.locationId) !== String(listLocationFilter)) return false;
      if (!q) return true;
      return (
        String(rec.locationName || '').toLowerCase().includes(q) ||
        String(rec.stateName || '').toLowerCase().includes(q) ||
        String(rec.deliveryDay || '').toLowerCase().includes(q) ||
        String(rec.deliveryInfo || '').toLowerCase().includes(q)
      );
    });
  }, [records, listDayFilter, listLocationFilter, listSearch]);

  const handleSelectDay = (day) => {
    setSelectedDay(day);
    // If a location is already selected, sync with any existing rule for the new day
    if (selectedLocationId) {
      const existing = recordByDayAndLocation.get(`${day}::${selectedLocationId}`);
      if (existing) {
        setEditingRecordId(existing._id);
        setDeliveryInfoText(existing.deliveryInfo || '');
        setIsActive(existing.isActive !== false);
      } else {
        setEditingRecordId(null);
        setDeliveryInfoText('');
        setIsActive(true);
      }
    }
  };

  const handleSelectLocation = (locId) => {
    const idStr = String(locId);
    setSelectedLocationId(idStr);
    if (selectedDay) {
      const existing = recordByDayAndLocation.get(`${selectedDay}::${idStr}`);
      if (existing) {
        setEditingRecordId(existing._id);
        setDeliveryInfoText(existing.deliveryInfo || '');
        setIsActive(existing.isActive !== false);
      } else {
        setEditingRecordId(null);
        setDeliveryInfoText('');
        setIsActive(true);
      }
    }
  };

  const handleResetSelection = () => {
    setSelectedLocationId('');
    setEditingRecordId(null);
    setDeliveryInfoText('');
    setIsActive(true);
  };

  const handleEditRecord = (rec) => {
    setSelectedDay(rec.deliveryDay);
    setSelectedLocationId(String(rec.locationId));
    setEditingRecordId(rec._id);
    setDeliveryInfoText(rec.deliveryInfo || '');
    setIsActive(rec.isActive !== false);
    if (formCardRef.current) {
      formCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedDay) {
      toast.error('Please select a delivery day first (Step 1).');
      return;
    }
    if (!selectedLocationId) {
      toast.error('Please select a district / location (Step 2).');
      return;
    }
    const trimmedInfo = deliveryInfoText.trim();
    if (!trimmedInfo) {
      toast.error('Please enter the delivery information text (Step 3).');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        deliveryDay: selectedDay,
        locationId: selectedLocationId,
        deliveryInfo: trimmedInfo,
        isActive,
      };

      let res;
      if (editingRecordId) {
        res = await api.put(`/district-delivery-info/${editingRecordId}`, payload);
      } else {
        res = await api.post('/district-delivery-info', payload);
      }

      toast.success(res?.data?.message || 'Delivery information saved successfully.');
      clearApiCache('/district-delivery-info');
      await fetchInitialData(true);

      // Update editingRecordId to the newly saved/updated record
      const savedItem = res?.data?.item;
      if (savedItem?._id) {
        setEditingRecordId(savedItem._id);
      }
    } catch (error) {
      console.error('Error saving district delivery info:', error);
      toast.error(error?.response?.data?.message || 'Failed to save delivery information.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRecord = async (id) => {
    setDeletingId(id);
    try {
      const res = await api.delete(`/district-delivery-info/${id}`);
      toast.success(res?.data?.message || 'Delivery information deleted.');
      clearApiCache('/district-delivery-info');
      if (editingRecordId === id) {
        setEditingRecordId(null);
        setDeliveryInfoText('');
        setIsActive(true);
      }
      setDeleteConfirmId(null);
      await fetchInitialData(true);
    } catch (error) {
      console.error('Error deleting delivery info:', error);
      toast.error(error?.response?.data?.message || 'Failed to delete delivery information.');
    } finally {
      setDeletingId(null);
    }
  };

  const existingRuleForSelection =
    selectedDay && selectedLocationId
      ? recordByDayAndLocation.get(`${selectedDay}::${selectedLocationId}`)
      : null;

  return (
    <div style={{ padding: '4px 0 40px', maxWidth: '1400px', margin: '0 auto' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: 'rgba(108, 93, 211, 0.14)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CalendarDays size={22} />
            </div>
            <div>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                District-Wise Delivery Management
              </h1>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-dim)', margin: '4px 0 0' }}>
                Configure custom delivery notices per delivery day and district/location for customer visibility.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchInitialData()}
          disabled={loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 16px',
            borderRadius: '12px',
            border: '1px solid var(--glass-border)',
            background: 'var(--card-bg)',
            color: 'var(--text-main)',
            fontWeight: 600,
            fontSize: '0.875rem',
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div
          className="glass-card"
          style={{
            padding: '64px 24px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            borderRadius: '20px',
          }}
        >
          <Loader2 size={32} className="animate-spin" style={{ color: 'var(--primary)' }} />
          <p style={{ color: 'var(--text-dim)', fontWeight: 600, margin: 0 }}>
            Loading delivery days and districts...
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Workflow Card */}
          <div
            ref={formCardRef}
            className="glass-card"
            style={{
              padding: '24px',
              borderRadius: '20px',
              border: '1px solid var(--glass-border)',
              background: 'var(--card-bg)',
            }}
          >
            {/* Step 1: Select Delivery Day */}
            <div style={{ marginBottom: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: 'var(--primary)',
                    color: '#fff',
                    fontSize: '11px',
                    fontWeight: 800,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                  }}
                >
                  Step 1
                </span>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                  Select Delivery Day
                </h2>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                {days.map((day) => {
                  const isSelected = selectedDay === day;
                  const count = countByDay[day] || 0;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleSelectDay(day)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 16px',
                        borderRadius: '14px',
                        border: isSelected
                          ? '2px solid var(--primary)'
                          : '1px solid var(--glass-border)',
                        background: isSelected
                          ? 'var(--primary)'
                          : 'rgba(108, 93, 211, 0.05)',
                        color: isSelected ? '#ffffff' : 'var(--text-main)',
                        fontWeight: 700,
                        fontSize: '0.875rem',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      <CalendarDays size={15} />
                      <span>{day}</span>
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: '999px',
                          fontSize: '11px',
                          fontWeight: 700,
                          background: isSelected
                            ? 'rgba(255, 255, 255, 0.22)'
                            : 'rgba(108, 93, 211, 0.12)',
                          color: isSelected ? '#ffffff' : 'var(--primary)',
                        }}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Show Locations once a Delivery Day is Selected */}
            {!selectedDay ? (
              <div
                style={{
                  padding: '24px',
                  borderRadius: '16px',
                  border: '1px dashed var(--glass-border)',
                  background: 'rgba(108, 93, 211, 0.03)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  color: 'var(--text-dim)',
                }}
              >
                <Info size={20} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>
                  Select a delivery day above to view all configured locations/districts and add or update delivery information.
                </span>
              </div>
            ) : (
              <div style={{ marginBottom: '24px', paddingTop: '18px', borderTop: '1px solid var(--glass-border)' }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    marginBottom: '14px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        background: 'var(--primary)',
                        color: '#fff',
                        fontSize: '11px',
                        fontWeight: 800,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                      }}
                    >
                      Step 2
                    </span>
                    <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                      Select District / Location for <span style={{ color: 'var(--primary)' }}>{selectedDay}</span>
                    </h2>
                  </div>

                  <div style={{ position: 'relative', minWidth: '220px' }}>
                    <Search
                      size={15}
                      style={{
                        position: 'absolute',
                        left: '12px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--text-dim)',
                      }}
                    />
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Filter locations..."
                      value={locationSearch}
                      onChange={(e) => setLocationSearch(e.target.value)}
                      style={{ paddingLeft: '36px', height: '38px', fontSize: '0.85rem' }}
                    />
                  </div>
                </div>

                {filteredSelectableLocations.length === 0 ? (
                  <div
                    style={{
                      padding: '20px',
                      borderRadius: '14px',
                      border: '1px dashed var(--glass-border)',
                      color: 'var(--text-dim)',
                      fontSize: '0.875rem',
                    }}
                  >
                    No active locations found. Please configure locations first in the Locations page.
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                      gap: '12px',
                    }}
                  >
                    {filteredSelectableLocations.map((loc) => {
                      const locIdStr = String(loc._id);
                      const isLocSelected = String(selectedLocationId) === locIdStr;
                      const configured = recordByDayAndLocation.get(`${selectedDay}::${locIdStr}`);
                      return (
                        <button
                          key={locIdStr}
                          type="button"
                          onClick={() => handleSelectLocation(locIdStr)}
                          style={{
                            textAlign: 'left',
                            padding: '14px',
                            borderRadius: '14px',
                            border: isLocSelected
                              ? '2px solid var(--primary)'
                              : '1px solid var(--glass-border)',
                            background: isLocSelected
                              ? 'rgba(108, 93, 211, 0.12)'
                              : 'var(--card-bg)',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: 'var(--text-main)', fontSize: '0.92rem' }}>
                              <MapPin size={15} style={{ color: isLocSelected ? 'var(--primary)' : 'var(--text-dim)', flexShrink: 0 }} />
                              {loc.city || loc.name}
                            </span>
                            {configured ? (
                              <span
                                style={{
                                  fontSize: '10px',
                                  fontWeight: 800,
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  background: configured.isActive === false ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                                  color: configured.isActive === false ? '#d97706' : '#059669',
                                  textTransform: 'uppercase',
                                }}
                              >
                                {configured.isActive === false ? 'Inactive' : 'Saved'}
                              </span>
                            ) : (
                              <span
                                style={{
                                  fontSize: '10px',
                                  fontWeight: 700,
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  background: 'rgba(148, 163, 184, 0.15)',
                                  color: 'var(--text-dim)',
                                  textTransform: 'uppercase',
                                }}
                              >
                                Empty
                              </span>
                            )}
                          </div>
                          {loc.state && (
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                              {loc.state}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Step 3: Delivery Information Input & Save/Update */}
            {selectedDay && selectedLocationId && (
              <form
                onSubmit={handleSave}
                style={{
                  paddingTop: '18px',
                  borderTop: '1px solid var(--glass-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        background: 'var(--primary)',
                        color: '#fff',
                        fontSize: '11px',
                        fontWeight: 800,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                      }}
                    >
                      Step 3
                    </span>
                    <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                      {editingRecordId ? 'Update' : 'Enter'} Delivery Information —{' '}
                      <span style={{ color: 'var(--primary)' }}>
                        {selectedLocationObj?.city || selectedLocationObj?.name} ({selectedDay})
                      </span>
                    </h2>
                    {existingRuleForSelection && (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '3px 10px',
                          borderRadius: '999px',
                          background: 'rgba(16, 185, 129, 0.14)',
                          color: '#059669',
                        }}
                      >
                        Editing existing record
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleResetSelection}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--glass-border)',
                      background: 'transparent',
                      color: 'var(--text-dim)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <X size={14} /> Clear District Selection
                  </button>
                </div>

                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: 'var(--text-dim)',
                      textTransform: 'uppercase',
                      marginBottom: '8px',
                    }}
                  >
                    Custom Delivery Information *
                  </label>
                  <textarea
                    rows={4}
                    className="input-field"
                    value={deliveryInfoText}
                    onChange={(e) => setDeliveryInfoText(e.target.value)}
                    placeholder={`e.g. Orders placed for ${selectedLocationObj?.city || 'Coimbatore'} will be delivered on ${selectedDay}. Please ensure someone is available to receive the order.`}
                    maxLength={2000}
                    required
                    style={{
                      width: '100%',
                      resize: 'vertical',
                      minHeight: '110px',
                      lineHeight: 1.5,
                      padding: '14px',
                    }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', flexWrap: 'wrap', gap: '12px' }}>
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        cursor: 'pointer',
                        fontSize: '0.875rem',
                        fontWeight: 600,
                        color: 'var(--text-main)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.target.checked)}
                        style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }}
                      />
                      Show this delivery information on Customer Website
                    </label>
                    <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                      {deliveryInfoText.length} / 2000 characters
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-primary"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '11px 22px',
                      borderRadius: '12px',
                      fontWeight: 700,
                      fontSize: '0.9rem',
                      cursor: saving ? 'not-allowed' : 'pointer',
                      opacity: saving ? 0.7 : 1,
                    }}
                  >
                    {saving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />}
                    {editingRecordId ? 'Update Delivery Info' : 'Save Delivery Info'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Saved Delivery Information Table / Cards */}
          <div
            className="glass-card"
            style={{
              padding: '24px',
              borderRadius: '20px',
              border: '1px solid var(--glass-border)',
              background: 'var(--card-bg)',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '14px',
                marginBottom: '20px',
              }}
            >
              <div>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileText size={19} style={{ color: 'var(--primary)' }} />
                  Saved District Delivery Information ({filteredRecords.length})
                </h2>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-dim)', margin: '4px 0 0' }}>
                  Each record applies strictly to its selected district/location and delivery day.
                </p>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={15}
                    style={{
                      position: 'absolute',
                      left: '11px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-dim)',
                    }}
                  />
                  <input
                    type="text"
                    className="input-field"
                    placeholder="Search saved info..."
                    value={listSearch}
                    onChange={(e) => setListSearch(e.target.value)}
                    style={{ paddingLeft: '34px', height: '38px', width: '210px', fontSize: '0.85rem' }}
                  />
                </div>

                <select
                  className="input-field"
                  value={listDayFilter}
                  onChange={(e) => setListDayFilter(e.target.value)}
                  style={{ height: '38px', width: '150px', fontSize: '0.85rem' }}
                >
                  <option value="All">All Days</option>
                  {days.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <select
                  className="input-field"
                  value={listLocationFilter}
                  onChange={(e) => setListLocationFilter(e.target.value)}
                  style={{ height: '38px', width: '170px', fontSize: '0.85rem' }}
                >
                  <option value="All">All Districts</option>
                  {locations.map((loc) => (
                    <option key={loc._id} value={loc._id}>
                      {loc.city || loc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredRecords.length === 0 ? (
              <div
                style={{
                  padding: '44px 20px',
                  textAlign: 'center',
                  borderRadius: '16px',
                  border: '1px dashed var(--glass-border)',
                  color: 'var(--text-dim)',
                }}
              >
                <AlertCircle size={28} style={{ margin: '0 auto 10px', opacity: 0.6 }} />
                <p style={{ fontWeight: 600, margin: 0 }}>
                  No saved district delivery information matches the current filter.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {filteredRecords.map((rec) => {
                  const isConfirmingDelete = deleteConfirmId === rec._id;
                  const isDeleting = deletingId === rec._id;
                  return (
                    <div
                      key={rec._id}
                      style={{
                        padding: '16px 18px',
                        borderRadius: '16px',
                        border: editingRecordId === rec._id
                          ? '2px solid var(--primary)'
                          : '1px solid var(--glass-border)',
                        background: 'rgba(108, 93, 211, 0.03)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '16px',
                      }}
                    >
                      <div style={{ flex: '1 1 500px', minWidth: '240px' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '4px 10px',
                              borderRadius: '8px',
                              background: 'rgba(108, 93, 211, 0.14)',
                              color: 'var(--primary)',
                              fontSize: '12px',
                              fontWeight: 800,
                            }}
                          >
                            <CalendarDays size={13} />
                            {rec.deliveryDay}
                          </span>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '4px 10px',
                              borderRadius: '8px',
                              background: 'rgba(16, 185, 129, 0.12)',
                              color: '#059669',
                              fontSize: '12px',
                              fontWeight: 800,
                            }}
                          >
                            <MapPin size={13} />
                            {rec.locationName}
                            {rec.stateName ? `, ${rec.stateName}` : ''}
                          </span>
                          {rec.isActive === false ? (
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                padding: '3px 8px',
                                borderRadius: '999px',
                                background: 'rgba(245, 158, 11, 0.14)',
                                color: '#d97706',
                              }}
                            >
                              Hidden from Customers
                            </span>
                          ) : (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '11px',
                                fontWeight: 700,
                                padding: '3px 8px',
                                borderRadius: '999px',
                                background: 'rgba(16, 185, 129, 0.1)',
                                color: '#059669',
                              }}
                            >
                              <CheckCircle2 size={12} /> Active
                            </span>
                          )}
                        </div>

                        <p
                          style={{
                            margin: 0,
                            fontSize: '0.94rem',
                            lineHeight: 1.55,
                            color: 'var(--text-main)',
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {rec.deliveryInfo}
                        </p>

                        <p style={{ margin: '8px 0 0', fontSize: '11px', color: 'var(--text-dim)' }}>
                          Updated: {rec.updatedAt ? new Date(rec.updatedAt).toLocaleString('en-IN') : '-'}
                          {rec.updatedBy ? ` • By ${rec.updatedBy}` : ''}
                        </p>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => handleEditRecord(rec)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '8px 14px',
                            borderRadius: '10px',
                            border: '1px solid rgba(108, 93, 211, 0.35)',
                            background: 'rgba(108, 93, 211, 0.08)',
                            color: 'var(--primary)',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                          }}
                        >
                          <Edit3 size={14} /> Edit
                        </button>

                        {isConfirmingDelete ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => handleDeleteRecord(rec._id)}
                              disabled={isDeleting}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                padding: '8px 12px',
                                borderRadius: '10px',
                                border: 'none',
                                background: '#ef4444',
                                color: '#fff',
                                fontWeight: 700,
                                fontSize: '0.8rem',
                                cursor: isDeleting ? 'not-allowed' : 'pointer',
                              }}
                            >
                              {isDeleting ? <Loader2 size={13} className="animate-spin" /> : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              disabled={isDeleting}
                              style={{
                                padding: '8px 10px',
                                borderRadius: '10px',
                                border: '1px solid var(--glass-border)',
                                background: 'transparent',
                                color: 'var(--text-dim)',
                                fontWeight: 600,
                                fontSize: '0.8rem',
                                cursor: 'pointer',
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(rec._id)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '8px 14px',
                              borderRadius: '10px',
                              border: '1px solid rgba(239, 68, 68, 0.3)',
                              background: 'rgba(239, 68, 68, 0.08)',
                              color: '#ef4444',
                              fontWeight: 700,
                              fontSize: '0.82rem',
                              cursor: 'pointer',
                            }}
                          >
                            <Trash2 size={14} /> Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DistrictDeliveryInfo;
