import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { uploadApi, clearApiCache } from '../utils/api';
import { Package, ArrowLeft, Loader2, Image as ImageIcon, FileText, CheckCircle, Plus, Trash2, MapPin } from 'lucide-react';

const extractSellerLocationIds = (sellerObj, allLocations = []) => {
  if (!sellerObj || !Array.isArray(allLocations) || allLocations.length === 0) return [];
  const matched = new Set();
  const matchLocation = (entry) => {
    if (!entry) return;
    const rawId = typeof entry === 'object' ? (entry.locationId?._id || entry.locationId || entry._id) : entry;
    const rawDb = typeof entry === 'object' ? (entry.dbName || entry.name || '') : '';
    const rawCity = typeof entry === 'object' ? (entry.locationName || entry.city || '') : '';
    const normDb = (v) => {
      const s = String(v || '').trim().toLowerCase();
      return s === 'zudo-bangalore' ? 'zudo-bengaluru' : s;
    };
    const found = allLocations.find((l) =>
      (rawId && String(l._id) === String(rawId)) ||
      (rawDb && (normDb(l.dbName || l.name) === normDb(rawDb))) ||
      (rawCity && String(l.city || '').toLowerCase() === String(rawCity).toLowerCase())
    );
    if (found) matched.add(String(found._id));
  };

  if (Array.isArray(sellerObj?.assignedLocations) && sellerObj.assignedLocations.length > 0) {
    sellerObj.assignedLocations.forEach(matchLocation);
  }
  if (matched.size === 0) {
    matchLocation({
      locationId: sellerObj?.locationId,
      dbName: sellerObj?.dbName || sellerObj?.location?.dbName || sellerObj?.location?.name,
      locationName: sellerObj?.locationName || sellerObj?.location?.city
    });
  }
  return Array.from(matched);
};

