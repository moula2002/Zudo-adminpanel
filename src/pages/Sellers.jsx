import toast from 'react-hot-toast';
import React, { useState, useEffect } from 'react';
import api, { clearApiCache } from '../utils/api';
import { getFullUrl } from '../utils/media_utils';
import {
  Users,
  UserPlus,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Mail,
  User,
  ExternalLink,
  X,
  Image as ImageIcon,
  Building2,
  Clock,
  Ban,
  Filter,
  Search,
  Download,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  ArrowLeft,
  Package,
  Tag,
  Layers,
  Calendar,
  DollarSign,
  Check,
  ShoppingBag,
  RefreshCw,
  History,
  CreditCard,
  Truck,
  Phone,
  MapPin,
  ChevronDown
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useSocket } from '../context/SocketContext';
import SellerPickupLocation from '../components/SellerPickupLocation';

const normalizeBranchDb = (val) => {
  if (!val) return '';
  let s = String(val).trim().toLowerCase();
  while (s.startsWith('zudo-zudo-')) {
    s = s.replace('zudo-zudo-', 'zudo-');
  }
  if (s === 'zudo-bangalore') return 'zudo-bengaluru';
  return s;
};

const normalizeBranchCity = (val) => {
  if (!val) return '';
  const s = String(val).trim().toLowerCase();
  if (s === 'bangalore') return 'bengaluru';
  return s;
};

const getActiveBranchContext = (allLocations = []) => {
  const adminUser = (() => {
    try { return JSON.parse(localStorage.getItem('zudo_admin_user') || '{}'); } catch { return {}; }
  })();
  const storedLocation = localStorage.getItem('zudo_admin_location');
  const storedDbName = localStorage.getItem('zudo_admin_db_name');
  const effectiveLocation = storedLocation || (adminUser.role !== 'super_admin' ? adminUser.locationId : 'global');
  const isGlobal = !effectiveLocation || effectiveLocation === 'global' || storedDbName === 'global';

  if (isGlobal) {
    return { isGlobal: true, locationId: '', dbName: '', city: 'Global Access', rawCity: 'Global Access', headerValue: 'global' };
  }

  const normalizedStoredDb = normalizeBranchDb(storedDbName);
  const matchedLoc = allLocations.find((l) =>
    String(l._id) === String(effectiveLocation) ||
    (normalizedStoredDb && (
      normalizeBranchDb(l.dbName) === normalizedStoredDb ||
      normalizeBranchDb(l.name) === normalizedStoredDb
    ))
  );

  const cityLabel = matchedLoc?.city || (normalizedStoredDb ? normalizedStoredDb.replace(/^zudo-/, '').replace(/-/g, ' ') : 'Selected Branch');
  const dbName = normalizeBranchDb(
    matchedLoc?.dbName ||
    matchedLoc?.name ||
    storedDbName ||
    (matchedLoc?.city ? `zudo-${matchedLoc.city.toLowerCase().replace(/\s+/g, '-')}` : '')
  );

  return {
    isGlobal: false,
    locationId: String(matchedLoc?._id || effectiveLocation || ''),
    dbName,
    city: normalizeBranchCity(cityLabel),
    rawCity: cityLabel,
    headerValue: dbName || String(effectiveLocation)
  };
};

const doesEntryMatchBranch = (entry, branch) => {
  if (!entry || !branch || branch.isGlobal) return false;
  if (typeof entry === 'string') {
    const raw = entry.trim();
    if (!raw) return false;
    if (branch.locationId && raw === branch.locationId) return true;
    if (branch.dbName && normalizeBranchDb(raw) === branch.dbName) return true;
    if (branch.city && normalizeBranchCity(raw) === branch.city) return true;
    return false;
  }
  const rawId = entry.locationId?._id || entry.locationId || entry._id || entry.id || '';
  const entryId = rawId && typeof rawId !== 'object' ? String(rawId) : '';
  const entryDb = normalizeBranchDb(entry.dbName || (String(entry.name || '').toLowerCase().startsWith('zudo-') ? entry.name : ''));
  const entryCity = normalizeBranchCity(entry.locationName || entry.city || '');
  if (entryId && branch.locationId && entryId === branch.locationId) return true;
  if (entryDb && branch.dbName && entryDb === branch.dbName) return true;
  if (entryCity && branch.city && entryCity === branch.city) return true;
  return false;
};

const isSellerInSelectedBranch = (seller, branch) => {
  if (!branch || branch.isGlobal) return true;
  if (!seller) return false;

  const hasPrimary = Boolean(seller.locationId || seller.dbName || seller.locationName);
  if (hasPrimary) {
    return doesEntryMatchBranch({
      locationId: seller.locationId,
      dbName: seller.dbName,
      locationName: seller.locationName
    }, branch);
  }

  if (Array.isArray(seller.assignedLocations) && seller.assignedLocations.length > 0) {
    return seller.assignedLocations.some((entry) => doesEntryMatchBranch(entry, branch));
  }

  if (Array.isArray(seller.locations) && seller.locations.length > 0) {
    return seller.locations.some((entry) => doesEntryMatchBranch(entry, branch));
  }

  if (seller.location && (seller.location._id || seller.location.name || seller.location.dbName || seller.location.city)) {
    return doesEntryMatchBranch(seller.location, branch);
  }

  // Legacy records without explicit location metadata rely on server-side branch DB scoping.
  return true;
};

const getSellerBranchLabels = (seller, allLocations = []) => {
  const labels = new Set();
  const pushFromEntry = (entry) => {
    if (!entry) return;
    if (typeof entry === 'string') {
      const clean = entry.trim();
      if (clean && clean.toLowerCase() !== 'global') labels.add(clean);
      return;
    }
    const rawId = entry.locationId?._id || entry.locationId || entry._id || '';
    const entryDb = normalizeBranchDb(entry.dbName || entry.name || '');
    const entryCity = String(entry.locationName || entry.city || '').trim();
    const found = allLocations.find((l) =>
      (rawId && String(l._id) === String(rawId)) ||
      (entryDb && (normalizeBranchDb(l.dbName) === entryDb || normalizeBranchDb(l.name) === entryDb)) ||
      (entryCity && normalizeBranchCity(l.city) === normalizeBranchCity(entryCity))
    );
    if (found?.city) {
      labels.add(found.city);
    } else if (entryCity && entryCity.toLowerCase() !== 'global') {
      labels.add(entryCity);
    }
  };

  if (Array.isArray(seller?.assignedLocations) && seller.assignedLocations.length > 0) {
    seller.assignedLocations.forEach(pushFromEntry);
  }
  if (labels.size === 0 && Array.isArray(seller?.locations) && seller.locations.length > 0) {
    seller.locations.forEach(pushFromEntry);
  }
  if (labels.size === 0 && Array.isArray(seller?.branchNames) && seller.branchNames.length > 0) {
    seller.branchNames.forEach(pushFromEntry);
  }
  if (labels.size === 0) {
    pushFromEntry({
      locationId: seller?.locationId,
      dbName: seller?.dbName || seller?.location?.name,
      locationName: seller?.locationName || seller?.location?.city
    });
  }
  return Array.from(labels);
};

const extractSellerLocationIds = (sellerObj, allLocations = []) => {
  const matched = new Set();
  const matchLocation = (entry) => {
    if (!entry) return;
    const rawId = typeof entry === 'object' ? (entry.locationId?._id || entry.locationId || entry._id) : entry;
    const rawDb = typeof entry === 'object' ? normalizeBranchDb(entry.dbName || entry.name || '') : '';
    const rawCity = typeof entry === 'object' ? normalizeBranchCity(entry.locationName || entry.city || '') : '';
    const found = allLocations.find((l) =>
      (rawId && String(l._id) === String(rawId)) ||
      (rawDb && (normalizeBranchDb(l.dbName) === rawDb || normalizeBranchDb(l.name) === rawDb)) ||
      (rawCity && normalizeBranchCity(l.city) === rawCity)
    );
    if (found) matched.add(String(found._id));
  };

  if (Array.isArray(sellerObj?.assignedLocations) && sellerObj.assignedLocations.length > 0) {
    sellerObj.assignedLocations.forEach(matchLocation);
  }
  if (matched.size === 0 && Array.isArray(sellerObj?.locations) && sellerObj.locations.length > 0) {
    sellerObj.locations.forEach(matchLocation);
  }
  if (matched.size === 0) {
    matchLocation({
      locationId: sellerObj?.locationId,
      dbName: sellerObj?.dbName || sellerObj?.location?.name,
      locationName: sellerObj?.locationName || sellerObj?.location?.city
    });
  }
  return Array.from(matched);
};

