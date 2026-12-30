import toast from 'react-hot-toast';
import React, { useState, useEffect } from 'react';
import api, { uploadApi, clearApiCache } from '../utils/api';
import { getFullUrl } from '../utils/media_utils';
import { useSocket } from '../context/SocketContext';
import { Layers, Loader2, Plus, XCircle, Trash2, MapPin, Filter } from 'lucide-react';

const SubCategories = () => {
  const { refreshFlag } = useSocket();
  const storedLoc = localStorage.getItem('zudo_admin_location') || 'global';
  const isGlobalMode = !storedLoc || storedLoc === 'global';

  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [selectedBranchFilter, setSelectedBranchFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [showAddSubCategory, setShowAddSubCategory] = useState(false);
  const [formData, setFormData] = useState({ name: '', image: null, categoryId: '', selectedLocationIds: [] });
  const [submitting, setSubmitting] = useState(false);
  const [deleteSubTarget, setDeleteSubTarget] = useState(null);
  const [deletingSub, setDeletingSub] = useState(false);

  const getItemBranches = (item, fallbackItem = null) => {
    const src = (Array.isArray(item?.locations) && item.locations.length > 0) ? item : fallbackItem;
    if (Array.isArray(src?.locations) && src.locations.length > 0) {
      return src.locations.map(l => ({ id: String(l._id), city: l.city || l.name || '' })).filter(b => b.city);
    }
    if (src?.locationName) {
      return [{ id: String(src.locationId || ''), city: src.locationName }];
    }
    if (src?.location?.city) {
      return [{ id: String(src.location._id || src.locationId || ''), city: src.location.city }];
    }
    return [];
  };

  const fetchCategories = async (skipCache = false) => {
    try {
      const [catRes, locRes] = await Promise.allSettled([
        api.get('/categories', skipCache ? { skipCache: true } : {}),
        api.get('/locations/active', { skipCache: true })
      ]);
      if (catRes.status === 'fulfilled') {
        setCategories(Array.isArray(catRes.value.data) ? catRes.value.data : []);
      }
      if (locRes.status === 'fulfilled' && Array.isArray(locRes.value.data)) {
        setLocations(locRes.value.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, [refreshFlag]);

  const openAddModal = () => {
    setFormData({
      name: '',
      image: null,
      categoryId: '',
      selectedLocationIds: isGlobalMode ? locations.map(l => String(l._id)) : [String(storedLoc)]
    });
    setShowAddSubCategory(true);
  };

  const toggleTargetBranch = (locId) => {
    const idStr = String(locId);
    setFormData(prev => ({
      ...prev,
      selectedLocationIds: prev.selectedLocationIds.includes(idStr)
        ? prev.selectedLocationIds.filter(id => id !== idStr)
        : [...prev.selectedLocationIds, idStr]
    }));
  };

  const handleDeleteSubCategory = (id) => {
    const targetSub = subCategories.find((s) => String(s._id) === String(id));
    setDeleteSubTarget({
      id,
      name: targetSub?.name || 'this subcategory'
    });
  };

  const executeDeleteSubCategory = async () => {
    if (!deleteSubTarget || deletingSub) return;
    setDeletingSub(true);
    try {
      await api.delete(`/categories/sub/${deleteSubTarget.id}`);
      clearApiCache('/categories');
      clearApiCache('/subcategories');
      toast.success('Subcategory deleted successfully');
      setDeleteSubTarget(null);
      fetchCategories(true);
    } catch (error) {
      console.error("Error deleting subcategory", error);
      toast.error(error?.response?.data?.message || "Failed to delete subcategory");
    } finally {
      setDeletingSub(false);
    }
  };

  const handleImageChange = (e) => {
    setFormData({ ...formData, image: e.target.files[0] });
  };

  const handleAddSubCategory = async (e) => {
    e.preventDefault();
    if (!formData.categoryId) {
      toast.error('Please select a parent category');
      return;
    }
    if (isGlobalMode && formData.selectedLocationIds.length === 0) {
      toast.error('Please select at least one branch location');
      return;
    }
    setSubmitting(true);
    try {
      let imageUrl = '';
      if (formData.image) {
        const fileData = new FormData();
        fileData.append('file', formData.image);
        const uploadRes = await uploadApi.post('/upload', fileData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        imageUrl = uploadRes.data.url;
      }
      const allSelected = locations.length > 0 && formData.selectedLocationIds.length === locations.length;
      await api.post('/categories/sub', {
        name: formData.name,
        imageUrl,
        categoryId: formData.categoryId,
        ...(isGlobalMode ? { locationIds: formData.selectedLocationIds, allBranches: allSelected } : {})
      });
      clearApiCache('/categories');
      clearApiCache('/subcategories');
      setShowAddSubCategory(false);
      setFormData({ name: '', image: null, categoryId: '', selectedLocationIds: [] });
      toast.success('Subcategory added successfully');
      fetchCategories(true);
    } catch (err) {
      console.error(err);
      toast.error(err?.response?.data?.message || 'Failed to add subcategory');
    } finally {
      setSubmitting(false);
    }
  };

  // Flatten subcategories
  const subCategories = [];
  const seenSubIds = new Set();
  categories.forEach(cat => {
    if (cat.subCategories) {
      cat.subCategories.forEach(sub => {
        const subId = String(sub._id);
        if (seenSubIds.has(subId)) return;
        seenSubIds.add(subId);
        subCategories.push({
          ...sub,
          parentCategoryName: cat.name,
          branches: getItemBranches(sub, cat)
        });
      });
    }
  });

  const filteredSubCategories = subCategories.filter(sub => {
    if (selectedBranchFilter === 'all') return true;
    if (!sub.branches || sub.branches.length === 0) return false;
    return sub.branches.some(b => b.id === selectedBranchFilter || b.city.toLowerCase() === selectedBranchFilter.toLowerCase());
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <h2 style={{ fontSize: '24px', fontWeight: 700 }}>SubCategories Management</h2>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          {locations.length > 0 && (
            <div style={{ position: 'relative', minWidth: '180px' }}>
              <Filter size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
              <select
                className="input-field"
                value={selectedBranchFilter}
                onChange={(e) => setSelectedBranchFilter(e.target.value)}
                style={{ paddingLeft: '36px', cursor: 'pointer' }}
              >
                <option value="all">All Branches ({locations.length})</option>
                {locations.map(loc => (
                  <option key={loc._id} value={String(loc._id)}>{loc.city}</option>
                ))}
              </select>
            </div>
          )}
          <button className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={openAddModal}>
            <Plus size={18} /> <span>Add SubCategory</span>
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '24px' }}>
        {loading ? (
          <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '48px' }}><Loader2 className="animate-spin" style={{ margin: '0 auto' }} /></div>
        ) : filteredSubCategories.length === 0 ? (
          <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '48px', color: 'var(--text-dim)' }}>No subcategories found for the selected branch.</div>
        ) : filteredSubCategories.map(sub => (
          <div key={sub._id} className="glass-card" style={{ padding: '24px', borderRadius: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '8px' }}>
                {sub.imageUrl ? (
                  <img src={getFullUrl(sub.imageUrl)} onError={(e) => { e.target.onerror = null; e.target.src = 'https://placehold.co/50x50?text=No+Image'; }} alt="" style={{ width: '50px', height: '50px', borderRadius: '12px', objectFit: 'cover' }} />
                ) : (
                  <div style={{ width: '50px', height: '50px', borderRadius: '12px', background: 'var(--input-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Layers size={24} color="var(--text-dim)" />
                  </div>
                )}
                <div>
                  <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{sub.name}</h3>
                  <p style={{ fontSize: '13px', color: 'var(--text-dim)', marginTop: '4px' }}>Parent: <span style={{ color: 'var(--text-main)' }}>{sub.parentCategoryName}</span></p>
                  {sub.branches && sub.branches.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                      {sub.branches.map((b, idx) => (
                        <span key={`${b.id}-${idx}`} style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          fontSize: '10px',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '6px',
                          background: 'rgba(99, 102, 241, 0.12)',
                          color: 'var(--primary)',
                          border: '1px solid rgba(99, 102, 241, 0.25)'
                        }}>
                          <MapPin size={9} /> {b.city}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <button
                onClick={() => handleDeleteSubCategory(sub._id)}
                style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  color: '#ef4444',
                  border: 'none',
                  padding: '8px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Delete Subcategory"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {showAddSubCategory && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '420px', borderRadius: '32px', overflow: 'hidden', border: '1px solid var(--glass-border)' }}>
            <div style={{ padding: '28px 32px', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--card-bg)' }}>
              <h3 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>Add SubCategory</h3>
              <button onClick={() => setShowAddSubCategory(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
                <XCircle size={24} />
              </button>
            </div>
            <div style={{ padding: '28px 32px' }}>
              <form onSubmit={handleAddSubCategory} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px' }}>Parent Category</label>
                  <select className="input-field" value={formData.categoryId} onChange={(e) => setFormData({...formData, categoryId: e.target.value})} required>
                    <option value="">Select a category</option>
                    {categories.map(cat => (
                      <option key={cat._id} value={cat._id}>{cat.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px' }}>SubCategory Name</label>
                  <input type="text" className="input-field" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} required placeholder="Enter subcategory name" />
                </div>
                {isGlobalMode && locations.length > 0 && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)' }}>Show in Branches</label>
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({
                          ...prev,
                          selectedLocationIds: prev.selectedLocationIds.length === locations.length ? [] : locations.map(l => String(l._id))
                        }))}
                        style={{ background: 'transparent', border: 'none', color: 'var(--primary)', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {formData.selectedLocationIds.length === locations.length ? 'Clear All' : 'Select All'}
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {locations.map(loc => {
                        const checked = formData.selectedLocationIds.includes(String(loc._id));
                        return (
                          <label key={loc._id} style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 10px',
                            borderRadius: '8px',
                            fontSize: '12px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            background: checked ? 'rgba(99, 102, 241, 0.14)' : 'var(--input-bg)',
                            border: checked ? '1px solid rgba(99, 102, 241, 0.4)' : '1px solid var(--glass-border)',
                            color: checked ? 'var(--primary)' : 'var(--text-main)'
                          }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTargetBranch(loc._id)}
                              style={{ accentColor: 'var(--primary)' }}
                            />
                            <span>{loc.city}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px' }}>SubCategory Image (Optional)</label>
                  <input type="file" className="input-field" onChange={handleImageChange} accept="image/*" />
                </div>
                <button type="submit" className="btn-primary" disabled={submitting} style={{ marginTop: '8px' }}>
                  {submitting ? <Loader2 className="animate-spin" size={18} /> : 'Save SubCategory'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {deleteSubTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '20px'
          }}
          onClick={() => !deletingSub && setDeleteSubTarget(null)}
        >
          <div
            className="dropdown-smooth"
            style={{
              background: 'var(--bg-sidebar, #ffffff)',
              padding: '28px',
              borderRadius: '24px',
              border: '1px solid var(--glass-border)',
              width: '420px',
              maxWidth: '100%',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.28)',
              textAlign: 'center'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: 'rgba(239, 68, 68, 0.12)',
              color: '#ef4444',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px'
            }}>
              <Trash2 size={26} />
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Delete Subcategory?
            </h3>
            <p style={{ margin: '0 0 22px', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Are you sure you want to delete <strong style={{ color: 'var(--text-primary)' }}>"{deleteSubTarget.name}"</strong>? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => setDeleteSubTarget(null)}
                disabled={deletingSub}
                style={{
                  flex: 1,
                  padding: '11px 16px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-main)',
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                  cursor: deletingSub ? 'not-allowed' : 'pointer',
                  fontSize: '0.9rem'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeDeleteSubCategory}
                disabled={deletingSub}
                style={{
                  flex: 1,
                  padding: '11px 16px',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#ef4444',
                  color: 'white',
                  fontWeight: 600,
                  cursor: deletingSub ? 'not-allowed' : 'pointer',
                  fontSize: '0.9rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  opacity: deletingSub ? 0.75 : 1
                }}
              >
                {deletingSub ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                {deletingSub ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SubCategories;