const AddProduct = () => {
  const navigate = useNavigate();
  const storedLoc = localStorage.getItem('zudo_admin_location') || 'global';
  const isGlobalMode = !storedLoc || storedLoc === 'global';

  const [categories, setCategories] = useState([]);
  const [sellers, setSellers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [selectedLocationIds, setSelectedLocationIds] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [priceTiers, setPriceTiers] = useState([]);
  const [b2bVariants, setB2bVariants] = useState([]);
  const [b2cVariants, setB2cVariants] = useState([]);

  const [formData, setFormData] = useState({
    name: '',
    categoryId: '',
    subCategoryId: '',
    price: '0',
    b2bPrice: '0',
    priceBasis: 'per_package',
    gstPercent: 0,
    moq: 1,
    unit: 'BAG',
    packagingType: 'BAG',
    measurementUnit: 'kg',
    measurementBasis: 'KG',
    unitSize: 1,
    sellerId: '',
    stock: 0,
    hsn: '',
    stockStatus: 'Available',
    description: '',
    image: null,
    pdf: null
  });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [cats, sells, locs] = await Promise.all([
          api.get('/categories', { skipCache: true }),
          api.get('/sellers', { skipCache: true }),
          api.get('/locations/active', { skipCache: true })
        ]);
        const uniqCats = Array.from(new Map((cats.data || []).map(c => [String(c._id), c])).values());
        const uniqSells = Array.from(new Map((sells.data || []).map(s => [String(s._id), s])).values());
        const activeLocs = Array.isArray(locs.data) ? locs.data : [];
        setCategories(uniqCats);
        setSellers(uniqSells);
        setLocations(activeLocs);
        if (isGlobalMode) {
          setSelectedLocationIds(activeLocs.map(l => String(l._id)));
        }
      } catch (err) {
        console.error('Failed to fetch required data', err);
        setError('Failed to load categories or sellers');
      } finally {
        setLoadingData(false);
      }
    };
    fetchData();
  }, [isGlobalMode]);

  // Filter subcategories based on selected category
  const selectedCategory = categories.find(c => c._id === formData.categoryId);
  const subCategories = selectedCategory?.subCategories || [];

  const activeBranchObj = !isGlobalMode
    ? locations.find(l =>
        String(l._id) === String(storedLoc) ||
        String(l.dbName || '').toLowerCase() === String(storedLoc).toLowerCase() ||
        String(l.name || '').toLowerCase() === String(storedLoc).toLowerCase() ||
        String(l.city || '').toLowerCase() === String(storedLoc).toLowerCase()
      )
    : null;

  const availableSellers = isGlobalMode
    ? sellers
    : sellers.filter((s) => {
        if (!activeBranchObj) return true;
        const assignedIds = extractSellerLocationIds(s, locations);
        if (assignedIds.length === 0) return true;
        return assignedIds.includes(String(activeBranchObj._id));
      });

  const selectedSellerObj = sellers.find(s => String(s._id) === String(formData.sellerId)) || null;
  const sellerAssignedLocIds = selectedSellerObj ? extractSellerLocationIds(selectedSellerObj, locations) : [];
  const allowedLocationsForForm = (isGlobalMode && sellerAssignedLocIds.length > 0)
    ? locations.filter(l => sellerAssignedLocIds.includes(String(l._id)))
    : locations;

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (name === 'sellerId' && isGlobalMode) {
      if (!value) {
        setSelectedLocationIds(locations.map(l => String(l._id)));
      } else {
        const chosen = sellers.find(s => String(s._id) === String(value));
        const assignedIds = extractSellerLocationIds(chosen, locations);
        setSelectedLocationIds(assignedIds.length > 0 ? assignedIds : locations.map(l => String(l._id)));
      }
    }
  };

  const handleFileChange = (e) => {
    const { name, files } = e.target;
    setFormData(prev => ({ ...prev, [name]: files[0] }));
  };

  const handleAddTier = () => setPriceTiers([...priceTiers, { minQty: '', price: '' }]);
  const handleRemoveTier = (index) => setPriceTiers(priceTiers.filter((_, i) => i !== index));
  const handleTierChange = (index, field, value) => {
    const newTiers = [...priceTiers];
    newTiers[index][field] = value;
    setPriceTiers(newTiers);
  };

  const handleAddB2c = () => setB2cVariants([...b2cVariants, { packetSizeVal: '', packetSizeUnit: 'kg', price: '', stock: '' }]);
  const handleRemoveB2c = (index) => setB2cVariants(b2cVariants.filter((_, i) => i !== index));
  const handleB2cChange = (index, field, value) => {
    const newArr = [...b2cVariants];
    newArr[index][field] = value;
    setB2cVariants(newArr);
  };

  const handleAddB2b = () => setB2bVariants([...b2bVariants, { packetSizeVal: '', packetSizeUnit: 'kg', price: '', stock: '' }]);
  const handleRemoveB2b = (index) => setB2bVariants(b2bVariants.filter((_, i) => i !== index));
  const handleB2bChange = (index, field, value) => {
    const newArr = [...b2bVariants];
    newArr[index][field] = value;
    setB2bVariants(newArr);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const data = new FormData();
      Object.keys(formData).forEach(key => {
        if (formData[key] !== null && formData[key] !== '') {
          data.append(key, formData[key]);
        }
      });
      data.append('unit', (formData.unit || 'BAG').trim().toUpperCase());
      data.append('packagingType', (formData.packagingType || formData.unit || 'BAG').trim().toUpperCase());
      data.append('measurementBasis', (formData.measurementBasis || formData.measurementUnit || 'KG').trim().toUpperCase());
      data.append('measurementUnit', (formData.measurementBasis || formData.measurementUnit || 'KG').trim().toUpperCase());
      data.append('priceBasis', formData.priceBasis || 'per_package');
      data.append('isPackagePrice', formData.priceBasis === 'per_package');
      data.append('unitSize', parseFloat(formData.unitSize) || 1);

      const formattedB2c = b2cVariants
        .filter(v => v.packetSizeVal && v.price)
        .map(v => ({
          packetSize: `${v.packetSizeVal}${v.packetSizeUnit}`,
          unitSize: parseFloat(v.packetSizeVal) || parseFloat(formData.unitSize) || 1,
          price: parseFloat(v.price),
          stock: parseInt(v.stock) || 0
        }));

      const formattedB2b = b2bVariants
        .filter(v => v.packetSizeVal && v.price)
        .map(v => {
          const rawPrice = parseFloat(v.price) || 0;
          const uSize = parseFloat(v.packetSizeVal || v.unitSize) || 1;
          const mUnit = (v.packetSizeUnit || v.measurementBasis || formData.measurementBasis || formData.measurementUnit || 'KG').toUpperCase();
          const pType = (v.packagingType || formData.packagingType || formData.unit || 'BAG').toUpperCase();
          const vPriceBasis = v.priceBasis || formData.priceBasis || 'per_package';
          const isPkg = vPriceBasis === 'per_package';
          const pkgPrice = isPkg ? rawPrice : Math.round(rawPrice * uSize * 100) / 100;
          const basePrice = isPkg ? (uSize > 0 ? Math.round((rawPrice / uSize) * 100) / 100 : rawPrice) : rawPrice;
          return {
            packetSize: `${v.packetSizeVal}${v.packetSizeUnit}`,
            sizeValue: uSize,
            unitSize: uSize,
            measurementUnit: mUnit,
            measurementBasis: mUnit,
            packagingType: pType,
            priceBasis: vPriceBasis,
            isPackagePrice: isPkg,
            price: pkgPrice,
            sellerPrice: pkgPrice,
            sellerPricePerProductUnit: pkgPrice,
            sellerPricePerBaseUnit: basePrice,
            stock: parseInt(v.stock) || 0
          };
        });

      if (isGlobalMode) {
        if (selectedLocationIds.length === 0) {
          setError('Please select at least one branch location.');
          setSubmitting(false);
          return;
        }
        const allSelected = locations.length > 0 && selectedLocationIds.length === locations.length;
        data.append('locationIds', JSON.stringify(selectedLocationIds));
        data.append('allBranches', String(allSelected));
      }

      data.append('priceTiers', JSON.stringify(priceTiers.filter(t => t.minQty && t.price)));
      data.append('b2c', JSON.stringify(formattedB2c));
      data.append('b2b', JSON.stringify(formattedB2b));

      await uploadApi.post('/products', data, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      clearApiCache('/products');
      navigate('/products');
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || 'Failed to create product');
      setSubmitting(false);
    }
  };

  if (loadingData) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: '64px' }}><Loader2 className="animate-spin" size={32} color="#6366f1" /></div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '800px', margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <button
          onClick={() => navigate('/products')}
          style={{ background: 'var(--input-bg)', border: 'none', color: 'var(--text-main)', width: '40px', height: '40px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
        >
          <ArrowLeft size={20} />
        </button>
        <div>
          <h2 style={{ fontSize: '24px', fontWeight: 700 }}>Add New Product</h2>
          <p style={{ fontSize: '14px', color: 'var(--text-dim)' }}>Create a new item in your inventory</p>
        </div>
      </div>

      {error && (
        <div style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', padding: '16px', borderRadius: '12px', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="glass-card" style={{ padding: '32px', borderRadius: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>

        {/* Basic Details */}
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Package size={18} color="#6366f1" /> Basic Details
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>Product Name *</label>
              <input type="text" name="name" className="input-field" value={formData.name} onChange={handleInputChange} required placeholder="Enter product name" />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>Description</label>
              <textarea name="description" className="input-field" value={formData.description} onChange={handleInputChange} placeholder="Enter description" style={{ minHeight: '100px', resize: 'vertical' }}></textarea>
            </div>
          </div>
        </div>

        <hr style={{ border: 'none', borderTop: '1px solid var(--glass-border)' }} />

        {/* Classification */}
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', color: 'var(--text-main)' }}>Classification & Seller</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>Category *</label>
              <select name="categoryId" className="input-field" value={formData.categoryId} onChange={handleInputChange} required>
                <option value="">Select Category</option>
                {categories.map(cat => (
                  <option key={cat._id} value={cat._id}>{cat.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>SubCategory</label>
              <select name="subCategoryId" className="input-field" value={formData.subCategoryId} onChange={handleInputChange} disabled={!formData.categoryId}>
                <option value="">Select SubCategory (Optional)</option>
                {subCategories.map(sub => (
                  <option key={sub._id} value={sub._id}>{sub.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>Assign Seller</label>
              <select name="sellerId" className="input-field" value={formData.sellerId} onChange={handleInputChange}>
                <option value="">Select Seller (Optional)</option>
                {availableSellers.map(seller => (
                  <option key={seller._id} value={seller._id}>{seller.storeName || seller.businessName || seller.name}</option>
                ))}
              </select>
            </div>
          </div>
          {isGlobalMode && locations.length > 0 && (
            <div style={{ marginTop: '16px', padding: '14px', borderRadius: '14px', background: 'rgba(99, 102, 241, 0.05)', border: '1px solid rgba(99, 102, 241, 0.18)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MapPin size={15} color="#6366f1" /> Show Product in Branches *
                  {sellerAssignedLocIds.length > 0 && (
                    <span style={{ fontSize: '11px', fontWeight: 500, color: '#6366f1' }}>
                      (Filtered to seller's assigned locations)
                    </span>
                  )}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const targetIds = allowedLocationsForForm.map(l => String(l._id));
                    const allSelected = targetIds.length > 0 && targetIds.every(id => selectedLocationIds.includes(id));
                    setSelectedLocationIds(allSelected ? [] : targetIds);
                  }}
                  style={{ background: 'transparent', border: 'none', color: '#6366f1', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  {allowedLocationsForForm.length > 0 && allowedLocationsForForm.every(l => selectedLocationIds.includes(String(l._id)))
                    ? 'Clear All'
                    : `Select All (${allowedLocationsForForm.length})`}
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {allowedLocationsForForm.map(loc => {
                  const idStr = String(loc._id);
                  const checked = selectedLocationIds.includes(idStr);
                  return (
                    <label key={loc._id} style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      background: checked ? 'rgba(99, 102, 241, 0.14)' : 'var(--input-bg)',
                      border: checked ? '1px solid rgba(99, 102, 241, 0.4)' : '1px solid var(--glass-border)',
                      color: checked ? '#6366f1' : 'var(--text-main)'
                    }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setSelectedLocationIds(prev =>
                          prev.includes(idStr) ? prev.filter(id => id !== idStr) : [...prev, idStr]
                        )}
                        style={{ accentColor: '#6366f1' }}
                      />
                      <span>{loc.city}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <hr style={{ border: 'none', borderTop: '1px solid var(--glass-border)' }} />

        {/* Pricing & Inventory */}
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', color: 'var(--text-main)' }}>Pricing & Inventory</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px' }}>

            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>Stock Quantity *</label>
              <input type="number" name="stock" className="input-field" value={formData.stock} onChange={handleInputChange} required min="0" />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>MOQ *</label>
              <input type="number" name="moq" className="input-field" value={formData.moq} onChange={handleInputChange} required min="1" />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>GST % *</label>
              <input type="number" name="gstPercent" className="input-field" value={formData.gstPercent} onChange={handleInputChange} required min="0" step="0.1" />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>Price Calculation Basis *</label>
              <select 
                name="priceBasis" 
                className="input-field" 
                value={formData.priceBasis || 'per_unit'} 
                onChange={handleInputChange} 
                required
              >
                <option value="per_unit">Method A – Base Measurement Unit Pricing (e.g. ₹50/KG)</option>
                <option value="per_package">Method B – Complete Package Pricing (e.g. ₹1,500/Bag)</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>Packaging / Unit Type *</label>
              <select 
                name="unit" 
                className="input-field" 
                value={formData.unit} 
                onChange={(e) => {
                  const val = e.target.value;
                  const autoMeas = ['kg', 'ton', 'ltr', 'g', 'ml', 'pcs'].includes(val.toLowerCase()) ? val.toLowerCase() : (formData.measurementUnit || 'kg');
                  setFormData({ ...formData, unit: val, packagingType: val, measurementUnit: autoMeas, measurementBasis: autoMeas.toUpperCase() });
                }} 
                required
              >
                <option value="BAG">BAG</option>
                <option value="BOX">BOX</option>
                <option value="TIN">TIN</option>
                <option value="BOTTLE">BOTTLE</option>
                <option value="PACK">PACK</option>
                <option value="PIECE">PIECE</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>
                Measurement Basis * <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>(e.g. KG for Bag of Rice)</span>
              </label>
              <select 
                name="measurementUnit" 
                className="input-field" 
                value={formData.measurementUnit || 'kg'} 
                onChange={(e) => {
                  const val = e.target.value;
                  setFormData({ ...formData, measurementUnit: val, measurementBasis: val.toUpperCase() });
                }} 
                required
              >
                <option value="kg">KG</option>
                <option value="g">Gram (g)</option>
                <option value="ton">Ton</option>
                <option value="ltr">Litre</option>
                <option value="ml">Millilitre (ml)</option>
                <option value="pcs">Piece</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 500 }}>
                Unit Size * <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>(e.g. 30 for 30 {(formData.measurementUnit || 'KG').toUpperCase()} per {formData.unit})</span>
              </label>
              <input 
                type="number" 
                name="unitSize" 
                className="input-field" 
                value={formData.unitSize} 
                onChange={handleInputChange} 
                required 
                min="0.01" 
                step="any" 
                placeholder="e.g. 30" 
              />
            </div>
          </div>

          {/* Package Specification Display */}
          <div style={{
            marginTop: '16px',
            background: 'rgba(99, 102, 241, 0.08)',
            border: '1px solid rgba(99, 102, 241, 0.25)',
            padding: '12px 16px',
            borderRadius: '10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div>
              <span style={{ fontSize: '11px', color: 'var(--text-dim)', textTransform: 'uppercase', fontWeight: 700 }}>Package Specification</span>
              <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-main)' }}>
                1 {(formData.unit || 'BAG').toUpperCase()} = {formData.unitSize || 1} {(formData.measurementUnit || 'KG').toUpperCase()}
              </div>
            </div>
            <div>
              <span style={{ fontSize: '11px', color: 'var(--text-dim)', textTransform: 'uppercase', fontWeight: 700 }}>Price Calculation</span>
              <div style={{ fontSize: '15px', fontWeight: 800, color: '#10b981' }}>
                {formData.priceBasis === 'per_package' ? 'Method B: Complete Package Price' : 'Method A: Price × Unit Size'}
              </div>
            </div>
          </div>

          <div style={{ marginTop: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>B2B Tiered Pricing</h4>
              <button type="button" onClick={handleAddTier} style={{ background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', border: 'none', padding: '6px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Plus size={14} /> Add Tier
              </button>
            </div>
            {priceTiers.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {priceTiers.map((tier, index) => (
                  <div key={index} style={{ display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-dim)', marginBottom: '4px' }}>Min Quantity</label>
                      <input type="number" className="input-field" value={tier.minQty} onChange={(e) => handleTierChange(index, 'minQty', e.target.value)} placeholder="e.g. 50" min="2" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-dim)', marginBottom: '4px' }}>Price per Unit (₹)</label>
                      <input type="number" className="input-field" value={tier.price} onChange={(e) => handleTierChange(index, 'price', e.target.value)} placeholder="e.g. 190" min="0" step="0.01" />
                    </div>
                    <button type="button" onClick={() => handleRemoveTier(index)} style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', padding: '10px', borderRadius: '8px', cursor: 'pointer', height: '40px', display: 'flex', alignItems: 'center' }}>
                      <Plus size={16} style={{ transform: 'rotate(45deg)' }} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* B2C Size Variants Section */}
          <div style={{ marginTop: '24px', borderTop: '1px solid var(--glass-border)', paddingTop: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>B2C Size Variants</h4>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>Configure packet sizes with custom B2C pricing and stock.</p>
              </div>
              <button type="button" onClick={handleAddB2c} style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', border: 'none', padding: '6px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Plus size={14} /> Add B2C Variant
              </button>
            </div>
            {b2cVariants.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {b2cVariants.map((variant, index) => (
                  <div key={index} style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', background: 'var(--card-bg)', padding: '12px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ flex: 1.5 }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-dim)', marginBottom: '4px' }}>Size Value *</label>
                      <input type="number" className="input-field" style={{ height: '36px', padding: '0 8px', fontSize: '13px' }} value={variant.packetSizeVal} onChange={(e) => handleB2cChange(index, 'packetSizeVal', e.target.value)} placeholder="e.g. 500" required min="0" step="0.01" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-dim)', marginBottom: '4px' }}>Unit *</label>
                      <select className="input-field" style={{ height: '36px', padding: '0 8px', fontSize: '13px', cursor: 'pointer' }} value={variant.packetSizeUnit} onChange={(e) => handleB2cChange(index, 'packetSizeUnit', e.target.value)} required>
                        <option value="g">g</option>
                        <option value="kg">kg</option>
                        <option value="ltr">ltr</option>
                        <option value="ml">ml</option>
                        <option value="pcs">pcs</option>
                        <option value="bag">bag</option>
                      </select>
                    </div>
                    <div style={{ flex: 1.5 }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-dim)', marginBottom: '4px' }}>B2C Price (₹) *</label>
                      <input type="number" className="input-field" style={{ height: '36px', padding: '0 8px', fontSize: '13px' }} value={variant.price} onChange={(e) => handleB2cChange(index, 'price', e.target.value)} placeholder="Price" min="0" step="0.01" required />
                    </div>
                    <div style={{ flex: 1.2 }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-dim)', marginBottom: '4px' }}>Stock *</label>
                      <input type="number" className="input-field" style={{ height: '36px', padding: '0 8px', fontSize: '13px' }} value={variant.stock} onChange={(e) => handleB2cChange(index, 'stock', e.target.value)} placeholder="Stock" min="0" required />
                    </div>
                    <button type="button" onClick={() => handleRemoveB2c(index)} style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', padding: '8px', borderRadius: '8px', cursor: 'pointer', height: '36px', display: 'flex', alignItems: 'center' }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* B2B Size Variants Section */}
          <div style={{ marginTop: '24px', borderTop: '1px solid var(--glass-border)', paddingTop: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>B2B Size Variants</h4>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>Configure packet sizes with custom B2B pricing and stock.</p>
              </div>
              <button type="button" onClick={handleAddB2b} style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b', border: 'none', padding: '6px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Plus size={14} /> Add B2B Variant
              </button>
            </div>
            {b2bVariants.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {b2bVariants.map((variant, index) => (
                  <div key={index} style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', background: 'var(--card-bg)', padding: '12px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ flex: 1.5 }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-dim)', marginBottom: '4px' }}>Size Value *</label>
                      <input type="number" className="input-field" style={{ height: '36px', padding: '0 8px', fontSize: '13px' }} value={variant.packetSizeVal} onChange={(e) => handleB2bChange(index, 'packetSizeVal', e.target.value)} placeholder="e.g. 500" required min="0" step="0.01" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-dim)', marginBottom: '4px' }}>Unit *</label>
                      <select className="input-field" style={{ height: '36px', padding: '0 8px', fontSize: '13px', cursor: 'pointer' }} value={variant.packetSizeUnit} onChange={(e) => handleB2bChange(index, 'packetSizeUnit', e.target.value)} required>
                        <option value="g">g</option>
                        <option value="kg">kg</option>
                        <option value="ltr">ltr</option>
                        <option value="ml">ml</option>
                        <option value="pcs">pcs</option>
                        <option value="bag">bag</option>
                      </select>
                    </div>
                    <div style={{ flex: 1.5 }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-dim)', marginBottom: '4px' }}>B2B Price (₹) *</label>
                      <input type="number" className="input-field" style={{ height: '36px', padding: '0 8px', fontSize: '13px' }} value={variant.price} onChange={(e) => handleB2bChange(index, 'price', e.target.value)} placeholder="Price" min="0" step="0.01" required />
                    </div>
                    <div style={{ flex: 1.2 }}>
                      <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-dim)', marginBottom: '4px' }}>Stock *</label>
                      <input type="number" className="input-field" style={{ height: '36px', padding: '0 8px', fontSize: '13px' }} value={variant.stock} onChange={(e) => handleB2bChange(index, 'stock', e.target.value)} placeholder="Stock" min="0" required />
                    </div>
                    <button type="button" onClick={() => handleRemoveB2b(index)} style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none', padding: '8px', borderRadius: '8px', cursor: 'pointer', height: '36px', display: 'flex', alignItems: 'center' }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <hr style={{ border: 'none', borderTop: '1px solid var(--glass-border)' }} />

        {/* Media */}
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', color: 'var(--text-main)' }}>Media Assets</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
            <div style={{ background: 'var(--card-bg)', padding: '24px', borderRadius: '16px', border: '1px dashed var(--glass-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                <div style={{ padding: '10px', background: 'rgba(99, 102, 241, 0.1)', borderRadius: '10px', color: '#6366f1' }}>
                  <ImageIcon size={20} />
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 600 }}>Product Image *</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>JPEG, PNG, WEBP</div>
                </div>
              </div>
              <input type="file" name="image" onChange={handleFileChange} accept="image/*" required style={{ width: '100%', fontSize: '13px' }} />
            </div>

            <div style={{ background: 'var(--card-bg)', padding: '24px', borderRadius: '16px', border: '1px dashed var(--glass-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                <div style={{ padding: '10px', background: 'rgba(236, 72, 153, 0.1)', borderRadius: '10px', color: '#ec4899' }}>
                  <FileText size={20} />
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 600 }}>Product Brochure / PDF</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>PDF document (Optional)</div>
                </div>
              </div>
              <input type="file" name="pdf" onChange={handleFileChange} accept="application/pdf" style={{ width: '100%', fontSize: '13px' }} />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
          <button type="submit" className="btn-primary" disabled={submitting} style={{ padding: '14px 32px', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            {submitting ? <Loader2 className="animate-spin" size={18} /> : <><CheckCircle size={18} /> Create Product</>}
          </button>
        </div>
      </form>
    </div>
  );
};

export default AddProduct;
