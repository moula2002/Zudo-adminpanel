import toast from 'react-hot-toast';
import React, { useState, useEffect, useRef } from 'react';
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
  MapPin,
  ChevronDown,
  Search,
  Check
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

const normalizeCommissionUnit = (u) => {
  if (!u || typeof u !== 'string') return '';
  const clean = u.trim().toLowerCase();
  if (clean === 'kgs' || clean === 'kilogram' || clean === 'kilograms') return 'kg';
  if (clean === 'gms' || clean === 'gm' || clean === 'gram' || clean === 'grams') return 'g';
  if (clean === 'ltrs' || clean === 'liter' || clean === 'litre' || clean === 'liters' || clean === 'litres') return 'ltr';
  if (clean === 'mls' || clean === 'milliliter' || clean === 'millilitre') return 'ml';
  if (clean === 'pieces' || clean === 'piece' || clean === 'pkts' || clean === 'pkt') return 'pcs';
  if (clean === 'tons' || clean === 'tonne' || clean === 'tonnes') return 'ton';
  if (clean === 'tins') return 'tin';
  if (clean === 'bags') return 'bag';
  return clean;
};

const Commissions = () => {
  const currentAdmin = JSON.parse(localStorage.getItem('zudo_admin_user') || '{}');
  const rawStoredLoc = localStorage.getItem('zudo_admin_location') || currentAdmin.locationId || 'global';
  const isBranchScopedAdmin = Boolean(rawStoredLoc && rawStoredLoc !== 'global');

  const [locations, setLocations] = useState([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [selectedLocationId, setSelectedLocationId] = useState(isBranchScopedAdmin ? rawStoredLoc : '');
  const [pincodes, setPincodes] = useState([]);
  const [pincodesLoading, setPincodesLoading] = useState(false);
  const [selectedPincodes, setSelectedPincodes] = useState([]);
  const [pincodeDropdownOpen, setPincodeDropdownOpen] = useState(false);
  const [pincodeSearch, setPincodeSearch] = useState('');
  const pincodeDropdownRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Minimum Billing States
  const [minBillAmountB2B, setMinBillAmountB2B] = useState('');
  const [minBillAmountB2C, setMinBillAmountB2C] = useState('');
  const [minBillData, setMinBillData] = useState([]);
  const [isGlobalMinBill, setIsGlobalMinBill] = useState(false);
  const [updatingMinBill, setUpdatingMinBill] = useState(false);
  const [confirmDeleteModal, setConfirmDeleteModal] = useState(null);
  const [deletingCommission, setDeletingCommission] = useState(false);

  const selectedLocationObj = locations.find(l => String(l._id) === String(selectedLocationId)) || null;
  const allPincodeCodes = pincodes.map(p => String(p.code).trim()).filter(Boolean);
  const allPincodesSelected = allPincodeCodes.length > 0 && selectedPincodes.length === allPincodeCodes.length;

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (pincodeDropdownRef.current && !pincodeDropdownRef.current.contains(e.target)) {
        setPincodeDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleFilterPincode = (code) => {
    const clean = String(code).trim();
    setSelectedPincodes(prev =>
      prev.includes(clean) ? prev.filter(p => p !== clean) : [...prev, clean]
    );
  };

  const toggleSelectAllFilterPincodes = () => {
    if (allPincodesSelected) {
      setSelectedPincodes([]);
    } else {
      setSelectedPincodes([...allPincodeCodes]);
    }
  };

  const formatPincodeSelectionSummary = (codes) => {
    if (!codes || codes.length === 0) return 'None selected';
    if (allPincodeCodes.length > 0 && codes.length === allPincodeCodes.length) {
      return `All Registered (${codes.length})`;
    }
    if (codes.length <= 3) return codes.join(', ');
    return `${codes.length} Pincodes (${codes.slice(0, 2).join(', ')}...)`;
  };

  const exportToExcel = () => {
    if (!selectedLocationId) {
      toast.error('Select a Location before exporting commissions.');
      return;
    }
    const locCity = selectedLocationObj?.city || 'Selected Branch';
    const pinFallbackLabel = selectedPincodes.length > 0
      ? (allPincodesSelected ? 'All Selected' : selectedPincodes.join(', '))
      : 'All Branch Pincodes';
    const exportData = [];
    categories.forEach(cat => {
      if (cat.commissions && cat.commissions.length > 0) {
        cat.commissions.forEach(comm => {
          exportData.push({
            'Location': locCity,
            'Pincode': comm.pincode || pinFallbackLabel,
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
          'Pincode': pinFallbackLabel,
          'Category Name': cat.name,
          'Subcategories Count': (cat.subCategories || []).length,
          'Commission Unit': 'N/A',
          'Commission Type': 'None',
          'Commission Rate': 0
        });
      }
    });

    const safeCity = locCity.replace(/[^a-z0-9]+/gi, '_');
    const pinSlug = selectedPincodes.length === 0
      ? 'All_Branch'
      : (allPincodesSelected
        ? 'All_Pincodes'
        : (selectedPincodes.length === 1 ? selectedPincodes[0] : `${selectedPincodes.length}_Pincodes`));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Commissions Structure");
    XLSX.writeFile(wb, `Zudo_Commissions_${safeCity}_${pinSlug}.xlsx`);
  };
  
  // Modal / Editing State
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [commissionsList, setCommissionsList] = useState([]);
  const [modalSelectedPincodes, setModalSelectedPincodes] = useState([]);
  const [modalBranchAllRules, setModalBranchAllRules] = useState([]);
  const [modalPincodeSearch, setModalPincodeSearch] = useState('');
  const [loadingModalRules, setLoadingModalRules] = useState(false);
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
    setSelectedPincodes([]);
    setPincodeDropdownOpen(false);
    setPincodeSearch('');
    setPincodes([]);
    setSelectedCategory(null);
    setCommissionsList([]);
    setModalSelectedPincodes([]);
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

      if (!selectedLocationId) {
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

      const commParams = { locationId: selectedLocationId };
      if (selectedPincodes.length === 1) {
        commParams.pincode = selectedPincodes[0];
      } else if (selectedPincodes.length > 1 && !allPincodesSelected) {
        commParams.pincodes = selectedPincodes.join(',');
      }

      const [catRes, commRes, billRes] = await Promise.allSettled([
        api.get('/categories', locOpts),
        api.get('/commissions', {
          ...locOpts,
          params: commParams
        }),
        billPromise
      ]);

      const rawCats = catRes.status === 'fulfilled' ? catRes.value.data : [];
      const cats = Array.isArray(rawCats) ? rawCats : (rawCats?.categories || rawCats?.data || []);

      const rawComms = commRes.status === 'fulfilled' ? commRes.value.data : [];
      const comms = Array.isArray(rawComms) ? rawComms : (rawComms?.commissions || rawComms?.data || []);

      // Filter mapped commissions to the selected locationId (and exact selectedPincodes if any are ticked)
      const hasPinFilter = selectedPincodes.length > 0;
      const selectedPinSet = new Set(selectedPincodes.map(p => String(p).trim()));
      const mappedCats = cats.map(cat => ({
        ...cat,
        commissions: comms.filter(c => {
          const cCatId = c.categoryId?._id || c.categoryId;
          const cPin = String(c.pincode || '').trim();
          const cLoc = c.locationId?._id || c.locationId;
          const sameLoc = !cLoc || String(cLoc) === String(selectedLocationId);
          const pinMatch = !hasPinFilter || selectedPinSet.has(cPin);
          return String(cCatId) === String(cat._id) && pinMatch && sameLoc;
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
  }, [selectedLocationId, selectedPincodes]);

  const openManageModal = async (category) => {
    if (!selectedLocationId) {
      toast.error('Please select a Location first.');
      return;
    }
    const existingRulePins = Array.from(
      new Set((category.commissions || []).map(c => String(c.pincode || '').trim()).filter(p => p && allPincodeCodes.includes(p)))
    );
    const initialPins = selectedPincodes.length > 0 ? [...selectedPincodes] : existingRulePins;
    setSelectedCategory(category);
    setModalBranchAllRules([]);
    setModalSelectedPincodes(initialPins);
    setModalPincodeSearch('');
    setCommissionsList(
      (category.commissions || []).map(c => ({
        unit: c.unit,
        commissionType: c.commissionType || 'percentage',
        commissionValue: c.commissionValue ?? 0,
        pincode: String(c.pincode || '').trim()
      }))
    );
    setNewRule({
      unit: 'kg',
      commissionType: 'flat',
      commissionValue: '',
      pincode: ''
    });
    setCustomUnit('');
    setShowCustomUnitInput(false);

    // Fetch all category rules for this branch so toggling extra pincodes in modal shows their existing rules
    setLoadingModalRules(true);
    try {
      const { data } = await api.get(`/commissions/category/${category._id}`, {
        skipCache: true,
        headers: { 'x-location': selectedLocationId },
        params: { locationId: selectedLocationId }
      });
      const list = (Array.isArray(data) ? data : (data?.commissions || [])).map(c => ({
        unit: c.unit,
        commissionType: c.commissionType || 'percentage',
        commissionValue: c.commissionValue ?? 0,
        pincode: String(c.pincode || '').trim()
      }));
      setModalBranchAllRules(list);
      const resolvedPins = selectedPincodes.length > 0
        ? initialPins
        : Array.from(new Set(list.map(r => r.pincode).filter(p => p && allPincodeCodes.includes(p))));
      setModalSelectedPincodes(resolvedPins);
      const pinSet = new Set(resolvedPins);
      setCommissionsList(list.filter(r => pinSet.has(r.pincode)));
    } catch (err) {
      console.error('Failed to load category rules:', err);
    } finally {
      setLoadingModalRules(false);
    }
  };

  const toggleModalPincode = (code) => {
    const clean = String(code).trim();
    const isCurrentlySelected = modalSelectedPincodes.includes(clean);
    if (isCurrentlySelected) {
      setModalSelectedPincodes(prev => prev.filter(p => p !== clean));
    } else {
      setModalSelectedPincodes(prev => [...prev, clean]);
      // Merge existing DB rules for this newly ticked pincode if not already in working list
      const existingForPin = modalBranchAllRules.filter(r => r.pincode === clean);
      if (existingForPin.length > 0) {
        setCommissionsList(prev => {
          const next = [...prev];
          existingForPin.forEach(rule => {
            const exists = next.some(
              r => normalizeCommissionUnit(r.unit) === normalizeCommissionUnit(rule.unit) && r.pincode === clean
            );
            if (!exists) next.push(rule);
          });
          return next;
        });
      }
    }
  };

  const toggleSelectAllModalPincodes = () => {
    if (modalSelectedPincodes.length === allPincodeCodes.length && allPincodeCodes.length > 0) {
      setModalSelectedPincodes([]);
    } else {
      const nextPins = [...allPincodeCodes];
      setModalSelectedPincodes(nextPins);
      setCommissionsList(prev => {
        const next = [...prev];
        modalBranchAllRules.forEach(rule => {
          const exists = next.some(
            r => normalizeCommissionUnit(r.unit) === normalizeCommissionUnit(rule.unit) && r.pincode === rule.pincode
          );
          if (!exists && nextPins.includes(rule.pincode)) next.push(rule);
        });
        return next;
      });
    }
  };

  const handleAddRule = (overwriteExisting = false) => {
    const unitName = (newRule.unit === 'custom' ? customUnit : newRule.unit).trim();
    const normUnit = normalizeCommissionUnit(unitName);
    if (!unitName) {
      toast.error('Please enter a valid unit name');
      return;
    }
    const val = parseFloat(newRule.commissionValue);
    if (isNaN(val) || val < 0) {
      toast.error('Please enter a valid commission value');
      return;
    }

    const registeredSet = new Set(allPincodeCodes);
    const targetPins = modalSelectedPincodes.filter(p => registeredSet.has(p));
    if (targetPins.length === 0) {
      toast.error('Please tick at least one registered pincode.');
      return;
    }

    const nextList = [...commissionsList];
    let addedCount = 0;
    let updatedCount = 0;
    const duplicatePins = [];

    targetPins.forEach(pin => {
      const idx = nextList.findIndex(r =>
        normalizeCommissionUnit(r.unit) === normUnit &&
        String(r.pincode || '').trim().toLowerCase() === pin.toLowerCase()
      );
      if (idx === -1) {
        nextList.push({
          unit: normUnit || unitName,
          commissionType: newRule.commissionType,
          commissionValue: val,
          pincode: pin
        });
        addedCount++;
      } else if (overwriteExisting) {
        nextList[idx] = {
          ...nextList[idx],
          unit: normUnit || unitName,
          commissionType: newRule.commissionType,
          commissionValue: val
        };
        updatedCount++;
      } else {
        duplicatePins.push(pin);
      }
    });

    if (addedCount === 0 && updatedCount === 0) {
      toast.error(`Duplicate pincode rule: "${unitName.toUpperCase()}" already exists for ${duplicatePins.join(', ')} in "${selectedCategory?.name || 'this category'}".`);
      return;
    }

    setCommissionsList(nextList);
    toast.success(
      `${addedCount > 0 ? `Added to ${addedCount}` : ''}${addedCount > 0 && updatedCount > 0 ? ' & ' : ''}${updatedCount > 0 ? `Updated ${updatedCount}` : ''} pincode(s). Click "Save Commission Settings" to apply.`
    );

    setNewRule(prev => ({
      ...prev,
      unit: 'kg',
      commissionType: 'flat',
      commissionValue: ''
    }));
    setCustomUnit('');
    setShowCustomUnitInput(false);
  };

  const handleRemoveRule = (targetRule) => {
    if (!targetRule) return;
    setConfirmDeleteModal({
      title: 'Remove Commission Rule',
      message: `Are you sure you want to remove the commission rule for "${targetRule.unit}" (${targetRule.pincode})?`,
      confirmLabel: 'Remove Rule',
      onConfirm: () => {
        setCommissionsList(prev => prev.filter(r =>
          !(normalizeCommissionUnit(r.unit) === normalizeCommissionUnit(targetRule.unit) &&
            String(r.pincode || '').trim().toLowerCase() === String(targetRule.pincode || '').trim().toLowerCase())
        ));
        toast.success(`Removed "${targetRule.unit}" (${targetRule.pincode}). Click "Save Commission Settings" to apply.`);
      }
    });
  };

  const handleUpdateRule = () => {
    const unitName = (newRule.unit === 'custom' ? customUnit : newRule.unit).trim();
    const normUnit = normalizeCommissionUnit(unitName);
    const val = parseFloat(newRule.commissionValue);
    if (isNaN(val) || val < 0) {
      toast.error('Please enter a valid commission value to update');
      return;
    }
    const targetPinSet = new Set(modalSelectedPincodes);
    setCommissionsList(prev => prev.map(r => {
      if (normalizeCommissionUnit(r.unit) === normUnit &&
          targetPinSet.has(String(r.pincode || '').trim())) {
        return {
          ...r,
          unit: normUnit || unitName,
          commissionType: newRule.commissionType,
          commissionValue: val
        };
      }
      return r;
    }));
    toast.success(`Updated rate for "${unitName}" on selected pincode(s). Click "Save Commission Settings" to apply.`);
  };

  const handleDeleteMatchingUnitAcrossModalPins = () => {
    const unitName = (newRule.unit === 'custom' ? customUnit : newRule.unit).trim();
    const normUnit = normalizeCommissionUnit(unitName);
    const targetPinSet = new Set(modalSelectedPincodes);
    const matches = commissionsList.filter(r =>
      normalizeCommissionUnit(r.unit) === normUnit &&
      targetPinSet.has(String(r.pincode || '').trim())
    );
    if (matches.length === 0) return;
    setConfirmDeleteModal({
      title: 'Remove Commission Rules',
      message: `Remove "${unitName}" commission rule from ${matches.length} selected pincode(s)?`,
      confirmLabel: 'Remove Rules',
      onConfirm: () => {
        setCommissionsList(prev => prev.filter(r =>
          !(normalizeCommissionUnit(r.unit) === normUnit &&
            targetPinSet.has(String(r.pincode || '').trim()))
        ));
        toast.success(`Removed "${unitName}" from ${matches.length} pincode(s). Click "Save Commission Settings" to apply.`);
      }
    });
  };

  const handleDeleteAllRules = () => {
    if (!selectedCategory) return;
    if (!selectedLocationId || modalSelectedPincodes.length === 0) {
      toast.error('Select Location and at least one Pincode.');
      return;
    }
    const scopeLabel = modalSelectedPincodes.length === 1
      ? `pincode ${modalSelectedPincodes[0]}`
      : `${modalSelectedPincodes.length} selected pincodes`;

    setConfirmDeleteModal({
      title: 'Delete All Commission Rules',
      message: `Are you sure you want to delete ALL commission rules for "${selectedCategory.name}" across ${scopeLabel}? This cannot be undone.`,
      confirmLabel: 'Delete All Rules',
      onConfirm: async () => {
        setSubmitting(true);
        try {
          await api.put(
            `/commissions/category/${selectedCategory._id}`,
            { locationId: selectedLocationId, pincodes: modalSelectedPincodes, commissions: [] },
            { headers: { 'x-location': selectedLocationId } }
          );
          clearApiCache('/commissions');
          clearApiCache('/products');
          setCommissionsList([]);
          setSelectedCategory(null);
          toast.success(`All commission rules deleted for "${selectedCategory.name}" (${scopeLabel}).`);
          await fetchCategories(true);
        } catch (err) {
          console.error('Delete all commissions error:', err);
          toast.error(err?.response?.data?.message || 'Failed to delete commissions.');
        } finally {
          setSubmitting(false);
        }
      }
    });
  };

  const handleDeleteRuleFromCard = (category, ruleToDelete) => {
    if (!category || !ruleToDelete) return;
    const targetPin = String(ruleToDelete.pincode || '').trim();
    if (!targetPin) {
      toast.error('Cannot delete rule without a valid pincode.');
      return;
    }
    setConfirmDeleteModal({
      title: 'Delete Commission Rule',
      message: `Delete "${ruleToDelete.unit}" (${targetPin}) commission rule from "${category.name}"?`,
      confirmLabel: 'Delete Rule',
      onConfirm: async () => {
        const updatedForTargetPin = (category.commissions || []).filter(c => {
          const cPin = String(c.pincode || '').trim();
          if (cPin !== targetPin) return false;
          return String(c.unit).toLowerCase() !== String(ruleToDelete.unit).toLowerCase();
        });
        try {
          toast.loading(`Deleting ${ruleToDelete.unit} (${targetPin}) commission...`, { id: 'del-comm' });
          await api.put(
            `/commissions/category/${category._id}`,
            { locationId: selectedLocationId, pincode: targetPin, commissions: updatedForTargetPin },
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
      }
    });
  };

  const executeConfirmDeleteModal = async () => {
    if (!confirmDeleteModal?.onConfirm || deletingCommission) return;
    setDeletingCommission(true);
    try {
      await confirmDeleteModal.onConfirm();
      setConfirmDeleteModal(null);
    } finally {
      setDeletingCommission(false);
    }
  };

  const handleSaveCommissions = async () => {
    if (!selectedLocationId || modalSelectedPincodes.length === 0) {
      toast.error('Please select a registered Location and at least one Pincode.');
      return;
    }
    const targetPinSet = new Set(modalSelectedPincodes);
    const rulesToSave = commissionsList.filter(r => targetPinSet.has(String(r.pincode || '').trim()));
    const seenKeys = new Set();
    for (const r of rulesToSave) {
      const key = `${normalizeCommissionUnit(r.unit)}:::${String(r.pincode || '').trim()}`;
      if (seenKeys.has(key)) {
        toast.error(`Duplicate pincode rule detected for ${r.pincode} (${r.unit}) inside "${selectedCategory?.name || 'this category'}".`);
        return;
      }
      seenKeys.add(key);
    }

    setSubmitting(true);
    try {
      await api.put(
        `/commissions/category/${selectedCategory._id}`,
        {
          locationId: selectedLocationId,
          pincodes: modalSelectedPincodes,
          commissions: rulesToSave
        },
        { headers: { 'x-location': selectedLocationId } }
      );
      clearApiCache('/commissions');
      clearApiCache('/products');
      // Ensure top filter reflects saved pincodes so updated cards remain visible
      const mergedSelected = Array.from(new Set([...selectedPincodes, ...modalSelectedPincodes]));
      setSelectedPincodes(mergedSelected);
      setSelectedCategory(null);
      const label = modalSelectedPincodes.length === 1
        ? modalSelectedPincodes[0]
        : `${modalSelectedPincodes.length} pincodes`;
      toast.success(`Commission settings saved for ${selectedLocationObj?.city || 'location'} (${label})!`);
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
      <div style={{
        padding: '24px 32px',
        borderRadius: '28px',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        background: 'var(--dropdown-bg, var(--bg-sidebar, #ffffff))',
        border: '1px solid var(--glass-border)',
        boxShadow: '0 4px 24px rgba(15, 23, 42, 0.05)',
        position: 'relative',
        zIndex: pincodeDropdownOpen ? 500 : 30,
        overflow: 'visible'
      }}>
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
          {selectedLocationObj && (
            <span style={{
              padding: '6px 14px',
              borderRadius: '12px',
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              color: '#10b981',
              fontSize: '12px',
              fontWeight: 700
            }}>
              Active Scope: {selectedLocationObj.city} • {selectedPincodes.length > 0 ? formatPincodeSelectionSummary(selectedPincodes) : 'All Branch Commissions'}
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

          <div ref={pincodeDropdownRef} style={{ position: 'relative' }}>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
              2. Registered Pincode(s) * (1, Multiple, or All)
            </label>
            <button
              type="button"
              className="input-field"
              disabled={!selectedLocationId || pincodesLoading || pincodes.length === 0}
              onClick={() => setPincodeDropdownOpen(prev => !prev)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                textAlign: 'left',
                cursor: !selectedLocationId || pincodesLoading || pincodes.length === 0 ? 'not-allowed' : 'pointer'
              }}
            >
              <span style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                color: selectedPincodes.length === 0 ? 'var(--text-dim)' : 'var(--text-main)',
                fontWeight: selectedPincodes.length > 0 ? 600 : 400
              }}>
                {!selectedLocationId
                  ? 'Select a location first'
                  : pincodesLoading
                    ? 'Loading pincodes...'
                    : pincodes.length === 0
                      ? 'No active pincodes registered for this location'
                      : selectedPincodes.length === 0
                        ? '-- Select 1, Multiple, or All Pincodes --'
                        : formatPincodeSelectionSummary(selectedPincodes)}
              </span>
              <ChevronDown size={16} style={{ flexShrink: 0, opacity: 0.7, transform: pincodeDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
            </button>

            {pincodeDropdownOpen && selectedLocationId && pincodes.length > 0 && (
              <div style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                left: 0,
                right: 0,
                zIndex: 999,
                background: 'var(--dropdown-bg, var(--bg-sidebar, #ffffff))',
                border: '1px solid rgba(99, 102, 241, 0.25)',
                borderRadius: '16px',
                boxShadow: '0 24px 48px rgba(15, 23, 42, 0.22)',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                {/* Search input */}
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
                  <input
                    type="text"
                    className="input-field"
                    placeholder="Search pincode..."
                    value={pincodeSearch}
                    onChange={(e) => setPincodeSearch(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px 8px 30px', fontSize: '12px' }}
                  />
                </div>

                {/* Select All / Clear / Done Header */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: '8px',
                  borderBottom: '1px solid var(--glass-border)',
                  gap: '8px'
                }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 700, color: 'var(--primary)' }}>
                    <input
                      type="checkbox"
                      checked={allPincodesSelected}
                      onChange={toggleSelectAllFilterPincodes}
                      style={{ width: '15px', height: '15px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                    />
                    <span>Select All ({allPincodeCodes.length})</span>
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {selectedPincodes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedPincodes([])}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#ef4444',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Clear ({selectedPincodes.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPincodeDropdownOpen(false)}
                      style={{
                        background: 'var(--primary)',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '6px',
                        padding: '4px 10px',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Done
                    </button>
                  </div>
                </div>

                {/* Checkbox List */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))',
                  gap: '6px',
                  maxHeight: '220px',
                  overflowY: 'auto',
                  paddingRight: '4px'
                }}>
                  {allPincodeCodes
                    .filter(code => !pincodeSearch.trim() || code.includes(pincodeSearch.trim()))
                    .map(code => {
                      const checked = selectedPincodes.includes(code);
                      return (
                        <label
                          key={code}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 8px',
                            borderRadius: '8px',
                            fontSize: '12px',
                            fontWeight: checked ? 700 : 500,
                            cursor: 'pointer',
                            background: checked ? 'rgba(99, 102, 241, 0.12)' : 'var(--input-bg)',
                            border: checked ? '1px solid rgba(99, 102, 241, 0.35)' : '1px solid var(--glass-border)',
                            color: checked ? 'var(--primary)' : 'var(--text-main)'
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleFilterPincode(code)}
                            style={{ width: '14px', height: '14px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                          />
                          <span>{code}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Grid of Categories */}
      {!selectedLocationId ? (
        <div className="glass-card" style={{ padding: '48px 24px', borderRadius: '24px', textAlign: 'center', border: '1px dashed var(--glass-border)', position: 'relative', zIndex: 1 }}>
          <MapPin size={36} style={{ color: '#6366f1', margin: '0 auto 12px', opacity: 0.85 }} />
          <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 6px' }}>
            Select an Operational Location
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: 0 }}>
            Choose a location above to view its categories and registered pincodes.
          </p>
        </div>
      ) : loading ? (
        <div style={{ textAlign: 'center', padding: '64px', position: 'relative', zIndex: 1 }}>
          <Loader2 className="animate-spin text-primary" size={40} style={{ margin: '0 auto' }} />
          <p style={{ marginTop: '12px', color: 'var(--text-dim)' }}>
            Loading categories for {selectedLocationObj?.city} ({selectedPincodes.length > 0 ? formatPincodeSelectionSummary(selectedPincodes) : 'All Pincodes'})...
          </p>
        </div>
      ) : categories.length === 0 ? (
        <div className="glass-card" style={{ padding: '48px 24px', borderRadius: '24px', textAlign: 'center', border: '1px dashed var(--glass-border)', position: 'relative', zIndex: 1 }}>
          <Layers size={36} style={{ color: '#6366f1', margin: '0 auto 12px', opacity: 0.85 }} />
          <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 6px' }}>
            No Categories Found in {selectedLocationObj?.city || 'Selected Location'}
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: 0 }}>
            Create categories for this location before configuring commissions.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '24px', position: 'relative', zIndex: 1 }}>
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
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', maxHeight: '160px', overflowY: 'auto', paddingRight: '2px' }}>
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
      {selectedCategory && (() => {
        const modalPinSet = new Set(modalSelectedPincodes);
        const visibleModalRules = commissionsList.filter(r => modalPinSet.has(String(r.pincode || '').trim()));
        const selectedUnitName = (newRule.unit === 'custom' ? customUnit : newRule.unit).trim();
        const normalizedSelectedUnit = normalizeCommissionUnit(selectedUnitName);
        const existingMatchesForUnit = selectedUnitName
          ? visibleModalRules.filter(r => normalizeCommissionUnit(r.unit) === normalizedSelectedUnit)
          : [];
        const existingMatchPins = new Set(existingMatchesForUnit.map(r => String(r.pincode || '').trim()));
        const missingMatchPins = modalSelectedPincodes.filter(p => !existingMatchPins.has(p));

        return (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(12px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '540px', borderRadius: '20px', overflow: 'hidden', border: '1px solid var(--glass-border)', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100vh - 48px)' }}>
            
            {/* Modal Header */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--card-bg)', flexShrink: 0 }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <BadgePercent size={18} className="text-primary" /> {selectedCategory.name}
                </h3>
                <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                  {selectedLocationObj?.city || 'Branch'} • {formatPincodeSelectionSummary(modalSelectedPincodes)}
                </span>
              </div>
              <button onClick={() => setSelectedCategory(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', padding: 0 }}>
                <XCircle size={24} />
              </button>
            </div>

            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto' }}>

              {/* Target Pincodes Multi-Select Tick-Box Box inside Modal */}
              <div style={{ background: 'var(--input-bg)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                    Target Registered Pincodes ({modalSelectedPincodes.length} / {allPincodeCodes.length}) *
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer', fontSize: '11px', fontWeight: 700, color: 'var(--primary)' }}>
                      <input
                        type="checkbox"
                        checked={allPincodeCodes.length > 0 && modalSelectedPincodes.length === allPincodeCodes.length}
                        onChange={toggleSelectAllModalPincodes}
                        style={{ width: '14px', height: '14px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                      />
                      <span>Select All</span>
                    </label>
                    {modalSelectedPincodes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setModalSelectedPincodes([])}
                        style={{ background: 'transparent', border: 'none', color: '#ef4444', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {allPincodeCodes.length > 8 && (
                  <div style={{ position: 'relative' }}>
                    <Search size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Filter pincodes..."
                      value={modalPincodeSearch}
                      onChange={(e) => setModalPincodeSearch(e.target.value)}
                      style={{ width: '100%', padding: '6px 10px 6px 28px', fontSize: '12px' }}
                    />
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '110px', overflowY: 'auto', paddingRight: '2px' }}>
                  {allPincodeCodes
                    .filter(code => !modalPincodeSearch.trim() || code.includes(modalPincodeSearch.trim()))
                    .map(code => {
                      const checked = modalPinSet.has(code);
                      return (
                        <label
                          key={code}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '4px 8px',
                            borderRadius: '8px',
                            fontSize: '11px',
                            fontWeight: checked ? 700 : 500,
                            cursor: 'pointer',
                            background: checked ? 'rgba(99, 102, 241, 0.14)' : 'var(--card-bg)',
                            border: checked ? '1px solid rgba(99, 102, 241, 0.4)' : '1px solid var(--glass-border)',
                            color: checked ? 'var(--primary)' : 'var(--text-main)'
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleModalPincode(code)}
                            style={{ width: '13px', height: '13px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                          />
                          <span>{code}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
              
              {/* Form to Add New Commission Rule */}
              <div style={{ background: 'rgba(99, 102, 241, 0.04)', border: '1px solid rgba(99, 102, 241, 0.15)', borderRadius: '16px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <p style={{ fontSize: '11px', fontWeight: 700, color: 'var(--primary)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Add / Apply Commission Rule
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

                {existingMatchesForUnit.length > 0 ? (
                  <div style={{
                    background: 'rgba(16, 185, 129, 0.12)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    borderRadius: '12px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    marginTop: '4px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#000000' }}>
                        Rule Exists for {selectedUnitName.toUpperCase()} on {existingMatchesForUnit.length} selected pincode(s)
                      </span>
                      {existingMatchesForUnit.length === 1 && (
                        <span style={{ fontSize: '11px', fontWeight: 800, color: '#000000' }}>
                          Current: {existingMatchesForUnit[0].commissionType === 'percentage' 
                            ? `${existingMatchesForUnit[0].commissionValue}%` 
                            : `₹${existingMatchesForUnit[0].commissionValue} / ${existingMatchesForUnit[0].unit.toUpperCase()}`}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '2px' }}>
                      {missingMatchPins.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => handleAddRule(true)}
                          style={{
                            flex: 1,
                            background: 'var(--primary)',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '8px 10px',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          Apply to All {modalSelectedPincodes.length} Selected
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleUpdateRule}
                          style={{
                            flex: 1,
                            background: 'var(--primary)',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '8px',
                            padding: '8px 10px',
                            fontSize: '12px',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          Update Rate ({existingMatchesForUnit.length})
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleDeleteMatchingUnitAcrossModalPins}
                        style={{
                          flex: 1,
                          background: 'rgba(239, 68, 68, 0.15)',
                          color: '#ef4444',
                          border: '1px solid rgba(239, 68, 68, 0.3)',
                          borderRadius: '8px',
                          padding: '8px 10px',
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
                        <span>Delete Rule ({existingMatchesForUnit.length})</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ marginTop: '4px' }}>
                    <button 
                      type="button" 
                      className="btn-primary" 
                      disabled={modalSelectedPincodes.length === 0}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '8px 12px', borderRadius: '10px', width: '100%', fontSize: '13px', opacity: modalSelectedPincodes.length === 0 ? 0.5 : 1 }}
                      onClick={() => handleAddRule(false)}
                    >
                      <Plus size={14} /> <span>Add Rule{modalSelectedPincodes.length > 1 ? ` (${modalSelectedPincodes.length} Pincodes)` : ''}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Existing Rules Table/List */}
              <div>
                <p style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Configured Commission Rules ({visibleModalRules.length}) {loadingModalRules ? '— Syncing...' : ''}
                </p>

                {visibleModalRules.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '180px', overflowY: 'auto', paddingRight: '4px' }}>
                    {visibleModalRules.map((comm, idx) => (
                      <div 
                        key={`${comm.unit}-${comm.pincode}-${idx}`} 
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
                          onClick={() => handleRemoveRule(comm)} 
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
                          title={`Delete ${comm.unit} (${comm.pincode}) rule`}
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
                    {modalSelectedPincodes.length === 0
                      ? 'Tick at least one registered pincode above to configure rules.'
                      : 'No rules configured yet for the selected pincode(s). Setup a rule above to get started.'}
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons (Sticky Footer) */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--glass-border)', padding: '16px 20px', background: 'var(--card-bg)', flexShrink: 0 }}>
              {visibleModalRules.length > 0 ? (
                <button
                  type="button"
                  onClick={handleDeleteAllRules}
                  disabled={submitting || modalSelectedPincodes.length === 0}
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
                  title="Delete all commission rules for selected pincode(s)"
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
                  disabled={submitting || modalSelectedPincodes.length === 0} 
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
        );
      })()}

      {/* Custom Commission Delete Confirmation Pop-Up Modal */}
      {confirmDeleteModal && (
        <div
          onClick={() => {
            if (!deletingCommission) setConfirmDeleteModal(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1300,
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
              width: '440px',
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
              {confirmDeleteModal.title || 'Confirm Deletion'}
            </h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '14px', marginBottom: '24px', lineHeight: 1.55 }}>
              {confirmDeleteModal.message}
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                disabled={deletingCommission}
                onClick={() => setConfirmDeleteModal(null)}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--input-bg)',
                  color: 'var(--text-main)',
                  fontWeight: 600,
                  cursor: deletingCommission ? 'not-allowed' : 'pointer',
                  opacity: deletingCommission ? 0.6 : 1,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingCommission}
                onClick={executeConfirmDeleteModal}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#ef4444',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: deletingCommission ? 'not-allowed' : 'pointer',
                  opacity: deletingCommission ? 0.8 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                {deletingCommission ? <Loader2 size={16} className="animate-spin" /> : null}
                {deletingCommission ? 'Deleting...' : (confirmDeleteModal.confirmLabel || 'Delete')}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default Commissions;