const SellerShowingLocationField = ({
  locations = [],
  selectedIds = [],
  isOpen = false,
  onToggleDropdown,
  onToggleLocation,
  onToggleAll,
  marginBottom = '24px'
}) => {
  const normalizedIds = Array.isArray(selectedIds) ? selectedIds.map(String) : [];
  const selectedLocs = locations.filter((l) => normalizedIds.includes(String(l._id)));
  const allSelected = locations.length > 0 && selectedLocs.length === locations.length;
  const buttonLabel = selectedLocs.length === 0
    ? 'Seller Showing Location'
    : allSelected
      ? `All Locations (${selectedLocs.length})`
      : selectedLocs.length === 1
        ? `Location: ${selectedLocs[0].city}`
        : `Locations (${selectedLocs.length})`;

  return (
    <div style={{ marginBottom, padding: '16px 20px', borderRadius: '18px', background: 'var(--input-bg)', border: '1px solid var(--glass-border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
            Seller Assigned Location *
          </label>
          <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
            {selectedLocs.length === 0
              ? 'Click Seller Showing Location to tick one, multiple, or all locations'
              : allSelected
                ? `Selected: All Locations (${selectedLocs.map((l) => l.city).join(', ')})`
                : `Selected (${selectedLocs.length}): ${selectedLocs.map((l) => l.city).join(', ')}`}
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleDropdown}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 16px',
            borderRadius: '12px',
            border: '1px solid rgba(99, 102, 241, 0.35)',
            background: selectedLocs.length > 0 ? 'rgba(34, 197, 94, 0.12)' : 'rgba(99, 102, 241, 0.12)',
            color: selectedLocs.length > 0 ? '#22c55e' : 'var(--primary)',
            fontWeight: 700,
            fontSize: '13px',
            cursor: 'pointer'
          }}
        >
          <MapPin size={15} />
          <span>{buttonLabel}</span>
          <ChevronDown size={15} style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
        </button>
      </div>

      {isOpen && (
        <div style={{
          marginTop: '14px',
          background: 'var(--card-bg)',
          border: '1px solid var(--glass-border)',
          borderRadius: '14px',
          overflow: 'hidden',
          maxHeight: '240px',
          overflowY: 'auto'
        }}>
          <label style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '11px 14px',
            borderBottom: '1px solid var(--glass-border)',
            background: allSelected ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: '13px',
            color: 'var(--text-main)'
          }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <input
                type="checkbox"
                checked={allSelected}
                onChange={onToggleAll}
                style={{ width: '16px', height: '16px', accentColor: '#6366f1', cursor: 'pointer' }}
              />
              <span>Select All Locations</span>
            </span>
            <span style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 600 }}>
              {selectedLocs.length} / {locations.length} selected
            </span>
          </label>

          {locations.length === 0 ? (
            <div style={{ padding: '14px', fontSize: '12px', color: 'var(--text-dim)', textAlign: 'center' }}>
              No locations available
            </div>
          ) : (
            locations.map((loc) => {
              const checked = normalizedIds.includes(String(loc._id));
              return (
                <label
                  key={loc._id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    borderBottom: '1px solid var(--glass-border)',
                    background: checked ? 'rgba(34, 197, 94, 0.06)' : 'transparent',
                    cursor: 'pointer',
                    fontSize: '13px',
                    color: 'var(--text-main)'
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: checked ? 700 : 500 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleLocation(loc._id)}
                      style={{ width: '16px', height: '16px', accentColor: '#22c55e', cursor: 'pointer' }}
                    />
                    <span>
                      {loc.city}{loc.state ? `, ${loc.state}` : ''}
                    </span>
                  </span>
                  <span style={{ fontSize: '11px', fontFamily: 'monospace', color: 'var(--text-dim)' }}>
                    {loc.dbName || loc.name}
                  </span>
                </label>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

const Sellers = () => {
  const [sellers, setSellers] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(true);
  const [status, setStatus] = useState({ type: '', message: '' });
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const { refreshFlag } = useSocket();

  const [createData, setCreateData] = useState({ name: '', email: '', password: '', creditDays: 0, status: 'pending', businessName: '', b2b: false, b2c: false, isProductVisible: true, selectedLocationIds: [] });
  const [locations, setLocations] = useState([]);
  const [showCreateLocationDropdown, setShowCreateLocationDropdown] = useState(false);
  const [showEditLocationDropdown, setShowEditLocationDropdown] = useState(false);
  const [selectedSeller, setSelectedSeller] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [updating, setUpdating] = useState(false);

  const [showEdit, setShowEdit] = useState(false);
  const [editData, setEditData] = useState(null);
  const [deleteSellerTarget, setDeleteSellerTarget] = useState(null);
  const [deletingSeller, setDeletingSeller] = useState(false);
  const [editPickupLocation, setEditPickupLocation] = useState(null);
  const [editPassword, setEditPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  // Seller-Wise Products State
  const [viewingSellerProducts, setViewingSellerProducts] = useState(null);
  const [sellerProducts, setSellerProducts] = useState([]);
  const [sellerProductsLoading, setSellerProductsLoading] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('');
  const [productStatusFilter, setProductStatusFilter] = useState('');
  const [categories, setCategories] = useState([]);
  const [selectedProductPreview, setSelectedProductPreview] = useState(null);

  // Seller-Wise History State
  const [viewingSellerHistory, setViewingSellerHistory] = useState(null);
  const [sellerHistoryRows, setSellerHistoryRows] = useState([]);
  const [sellerHistoryCounts, setSellerHistoryCounts] = useState({
    all: 0, orders: 0, delivered: 0, pickups: 0, returns: 0, payments: 0, invoices: 0, statusUpdates: 0
  });
  const [sellerHistoryLoading, setSellerHistoryLoading] = useState(false);
  const [sellerHistorySearch, setSellerHistorySearch] = useState('');
  const [sellerHistoryCategory, setSellerHistoryCategory] = useState('all');
  const [sellerHistoryStatus, setSellerHistoryStatus] = useState('');
  const [sellerHistoryStartDate, setSellerHistoryStartDate] = useState('');
  const [sellerHistoryEndDate, setSellerHistoryEndDate] = useState('');
  const [sellerHistoryPage, setSellerHistoryPage] = useState(1);
  const [sellerHistoryTotalPages, setSellerHistoryTotalPages] = useState(1);
  const [selectedHistoryOrder, setSelectedHistoryOrder] = useState(null);
  const [historyOrderDetails, setHistoryOrderDetails] = useState(null);
  const [historyDetailsLoading, setHistoryDetailsLoading] = useState(false);

  const fetchSeqRef = React.useRef(0);

  const fetchSellers = async () => {
    const requestId = ++fetchSeqRef.current;
    try {
      clearApiCache('/sellers');
      const activeBranch = getActiveBranchContext(locations);
      const { data } = await api.get('/sellers', {
        skipCache: true,
        headers: {
          'Cache-Control': 'no-cache',
          'x-location': activeBranch.headerValue
        }
      });
      if (requestId === fetchSeqRef.current) {
        setSellers(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to fetch sellers:', err);
    } finally {
      if (requestId === fetchSeqRef.current) {
        setFetchLoading(false);
      }
    }
  };

  const fetchLocations = async () => {
    try {
      const { data } = await api.get('/locations/active');
      if (Array.isArray(data) && data.length > 0) {
        setLocations(data);
        return;
      }
    } catch {
      // Fallback to /locations
    }
    try {
      const { data } = await api.get('/locations');
      setLocations(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch locations:', err);
    }
  };

  useEffect(() => {
    fetchSellers();
    fetchLocations();
  }, [refreshFlag]);

  const handleUpdateStatus = async (id, status, isVerified) => {
    setUpdating(true);
    try {
      await api.put(`/sellers/${id}/verify`, {
        status,
        isVerified,
        creditDays: selectedSeller?.creditDays || 0
      });
      fetchSellers();
      setShowDetails(false);
      setStatus({ type: 'success', message: `Seller account updated successfully!` });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update seller status');
    } finally {
      setUpdating(false);
    }
  };

  const toggleCreateLocation = (locId) => {
    const idStr = String(locId);
    setCreateData((prev) => {
      const current = Array.isArray(prev.selectedLocationIds) ? prev.selectedLocationIds : [];
      const exists = current.includes(idStr);
      return {
        ...prev,
        selectedLocationIds: exists
          ? current.filter((id) => id !== idStr)
          : [...current, idStr]
      };
    });
  };

  const toggleAllCreateLocations = () => {
    setCreateData((prev) => {
      const allIds = locations.map((l) => String(l._id));
      const current = Array.isArray(prev.selectedLocationIds) ? prev.selectedLocationIds : [];
      const allSelected = allIds.length > 0 && allIds.every((id) => current.includes(id));
      return {
        ...prev,
        selectedLocationIds: allSelected ? [] : allIds
      };
    });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const currentUser = JSON.parse(localStorage.getItem('zudo_admin_user') || '{}');
    const selectedIds = Array.isArray(createData.selectedLocationIds) && createData.selectedLocationIds.length > 0
      ? createData.selectedLocationIds
      : (currentUser.role !== 'super_admin' && currentUser.locationId ? [String(currentUser.locationId)] : []);

    if (selectedIds.length === 0) {
      setShowCreateLocationDropdown(true);
      const msg = 'Please click Seller Showing Location and select at least one location.';
      toast.error(msg);
      setStatus({ type: 'error', message: msg });
      return;
    }

    const selectedLocObjects = selectedIds
      .map((id) => locations.find((l) => String(l._id) === String(id)))
      .filter(Boolean);

    const locationsPayload = selectedLocObjects.map((loc) => ({
      locationId: String(loc._id),
      locationName: loc.city || '',
      dbName: loc.dbName || loc.name || ''
    }));
    const primaryLoc = locationsPayload[0] || {
      locationId: String(selectedIds[0]),
      locationName: '',
      dbName: ''
    };

    setLoading(true);
    setStatus({ type: '', message: '' });
    try {
      const payload = {
        ...createData,
        status: 'pending',
        isVerified: false,
        isProductVisible: true,
        creditDays: Number(createData.creditDays) || 0,
        locationId: primaryLoc.locationId,
        locationName: primaryLoc.locationName,
        dbName: primaryLoc.dbName,
        locationIds: selectedIds,
        locations: locationsPayload
      };
      delete payload.selectedLocationIds;

      await api.post('/sellers', payload, primaryLoc.dbName || primaryLoc.locationId
        ? { headers: { 'x-location': primaryLoc.dbName || primaryLoc.locationId } }
        : undefined
      );
      const locationSummary = locationsPayload.map((l) => l.locationName).filter(Boolean).join(', ');
      setStatus({ type: 'success', message: `New seller account created successfully${locationSummary ? ` for ${locationSummary}` : ''}!` });
      setShowCreate(false);
      setShowCreateLocationDropdown(false);
      setCreateData({ name: '', email: '', password: '', creditDays: 0, status: 'pending', businessName: '', b2b: false, b2c: false, isProductVisible: true, selectedLocationIds: [] });
      fetchSellers();
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to create seller.' });
    } finally {
      setLoading(false);
    }
  };

  const getSellerBankDetails = (seller) => {
    const bank = seller?.bankDetails && typeof seller.bankDetails === 'object' ? seller.bankDetails : {};
    return {
      branchName: String(seller?.branchName || bank.branchName || bank.bankName || '').trim(),
      accountHolderName: String(seller?.accountHolderName || bank.accountHolderName || bank.accountName || '').trim(),
      accountNumber: String(seller?.accountNumber || bank.accountNumber || '').trim(),
      ifscCode: String(seller?.ifscCode || bank.ifscCode || '').trim().toUpperCase(),
    };
  };

  const toggleEditLocation = (locId) => {
    const idStr = String(locId);
    setEditData((prev) => {
      if (!prev) return prev;
      const current = Array.isArray(prev.selectedLocationIds) ? prev.selectedLocationIds : [];
      const exists = current.includes(idStr);
      return {
        ...prev,
        selectedLocationIds: exists
          ? current.filter((id) => id !== idStr)
          : [...current, idStr]
      };
    });
  };

  const toggleAllEditLocations = () => {
    setEditData((prev) => {
      if (!prev) return prev;
      const allIds = locations.map((l) => String(l._id));
      const current = Array.isArray(prev.selectedLocationIds) ? prev.selectedLocationIds : [];
      const allSelected = allIds.length > 0 && allIds.every((id) => current.includes(id));
      return {
        ...prev,
        selectedLocationIds: allSelected ? [] : allIds
      };
    });
  };

  const openMerchantEditor = (seller) => {
    const freshSeller = sellers.find((s) => String(s._id) === String(seller?._id)) || seller;
    const bank = getSellerBankDetails(freshSeller);
    setEditData({
      ...freshSeller,
      branchName: bank.branchName,
      accountHolderName: bank.accountHolderName,
      accountNumber: bank.accountNumber,
      ifscCode: bank.ifscCode,
      isProductVisible: freshSeller?.isProductVisible !== false,
      selectedLocationIds: extractSellerLocationIds(freshSeller, locations)
    });
    setEditPickupLocation(null);
    setShowEditLocationDropdown(false);
    setShowEdit(true);
  };

  const closeMerchantEditor = () => {
    setShowEdit(false);
    setEditData(null);
    setEditPickupLocation(null);
    setShowEditLocationDropdown(false);
    setEditPassword('');
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    const selectedIds = Array.isArray(editData?.selectedLocationIds) ? editData.selectedLocationIds : [];
    if (locations.length > 0 && selectedIds.length === 0) {
      setShowEditLocationDropdown(true);
      const msg = 'Please click Seller Showing Location and select at least one location.';
      toast.error(msg);
      setStatus({ type: 'error', message: msg });
      return;
    }

    const selectedLocObjects = selectedIds
      .map((id) => locations.find((l) => String(l._id) === String(id)))
      .filter(Boolean);

    const locationsPayload = selectedLocObjects.map((loc) => ({
      locationId: String(loc._id),
      locationName: loc.city || '',
      dbName: loc.dbName || loc.name || ''
    }));
    const primaryLoc = locationsPayload[0] || null;

    setLoading(true);
    setStatus({ type: '', message: '' });
    try {
      const isVisible = editData.isProductVisible !== false;
      const payload = {
        ...editData,
        branchName: String(editData.branchName || '').trim(),
        accountHolderName: String(editData.accountHolderName || '').trim(),
        accountNumber: String(editData.accountNumber || '').trim(),
        ifscCode: String(editData.ifscCode || '').trim().toUpperCase(),
        creditDays: Number(editData.creditDays) || 0,
        isProductVisible: isVisible
      };
      if (locationsPayload.length > 0) {
        payload.locationIds = selectedIds;
        payload.locations = locationsPayload;
        payload.locationId = primaryLoc.locationId;
        payload.locationName = primaryLoc.locationName;
        payload.dbName = primaryLoc.dbName;
      }
      delete payload.selectedLocationIds;
      delete payload.pickupLocation;
      if (editPickupLocation) {
        payload.pickupLocation = editPickupLocation;
      }
      if (editPassword) {
        payload.password = editPassword;
      }

      const res = await api.put(`/sellers/${editData._id}`, payload);
      const updatedSeller = res.data;

      // Verify that backend confirmed the database update for isProductVisible
      if (updatedSeller && updatedSeller.isProductVisible !== undefined && updatedSeller.isProductVisible !== isVisible) {
        throw new Error(`Database verification failed: isProductVisible is ${updatedSeller.isProductVisible} in database, expected ${isVisible}.`);
      }
      if (editPickupLocation) {
        const savedLocation = updatedSeller?.pickupLocation;
        if (savedLocation?.address !== editPickupLocation.address ||
          savedLocation?.lat !== editPickupLocation.lat || savedLocation?.lng !== editPickupLocation.lng) {
          throw new Error('The server did not confirm the new pickup location.');
        }
      }

      clearApiCache();
      toast.success(`Seller profile updated! Products are now ${isVisible ? 'SHOW (Visible)' : 'HIDDEN'}.`);
      setStatus({
        type: 'success',
        message: `Seller profile updated! Products are now ${isVisible ? 'SHOW (Visible)' : 'HIDDEN from website and mobile app'}.`
      });

      closeMerchantEditor();
      await fetchSellers();

      // If currently viewing this seller's products, update local state
      if (viewingSellerProducts && viewingSellerProducts._id === editData._id) {
        const refreshed = {
          ...viewingSellerProducts,
          ...(updatedSeller || {}),
          isProductVisible: isVisible
        };
        setViewingSellerProducts(refreshed);
        handleViewSellerProducts(refreshed);
      }
    } catch (err) {
      console.error('Failed to update seller profile:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to update seller profile.';
      toast.error(msg);
      setStatus({ type: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSeller = (sellerOrId) => {
    const target = typeof sellerOrId === 'object'
      ? sellerOrId
      : sellers.find((s) => s._id === sellerOrId) || { _id: sellerOrId };
    if (!target?._id) return;
    setDeleteSellerTarget(target);
  };

  const confirmDeleteSeller = async () => {
    if (!deleteSellerTarget?._id || deletingSeller) return;
    setDeletingSeller(true);
    setStatus({ type: '', message: '' });
    try {
      await api.delete(`/sellers/${deleteSellerTarget._id}`);
      clearApiCache('/sellers');
      setSellers((prev) => prev.filter((s) => s._id !== deleteSellerTarget._id));
      setStatus({ type: 'success', message: 'Seller account deleted successfully!' });
      toast.success('Seller account deleted successfully!');
      setDeleteSellerTarget(null);
      fetchSellers();
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to delete seller.';
      setStatus({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setDeletingSeller(false);
    }
  };

  // Open Seller's Uploaded Products View
  const handleViewSellerProducts = async (seller) => {
    setViewingSellerProducts(seller);
    setSellerProductsLoading(true);
    setProductSearch('');
    setProductCategoryFilter('');
    setProductStatusFilter('');
    try {
      const [prodRes, catRes] = await Promise.allSettled([
        api.get('/products'),
        api.get('/categories')
      ]);

      let prods = [];
      if (prodRes.status === 'fulfilled' && Array.isArray(prodRes.value.data)) {
        prods = prodRes.value.data;
      }

      // Strict seller ID filter to ensure absolute isolation
      const sellerIdStr = seller._id.toString();
      const strictlyFiltered = prods.filter(p => {
        const pSellerId = p.sellerId?._id ? p.sellerId._id.toString() : (p.sellerId ? p.sellerId.toString() : null);
        const pSellerObjId = p.seller && p.seller._id ? p.seller._id.toString() : null;
        return pSellerId === sellerIdStr || pSellerObjId === sellerIdStr;
      });

      setSellerProducts(strictlyFiltered);

      if (catRes.status === 'fulfilled' && Array.isArray(catRes.value.data)) {
        setCategories(catRes.value.data);
      }
    } catch (err) {
      console.error('Failed to load seller products:', err);
      toast.error('Failed to load products for this seller');
    } finally {
      setSellerProductsLoading(false);
    }
  };

  const refreshSellerProducts = () => {
    if (viewingSellerProducts) {
      handleViewSellerProducts(viewingSellerProducts);
    }
  };

  const fetchSellerHistory = async (seller, overrideParams = {}) => {
    if (!seller?._id) return;
    setSellerHistoryLoading(true);
    try {
      const category = overrideParams.category !== undefined ? overrideParams.category : sellerHistoryCategory;
      const search = overrideParams.search !== undefined ? overrideParams.search : sellerHistorySearch;
      const status = overrideParams.status !== undefined ? overrideParams.status : sellerHistoryStatus;
      const startDate = overrideParams.startDate !== undefined ? overrideParams.startDate : sellerHistoryStartDate;
      const endDate = overrideParams.endDate !== undefined ? overrideParams.endDate : sellerHistoryEndDate;
      const page = overrideParams.page !== undefined ? overrideParams.page : sellerHistoryPage;

      const params = {
        sellerId: seller._id,
        activityType: category,
        search,
        status,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page,
        limit: 20
      };

      const res = await api.get('/sellers/history', { params });
      if (res.data?.success) {
        setSellerHistoryRows(res.data.data || []);
        if (res.data.counts) setSellerHistoryCounts(res.data.counts);
        if (res.data.pagination) {
          setSellerHistoryPage(res.data.pagination.currentPage || 1);
          setSellerHistoryTotalPages(res.data.pagination.totalPages || 1);
        }
      }
    } catch (err) {
      console.error('Failed to fetch seller history:', err);
      try {
        const fallbackRes = await api.get(`/payments/sellers/${seller._id}/details`);
        if (fallbackRes.data?.orders) {
          const mappedOrders = fallbackRes.data.orders.map(o => ({
            id: `order:${o.orderId}`,
            orderId: o.orderId,
            referenceId: o.orderNumber ? `#${o.orderNumber}` : (o.orderRef ? `#${o.orderRef}` : String(o.orderId).slice(-6)),
            occurredAt: o.orderDate,
            customer: { name: o.customerName || 'Customer', phone: o.customerPhone || '' },
            activity: `Order status: ${o.orderStatus || 'Completed'}`,
            amount: o.netTotal || o.totalAmount || 0,
            status: o.orderStatus || 'Completed',
            activityType: 'orders',
            details: {
              items: o.items || [],
              itemCount: (o.items || []).length,
              paymentMethod: o.paymentMethod || 'Online',
              paymentStatus: o.paymentStatus || 'Paid'
            }
          }));
          setSellerHistoryRows(mappedOrders);
          setSellerHistoryCounts({
            all: mappedOrders.length,
            orders: mappedOrders.length,
            delivered: mappedOrders.filter(m => /delivered/i.test(m.status)).length,
            pickups: mappedOrders.filter(m => /pickup|packed|shipped/i.test(m.status)).length,
            returns: mappedOrders.filter(m => /return/i.test(m.status)).length,
            payments: (fallbackRes.data.payouts || []).length,
            invoices: 0,
            statusUpdates: mappedOrders.length
          });
        }
      } catch (fallbackErr) {
        console.error('Fallback fetch seller history also failed:', fallbackErr);
        toast.error('Unable to load seller history');
      }
    } finally {
      setSellerHistoryLoading(false);
    }
  };

  const handleViewSellerHistory = (seller) => {
    setViewingSellerHistory(seller);
    setViewingSellerProducts(null);
    setSellerHistorySearch('');
    setSellerHistoryCategory('all');
    setSellerHistoryStatus('');
    setSellerHistoryStartDate('');
    setSellerHistoryEndDate('');
    setSellerHistoryPage(1);
    fetchSellerHistory(seller, { category: 'all', search: '', status: '', startDate: '', endDate: '', page: 1 });
  };

  const refreshSellerHistory = () => {
    if (viewingSellerHistory) {
      fetchSellerHistory(viewingSellerHistory);
    }
  };

  const handleViewHistoryDetails = async (row) => {
    setSelectedHistoryOrder(row);
    setHistoryDetailsLoading(true);
    setHistoryOrderDetails(null);
    try {
      if (viewingSellerHistory?._id) {
        const res = await api.get('/sellers/history/details', {
          params: { id: row.id, sellerId: viewingSellerHistory._id }
        });
        if (res.data?.success && res.data.data) {
          setHistoryOrderDetails(res.data.data);
          return;
        }
      }
      setHistoryOrderDetails({
        activity: row,
        details: row.details || {},
        activities: [row],
        relatedTransactions: []
      });
    } catch (err) {
      console.warn('Failed to fetch full history details:', err);
      setHistoryOrderDetails({
        activity: row,
        details: row.details || {},
        activities: [row],
        relatedTransactions: []
      });
    } finally {
      setHistoryDetailsLoading(false);
    }
  };

  const exportSellerHistory = (format = 'xlsx') => {
    if (!sellerHistoryRows.length) {
      toast.error('No history records to export');
      return;
    }
    const exportData = sellerHistoryRows.map(row => ({
      'Date & Time': row.occurredAt ? new Date(row.occurredAt).toLocaleString() : '—',
      'Order ID / Ref': row.referenceId || row.orderId || '—',
      'Customer Name': row.customer?.name || '—',
      'Customer Phone': row.customer?.phone || '—',
      'Activity / Description': row.activity || '—',
      'Total Amount (₹)': row.amount !== undefined ? Number(row.amount) : 0,
      'Order Status': row.status || '—',
      'Activity Type': row.activityType || '—'
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'History');
    const sellerTag = (viewingSellerHistory?.businessName || viewingSellerHistory?.name || 'Seller').replace(/[^a-zA-Z0-9]/g, '_');
    XLSX.writeFile(wb, `${sellerTag}_History.${format === 'csv' ? 'csv' : 'xlsx'}`);
  };

  // Auto-open seller history if URL indicates /sellers/history, /history or has sellerId query param
  useEffect(() => {
    if (sellers.length === 0) return;
    const searchParams = new URLSearchParams(window.location.search);
    const querySellerId = searchParams.get('sellerId');
    const pathname = window.location.pathname;

    if (querySellerId) {
      const foundSeller = sellers.find(s => s._id === querySellerId || s._id?.slice(-8).toUpperCase() === querySellerId.toUpperCase());
      if (foundSeller && (!viewingSellerHistory || viewingSellerHistory._id !== foundSeller._id)) {
        handleViewSellerHistory(foundSeller);
      }
    } else if ((pathname === '/sellers/history' || pathname === '/history') && !viewingSellerHistory && sellers.length > 0) {
      handleViewSellerHistory(sellers[0]);
    }
  }, [sellers]);

  const activeBranch = getActiveBranchContext(locations);

  const branchSellers = sellers.filter(s => isSellerInSelectedBranch(s, activeBranch));

  const filteredSellers = branchSellers.filter(s => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      (s.name || '').toLowerCase().includes(q) ||
      (s.businessName && s.businessName.toLowerCase().includes(q)) ||
      (s.email || '').toLowerCase().includes(q) ||
      (s.phone && String(s.phone).toLowerCase().includes(q));
    const sellerStatus = (s.status || 'pending').toLowerCase();
    const matchesStatus = statusFilter === 'all' || sellerStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const exportSellers = () => {
    const exportData = filteredSellers.map(seller => {
      const bank = getSellerBankDetails(seller);
      const branchLabels = getSellerBranchLabels(seller, locations);
      return {
        'Merchant ID': seller._id,
        Name: seller.name,
        Email: seller.email,
        'Operational Branch': branchLabels.length > 0 ? branchLabels.join(', ') : (activeBranch.isGlobal ? 'Global' : activeBranch.rawCity),
        'Business/Store Name': seller.businessName || seller.storeName || 'Undisclosed',
        'Business Address': seller.businessAddress || 'Not listed',
        Phone: seller.phone || 'No phone',
        'GST Registration': seller.gstNumber || 'N/A',
        'PAN Card No.': seller.panNumber || 'N/A',
        'Branch Name': bank.branchName || 'N/A',
        'Account Holder Name': bank.accountHolderName || 'N/A',
        'Account No': bank.accountNumber || 'N/A',
        'IFSC Code': bank.ifscCode || 'N/A',
        'Allowed Credit Terms (Days)': seller.creditDays || 0,
        'Product Visibility': seller.isProductVisible === false ? 'HIDDEN' : 'SHOW',
        'Store Logo URL': seller.storePic ? getFullUrl(seller.storePic) : 'N/A',
        'GST Document URL': seller.gstDoc ? getFullUrl(seller.gstDoc) : 'N/A',
        'PAN Document URL': seller.panDoc ? getFullUrl(seller.panDoc) : 'N/A',
        'Trade Licence URL': seller.tradeLicenseDoc ? getFullUrl(seller.tradeLicenseDoc) : 'N/A',
        'RMC/AMPC URL': seller.rmcAmpcDoc ? getFullUrl(seller.rmcAmpcDoc) : 'N/A',
        'Food Licence URL': seller.foodLicenseDoc ? getFullUrl(seller.foodLicenseDoc) : 'N/A',
        'Verification Status': seller.status || 'pending',
        'Verified Access': seller.isVerified ? 'Verified' : 'Limited Access',
        'Approval Status': seller.isApproved ? 'Approved' : 'Pending'
      };
    });
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sellers");
    XLSX.writeFile(wb, "Zudo_Sellers_Report.xlsx");
  };

  // Filter seller products based on search and filters
  const filteredSellerProducts = sellerProducts.filter(p => {
    const matchesSearch = !productSearch ||
      p.name?.toLowerCase().includes(productSearch.toLowerCase()) ||
      p._id?.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.categoryId?.name?.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.subCategoryId?.name?.toLowerCase().includes(productSearch.toLowerCase());

    const matchesCategory = !productCategoryFilter ||
      (p.categoryId?._id ? p.categoryId._id === productCategoryFilter : p.categoryId === productCategoryFilter);

    const isAvailable = (p.stock > 0) && (p.stockStatus !== 'Out of Stock');
    const matchesStatus = !productStatusFilter ||
      (productStatusFilter === 'active' ? isAvailable : !isAvailable);

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const exportSellerProducts = () => {
    if (!viewingSellerProducts) return;
    const sellerTitle = viewingSellerProducts.businessName || viewingSellerProducts.name || 'Seller';
    const exportData = filteredSellerProducts.map(p => ({
      'Product ID': p._id,
      'Product Name': p.name,
      'Category': p.categoryId?.name || 'N/A',
      'SubCategory': p.subCategoryId?.name || 'N/A',
      'Seller Name': viewingSellerProducts.businessName || viewingSellerProducts.name,
      'Seller ID': viewingSellerProducts._id,
      'Visibility': (p.isProductVisible === false || viewingSellerProducts.isProductVisible === false) ? 'HIDDEN' : 'VISIBLE',
      'Price (₹)': p.price ?? p.sellerPrice ?? 0,
      'B2B Price (₹)': p.b2bPrice ?? p.price ?? 0,
      'Available Stock': p.stock ?? 0,
      'Stock Status': (p.stock > 0 && p.stockStatus !== 'Out of Stock') ? 'Available' : 'Out of Stock',
      'GST %': p.gstPercent ?? 0,
      'GST Inclusive': p.isGstInclusive ? 'Yes' : 'No',
      'Status': (p.stock > 0 && p.stockStatus !== 'Out of Stock') ? 'Active' : 'Inactive',
      'Created At': p.createdAt ? new Date(p.createdAt).toLocaleDateString() : 'N/A'
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Seller Products");
    XLSX.writeFile(wb, `${sellerTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}_Products.xlsx`);
  };

  const stats = {
    total: branchSellers.length,
    pending: branchSellers.filter(s => s.status === 'pending').length,
    approved: branchSellers.filter(s => s.status === 'approved').length,
    rejected: branchSellers.filter(s => s.status === 'rejected').length
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>

      {/* VIEW: SELLER-WISE PRODUCTS MANAGEMENT */}
      {viewingSellerProducts ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Header & Back Button */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <button
                onClick={() => setViewingSellerProducts(null)}
                className="glass-card"
                style={{
                  padding: '10px 18px',
                  borderRadius: '14px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: 'var(--text-main)',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--card-bg)',
                  transition: '0.2s'
                }}
              >
                <ArrowLeft size={16} /> Back to Sellers
              </button>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.5px' }}>
                    {viewingSellerProducts.businessName || viewingSellerProducts.storeName || viewingSellerProducts.name}'s Products
                  </h2>
                  <span style={{
                    background: 'rgba(99, 102, 241, 0.1)',
                    color: '#6366f1',
                    border: '1px solid rgba(99, 102, 241, 0.25)',
                    padding: '4px 12px',
                    borderRadius: '20px',
                    fontSize: '12px',
                    fontWeight: 700
                  }}>
                    {filteredSellerProducts.length} {filteredSellerProducts.length === 1 ? 'Product' : 'Products'}
                  </span>

                  {viewingSellerProducts.isProductVisible === false ? (
                    <span style={{
                      background: 'rgba(239, 68, 68, 0.12)',
                      color: '#ef4444',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      padding: '4px 12px',
                      borderRadius: '20px',
                      fontSize: '11px',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <EyeOff size={12} /> PRODUCTS HIDDEN
                    </span>
                  ) : (
                    <span style={{
                      background: 'rgba(34, 197, 94, 0.12)',
                      color: '#22c55e',
                      border: '1px solid rgba(34, 197, 94, 0.3)',
                      padding: '4px 12px',
                      borderRadius: '20px',
                      fontSize: '11px',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <Eye size={12} /> PRODUCTS VISIBLE
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-dim)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span>Owner: <strong style={{ color: 'var(--text-main)' }}>{viewingSellerProducts.name}</strong></span>
                  <span>•</span>
                  <span>Email: {viewingSellerProducts.email}</span>
                  <span>•</span>
                  <span>Phone: {viewingSellerProducts.phone || 'No phone'}</span>
                  <span>•</span>
                  <span>Seller ID: <strong style={{ fontFamily: 'monospace', color: '#6366f1' }}>#{viewingSellerProducts._id.slice(-8).toUpperCase()}</strong></span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <button
                onClick={refreshSellerProducts}
                className="btn-primary"
                style={{
                  background: 'var(--glass-bg)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--glass-border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  height: '42px',
                  padding: '0 16px',
                  borderRadius: '12px',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
                title="Refresh products list"
              >
                <RefreshCw size={15} className={sellerProductsLoading ? 'animate-spin' : ''} /> Refresh
              </button>
              <button
                onClick={exportSellerProducts}
                className="btn-primary"
                style={{
                  background: 'var(--glass-bg)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--glass-border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  height: '42px',
                  padding: '0 18px',
                  borderRadius: '12px',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                <Download size={15} /> Export Products
              </button>
            </div>
          </div>

          {/* Alert banner if products are hidden */}
          {viewingSellerProducts.isProductVisible === false && (
            <div style={{
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              color: '#ef4444',
              padding: '14px 20px',
              borderRadius: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
              flexWrap: 'wrap'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <EyeOff size={20} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: '14px' }}>SELLER PRODUCTS ARE CURRENTLY HIDDEN</div>
                  <div style={{ fontSize: '12px', opacity: 0.9, marginTop: '2px' }}>
                    All products uploaded by this merchant are blocked from the customer website and mobile app. They remain fully manageable by Admins below.
                  </div>
                </div>
              </div>
              <button
                onClick={() => openMerchantEditor(viewingSellerProducts)}
                style={{
                  background: '#ef4444',
                  color: '#fff',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Configure Visibility
              </button>
            </div>
          )}

          {/* Search & Category Filter Bar */}
          <div className="glass-card" style={{ padding: '16px 20px', borderRadius: '20px', display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: '220px', position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
              <input
                type="text"
                placeholder="Search by product name, ID or category..."
                className="input-field"
                style={{ paddingLeft: '40px', height: '42px', borderRadius: '12px', width: '100%', fontSize: '13px' }}
                value={productSearch}
                onChange={e => setProductSearch(e.target.value)}
              />
            </div>

            <div style={{ minWidth: '180px', position: 'relative' }}>
              <Filter size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
              <select
                className="input-field"
                style={{ paddingLeft: '36px', height: '42px', borderRadius: '12px', fontSize: '13px', appearance: 'none', cursor: 'pointer' }}
                value={productCategoryFilter}
                onChange={e => setProductCategoryFilter(e.target.value)}
              >
                <option value="">All Categories ({categories.length})</option>
                {categories.map(c => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div style={{ minWidth: '160px', position: 'relative' }}>
              <select
                className="input-field"
                style={{ paddingLeft: '14px', height: '42px', borderRadius: '12px', fontSize: '13px', cursor: 'pointer' }}
                value={productStatusFilter}
                onChange={e => setProductStatusFilter(e.target.value)}
              >
                <option value="">All Status</option>
                <option value="active">Active / In Stock</option>
                <option value="inactive">Out of Stock</option>
              </select>
            </div>

            {(productSearch || productCategoryFilter || productStatusFilter) && (
              <button
                onClick={() => { setProductSearch(''); setProductCategoryFilter(''); setProductStatusFilter(''); }}
                style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.2)',
                  color: '#ef4444',
                  padding: '8px 14px',
                  borderRadius: '12px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <X size={14} /> Clear
              </button>
            )}
          </div>

          {/* Seller Products Table */}
          <div className="glass-card" style={{ borderRadius: '24px', overflow: 'hidden' }}>
            {sellerProductsLoading ? (
              <div style={{ padding: '80px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px' }}>
                <Loader2 className="animate-spin" size={36} color="#6366f1" />
                <span style={{ fontSize: '14px', color: 'var(--text-dim)', fontWeight: 500 }}>Loading products uploaded by {viewingSellerProducts.businessName || viewingSellerProducts.name}...</span>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--glass-border)', background: 'var(--card-bg)' }}>
                      <th style={{ padding: '18px 24px', fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Product</th>
                      <th style={{ padding: '18px 20px', fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Category</th>
                      <th style={{ padding: '18px 20px', fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Seller</th>
                      <th style={{ padding: '18px 20px', fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Pricing (B2C / B2B)</th>
                      <th style={{ padding: '18px 20px', fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Available Stock</th>
                      <th style={{ padding: '18px 20px', fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>GST Details</th>
                      <th style={{ padding: '18px 20px', fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Status</th>
                      <th style={{ padding: '18px 20px', fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Created Date</th>
                      <th style={{ padding: '18px 24px', fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSellerProducts.length === 0 ? (
                      <tr>
                        <td colSpan="9" style={{ padding: '80px 24px', textAlign: 'center', color: 'var(--text-dim)' }}>
                          <div style={{ opacity: 0.4, marginBottom: '14px' }}>
                            <Package size={48} style={{ margin: '0 auto' }} />
                          </div>
                          <p style={{ fontWeight: 600, fontSize: '16px', color: 'var(--text-main)', marginBottom: '4px' }}>
                            No products found
                          </p>
                          <p style={{ fontSize: '13px' }}>
                            {sellerProducts.length === 0
                              ? `This seller (${viewingSellerProducts.businessName || viewingSellerProducts.name}) has not uploaded any products yet.`
                              : 'No products match your search or filter criteria.'}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      filteredSellerProducts.map(p => {
                        const inStock = (p.stock > 0) && (p.stockStatus !== 'Out of Stock');
                        const stockCount = p.stock !== undefined ? p.stock : 0;
                        const displayPrice = p.price || p.sellerPrice || 0;
                        const b2bPrice = p.b2bPrice || p.sellerB2bPrice;
                        const gstRate = p.gstPercent !== undefined ? p.gstPercent : 0;
                        const isHidden = (p.isProductVisible === false || viewingSellerProducts.isProductVisible === false);

                        return (
                          <tr key={p._id} style={{ borderBottom: '1px solid var(--glass-border)', transition: '0.2s' }} className="hover-row">
                            {/* Product Image & Name */}
                            <td style={{ padding: '16px 24px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                                <img
                                  src={getFullUrl(p.imageUrl)}
                                  onError={(e) => { e.target.onerror = null; e.target.src = 'https://placehold.co/48x48?text=Product'; }}
                                  alt={p.name}
                                  style={{ width: '48px', height: '48px', borderRadius: '12px', objectFit: 'cover', background: 'var(--input-bg)', border: '1px solid var(--glass-border)' }}
                                />
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                    <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-main)', maxWidth: '240px', lineHeight: '1.3' }}>
                                      {p.name}
                                    </span>
                                    {isHidden && (
                                      <span style={{
                                        background: 'rgba(239, 68, 68, 0.15)',
                                        color: '#ef4444',
                                        border: '1px solid rgba(239, 68, 68, 0.35)',
                                        padding: '2px 7px',
                                        borderRadius: '6px',
                                        fontSize: '10px',
                                        fontWeight: 800,
                                        letterSpacing: '0.5px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '3px'
                                      }}>
                                        <EyeOff size={10} /> HIDDEN
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '11px', fontFamily: 'monospace', color: 'var(--text-dim)', marginTop: '3px' }}>
                                    ID: #{p._id.slice(-8).toUpperCase()}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Category & Subcategory */}
                            <td style={{ padding: '16px 20px' }}>
                              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                                {p.categoryId?.name || <span style={{ color: 'var(--text-dim)' }}>General</span>}
                              </div>
                              {p.subCategoryId?.name && (
                                <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                                  {p.subCategoryId.name}
                                </div>
                              )}
                            </td>

                            {/* Seller Name */}
                            <td style={{ padding: '16px 20px' }}>
                              <div style={{ fontSize: '13px', fontWeight: 600, color: '#6366f1' }}>
                                {viewingSellerProducts.businessName || viewingSellerProducts.storeName || viewingSellerProducts.name}
                              </div>
                              <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                                {viewingSellerProducts.name}
                              </div>
                            </td>

                            {/* Price / B2B Price */}
                            <td style={{ padding: '16px 20px' }}>
                              <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>
                                ₹{displayPrice.toLocaleString()}
                              </div>
                              {b2bPrice ? (
                                <div style={{
                                  fontSize: '11px',
                                  color: '#10b981',
                                  fontWeight: 700,
                                  background: 'rgba(16, 185, 129, 0.08)',
                                  padding: '2px 6px',
                                  borderRadius: '6px',
                                  display: 'inline-block',
                                  marginTop: '3px',
                                  border: '1px solid rgba(16, 185, 129, 0.2)'
                                }}>
                                  B2B: ₹{b2bPrice.toLocaleString()}
                                </div>
                              ) : (
                                <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>Standard</div>
                              )}
                            </td>

                            {/* Available Stock */}
                            <td style={{ padding: '16px 20px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '14px', fontWeight: 700, color: inStock ? 'var(--text-main)' : '#ef4444' }}>
                                  {stockCount}
                                </span>
                                <span style={{
                                  padding: '3px 8px',
                                  borderRadius: '8px',
                                  fontSize: '10px',
                                  fontWeight: 700,
                                  background: inStock ? (stockCount <= 10 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(34, 197, 94, 0.1)') : 'rgba(239, 68, 68, 0.1)',
                                  color: inStock ? (stockCount <= 10 ? '#f59e0b' : '#22c55e') : '#ef4444',
                                  border: `1px solid ${inStock ? (stockCount <= 10 ? 'rgba(245, 158, 11, 0.2)' : 'rgba(34, 197, 94, 0.2)') : 'rgba(239, 68, 68, 0.2)'}`
                                }}>
                                  {inStock ? (stockCount <= 10 ? 'Low Stock' : 'In Stock') : 'Out of Stock'}
                                </span>
                              </div>
                            </td>

                            {/* GST Details */}
                            <td style={{ padding: '16px 20px' }}>
                              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                                {gstRate}% GST
                              </div>
                              <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                                {p.isGstInclusive ? 'Inclusive' : 'Exclusive'}
                              </div>
                            </td>

                            {/* Status */}
                            <td style={{ padding: '16px 20px' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                                <span style={{
                                  padding: '5px 12px',
                                  borderRadius: '12px',
                                  fontSize: '10px',
                                  fontWeight: 800,
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.5px',
                                  background: inStock ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                                  color: inStock ? '#22c55e' : '#ef4444',
                                  border: `1px solid ${inStock ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)'}`
                                }}>
                                  {inStock ? 'Active' : 'Inactive'}
                                </span>
                                {isHidden && (
                                  <span style={{
                                    padding: '3px 8px',
                                    borderRadius: '8px',
                                    fontSize: '9px',
                                    fontWeight: 800,
                                    textTransform: 'uppercase',
                                    background: 'rgba(239, 68, 68, 0.12)',
                                    color: '#ef4444',
                                    border: '1px solid rgba(239, 68, 68, 0.25)'
                                  }}>
                                    Hidden
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Created Date */}
                            <td style={{ padding: '16px 20px', fontSize: '12px', color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                              {p.createdAt ? new Date(p.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}
                            </td>

                            {/* Actions Column */}
                            <td style={{ padding: '16px 24px', textAlign: 'right' }}>
                              <button
                                onClick={() => setSelectedProductPreview(p)}
                                style={{
                                  background: 'rgba(99, 102, 241, 0.1)',
                                  border: '1px solid rgba(99, 102, 241, 0.2)',
                                  color: '#6366f1',
                                  padding: '7px 12px',
                                  borderRadius: '9px',
                                  cursor: 'pointer',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  transition: '0.2s'
                                }}
                                title="Quick View Product Details"
                              >
                                <Eye size={12} /> View
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : viewingSellerHistory ? (
        /* VIEW: SELLER-WISE HISTORY & AUDIT */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Header & Back Button */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <button
                onClick={() => setViewingSellerHistory(null)}
                className="glass-card"
                style={{
                  padding: '10px 18px',
                  borderRadius: '14px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: 'var(--text-main)',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--card-bg)',
                  transition: '0.2s'
                }}
              >
                <ArrowLeft size={16} /> Back to Sellers
              </button>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.5px' }}>
                    {viewingSellerHistory.businessName || viewingSellerHistory.storeName || viewingSellerHistory.name}'s Business History
                  </h2>
                  <span style={{
                    background: 'rgba(16, 185, 129, 0.1)',
                    color: '#10b981',
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                    padding: '4px 12px',
                    borderRadius: '20px',
                    fontSize: '12px',
                    fontWeight: 700
                  }}>
                    {sellerHistoryCounts.all || sellerHistoryRows.length} Total Records
                  </span>
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-dim)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span>Owner: <strong style={{ color: 'var(--text-main)' }}>{viewingSellerHistory.name}</strong></span>
                  <span>•</span>
                  <span>Email: {viewingSellerHistory.email}</span>
                  <span>•</span>
                  <span>Phone: {viewingSellerHistory.phone || 'No phone'}</span>
                  <span>•</span>
                  <span>Seller ID: <strong style={{ fontFamily: 'monospace', color: '#10b981' }}>#{viewingSellerHistory._id.slice(-8).toUpperCase()}</strong></span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <button
                onClick={refreshSellerHistory}
                className="btn-primary"
                style={{
                  background: 'var(--glass-bg)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--glass-border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  height: '42px',
                  padding: '0 16px',
                  borderRadius: '12px',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
                title="Refresh history records"
              >
                <RefreshCw size={15} className={sellerHistoryLoading ? 'animate-spin' : ''} /> Refresh
              </button>
              <button
                onClick={() => exportSellerHistory('csv')}
                className="btn-primary"
                style={{
                  background: 'var(--glass-bg)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--glass-border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  height: '42px',
                  padding: '0 18px',
                  borderRadius: '12px',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                <Download size={15} /> Export CSV
              </button>
              <button
                onClick={() => exportSellerHistory('xlsx')}
                className="btn-primary"
                style={{
                  background: 'var(--glass-bg)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--glass-border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  height: '42px',
                  padding: '0 18px',
                  borderRadius: '12px',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                <Download size={15} /> Export Excel
              </button>
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="glass-card" style={{ padding: '8px 16px', borderRadius: '16px', overflowX: 'auto', display: 'flex', gap: '8px' }}>
            {[
              { id: 'all', label: 'All Orders', count: sellerHistoryCounts.all },
              { id: 'orders', label: 'Orders', count: sellerHistoryCounts.orders },
              { id: 'delivered', label: 'Delivered', count: sellerHistoryCounts.delivered },
              { id: 'pickups', label: 'Pickup', count: sellerHistoryCounts.pickups },
              { id: 'returns', label: 'Returned', count: sellerHistoryCounts.returns },
              { id: 'payments', label: 'Payments', count: sellerHistoryCounts.payments },
              { id: 'invoices', label: 'Invoices', count: sellerHistoryCounts.invoices },
              { id: 'statusUpdates', label: 'Status Updates', count: sellerHistoryCounts.statusUpdates }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setSellerHistoryCategory(tab.id);
                  setSellerHistoryPage(1);
                  fetchSellerHistory(viewingSellerHistory, { category: tab.id, page: 1 });
                }}
                style={{
                  background: sellerHistoryCategory === tab.id ? 'var(--primary)' : 'transparent',
                  color: sellerHistoryCategory === tab.id ? '#fff' : 'var(--text-dim)',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '10px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: '0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <span>{tab.label}</span>
                <span style={{
                  background: sellerHistoryCategory === tab.id ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.06)',
                  padding: '2px 7px',
                  borderRadius: '10px',
                  fontSize: '11px',
                  fontWeight: 700
                }}>
                  {tab.count ?? 0}
                </span>
              </button>
            ))}
          </div>

          {/* Search & Filter Controls */}
          <div className="glass-card" style={{ padding: '16px 20px', borderRadius: '20px', display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: '220px', position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
              <input
                type="text"
                placeholder="Search Order ID, customer, phone, or activity..."
                className="input-field"
                value={sellerHistorySearch}
                onChange={e => setSellerHistorySearch(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    fetchSellerHistory(viewingSellerHistory, { search: e.target.value, page: 1 });
                  }
                }}
                style={{ width: '100%', paddingLeft: '40px', height: '42px', borderRadius: '12px', fontSize: '13px' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input
                type="date"
                value={sellerHistoryStartDate}
                onChange={e => setSellerHistoryStartDate(e.target.value)}
                className="input-field"
                style={{ height: '42px', borderRadius: '12px', fontSize: '12px', padding: '0 10px' }}
                title="Start Date"
              />
              <span style={{ color: 'var(--text-dim)' }}>to</span>
              <input
                type="date"
                value={sellerHistoryEndDate}
                onChange={e => setSellerHistoryEndDate(e.target.value)}
                className="input-field"
                style={{ height: '42px', borderRadius: '12px', fontSize: '12px', padding: '0 10px' }}
                title="End Date"
              />
            </div>

            <select
              value={sellerHistoryStatus}
              onChange={e => {
                setSellerHistoryStatus(e.target.value);
                fetchSellerHistory(viewingSellerHistory, { status: e.target.value, page: 1 });
              }}
              className="input-field"
              style={{ height: '42px', borderRadius: '12px', fontSize: '13px', padding: '0 14px' }}
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="packed">Packed</option>
              <option value="out for delivery">Out for Delivery</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
              <option value="returned">Returned</option>
            </select>

            <button
              onClick={() => fetchSellerHistory(viewingSellerHistory, { page: 1 })}
              className="btn-primary"
              style={{ height: '42px', padding: '0 16px', borderRadius: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
            >
              <Filter size={14} /> Apply Filters
            </button>
            <button
              onClick={() => {
                setSellerHistorySearch('');
                setSellerHistoryStatus('');
                setSellerHistoryStartDate('');
                setSellerHistoryEndDate('');
                setSellerHistoryPage(1);
                fetchSellerHistory(viewingSellerHistory, { search: '', status: '', startDate: '', endDate: '', page: 1 });
              }}
              className="glass-card"
              style={{ height: '42px', padding: '0 16px', borderRadius: '12px', fontSize: '13px', border: '1px solid var(--glass-border)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer' }}
            >
              Reset
            </button>
          </div>

          {/* Quick Date Range Filters */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '-12px' }}>
            {[
              { label: 'Today', days: 0 },
              { label: 'Yesterday', days: 1 },
              { label: 'Last 7 Days', days: 7 },
              { label: 'Last 30 Days', days: 30 },
              { label: 'This Month', type: 'month' }
            ].map(q => (
              <button
                key={q.label}
                onClick={() => {
                  const now = new Date();
                  let start = '';
                  let end = now.toISOString().split('T')[0];
                  if (q.days === 0) {
                    start = end;
                  } else if (q.days === 1) {
                    const yesterday = new Date(Date.now() - 86400000);
                    start = yesterday.toISOString().split('T')[0];
                    end = start;
                  } else if (q.days) {
                    const past = new Date(Date.now() - q.days * 86400000);
                    start = past.toISOString().split('T')[0];
                  } else if (q.type === 'month') {
                    start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
                  }
                  setSellerHistoryStartDate(start);
                  setSellerHistoryEndDate(end);
                  fetchSellerHistory(viewingSellerHistory, { startDate: start, endDate: end, page: 1 });
                }}
                className="glass-card"
                style={{
                  padding: '6px 14px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--card-bg)',
                  color: 'var(--text-dim)',
                  cursor: 'pointer'
                }}
              >
                {q.label}
              </button>
            ))}
          </div>

          {/* History Records Table */}
          <div className="glass-card" style={{ borderRadius: '24px', overflow: 'hidden', border: '1px solid var(--glass-border)' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShoppingBag size={18} color="var(--primary)" />
                <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>Order History Records</h3>
              </div>
              <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>
                {sellerHistoryRows.length} {sellerHistoryRows.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: 'var(--input-bg)', borderBottom: '1px solid var(--border-color)' }}>
                    <th style={{ padding: '16px 20px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Date & Time</th>
                    <th style={{ padding: '16px 20px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Order ID</th>
                    <th style={{ padding: '16px 20px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Customer</th>
                    <th style={{ padding: '16px 20px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Activity / Items</th>
                    <th style={{ padding: '16px 20px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Total Amount</th>
                    <th style={{ padding: '16px 20px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Payment</th>
                    <th style={{ padding: '16px 20px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Order Status</th>
                    <th style={{ padding: '16px 24px', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px', textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sellerHistoryLoading ? (
                    <tr>
                      <td colSpan="8" style={{ padding: '80px 24px', textAlign: 'center', color: 'var(--text-dim)' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                          <Loader2 size={32} className="animate-spin" color="var(--primary)" />
                          <p style={{ margin: 0, fontSize: '14px' }}>Loading business history records...</p>
                        </div>
                      </td>
                    </tr>
                  ) : sellerHistoryRows.length === 0 ? (
                    <tr>
                      <td colSpan="8" style={{ padding: '80px 24px', textAlign: 'center', color: 'var(--text-dim)' }}>
                        <div style={{ opacity: 0.4, marginBottom: '14px' }}>
                          <Clock size={48} style={{ margin: '0 auto' }} />
                        </div>
                        <p style={{ fontWeight: 600, fontSize: '16px', color: 'var(--text-main)', marginBottom: '4px' }}>
                          No history records found
                        </p>
                        <p style={{ fontSize: '13px' }}>
                          No orders, status updates, or transactions match the selected filters for this seller.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    sellerHistoryRows.map(row => {
                      const isDelivered = /delivered/i.test(row.status);
                      const isCancelled = /cancel/i.test(row.status);
                      const isPacked = /packed/i.test(row.status);
                      const isOutForDelivery = /out for delivery/i.test(row.status);
                      const isReturned = /return/i.test(row.status);

                      const statusBg = isDelivered ? 'rgba(34, 197, 94, 0.12)'
                        : isCancelled ? 'rgba(239, 68, 68, 0.12)'
                          : isOutForDelivery ? 'rgba(59, 130, 246, 0.12)'
                            : isPacked ? 'rgba(6, 182, 212, 0.12)'
                              : isReturned ? 'rgba(168, 85, 247, 0.12)'
                                : 'rgba(245, 158, 11, 0.12)';

                      const statusColor = isDelivered ? '#22c55e'
                        : isCancelled ? '#ef4444'
                          : isOutForDelivery ? '#3b82f6'
                            : isPacked ? '#06b6d4'
                              : isReturned ? '#a855f7'
                                : '#f59e0b';

                      return (
                        <tr key={row.id} style={{ borderBottom: '1px solid var(--border-color)', transition: '0.2s' }}>
                          {/* Date & Time */}
                          <td style={{ padding: '16px 20px', fontSize: '13px', color: 'var(--text-main)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Clock size={13} color="var(--text-dim)" />
                              <span>{row.occurredAt ? new Date(row.occurredAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</span>
                            </div>
                          </td>

                          {/* Order ID */}
                          <td style={{ padding: '16px 20px' }}>
                            <div style={{ fontWeight: 700, fontSize: '13px', color: 'var(--primary)', fontFamily: 'monospace' }}>
                              {row.referenceId || (row.orderId ? `#${String(row.orderId).slice(-6)}` : '—')}
                            </div>
                            {row.updateCount > 1 && (
                              <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{row.updateCount} updates</div>
                            )}
                          </td>

                          {/* Customer */}
                          <td style={{ padding: '16px 20px' }}>
                            <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-main)' }}>
                              {row.customer?.name || '—'}
                            </div>
                            {row.customer?.phone && (
                              <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{row.customer.phone}</div>
                            )}
                          </td>

                          {/* Activity / Items */}
                          <td style={{ padding: '16px 20px', fontSize: '13px', color: 'var(--text-main)', maxWidth: '280px' }}>
                            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.activity}>
                              {row.activity || 'Order activity recorded'}
                            </div>
                          </td>

                          {/* Total Amount */}
                          <td style={{ padding: '16px 20px', fontWeight: 700, fontSize: '14px', color: 'var(--text-main)' }}>
                            {row.amount !== undefined && row.amount !== null
                              ? `₹${Number(row.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                              : '—'}
                          </td>

                          {/* Payment */}
                          <td style={{ padding: '16px 20px' }}>
                            <div style={{ fontSize: '12px', fontWeight: 600, color: /paid/i.test(row.details?.paymentStatus || '') ? '#22c55e' : '#f59e0b' }}>
                              {row.details?.paymentMethod || '—'}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                              {row.details?.paymentStatus || 'Pending'}
                            </div>
                          </td>

                          {/* Order Status */}
                          <td style={{ padding: '16px 20px' }}>
                            <span style={{
                              padding: '5px 12px',
                              borderRadius: '12px',
                              fontSize: '11px',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              letterSpacing: '0.4px',
                              background: statusBg,
                              color: statusColor,
                              display: 'inline-block'
                            }}>
                              {row.status || 'Pending'}
                            </span>
                          </td>

                          {/* Action */}
                          <td style={{ padding: '16px 24px', textAlign: 'right' }}>
                            <button
                              onClick={() => handleViewHistoryDetails(row)}
                              style={{
                                background: 'rgba(99, 102, 241, 0.1)',
                                border: '1px solid rgba(99, 102, 241, 0.25)',
                                color: '#6366f1',
                                padding: '7px 12px',
                                borderRadius: '9px',
                                cursor: 'pointer',
                                fontSize: '11px',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                transition: '0.2s'
                              }}
                              title="View full order activity timeline"
                            >
                              <Eye size={12} /> View Details
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination footer */}
            <div style={{ padding: '16px 24px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>
                Page {sellerHistoryPage} of {Math.max(1, sellerHistoryTotalPages)}
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  disabled={sellerHistoryPage <= 1 || sellerHistoryLoading}
                  onClick={() => {
                    const newPage = sellerHistoryPage - 1;
                    setSellerHistoryPage(newPage);
                    fetchSellerHistory(viewingSellerHistory, { page: newPage });
                  }}
                  className="glass-card"
                  style={{
                    padding: '8px 16px',
                    borderRadius: '10px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: sellerHistoryPage <= 1 ? 'not-allowed' : 'pointer',
                    opacity: sellerHistoryPage <= 1 ? 0.5 : 1,
                    border: '1px solid var(--glass-border)',
                    background: 'var(--card-bg)',
                    color: 'var(--text-main)'
                  }}
                >
                  Previous
                </button>
                <button
                  disabled={sellerHistoryPage >= sellerHistoryTotalPages || sellerHistoryLoading}
                  onClick={() => {
                    const newPage = sellerHistoryPage + 1;
                    setSellerHistoryPage(newPage);
                    fetchSellerHistory(viewingSellerHistory, { page: newPage });
                  }}
                  className="glass-card"
                  style={{
                    padding: '8px 16px',
                    borderRadius: '10px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: sellerHistoryPage >= sellerHistoryTotalPages ? 'not-allowed' : 'pointer',
                    opacity: sellerHistoryPage >= sellerHistoryTotalPages ? 0.5 : 1,
                    border: '1px solid var(--glass-border)',
                    background: 'var(--card-bg)',
                    color: 'var(--text-main)'
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          </div>

          {/* ORDER HISTORY DETAILS MODAL */}
          {selectedHistoryOrder && (
            <div style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0, 0, 0, 0.7)',
              backdropFilter: 'blur(8px)',
              zIndex: 1000,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px'
            }}>
              <div className="glass-card" style={{
                width: '100%',
                maxWidth: '820px',
                maxHeight: '90vh',
                overflowY: 'auto',
                borderRadius: '24px',
                padding: '28px',
                background: 'var(--card-bg)',
                border: '1px solid var(--glass-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '24px',
                boxShadow: '0 25px 60px rgba(0,0,0,0.4)'
              }}>
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <h2 style={{ fontSize: '22px', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                        Order {selectedHistoryOrder.referenceId || (selectedHistoryOrder.orderId ? `#${String(selectedHistoryOrder.orderId).slice(-6)}` : '')}
                      </h2>
                      <span style={{
                        padding: '4px 12px',
                        borderRadius: '12px',
                        fontSize: '11px',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        background: 'rgba(6, 182, 212, 0.12)',
                        color: '#06b6d4'
                      }}>
                        {selectedHistoryOrder.status || 'Pending'}
                      </span>
                      <span style={{
                        padding: '4px 12px',
                        borderRadius: '12px',
                        fontSize: '11px',
                        fontWeight: 800,
                        background: 'rgba(245, 158, 11, 0.12)',
                        color: '#f59e0b'
                      }}>
                        {selectedHistoryOrder.details?.paymentStatus || 'Payment Pending'}
                      </span>
                    </div>
                    <div style={{ fontSize: '13px', color: 'var(--text-dim)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Calendar size={13} />
                      <span>Placed on {selectedHistoryOrder.occurredAt ? new Date(selectedHistoryOrder.occurredAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => { setSelectedHistoryOrder(null); setHistoryOrderDetails(null); }}
                    style={{
                      background: 'rgba(0,0,0,0.06)',
                      border: 'none',
                      color: 'var(--text-dim)',
                      cursor: 'pointer',
                      padding: '8px',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <X size={18} />
                  </button>
                </div>

                {historyDetailsLoading ? (
                  <div style={{ padding: '60px 0', textAlign: 'center' }}>
                    <Loader2 size={32} className="animate-spin" color="var(--primary)" style={{ margin: '0 auto 12px' }} />
                    <p style={{ color: 'var(--text-dim)', fontSize: '14px', margin: 0 }}>Loading order details and timeline...</p>
                  </div>
                ) : (
                  <>
                    {/* Summary 4-Grid Cards */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                      {/* Total Amount */}
                      <div className="glass-card" style={{ padding: '16px', borderRadius: '16px', border: '1px solid var(--border-color)', background: 'var(--input-bg)' }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <DollarSign size={13} color="var(--primary)" /> Total Order Amount
                        </div>
                        <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)' }}>
                          ₹{Number(selectedHistoryOrder.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px' }}>
                          {(historyOrderDetails?.details?.items || selectedHistoryOrder.details?.items || []).length} items from this store
                        </div>
                      </div>

                      {/* Payment Info */}
                      <div className="glass-card" style={{ padding: '16px', borderRadius: '16px', border: '1px solid var(--border-color)', background: 'var(--input-bg)' }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <CreditCard size={13} color="#f59e0b" /> Payment Info
                        </div>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>
                          {historyOrderDetails?.details?.paymentMethod || selectedHistoryOrder.details?.paymentMethod || 'Cash on Delivery'}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px' }}>
                          Status: {historyOrderDetails?.details?.paymentStatus || selectedHistoryOrder.details?.paymentStatus || 'Pending'}
                        </div>
                      </div>

                      {/* Customer */}
                      <div className="glass-card" style={{ padding: '16px', borderRadius: '16px', border: '1px solid var(--border-color)', background: 'var(--input-bg)' }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <User size={13} color="#10b981" /> Customer
                        </div>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>
                          {selectedHistoryOrder.customer?.name || 'Customer'}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px' }}>
                          {selectedHistoryOrder.customer?.phone || '—'}
                        </div>
                      </div>

                      {/* Pickup / Dispatch */}
                      <div className="glass-card" style={{ padding: '16px', borderRadius: '16px', border: '1px solid var(--border-color)', background: 'var(--input-bg)' }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Truck size={13} color="#3b82f6" /> Pickup / Dispatch
                        </div>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)' }}>
                          {selectedHistoryOrder.status || 'Packed'}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px' }}>
                          {selectedHistoryOrder.details?.pickupCode ? `OTP / Code: ${selectedHistoryOrder.details.pickupCode}` : 'Standard Pickup'}
                        </div>
                      </div>
                    </div>

                    {/* Products Ordered from this Store */}
                    {Array.isArray(historyOrderDetails?.details?.items || selectedHistoryOrder.details?.items) && (historyOrderDetails?.details?.items || selectedHistoryOrder.details?.items).length > 0 && (
                      <div className="glass-card" style={{ padding: '18px 20px', borderRadius: '18px', border: '1px solid var(--border-color)' }}>
                        <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Package size={16} color="var(--primary)" /> Products Ordered from Your Store
                        </div>
                        <div style={{ overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                            <thead>
                              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                                <th style={{ padding: '10px 12px', fontSize: '11px', color: 'var(--text-dim)', textTransform: 'uppercase' }}>Product</th>
                                <th style={{ padding: '10px 12px', fontSize: '11px', color: 'var(--text-dim)', textTransform: 'uppercase', textAlign: 'center' }}>Qty</th>
                                <th style={{ padding: '10px 12px', fontSize: '11px', color: 'var(--text-dim)', textTransform: 'uppercase', textAlign: 'right' }}>Unit Price</th>
                                <th style={{ padding: '10px 12px', fontSize: '11px', color: 'var(--text-dim)', textTransform: 'uppercase', textAlign: 'right' }}>Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(historyOrderDetails?.details?.items || selectedHistoryOrder.details?.items).map((item, idx) => (
                                <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                  <td style={{ padding: '12px', fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                                    {item.name || item.productName || 'Product item'}
                                  </td>
                                  <td style={{ padding: '12px', fontSize: '13px', textAlign: 'center', color: 'var(--text-main)' }}>
                                    {item.quantity || 1}
                                  </td>
                                  <td style={{ padding: '12px', fontSize: '13px', textAlign: 'right', color: 'var(--text-main)' }}>
                                    ₹{Number(item.price || item.unitPrice || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </td>
                                  <td style={{ padding: '12px', fontSize: '13px', fontWeight: 700, textAlign: 'right', color: 'var(--text-main)' }}>
                                    ₹{Number(item.total || (item.price * (item.quantity || 1)) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Timeline & Updates */}
                    <div className="glass-card" style={{ padding: '20px', borderRadius: '18px', border: '1px solid var(--border-color)' }}>
                      <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Clock size={16} color="var(--primary)" /> Complete Order Activity Timeline & Updates
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', position: 'relative', paddingLeft: '24px' }}>
                        <div style={{ position: 'absolute', left: '7px', top: '8px', bottom: '8px', width: '2px', background: 'var(--border-color)' }} />
                        {((historyOrderDetails?.activities && historyOrderDetails.activities.length > 0)
                          ? historyOrderDetails.activities
                          : [selectedHistoryOrder]
                        ).map((act, aIdx) => (
                          <div key={aIdx} style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                            <div style={{
                              position: 'absolute',
                              left: '-24px',
                              top: '4px',
                              width: '14px',
                              height: '14px',
                              borderRadius: '50%',
                              background: aIdx === 0 ? 'var(--primary)' : 'var(--border-color)',
                              border: '2px solid var(--card-bg)'
                            }} />
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-main)' }}>
                                  {act.activity || 'Status updated'}
                                </span>
                                {act.status && (
                                  <span style={{
                                    padding: '2px 8px',
                                    borderRadius: '8px',
                                    fontSize: '10px',
                                    fontWeight: 800,
                                    textTransform: 'uppercase',
                                    background: 'rgba(99, 102, 241, 0.1)',
                                    color: '#6366f1'
                                  }}>
                                    {act.status}
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>
                                {act.details?.note || act.activity || 'Activity logged'}
                              </div>
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                              {act.occurredAt ? new Date(act.occurredAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* VIEW: MAIN SELLERS LIST */
        <>
          {/* Header Section */}
          <div className="flex-responsive" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '8px' }}>
                <h2 style={{ fontSize: '28px', fontWeight: 800, margin: 0 }}>Sellers Portfolio</h2>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 12px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: 700,
                  background: activeBranch.isGlobal ? 'rgba(99, 102, 241, 0.12)' : 'rgba(34, 197, 94, 0.12)',
                  color: activeBranch.isGlobal ? '#6366f1' : '#22c55e',
                  border: activeBranch.isGlobal ? '1px solid rgba(99, 102, 241, 0.25)' : '1px solid rgba(34, 197, 94, 0.25)',
                  textTransform: 'capitalize'
                }}>
                  <MapPin size={13} />
                  {activeBranch.isGlobal ? 'All Branches (Global)' : `${activeBranch.rawCity} Sellers`}
                </span>
              </div>
              <p style={{ color: 'var(--text-dim)', fontSize: '14px' }}>
                {activeBranch.isGlobal
                  ? "Validate and manage your platform's merchant network across all branches"
                  : `Showing sellers assigned to ${activeBranch.rawCity}`}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                onClick={exportSellers}
                className="btn-primary"
                style={{
                  background: 'var(--glass-bg)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--glass-border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  height: '48px',
                  padding: '0 24px',
                  borderRadius: '16px'
                }}
              >
                <Download size={18} /> Export
              </button>
              <button
                className="btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '10px', height: '48px', padding: '0 24px', borderRadius: '16px' }}
                onClick={() => setShowCreate(!showCreate)}
              >
                {showCreate ? <X size={20} /> : <UserPlus size={20} />}
                <span>{showCreate ? 'Close Form' : 'Onboard New Seller'}</span>
              </button>
            </div>
          </div>

          {/* Stats Section */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
            {[
              { label: 'Total Merchants', value: stats.total, icon: Users, color: '#6366f1' },
              { label: 'Pending Approval', value: stats.pending, icon: Clock, color: '#f59e0b' },
              { label: 'Verified Partners', value: stats.approved, icon: CheckCircle2, color: '#22c55e' },
              { label: 'Declined', value: stats.rejected, icon: Ban, color: '#ef4444' },
            ].map((stat, i) => (
              <div key={i} className="glass-card" style={{ padding: '24px', borderRadius: '24px', display: 'flex', alignItems: 'center', gap: '20px' }}>
                <div style={{ padding: '12px', background: `${stat.color}15`, color: stat.color, borderRadius: '14px' }}>
                  <stat.icon size={24} />
                </div>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{stat.label}</div>
                  <div style={{ fontSize: '24px', fontWeight: 800, marginTop: '4px' }}>{stat.value}</div>
                </div>
              </div>
            ))}
          </div>

          {status.message && (
            <div style={{
              background: status.type === 'success' ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
              border: `1px solid ${status.type === 'success' ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)'}`,
              color: status.type === 'success' ? '#22c55e' : '#ef4444',
              padding: '16px 24px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '12px',
              animation: 'slideDown 0.3s ease-out'
            }}>
              {status.type === 'success' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
              <span style={{ fontSize: '14px', fontWeight: 500 }}>{status.message}</span>
            </div>
          )}

          {showCreate && (
            <div className="glass-card" style={{ padding: '32px', borderRadius: '28px', border: '1px solid rgba(99, 102, 241, 0.2)' }}>
              <form onSubmit={handleCreate}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
                  <div style={{ width: '8px', height: '24px', background: '#6366f1', borderRadius: '4px' }} />
                  <h3 style={{ fontSize: '20px', fontWeight: 800 }}>Merchant Registration</h3>
                </div>
                <div className="grid-responsive" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '20px', marginBottom: '20px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Full Name</label>
                    <input type="text" placeholder="John Doe" className="input-field" required value={createData.name} onChange={e => setCreateData({ ...createData, name: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Email Address</label>
                    <input type="email" placeholder="john@example.com" className="input-field" required value={createData.email} onChange={e => setCreateData({ ...createData, email: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Secure Password</label>
                    <div style={{ position: 'relative' }}>
                      <input type={showCreatePassword ? "text" : "password"} placeholder="••••••••" className="input-field" style={{ width: '100%', paddingRight: '40px' }} required value={createData.password} onChange={e => setCreateData({ ...createData, password: e.target.value })} />
                      <button type="button" onClick={() => setShowCreatePassword(!showCreatePassword)} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {showCreatePassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                </div>
                <div className="grid-responsive" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '20px', marginBottom: '24px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Company Name</label>
                    <input type="text" placeholder="e.g. Acme Corp" className="input-field" value={createData.businessName} onChange={e => setCreateData({ ...createData, businessName: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Allowed Credit Days</label>
                    <input type="number" placeholder="e.g. 7" className="input-field" value={createData.creditDays} onChange={e => setCreateData({ ...createData, creditDays: Number(e.target.value) || 0 })} min="0" />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Business Type (Optional)</label>
                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center', height: '48px', background: 'var(--input-bg)', padding: '0 16px', borderRadius: '16px', border: '1px solid var(--glass-border)' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', color: 'var(--text-main)', fontWeight: 600 }}>
                        <input type="checkbox" checked={createData.b2b} onChange={e => setCreateData({ ...createData, b2b: e.target.checked })} style={{ width: '16px', height: '16px', accentColor: '#6366f1' }} /> B2B
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', color: 'var(--text-main)', fontWeight: 600 }}>
                        <input type="checkbox" checked={createData.b2c} onChange={e => setCreateData({ ...createData, b2c: e.target.checked })} style={{ width: '16px', height: '16px', accentColor: '#6366f1' }} /> B2C
                      </label>
                    </div>
                  </div>
                </div>
                <SellerShowingLocationField
                  locations={locations}
                  selectedIds={createData.selectedLocationIds}
                  isOpen={showCreateLocationDropdown}
                  onToggleDropdown={() => setShowCreateLocationDropdown((prev) => !prev)}
                  onToggleLocation={toggleCreateLocation}
                  onToggleAll={toggleAllCreateLocations}
                  marginBottom="24px"
                />

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn-primary" style={{ padding: '0 32px' }} disabled={loading}>
                    {loading ? <Loader2 className="animate-spin" /> : 'Create Account'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Search & Filter Bar */}
          <div className="flex-responsive" style={{ display: 'flex', gap: '16px' }}>
            <div style={{ flex: 1, position: 'relative' }}>
              <Search size={18} style={{ position: 'absolute', left: '16px', top: '15px', color: 'var(--text-dim)' }} />
              <input
                type="text"
                placeholder="Search by name, business or email..."
                className="input-field"
                style={{ paddingLeft: '48px', height: '48px', borderRadius: '16px' }}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div className="glass-card" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0 14px', height: '48px', borderRadius: '16px' }}>
                <Filter size={16} style={{ color: 'var(--text-dim)', flexShrink: 0 }} />
                <select
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                  aria-label="Filter sellers by status"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-main)',
                    fontWeight: 600,
                    fontSize: '14px',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="all" style={{ background: 'var(--card-bg)', color: 'var(--text-main)' }}>All Statuses</option>
                  <option value="approved" style={{ background: 'var(--card-bg)', color: 'var(--text-main)' }}>Approved</option>
                  <option value="pending" style={{ background: 'var(--card-bg)', color: 'var(--text-main)' }}>Pending</option>
                  <option value="rejected" style={{ background: 'var(--card-bg)', color: 'var(--text-main)' }}>Rejected</option>
                </select>
              </div>
              {(statusFilter !== 'all' || searchQuery) && (
                <button
                  type="button"
                  onClick={() => { setStatusFilter('all'); setSearchQuery(''); }}
                  className="glass-card"
                  style={{ padding: '0 14px', height: '48px', borderRadius: '16px', color: 'var(--text-dim)', fontWeight: 600, fontSize: '13px', cursor: 'pointer', border: '1px solid var(--glass-border)' }}
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Main Table Section */}
          <div className="glass-card" style={{ borderRadius: '28px', overflow: 'hidden' }}>
            {fetchLoading ? (
              <div style={{ padding: '100px', display: 'flex', justifyContent: 'center' }}>
                <Loader2 className="animate-spin" size={40} color="#6366f1" />
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--glass-border)', background: 'var(--card-bg)' }}>
                      <th style={{ padding: '24px', fontSize: '13px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '1px' }}>Merchant</th>
                      <th style={{ padding: '24px', fontSize: '13px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '1px' }}>Business Assets</th>
                      <th style={{ padding: '24px', fontSize: '13px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '1px' }}>Verification</th>
                      <th style={{ padding: '24px', fontSize: '13px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '1px', textAlign: 'right', minWidth: '460px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSellers.length === 0 ? (
                      <tr>
                        <td colSpan="4" style={{ padding: '100px', textAlign: 'center', color: 'var(--text-dim)' }}>
                          <div style={{ opacity: 0.5, marginBottom: '16px' }}><Users size={48} style={{ margin: '0 auto' }} /></div>
                          <p style={{ fontWeight: 500 }}>
                            {activeBranch.isGlobal
                              ? 'No merchants found matching your criteria.'
                              : `No sellers found for ${activeBranch.rawCity}.`}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      filteredSellers.map((seller) => {
                        const branchLabels = getSellerBranchLabels(seller, locations);
                        return (
                        <tr key={seller._id} style={{ borderBottom: '1px solid var(--glass-border)', transition: '0.2s' }} className="hover-row">
                          <td style={{ padding: '20px 24px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                              <div style={{
                                width: '44px', height: '44px', borderRadius: '14px',
                                background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                                color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontWeight: 700, fontSize: '18px', boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)'
                              }}>
                                {seller.name[0]}
                              </div>
                              <div>
                                <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  {seller.name}
                                  {seller.isVerified && <CheckCircle2 size={16} color="#22c55e" />}
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <Mail size={12} />
                                  <span>{seller.email}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '20px 24px' }}>
                            <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <Building2 size={16} color="var(--primary)" />
                              {seller.businessName || seller.storeName || <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>Undisclosed</span>}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span>{seller.phone || 'No phone'}</span>
                              <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: 'var(--glass-border)' }} />
                              <span style={{ color: '#6366f1', fontWeight: 700, background: 'rgba(99, 102, 241, 0.08)', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', border: '1px solid rgba(99, 102, 241, 0.15)' }}>{seller.creditDays || 0} Credit Days</span>

                              {/* Product Visibility Badge */}
                              {seller.isProductVisible === false && (
                                <>
                                  <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: 'var(--glass-border)' }} />
                                  <span style={{
                                    color: '#ef4444',
                                    fontWeight: 800,
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    fontSize: '11px',
                                    border: '1px solid rgba(239, 68, 68, 0.25)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}>
                                    <EyeOff size={11} /> HIDDEN
                                  </span>
                                </>
                              )}

                              {(seller.b2b || seller.b2c) && (
                                <>
                                  <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: 'var(--glass-border)' }} />
                                  <span style={{ color: '#10b981', fontWeight: 700, background: 'rgba(16, 185, 129, 0.08)', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', border: '1px solid rgba(16, 185, 129, 0.15)' }}>
                                    {seller.b2b && seller.b2c ? 'B2B & B2C' : seller.b2b ? 'B2B' : 'B2C'}
                                  </span>
                                </>
                              )}

                              {branchLabels.length > 0 && (
                                <>
                                  <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: 'var(--glass-border)' }} />
                                  <span style={{
                                    color: '#0ea5e9',
                                    fontWeight: 700,
                                    background: 'rgba(14, 165, 233, 0.1)',
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    fontSize: '11px',
                                    border: '1px solid rgba(14, 165, 233, 0.25)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}>
                                    <MapPin size={10} /> {branchLabels.join(', ')}
                                  </span>
                                </>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '20px 24px' }}>
                            <span style={{
                              padding: '6px 14px',
                              borderRadius: '12px',
                              fontSize: '10px',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              letterSpacing: '0.5px',
                              background:
                                seller.status === 'approved' ? 'rgba(34, 197, 94, 0.1)' :
                                  seller.status === 'rejected' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                              color:
                                seller.status === 'approved' ? '#22c55e' :
                                  seller.status === 'rejected' ? '#ef4444' : '#f59e0b'
                            }}>
                              {seller.status || 'pending'}
                            </span>
                          </td>

                          <td style={{ padding: '20px 24px', textAlign: 'right', minWidth: '460px' }}>
                            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'nowrap' }}>
                              {/* Eye Icon - View Seller Products */}
                              <button
                                onClick={() => handleViewSellerProducts(seller)}
                                style={{
                                  background: 'rgba(99, 102, 241, 0.1)',
                                  border: '1px solid rgba(99, 102, 241, 0.25)',
                                  color: '#6366f1',
                                  padding: '8px 12px',
                                  borderRadius: '10px',
                                  cursor: 'pointer',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  transition: '0.2s',
                                  whiteSpace: 'nowrap'
                                }}
                                title={`View products uploaded by ${seller.businessName || seller.name}`}
                              >
                                <Eye size={13} /> View Products
                              </button>

                              {/* History Icon - View Seller History */}
                              <button
                                onClick={() => handleViewSellerHistory(seller)}
                                style={{
                                  background: 'rgba(16, 185, 129, 0.12)',
                                  border: '1px solid rgba(16, 185, 129, 0.3)',
                                  color: '#10b981',
                                  padding: '8px 13px',
                                  borderRadius: '10px',
                                  cursor: 'pointer',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  transition: '0.2s',
                                  whiteSpace: 'nowrap'
                                }}
                                title={`View business history for ${seller.businessName || seller.name}`}
                              >
                                <History size={13} /> View History
                              </button>

                              <button
                                onClick={() => { setSelectedSeller(seller); setShowDetails(true); }}
                                style={{
                                  background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.2)', color: 'var(--text-main)',
                                  padding: '8px 14px', borderRadius: '10px', cursor: 'pointer',
                                  fontSize: '11px', fontWeight: 700, display: 'inline-flex',
                                  alignItems: 'center', gap: '6px', transition: '0.2s'
                                }}
                                title="Audit Merchant Documents"
                              >
                                <ExternalLink size={12} /> Audit Docs
                              </button>
                              <button
                                onClick={() => openMerchantEditor(seller)}
                                style={{
                                  background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.2)', color: '#f59e0b',
                                  padding: '8px 12px', borderRadius: '10px', cursor: 'pointer',
                                  fontSize: '11px', fontWeight: 700, display: 'inline-flex',
                                  alignItems: 'center', gap: '6px', transition: '0.2s'
                                }}
                                title="Edit Merchant Profile"
                              >
                                <Edit2 size={12} /> Edit
                              </button>
                              <button
                                onClick={() => handleDeleteSeller(seller)}
                                style={{
                                  background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', color: '#ef4444',
                                  padding: '8px', borderRadius: '10px', cursor: 'pointer',
                                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', transition: '0.2s'
                                }}
                                title="Delete Merchant Account"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* QUICK PRODUCT PREVIEW MODAL */}
      {selectedProductPreview && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0, 0, 0, 0.6)', backdropFilter: 'blur(16px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '640px', borderRadius: '24px', overflow: 'hidden', border: '1px solid var(--glass-border)', background: 'var(--card-bg)', boxShadow: '0 20px 40px rgba(0, 0, 0, 0.4)' }}>
            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)' }}>Product Specification</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)' }}>ID: #{selectedProductPreview._id}</p>
              </div>
              <button
                onClick={() => setSelectedProductPreview(null)}
                style={{ background: 'rgba(0,0,0,0.06)', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '8px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: '24px', maxHeight: '75vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', gap: '18px', alignItems: 'center' }}>
                <img
                  src={getFullUrl(selectedProductPreview.imageUrl)}
                  onError={(e) => { e.target.onerror = null; e.target.src = 'https://placehold.co/100x100?text=Product'; }}
                  alt={selectedProductPreview.name}
                  style={{ width: '90px', height: '90px', borderRadius: '16px', objectFit: 'cover', border: '1px solid var(--glass-border)', background: 'var(--input-bg)' }}
                />
                <div>
                  <h4 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)', marginBottom: '4px' }}>
                    {selectedProductPreview.name}
                  </h4>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginTop: '6px' }}>
                    <span style={{ fontSize: '11px', background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', padding: '3px 8px', borderRadius: '6px', fontWeight: 700 }}>
                      Category: {selectedProductPreview.categoryId?.name || 'General'}
                    </span>
                    {selectedProductPreview.subCategoryId?.name && (
                      <span style={{ fontSize: '11px', background: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-dim)', padding: '3px 8px', borderRadius: '6px', fontWeight: 600 }}>
                        {selectedProductPreview.subCategoryId.name}
                      </span>
                    )}
                    <span style={{
                      fontSize: '11px',
                      background: selectedProductPreview.stock > 0 ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                      color: selectedProductPreview.stock > 0 ? '#22c55e' : '#ef4444',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      fontWeight: 700
                    }}>
                      {selectedProductPreview.stock > 0 ? `In Stock (${selectedProductPreview.stock})` : 'Out of Stock'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Pricing Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '12px' }}>
                <div style={{ padding: '14px', background: 'var(--input-bg)', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, color: 'var(--text-dim)' }}>Selling Price</span>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                    ₹{(selectedProductPreview.price || 0).toLocaleString()}
                  </div>
                </div>
                <div style={{ padding: '14px', background: 'var(--input-bg)', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, color: 'var(--text-dim)' }}>B2B Wholesale</span>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: '#10b981', marginTop: '4px' }}>
                    ₹{(selectedProductPreview.b2bPrice || selectedProductPreview.price || 0).toLocaleString()}
                  </div>
                </div>
                <div style={{ padding: '14px', background: 'var(--input-bg)', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, color: 'var(--text-dim)' }}>Seller Base Price</span>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--primary)', marginTop: '4px' }}>
                    ₹{(selectedProductPreview.sellerPrice || selectedProductPreview.price || 0).toLocaleString()}
                  </div>
                </div>
                <div style={{ padding: '14px', background: 'var(--input-bg)', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, color: 'var(--text-dim)' }}>GST Applicable</span>
                  <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                    {selectedProductPreview.gstPercent || 0}%
                  </div>
                </div>
              </div>

              {/* Additional Details */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div style={{ padding: '12px 16px', background: 'var(--input-bg)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, color: 'var(--text-dim)' }}>Seller / Store</span>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', marginTop: '2px' }}>
                    {viewingSellerProducts.businessName || viewingSellerProducts.name}
                  </div>
                </div>
                <div style={{ padding: '12px 16px', background: 'var(--input-bg)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 700, color: 'var(--text-dim)' }}>Unit & MOQ</span>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)', marginTop: '2px' }}>
                    Unit: {selectedProductPreview.unit || 'Standard'} • MOQ: {selectedProductPreview.moq || 1}
                  </div>
                </div>
              </div>

              {/* B2B / Packaging Sizes (if available) */}
              {selectedProductPreview.b2b && selectedProductPreview.b2b.length > 0 && (
                <div>
                  <h5 style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '8px' }}>
                    B2B Packaging Options
                  </h5>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {selectedProductPreview.b2b.map((item, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--input-bg)', borderRadius: '10px', border: '1px solid var(--glass-border)', fontSize: '13px' }}>
                        <span style={{ fontWeight: 600 }}>{item.packetSize || `Pack #${idx + 1}`}</span>
                        <span>
                          <strong style={{ color: 'var(--text-main)' }}>₹{item.price}</strong>
                          {item.mrp ? <span style={{ textDecoration: 'line-through', color: 'var(--text-dim)', marginLeft: '8px', fontSize: '11px' }}>₹{item.mrp}</span> : null}
                          <span style={{ marginLeft: '12px', color: item.stock > 0 ? '#22c55e' : '#ef4444', fontWeight: 600 }}>
                            Stock: {item.stock || 0}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Description */}
              {selectedProductPreview.description && (
                <div>
                  <h5 style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Description
                  </h5>
                  <div style={{ fontSize: '13px', color: 'var(--text-dim)', background: 'var(--input-bg)', padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--glass-border)', lineHeight: '1.5' }}>
                    {selectedProductPreview.description}
                  </div>
                </div>
              )}
            </div>

            <div style={{ padding: '16px 24px', borderTop: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'flex-end', background: 'rgba(255,255,255,0.01)' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setSelectedProductPreview(null)}
                style={{ padding: '0 24px', height: '40px', fontSize: '13px' }}
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Seller Audit & Verification Modal */}
      {showDetails && selectedSeller && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0, 0, 0, 0.5)', backdropFilter: 'blur(16px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '700px', borderRadius: '24px', overflow: 'hidden', border: '1px solid var(--glass-border)', background: 'var(--card-bg)', boxShadow: '0 20px 40px rgba(0, 0, 0, 0.3)' }}>
            <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-main)' }}>Account Audit</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Review credentials for {selectedSeller.name}</p>
              </div>
              <button onClick={() => setShowDetails(false)} style={{ background: 'rgba(0,0,0,0.05)', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', padding: '6px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: '75vh', overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div style={{ gridColumn: '1/-1', padding: '12px 16px', background: 'var(--input-bg)', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'block', fontSize: '9px', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', marginBottom: '4px', letterSpacing: '0.5px' }}>Business Identity</label>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>{selectedSeller.businessName || 'Name not provided'}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px', lineHeight: '1.4' }}>{selectedSeller.businessAddress || 'Address not listed'}</div>
                </div>

                <div style={{ padding: '10px 14px', background: 'var(--input-bg)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'block', fontSize: '9px', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '2px' }}>GST Registration</label>
                  <div style={{ fontSize: '13px', fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-main)' }}>{selectedSeller.gstNumber || 'N/A'}</div>
                </div>
                <div style={{ padding: '10px 14px', background: 'var(--input-bg)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'block', fontSize: '9px', fontWeight: 800, color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '2px' }}>PAN Card No.</label>
                  <div style={{ fontSize: '13px', fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-main)' }}>{selectedSeller.panNumber || 'N/A'}</div>
                </div>
                {(() => {
                  const bank = getSellerBankDetails(selectedSeller);
                  return (
                    <div style={{ gridColumn: '1/-1', padding: '12px 16px', background: 'var(--input-bg)', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
                      <label style={{ display: 'block', fontSize: '9px', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '0.5px' }}>Bank Account Details</label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div>
                          <div style={{ fontSize: '9px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Branch Name</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)' }}>{bank.branchName || 'N/A'}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: '9px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Account Holder Name</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)' }}>{bank.accountHolderName || 'N/A'}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: '9px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Account No</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-main)' }}>{bank.accountNumber || 'N/A'}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: '9px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>IFSC Code</div>
                          <div style={{ fontSize: '13px', fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-main)' }}>{bank.ifscCode || 'N/A'}</div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div style={{ gridColumn: '1/-1', padding: '12px 16px', background: 'var(--input-bg)', borderRadius: '14px', border: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '9px', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Payment Terms</label>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-dim)' }}>Allowed Credit Terms</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="number"
                      className="input-field"
                      style={{ width: '80px', height: '32px', margin: 0, padding: '0 8px', fontSize: '13px', textAlign: 'center', borderRadius: '8px' }}
                      value={selectedSeller.creditDays || 0}
                      onChange={(e) => setSelectedSeller({ ...selectedSeller, creditDays: Number(e.target.value) || 0 })}
                      placeholder="Days"
                      min="0"
                    />
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-dim)' }}>Days</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '12px' }}>
                {[
                  { label: 'Store Picture', val: selectedSeller.storePic },
                  { label: 'GST Doc', val: selectedSeller.gstDoc },
                  { label: 'PAN Doc', val: selectedSeller.panDoc },
                  { label: 'Trade License', val: selectedSeller.tradeLicenseDoc },
                  { label: 'RMC/AMPC', val: selectedSeller.rmcAmpcDoc },
                  { label: 'Food License', val: selectedSeller.foodLicenseDoc },
                ].map((doc, idx) => (
                  <div key={idx} style={{
                    border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '12px',
                    textAlign: 'center', background: 'var(--input-bg)', display: 'flex', flexDirection: 'column',
                    justifyContent: 'space-between', minHeight: '90px'
                  }}>
                    <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-dim)' }}>{doc.label}</span>
                    {doc.val ? (
                      <a
                        href={getFullUrl(doc.val)}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: '#6366f1', fontSize: '11px', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', marginTop: '6px', fontWeight: 600 }}
                      >
                        <ImageIcon size={12} /> View File
                      </a>
                    ) : (
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', opacity: 0.6 }}>Not Uploaded</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div style={{ padding: '16px 24px', borderTop: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.01)' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => handleUpdateStatus(selectedSeller._id, 'approved', true)}
                  disabled={updating}
                  style={{ background: '#22c55e', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <CheckCircle2 size={14} /> Approve Account
                </button>
                <button
                  onClick={() => handleUpdateStatus(selectedSeller._id, 'rejected', false)}
                  disabled={updating}
                  style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '8px 16px', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Decline
                </button>
              </div>

              <button
                type="button"
                className="btn-primary"
                style={{ background: 'transparent', color: 'var(--text-dim)', border: '1px solid var(--glass-border)', padding: '0 16px', height: '36px', fontSize: '12px' }}
                onClick={() => setShowDetails(false)}
              >
                Close Audit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Merchant Modal */}
      {showEdit && editData && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0, 0, 0, 0.5)', backdropFilter: 'blur(16px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '700px', borderRadius: '28px', overflow: 'hidden', border: '1px solid var(--glass-border)' }}>
            <form onSubmit={handleEditSubmit}>
              <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ fontSize: '20px', fontWeight: 800 }}>Edit Merchant Profile</h3>
                <button type="button" onClick={closeMerchantEditor} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}>
                  <X size={20} />
                </button>
              </div>

              <div style={{ padding: '32px', display: 'flex', flexDirection: 'column', gap: '20px', maxHeight: '70vh', overflowY: 'auto' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Full Name</label>
                    <input type="text" className="input-field" required value={editData.name || ''} onChange={e => setEditData({ ...editData, name: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Email Address</label>
                    <input type="email" className="input-field" required value={editData.email || ''} onChange={e => setEditData({ ...editData, email: e.target.value })} />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Phone Number</label>
                    <input type="text" className="input-field" value={editData.phone || ''} onChange={e => setEditData({ ...editData, phone: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Allowed Credit Days</label>
                    <input type="number" className="input-field" value={editData.creditDays || 0} onChange={e => setEditData({ ...editData, creditDays: e.target.value })} min="0" />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>New Password (Leave blank to keep unchanged)</label>
                  <input type="password" placeholder="••••••••" className="input-field" value={editPassword} onChange={e => setEditPassword(e.target.value)} />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Company / Store Name</label>
                    <input type="text" className="input-field" value={editData.businessName || ''} onChange={e => setEditData({ ...editData, businessName: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>GST Number</label>
                    <input type="text" className="input-field" value={editData.gstNumber || ''} onChange={e => setEditData({ ...editData, gstNumber: e.target.value })} />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Business Address</label>
                  <textarea className="input-field" style={{ height: '80px', padding: '12px' }} value={editData.businessAddress || ''} onChange={e => setEditData({ ...editData, businessAddress: e.target.value })} />
                </div>

                <div style={{ padding: '16px 20px', borderRadius: '18px', background: 'var(--input-bg)', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Bank Account Details
                    </span>
                    <span style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '6px',
                      background: (editData.branchName || editData.accountHolderName || editData.accountNumber || editData.ifscCode)
                        ? 'rgba(34, 197, 94, 0.12)'
                        : 'rgba(245, 158, 11, 0.12)',
                      color: (editData.branchName || editData.accountHolderName || editData.accountNumber || editData.ifscCode)
                        ? '#22c55e'
                        : '#f59e0b'
                    }}>
                      {(editData.branchName || editData.accountHolderName || editData.accountNumber || editData.ifscCode) ? 'Saved' : 'Not Provided'}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Branch Name</label>
                      <input type="text" placeholder="Enter branch name" className="input-field" value={editData.branchName || ''} onChange={e => setEditData({ ...editData, branchName: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Account Holder Name</label>
                      <input type="text" placeholder="Enter account holder name" className="input-field" value={editData.accountHolderName || ''} onChange={e => setEditData({ ...editData, accountHolderName: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Account No</label>
                      <input type="text" placeholder="Enter account number" className="input-field" style={{ fontFamily: 'monospace' }} value={editData.accountNumber || ''} onChange={e => setEditData({ ...editData, accountNumber: e.target.value })} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>IFSC Code</label>
                      <input type="text" placeholder="e.g. SBIN0001234" className="input-field" style={{ fontFamily: 'monospace' }} value={editData.ifscCode || ''} onChange={e => setEditData({ ...editData, ifscCode: e.target.value.toUpperCase() })} />
                    </div>
                  </div>
                </div>

                <SellerPickupLocation
                  location={editPickupLocation ?? editData.pickupLocation}
                  sellers={sellers}
                  pending={Boolean(editPickupLocation)}
                  disabled={loading}
                  onConfirm={setEditPickupLocation}
                />

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Verification Status</label>
                    <select className="input-field" value={editData.status || 'pending'} onChange={e => setEditData({ ...editData, status: e.target.value, isVerified: e.target.value === 'approved' })}>
                      <option value="pending">Pending Review (Limited Access)</option>
                      <option value="approved">Approved & Verified (Full Access)</option>
                      <option value="rejected">Rejected / Blocked</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase' }}>Business Type</label>
                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center', height: '48px', background: 'var(--input-bg)', padding: '0 16px', borderRadius: '16px', border: '1px solid var(--glass-border)' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', color: 'var(--text-main)', fontWeight: 600 }}>
                        <input type="checkbox" checked={editData.b2b || false} onChange={e => setEditData({ ...editData, b2b: e.target.checked })} style={{ width: '16px', height: '16px', accentColor: '#6366f1' }} /> B2B
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', color: 'var(--text-main)', fontWeight: 600 }}>
                        <input type="checkbox" checked={editData.b2c || false} onChange={e => setEditData({ ...editData, b2c: e.target.checked })} style={{ width: '16px', height: '16px', accentColor: '#6366f1' }} /> B2C
                      </label>
                    </div>
                  </div>
                </div>

                <SellerShowingLocationField
                  locations={locations}
                  selectedIds={editData.selectedLocationIds}
                  isOpen={showEditLocationDropdown}
                  onToggleDropdown={() => setShowEditLocationDropdown((prev) => !prev)}
                  onToggleLocation={toggleEditLocation}
                  onToggleAll={toggleAllEditLocations}
                  marginBottom="0px"
                />

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '8px' }}>
                  <input
                    type="checkbox"
                    id="isVerified"
                    checked={editData.isVerified || false}
                    onChange={e => setEditData({ ...editData, isVerified: e.target.checked })}
                    style={{ width: '18px', height: '18px', accentColor: '#6366f1', cursor: 'pointer' }}
                  />
                  <label htmlFor="isVerified" style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)', cursor: 'pointer' }}>
                    Manually set as Verified (Shield Enabled)
                  </label>
                </div>
              </div>

              {/* Modal Footer with Product Visibility Selector */}
              <div style={{ padding: '24px 40px', borderTop: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', background: 'rgba(255,255,255,0.01)', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '13px', color: 'var(--text-dim)', fontWeight: 700 }}>Product Visibility:</span>
                  <div style={{ display: 'inline-flex', background: 'rgba(0,0,0,0.2)', padding: '3px', borderRadius: '12px', border: '1px solid var(--glass-border)', gap: '4px' }}>
                    <button
                      type="button"
                      onClick={() => setEditData({ ...editData, isProductVisible: true })}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '9px',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: editData.isProductVisible !== false ? '#22c55e' : 'transparent',
                        color: editData.isProductVisible !== false ? '#ffffff' : 'var(--text-dim)',
                        boxShadow: editData.isProductVisible !== false ? '0 2px 10px rgba(34,197,94,0.35)' : 'none',
                        transition: '0.2s'
                      }}
                      title="Make merchant products visible to customers across website and apps"
                    >
                      <Eye size={13} />
                      <span>SHOW</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditData({ ...editData, isProductVisible: false })}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '9px',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: editData.isProductVisible === false ? '#ef4444' : 'transparent',
                        color: editData.isProductVisible === false ? '#ffffff' : 'var(--text-dim)',
                        boxShadow: editData.isProductVisible === false ? '0 2px 10px rgba(239,68,68,0.35)' : 'none',
                        transition: '0.2s'
                      }}
                      title="Hide merchant products from customer website and mobile applications"
                    >
                      <EyeOff size={13} />
                      <span>HIDDEN</span>
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ background: 'transparent', color: 'var(--text-dim)', border: '1px solid var(--glass-border)' }}
                    onClick={closeMerchantEditor}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary" style={{ padding: '0 32px' }} disabled={loading}>
                    {loading ? <Loader2 className="animate-spin" /> : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Delete Seller Confirmation Modal */}
      {deleteSellerTarget && (
        <div
          onClick={() => {
            if (!deletingSeller) setDeleteSellerTarget(null);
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
              width: '430px',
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
              Confirm Seller Deletion
            </h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '14px', marginBottom: '24px', lineHeight: 1.5 }}>
              Are you sure you want to permanently delete{' '}
              {(deleteSellerTarget.businessName || deleteSellerTarget.name) ? (
                <strong style={{ color: 'var(--text-main)' }}>
                  "{deleteSellerTarget.businessName || deleteSellerTarget.name}"
                </strong>
              ) : (
                'this seller account'
              )}
              ? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                disabled={deletingSeller}
                onClick={() => setDeleteSellerTarget(null)}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--input-bg)',
                  color: 'var(--text-main)',
                  fontWeight: 600,
                  cursor: deletingSeller ? 'not-allowed' : 'pointer',
                  opacity: deletingSeller ? 0.6 : 1,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingSeller}
                onClick={confirmDeleteSeller}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  border: 'none',
                  background: '#ef4444',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: deletingSeller ? 'not-allowed' : 'pointer',
                  opacity: deletingSeller ? 0.8 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                {deletingSeller ? <Loader2 size={16} className="animate-spin" /> : null}
                {deletingSeller ? 'Deleting...' : 'Delete Seller'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Sellers;
