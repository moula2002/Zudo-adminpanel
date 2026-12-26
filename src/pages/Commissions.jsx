import toast from 'react-hot-toast';
import React, { useState, useEffect } from 'react';
import api, { clearApiCache } from '../utils/api';
import { getFullUrl } from '../utils/media_utils';
import { 
  Percent, 
  Layers, 
  Plus, 
  Trash2, 
  XCircle, 
  Loader2, 
  Save, 
  Edit3,
  BadgePercent,
  Coins,
  Download,
  MapPin
} from 'lucide-react';
import * as XLSX from 'xlsx';

const SUPPORTED_COMMISSION_UNITS = [
  { value: 'kg', label: 'Per KG (kg)' },
  { value: 'g', label: 'Per Gram (g)' },
  { value: 'ton', label: 'Per Ton (ton)' },
  { value: 'ltr', label: 'Per Litre (ltr)' },
  { value: 'ml', label: 'Per Millilitre (ml)' },
  { value: 'pcs', label: 'Per Piece (pcs)' },
  { value: 'tin', label: 'Per Tin (tin)' },
  { value: 'bag', label: 'Per Bag (bag)' }
];

const COMMON_UNITS = ['kg', 'g', 'ton', 'ltr', 'pcs', 'tin', 'bag', 'ml'];

