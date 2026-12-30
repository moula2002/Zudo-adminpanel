import toast from 'react-hot-toast';
import React, { useState, useEffect } from 'react';
import api, { uploadApi, clearApiCache } from '../utils/api';
import { getFullUrl } from '../utils/media_utils';
import { useSocket } from '../context/SocketContext';
import { Layers, ChevronRight, Loader2, Plus, XCircle, Trash2, MapPin, Filter } from 'lucide-react';

const Categories = () => {
  const { refreshFlag } = useSocket();
  const storedLoc = localStorage.getItem('zudo_admin_location') || 'global';
  const isGlobalMode = !storedLoc || storedLoc === 'global';

  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [selectedBranchFilter, setSelectedBranchFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [formData, setFormData] = useState({ name: '', image: null, selectedLocationIds: [] });
  const [submitting, setSubmitting] = useState(false);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState(null);
  const [deletingItem, setDeletingItem] = useState(false);

  const getItemBranches = (item) => {
    if (Array.isArray(item?.locations) && item.locations.length > 0) {
      return item.locations.map(l => ({ id: String(l._id), city: l.city || l.name || '' })).filter(b => b.city);
    }
    if (item?.locationName) {
      return [{ id: String(item.locationId || ''), city: item.locationName }];
    }
    if (item?.location?.city) {
      return [{ id: String(item.location._id || item.locationId || ''), city: item.location.city }];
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
      selectedLocationIds: isGlobalMode ? locations.map(l => String(l._id)) : [String(storedLoc)]
    });
    setShowAddCategory(true);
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

  const handleDeleteCategory = (id) => {
    const targetCategory = categories.find((c) => String(c._id) === String(id));
    setDeleteConfirmTarget({
      type: 'category',
      id,
      name: targetCategory?.name || 'this category'
    });
  };

  const handleDeleteSubCategory = (categoryId, subId) => {
    const parentCategory = categories.find((c) => String(c._id) === String(categoryId));
    const targetSub = parentCategory?.subCategories?.find((s) => String(s._id) === String(subId));
    setDeleteConfirmTarget({
      type: 'subcategory',
      id: subId,
      name: targetSub?.name || 'this subcategory'
    });
  };

  const executeDeleteConfirm = async () => {
    if (!deleteConfirmTarget || deletingItem) return;
    setDeletingItem(true);
    const isCategory = deleteConfirmTarget.type === 'category';
    try {
      await api.delete(isCategory ? `/categories/${deleteConfirmTarget.id}` : `/categories/sub/${deleteConfirmTarget.id}`);
      clearApiCache('/categories');
      clearApiCache('/subcategories');
      toast.success(isCategory ? 'Category deleted successfully' : 'Subcategory deleted successfully');
      setDeleteConfirmTarget(null);
      fetchCategories(true);
    } catch (error) {
      console.error(isCategory ? 'Error deleting category' : 'Error deleting subcategory', error);
      toast.error(error?.response?.data?.message || (isCategory ? 'Failed to delete category' : 'Failed to delete subcategory'));
    } finally {
      setDeletingItem(false);
    }
  };

  const handleImageChange = (e) => {
    setFormData({ ...formData, image: e.target.files[0] });
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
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
      await api.post('/categories', {
        name: formData.name,
        imageUrl,
        ...(isGlobalMode ? { locationIds: formData.selectedLocationIds, allBranches: allSelected } : {})
      });
      clearApiCache('/categories');
      clearApiCache('/subcategories');
      setShowAddCategory(false);
      setFormData({ name: '', image: null, selectedLocationIds: [] });
      toast.success('Category added successfully');
      fetchCategories(true);
    } catch (err) {
      console.error(err);
      toast.error(err?.response?.data?.message || 'Failed to add category');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredCategories = categories.filter(cat => {
    if (selectedBranchFilter === 'all') return true;
    const branches = getItemBranches(cat);
    if (branches.length === 0) return false;
    return branches.some(b => b.id === selectedBranchFilter || b.city.toLowerCase() === selectedBranchFilter.toLowerCase());
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <h2 style={{ fontSize: '24px', fontWeight: 700 }}>Categories Management</h2>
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
            <Plus size={18} /> <span>Add Category</span>
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '24px' }}>
        {loading ? (
          <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '48px' }}><Loader2 className="animate-spin" style={{ margin: '0 auto' }} /></div>
        ) : filteredCategories.length === 0 ? (
          <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '48px', color: 'var(--text-dim)' }}>No categories found for the selected branch.</div>
        ) : filteredCategories.map(cat => {
          const branches = getItemBranches(cat);
          return (
          <div key={cat._id} className="glass-card" style={{ padding: '24px', borderRadius: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                {cat.imageUrl ? (
                  <img src={getFullUrl(cat.imageUrl)} onError={(e) => { e.target.onerror = null; e.target.src = 'https://placehold.co/50x50?text=No+Image'; }} alt="" style={{ width: '50px', height: '50px', borderRadius: '12px', objectFit: 'cover' }} />
                ) : (
                  <div style={{ width: '50px', height: '50px', borderRadius: '12px', background: 'var(--input-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Layers size={24} color="var(--text-dim)" />
                  </div>
                )}
                <div>
                  <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{cat.name}</h3>
                  {branches.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                      {branches.map((b, idx) => (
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
                onClick={() => handleDeleteCategory(cat._id)}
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
                title="Delete Category"
              >
                <Trash2 size={16} />
              </button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <p style={{ fontSize: '12px', color: 'var(--text-dim)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '1px' }}>Subcategories</p>
              {cat.subCategories?.map(sub => (
                <div key={sub._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px', background: 'rgba(255,255,255,0.03)', borderRadius: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {sub.imageUrl && <img src={getFullUrl(sub.imageUrl)} onError={(e) => { e.target.onerror = null; e.target.src = 'https://placehold.co/24x24?text=No+Image'; }} alt="" style={{ width: '24px', height: '24px', borderRadius: '6px', objectFit: 'cover' }} />}
                    <span style={{ fontSize: '14px' }}>{sub.name}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      onClick={() => handleDeleteSubCategory(cat._id, sub._id)}
                      style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '4px', display: 'flex' }}
                      title="Delete Subcategory"
                    >
                      <Trash2 size={14} />
                    </button>
                    <ChevronRight size={14} style={{ color: 'var(--text-dim)' }} />
                  </div>
                </div>
              ))}
              {(!cat.subCategories || cat.subCategories.length === 0) && (
                <p style={{ fontSize: '13px', color: 'var(--text-dim)', fontStyle: 'italic' }}>No subcategories</p>
              )}
            </div>
          </div>
          );
        })}
      </div>

      {showAddCategory && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '420px', borderRadius: '32px', overflow: 'hidden', border: '1px solid var(--glass-border)' }}>
            <div style={{ padding: '28px 32px', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--card-bg)' }}>
              <h3 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>Add Category</h3>
              <button onClick={() => setShowAddCategory(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
                <XCircle size={24} />
              </button>
            </div>
            <div style={{ padding: '28px 32px' }}>
              <form onSubmit={handleAddCategory} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px' }}>Category Name</label>
                  <input type="text" className="input-field" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} required placeholder="Enter category name" />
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
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px' }}>Category Image</label>
                  <input type="file" className="input-field" onChange={handleImageChange} accept="image/*" />
                </div>
                <button type="submit" className="btn-primary" disabled={submitting} style={{ marginTop: '8px' }}>
                  {submitting ? <Loader2 className="animate-spin" size={18} /> : 'Save Category'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {deleteConfirmTarget && (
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
          onClick={() => !deletingItem && setDeleteConfirmTarget(null)}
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
              {deleteConfirmTarget.type === 'category' ? 'Delete Category?' : 'Delete Subcategory?'}
            </h3>
            <p style={{ margin: '0 0 22px', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Are you sure you want to delete <strong style={{ color: 'var(--text-primary)' }}>"{deleteConfirmTarget.name}"</strong>?
              {deleteConfirmTarget.type === 'category' ? ' All subcategories under this category may also be affected.' : ' This action cannot be undone.'}
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => setDeleteConfirmTarget(null)}
                disabled={deletingItem}
                style={{
                  flex: 1,
                  padding: '11px 16px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-main)',
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                  cursor: deletingItem ? 'not-allowed' : 'pointer',
                  fontSize: '0.9rem'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeDeleteConfirm}
                disabled={deletingItem}
                style={{
                  flex: 1,
                  padding: '11px 16px',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#ef4444',
                  color: 'white',
                  fontWeight: 600,
                  cursor: deletingItem ? 'not-allowed' : 'pointer',
                  fontSize: '0.9rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  opacity: deletingItem ? 0.75 : 1
                }}
              >
                {deletingItem ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                {deletingItem ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Categories;