const Commissions = () => {
  const currentAdmin = JSON.parse(localStorage.getItem('zudo_admin_user') || '{}');
  const rawStoredLoc = localStorage.getItem('zudo_admin_location') || currentAdmin.locationId || 'global';
  const isBranchScopedAdmin = Boolean(rawStoredLoc && rawStoredLoc !== 'global');

  const [locations, setLocations] = useState([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [selectedLocationId, setSelectedLocationId] = useState(isBranchScopedAdmin ? rawStoredLoc : '');
  const [pincodes, setPincodes] = useState([]);
  const [pincodesLoading, setPincodesLoading] = useState(false);
  const [selectedPincode, setSelectedPincode] = useState('');

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Minimum Billing States
  const [minBillAmountB2B, setMinBillAmountB2B] = useState('');
  const [minBillAmountB2C, setMinBillAmountB2C] = useState('');
  const [minBillData, setMinBillData] = useState([]);
  const [isGlobalMinBill, setIsGlobalMinBill] = useState(false);
  const [updatingMinBill, setUpdatingMinBill] = useState(false);

  const selectedLocationObj = locations.find(l => String(l._id) === String(selectedLocationId)) || null;

  const exportToExcel = () => {
    if (!selectedLocationId || !selectedPincode) {
      toast.error('Select a Location and Pincode before exporting commissions.');
      return;
    }
    const locCity = selectedLocationObj?.city || 'Selected Branch';
    const exportData = [];
    categories.forEach(cat => {
      if (cat.commissions && cat.commissions.length > 0) {
        cat.commissions.forEach(comm => {
          exportData.push({
            'Location': locCity,
            'Pincode': comm.pincode || selectedPincode,
            'Category Name': cat.name,
            'Subcategories Count': (cat.subCategories || []).length,
            'Commission Unit': (comm.unit || 'unit').toUpperCase(),
            'Commission Type': comm.commissionType === 'percentage' ? 'Percentage (%)' : `Per ${(comm.unit || 'Unit').toUpperCase()} (₹)`,
            'Commission Rate': comm.commissionValue
          });
        });
      } else {
        exportData.push({
          'Location': locCity,
          'Pincode': selectedPincode,
          'Category Name': cat.name,
          'Subcategories Count': (cat.subCategories || []).length,
          'Commission Unit': 'N/A',
          'Commission Type': 'None',
          'Commission Rate': 0
        });
      }
    });

    const safeCity = locCity.replace(/[^a-z0-9]+/gi, '_');
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Commissions Structure");
    XLSX.writeFile(wb, `Zudo_Commissions_${safeCity}_${selectedPincode}.xlsx`);
  };
  
  // Modal / Editing State
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [commissionsList, setCommissionsList] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Form State for new commission rule inside modal
  const [newRule, setNewRule] = useState({
    unit: 'kg',
    commissionType: 'flat',
    commissionValue: '',
    pincode: ''
  });
  const [customUnit, setCustomUnit] = useState('');
  const [showCustomUnitInput, setShowCustomUnitInput] = useState(false);

  // Load active locations for dropdown
  useEffect(() => {
    const loadLocations = async () => {
      setLocationsLoading(true);
      try {
        let locList = [];
        try {
          const { data } = await api.get('/locations/active', { skipCache: true });
          if (Array.isArray(data)) locList = data;
        } catch {
          const { data } = await api.get('/locations', { skipCache: true });
          if (Array.isArray(data)) locList = data.filter(l => l.isActive !== false);
        }
        setLocations(locList);
        if (!isBranchScopedAdmin && locList.length > 0) {
          setSelectedLocationId(prev => prev || String(locList[0]._id));
        }
      } catch (err) {
        console.error('Error loading locations:', err);
        toast.error('Failed to load operational locations');
      } finally {
        setLocationsLoading(false);
      }
    };
    loadLocations();
  }, [isBranchScopedAdmin]);

  // Clear pincode selection & reload registered pincodes whenever location changes
  useEffect(() => {
    setSelectedPincode('');
    setPincodes([]);
    setSelectedCategory(null);
    setCommissionsList([]);
    setCategories([]);

    if (!selectedLocationId || selectedLocationId === 'global') {
      return;
    }

    let cancelled = false;
    const loadPincodes = async () => {
      setPincodesLoading(true);
      try {
        const { data } = await api.get(`/locations/${selectedLocationId}/pincodes`, {
          skipCache: true,
          headers: { 'x-location': selectedLocationId }
        });
        if (!cancelled) {
          const activeList = (Array.isArray(data) ? data : []).filter(p => p.isActive !== false && p.code);
          setPincodes(activeList);
        }
      } catch (err) {
        console.error('Error fetching location pincodes:', err);
        if (!cancelled) {
          setPincodes([]);
          toast.error('Failed to load registered pincodes for selected location');
        }
      } finally {
        if (!cancelled) setPincodesLoading(false);
      }
    };
    loadPincodes();
    return () => { cancelled = true; };
  }, [selectedLocationId]);

  const fetchCategories = async (skipCache = false) => {
    if (!skipCache) {
      setLoading(true);
    }
    try {
      const cacheOpts = skipCache ? { skipCache: true, headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } } : {};
      const billPromise = api.get('/commissions/minimum-billing', cacheOpts);

      if (!selectedLocationId || !selectedPincode) {
        const billRes = await billPromise;
        if (billRes?.data) {
          const billData = billRes.data;
          if (billData.isGlobal) {
            setIsGlobalMinBill(true);
            setMinBillData(Array.isArray(billData.data) ? billData.data : []);
          } else {
            setIsGlobalMinBill(false);
            setMinBillAmountB2B(billData.minimumBillAmountB2B ?? '');
            setMinBillAmountB2C(billData.minimumBillAmountB2C ?? '');
          }
        }
        setCategories([]);
        return;
      }

      const locOpts = {
        skipCache: true,
        headers: {
          'x-location': selectedLocationId,
          ...(skipCache ? { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } : {})
        }
      };

      const [catRes, commRes, billRes] = await Promise.allSettled([
        api.get('/categories', locOpts),
        api.get('/commissions', {
          ...locOpts,
          params: { locationId: selectedLocationId, pincode: selectedPincode }
        }),
        billPromise
      ]);

      const rawCats = catRes.status === 'fulfilled' ? catRes.value.data : [];
      const cats = Array.isArray(rawCats) ? rawCats : (rawCats?.categories || rawCats?.data || []);

      const rawComms = commRes.status === 'fulfilled' ? commRes.value.data : [];
      const comms = Array.isArray(rawComms) ? rawComms : (rawComms?.commissions || rawComms?.data || []);

      // Strictly filter mapped commissions to ONLY the selected locationId & exact selectedPincode
      const mappedCats = cats.map(cat => ({
        ...cat,
        commissions: comms.filter(c => {
          const cCatId = c.categoryId?._id || c.categoryId;
          const cPin = String(c.pincode || '').trim();
          const cLoc = c.locationId?._id || c.locationId;
          const sameLoc = !cLoc || String(cLoc) === String(selectedLocationId);
          return String(cCatId) === String(cat._id) && cPin === String(selectedPincode).trim() && sameLoc;
        })
      }));

      setCategories(mappedCats);

      if (billRes.status === 'fulfilled' && billRes.value?.data) {
        const billData = billRes.value.data;
        if (billData.isGlobal) {
          setIsGlobalMinBill(true);
          setMinBillData(Array.isArray(billData.data) ? billData.data : []);
        } else {
          setIsGlobalMinBill(false);
          setMinBillAmountB2B(billData.minimumBillAmountB2B ?? '');
          setMinBillAmountB2C(billData.minimumBillAmountB2C ?? '');
        }
      }
    } catch (err) {
      console.error('Error loading commissions data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveMinBill = async (targetLocId = null, b2bVal = null, b2cVal = null) => {
    setUpdatingMinBill(true);
    const finalB2B = b2bVal !== null ? b2bVal : minBillAmountB2B;
    const finalB2C = b2cVal !== null ? b2cVal : minBillAmountB2C;

    // Immediately update local UI state so new price displays right away
    if (!isGlobalMinBill) {
      setMinBillAmountB2B(finalB2B);
      setMinBillAmountB2C(finalB2C);
    } else if (targetLocId) {
      setMinBillData(prev => prev.map(item => 
        item.locationId === targetLocId 
          ? { ...item, minimumBillAmountB2B: finalB2B, minimumBillAmountB2C: finalB2C } 
          : item
      ));
    } else {
      setMinBillData(prev => prev.map(item => ({
        ...item,
        minimumBillAmountB2B: finalB2B,
        minimumBillAmountB2C: finalB2C
      })));
    }

    try {
      const res = await api.put('/commissions/minimum-billing', {
        minimumBillAmountB2B: finalB2B,
        minimumBillAmountB2C: finalB2C,
        targetLocationId: targetLocId
      });

      // Clear memory cache for commissions and minimum billing
      clearApiCache('/commissions');
      clearApiCache('/products');

      // If backend returns validated values, sync state
      if (res.data?.minimumBillAmountB2B !== undefined && !isGlobalMinBill) {
        setMinBillAmountB2B(res.data.minimumBillAmountB2B);
      }
      if (res.data?.minimumBillAmountB2C !== undefined && !isGlobalMinBill) {
        setMinBillAmountB2C(res.data.minimumBillAmountB2C);
      }

      toast.success('Minimum billing settings saved successfully!');
      // Re-fetch fresh data from server with cache bypassed
      await fetchCategories(true);
    } catch (err) {
      console.error(err);
      toast.error('Failed to save minimum billing settings');
      // Re-fetch to restore accurate state on error
      fetchCategories(true);
    } finally {
      setUpdatingMinBill(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, [selectedLocationId, selectedPincode]);

  const loadRulesForModalPincode = async (catId, pinCode) => {
    if (!selectedLocationId || !catId || !pinCode) return;
    try {
      const { data } = await api.get(`/commissions/category/${catId}`, {
        skipCache: true,
        headers: { 'x-location': selectedLocationId },
        params: { locationId: selectedLocationId, pincode: pinCode }
      });
      const list = Array.isArray(data) ? data : (data?.commissions || []);
      setCommissionsList(
        list.map(c => ({
          unit: c.unit,
          commissionType: c.commissionType || 'percentage',
          commissionValue: c.commissionValue ?? 0,
          pincode: c.pincode || pinCode
        }))
      );
    } catch (err) {
      console.error('Failed to load rules for pincode:', err);
      toast.error('Failed to load commission rules for selected pincode');
    }
  };

  const openManageModal = (category) => {
    if (!selectedLocationId || !selectedPincode) {
      toast.error('Please select a Location and registered Pincode first.');
      return;
    }
    setSelectedCategory(category);
    setCommissionsList(
      (category.commissions || []).map(c => ({
        unit: c.unit,
        commissionType: c.commissionType || 'percentage',
        commissionValue: c.commissionValue ?? 0,
        pincode: c.pincode || selectedPincode
      }))
    );
    setNewRule({
      unit: 'kg',
      commissionType: 'flat',
      commissionValue: '',
      pincode: selectedPincode
    });
    setCustomUnit('');
    setShowCustomUnitInput(false);
  };

  const handleAddRule = () => {
    const unitName = newRule.unit === 'custom' ? customUnit.trim() : newRule.unit;
    if (!unitName) {
      toast.error('Please enter a valid unit name');
      return;
    }
    const val = parseFloat(newRule.commissionValue);
    if (isNaN(val) || val < 0) {
      toast.error('Please enter a valid commission value');
      return;
    }

    const pincodeValue = String(newRule.pincode || selectedPincode || '').trim();
    const isRegisteredPin = pincodes.some(p => String(p.code).trim() === pincodeValue);
    if (!pincodeValue || !isRegisteredPin) {
      toast.error('Please select a valid registered pincode for this location.');
      return;
    }

    // Check if unit rule already exists (case-insensitive)
    if (commissionsList.some(r => 
      String(r.unit || '').trim().toLowerCase() === unitName.toLowerCase() && 
      String(r.pincode || '').trim().toLowerCase() === pincodeValue.toLowerCase()
    )) {
      toast.error(`A commission rule for unit "${unitName}" and pincode "${pincodeValue}" already exists.`);
      return;
    }

    const updatedList = [
      ...commissionsList,
      {
        unit: unitName,
        commissionType: newRule.commissionType,
        commissionValue: val,
        pincode: pincodeValue
      }
    ];
    setCommissionsList(updatedList);
    
    // Keep pincode locked to the active modal pincode while resetting rate
    setNewRule(prev => ({
      unit: 'kg',
      commissionType: 'flat',
      commissionValue: '',
      pincode: prev.pincode || selectedPincode
    }));
    setCustomUnit('');
    setShowCustomUnitInput(false);
  };

  const handleRemoveRule = (index) => {
    const target = commissionsList[index];
    if (window.confirm(`Are you sure you want to delete the commission rule for "${target?.unit || 'unit'}" (${target?.pincode})?`)) {
      setCommissionsList(commissionsList.filter((_, i) => i !== index));
      toast.success(`Removed "${target?.unit}" rule. Click "Save Commission Settings" to apply.`);
    }
  };

  const handleUpdateRule = () => {
    const unitName = (newRule.unit === 'custom' ? customUnit : newRule.unit).trim();
    const pincodeValue = String(newRule.pincode || selectedPincode || '').trim();
    const val = parseFloat(newRule.commissionValue);
    if (isNaN(val) || val < 0) {
      toast.error('Please enter a valid commission value to update');
      return;
    }
    setCommissionsList(prev => prev.map(r => {
      if (String(r.unit || '').trim().toLowerCase() === unitName.toLowerCase() &&
          String(r.pincode || '').trim().toLowerCase() === pincodeValue.toLowerCase()) {
        return {
          ...r,
          commissionType: newRule.commissionType,
          commissionValue: val
        };
      }
      return r;
    }));
    toast.success(`Updated rate for "${unitName}" (${pincodeValue}). Click "Save Commission Settings" to apply.`);
  };

  const handleDeleteAllRules = async () => {
    if (!selectedCategory) return;
    const activePin = String(newRule.pincode || selectedPincode || '').trim();
    if (!selectedLocationId || !activePin) {
      toast.error('Location and Pincode are required.');
      return;
    }
    if (!window.confirm(`Are you sure you want to delete ALL commission rules for "${selectedCategory.name}" at pincode ${activePin}? This cannot be undone.`)) {
      return;
    }
    setSubmitting(true);
    try {
      await api.put(
        `/commissions/category/${selectedCategory._id}`,
        { locationId: selectedLocationId, pincode: activePin, commissions: [] },
        { headers: { 'x-location': selectedLocationId } }
      );
      clearApiCache('/commissions');
      clearApiCache('/products');
      setCommissionsList([]);
      setSelectedCategory(null);
      toast.success(`All commission rules deleted for "${selectedCategory.name}" (${activePin}).`);
      await fetchCategories(true);
    } catch (err) {
      console.error('Delete all commissions error:', err);
      toast.error(err?.response?.data?.message || 'Failed to delete commissions.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRuleFromCard = async (category, ruleToDelete) => {
    if (!category || !ruleToDelete) return;
    const targetPin = String(ruleToDelete.pincode || selectedPincode || '').trim();
    if (!window.confirm(`Delete "${ruleToDelete.unit}" (${targetPin}) commission rule from "${category.name}"?`)) {
      return;
    }
    const updated = (category.commissions || []).filter(c => 
      !(String(c.unit).toLowerCase() === String(ruleToDelete.unit).toLowerCase() && 
        String(c.pincode || '').trim().toLowerCase() === targetPin.toLowerCase())
    );
    try {
      toast.loading(`Deleting ${ruleToDelete.unit} commission...`, { id: 'del-comm' });
      await api.put(
        `/commissions/category/${category._id}`,
        { locationId: selectedLocationId, pincode: targetPin, commissions: updated },
        { headers: { 'x-location': selectedLocationId } }
      );
      clearApiCache('/commissions');
      clearApiCache('/products');
      toast.success(`Commission rule for "${ruleToDelete.unit}" (${targetPin}) deleted.`, { id: 'del-comm' });
      await fetchCategories(true);
    } catch (err) {
      console.error('Delete rule error:', err);
      toast.error(err?.response?.data?.message || 'Failed to delete commission rule.', { id: 'del-comm' });
    }
  };

  const handleSaveCommissions = async () => {
    const activePin = String(newRule.pincode || selectedPincode || '').trim();
    if (!selectedLocationId || !activePin) {
      toast.error('Please select a registered Location and Pincode.');
      return;
    }
    setSubmitting(true);
    try {
      await api.put(
        `/commissions/category/${selectedCategory._id}`,
        {
          locationId: selectedLocationId,
          pincode: activePin,
          commissions: commissionsList
        },
        { headers: { 'x-location': selectedLocationId } }
      );
      clearApiCache('/commissions');
      clearApiCache('/products');
      setSelectedCategory(null);
      if (activePin !== selectedPincode) {
        setSelectedPincode(activePin);
      }
      toast.success(`Commission settings saved for ${selectedLocationObj?.city || 'location'} (${activePin})!`);
      await fetchCategories(true);
    } catch (err) {
      console.error('Save commissions error:', err);
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to save commissions settings';
      toast.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '24px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Percent size={26} className="text-primary" /> Commissions & Minimum Billing
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--text-dim)', marginTop: '4px' }}>
            Manage strict location-based and pincode-specific sales commission rates and minimum billing limits.
          </p>
        </div>
        <button 
          onClick={exportToExcel}
          style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '10px', 
            background: 'var(--glass-bg)', 
            color: 'var(--text-main)', 
            border: '1px solid var(--glass-border)',
            padding: '10px 20px',
            borderRadius: '14px',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
            transition: 'all 0.3s ease'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-1px)';
            e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.1)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'none';
            e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.05)';
          }}
        >
          <Download size={18} />
          <span>Export Commissions</span>
        </button>
      </div>

      {/* Minimum Billing Settings Card */}
      <div className="glass-card" style={{ padding: '32px', borderRadius: '32px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div>
          <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Coins size={22} style={{ color: '#6366f1' }} />
            Branch Minimum Billing Thresholds
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-dim)', marginTop: '4px' }}>
            Orders placed below this value will require minimum bill balance enforcement.
          </p>
        </div>

        {isGlobalMinBill ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Bulk Update All Cities */}
            <div style={{ 
              background: 'rgba(99, 102, 241, 0.05)', 
              border: '1px solid rgba(99, 102, 241, 0.15)', 
              borderRadius: '20px', 
              padding: '20px', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '16px'
            }}>
              <div>
                <p style={{ fontWeight: 700, margin: 0 }}>Bulk Update All Locations</p>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '2px 0 0' }}>Set a uniform minimum bill threshold across all cities</p>
              </div>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', paddingLeft: '4px' }}>B2B Minimum</label>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: '16px', top: '12px', fontWeight: 700, color: 'var(--text-dim)' }}>₹</span>
                    <input 
                      type="number" 
                      placeholder="e.g. 2000" 
                      value={minBillAmountB2B} 
                      onChange={(e) => setMinBillAmountB2B(e.target.value)}
                      style={{ padding: '12px 16px 12px 32px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg)', color: 'var(--text-main)', width: '130px', fontWeight: 700 }}
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', paddingLeft: '4px' }}>B2C Minimum</label>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: '16px', top: '12px', fontWeight: 700, color: 'var(--text-dim)' }}>₹</span>
                    <input 
                      type="number" 
                      placeholder="e.g. 500" 
                      value={minBillAmountB2C} 
                      onChange={(e) => setMinBillAmountB2C(e.target.value)}
                      style={{ padding: '12px 16px 12px 32px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg)', color: 'var(--text-main)', width: '130px', fontWeight: 700 }}
                    />
                  </div>
                </div>
                <button 
                  onClick={() => handleSaveMinBill(null, minBillAmountB2B, minBillAmountB2C)}
                  disabled={updatingMinBill}
                  className="btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', borderRadius: '12px', marginTop: '18px' }}
                >
                  {updatingMinBill ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                  <span>Apply to All</span>
                </button>
              </div>
            </div>

            {/* Individual Cities list */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '16px' }}>
              {minBillData.map((item, idx) => (
                <div key={idx} className="glass" style={{ padding: '20px', borderRadius: '20px', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '12px', justifyContent: 'space-between' }}>
                  <div>
                    <span style={{ fontSize: '11px', fontWeight: 800, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.5px' }}>📍 Operational Zone</span>
                    <h4 style={{ fontSize: '16px', fontWeight: 700, margin: '4px 0 0' }}>{item.city}</h4>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
                      <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', paddingLeft: '4px' }}>B2B Min.</label>
                      <div style={{ position: 'relative' }}>
                        <span style={{ position: 'absolute', left: '12px', top: '10px', fontWeight: 700, color: 'var(--text-dim)', fontSize: '13px' }}>₹</span>
                        <input 
                          type="number" 
                          value={item.minimumBillAmountB2B} 
                          onChange={(e) => {
                            const updated = [...minBillData];
                            updated[idx].minimumBillAmountB2B = e.target.value;
                            setMinBillData(updated);
                          }}
                          style={{ padding: '8px 12px 8px 24px', borderRadius: '10px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg)', color: 'var(--text-main)', width: '100%', fontWeight: 700, fontSize: '14px' }}
                        />
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
                      <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', paddingLeft: '4px' }}>B2C Min.</label>
                      <div style={{ position: 'relative' }}>
                        <span style={{ position: 'absolute', left: '12px', top: '10px', fontWeight: 700, color: 'var(--text-dim)', fontSize: '13px' }}>₹</span>
                        <input 
                          type="number" 
                          value={item.minimumBillAmountB2C} 
                          onChange={(e) => {
                            const updated = [...minBillData];
                            updated[idx].minimumBillAmountB2C = e.target.value;
                            setMinBillData(updated);
                          }}
                          style={{ padding: '8px 12px 8px 24px', borderRadius: '10px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg)', color: 'var(--text-main)', width: '100%', fontWeight: 700, fontSize: '14px' }}
                        />
                      </div>
                    </div>
                    <button 
                      onClick={() => handleSaveMinBill(item.locationId, item.minimumBillAmountB2B, item.minimumBillAmountB2C)}
                      disabled={updatingMinBill}
                      style={{ padding: '10px 16px', borderRadius: '10px', background: 'rgba(99,102,241,0.1)', color: '#6366f1', border: 'none', fontWeight: 700, cursor: 'pointer', fontSize: '13px', width: '100%' }}
                    >
                      Save
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center', background: 'rgba(0,0,0,0.02)', padding: '20px', borderRadius: '20px', border: '1px solid var(--glass-border)' }}>
            <div style={{ flex: 1 }}>
              <p style={{ fontWeight: 700, margin: 0 }}>Configure Minimum Billing Value</p>
              <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '2px 0 0' }}>Set the target order price threshold below which minimum billing applies.</p>
            </div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', paddingLeft: '4px' }}>B2B Minimum</label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: '16px', top: '12px', fontWeight: 700, color: 'var(--text-dim)' }}>₹</span>
                  <input 
                    type="number" 
                    placeholder="e.g. 2000" 
                    value={minBillAmountB2B} 
                    onChange={(e) => setMinBillAmountB2B(e.target.value)}
                    style={{ padding: '12px 16px 12px 32px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg)', color: 'var(--text-main)', width: '130px', fontWeight: 700 }}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', paddingLeft: '4px' }}>B2C Minimum</label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: '16px', top: '12px', fontWeight: 700, color: 'var(--text-dim)' }}>₹</span>
                  <input 
                    type="number" 
                    placeholder="e.g. 500" 
                    value={minBillAmountB2C} 
                    onChange={(e) => setMinBillAmountB2C(e.target.value)}
                    style={{ padding: '12px 16px 12px 32px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg)', color: 'var(--text-main)', width: '130px', fontWeight: 700 }}
                  />
                </div>
              </div>
              <button 
                onClick={() => handleSaveMinBill(null, minBillAmountB2B, minBillAmountB2C)}
                disabled={updatingMinBill}
                className="btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', borderRadius: '12px' }}
              >
                {updatingMinBill ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                <span>Save Setting</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Location & Dynamic Pincode Selection Bar */}
      <div className="glass-card" style={{ padding: '24px 32px', borderRadius: '28px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <MapPin size={20} style={{ color: '#6366f1' }} />
              Location & Pincode Commission Filter
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: '4px 0 0' }}>
              Select a branch location and one of its registered active pincodes to manage isolated pincode commissions.
            </p>
          </div>
          {selectedLocationObj && selectedPincode && (
            <span style={{
              padding: '6px 14px',
              borderRadius: '12px',
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              color: '#10b981',
              fontSize: '12px',
              fontWeight: 700
            }}>
              Active Scope: {selectedLocationObj.city} • {selectedPincode}
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
              1. Operational Location *
            </label>
            <select
              className="input-field"
              value={selectedLocationId}
              disabled={isBranchScopedAdmin || locationsLoading}
              onChange={(e) => setSelectedLocationId(e.target.value)}
              style={{ width: '100%', cursor: isBranchScopedAdmin ? 'not-allowed' : 'pointer' }}
            >
              <option value="">
                {locationsLoading ? 'Loading locations...' : '-- Select Location --'}
              </option>
              {locations.map(loc => (
                <option key={loc._id} value={loc._id}>
                  {loc.city}{loc.state ? `, ${loc.state}` : ''} ({loc.dbName || loc.name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
              2. Registered Pincode *
            </label>
            <select
              className="input-field"
              value={selectedPincode}
              disabled={!selectedLocationId || pincodesLoading || pincodes.length === 0}
              onChange={(e) => setSelectedPincode(e.target.value)}
              style={{ width: '100%', cursor: !selectedLocationId || pincodesLoading ? 'not-allowed' : 'pointer' }}
            >
              <option value="">
                {!selectedLocationId
                  ? 'Select a location first'
                  : pincodesLoading
                    ? 'Loading pincodes...'
                    : pincodes.length === 0
                      ? 'No active pincodes registered for this location'
                      : '-- Select Registered Pincode --'}
              </option>
              {pincodes.map(pc => (
                <option key={pc.code} value={pc.code}>
                  {pc.code}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Grid of Categories */}
      {!selectedLocationId || !selectedPincode ? (
        <div className="glass-card" style={{ padding: '48px 24px', borderRadius: '24px', textAlign: 'center', border: '1px dashed var(--glass-border)' }}>
          <MapPin size={36} style={{ color: '#6366f1', margin: '0 auto 12px', opacity: 0.85 }} />
          <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 6px' }}>
            {!selectedLocationId
              ? 'Select an Operational Location'
              : pincodesLoading
                ? 'Loading Registered Pincodes...'
                : pincodes.length === 0
                  ? `No Registered Active Pincodes in ${selectedLocationObj?.city || 'Selected Location'}`
                  : `Select a Pincode for ${selectedLocationObj?.city || 'Selected Location'}`}
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: 0 }}>
            {!selectedLocationId
              ? 'Choose a location above to view its registered pincodes.'
              : pincodes.length === 0
                ? 'Register active pincodes for this branch in Locations before configuring commissions.'
                : 'Choose a pincode from the dropdown above to display and manage its isolated category commissions.'}
          </p>
        </div>
      ) : loading ? (
        <div style={{ textAlign: 'center', padding: '64px' }}>
          <Loader2 className="animate-spin text-primary" size={40} style={{ margin: '0 auto' }} />
          <p style={{ marginTop: '12px', color: 'var(--text-dim)' }}>Loading categories for {selectedLocationObj?.city} ({selectedPincode})...</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '24px' }}>
          {categories.map(cat => (
            <div key={cat._id} className="glass-card" style={{ padding: '24px', borderRadius: '24px', position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '20px' }}>
              
              {/* Category Info Header */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px' }}>
                  {cat.imageUrl ? (
                    <img src={getFullUrl(cat.imageUrl)} alt="" style={{ width: '56px', height: '56px', borderRadius: '16px', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: '56px', height: '56px', borderRadius: '16px', background: 'var(--input-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Layers size={24} color="var(--text-dim)" />
                    </div>
                  )}
                  <div>
                    <h3 style={{ fontSize: '18px', fontWeight: 700 }}>{cat.name}</h3>
                    <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                      {(cat.subCategories || []).length} Subcategories
                    </span>
                  </div>
                </div>

                {/* Commissions List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <p style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Commission Structure
                  </p>
                  
                  {cat.commissions && cat.commissions.length > 0 ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {cat.commissions.map((comm, idx) => (
                        <div 
                          key={idx} 
                          style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            gap: '6px', 
                            padding: '6px 12px', 
                            borderRadius: '10px', 
                            fontSize: '13px', 
                            fontWeight: 600,
                            background: comm.commissionType === 'percentage' 
                              ? 'rgba(99, 102, 241, 0.12)' 
                              : 'rgba(16, 185, 129, 0.12)',
                            color: comm.commissionType === 'percentage' 
                              ? 'var(--primary)' 
                              : '#10b981',
                            border: comm.commissionType === 'percentage'
                              ? '1px solid rgba(99, 102, 241, 0.2)'
                              : '1px solid rgba(16, 185, 129, 0.2)'
                          }}
                        >
                          <span style={{ color: 'var(--text-main)', opacity: 0.7, fontWeight: 700, textTransform: 'uppercase' }}>
                            {comm.unit} {comm.pincode && comm.pincode !== 'All' ? `(${comm.pincode})` : ''}:
                          </span>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            {comm.commissionType === 'percentage' ? <BadgePercent size={13} /> : <Coins size={13} />}
                            {comm.commissionType === 'percentage' 
                              ? `${comm.commissionValue}%` 
                              : `₹${comm.commissionValue} / ${(comm.unit || 'unit').toUpperCase()}`
                            }
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteRuleFromCard(cat, comm);
                            }}
                            title={`Delete ${comm.unit} commission rule`}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: '#ef4444',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '2px 4px',
                              borderRadius: '4px',
                              marginLeft: '4px',
                              opacity: 0.8
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.opacity = '1'}
                            onMouseLeave={(e) => e.currentTarget.style.opacity = '0.8'}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ 
                      padding: '12px', 
                      borderRadius: '12px', 
                      background: 'rgba(0,0,0,0.02)', 
                      border: '1px dashed var(--glass-border)',
                      textAlign: 'center',
                      fontSize: '13px',
                      color: 'var(--text-dim)',
                      fontStyle: 'italic'
                    }}>
                      No commission added yet
                    </div>
                  )}
                </div>
              </div>

              {/* Action Button */}
              <button 
                className="btn-secondary" 
                style={{ 
                  width: '100%', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  gap: '8px',
                  borderRadius: '12px',
                  padding: '10px'
                }}
                onClick={() => openManageModal(cat)}
              >
                <Edit3 size={16} /> <span>Manage Commissions</span>
              </button>

            </div>
          ))}
        </div>
      )}

      {/* Manage Commissions Modal */}
      {selectedCategory && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(12px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '460px', borderRadius: '20px', overflow: 'hidden', border: '1px solid var(--glass-border)', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100vh - 48px)' }}>
            
            {/* Modal Header */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--card-bg)', flexShrink: 0 }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <BadgePercent size={18} className="text-primary" /> {selectedCategory.name}
                </h3>
                <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                  {selectedLocationObj?.city || 'Branch'} • Pincode {newRule.pincode || selectedPincode}
                </span>
              </div>
              <button onClick={() => setSelectedCategory(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', padding: 0 }}>
                <XCircle size={24} />
              </button>
            </div>

            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto' }}>
              
              {/* Form to Add New Commission Rule */}
              <div style={{ background: 'rgba(99, 102, 241, 0.04)', border: '1px solid rgba(99, 102, 241, 0.15)', borderRadius: '16px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <p style={{ fontSize: '11px', fontWeight: 700, color: 'var(--primary)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Add Commission Rule
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                  {/* Commission Unit Select */}
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '4px' }}>Commission Unit *</label>
                    <select 
                      className="input-field" 
                      value={newRule.unit} 
                      onChange={(e) => {
                        setNewRule({ ...newRule, unit: e.target.value });
                        setShowCustomUnitInput(e.target.value === 'custom');
                      }}
                      style={{ cursor: 'pointer', width: '100%' }}
                    >
                      {SUPPORTED_COMMISSION_UNITS.map(u => (
                        <option key={u.value} value={u.value}>{u.label}</option>
                      ))}
                      <option value="custom">Custom Measurement Unit...</option>
                    </select>
                  </div>

                  {/* Custom Unit text input */}
                  {showCustomUnitInput && (
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '4px' }}>Enter Custom Unit</label>
                      <input 
                        type="text" 
                        className="input-field" 
                        placeholder="e.g. Bunch" 
                        value={customUnit}
                        onChange={(e) => setCustomUnit(e.target.value)}
                      />
                    </div>
                  )}

                  {/* Registered Pincode Select (no arbitrary manual entry) */}
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '4px' }}>Registered Pincode *</label>
                    <select
                      className="input-field"
                      value={newRule.pincode}
                      onChange={(e) => {
                        const nextPin = e.target.value;
                        setNewRule(prev => ({ ...prev, pincode: nextPin }));
                        if (selectedCategory && nextPin) {
                          loadRulesForModalPincode(selectedCategory._id, nextPin);
                        }
                      }}
                      style={{ cursor: 'pointer', width: '100%' }}
                    >
                      {pincodes.map(pc => (
                        <option key={pc.code} value={pc.code}>
                          {pc.code}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Comm Type */}
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '4px' }}>Commission Type</label>
                    <select 
                      className="input-field" 
                      value={newRule.commissionType} 
                      onChange={(e) => setNewRule({ ...newRule, commissionType: e.target.value })}
                      style={{ cursor: 'pointer', width: '100%' }}
                    >
                      <option value="flat">Per Unit Rate (₹ / unit)</option>
                      <option value="percentage">Percentage (%)</option>
                    </select>
                  </div>

                  {/* Comm Value */}
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '4px' }}>
                      {newRule.commissionType === 'flat' 
                        ? `Rate (₹ / ${newRule.unit === 'custom' ? (customUnit || 'unit') : newRule.unit.toUpperCase()})` 
                        : 'Rate (%)'}
                    </label>
                    <input 
                      type="number" 
                      className="input-field" 
                      placeholder={newRule.commissionType === 'flat' ? "e.g. 20 (₹ per unit)" : "e.g. 5 (%)"} 
                      value={newRule.commissionValue} 
                      onChange={(e) => setNewRule({ ...newRule, commissionValue: e.target.value })}
                      min="0"
                      step="any"
                      style={{ width: '100%' }}
                    />
                  </div>
                </div>

                {newRule.commissionType === 'flat' && (
                  <div style={{ fontSize: '11px', color: '#6366f1', background: 'rgba(99, 102, 241, 0.08)', padding: '6px 10px', borderRadius: '8px' }}>
                    💡 <strong>Formula:</strong> Commission Per Product Unit = Admin Commission Rate ({newRule.commissionValue ? `₹${newRule.commissionValue}` : '₹Rate'} / {newRule.unit === 'custom' ? (customUnit || 'unit') : newRule.unit.toUpperCase()}) × Product Unit Size.
                  </div>
                )}

                {(() => {
                  const selectedUnitName = (newRule.unit === 'custom' ? customUnit : newRule.unit).trim();
                  const selectedPincode = newRule.pincode.trim() || 'All';
                  const existingRuleForSelectedUnit = selectedUnitName 
                    ? commissionsList.find(r => 
                        String(r.unit || '').trim().toLowerCase() === selectedUnitName.toLowerCase() && 
                        String(r.pincode || 'All').trim().toLowerCase() === selectedPincode.toLowerCase()
                      ) 
                    : null;

                  if (existingRuleForSelectedUnit) {
                    return (
                      <div style={{
                        background: 'rgba(239, 68, 68, 0.08)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        borderRadius: '12px',
                        padding: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        marginTop: '4px'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#ef4444' }}>
                            Rule Already Exists for {existingRuleForSelectedUnit.unit.toUpperCase()} ({existingRuleForSelectedUnit.pincode})
                          </span>
                          <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--text-main)' }}>
                            Current: {existingRuleForSelectedUnit.commissionType === 'percentage' 
                              ? `${existingRuleForSelectedUnit.commissionValue}%` 
                              : `₹${existingRuleForSelectedUnit.commissionValue} / ${existingRuleForSelectedUnit.unit.toUpperCase()}`}
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px', marginTop: '2px' }}>
                          <button
                            type="button"
                            onClick={handleUpdateRule}
                            style={{
                              background: 'var(--primary)',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '8px',
                              padding: '8px',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            Update Rate
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const idx = commissionsList.findIndex(r => r === existingRuleForSelectedUnit);
                              if (idx !== -1) handleRemoveRule(idx);
                            }}
                            style={{
                              background: 'rgba(239, 68, 68, 0.15)',
                              color: '#ef4444',
                              border: '1px solid rgba(239, 68, 68, 0.3)',
                              borderRadius: '8px',
                              padding: '8px',
                              fontSize: '12px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px'
                            }}
                          >
                            <Trash2 size={14} />
                            <span>Delete Rule</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div style={{ marginTop: '4px' }}>
                      <button 
                        type="button" 
                        className="btn-primary" 
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '8px 12px', borderRadius: '10px', width: '100%', fontSize: '13px' }}
                        onClick={handleAddRule}
                      >
                        <Plus size={14} /> <span>Add Rule</span>
                      </button>
                    </div>
                  );
                })()}
              </div>

              {/* Existing Rules Table/List */}
              <div>
                <p style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Configured Commission Rules ({commissionsList.length})
                </p>

                {commissionsList.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '180px', overflowY: 'auto', paddingRight: '4px' }}>
                    {commissionsList.map((comm, idx) => (
                      <div 
                        key={idx} 
                        style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'center', 
                          padding: '8px 12px', 
                          background: 'var(--input-bg)',
                          border: '1px solid var(--glass-border)',
                          borderRadius: '10px' 
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: 700, fontSize: '12px' }}>
                            {comm.unit} {comm.pincode && comm.pincode !== 'All' ? <span style={{ color: 'var(--primary)', fontSize: '11px', background: 'rgba(99, 102, 241, 0.1)', padding: '2px 6px', borderRadius: '4px' }}>{comm.pincode}</span> : <span style={{ color: 'var(--text-dim)', fontSize: '11px' }}>(All)</span>}
                          </span>
                          <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>—</span>
                          <span style={{ 
                            fontSize: '12px', 
                            fontWeight: 600, 
                            color: comm.commissionType === 'percentage' ? 'var(--primary)' : '#10b981',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}>
                            {comm.commissionType === 'percentage' ? <BadgePercent size={12} /> : <Coins size={12} />}
                            {comm.commissionType === 'percentage' ? `${comm.commissionValue}%` : `₹${comm.commissionValue} / ${(comm.unit || 'unit').toUpperCase()}`}
                          </span>
                        </div>
                        <button 
                          type="button"
                          onClick={() => handleRemoveRule(idx)} 
                          style={{ 
                            background: 'rgba(239, 68, 68, 0.1)', 
                            border: '1px solid rgba(239, 68, 68, 0.25)', 
                            color: '#ef4444', 
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 12px',
                            borderRadius: '8px',
                            fontSize: '11px',
                            fontWeight: 700,
                            transition: 'all 0.2s'
                          }}
                          title={`Delete ${comm.unit} rule`}
                        >
                          <Trash2 size={13} />
                          <span>Delete</span>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ 
                    padding: '24px', 
                    borderRadius: '16px', 
                    background: 'rgba(0,0,0,0.01)', 
                    border: '1px dashed var(--glass-border)',
                    textAlign: 'center',
                    fontSize: '14px',
                    color: 'var(--text-dim)',
                    fontStyle: 'italic'
                  }}>
                    No rules configured yet. Setup a rule above to get started.
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons (Sticky Footer) */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--glass-border)', padding: '16px 20px', background: 'var(--card-bg)', flexShrink: 0 }}>
              {commissionsList.length > 0 ? (
                <button
                  type="button"
                  onClick={handleDeleteAllRules}
                  disabled={submitting}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#ef4444',
                    borderRadius: '12px',
                    padding: '10px 16px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                  title="Delete all commission rules for this category"
                >
                  <Trash2 size={14} />
                  <span>Delete All Rules</span>
                </button>
              ) : <div />}

              <div style={{ display: 'flex', gap: '10px' }}>
                <button 
                  className="btn-secondary" 
                  onClick={() => setSelectedCategory(null)}
                  style={{ borderRadius: '12px', padding: '10px 20px' }}
                >
                  Cancel
                </button>
                <button 
                  className="btn-primary" 
                  disabled={submitting} 
                  onClick={handleSaveCommissions}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', borderRadius: '12px', padding: '10px 20px' }}
                >
                  {submitting ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                  <span>Save Commission Settings</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default Commissions;
