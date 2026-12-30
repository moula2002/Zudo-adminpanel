import toast from 'react-hot-toast';
import React, { useState, useEffect } from 'react';
import axios, { getImageUrl, clearApiCache } from '../utils/api';
import {
  Package, Truck, CheckCircle, XCircle, Clock, MapPin, MapPinOff, RefreshCw,
  Phone, User, Send, Loader2, Search, Filter, IndianRupee,
  Download, RefreshCcw, ShieldCheck, AlertTriangle, Printer,
  Edit, Plus, Trash2, X, QrCode, Table, LayoutGrid, Navigation, Car, Building2,
  Eye, Copy, Check, FileText, CreditCard, Calendar, Mail, ExternalLink,
  Tag, Layers, Info, ChevronDown, ChevronUp, Boxes, ChevronLeft, ChevronRight, Store
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useSocket } from '../context/SocketContext';
import { getOrderStatusStyle, StatusPill } from '../utils/statusColors';
import OrderJourneyTrackingModal from '../components/OrderJourneyTrackingModal';
import { getOrderJourneyState } from '../utils/locationTracking';
import { getBangaloreOrderDeliveryInfo } from '../utils/deliverySchedule';

const isRequestCanceled = (error) =>
  Boolean(
    error?.code === 'ERR_CANCELED' ||
    error?.name === 'CanceledError' ||
    String(error?.message || '').toLowerCase() === 'canceled'
  );

const getOrderSnbId = (order) =>
  order?.orderRef ||
  order?.invoiceNumber ||
  (order?.orderNumber ? `SNB-${order.orderNumber}` : (order?._id ? `#${String(order._id).slice(-6).toUpperCase()}` : '-'));

const getRoute1 = (order, orderRoutes) =>
  orderRoutes?.[order?._id]?.route1 ?? order?.route1 ?? (order?.shippingAddress?.city || '');

const getRoute2 = (order, orderRoutes) => {
  if (orderRoutes?.[order?._id]?.route2 !== undefined) return orderRoutes[order._id].route2;
  if (order?.route2) return order.route2;
  if (order?.deliverySlot?.startTime) {
    return `${order.deliverySlot.startTime}${order.deliverySlot.endTime && order.deliverySlot.endTime !== '*' ? ` - ${order.deliverySlot.endTime}` : ''}`;
  }
  return '';
};

const getRoute3 = (order, orderRoutes) =>
  orderRoutes?.[order?._id]?.route3 ?? order?.route3 ?? (order?.shippingAddress?.pincode ? String(order.shippingAddress.pincode) : '');

const Orders = () => {
  const [orders, setOrders] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [allDrivers, setAllDrivers] = useState([]);
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 768);
  const [viewMode, setViewMode] = useState(() => (typeof window !== 'undefined' && window.innerWidth <= 768 ? 'cards' : 'table'));
  const [adminUpiQrUrl, setAdminUpiQrUrl] = useState('');

  const fetchAdminUpiQr = async () => {
    try {
      const { data } = await axios.get('/settings/upi_config', { skipCache: true });
      const qrUrl = data?.value?.upiImageUrl || '';
      setAdminUpiQrUrl(qrUrl);
      return qrUrl;
    } catch {
      setAdminUpiQrUrl('');
      return '';
    }
  };

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [orderRoutes, setOrderRoutes] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('zudo_order_routes') || '{}');
    } catch (e) {
      return {};
    }
  });

  const updateOrderRoute = async (orderId, routeKey, val) => {
    setOrderRoutes(prev => {
      const updated = {
        ...prev,
        [orderId]: {
          ...(prev[orderId] || {}),
          [routeKey]: val
        }
      };
      localStorage.setItem('zudo_order_routes', JSON.stringify(updated));
      return updated;
    });
    try {
      await axios.put(`/orders/${orderId}/routes`, { [routeKey]: val });
    } catch (e) {
      // Local state & offline fallback continue seamlessly
    }
  };

  const getDriverDetails = (driverRef) => {
    if (!driverRef) return null;
    const id = typeof driverRef === 'object' ? (driverRef._id || driverRef.id) : driverRef;
    const found = allDrivers.find(d => d._id === id) || drivers.find(d => d._id === id);
    const name = found?.name || (typeof driverRef === 'object' ? driverRef.name : 'Assigned Driver');
    const vehicle = found?.vehicleNo || found?.vehicleDetails || (typeof driverRef === 'object' ? (driverRef.vehicleNo || driverRef.vehicleDetails) : '');
    const phone = found?.phone || (typeof driverRef === 'object' ? driverRef.phone : '');
    return { id, name, vehicle, phone, raw: found || driverRef };
  };

  const getCashCollectorDetails = (cashRef) => {
    if (!cashRef) return null;
    const id = typeof cashRef === 'object' ? (cashRef._id || cashRef.id) : cashRef;
    const found = cashCollectors.find(c => String(c._id) === String(id));
    const name = (typeof cashRef === 'object' && cashRef.name) ? cashRef.name : (found?.name || 'Assigned Collector');
    const phone = (typeof cashRef === 'object' && cashRef.phone) ? cashRef.phone : (found?.phone || '');
    return { id, name, phone, raw: found || cashRef };
  };

  const getOrderCompanyName = (order) => {
    if (!order) return 'Guest';
    const company = order.userId?.businessName ||
      order.userId?.companyName ||
      order.shippingAddress?.companyName ||
      order.shippingAddress?.businessName;
    if (company && typeof company === 'string' && company.trim()) {
      return company.trim();
    }
    return order.userId?.name || order.shippingAddress?.name || 'Guest';
  };

  const getSellerCompanyName = (seller) => {
    if (!seller) return 'Zudo Official';
    if (typeof seller === 'string') return seller;
    return seller.businessName || seller.storeName || seller.companyName || seller.name || 'Zudo Official';
  };

  const getOrderSellersBankDetails = (order) => {
    if (!order) return [];
    const sellerMap = new Map();

    const registerSeller = (rawRef, fallbackObj) => {
      const populatedObj = rawRef && typeof rawRef === 'object' ? rawRef : null;
      const rawId =
        populatedObj?._id ||
        (typeof rawRef === 'string' ? rawRef : null) ||
        (typeof fallbackObj?.sellerId === 'string' ? fallbackObj.sellerId : fallbackObj?.sellerId?._id) ||
        null;
      const idStr = rawId ? String(rawId) : null;
      const catalogSeller = idStr ? sellersList.find((s) => String(s._id) === idStr) || null : null;
      const merged = catalogSeller
        ? { ...(populatedObj || {}), ...catalogSeller }
        : populatedObj;

      const sellerName = getSellerCompanyName(merged || fallbackObj);
      const mapKey = idStr || `name:${sellerName.toLowerCase()}`;
      if (sellerMap.has(mapKey)) return;

      const branchName = String(merged?.branchName || '').trim();
      const accountHolderName = String(merged?.accountHolderName || '').trim();
      const accountNumber = String(merged?.accountNumber || '').trim();
      const ifscCode = String(merged?.ifscCode || '').trim();

      sellerMap.set(mapKey, {
        sellerId: idStr,
        sellerName,
        branchName,
        accountHolderName,
        accountNumber,
        ifscCode,
        hasBankDetails: Boolean(branchName || accountHolderName || accountNumber || ifscCode),
      });
    };

    if (order.sellerId) {
      registerSeller(order.sellerId, null);
    }
    (order.items || []).forEach((item) => {
      const sellerRef = item?.seller?.sellerId || item?.sellerId || item?.productId?.sellerId;
      if (sellerRef || item?.seller) {
        registerSeller(sellerRef, item?.seller);
      }
    });

    return Array.from(sellerMap.values());
  };

  const [loading, setLoading] = useState(true);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [showDriverModal, setShowDriverModal] = useState(false);
  const [driverModalType, setDriverModalType] = useState('delivery');
  const [showCashModal, setShowCashModal] = useState(false);
  const [showReturnsModal, setShowReturnsModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectOrder, setRejectOrder] = useState(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const [rejectLoading, setRejectLoading] = useState(false);
  const [approveLoadingId, setApproveLoadingId] = useState(null);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [statusActionData, setStatusActionData] = useState({ orderId: null, status: null });
  const [statusOtpInput, setStatusOtpInput] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteOrderId, setDeleteOrderId] = useState(null);
  const [deletingOrder, setDeletingOrder] = useState(false);
  const [showReturnDriverModal, setShowReturnDriverModal] = useState(false);
  const [returnDriverActionData, setReturnDriverActionData] = useState({ orderId: null });
  const [returnDriverIdInput, setReturnDriverIdInput] = useState('');
  const [otp, setOtp] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [activeTab, setActiveTab] = useState('All');
  const statusTabsRef = React.useRef(null);
  const tableScrollRef = React.useRef(null);
  const topScrollRef = React.useRef(null);
  const floatingScrollRef = React.useRef(null);
  const isSyncingScrollRef = React.useRef(false);
  const [floatingBarState, setFloatingBarState] = useState({
    visible: false,
    hasOverflow: false,
    left: 0,
    width: 0,
    scrollWidth: 0
  });

  const syncAllHorizontalScroll = React.useCallback((sourceKey, scrollLeftValue) => {
    if (isSyncingScrollRef.current) return;
    isSyncingScrollRef.current = true;
    const refs = {
      table: tableScrollRef.current,
      top: topScrollRef.current,
      floating: floatingScrollRef.current,
    };
    Object.entries(refs).forEach(([key, node]) => {
      if (key !== sourceKey && node && Math.abs(node.scrollLeft - scrollLeftValue) > 0.5) {
        node.scrollLeft = scrollLeftValue;
      }
    });
    requestAnimationFrame(() => {
      isSyncingScrollRef.current = false;
    });
  }, []);

  const updateFloatingScrollbar = React.useCallback(() => {
    const el = tableScrollRef.current;
    if (!el || viewMode !== 'table') {
      setFloatingBarState(prev => (prev.visible || prev.hasOverflow ? { ...prev, visible: false, hasOverflow: false } : prev));
      return;
    }
    const rect = el.getBoundingClientRect();
    const hasOverflow = el.scrollWidth > el.clientWidth + 2;
    const isTableInView = rect.top < window.innerHeight - 60 && rect.bottom > 100;
    const nextVisible = !isMobile && hasOverflow && isTableInView && rect.bottom > window.innerHeight - 16;

    setFloatingBarState({
      visible: nextVisible,
      hasOverflow,
      left: Math.max(0, rect.left),
      width: rect.width,
      scrollWidth: el.scrollWidth
    });

    if (hasOverflow) {
      if (topScrollRef.current && Math.abs(topScrollRef.current.scrollLeft - el.scrollLeft) > 0.5) {
        topScrollRef.current.scrollLeft = el.scrollLeft;
      }
      if (nextVisible && floatingScrollRef.current && Math.abs(floatingScrollRef.current.scrollLeft - el.scrollLeft) > 0.5) {
        floatingScrollRef.current.scrollLeft = el.scrollLeft;
      }
    }
  }, [isMobile, viewMode]);

  const handleTableScroll = () => {
    if (tableScrollRef.current) {
      syncAllHorizontalScroll('table', tableScrollRef.current.scrollLeft);
    }
  };

  const handleTopScroll = () => {
    if (topScrollRef.current) {
      syncAllHorizontalScroll('top', topScrollRef.current.scrollLeft);
    }
  };

  const handleFloatingScroll = () => {
    if (floatingScrollRef.current) {
      syncAllHorizontalScroll('floating', floatingScrollRef.current.scrollLeft);
    }
  };

  const scrollTableSideways = (direction) => {
    const el = tableScrollRef.current;
    if (!el) return;
    const step = direction === 'left' ? -360 : 360;
    el.scrollBy({ left: step, behavior: 'smooth' });
  };

  useEffect(() => {
    if (statusTabsRef.current) {
      const activeBtn = statusTabsRef.current.querySelector('[data-active-tab="true"]');
      if (activeBtn) {
        activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  }, [activeTab]);

  const scrollStatusTabs = (direction) => {
    if (statusTabsRef.current) {
      const scrollAmount = direction === 'left' ? -240 : 240;
      statusTabsRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };
  const user = JSON.parse(localStorage.getItem('zudo_admin_user') || '{}');
  const isDriver = (user.role || '').toLowerCase() === 'driver';
  const isAdmin = !user.role || ['super_admin', 'normal_admin', 'manager', 'logistics', 'sales', 'accounting', 'b2b_admin', 'b2c_admin'].includes(user.role);
  const { socket, refreshFlag } = useSocket();
  const [activeType, setActiveType] = useState(user.targetSegment && user.targetSegment !== 'Both' ? user.targetSegment : 'All');
  const [cashStats, setCashStats] = useState({ b2b: 0, b2c: 0 });
  const [cashCollectors, setCashCollectors] = useState([]);
  const [assigningCashCollectorId, setAssigningCashCollectorId] = useState(null);
  const [assigningDriverId, setAssigningDriverId] = useState(null);
  const [dateFilter, setDateFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [viewingOrder, setViewingOrder] = useState(null);
  const [viewingOrderLoading, setViewingOrderLoading] = useState(false);
  const [viewingOrderError, setViewingOrderError] = useState(null);
  const [copiedId, setCopiedId] = useState(false);
  const [orderModalTab, setOrderModalTab] = useState('all');
  const [previewImage, setPreviewImage] = useState(null);
  const [expandedItemIdx, setExpandedItemIdx] = useState(null);

  // Manual Order Creation & Editing States
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditItemsModal, setShowEditItemsModal] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [users, setUsers] = useState([]);
  const [products, setProducts] = useState([]);

  // Create Order Form States
  const [coSegment, setCoSegment] = useState(''); // 'b2b' or 'b2c'
  const [categories, setCategories] = useState([]);
  const [coCategoryId, setCoCategoryId] = useState('');
  const [coSubCategoryId, setCoSubCategoryId] = useState('');
  const [coUserId, setCoUserId] = useState('');
  const [coAddress, setCoAddress] = useState({ name: '', phone: '', address: '', city: '', pincode: '', state: '' });
  const [coItems, setCoItems] = useState([]);
  const [coSelectedProductId, setCoSelectedProductId] = useState('');
  const [coSelectedQty, setCoSelectedQty] = useState(1);
  const [coPaymentMethod, setCoPaymentMethod] = useState('COD');
  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [productSearchTerm, setProductSearchTerm] = useState('');
  const [coProductFocused, setCoProductFocused] = useState(false);
  const [coUserFocused, setCoUserFocused] = useState(false);
  const [coErrors, setCoErrors] = useState({});

  // Edit Order Items Form States
  const [eoItems, setEoItems] = useState([]);
  const [eoSelectedProductId, setEoSelectedProductId] = useState('');
  const [eoSelectedQty, setEoSelectedQty] = useState(1);
  const [eoProductSearchTerm, setEoProductSearchTerm] = useState('');
  const [eoCategoryId, setEoCategoryId] = useState('');
  const [eoSubCategoryId, setEoSubCategoryId] = useState('');
  const [eoProductFocused, setEoProductFocused] = useState(false);

  // Inline item editing states for Create Custom Order
  const [editingCoItemIndex, setEditingCoItemIndex] = useState(null);
  const [editCoItemQty, setEditCoItemQty] = useState(1);
  const [editCoItemPrice, setEditCoItemPrice] = useState(0);

  // Inline item editing states for Edit Order
  const [editingEoItemIndex, setEditingEoItemIndex] = useState(null);
  const [editEoItemQty, setEditEoItemQty] = useState(1);
  const [editEoItemPrice, setEditEoItemPrice] = useState(0);

  // Edit Order Modal Tab & Consignee Form
  const [editOrderTab, setEditOrderTab] = useState('items'); // 'items' or 'consignee'
  const [eoShippingAddress, setEoShippingAddress] = useState({ name: '', phone: '', address: '', city: '', pincode: '', state: '' });

  // Driver Live Tracking States
  const [showTrackingModal, setShowTrackingModal] = useState(false);
  const [trackingDriver, setTrackingDriver] = useState(null);
  const [driverLocation, setDriverLocation] = useState(null);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [locationError, setLocationError] = useState(null);

  // Separate Driver-to-Seller & Driver-to-Customer Journey Tracking States
  const [sellersList, setSellersList] = useState([]);
  const [journeyTrackingModal, setJourneyTrackingModal] = useState({
    isOpen: false,
    order: null,
    mode: 'seller'
  });

  const handleOpenJourneyTracking = (order, mode) => {
    if (!order || !order.driverId) return;
    setJourneyTrackingModal({
      isOpen: true,
      order,
      mode
    });
  };

  const statuses = ['All', 'Pending', 'Packed', 'Picked Up', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returns'];

  const fetchDriverLocation = async (driverId) => {
    setLoadingLocation(true);
    setLocationError(null);
    try {
      const { data } = await axios.get(`/drivers/${driverId}/location`);
      if (data && data.active === false) {
        // Fall back to driver's stored currentLocation from allDrivers or drivers list
        const matched = allDrivers.find(d => d._id === driverId) || drivers.find(d => d._id === driverId);
        if (matched?.currentLocation && matched.currentLocation.lat != null) {
          setDriverLocation({
            lat: matched.currentLocation.lat,
            lng: matched.currentLocation.lng,
            updatedAt: matched.currentLocation.updatedAt || new Date().toISOString(),
            isLastKnown: true
          });
          setLocationError(null);
        } else {
          setLocationError(data.message || 'Driver live location is not available right now.');
          setDriverLocation(null);
        }
      } else if (data && data.lat != null) {
        setDriverLocation(data);
      } else {
        const matched = allDrivers.find(d => d._id === driverId) || drivers.find(d => d._id === driverId);
        if (matched?.currentLocation && matched.currentLocation.lat != null) {
          setDriverLocation({
            lat: matched.currentLocation.lat,
            lng: matched.currentLocation.lng,
            updatedAt: matched.currentLocation.updatedAt || new Date().toISOString(),
            isLastKnown: true
          });
          setLocationError(null);
        } else {
          setLocationError('Driver live location is not available right now.');
          setDriverLocation(null);
        }
      }
    } catch (err) {
      if (isRequestCanceled(err)) return;
      console.error('Failed to fetch driver live location', err);
      const matched = allDrivers.find(d => d._id === driverId) || drivers.find(d => d._id === driverId);
      if (matched?.currentLocation && matched.currentLocation.lat != null) {
        setDriverLocation({
          lat: matched.currentLocation.lat,
          lng: matched.currentLocation.lng,
          updatedAt: matched.currentLocation.updatedAt || new Date().toISOString(),
          isLastKnown: true
        });
        setLocationError(null);
      } else {
        setLocationError(err.response?.data?.message || 'Driver live location is not available right now.');
        setDriverLocation(null);
      }
    } finally {
      setLoadingLocation(false);
    }
  };

  const handleTrackDriver = (driverRef) => {
    const driverId = typeof driverRef === 'object' ? driverRef._id : driverRef;
    const fullDriver = allDrivers.find(d => d._id === driverId) || drivers.find(d => d._id === driverId) || driverRef;
    setTrackingDriver(fullDriver);
    setShowTrackingModal(true);
    fetchDriverLocation(driverId);
  };

  useEffect(() => {
    let interval;
    if (showTrackingModal && trackingDriver) {
      interval = setInterval(() => {
        const driverId = trackingDriver._id || trackingDriver;
        if (driverId) {
          fetchDriverLocation(driverId);
        }
      }, 10000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [showTrackingModal, trackingDriver]);

  useEffect(() => {
    fetchOrders(true);
    fetchDrivers(true);
    fetchCashStats(true);
    fetchCashCollectors(true);
    fetchAdminUpiQr();
    fetchUsers();
    fetchSellers();
    fetchProducts();
    fetchCategories();
  }, [refreshFlag]);

  // Real-time live status synchronization: updates UI immediately when backend emits changes
  useEffect(() => {
    if (!socket) return;
    const handleLiveOrderUpdate = (data) => {
      if (!data?.orderId) return;
      setOrders(prevOrders => prevOrders.map(o => {
        if (o._id === data.orderId) {
          return {
            ...o,
            orderStatus: data.orderStatus || o.orderStatus,
            paymentStatus: data.paymentStatus || o.paymentStatus,
            driverId: data.driverId !== undefined ? data.driverId : o.driverId,
            cashPersonId: data.cashPersonId !== undefined ? data.cashPersonId : o.cashPersonId
          };
        }
        return o;
      }));
      if (viewingOrder && viewingOrder._id === data.orderId) {
        setViewingOrder(prev => prev ? {
          ...prev,
          orderStatus: data.orderStatus || prev.orderStatus,
          paymentStatus: data.paymentStatus || prev.paymentStatus,
          driverId: data.driverId !== undefined ? data.driverId : prev.driverId,
          cashPersonId: data.cashPersonId !== undefined ? data.cashPersonId : prev.cashPersonId
        } : null);
      }
    };

    socket.on('order:status_changed', handleLiveOrderUpdate);
    socket.on('order:updated', handleLiveOrderUpdate);
    socket.on('order:delivered', (d) => handleLiveOrderUpdate({ orderId: d?.orderId, orderStatus: 'Delivered' }));
    socket.on('data_updated', (d) => {
      if (d?.model === 'Order' && d?.orderId) handleLiveOrderUpdate(d);
    });

    return () => {
      socket.off('order:status_changed', handleLiveOrderUpdate);
      socket.off('order:updated', handleLiveOrderUpdate);
      socket.off('order:delivered');
      socket.off('data_updated');
    };
  }, [socket, viewingOrder]);

  // Background auto-sync polling every 10 seconds and on tab focus
  useEffect(() => {
    const interval = setInterval(() => {
      fetchOrders(true);
    }, 10000);

    const handleFocus = () => {
      if (document.visibilityState === 'visible') {
        fetchOrders(true);
      }
    };
    window.addEventListener('visibilitychange', handleFocus);
    window.addEventListener('focus', handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('visibilitychange', handleFocus);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  useEffect(() => {
    if (editingOrder) {
      setEoItems((editingOrder.items || []).map(item => ({
        productId: item.productId?._id || item.productId || item.product,
        name: item.name,
        sellerName: item.seller?.businessName || item.seller?.storeName || item.seller?.companyName || item.seller?.name || item.sellerName,
        quantity: item.quantity,
        price: item.price
      })));
      setEoShippingAddress({
        name: editingOrder.shippingAddress?.name || editingOrder.userId?.name || '',
        phone: editingOrder.shippingAddress?.phone || editingOrder.userId?.phone || '',
        address: editingOrder.shippingAddress?.address || '',
        city: editingOrder.shippingAddress?.city || '',
        pincode: editingOrder.shippingAddress?.pincode || '',
        state: editingOrder.shippingAddress?.state || ''
      });
      setEditOrderTab('items');
    } else {
      setEoItems([]);
      setEoShippingAddress({ name: '', phone: '', address: '', city: '', pincode: '', state: '' });
    }
    setEoCategoryId('');
    setEoSubCategoryId('');
    setEoSelectedProductId('');
    setEoProductSearchTerm('');
    setEoProductFocused(false);
    setEditingEoItemIndex(null);
  }, [editingOrder]);

  const fetchUsers = async () => {
    try {
      const { data } = await axios.get('/users');
      setUsers(data);
    } catch (error) {
      if (isRequestCanceled(error)) return;
      console.error('Error fetching users:', error);
    }
  };

  const fetchSellers = async (skipCache = false) => {
    try {
      const config = skipCache ? { skipCache: true, headers: { 'Cache-Control': 'no-cache' } } : {};
      const { data } = await axios.get('/sellers', config);
      setSellersList(Array.isArray(data) ? data : []);
    } catch (error) {
      if (isRequestCanceled(error)) return;
      console.error('Error fetching sellers:', error);
    }
  };

  const fetchCategories = async () => {
    try {
      const { data } = await axios.get('/categories');
      setCategories(data);
    } catch (error) {
      if (isRequestCanceled(error)) return;
      console.error('Error fetching categories:', error);
    }
  };

  const fetchProducts = async () => {
    try {
      const { data } = await axios.get('/products');
      setProducts(data);
    } catch (error) {
      if (isRequestCanceled(error)) return;
      console.error('Error fetching products:', error);
    }
  };

  const fetchOrders = async (skipCache = false) => {
    try {
      const config = skipCache ? { skipCache: true, headers: { 'Cache-Control': 'no-cache' } } : {};
      const { data } = await axios.get('/orders/admin/all', config);
      setOrders(Array.isArray(data) ? data : []);
    } catch (error) {
      if (isRequestCanceled(error)) return;
      console.error('Error fetching orders:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    const loadingToast = toast.loading('Refreshing data...');
    try {
      clearApiCache();
      await Promise.all([
        fetchOrders(true),
        fetchDrivers(true),
        fetchCashStats(true),
        fetchCashCollectors(true),
        fetchAdminUpiQr(),
        fetchUsers(true),
        fetchSellers(true),
        fetchProducts(true),
        fetchCategories(true)
      ]);
      toast.success('Data refreshed successfully!', { id: loadingToast });
    } catch (error) {
      toast.error('Failed to refresh data', { id: loadingToast });
    }
  };

  const fetchDrivers = async (skipCache = false) => {
    try {
      const config = skipCache ? { skipCache: true, headers: { 'Cache-Control': 'no-cache' } } : {};
      const { data } = await axios.get('/drivers', config);
      const list = Array.isArray(data) ? data : [];
      setAllDrivers(list);
      setDrivers(list.filter(d => d.status === 'active'));
    } catch (error) {
      if (isRequestCanceled(error)) return;
      console.error('Error fetching drivers:', error);
    }
  };

  const fetchCashStats = async () => {
    try {
      const { data } = await axios.get('/cash');
      const b2bTotal = data.filter(t => t.type === 'B2B').reduce((sum, t) => sum + (t.amount || 0), 0);
      const b2cTotal = data.filter(t => t.type === 'B2C' || t.type === 'B2C (Driver)').reduce((sum, t) => sum + (t.amount || 0), 0);
      setCashStats({ b2b: b2bTotal, b2c: b2cTotal });
    } catch (err) {
      if (isRequestCanceled(err)) return;
      console.error('Failed to fetch cash stats', err);
    }
  };

  const fetchCashCollectors = async () => {
    try {
      const collectors = [];
      const seen = new Set();

      const { data } = await axios.get('/cashcollectors', { skipCache: true });
      if (Array.isArray(data)) {
        data.forEach(c => {
          if (!c || !c.name || c.status === 'inactive') return;
          if (c.driverId || c.type === 'B2C (Driver)' || c.type === 'B2C Driver') return;
          const isAccount = Boolean(c.email || c.type === 'Account' || c.status === 'active' || c.status === 'Verified');
          if (!isAccount) return;
          const idKey = String(c._id);
          if (!seen.has(idKey)) {
            seen.add(idKey);
            collectors.push({
              _id: c._id,
              name: c.name,
              phone: c.phone || '',
              email: c.email || c.phone || '',
              type: c.type || 'Cash Collector',
              role: 'cash_collector'
            });
          }
        });
      }

      setCashCollectors(collectors);
    } catch (error) {
      if (isRequestCanceled(error)) return;
      console.error('Final error in fetchCashCollectors:', error);
    }
  };

  const hasPendingReturn = (order) => {
    if (!order) return false;
    const status = (order.returnStatus || '').toLowerCase();
    const isPendingOrder = ['pending', 'requested', 'return requested'].includes(status) ||
      (order.orderStatus || '').toLowerCase() === 'return requested';
    const hasItemPending = Array.isArray(order.items) && order.items.some(i =>
      ['pending', 'requested', 'return requested'].includes((i.returnStatus || '').toLowerCase())
    );
    return isPendingOrder || hasItemPending;
  };

  const handleApproveReturn = async (orderId) => {
    if (!orderId) return;
    if (isDriver) {
      toast.error('Access Denied: Drivers cannot approve returns.');
      return;
    }
    const confirmed = window.confirm('Are you sure you want to approve this return request? The customer will be notified and the order will move to the return pickup workflow.');
    if (!confirmed) return;
    setApproveLoadingId(orderId);
    try {
      const { data } = await axios.put(`/orders/${orderId}/return-approve`);
      toast.success(data?.message || 'Return request approved successfully!');
      fetchOrders(true);
      if (viewingOrder && viewingOrder._id === orderId) {
        setViewingOrder(prev => prev ? {
          ...prev,
          returnStatus: 'Approved',
          orderStatus: 'Return Approved',
          returnApprovedAt: new Date(),
          returnApprovedBy: { name: user.name || 'Admin', email: user.email || '' }
        } : null);
      }
    } catch (error) {
      // Fallback: If backend server returned 500 due to legacy orderStatus enum, approve return via item-level return-status
      try {
        const targetOrder = (viewingOrder && viewingOrder._id === orderId) ? viewingOrder : orders.find(o => o._id === orderId);
        const allItems = targetOrder?.items || [];
        const itemsToApprove = allItems.filter(i => ['Return Requested', 'Requested', 'Pending', 'None'].includes(i.returnStatus));
        const listToUpdate = itemsToApprove.length > 0 ? itemsToApprove : allItems;
        if (listToUpdate.length > 0) {
          for (const it of listToUpdate) {
            await axios.put(`/orders/${orderId}/items/${it._id}/return-status`, { status: 'Return Approved' });
          }
          toast.success('Return request approved successfully!');
          fetchOrders(true);
          if (viewingOrder && viewingOrder._id === orderId) {
            setViewingOrder(prev => prev ? {
              ...prev,
              returnStatus: 'Approved',
              items: prev.items?.map(it => ({ ...it, returnStatus: 'Return Approved' }))
            } : null);
          }
          return;
        } else {
          // If items were already approved, refresh and show success
          toast.success('Return request approved successfully!');
          fetchOrders(true);
          if (viewingOrder && viewingOrder._id === orderId) {
            setViewingOrder(prev => prev ? {
              ...prev,
              returnStatus: 'Approved',
              items: prev.items?.map(it => ({ ...it, returnStatus: 'Return Approved' }))
            } : null);
          }
          return;
        }
      } catch (fallbackErr) {
        console.error('Fallback approval error:', fallbackErr);
      }
      toast.error(error.response?.data?.message || 'Failed to approve return request');
    } finally {
      setApproveLoadingId(null);
    }
  };

  const handleOpenRejectReturnModal = (order) => {
    setRejectOrder(order);
    setRejectionReasonInput('');
    setShowRejectModal(true);
  };

  const confirmRejectReturn = async () => {
    if (!rejectOrder) return;
    if (!rejectionReasonInput.trim()) {
      toast.error('Please enter a rejection reason.');
      return;
    }
    setRejectLoading(true);
    try {
      const { data } = await axios.put(`/orders/${rejectOrder._id}/return-reject`, {
        rejectionReason: rejectionReasonInput.trim()
      });
      toast.success(data?.message || 'Return request rejected.');
      setShowRejectModal(false);
      setRejectOrder(null);
      setRejectionReasonInput('');
      fetchOrders(true);
      if (viewingOrder && viewingOrder._id === rejectOrder._id) {
        setViewingOrder(prev => prev ? {
          ...prev,
          returnStatus: 'Rejected',
          returnRejectionReason: rejectionReasonInput.trim(),
          returnRejectedAt: new Date(),
          returnRejectedBy: { name: user.name || 'Admin', email: user.email || '' }
        } : null);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to reject return request');
    } finally {
      setRejectLoading(false);
    }
  };

  const handleCancelOrder = async (orderId) => {
    if (!orderId) return;
    if (isDriver) {
      toast.error('Access Denied: Drivers are not permitted to cancel orders.');
      return;
    }
    const confirmed = window.confirm('Are you sure you want to cancel this order through the authorized cancellation workflow? Product stock will be restored.');
    if (!confirmed) return;
    const reason = window.prompt('Enter cancellation reason (optional):', 'Cancelled by Admin');
    if (reason === null) return;
    try {
      await axios.put(`/orders/${orderId}/cancel`, { cancellationReason: reason || 'Cancelled by Admin' });
      toast.success('Order cancelled successfully via authorized cancellation workflow');
      fetchOrders();
      if (viewingOrder && viewingOrder._id === orderId) {
        setViewingOrder(prev => ({ ...prev, orderStatus: 'Cancelled', cancellationReason: reason || 'Cancelled by Admin' }));
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to cancel order');
    }
  };

  const handleUpdateStatus = (orderId, status) => {
    if (isDriver && status !== 'Delivered') {
      toast.error('Access Denied: Drivers cannot manually update order status.');
      return;
    }
    if (['Out for Delivery', 'Cancelled'].includes(status)) {
      toast.error(`Access Denied: ${status} cannot be updated manually. Please use the authorized workflow.`);
      return;
    }
    if (status !== 'Delivered' && !['Pending', 'Packed'].includes(status)) {
      toast.error('Access Denied: Only Pending and Packed can be manually selected.');
      return;
    }
    setStatusActionData({ orderId, status });
    setStatusOtpInput('');
    setShowStatusModal(true);
  };

  const handleResendOtp = async (orderId) => {
    if (!orderId) return;
    try {
      const res = await axios.post(`/orders/${orderId}/resend-delivery-otp`);
      toast.success(res.data?.message || '6-digit OTP sent to customer mobile!');
      fetchOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to resend OTP');
    }
  };

  const confirmUpdateStatus = async () => {
    const { orderId, status } = statusActionData;
    if (!orderId || !status) return;

    if (isDriver && status !== 'Delivered') {
      toast.error('Access Denied: Drivers can only perform authorized OTP delivery verification.');
      setShowStatusModal(false);
      return;
    }

    if (['Out for Delivery', 'Cancelled'].includes(status)) {
      toast.error(`Access Denied: ${status} cannot be updated manually. Please use the authorized workflow.`);
      setShowStatusModal(false);
      return;
    }

    if (status === 'Delivered') {
      const cleanOtp = statusOtpInput.trim();
      if (!cleanOtp || cleanOtp.length !== 6) {
        toast.error('Please enter the valid 6-digit Delivery OTP collected from the customer');
        return;
      }
      try {
        await axios.post(`/orders/${orderId}/verify-delivery-otp`, { otp: cleanOtp });
        toast.success('Customer OTP verified! Order marked as Delivered successfully.');
        setShowStatusModal(false);
        setStatusActionData({ orderId: null, status: null });
        setStatusOtpInput('');
        fetchOrders();
        if (viewingOrder && viewingOrder._id === orderId) {
          setViewingOrder(prev => ({ ...prev, orderStatus: 'Delivered', deliveredAt: new Date() }));
        }
        return;
      } catch (error) {
        const errorMsg = error.response?.data?.message || 'OTP verification failed';
        toast.error(errorMsg);
        return;
      }
    }

    // Only Pending and Packed can be sent to /orders/:id/status
    if (!['Pending', 'Packed'].includes(status)) {
      toast.error('Access Denied: Only Pending and Packed statuses can be updated manually.');
      setShowStatusModal(false);
      return;
    }

    try {
      await axios.put(`/orders/${orderId}/status`, { status });
      toast.success(`Order status updated to ${status} successfully`);
      setShowStatusModal(false);
      setStatusActionData({ orderId: null, status: null });
      setStatusOtpInput('');
      fetchOrders();
      if (viewingOrder && viewingOrder._id === orderId) {
        setViewingOrder(prev => ({ ...prev, orderStatus: status }));
      }
    } catch (error) {
      const errorMsg = error.response?.data?.message || 'Failed to update status';
      toast.error(errorMsg);
      setShowStatusModal(false);
      setStatusActionData({ orderId: null, status: null });
      setStatusOtpInput('');
    }
  };

  const handleDeleteOrder = (orderId) => {
    setDeleteOrderId(orderId);
    setShowDeleteModal(true);
  };

  const confirmDeleteOrder = async () => {
    const idToDelete = deleteOrderId;
    if (!idToDelete || deletingOrder) return;
    const targetOrder = orders.find(o => o._id === idToDelete);
    const orderLabel = getOrderSnbId(targetOrder) !== '-' ? getOrderSnbId(targetOrder) : `#${String(idToDelete).slice(-6).toUpperCase()}`;

    setDeletingOrder(true);
    try {
      await axios.delete(`/orders/admin/${idToDelete}`);
      clearApiCache('/orders');
      setOrders(prev => prev.filter(o => o._id !== idToDelete));
      setShowDeleteModal(false);
      setDeleteOrderId(null);
      toast.success(`Order ${orderLabel} deleted successfully!`, { duration: 4000 });
      fetchOrders(true);
    } catch (error) {
      if (error.response && error.response.status === 404) {
        clearApiCache('/orders');
        setOrders(prev => prev.filter(o => o._id !== idToDelete));
        setShowDeleteModal(false);
        setDeleteOrderId(null);
        toast.success(`Order ${orderLabel} deleted successfully!`, { duration: 4000 });
        fetchOrders(true);
      } else {
        console.error('Failed to delete order:', error);
        toast.error(error?.response?.data?.message || 'Failed to delete order');
      }
    } finally {
      setDeletingOrder(false);
    }
  };

  const handleReturnAction = async (orderId, action) => {
    try {
      const endpoint = action === 'approve' ? 'return-approve' : 'return-reject';
      await axios.put(`/orders/${orderId}/${endpoint}`);
      fetchOrders();
    } catch (error) {
      if (action === 'approve') {
        try {
          const targetOrder = orders.find(o => o._id === orderId);
          const itemsToApprove = targetOrder?.items || [];
          for (const it of itemsToApprove) {
            await axios.put(`/orders/${orderId}/items/${it._id}/return-status`, { status: 'Return Approved' });
          }
          toast.success('Return approved successfully');
          fetchOrders();
          return;
        } catch (e) {
          console.error('Fallback approval failed:', e);
        }
      }
      toast.error(`Failed to ${action} return`);
    }
  };

  const handleItemReturnAction = async (orderId, itemId, status) => {
    try {
      const res = await fetch(`${API_URL}/api/orders/${orderId}/items/${itemId}/return-status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        fetchOrders();
      } else {
        toast.error('Failed to update return status');
      }
    } catch (e) {
      toast.error('Error updating return status');
    }
  };

  const handleAssignReturnDriver = (orderId) => {
    setReturnDriverActionData({ orderId });
    setReturnDriverIdInput('');
    setShowReturnDriverModal(true);
  };

  const confirmAssignReturnDriver = async () => {
    const { orderId } = returnDriverActionData;
    const driverId = returnDriverIdInput.trim();
    if (!orderId || !driverId) return;

    try {
      await axios.put(`/orders/${orderId}/assign-return-driver`, { driverId });
      fetchOrders();
      toast.success('Driver assigned successfully');
    } catch (e) {
      const msg = e.response?.data?.message || 'Error assigning return driver';
      toast.error('Failed: ' + msg);
    } finally {
      setShowReturnDriverModal(false);
      setReturnDriverActionData({ orderId: null });
    }
  };


  const handleOtpVerify = async (orderId) => {
    const cleanOtp = otp.trim();
    if (!cleanOtp || cleanOtp.length !== 6) {
      toast.error('Please enter the valid 6-digit Delivery OTP');
      return;
    }
    try {
      const res = await axios.post(`/orders/${orderId}/verify-delivery-otp`, { otp: cleanOtp });
      toast.success(res.data?.message || 'Delivery Verified! Payment stays Pending until Cash Collector confirms collection.');
      setShowOtpModal(false);
      setOtp('');
      fetchOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid OTP. Verification failed.');
    }
  };

  const exportOrders = () => {
    const exportData = filteredOrders.map(o => {
      const itemsList = o.items ? o.items.map(item => `${item.name} (Qty: ${item.quantity} | ₹${item.price})`).join('; ') : 'No items';

      return {
        'Order ID': o._id,
        'Date & Time': new Date(o.createdAt).toLocaleString(),
        'Company Name': getOrderCompanyName(o),
        'Customer Email': o.userId?.email || 'N/A',
        'Customer Phone': o.userId?.phone || o.shippingAddress?.phone || 'N/A',
        'Segment': (o.userId?.role || 'B2C').toUpperCase(),
        'Order Status': o.orderStatus,
        'Total Amount (INR)': o.totalAmount,
        'Total Commission (₹)': Number(o.totalCommissionAmount !== undefined ? o.totalCommissionAmount : (o.items || []).reduce((sum, it) => sum + (it.totalCommission || 0), 0)).toFixed(2),
        'Total Seller Payout (₹)': Number(o.totalSellerAmount !== undefined ? o.totalSellerAmount : (o.items || []).reduce((sum, it) => sum + (it.totalSellerAmount || ((it.sellerUnitPrice || 0) * (it.quantity || 1))), 0)).toFixed(2),
        'Payment Method': o.paymentMethod,
        'Payment Status': o.paymentStatus || 'Pending',
        'Shipping Company / Name': getOrderCompanyName(o),
        'Shipping Phone': o.shippingAddress?.phone || 'N/A',
        'Shipping Address': o.shippingAddress ? `${o.shippingAddress.address || ''}, ${o.shippingAddress.city || ''}, ${o.shippingAddress.state || ''} - ${o.shippingAddress.pincode || ''}`.replace(/,\s*,/g, ',').replace(/^[,\s]+|[,\s]+$/g, '') : 'N/A',
        'Expected Delivery Date (BLR 10AM Rule)': (() => {
          const blrInfo = getBangaloreOrderDeliveryInfo(o, localStorage.getItem('zudo_admin_db_name') || '');
          return blrInfo ? `${blrInfo.dateDisplay} (${blrInfo.dayLabel})` : '-';
        })(),
        'Delivery Slot': o.deliverySlot && o.deliverySlot.startTime ? `${o.deliverySlot.startTime} ${o.deliverySlot.endTime && o.deliverySlot.endTime !== '*' ? `- ${o.deliverySlot.endTime}` : ''}`.trim() : 'N/A',
        'Items Ordered': itemsList,
        'Drivers': getDriverDetails(o.driverId)?.name || o.driverId?.name || 'Unassigned',
        'Vehicle Number': getDriverDetails(o.driverId)?.vehicle || 'N/A',
        'Driver Phone': getDriverDetails(o.driverId)?.phone || o.driverId?.phone || 'N/A',
        'From – Pickup Location': getRoute1(o, orderRoutes) || '-',
        'Via – Transit Location (Optional)': getRoute2(o, orderRoutes) || '-',
        'To – Delivery Location': getRoute3(o, orderRoutes) || '-',
        'Assigned Cash Collector': o.cashPersonId?.name || 'Unassigned',
        'Cash Collector Phone': o.cashPersonId?.phone || 'N/A'
      };
    });
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Orders");
    XLSX.writeFile(wb, "Zudo_Orders_Report.xlsx");
  };

  const handleViewOrder = (order) => {
    setViewingOrderLoading(true);
    setViewingOrderError(null);
    setOrderModalTab('all');
    setExpandedItemIdx(null);
    setViewingOrder(order);
    try {
      const current = orders.find(o => o._id === order._id) || order;
      setViewingOrder(current);
    } catch (err) {
      setViewingOrderError('Unable to load complete order details.');
    } finally {
      setTimeout(() => {
        setViewingOrderLoading(false);
      }, 120);
    }
  };

  const getFullProductInfo = (item) => {
    if (!item) return {};
    const prodId = item.productId?._id || (typeof item.productId === 'string' ? item.productId : item._id);
    const catalogProd = products.find(p => p._id === prodId) || (typeof item.productId === 'object' ? item.productId : null);
    const catId = catalogProd?.categoryId?._id || catalogProd?.categoryId;
    const category = categories.find(c => c._id === catId);
    const categoryName = category?.name || catalogProd?.category || 'General';
    const subCategoryName = category?.subCategories?.find(s => s._id === (catalogProd?.subCategoryId?._id || catalogProd?.subCategoryId))?.name || catalogProd?.subCategory || null;

    const unitPrice = Number(item.price || catalogProd?.price || 0);
    const qty = Number(item.quantity || 1);
    const totalPrice = unitPrice * qty;
    const gstPercent = Number(item.gstPercent ?? catalogProd?.gstPercent ?? 0);
    const gstAmount = Number(item.gstAmount || ((unitPrice * gstPercent) / 100));
    const normalPrice = Number(item.normalPrice || catalogProd?.b2bPrice || catalogProd?.price || 0);
    const sellerPrice = Number(item.sellerUnitPrice || catalogProd?.sellerUnitPrice || catalogProd?.sellerPrice || 0);

    const unitSize = Number(item.productUnitSize || item.unitSize || catalogProd?.unitSize || 1);
    const packagingType = (item.packagingType || item.unit || catalogProd?.packagingType || catalogProd?.unit || 'BAG').toUpperCase();
    const measurementBasis = (item.measurementBasis || item.measurementUnit || catalogProd?.measurementBasis || catalogProd?.measurementUnit || 'KG').toUpperCase();
    const unit = packagingType;
    const measurementUnit = measurementBasis;
    const totalProductWeight = Number(item.totalMeasurementQuantity || item.totalProductWeight || (unitSize * qty));
    const commissionType = item.commissionType || catalogProd?.commissionType || 'fixed';
    const commissionRate = Number(item.adminCommissionRate !== undefined ? item.adminCommissionRate : (item.commissionValue !== undefined ? item.commissionValue : (catalogProd?.commissionValue || 0)));
    const unitCommission = Number(item.commissionPerPackage !== undefined ? item.commissionPerPackage : (item.unitCommission !== undefined ? item.unitCommission : (
      commissionType === 'percentage'
        ? ((sellerPrice || unitPrice) * commissionRate) / 100
        : (commissionRate * unitSize)
    )));
    const totalCommission = Number(item.totalCommission !== undefined ? item.totalCommission : (unitCommission * qty));
    const sellerPricePerPackage = Number(item.sellerPricePerPackage !== undefined ? item.sellerPricePerPackage : (sellerPrice || 0));
    const totalSellerAmount = Number(item.totalSellerAmount !== undefined ? item.totalSellerAmount : (sellerPricePerPackage * qty));

    return {
      id: prodId || 'N/A',
      name: item.name || catalogProd?.name || 'Product',
      image: item.image || catalogProd?.imageUrl || catalogProd?.image,
      description: catalogProd?.description || item.description || '',
      categoryName,
      subCategoryName,
      hsn: catalogProd?.hsn || item.productId?.hsn || 'N/A',
      unit,
      packagingType,
      measurementBasis,
      measurementUnit,
      unitSize,
      totalProductWeight,
      commissionType,
      commissionRate,
      unitCommission,
      totalCommission,
      sellerPricePerPackage,
      totalSellerAmount,
      stock: catalogProd?.stock !== undefined ? catalogProd.stock : 'N/A',
      stockStatus: catalogProd?.stockStatus || (catalogProd?.stock > 0 ? 'In Stock' : 'Available'),
      normalPrice: normalPrice > 0 ? normalPrice : null,
      unitPrice,
      qty,
      totalPrice,
      gstPercent,
      gstAmount,
      totalGst: Number(item.totalGst || (gstAmount * qty)),
      sellerName: getSellerCompanyName(item.seller || catalogProd?.sellerId),
      sellerPhone: item.seller?.phone || 'N/A',
      sellerAddress: item.seller?.address || 'N/A',
      commission: commissionRate > 0 ? (commissionType === 'percentage' ? `${commissionRate}%` : `₹${commissionRate} / ${measurementBasis}`) : 'Standard Platform',
      sellerPrice: sellerPricePerPackage > 0 ? sellerPricePerPackage : (sellerPrice > 0 ? sellerPrice : null),
      returnStatus: item.returnStatus && item.returnStatus !== 'None' ? item.returnStatus : null,
      returnReason: item.returnReason || null
    };
  };

  const copyToClipboard = (text) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedId(true);
    toast.success('Order ID copied');
    setTimeout(() => setCopiedId(false), 2000);
  };

  const printOrderDetails = (order) => {
    if (!order) return;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();

    const orderIndex = filteredOrders.findIndex(o => o._id === order._id);
    const serialNo = orderIndex !== -1 ? `#${orderIndex + 1}` : `#${order._id.slice(-8).toUpperCase()}`;
    const companyOrCustName = getOrderCompanyName(order);
    const customerName = order.userId?.name || order.shippingAddress?.name || 'N/A';
    const customerPhone = order.shippingAddress?.phone || order.userId?.phone || 'N/A';
    const customerEmail = order.userId?.email || 'N/A';
    const customerGst = order.userId?.gstNumber || 'N/A';
    const customerSegment = (order.userId?.role || 'b2c').toUpperCase();

    const addr = order.shippingAddress ? [
      order.shippingAddress.address,
      order.shippingAddress.landmark,
      order.shippingAddress.city,
      order.shippingAddress.state ? `${order.shippingAddress.state} - ${order.shippingAddress.pincode || ''}` : order.shippingAddress.pincode
    ].filter(Boolean).join(', ') : 'N/A';

    const driverInfo = getDriverDetails(order.driverId);
    const r1 = getRoute1(order, orderRoutes) || '-';
    const r2 = getRoute2(order, orderRoutes) || '-';
    const r3 = getRoute3(order, orderRoutes) || '-';

    let subtotalCalc = 0;
    const itemsHtml = (order.items || []).map((item, idx) => {
      const pInfo = getFullProductInfo(item);
      subtotalCalc += pInfo.totalPrice;
      const gstText = pInfo.gstPercent ? `${pInfo.gstPercent}%` : '-';
      const variant = pInfo.unit ? ` (${pInfo.unit})` : '';
      const weightInfo = pInfo.unitSize && pInfo.unitSize !== 1
        ? ` &bull; <span>Size: <strong>${pInfo.unitSize} ${pInfo.unit}</strong> (Total: <strong>${pInfo.totalProductWeight} ${pInfo.unit}</strong>)</span>`
        : '';

      return `
        <tr>
          <td style="text-align: center; border: 1px solid #e2e8f0; padding: 7px 10px; font-size: 11px;">${idx + 1}</td>
          <td style="border: 1px solid #e2e8f0; padding: 7px 10px; font-size: 11px;">
            <div style="font-weight: 700; color: #0f172a;">${pInfo.name}${variant}</div>
            <div style="font-size: 9px; color: #64748b; margin-top: 2px;">
              <span>Category: <strong>${pInfo.categoryName}</strong></span>
              ${pInfo.hsn !== 'N/A' ? ` &bull; <span>HSN: <strong>${pInfo.hsn}</strong></span>` : ''}
              &bull; <span>Seller: ${pInfo.sellerName}</span>
              ${weightInfo}
            </div>
          </td>
          <td style="text-align: center; border: 1px solid #e2e8f0; padding: 7px 10px; font-size: 11px; font-weight: 600;">${pInfo.qty}</td>
          <td style="text-align: right; border: 1px solid #e2e8f0; padding: 7px 10px; font-size: 11px;">₹${pInfo.unitPrice.toFixed(2)}</td>
          <td style="text-align: center; border: 1px solid #e2e8f0; padding: 7px 10px; font-size: 11px;">${gstText}</td>
          <td style="text-align: right; border: 1px solid #e2e8f0; padding: 7px 10px; font-size: 11px; font-weight: 700; color: #0f172a;">₹${pInfo.totalPrice.toFixed(2)}</td>
        </tr>
      `;
    }).join('');

    const taxAmount = Number(order.totalGstAmount || order.taxAmount || 0);
    const discountAmount = Number(order.discountAmount || 0);
    const deliveryFee = Number(order.deliveryFee || 0);
    const finalTotal = Number(order.totalAmount || (subtotalCalc + taxAmount - discountAmount + deliveryFee));

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Order Details - ${serialNo} (${order._id})</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=swap');
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          * { box-sizing: border-box; }
          body {
            font-family: 'Outfit', -apple-system, BlinkMacSystemFont, sans-serif;
            color: #1e293b;
            background: #fff;
            margin: 0;
            padding: 0;
            font-size: 12px;
            line-height: 1.45;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .container {
            width: 100%;
            max-width: 100%;
          }
          .header-table {
            width: 100%;
            border-bottom: 2px solid #6366f1;
            padding-bottom: 12px;
            margin-bottom: 16px;
          }
          .brand-logo {
            font-size: 26px;
            font-weight: 800;
            color: #4f46e5;
            letter-spacing: -0.5px;
          }
          .brand-sub {
            font-size: 10px;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 1px;
            font-weight: 600;
          }
          .badge {
            display: inline-block;
            padding: 3px 8px;
            border-radius: 4px;
            font-size: 10px;
            font-weight: 700;
            text-transform: uppercase;
          }
          .badge-green { background: #dcfce7; color: #15803d; }
          .badge-blue { background: #e0e7ff; color: #4338ca; }
          .badge-amber { background: #fef3c7; color: #b45309; }
          .badge-red { background: #fee2e2; color: #b91c1c; }
          .card-grid {
            display: table;
            width: 100%;
            margin-bottom: 16px;
          }
          .card-cell {
            display: table-cell;
            width: 50%;
            vertical-align: top;
            padding: 12px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
          }
          .card-title {
            font-size: 10px;
            font-weight: 800;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 6px;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 4px;
          }
          .info-row {
            margin-bottom: 4px;
            font-size: 11px;
          }
          .info-label {
            color: #64748b;
            font-weight: 600;
            display: inline-block;
            min-width: 90px;
          }
          .info-val {
            color: #0f172a;
            font-weight: 600;
          }
          .items-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 16px;
          }
          .items-table th {
            background: #4f46e5;
            color: #ffffff;
            font-size: 10px;
            font-weight: 700;
            text-transform: uppercase;
            padding: 8px 10px;
            border: 1px solid #4f46e5;
            text-align: left;
          }
          .summary-table {
            width: 300px;
            margin-left: auto;
            border-collapse: collapse;
            margin-bottom: 16px;
          }
          .summary-table td {
            padding: 6px 10px;
            font-size: 11px;
          }
          .summary-total {
            border-top: 2px solid #0f172a;
            font-size: 14px !important;
            font-weight: 800;
            color: #4f46e5;
          }
          .meta-box {
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            padding: 10px 14px;
            font-size: 11px;
            color: #475569;
            margin-bottom: 16px;
          }
          .footer {
            margin-top: 24px;
            border-top: 1px solid #e2e8f0;
            padding-top: 8px;
            text-align: center;
            font-size: 9px;
            color: #94a3b8;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <table class="header-table">
            <tr>
              <td>
                <div class="brand-logo">ZUDO</div>
                <div class="brand-sub">Official Order Summary & Tax Invoice</div>
              </td>
              <td style="text-align: right;">
                <div style="font-size: 18px; font-weight: 800; color: #0f172a;">Order ${serialNo}</div>
                <div style="font-size: 10px; color: #64748b; font-family: monospace; margin: 2px 0;">ID: ${order._id}</div>
                <div style="font-size: 10px; color: #64748b;">Date: ${new Date(order.createdAt).toLocaleString()}</div>
                <div style="margin-top: 4px;">
                  <span class="badge ${order.orderStatus === 'Delivered' ? 'badge-green' : order.orderStatus === 'Cancelled' ? 'badge-red' : 'badge-amber'}">${order.orderStatus}</span>
                  <span class="badge ${order.paymentStatus === 'Completed' ? 'badge-green' : 'badge-amber'}">${order.paymentStatus || 'Pending'}</span>
                  <span class="badge badge-blue">${customerSegment}</span>
                </div>
              </td>
            </tr>
          </table>

          <div class="card-grid">
            <div class="card-cell" style="margin-right: 8px;">
              <div class="card-title">Customer Information</div>
              <div class="info-row"><span class="info-label">Customer:</span> <span class="info-val">${customerName}</span></div>
              ${companyOrCustName !== customerName ? `<div class="info-row"><span class="info-label">Company/Store:</span> <span class="info-val">${companyOrCustName}</span></div>` : ''}
              <div class="info-row"><span class="info-label">Contact:</span> <span class="info-val">${customerPhone}</span></div>
              <div class="info-row"><span class="info-label">Email:</span> <span class="info-val">${customerEmail}</span></div>
              ${customerGst !== 'N/A' ? `<div class="info-row"><span class="info-label">GSTIN:</span> <span class="info-val">${customerGst}</span></div>` : ''}
              <div class="info-row"><span class="info-label">Account Type:</span> <span class="info-val">${customerSegment}</span></div>
            </div>
            <div class="card-cell">
              <div class="card-title">Delivery & Logistics</div>
              <div class="info-row"><span class="info-label">Recipient:</span> <span class="info-val">${order.shippingAddress?.name || customerName}</span></div>
              <div class="info-row"><span class="info-label">Phone:</span> <span class="info-val">${customerPhone}</span></div>
              <div class="info-row"><span class="info-label">Address:</span> <span class="info-val">${addr}</span></div>
              <div class="info-row"><span class="info-label">Delivery Slot:</span> <span class="info-val">${order.deliverySlot?.startTime ? `${order.deliverySlot.startTime} ${order.deliverySlot.endTime && order.deliverySlot.endTime !== '*' ? '- ' + order.deliverySlot.endTime : ''}` : 'Standard Delivery'}</span></div>
              <div class="info-row"><span class="info-label">Assigned Driver:</span> <span class="info-val">${driverInfo ? `${driverInfo.name} (${driverInfo.vehicle || driverInfo.phone || 'Active'})` : 'Unassigned'}</span></div>
              ${order.deliveryOtp ? `<div class="info-row"><span class="info-label">Delivery OTP:</span> <span class="info-val">${order.deliveryOtp}</span></div>` : ''}
            </div>
          </div>

          <table class="items-table">
            <thead>
              <tr>
                <th style="width: 40px; text-align: center;">#</th>
                <th>Product Description</th>
                <th style="width: 60px; text-align: center;">Qty</th>
                <th style="width: 90px; text-align: right;">Unit Price</th>
                <th style="width: 60px; text-align: center;">GST</th>
                <th style="width: 100px; text-align: right;">Total Amount</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>

          <table class="summary-table">
            <tr>
              <td style="color: #64748b;">Items Subtotal:</td>
              <td style="text-align: right; font-weight: 600;">₹${subtotalCalc.toFixed(2)}</td>
            </tr>
            ${taxAmount > 0 ? `
              <tr>
                <td style="color: #64748b;">GST / Taxes:</td>
                <td style="text-align: right; font-weight: 600;">+ ₹${taxAmount.toFixed(2)}</td>
              </tr>
            ` : ''}
            ${discountAmount > 0 ? `
              <tr>
                <td style="color: #64748b;">Discount:</td>
                <td style="text-align: right; font-weight: 600; color: #16a34a;">- ₹${discountAmount.toFixed(2)}</td>
              </tr>
            ` : ''}
            ${deliveryFee > 0 ? `
              <tr>
                <td style="color: #64748b;">Delivery Fee:</td>
                <td style="text-align: right; font-weight: 600;">+ ₹${deliveryFee.toFixed(2)}</td>
              </tr>
            ` : ''}
            <tr class="summary-total">
              <td>Grand Total:</td>
              <td style="text-align: right;">₹${finalTotal.toFixed(2)}</td>
            </tr>
          </table>

          <div class="meta-box">
            <div style="font-weight: 700; color: #0f172a; margin-bottom: 6px;">Payment & Transit Routing:</div>
            <div style="display: table; width: 100%;">
              <div style="display: table-cell; width: 33%;"><strong>Payment Mode:</strong> ${order.paymentMethod || 'COD'} (${order.paymentStatus || 'Pending'})</div>
              <div style="display: table-cell; width: 33%;"><strong>From – Pickup Location:</strong> ${r1}</div>
              <div style="display: table-cell; width: 34%;"><strong>Via / To:</strong> ${r2} / ${r3}</div>
            </div>
            ${order.adminNotes ? `<div style="margin-top: 6px;"><strong>Admin Notes:</strong> ${order.adminNotes}</div>` : ''}
          </div>

          <div class="footer">
            Generated on ${new Date().toLocaleString()} &bull; Zudo Multi-Vendor Platform &bull; System Generated A4 Order Receipt
          </div>
        </div>
      </body>
      </html>
    `;

    doc.write(htmlContent);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2000);
    }, 500);
  };

  const printManifest = (order) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();

    const itemsHtml = order.items.map((item, index) => `
      <tr>
        <td style="text-align: center; border: 1px solid #e2e8f0; padding: 4px;">${index + 1}</td>
        <td style="border: 1px solid #e2e8f0; padding: 4px;">
          <div style="font-weight: 600;">${item.name}</div>
        </td>
        <td style="text-align: center; border: 1px solid #e2e8f0; padding: 4px;">${item.quantity}</td>
        <td style="text-align: right; border: 1px solid #e2e8f0; padding: 4px;">₹${Number(item.price || 0).toFixed(2)}</td>
        <td style="text-align: right; border: 1px solid #e2e8f0; padding: 4px;">₹${Number((item.price || 0) * (item.quantity || 0)).toFixed(2)}</td>
      </tr>
    `).join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Manifest #${String(orders.length - (orders.findIndex(o => o._id === order._id) === -1 ? 0 : orders.findIndex(o => o._id === order._id))).padStart(2, '0')}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap');
          @page {
            size: A5 portrait;
            margin: 6mm;
          }
          body {
            font-family: 'Outfit', 'Inter', sans-serif;
            color: #1e293b;
            background: #fff;
            margin: 0;
            padding: 0;
            font-size: 11px;
            line-height: 1.3;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .manifest-container {
            width: 100%;
            max-width: 100%;
            box-sizing: border-box;
          }
          .header-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 6px;
          }
          .brand-title {
            font-size: 20px;
            font-weight: 800;
            color: #6366f1;
            letter-spacing: -0.5px;
            margin: 0;
          }
          .brand-subtitle {
            font-size: 8px;
            color: #64748b;
            margin: 0;
            text-transform: uppercase;
            font-weight: 700;
            letter-spacing: 0.5px;
          }
          .manifest-badge {
            background: #0f172a;
            color: #ffffff;
            font-size: 10px;
            font-weight: 700;
            padding: 4px 8px;
            border-radius: 4px;
            text-align: center;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .divider {
            height: 1px;
            background: #e2e8f0;
            margin: 6px 0;
          }
          .info-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 6px;
            margin-bottom: 6px;
          }
          .info-box {
            border: 1px solid #e2e8f0;
            border-radius: 6px;
            padding: 6px 8px;
            background: #f8fafc;
          }
          .info-title {
            font-size: 8px;
            color: #64748b;
            font-weight: 700;
            text-transform: uppercase;
            margin-bottom: 2px;
          }
          .info-value {
            font-size: 10px;
            font-weight: 600;
            color: #0f172a;
          }
          .info-subvalue {
            font-size: 9px;
            color: #475569;
            margin-top: 1px;
          }
          .items-table {
            width: 100%;
            border-collapse: collapse;
            margin: 6px 0;
          }
          .items-table th {
            background: #f1f5f9;
            color: #475569;
            font-size: 8px;
            font-weight: 700;
            text-transform: uppercase;
            padding: 4px 6px;
            border: 1px solid #e2e8f0;
            text-align: left;
          }
          .text-right {
            text-align: right !important;
          }
          .text-center {
            text-align: center !important;
          }
          .total-row {
            font-weight: 700;
            background: #f8fafc;
          }
          .total-row td {
            border-top: 1.5px solid #cbd5e1;
            font-size: 11px;
            color: #0f172a;
          }
          .signatures {
            display: grid;
            grid-template-columns: 1fr 1fr 1fr;
            gap: 10px;
            margin-top: 12px;
          }
          .signature-box {
            border-top: 1px dashed #cbd5e1;
            text-align: center;
            padding-top: 4px;
            font-size: 8px;
            color: #64748b;
            font-weight: 600;
            text-transform: uppercase;
          }
        </style>
      </head>
      <body>
        <div class="manifest-container">
          <table class="header-table">
            <tr>
              <td>
                <h1 class="brand-title">ZUDO</h1>
                <p class="brand-subtitle">Hyperlocal B2B & B2C Logistics</p>
              </td>
              <td class="text-right" style="vertical-align: top;">
                <div class="manifest-badge" style="display: inline-block;">DELIVERY MANIFEST</div>
              </td>
            </tr>
          </table>
          
          <div class="divider"></div>
          
          <div class="info-grid">
            <div class="info-box">
              <div class="info-title">Manifest Metadata</div>
              <table style="width: 100%; font-size: 9px; border-collapse: collapse;">
                <tr>
                  <td style="color: #64748b; width: 45%;">Order Ref:</td>
                  <td class="info-value">#${order._id.toUpperCase()}</td>
                </tr>
                <tr>
                  <td style="color: #64748b;">Date & Time:</td>
                  <td class="info-value">${new Date(order.createdAt).toLocaleString()}</td>
                </tr>
                <tr>
                  <td style="color: #64748b;">Fulfillment:</td>
                  <td class="info-value"><span style="color: ${(order.userId?.role || 'b2c') === 'b2b' ? '#6366f1' : '#ec4899'}; font-weight: 700;">${(order.userId?.role || 'b2c').toUpperCase()} Segment</span></td>
                </tr>
                <tr>
                  <td style="color: #64748b;">Delivery Slot:</td>
                  <td class="info-value">${order.deliverySlot && order.deliverySlot.startTime ? `${order.deliverySlot.startTime} ${order.deliverySlot.endTime && order.deliverySlot.endTime !== '*' ? '- ' + order.deliverySlot.endTime : ''}` : 'N/A'}</td>
                </tr>
                <tr>
                  <td style="color: #64748b;">Payment Mode:</td>
                  <td class="info-value">${order.paymentMethod} (${order.paymentStatus === 'Completed' ? 'PAID' : 'COD/PENDING'})</td>
                </tr>
              </table>
            </div>
            
            <div class="info-box">
              <div class="info-title">Company / Delivery Consignee</div>
              <div class="info-value">${getOrderCompanyName(order)}</div>
              <div class="info-subvalue">📞 ${order.shippingAddress.phone}</div>
              <div class="info-subvalue" style="margin-top: 3px; font-size: 8px; line-height: 1.2;">📍 ${order.shippingAddress.address}, ${order.shippingAddress.city}</div>
            </div>
          </div>

          <div class="info-grid" style="grid-template-columns: 1fr 1fr;">
            <div class="info-box" style="padding: 4px 8px;">
              <div class="info-title">Assigned Courier</div>
              <div style="font-size: 9px; font-weight: 600;">${order.driverId?.name || 'Unassigned Logistics Agent'}</div>
              ${order.driverId?.phone ? '<div style="font-size: 8px; color: #64748b;">📞 ' + order.driverId.phone + '</div>' : ''}
            </div>
            <div class="info-box" style="padding: 4px 8px;">
              <div class="info-title">Assigned Cash Collector</div>
              <div style="font-size: 9px; font-weight: 600;">${order.cashPersonId?.name || 'Unassigned Cash Agent'}</div>
              ${order.cashPersonId?.phone ? '<div style="font-size: 8px; color: #64748b;">📞 ' + order.cashPersonId.phone + '</div>' : ''}
            </div>
          </div>

          <table class="items-table">
            <thead>
              <tr>
                <th style="width: 5%; text-align: center;">#</th>
                <th style="width: 55%;">Product Specification</th>
                <th style="width: 10%; text-align: center;">Qty</th>
                <th style="width: 15%; text-align: right;">Unit Price</th>
                <th style="width: 15%; text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
              <tr class="total-row">
                <td colspan="3" style="border: none; background: transparent;"></td>
                <td style="text-align: right; border: 1px solid #e2e8f0; padding: 4px;">Grand Total:</td>
                <td style="text-align: right; border: 1px solid #e2e8f0; padding: 4px; font-weight: 800; color: #6366f1;">₹${Number(order.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
              </tr>
            </tbody>
          </table>
          
          <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 10px;">
            <div style="display: flex; gap: 10px; align-items: flex-end; flex-wrap: wrap;">
              ${(() => {
        const adminQrHtml = adminUpiQrUrl ? `
                <div style="display: flex; gap: 8px; align-items: center; border: 1px solid #e2e8f0; padding: 4px; border-radius: 6px;">
                  <img src="${getImageUrl(adminUpiQrUrl)}" alt="Admin QR" style="width: 50px; height: 50px; object-fit: contain; border-radius: 4px; background: #fff;" />
                  <div style="display: flex; flex-direction: column;">
                    <span style="font-size: 8px; font-weight: 700; color: #64748b; text-transform: uppercase;">Admin QR</span>
                    <span style="font-size: 10px; font-weight: 700; color: #0f172a;">Scan to Pay</span>
                  </div>
                </div>
              ` : `
                <div style="font-size: 9px; color: #64748b; font-weight: 600; padding-bottom: 4px;">Admin QR: Not Available</div>
              `;

        const escHtml = (val) => String(val || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const sellerBanks = getOrderSellersBankDetails(order).filter((s) => s.hasBankDetails);
        const sellerBankHtml = sellerBanks.length > 0 ? sellerBanks.map((sb) => `
                <div style="border: 1px solid #e2e8f0; padding: 6px 8px; border-radius: 6px; font-size: 9px; line-height: 1.4;">
                  <div style="font-size: 8px; font-weight: 700; color: #64748b; text-transform: uppercase; margin-bottom: 2px;">Seller Bank Details${sellerBanks.length > 1 ? ` • ${escHtml(sb.sellerName)}` : ''}</div>
                  <div><strong>Holder:</strong> ${escHtml(sb.accountHolderName || 'N/A')} | <strong>Branch:</strong> ${escHtml(sb.branchName || 'N/A')}</div>
                  <div><strong>A/C:</strong> <span style="font-family: monospace;">${escHtml(sb.accountNumber || 'N/A')}</span> | <strong>IFSC:</strong> <span style="font-family: monospace;">${escHtml(sb.ifscCode || 'N/A')}</span></div>
                </div>
              `).join('') : `
                <div style="font-size: 9px; color: #64748b; font-weight: 600; padding-bottom: 4px;">Seller Bank Details: Not Available</div>
              `;

        return `${adminQrHtml}${sellerBankHtml}`;
      })()}
            </div>
            <div class="signatures" style="margin-top: 0; width: auto; flex: 1; display: flex; justify-content: flex-end; gap: 10px;">
              <div class="signature-box" style="margin-top: 0; min-width: 80px;">Security Verification</div>
              <div class="signature-box" style="margin-top: 0; min-width: 80px;">Logistics Handover</div>
              <div class="signature-box" style="margin-top: 0; min-width: 80px;">Consignee Stamp/Sign</div>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

    doc.write(htmlContent);
    doc.close();

    iframe.contentWindow.focus();
    setTimeout(() => {
      iframe.contentWindow.print();
      document.body.removeChild(iframe);
    }, 500);
  };

  const printTodayManifest = () => {
    const today = new Date();

    // Filter orders created today (local calendar date)
    let todayOrders = orders.filter(order => {
      const orderDate = new Date(order.createdAt);
      return orderDate.toDateString() === today.toDateString();
    });

    // Fallback: If no orders are found for today's date, fetch orders created in the last 24 hours
    if (todayOrders.length === 0) {
      todayOrders = orders.filter(order => {
        const orderDate = new Date(order.createdAt);
        const diffDays = (today - orderDate) / (1000 * 60 * 60 * 24);
        return diffDays <= 1;
      });
    }

    if (todayOrders.length === 0) {
      toast.error("No orders found for today to generate manifest.");
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();

    // Map each order to its own separate A5 sheet
    const pagesHtml = todayOrders.map((order, index) => {
      const pageBreakClass = index > 0 ? 'page-break' : '';

      const itemsHtml = order.items.map(item => `
        <tr>
          <td style="border: 1px solid #e2e8f0; padding: 4px 6px; font-size: 9.5px; font-weight: 600; color: #0f172a;">${item.name}</td>
          <td style="border: 1px solid #e2e8f0; padding: 4px 6px; font-size: 9.5px; font-weight: 700; text-align: center; color: #0f172a;">${item.quantity}</td>
        </tr>
      `).join('');

      return `
        <div class="manifest-container ${pageBreakClass}" style="padding-top: 10px;">
          <table class="header-table">
            <tr>
              <td>
                <h1 class="brand-title">ZUDO</h1>
                <p class="brand-subtitle">Hyperlocal B2B & B2C Logistics</p>
              </td>
              <td class="text-right" style="vertical-align: top;">
                <div class="manifest-badge" style="display: inline-block;">DELIVERY MANIFEST</div>
                <div style="font-size: 8px; color: #64748b; margin-top: 2px;">Order ${index + 1} of ${todayOrders.length}</div>
              </td>
            </tr>
          </table>
          
          <div class="divider"></div>
          
          <div class="info-grid">
            <div class="info-box">
              <div class="info-title">Manifest Metadata</div>
              <table style="width: 100%; font-size: 9px; border-collapse: collapse;">
                <tr>
                  <td style="color: #64748b; width: 45%;">Order Ref:</td>
                  <td class="info-value">#${order._id.toUpperCase()}</td>
                </tr>
                <tr>
                  <td style="color: #64748b;">Date & Time:</td>
                  <td class="info-value">${new Date(order.createdAt).toLocaleString()}</td>
                </tr>
                <tr>
                  <td style="color: #64748b;">Fulfillment:</td>
                  <td class="info-value"><span style="color: ${(order.userId?.role || 'b2c') === 'b2b' ? '#6366f1' : '#ec4899'}; font-weight: 700;">${(order.userId?.role || 'b2c').toUpperCase()} Segment</span></td>
                </tr>
                <tr>
                  <td style="color: #64748b;">Delivery Slot:</td>
                  <td class="info-value">${order.deliverySlot && order.deliverySlot.startTime ? `${order.deliverySlot.startTime} ${order.deliverySlot.endTime && order.deliverySlot.endTime !== '*' ? '- ' + order.deliverySlot.endTime : ''}` : 'N/A'}</td>
                </tr>
                <tr>
                  <td style="color: #64748b;">Payment Mode:</td>
                  <td class="info-value">${order.paymentMethod} (${order.paymentStatus === 'Completed' ? 'PAID' : 'COD/PENDING'})</td>
                </tr>
              </table>
            </div>
            
            <div class="info-box">
              <div class="info-title">Company / Delivery Consignee</div>
              <div class="info-value">${getOrderCompanyName(order)}</div>
              <div class="info-subvalue">📞 ${order.shippingAddress.phone}</div>
              <div class="info-subvalue" style="margin-top: 3px; font-size: 8px; line-height: 1.2;">📍 ${order.shippingAddress.address}, ${order.shippingAddress.city}</div>
            </div>
          </div>

          <div class="info-grid" style="grid-template-columns: 1fr 1fr; margin-bottom: 10px;">
            <div class="info-box" style="padding: 6px 8px;">
              <div class="info-title">Assigned Courier</div>
              <div style="font-size: 9px; font-weight: 600;">${order.driverId?.name || 'Unassigned Logistics Agent'}</div>
              ${order.driverId?.phone ? '<div style="font-size: 8px; color: #64748b;">📞 ' + order.driverId.phone + '</div>' : ''}
            </div>
            <div class="info-box" style="padding: 6px 8px;">
              <div class="info-title">Assigned Cash Collector</div>
              <div style="font-size: 9px; font-weight: 600;">${order.cashPersonId?.name || 'Unassigned Cash Agent'}</div>
              ${order.cashPersonId?.phone ? '<div style="font-size: 8px; color: #64748b;">📞 ' + order.cashPersonId.phone + '</div>' : ''}
            </div>
          </div>

          <!-- Items Table (Product Name and Qty Only) -->
          <table class="items-table">
            <thead>
              <tr>
                <th style="width: 80%;">Product Specification</th>
                <th style="width: 20%; text-align: center;">Qty</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>

          <div class="info-box" style="padding: 8px 12px; background: rgba(99, 102, 241, 0.03); border: 1.5px solid rgba(99, 102, 241, 0.15); display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
            <span style="font-size: 10px; font-weight: 700; color: #475569; text-transform: uppercase;">Total Shipment Amount:</span>
            <span style="font-size: 15px; font-weight: 800; color: #6366f1;">₹${Number(order.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
          </div>
          
          <div class="signatures" style="margin-top: 24px;">
            <div class="signature-box">Security Verification</div>
            <div class="signature-box">Logistics Handover</div>
            <div class="signature-box">Consignee Stamp/Sign</div>
          </div>
        </div>
      `;
    }).join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Daily Dispatch Manifest - ${today.toLocaleDateString()}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&display=swap');
          @page {
            size: A5 portrait;
            margin: 6mm;
          }
          body {
            font-family: 'Outfit', 'Inter', sans-serif;
            color: #1e293b;
            background: #fff;
            margin: 0;
            padding: 0;
            font-size: 10px;
            line-height: 1.3;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .page-break {
            page-break-before: always;
          }
          .manifest-container {
            width: 100%;
            max-width: 100%;
            box-sizing: border-box;
          }
          .header-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 6px;
          }
          .brand-title {
            font-size: 22px;
            font-weight: 800;
            color: #6366f1;
            letter-spacing: -0.5px;
            margin: 0;
          }
          .brand-subtitle {
            font-size: 8px;
            color: #64748b;
            margin: 0;
            text-transform: uppercase;
            font-weight: 700;
            letter-spacing: 0.5px;
          }
          .manifest-badge {
            background: #0f172a;
            color: #ffffff;
            font-size: 9px;
            font-weight: 700;
            padding: 4px 8px;
            border-radius: 4px;
            text-align: center;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .divider {
            height: 1px;
            background: #e2e8f0;
            margin: 6px 0;
          }
          .info-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 6px;
            margin-bottom: 6px;
          }
          .info-box {
            border: 1px solid #e2e8f0;
            border-radius: 6px;
            padding: 6px 8px;
            background: #f8fafc;
          }
          .info-title {
            font-size: 8px;
            color: #64748b;
            font-weight: 700;
            text-transform: uppercase;
            margin-bottom: 2px;
          }
          .info-value {
            font-size: 10px;
            font-weight: 600;
            color: #0f172a;
          }
          .info-subvalue {
            font-size: 9px;
            color: #475569;
            margin-top: 1px;
          }
          .items-table {
            width: 100%;
            border-collapse: collapse;
            margin: 8px 0 10px;
          }
          .items-table th {
            background: #f1f5f9;
            color: #475569;
            font-size: 8px;
            font-weight: 700;
            text-transform: uppercase;
            padding: 4px 6px;
            border: 1px solid #e2e8f0;
            text-align: left;
          }
          .items-table td {
            border: 1px solid #e2e8f0;
            padding: 4px 6px;
            font-size: 9px;
          }
          .signatures {
            display: grid;
            grid-template-columns: 1fr 1fr 1fr;
            gap: 10px;
            margin-top: 24px;
          }
          .signature-box {
            border-top: 1px dashed #cbd5e1;
            text-align: center;
            padding-top: 4px;
            font-size: 8px;
            color: #64748b;
            font-weight: 600;
            text-transform: uppercase;
          }
        </style>
      </head>
      <body>
        ${pagesHtml}
      </body>
      </html>
    `;

    doc.write(htmlContent);
    doc.close();

    iframe.contentWindow.focus();
    setTimeout(() => {
      iframe.contentWindow.print();
      document.body.removeChild(iframe);
    }, 500);
  };

  const getStatusBadge = (status, returnStatus) => {
    if (returnStatus && returnStatus !== 'None') {
      const style = getOrderStatusStyle(returnStatus);
      const text = style.label || (String(returnStatus).toLowerCase().startsWith('return') ? returnStatus : `Return ${returnStatus}`);
      return (
        <span style={{ padding: '4px 12px', borderRadius: '20px', fontSize: '11px', fontWeight: 700, background: style.bg, color: style.color, border: `1px solid ${style.border}` }}>
          {text}
        </span>
      );
    }

    const style = getOrderStatusStyle(status);
    return (
      <span style={{ padding: '4px 12px', borderRadius: '20px', fontSize: '11px', fontWeight: 700, background: style.bg, color: style.color, border: `1px solid ${style.border}`, textTransform: 'uppercase' }}>
        {status}
      </span>
    );
  };

  const getOrderPaymentStatus = (order) => {
    const method = String(order?.paymentMethod || 'COD').toLowerCase();
    const payStatus = String(order?.paymentStatus || 'Pending').toLowerCase();
    const codStatus = String(order?.codCollectionStatus || '').toLowerCase();
    const isPaid = payStatus === 'completed' || payStatus === 'paid' || codStatus === 'collected' || codStatus === 'verified';
    if (!isPaid) return 'Pending';
    const isCash = method === 'cod' || method.includes('cash') || codStatus === 'collected' || codStatus === 'verified';
    return isCash ? 'Cash' : 'Online';
  };

  const filteredOrders = orders.filter(order => {
    const statusMatch = activeTab === 'All'
      ? true
      : activeTab === 'Returns'
        ? (order.returnStatus && order.returnStatus !== 'None') || (order.items && order.items.some(i => i.returnStatus && i.returnStatus !== 'None')) || hasPendingReturn(order) || (order.orderStatus || '').toLowerCase().includes('return')
        : order.orderStatus === activeTab;

    const typeMatch = activeType === 'All' || (order.userId?.role || 'b2c').toUpperCase() === activeType;

    let dateMatch = true;
    if (dateFilter) {
      // Compare local date strings by ignoring time
      const orderDate = new Date(order.createdAt).toLocaleDateString('en-CA'); // YYYY-MM-DD
      dateMatch = orderDate === dateFilter;
    }

    let paymentMatch = true;
    if (paymentFilter !== 'All') {
      const method = String(order.paymentMethod || 'COD').toLowerCase();
      const isCod = method === 'cod' || method.includes('cash');
      const computedStatus = getOrderPaymentStatus(order);
      if (paymentFilter === 'COD') paymentMatch = isCod;
      else if (paymentFilter === 'Online') paymentMatch = computedStatus === 'Online';
      else if (paymentFilter === 'Cash') paymentMatch = computedStatus === 'Cash';
      else if (paymentFilter === 'Pending') paymentMatch = computedStatus === 'Pending';
    }

    return statusMatch && typeMatch && dateMatch && paymentMatch;
  });

  useEffect(() => {
    updateFloatingScrollbar();
    const rafId = requestAnimationFrame(updateFloatingScrollbar);
    document.addEventListener('scroll', updateFloatingScrollbar, { passive: true, capture: true });
    window.addEventListener('resize', updateFloatingScrollbar);

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined' && tableScrollRef.current) {
      resizeObserver = new ResizeObserver(updateFloatingScrollbar);
      resizeObserver.observe(tableScrollRef.current);
      if (tableScrollRef.current.firstElementChild) {
        resizeObserver.observe(tableScrollRef.current.firstElementChild);
      }
    }

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('scroll', updateFloatingScrollbar, true);
      window.removeEventListener('resize', updateFloatingScrollbar);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [updateFloatingScrollbar, loading, orders.length, filteredOrders.length, activeTab, activeType, dateFilter, paymentFilter, viewMode, isMobile]);

  if (loading) return (
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '60vh', gap: '16px' }}>
      <Loader2 className="animate-spin" style={{ color: 'var(--primary)' }} size={40} />
      <div style={{ color: 'var(--text-dim)', fontWeight: 500 }}>Fetching Live Orders...</div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? '20px' : '32px', width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
      {/* Header & Main Filters */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'flex-start', flexWrap: 'wrap', gap: '16px', width: '100%' }}>
        <div>
          <h1 style={{ fontSize: isMobile ? '22px' : '28px', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>Order Command Center</h1>
          <p style={{ fontSize: isMobile ? '12px' : '14px', color: 'var(--text-dim)', marginTop: '4px' }}>Unified B2B & B2C fulfillment management</p>
        </div>

        <div style={{
          display: 'flex',
          gap: '10px',
          flexWrap: 'wrap',
          alignItems: 'center',
          width: isMobile ? '100%' : 'auto'
        }}>
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-primary"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
              border: 'none',
              color: '#ffffff',
              flex: isMobile ? '1 1 100%' : 'none',
              padding: isMobile ? '12px 16px' : '10px 18px',
              fontSize: '13px'
            }}
          >
            <Plus size={18} /> Create Order
          </button>

          <button
            onClick={handleRefresh}
            className="btn-primary"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              flex: isMobile ? '1 1 calc(50% - 6px)' : 'none',
              padding: '9px 14px',
              fontSize: '13px'
            }}
          >
            <RefreshCcw size={16} /> Refresh
          </button>

          <button
            onClick={exportOrders}
            className="btn-primary"
            style={{
              background: 'var(--card-bg)',
              color: 'var(--text-main)',
              border: '1px solid var(--glass-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              flex: isMobile ? '1 1 calc(50% - 6px)' : 'none',
              padding: '9px 14px',
              fontSize: '13px'
            }}
          >
            <Download size={16} /> Export
          </button>

          <div style={{
            display: 'flex',
            gap: '4px',
            background: 'var(--glass-bg)',
            padding: '4px',
            borderRadius: '12px',
            border: '1px solid var(--glass-border)',
            width: isMobile ? '100%' : 'auto'
          }}>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              style={{
                flex: isMobile ? 1 : 'none',
                padding: '8px 12px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                background: viewMode === 'table' ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'transparent',
                color: viewMode === 'table' ? '#ffffff' : 'var(--text-dim)',
                boxShadow: viewMode === 'table' ? '0 2px 8px rgba(99, 102, 241, 0.3)' : 'none',
                transition: 'all 0.2s'
              }}
              title="Table View (with Drivers & Route Columns)"
            >
              <Table size={14} /> Table View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              style={{
                flex: isMobile ? 1 : 'none',
                padding: '8px 12px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                background: viewMode === 'cards' ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'transparent',
                color: viewMode === 'cards' ? '#ffffff' : 'var(--text-dim)',
                boxShadow: viewMode === 'cards' ? '0 2px 8px rgba(99, 102, 241, 0.3)' : 'none',
                transition: 'all 0.2s'
              }}
              title="Card View"
            >
              <LayoutGrid size={14} /> Cards View
            </button>
          </div>
        </div>
      </div>

      {/* Status Tabs Slider */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
        <button
          type="button"
          onClick={() => scrollStatusTabs('left')}
          aria-label="Scroll statuses left"
          style={{
            width: '32px',
            height: '32px',
            minWidth: '32px',
            borderRadius: '10px',
            border: '1px solid var(--glass-border)',
            background: 'var(--card-bg)',
            color: 'var(--text-main)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
            boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
          }}
          title="Slide left"
        >
          <ChevronLeft size={16} />
        </button>

        <div
          ref={statusTabsRef}
          className="custom-scrollbar"
          style={{
            display: 'flex',
            gap: '8px',
            background: 'var(--glass-bg)',
            padding: '6px',
            borderRadius: '16px',
            border: '1px solid var(--glass-border)',
            overflowX: 'auto',
            flex: 1,
            minWidth: 0,
            boxSizing: 'border-box',
            WebkitOverflowScrolling: 'touch',
            scrollBehavior: 'smooth'
          }}
        >
          {statuses.map(status => (
            <button
              key={status}
              data-active-tab={activeTab === status ? 'true' : 'false'}
              onClick={() => {
                setActiveTab(status);
              }}
              style={{
                padding: isMobile ? '8px 14px' : '10px 20px',
                borderRadius: '10px',
                fontSize: isMobile ? '12px' : '13px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: activeTab === status ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'transparent',
                color: activeTab === status ? '#ffffff' : 'var(--text-dim)',
                boxShadow: activeTab === status ? '0 2px 8px rgba(99, 102, 241, 0.3)' : 'none',
                whiteSpace: 'nowrap',
                transition: '0.2s',
                flexShrink: 0
              }}
            >
              {status}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => scrollStatusTabs('right')}
          aria-label="Scroll statuses right"
          style={{
            width: '32px',
            height: '32px',
            minWidth: '32px',
            borderRadius: '10px',
            border: '1px solid var(--glass-border)',
            background: 'var(--card-bg)',
            color: 'var(--text-main)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
            boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
          }}
          title="Slide right"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {/* Secondary Filters: Type & Split Stats */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', width: '100%' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', width: isMobile ? '100%' : 'auto' }}>
          {(!user.targetSegment || user.targetSegment === 'Both') && (
            <div style={{
              display: 'flex',
              gap: '6px',
              width: isMobile ? '100%' : 'auto',
              overflowX: isMobile ? 'auto' : 'visible'
            }}>
              {['All', 'B2B', 'B2C'].map(type => (
                <button
                  key={type}
                  onClick={() => setActiveType(type)}
                  style={{
                    flex: isMobile ? 1 : 'none',
                    padding: isMobile ? '8px 10px' : '8px 20px',
                    borderRadius: '10px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: activeType === type ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'var(--glass-bg)',
                    color: activeType === type ? '#ffffff' : 'var(--text-dim)',
                    border: activeType === type ? '1px solid transparent' : '1px solid var(--glass-border)',
                    boxShadow: activeType === type ? '0 2px 8px rgba(99, 102, 241, 0.3)' : 'none',
                    whiteSpace: 'nowrap',
                    textAlign: 'center'
                  }}
                >
                  {type === 'All' ? 'Combined View' : `${type} Segment`}
                </button>
              ))}
            </div>
          )}

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            width: isMobile ? '100%' : 'auto',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: isMobile ? '1 1 auto' : 'none' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Date:</span>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: 'var(--glass-bg)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--glass-border)',
                  outline: 'none',
                  flex: isMobile ? 1 : 'none'
                }}
              />
              {dateFilter && (
                <button
                  onClick={() => setDateFilter('')}
                  style={{
                    background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}
                  title="Clear Date"
                >
                  <XCircle size={16} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: isMobile ? '1 1 auto' : 'none' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Payment:</span>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                aria-label="Filter orders by payment"
                style={{
                  padding: '8px 12px',
                  borderRadius: '10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: 'var(--glass-bg)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--glass-border)',
                  outline: 'none',
                  flex: isMobile ? 1 : 'none'
                }}
              >
                <option value="All" style={{ background: 'var(--card-bg)', color: 'var(--text-main)' }}>All Payments</option>
                <option value="Pending" style={{ background: 'var(--card-bg)', color: 'var(--text-main)' }}>Pending</option>
                <option value="Online" style={{ background: 'var(--card-bg)', color: 'var(--text-main)' }}>Online</option>
                <option value="Cash" style={{ background: 'var(--card-bg)', color: 'var(--text-main)' }}>Cash</option>
                <option value="COD" style={{ background: 'var(--card-bg)', color: 'var(--text-main)' }}>COD (All)</option>
              </select>
              {paymentFilter !== 'All' && (
                <button
                  onClick={() => setPaymentFilter('All')}
                  style={{
                    background: 'transparent', border: 'none', color: 'var(--text-dim)', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}
                  title="Clear Payment Filter"
                >
                  <XCircle size={16} />
                </button>
              )}
            </div>

            <button
              onClick={printTodayManifest}
              style={{
                flex: isMobile ? '1 1 auto' : 'none',
                padding: '8px 16px',
                borderRadius: '10px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                background: 'var(--glass-bg)',
                color: 'var(--text-main)',
                border: '1px solid var(--glass-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                transition: 'all 0.2s',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)'
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.borderColor = 'var(--primary)';
                e.currentTarget.style.background = 'rgba(99, 102, 241, 0.05)';
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.borderColor = 'var(--glass-border)';
                e.currentTarget.style.background = 'var(--glass-bg)';
              }}
            >
              <Printer size={14} style={{ color: 'var(--primary)' }} />
              Manifest
            </button>
          </div>
        </div>
      </div>

      {/* Orders List */}
      {viewMode === 'table' ? (
        <>
        <div className="glass-card no-hover-lift" style={{ borderRadius: '24px', overflow: 'hidden', width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
          {isMobile && (
            <div style={{
              padding: '8px 16px',
              background: 'rgba(99, 102, 241, 0.08)',
              color: 'var(--primary)',
              fontSize: '11px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              💡 Swipe horizontally on the table to see full order routes and driver details
            </div>
          )}
          {filteredOrders.length === 0 ? (
            <div style={{ padding: '80px', textAlign: 'center' }}>
              <Package size={48} style={{ margin: '0 auto 16px', opacity: 0.2 }} />
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-dim)' }}>No orders match the selected criteria</h3>
            </div>
          ) : (
            <>
              {floatingBarState.hasOverflow && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 16px',
                  borderBottom: '1px solid var(--glass-border)',
                  background: 'var(--card-bg)'
                }}>
                  <button
                    type="button"
                    onClick={() => scrollTableSideways('left')}
                    aria-label="Scroll orders table left"
                    title="Scroll Left"
                    style={{
                      width: '28px',
                      height: '28px',
                      minWidth: '28px',
                      borderRadius: '8px',
                      border: '1px solid var(--glass-border)',
                      background: 'var(--glass-bg)',
                      color: 'var(--text-main)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <div
                    ref={topScrollRef}
                    onScroll={handleTopScroll}
                    className="orders-hscroll"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      overflowX: 'auto',
                      overflowY: 'hidden',
                      height: '12px'
                    }}
                  >
                    <div style={{ width: `${floatingBarState.scrollWidth}px`, height: '1px' }} />
                  </div>
                  <button
                    type="button"
                    onClick={() => scrollTableSideways('right')}
                    aria-label="Scroll orders table right"
                    title="Scroll Right"
                    style={{
                      width: '28px',
                      height: '28px',
                      minWidth: '28px',
                      borderRadius: '8px',
                      border: '1px solid var(--glass-border)',
                      background: 'var(--glass-bg)',
                      color: 'var(--text-main)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}
              <div
                ref={tableScrollRef}
                onScroll={handleTableScroll}
                style={{ overflowX: 'auto', width: '100%', maxWidth: '100%', minWidth: 0, WebkitOverflowScrolling: 'touch' }}
                className="orders-hscroll"
              >
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '1180px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--glass-border)', background: 'var(--card-bg)' }}>
                    <th style={{ padding: '16px 20px', color: 'var(--text-dim)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Order Ref</th>
                    <th style={{ padding: '16px 20px', color: 'var(--text-dim)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>SNB ID</th>
                    <th style={{ padding: '16px 20px', color: 'var(--text-dim)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Company & Destination</th>
                    <th style={{ padding: '16px 20px', color: 'var(--text-dim)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Drivers</th>
                    <th style={{ padding: '16px 20px', color: 'var(--text-dim)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Cash Collector</th>
                    <th style={{ padding: '16px 20px', color: 'var(--text-dim)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>From – Pickup Location</th>
                    <th style={{ padding: '16px 20px', color: 'var(--text-dim)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Via – Transit Location (Optional)</th>
                    <th style={{ padding: '16px 20px', color: 'var(--text-dim)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>To – Delivery Location</th>
                    <th style={{ padding: '16px 20px', color: 'var(--text-dim)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Total & Status</th>
                    <th style={{ padding: '16px 20px', color: 'var(--text-dim)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase' }}>Payment Status</th>
                    <th style={{ padding: '16px 20px', color: 'var(--text-dim)', fontWeight: 700, fontSize: '11px', textTransform: 'uppercase', textAlign: 'right', minWidth: '180px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((order, index) => {
                    const isReturn = (order.returnStatus === 'Approved') || (order.items && order.items.some(i => ['Return Approved', 'Picked Up from Customer', 'Returned to Seller'].includes(i.returnStatus)));
                    const dInfo = getDriverDetails(isReturn ? order.returnDriverId : order.driverId);
                    const journeyState = getOrderJourneyState(order);
                    const r1Val = getRoute1(order, orderRoutes);
                    const r2Val = getRoute2(order, orderRoutes);
                    const r3Val = getRoute3(order, orderRoutes);

                    return (
                      <tr
                        key={order._id}
                        style={{ borderBottom: '1px solid var(--glass-border)', transition: 'background 0.2s' }}
                        onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                        onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                      >
                        {/* Order Ref */}
                        <td style={{ padding: '16px 20px', verticalAlign: 'top' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span
                                title={`Order ID: ${order._id}`}
                                style={{ fontWeight: 800, fontSize: '13px', color: 'var(--text-main)', fontFamily: 'monospace' }}
                              >
                                #{index + 1}
                              </span>
                              <span style={{
                                fontSize: '9px', fontWeight: 800,
                                color: (order.userId?.role || 'b2c') === 'b2b' ? 'var(--primary)' : '#ec4899',
                                background: (order.userId?.role || 'b2c') === 'b2b' ? 'rgba(99, 102, 241, 0.1)' : 'rgba(236, 72, 153, 0.1)',
                                padding: '1px 6px', borderRadius: '4px', textTransform: 'uppercase'
                              }}>
                                {(order.userId?.role || 'b2c').toUpperCase()}
                              </span>
                            </div>
                            <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                              {new Date(order.createdAt).toLocaleDateString()}
                            </span>
                            {order.deliverySlot?.startTime && (
                              <span style={{ fontSize: '10px', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Clock size={10} /> {order.deliverySlot.startTime}{order.deliverySlot.endTime && order.deliverySlot.endTime !== '*' ? ` - ${order.deliverySlot.endTime}` : ''}
                              </span>
                            )}
                            {(() => {
                              const blrInfo = getBangaloreOrderDeliveryInfo(order, localStorage.getItem('zudo_admin_db_name') || '');
                              if (!blrInfo) return null;
                              return (
                                <span
                                  title={blrInfo.message || blrInfo.dayLabel}
                                  style={{
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    color: blrInfo.isSameDay ? '#059669' : '#d97706',
                                    background: blrInfo.isSameDay ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.12)',
                                    padding: '2px 6px',
                                    borderRadius: '5px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    width: 'fit-content'
                                  }}
                                >
                                  <Calendar size={10} />
                                  {blrInfo.dateDisplay} ({blrInfo.isSameDay ? 'Same Day' : 'Next Day'})
                                </span>
                              );
                            })()}
                          </div>
                        </td>

                        {/* SNB ID */}
                        <td style={{ padding: '16px 20px', verticalAlign: 'top' }}>
                          <span
                            title={`Order ID: ${order._id}`}
                            style={{
                              fontWeight: 800,
                              fontSize: '12.5px',
                              color: 'var(--primary)',
                              fontFamily: 'monospace',
                              background: 'rgba(99, 102, 241, 0.08)',
                              padding: '4px 10px',
                              borderRadius: '8px',
                              display: 'inline-block',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {getOrderSnbId(order)}
                          </span>
                        </td>

                        {/* Customer & Destination */}
                        <td style={{ padding: '16px 20px', verticalAlign: 'top' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '220px' }}>
                            <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--text-main)' }}>
                              {getOrderCompanyName(order)}
                            </span>
                            {order.salesAssociateName && (
                              <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                                Salesperson: {order.salesAssociateName}
                              </span>
                            )}
                            <span style={{ fontSize: '11px', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Phone size={11} /> {order.shippingAddress?.phone}
                            </span>
                            <span style={{ fontSize: '11px', color: 'var(--text-dim)', lineHeight: '1.3', whiteSpace: 'normal' }}>
                              {order.shippingAddress?.address ? `${order.shippingAddress.address}, ${order.shippingAddress.city}` : 'No address'}
                            </span>
                          </div>
                        </td>

                        {/* Drivers Column */}
                        <td style={{ padding: '16px 20px', verticalAlign: 'top' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '180px' }}>
                            {dInfo ? (
                              <div style={{ background: 'var(--card-bg)', padding: '8px 12px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                  <span style={{ fontWeight: 700, fontSize: '12px', color: 'var(--text-main)' }}>
                                    {dInfo.name}
                                  </span>
                                  {isReturn && (
                                    <span style={{ fontSize: '9px', fontWeight: 700, color: '#f59e0b', background: 'rgba(245, 158, 11, 0.15)', padding: '1px 5px', borderRadius: '4px' }}>
                                      Return
                                    </span>
                                  )}
                                </div>
                                {dInfo.vehicle && (
                                  <div style={{ marginTop: '3px' }}>
                                    <span style={{
                                      fontSize: '11px', fontWeight: 800, color: 'var(--primary)',
                                      background: 'rgba(99, 102, 241, 0.12)', padding: '2px 6px',
                                      borderRadius: '6px', fontFamily: 'monospace', letterSpacing: '0.5px'
                                    }}>
                                      🚗 {dInfo.vehicle}
                                    </span>
                                  </div>
                                )}
                                <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                                  <button
                                    onClick={() => {
                                      setSelectedOrderId(order._id);
                                      setDriverModalType(isReturn ? 'return' : 'delivery');
                                      setShowDriverModal(true);
                                    }}
                                    style={{
                                      background: 'none', border: 'none', color: 'var(--primary)',
                                      fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0
                                    }}
                                  >
                                    Change
                                  </button>
                                  <span style={{ color: 'var(--glass-border)' }}>•</span>
                                  <button
                                    onClick={() => handleTrackDriver(isReturn ? order.returnDriverId : order.driverId)}
                                    style={{
                                      background: 'none', border: 'none', color: '#22c55e',
                                      fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0,
                                      display: 'inline-flex', alignItems: 'center', gap: '3px'
                                    }}
                                  >
                                    <MapPin size={10} /> Track GPS
                                  </button>
                                </div>
                                {journeyState.showSellerButton && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenJourneyTracking(order, 'seller')}
                                    style={{
                                      marginTop: '8px',
                                      width: '100%',
                                      background: 'rgba(245, 158, 11, 0.12)',
                                      border: '1px solid rgba(245, 158, 11, 0.35)',
                                      color: '#f59e0b',
                                      padding: '5px 8px',
                                      borderRadius: '8px',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: '5px',
                                      whiteSpace: 'nowrap'
                                    }}
                                    title="View Driver to Seller live location and route"
                                  >
                                    <Store size={12} /> Driver to Seller Location
                                  </button>
                                )}
                                {journeyState.showCustomerButton && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenJourneyTracking(order, 'customer')}
                                    style={{
                                      marginTop: '8px',
                                      width: '100%',
                                      background: 'rgba(99, 102, 241, 0.12)',
                                      border: '1px solid rgba(99, 102, 241, 0.35)',
                                      color: 'var(--primary)',
                                      padding: '5px 8px',
                                      borderRadius: '8px',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      gap: '5px',
                                      whiteSpace: 'nowrap'
                                    }}
                                    title="View Driver to Customer live location and route"
                                  >
                                    <Navigation size={12} /> Driver to Customer Location
                                  </button>
                                )}
                              </div>
                            ) : (
                              <button
                                onClick={() => {
                                  setSelectedOrderId(order._id);
                                  setDriverModalType(isReturn ? 'return' : 'delivery');
                                  setShowDriverModal(true);
                                }}
                                style={{
                                  background: 'rgba(99, 102, 241, 0.1)',
                                  border: '1px solid rgba(99, 102, 241, 0.25)',
                                  color: 'var(--primary)',
                                  padding: '8px 12px',
                                  borderRadius: '10px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '6px',
                                  transition: '0.2s'
                                }}
                              >
                                <Truck size={13} /> {isReturn ? 'Assign Return Driver' : 'Assign Driver'}
                              </button>
                            )}
                          </div>
                        </td>

                        {/* Cash Collector Column */}
                        <td style={{ padding: '16px 20px', verticalAlign: 'top' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '175px' }}>
                            {(() => {
                              const ccInfo = getCashCollectorDetails(order.cashPersonId);
                              const isDelivered = order.orderStatus === 'Delivered';
                              if (ccInfo) {
                                return (
                                  <div style={{ background: 'var(--card-bg)', padding: '8px 12px', borderRadius: '12px', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                                    <div style={{ fontWeight: 700, fontSize: '12px', color: '#10b981', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                      <IndianRupee size={12} />
                                      <span>{ccInfo.name}</span>
                                    </div>
                                    {ccInfo.phone && (
                                      <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>
                                        {ccInfo.phone}
                                      </div>
                                    )}
                                    {!isDriver && order.orderStatus !== 'Cancelled' && (
                                      <div style={{ marginTop: '6px' }}>
                                        {isDelivered ? (
                                          <button
                                            onClick={() => { setSelectedOrderId(order._id); setShowCashModal(true); }}
                                            style={{
                                              background: 'none', border: 'none', color: 'var(--primary)',
                                              fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0
                                            }}
                                          >
                                            Change
                                          </button>
                                        ) : (
                                          <span style={{ fontSize: '10.5px', color: 'var(--text-dim)', display: 'block' }}>
                                            Cash Collector can be assigned only after order delivery.
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              if (!isDriver && order.orderStatus !== 'Cancelled') {
                                return (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <button
                                      disabled={!isDelivered}
                                      title={!isDelivered ? 'Cash Collector can be assigned only after order delivery.' : 'Assign Cash Collector'}
                                      onClick={() => {
                                        if (!isDelivered) return;
                                        setSelectedOrderId(order._id);
                                        setShowCashModal(true);
                                      }}
                                      style={{
                                        background: isDelivered ? 'rgba(16, 185, 129, 0.1)' : 'rgba(148, 163, 184, 0.08)',
                                        border: isDelivered ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid var(--glass-border)',
                                        color: isDelivered ? '#10b981' : 'var(--text-dim)',
                                        padding: '8px 12px',
                                        borderRadius: '10px',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        cursor: isDelivered ? 'pointer' : 'not-allowed',
                                        opacity: isDelivered ? 1 : 0.65,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '6px',
                                        transition: '0.2s'
                                      }}
                                    >
                                      <IndianRupee size={13} /> Assign Cash Collector
                                    </button>
                                    {!isDelivered && (
                                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', lineHeight: '1.3' }}>
                                        Cash Collector can be assigned only after order delivery.
                                      </span>
                                    )}
                                  </div>
                                );
                              }
                              return <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>—</span>;
                            })()}
                          </div>
                        </td>

                        {/* Route 1 */}
                        <td style={{ padding: '16px 20px', verticalAlign: 'top' }}>
                          <div style={{ minWidth: '130px' }}>
                            <div style={{ position: 'relative' }}>
                              <input
                                type="text"
                                value={r1Val}
                                onChange={(e) => updateOrderRoute(order._id, 'route1', e.target.value)}
                                style={{
                                  width: '100%',
                                  fontSize: '11px',
                                  padding: '6px 8px',
                                  borderRadius: '8px',
                                  border: '1px solid var(--glass-border)',
                                  background: 'var(--input-bg)',
                                  color: 'var(--text-main)',
                                  fontWeight: 600,
                                  transition: '0.2s border-color'
                                }}
                                title="Edit From – Pickup Location"
                                placeholder="From – Pickup Location..."
                              />
                            </div>
                            <span style={{ fontSize: '9px', color: 'var(--text-dim)', display: 'block', marginTop: '2px' }}>
                              Pickup Location
                            </span>
                          </div>
                        </td>

                        {/* Route 2 */}
                        <td style={{ padding: '16px 20px', verticalAlign: 'top' }}>
                          <div style={{ minWidth: '130px' }}>
                            <div style={{ position: 'relative' }}>
                              <input
                                type="text"
                                value={r2Val}
                                onChange={(e) => updateOrderRoute(order._id, 'route2', e.target.value)}
                                style={{
                                  width: '100%',
                                  fontSize: '11px',
                                  padding: '6px 8px',
                                  borderRadius: '8px',
                                  border: '1px solid var(--glass-border)',
                                  background: 'var(--input-bg)',
                                  color: 'var(--text-main)',
                                  fontWeight: 600,
                                  transition: '0.2s border-color'
                                }}
                                title="Edit Via – Transit Location (Optional)"
                                placeholder="Via – Transit Location..."
                              />
                            </div>
                            <span style={{ fontSize: '9px', color: 'var(--text-dim)', display: 'block', marginTop: '2px' }}>
                              Transit Location
                            </span>
                          </div>
                        </td>

                        {/* Route 3 */}
                        <td style={{ padding: '16px 20px', verticalAlign: 'top' }}>
                          <div style={{ minWidth: '130px' }}>
                            <div style={{ position: 'relative' }}>
                              <input
                                type="text"
                                value={r3Val}
                                onChange={(e) => updateOrderRoute(order._id, 'route3', e.target.value)}
                                style={{
                                  width: '100%',
                                  fontSize: '11px',
                                  padding: '6px 8px',
                                  borderRadius: '8px',
                                  border: '1px solid var(--glass-border)',
                                  background: 'var(--input-bg)',
                                  color: 'var(--text-main)',
                                  fontWeight: 600,
                                  transition: '0.2s border-color'
                                }}
                                title="Edit To – Delivery Location"
                                placeholder="To – Delivery Location..."
                              />
                            </div>
                            <span style={{ fontSize: '9px', color: 'var(--text-dim)', display: 'block', marginTop: '2px' }}>
                              Delivery Location
                            </span>
                          </div>
                        </td>

                        {/* Total & Status */}
                        <td style={{ padding: '16px 20px', verticalAlign: 'top' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '140px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <span style={{ fontWeight: 800, fontSize: '14px', color: 'var(--primary)' }}>
                                ₹{order.totalAmount.toLocaleString()}
                              </span>
                            </div>

                            {!isDriver && ['Pending', 'Packed'].includes(order.orderStatus) ? (
                              <select
                                value={order.orderStatus}
                                onChange={(e) => handleUpdateStatus(order._id, e.target.value)}
                                style={{
                                  width: '100%',
                                  padding: '6px 8px',
                                  borderRadius: '8px',
                                  background: 'var(--glass-bg)',
                                  border: '1px solid var(--glass-border)',
                                  color: 'var(--text-main)',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  cursor: 'pointer'
                                }}
                              >
                                <option value="Pending" style={{ background: 'var(--bg-sidebar)', color: 'var(--text-main)' }}>Pending</option>
                                <option value="Packed" style={{ background: 'var(--bg-sidebar)', color: 'var(--text-main)' }}>Packed</option>
                              </select>
                            ) : null}

                            <div>
                              {getStatusBadge(order.orderStatus, order.returnStatus)}
                            </div>
                          </div>
                        </td>

                        {/* Payment Status (Pending, Online, Cash) */}
                        <td style={{ padding: '16px 20px', verticalAlign: 'top' }}>
                          {(() => {
                            const payLabel = getOrderPaymentStatus(order);
                            const badgeStyle = payLabel === 'Cash'
                              ? { bg: 'rgba(34, 197, 94, 0.14)', color: '#22c55e', border: 'rgba(34, 197, 94, 0.3)' }
                              : payLabel === 'Online'
                                ? { bg: 'rgba(59, 130, 246, 0.14)', color: '#3b82f6', border: 'rgba(59, 130, 246, 0.3)' }
                                : { bg: 'rgba(245, 158, 11, 0.14)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.3)' };
                            return (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                                <span style={{
                                  padding: '5px 11px',
                                  borderRadius: '8px',
                                  fontSize: '11.5px',
                                  fontWeight: 800,
                                  background: badgeStyle.bg,
                                  color: badgeStyle.color,
                                  border: `1px solid ${badgeStyle.border}`,
                                  display: 'inline-block'
                                }}>
                                  {payLabel}
                                </span>
                              </div>
                            );
                          })()}
                        </td>

                        {/* Actions */}
                        <td style={{ padding: '16px 20px', verticalAlign: 'top', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                            {hasPendingReturn(order) && !isDriver && (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <button
                                  onClick={() => handleApproveReturn(order._id)}
                                  disabled={approveLoadingId === order._id}
                                  style={{
                                    background: '#10b981',
                                    border: 'none',
                                    color: '#fff',
                                    padding: '5px 10px',
                                    borderRadius: '8px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    boxShadow: '0 2px 6px rgba(16, 185, 129, 0.3)'
                                  }}
                                  title="Approve Customer Return Request"
                                >
                                  {approveLoadingId === order._id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                                  Approve
                                </button>
                                <button
                                  onClick={() => handleOpenRejectReturnModal(order)}
                                  style={{
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                    color: '#ef4444',
                                    padding: '5px 10px',
                                    borderRadius: '8px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '11px',
                                    fontWeight: 700
                                  }}
                                  title="Reject Customer Return Request"
                                >
                                  <X size={12} /> Reject
                                </button>
                              </div>
                            )}

                            {(order.driverId || order.returnDriverId) && (
                              <button
                                onClick={() => handleTrackDriver(order.driverId || order.returnDriverId)}
                                style={{
                                  background: 'rgba(34, 197, 94, 0.1)',
                                  border: '1px solid rgba(34, 197, 94, 0.3)',
                                  color: '#22c55e',
                                  padding: '6px 8px',
                                  borderRadius: '8px',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontSize: '11px',
                                  fontWeight: 700
                                }}
                                title="Track Driver Live GPS"
                              >
                                <MapPin size={12} />
                              </button>
                            )}

                            <button
                              onClick={() => handleViewOrder(order)}
                              style={{
                                background: 'rgba(99, 102, 241, 0.12)',
                                border: '1px solid rgba(99, 102, 241, 0.35)',
                                color: 'var(--primary)',
                                padding: '6px 8px',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '11px',
                                fontWeight: 700
                              }}
                              title="View Order Details"
                            >
                              <Eye size={12} />
                            </button>

                            <button
                              onClick={() => {
                                setEditingOrder(order);
                                setShowEditItemsModal(true);
                              }}
                              style={{
                                background: 'rgba(255, 255, 255, 0.05)',
                                border: '1px solid var(--glass-border)',
                                color: 'var(--text-main)',
                                padding: '6px 8px',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '11px',
                                fontWeight: 700
                              }}
                              title="Edit Items"
                            >
                              <Edit size={12} />
                            </button>

                            <button
                              onClick={() => handleDeleteOrder(order._id)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#ef4444',
                                cursor: 'pointer',
                                padding: '6px',
                                borderRadius: '8px'
                              }}
                              title="Delete Order"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>

          {/* Desktop Floating Horizontal Scrollbar Line */}
          {floatingBarState.visible && (
            <div
              style={{
                position: 'fixed',
                bottom: '8px',
                left: `${floatingBarState.left}px`,
                width: `${floatingBarState.width}px`,
                zIndex: 45,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '5px 10px',
                borderRadius: '999px',
                background: 'var(--card-bg)',
                border: '1px solid var(--glass-border)',
                backdropFilter: 'blur(8px)',
                boxShadow: '0 6px 20px rgba(15, 23, 42, 0.16)',
                boxSizing: 'border-box'
              }}
            >
              <button
                type="button"
                onClick={() => scrollTableSideways('left')}
                aria-label="Scroll orders table left"
                style={{
                  width: '24px',
                  height: '24px',
                  minWidth: '24px',
                  borderRadius: '999px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--glass-bg)',
                  color: 'var(--text-main)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                <ChevronLeft size={14} />
              </button>
              <div
                ref={floatingScrollRef}
                onScroll={handleFloatingScroll}
                className="orders-hscroll"
                style={{
                  flex: 1,
                  minWidth: 0,
                  overflowX: 'auto',
                  overflowY: 'hidden',
                  height: '12px'
                }}
              >
                <div style={{ width: `${floatingBarState.scrollWidth}px`, height: '1px' }} />
              </div>
              <button
                type="button"
                onClick={() => scrollTableSideways('right')}
                aria-label="Scroll orders table right"
                style={{
                  width: '24px',
                  height: '24px',
                  minWidth: '24px',
                  borderRadius: '999px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--glass-bg)',
                  color: 'var(--text-main)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </>
      ) : (
        /* Cards View */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {filteredOrders.length === 0 ? (
            <div className="glass-card" style={{ padding: '80px', textAlign: 'center', borderRadius: '32px' }}>
              <Package size={48} style={{ margin: '0 auto 16px', opacity: 0.2 }} />
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-dim)' }}>No orders match the selected criteria</h3>
            </div>
          ) : filteredOrders.map((order, index) => (
            <div key={order._id} className="glass-card" style={{ borderRadius: '24px', overflow: 'hidden', border: '1px solid var(--glass-border)', maxWidth: '100%', boxSizing: 'border-box' }}>
              {/* Order Header */}
              <div style={{ padding: isMobile ? '12px 14px' : '16px 24px', background: 'var(--card-bg)', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                  <div>
                    <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Order Ref</span>
                    <span title={`Order ID: ${order._id}`} style={{ fontWeight: 700, fontSize: '14px' }}>#{index + 1}</span>
                  </div>
                  <div style={{ width: '1px', height: '20px', background: 'var(--glass-border)' }}></div>
                  <div>
                    <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>SNB ID</span>
                    <span style={{ fontWeight: 800, fontSize: '13px', color: 'var(--primary)', fontFamily: 'monospace' }}>
                      {getOrderSnbId(order)}
                    </span>
                  </div>
                  <div style={{ width: '1px', height: '20px', background: 'var(--glass-border)' }}></div>
                  <div>
                    <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Category</span>
                    <span style={{
                      fontSize: '10px', fontWeight: 800, color: (order.userId?.role || 'b2c') === 'b2b' ? 'var(--primary)' : '#ec4899',
                      background: (order.userId?.role || 'b2c') === 'b2b' ? 'rgba(99, 102, 241, 0.1)' : 'rgba(236, 72, 153, 0.1)',
                      padding: '2px 8px', borderRadius: '6px'
                    }}>{(order.userId?.role || 'b2c').toUpperCase()}</span>
                  </div>
                  {order.deliverySlot && order.deliverySlot.startTime && (
                    <>
                      <div style={{ width: '1px', height: '20px', background: 'var(--glass-border)' }}></div>
                      <div>
                        <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Delivery Slot</span>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>
                          {order.deliverySlot.startTime}{order.deliverySlot.endTime && order.deliverySlot.endTime !== '*' ? ` - ${order.deliverySlot.endTime}` : ''}
                        </span>
                      </div>
                    </>
                  )}
                  {(() => {
                    const blrInfo = getBangaloreOrderDeliveryInfo(order, localStorage.getItem('zudo_admin_db_name') || '');
                    if (!blrInfo) return null;
                    return (
                      <>
                        <div style={{ width: '1px', height: '20px', background: 'var(--glass-border)' }}></div>
                        <div>
                          <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Expected Delivery (IST 10AM Rule)</span>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: blrInfo.isSameDay ? '#10b981' : '#f59e0b' }}>
                            {blrInfo.dateDisplay} — {blrInfo.isSameDay ? 'Same Day' : 'Next Delivery Day'}
                          </span>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Right Side: Total, Status & Order-Level Actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Grand Total</span>
                    <span style={{ fontWeight: 800, fontSize: '16px', color: 'var(--primary)' }}>₹{order.totalAmount.toLocaleString()}</span>
                  </div>

                  {getStatusBadge(order.orderStatus, order.returnStatus)}

                  {/* Return Request Approve & Reject Buttons */}
                  {hasPendingReturn(order) && !isDriver && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        onClick={() => handleApproveReturn(order._id)}
                        disabled={approveLoadingId === order._id}
                        style={{
                          background: '#10b981',
                          border: 'none',
                          color: '#fff',
                          padding: '6px 12px',
                          borderRadius: '8px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          boxShadow: '0 2px 6px rgba(16, 185, 129, 0.3)',
                          whiteSpace: 'nowrap'
                        }}
                        title="Approve Customer Return Request"
                      >
                        {approveLoadingId === order._id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                        Approve
                      </button>
                      <button
                        onClick={() => handleOpenRejectReturnModal(order)}
                        style={{
                          background: 'rgba(239, 68, 68, 0.1)',
                          border: '1px solid rgba(239, 68, 68, 0.3)',
                          color: '#ef4444',
                          padding: '6px 12px',
                          borderRadius: '8px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          whiteSpace: 'nowrap'
                        }}
                        title="Reject Customer Return Request"
                      >
                        <X size={12} /> Reject
                      </button>
                    </div>
                  )}

                  {/* View Details Button */}
                  <button
                    onClick={() => handleViewOrder(order)}
                    style={{
                      background: 'rgba(99, 102, 241, 0.12)',
                      border: '1px solid rgba(99, 102, 241, 0.35)',
                      color: 'var(--primary)',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.2s'
                    }}
                    onMouseOver={(e) => e.currentTarget.style.background = 'rgba(99, 102, 241, 0.22)'}
                    onMouseOut={(e) => e.currentTarget.style.background = 'rgba(99, 102, 241, 0.12)'}
                    title="View Complete Order Details"
                  >
                    <Eye size={12} /> View Details
                  </button>

                  {/* Quick Print Manifest */}
                  <button
                    onClick={() => printManifest(order)}
                    style={{
                      background: 'var(--glass-bg)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-main)',
                      padding: '6px 10px',
                      borderRadius: '8px',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap'
                    }}
                    title="Print Shipping Manifest"
                  >
                    <Printer size={12} /> Manifest
                  </button>

                  {/* Quick Print Invoice */}
                  <button
                    onClick={() => printInvoice(order)}
                    style={{
                      background: 'var(--glass-bg)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-main)',
                      padding: '6px 10px',
                      borderRadius: '8px',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap'
                    }}
                    title="Print Tax Invoice"
                  >
                    <FileText size={12} /> Invoice
                  </button>
                </div>
              </div>

              {/* Order Content */}
              <div style={{ padding: isMobile ? '16px 14px' : '24px', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(280px, 1fr))', gap: isMobile ? '16px' : '24px', boxSizing: 'border-box' }}>
                {/* Customer Intel */}
                <div>
                  <p style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Building2 size={12} /> Company Intel
                  </p>
                  <div style={{ padding: '16px', background: 'var(--card-bg)', borderRadius: '16px', border: '1px solid var(--glass-border)' }}>
                    <p style={{ fontWeight: 700, marginBottom: '4px' }}>{getOrderCompanyName(order)}</p>
                    <p style={{ fontSize: '12px', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '4px' }}><Phone size={12} /> {order.shippingAddress.phone}</p>
                    <p style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '12px', lineHeight: '1.4' }}>{order.shippingAddress.address}, {order.shippingAddress.city}</p>
                  </div>
                </div>

                {/* Delivery Routes */}
                <div>
                  <p style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Navigation size={12} /> Delivery Routes
                  </p>
                  <div style={{ padding: '16px', background: 'var(--card-bg)', borderRadius: '16px', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div>
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, display: 'block', marginBottom: '4px' }}>From – Pickup Location</span>
                      <input
                        type="text"
                        value={getRoute1(order, orderRoutes)}
                        placeholder="From – Pickup Location..."
                        onChange={(e) => updateOrderRoute(order._id, 'route1', e.target.value)}
                        style={{ width: '100%', fontSize: '12px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontWeight: 600 }}
                      />
                    </div>
                    <div>
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Via – Transit Location (Optional)</span>
                      <input
                        type="text"
                        value={getRoute2(order, orderRoutes)}
                        placeholder="Via – Transit Location..."
                        onChange={(e) => updateOrderRoute(order._id, 'route2', e.target.value)}
                        style={{ width: '100%', fontSize: '12px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontWeight: 600 }}
                      />
                    </div>
                    <div>
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, display: 'block', marginBottom: '4px' }}>To – Delivery Location</span>
                      <input
                        type="text"
                        value={getRoute3(order, orderRoutes)}
                        placeholder="To – Delivery Location..."
                        onChange={(e) => updateOrderRoute(order._id, 'route3', e.target.value)}
                        style={{ width: '100%', fontSize: '12px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontWeight: 600 }}
                      />
                    </div>
                  </div>
                </div>

                {/* Items Manifest */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <p style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                      <Package size={12} /> Items Manifest
                    </p>
                    <button
                      onClick={() => {
                        setEditingOrder(order);
                        setShowEditItemsModal(true);
                      }}
                      style={{
                        background: 'rgba(99, 102, 241, 0.1)',
                        border: '1px solid rgba(99, 102, 241, 0.25)',
                        color: 'var(--primary)',
                        cursor: 'pointer',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        transition: '0.2s'
                      }}
                      title="Edit products and quantities in this order"
                      onMouseOver={(e) => e.currentTarget.style.background = 'rgba(99, 102, 241, 0.2)'}
                      onMouseOut={(e) => e.currentTarget.style.background = 'rgba(99, 102, 241, 0.1)'}
                    >
                      <Edit size={11} /> Edit Items
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {order.items.map((item, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px', background: 'var(--card-bg)', borderRadius: '12px' }}>
                        <img src={item.image} style={{ width: '32px', height: '32px', borderRadius: '6px', objectFit: 'cover' }} alt="" />
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: '12px', fontWeight: 600 }}>{item.name}</p>
                          <p style={{ fontSize: '10px', color: 'var(--text-dim)', margin: '2px 0' }}>By: <strong style={{ color: 'var(--primary)' }}>{getSellerCompanyName(item.seller)}</strong></p>
                          <p style={{ fontSize: '10px', color: 'var(--text-dim)' }}>{item.quantity} units</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
                  <p style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CreditCard size={12} /> Payment &amp; Bank Details
                  </p>
                  {(() => {
                    const sellerBanks = getOrderSellersBankDetails(order);
                    const sellersWithBank = sellerBanks.filter((s) => s.hasBankDetails);
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {adminUpiQrUrl ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', background: 'rgba(99, 102, 241, 0.05)', borderRadius: '12px', border: '1px solid rgba(99, 102, 241, 0.15)' }}>
                            <img src={getImageUrl(adminUpiQrUrl)} alt="Admin QR" style={{ width: '60px', height: '60px', borderRadius: '8px', border: '1px solid #e2e8f0', objectFit: 'contain', background: '#fff' }} />
                            <div>
                              <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 600 }}>Admin UPI QR</div>
                              <div style={{ fontSize: '12px', color: 'var(--text-main)', fontWeight: 700 }}>Scan to Pay</div>
                            </div>
                          </div>
                        ) : (
                          <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Admin QR Code Not Available</div>
                        )}
                        {sellersWithBank.length > 0 ? (
                          sellersWithBank.map((sb, sbIdx) => (
                            <div
                              key={sb.sellerId || `${sb.sellerName}-${sbIdx}`}
                              style={{
                                padding: '12px 14px',
                                background: 'rgba(34, 197, 94, 0.05)',
                                borderRadius: '12px',
                                border: '1px solid rgba(34, 197, 94, 0.15)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px'
                              }}
                            >
                              <div style={{ fontSize: '10px', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                Seller Bank Details{sellersWithBank.length > 1 ? ` • ${sb.sellerName}` : ` (${sb.sellerName})`}
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                <div>
                                  <div style={{ fontSize: '9px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Branch Name</div>
                                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>{sb.branchName || 'N/A'}</div>
                                </div>
                                <div>
                                  <div style={{ fontSize: '9px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Account Holder</div>
                                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>{sb.accountHolderName || 'N/A'}</div>
                                </div>
                                <div>
                                  <div style={{ fontSize: '9px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Account No</div>
                                  <div style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-main)' }}>{sb.accountNumber || 'N/A'}</div>
                                </div>
                                <div>
                                  <div style={{ fontSize: '9px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>IFSC Code</div>
                                  <div style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-main)' }}>{sb.ifscCode || 'N/A'}</div>
                                </div>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Seller Bank Details Not Available</div>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Logistics & Controls */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <p style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Truck size={12} /> Fulfillment
                  </p>

                  {(order.returnStatus === 'Requested') || (order.items && order.items.some(i => i.returnStatus === 'Return Requested')) ? (
                    <div style={{ background: 'rgba(245, 158, 11, 0.05)', border: '1px dashed #f59e0b', padding: '16px', borderRadius: '16px' }}>
                      <p style={{ fontSize: '12px', fontWeight: 700, color: '#f59e0b', marginBottom: '8px' }}>Return Requested</p>

                      {(() => {
                        const returnedItemWithBank = order.items?.find(i => i.refundAccountNumber);
                        if (returnedItemWithBank) {
                          return (
                            <div style={{ marginBottom: '12px', padding: '8px', background: 'var(--card-bg)', border: '1px solid var(--glass-border)', borderRadius: '8px' }}>
                              <p style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '4px' }}>Bank Details for Refund:</p>
                              <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>Name: {returnedItemWithBank.refundAccountName}</p>
                              <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>Bank: {returnedItemWithBank.refundBankName}</p>
                              <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>A/C: {returnedItemWithBank.refundAccountNumber}</p>
                              <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>IFSC: {returnedItemWithBank.refundIfscCode}</p>
                            </div>
                          );
                        } else if (order.userId?.bankDetails && order.userId.bankDetails.accountNumber) {
                          return (
                            <div style={{ marginBottom: '12px', padding: '8px', background: 'var(--card-bg)', border: '1px solid var(--glass-border)', borderRadius: '8px' }}>
                              <p style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '4px' }}>Bank Details for Refund (From Profile):</p>
                              <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>Name: {order.userId.bankDetails.accountName}</p>
                              <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>A/C: {order.userId.bankDetails.accountNumber}</p>
                              <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>IFSC: {order.userId.bankDetails.ifscCode}</p>
                            </div>
                          );
                        }
                        return null;
                      })()}

                      {order.items?.filter(i => i.returnStatus === 'Return Requested').map((item, idx) => (
                        <div key={idx} style={{ marginBottom: '12px', paddingBottom: '12px', borderBottom: '1px solid rgba(245, 158, 11, 0.2)' }}>
                          <p style={{ fontSize: '11px', fontWeight: 700 }}>{item.name}</p>
                          <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>Reason: "{item.returnReason || 'No reason provided'}"</p>
                          {item.returnComment && <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>Comment: "{item.returnComment}"</p>}

                          {item.refundBankName && (
                            <div style={{ marginTop: '8px', padding: '8px', background: 'rgba(255,255,255,0.05)', borderRadius: '8px' }}>
                              <p style={{ fontSize: '11px', fontWeight: 700 }}>Refund Bank Details (From App):</p>
                              <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>Bank: {item.refundBankName}</p>
                              <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>A/C Name: {item.refundAccountName}</p>
                              <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>A/C No: {item.refundAccountNumber}</p>
                              <p style={{ fontSize: '11px', color: 'var(--text-dim)' }}>IFSC: {item.refundIfscCode}</p>
                            </div>
                          )}

                          {item.returnImage && (
                            <a href={getImageUrl(item.returnImage)} target="_blank" rel="noopener noreferrer">
                              <img src={getImageUrl(item.returnImage)} alt="Return proof" style={{ width: '60px', height: '60px', borderRadius: '8px', marginTop: '4px', objectFit: 'cover' }} />
                            </a>
                          )}
                        </div>
                      ))}

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => handleReturnAction(order._id, 'approve')} className="btn-primary" style={{ flex: 1, padding: '8px', fontSize: '11px', background: '#10b981' }}>Approve</button>
                        <button onClick={() => handleReturnAction(order._id, 'reject')} className="btn-primary" style={{ flex: 1, padding: '8px', fontSize: '11px', background: '#ef4444' }}>Reject</button>
                      </div>
                    </div>
                  ) : (order.returnStatus === 'Approved') || (order.items && order.items.some(i => ['Return Approved', 'Picked Up from Customer', 'Returned to Seller'].includes(i.returnStatus))) ? (
                    <div style={{ background: 'rgba(16, 185, 129, 0.05)', border: '1px dashed #10b981', padding: '16px', borderRadius: '16px' }}>
                      <p style={{ fontSize: '12px', fontWeight: 700, color: '#10b981', marginBottom: '12px' }}>Return Approved</p>
                      <button
                        onClick={() => { setSelectedOrderId(order._id); setDriverModalType('return'); setShowDriverModal(true); }}
                        className="btn-primary"
                        style={{ width: '100%', padding: '10px', background: order.returnDriverId ? 'rgba(99, 102, 241, 0.1)' : '#10b981', color: order.returnDriverId ? 'var(--primary)' : 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                      >
                        <Truck size={14} /> {(() => {
                          const retDInfo = getDriverDetails(order.returnDriverId);
                          return retDInfo ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              Return Driver: <strong>{retDInfo.name}</strong> {retDInfo.vehicle ? `🚗 ${retDInfo.vehicle}` : ''}
                            </span>
                          ) : 'Assign Return Driver';
                        })()}
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {/* Dynamic Status Dropdown - Admins Only (Pending and Packed only; locked for Out for Delivery, Delivered, Cancelled) */}
                      {!isDriver && ['Pending', 'Packed'].includes(order.orderStatus) && (
                        <div style={{ position: 'relative' }}>
                          <select
                            value={order.orderStatus}
                            onChange={(e) => handleUpdateStatus(order._id, e.target.value)}
                            style={{
                              width: '100%', padding: '10px 12px', borderRadius: '12px', background: 'var(--glass-bg)',
                              border: '1px solid var(--glass-border)', color: 'var(--text-main)', fontSize: '12px', fontWeight: 600, cursor: 'pointer'
                            }}
                          >
                            <option value="Pending" style={{ background: 'var(--bg-sidebar)', color: 'var(--text-main)' }}>Pending</option>
                            <option value="Packed" style={{ background: 'var(--bg-sidebar)', color: 'var(--text-main)' }}>Packed</option>
                          </select>
                        </div>
                      )}

                      {/* Authorized Driver Delivery Workflow with Customer 6-Digit OTP */}
                      {isDriver && ['Packed', 'Out for Delivery'].includes(order.orderStatus) && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <button
                            onClick={() => handleUpdateStatus(order._id, 'Delivered')}
                            className="btn-primary"
                            style={{ width: '100%', padding: '12px', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', boxShadow: '0 8px 16px -4px rgba(16, 185, 129, 0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                          >
                            <ShieldCheck size={16} /> Complete Delivery (Customer OTP)
                          </button>
                          <button
                            onClick={() => handleResendOtp(order._id)}
                            type="button"
                            style={{
                              background: 'rgba(99, 102, 241, 0.1)',
                              border: '1px solid rgba(99, 102, 241, 0.25)',
                              color: 'var(--primary)',
                              padding: '8px',
                              borderRadius: '10px',
                              cursor: 'pointer',
                              fontSize: '11px',
                              fontWeight: 700
                            }}
                          >
                            Resend Customer Delivery OTP
                          </button>
                        </div>
                      )}

                      {!isDriver && order.orderStatus === 'Pending' && (
                        <button onClick={() => handleUpdateStatus(order._id, 'Packed')} className="btn-primary" style={{ width: '100%', padding: '12px' }}>Mark as Packed</button>
                      )}

                      {!isDriver && ['Packed', 'Out for Delivery'].includes(order.orderStatus) && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                            <button
                              onClick={() => { setSelectedOrderId(order._id); setDriverModalType('delivery'); setShowDriverModal(true); }}
                              className="btn-primary"
                              style={{ flex: 1, padding: '10px', background: order.driverId ? 'rgba(99, 102, 241, 0.1)' : 'var(--primary)', color: order.driverId ? 'var(--primary)' : 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                            >
                              <Truck size={14} /> {(() => {
                                const dInfo = getDriverDetails(order.driverId);
                                return dInfo ? (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                    Driver: <strong>{dInfo.name}</strong> {dInfo.vehicle ? `🚗 ${dInfo.vehicle}` : ''}
                                  </span>
                                ) : 'Assign Driver';
                              })()}
                            </button>

                            {order.driverId && (
                              <button
                                onClick={() => handleTrackDriver(order.driverId)}
                                style={{
                                  background: 'rgba(34, 197, 94, 0.1)',
                                  border: '1px solid rgba(34, 197, 94, 0.3)',
                                  color: '#22c55e',
                                  padding: '10px 14px',
                                  borderRadius: '12px',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '6px',
                                  fontWeight: 700,
                                  fontSize: '12px',
                                  transition: 'all 0.2s'
                                }}
                                title="Track driver live coordinates"
                                onMouseOver={(e) => {
                                  e.currentTarget.style.background = 'rgba(34, 197, 94, 0.2)';
                                  e.currentTarget.style.transform = 'translateY(-1px)';
                                }}
                                onMouseOut={(e) => {
                                  e.currentTarget.style.background = 'rgba(34, 197, 94, 0.1)';
                                  e.currentTarget.style.transform = 'translateY(0)';
                                }}
                              >
                                <MapPin size={14} style={{ filter: 'drop-shadow(0 0 4px #22c55e)' }} />
                                Track Live
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {(() => {
                        const cardJourneyState = getOrderJourneyState(order);
                        if (!cardJourneyState.showSellerButton && !cardJourneyState.showCustomerButton) return null;
                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                            {cardJourneyState.showSellerButton && (
                              <button
                                type="button"
                                onClick={() => handleOpenJourneyTracking(order, 'seller')}
                                style={{
                                  width: '100%',
                                  padding: '10px 14px',
                                  borderRadius: '12px',
                                  background: 'rgba(245, 158, 11, 0.12)',
                                  border: '1px solid rgba(245, 158, 11, 0.35)',
                                  color: '#f59e0b',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '7px',
                                  fontWeight: 700,
                                  fontSize: '12px'
                                }}
                              >
                                <Store size={14} />
                                Driver to Seller Location
                              </button>
                            )}
                            {cardJourneyState.showCustomerButton && (
                              <button
                                type="button"
                                onClick={() => handleOpenJourneyTracking(order, 'customer')}
                                style={{
                                  width: '100%',
                                  padding: '10px 14px',
                                  borderRadius: '12px',
                                  background: 'rgba(99, 102, 241, 0.12)',
                                  border: '1px solid rgba(99, 102, 241, 0.35)',
                                  color: 'var(--primary)',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '7px',
                                  fontWeight: 700,
                                  fontSize: '12px'
                                }}
                              >
                                <Navigation size={14} />
                                Driver to Customer Location
                              </button>
                            )}
                          </div>
                        );
                      })()}

                      {!isDriver && order.orderStatus !== 'Cancelled' && (
                        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <button
                            disabled={order.orderStatus !== 'Delivered'}
                            title={order.orderStatus !== 'Delivered' ? 'Cash Collector can be assigned only after order delivery.' : 'Assign Cash Collector'}
                            onClick={() => {
                              if (order.orderStatus !== 'Delivered') return;
                              setSelectedOrderId(order._id);
                              setShowCashModal(true);
                            }}
                            className="btn-primary"
                            style={{
                              width: '100%',
                              padding: '10px',
                              background: order.orderStatus !== 'Delivered' ? 'var(--glass-bg)' : (order.cashPersonId ? 'rgba(16, 185, 129, 0.1)' : 'var(--primary)'),
                              color: order.orderStatus !== 'Delivered' ? 'var(--text-dim)' : (order.cashPersonId ? '#10b981' : 'white'),
                              opacity: order.orderStatus !== 'Delivered' ? 0.65 : 1,
                              cursor: order.orderStatus !== 'Delivered' ? 'not-allowed' : 'pointer'
                            }}
                          >
                            <IndianRupee size={14} /> {order.cashPersonId ? `Cash: ${getCashCollectorDetails(order.cashPersonId)?.name || 'Assigned'}` : 'Assign Cash Collector'}
                          </button>
                          {order.orderStatus !== 'Delivered' && (
                            <span style={{ fontSize: '11px', color: 'var(--text-dim)', textAlign: 'center' }}>
                              Cash Collector can be assigned only after order delivery.
                            </span>
                          )}
                        </div>
                      )}

                      {order.orderStatus === 'Delivered' && order.paymentMethod === 'COD' && order.paymentStatus !== 'Completed' && (
                        <button onClick={() => { setSelectedOrderId(order._id); setShowOtpModal(true); }} className="btn-primary" style={{ width: '100%', padding: '12px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', border: '1px solid #10b981' }}>
                          <ShieldCheck size={16} /> Collect Payment (OTP)
                        </button>
                      )}
                      {!isDriver && ['Pending', 'Packed'].includes(order.orderStatus) && (
                        <button onClick={() => handleCancelOrder(order._id)} style={{ background: 'transparent', border: 'none', color: '#f59e0b', fontSize: '12px', fontWeight: 600, cursor: 'pointer', marginTop: '4px' }}>Cancel Order</button>
                      )}
                      {!isDriver && (
                        <button onClick={() => handleDeleteOrder(order._id)} style={{ background: 'transparent', border: 'none', color: '#ef4444', fontSize: '12px', fontWeight: 600, cursor: 'pointer', marginTop: '4px' }}>Delete Order</button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* OTP Modal */}
      {showOtpModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div className="glass-card" style={{ padding: '32px', borderRadius: '24px', width: '360px', textAlign: 'center' }}>
            <h3 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '8px' }}>Verify Collection</h3>
            <p style={{ fontSize: '13px', color: 'var(--text-dim)', marginBottom: '24px' }}>Enter the 6-digit Delivery OTP from the customer to verify delivery and cash collection.</p>
            <input
              type="text"
              maxLength="6"
              placeholder="000000"
              value={otp}
              onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}
              style={{ width: '100%', padding: '16px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', textAlign: 'center', fontSize: '26px', fontWeight: 800, letterSpacing: '4px', marginBottom: '20px', fontFamily: 'monospace' }}
            />
            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => setShowOtpModal(false)} className="btn-primary" style={{ flex: 1, background: 'var(--glass-bg)', color: 'var(--text-main)' }}>Cancel</button>
              <button onClick={() => handleOtpVerify(selectedOrderId)} className="btn-primary" style={{ flex: 2 }}>Verify & Mark Paid</button>
            </div>
          </div>
        </div>
      )}

      {/* Cash Collector Selection Modal */}
      {showCashModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '400px', borderRadius: '32px' }}>
            <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '20px', fontWeight: 800 }}>Cash Collection Team</h3>
              <button
                disabled={Boolean(assigningCashCollectorId)}
                onClick={() => setShowCashModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: assigningCashCollectorId ? 'not-allowed' : 'pointer', opacity: assigningCashCollectorId ? 0.5 : 1 }}
              >
                <XCircle size={24} />
              </button>
            </div>
            <div style={{ padding: '24px', maxHeight: '400px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {cashCollectors.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-dim)', padding: '20px' }}>No cash collectors found</p>
              ) : cashCollectors.map(collector => {
                const isAssigningThis = assigningCashCollectorId === collector._id;
                const isAnyAssigning = Boolean(assigningCashCollectorId);
                return (
                <button
                  key={collector._id}
                  disabled={isAnyAssigning}
                  onClick={async () => {
                    if (isAnyAssigning) return;
                    setAssigningCashCollectorId(collector._id);
                    try {
                      const { data: updatedOrder } = await axios.put(`/orders/${selectedOrderId}/assign-cash`, { cashPersonId: collector._id });
                      if (updatedOrder?._id) {
                        setOrders(prev => prev.map(o => o._id === updatedOrder._id ? updatedOrder : o));
                      } else {
                        setOrders(prev => prev.map(o => o._id === selectedOrderId ? { ...o, cashPersonId: collector } : o));
                      }
                      setShowCashModal(false);
                      toast.success(`Cash Collector ${collector.name} assigned`);
                      fetchOrders(true).catch(() => {});
                    } catch (err) {
                      toast.error(err.response?.data?.message || 'Failed to assign cash collector');
                    } finally {
                      setAssigningCashCollectorId(null);
                    }
                  }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '16px', padding: '16px', borderRadius: '20px',
                    background: 'var(--card-bg)',
                    border: isAssigningThis ? '1px solid #10b981' : '1px solid var(--glass-border)',
                    color: 'var(--text-main)',
                    cursor: isAnyAssigning ? 'not-allowed' : 'pointer',
                    opacity: isAnyAssigning && !isAssigningThis ? 0.55 : 1,
                    transition: '0.2s'
                  }}
                  onMouseEnter={(e) => { if (!isAnyAssigning) e.currentTarget.style.borderColor = 'var(--primary)'; }}
                  onMouseLeave={(e) => { if (!isAssigningThis) e.currentTarget.style.borderColor = 'var(--glass-border)'; }}
                >
                  <div style={{
                    width: '40px', height: '40px', borderRadius: '10px',
                    background: collector.role ? 'var(--primary)' : '#10b981',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold'
                  }}>
                    {isAssigningThis ? <Loader2 size={18} className="animate-spin" style={{ color: '#fff' }} /> : collector.name[0]}
                  </div>
                  <div style={{ flex: 1, textAlign: 'left' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <p style={{ fontWeight: 700, fontSize: '15px', margin: 0 }}>{collector.name}</p>
                      <span style={{
                        fontSize: '9px', fontWeight: 800, padding: '2px 6px', borderRadius: '4px',
                        background: collector.isDriver ? 'rgba(168, 85, 247, 0.1)' : collector.role ? 'rgba(99, 102, 241, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                        color: collector.isDriver ? '#a855f7' : collector.role ? 'var(--primary)' : '#10b981'
                      }}>
                        {isAssigningThis ? 'ASSIGNING...' : (collector.isDriver ? 'DRIVER' : collector.role ? collector.role.replace('_', ' ').toUpperCase() : 'B2B COLLECTOR')}
                      </span>
                    </div>
                    <p style={{ fontSize: '11px', color: 'var(--text-dim)', margin: '2px 0 0' }}>{collector.phone || collector.email}</p>
                  </div>
                </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Driver Selection Modal */}
      {showDriverModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '400px', borderRadius: '32px' }}>
            <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '20px', fontWeight: 800 }}>Dispatch Hub</h3>
              <button
                disabled={Boolean(assigningDriverId)}
                onClick={() => setShowDriverModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: assigningDriverId ? 'not-allowed' : 'pointer', opacity: assigningDriverId ? 0.5 : 1 }}
              >
                <XCircle size={24} />
              </button>
            </div>
            <div style={{ padding: '24px', maxHeight: '400px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {drivers.map(driver => {
                const isAssigningThis = assigningDriverId === driver._id;
                const isAnyAssigning = Boolean(assigningDriverId);
                return (
                <button
                  key={driver._id}
                  disabled={isAnyAssigning}
                  onClick={async () => {
                    if (isAnyAssigning) return;
                    setAssigningDriverId(driver._id);
                    try {
                      let updatedOrder = null;
                      if (driverModalType === 'return') {
                        const res = await axios.put(`/orders/${selectedOrderId}/assign-return-driver`, { driverId: driver._id });
                        updatedOrder = res.data;
                      } else {
                        const res = await axios.put(`/orders/${selectedOrderId}/ship`, { driverId: driver._id, outForDelivery: true });
                        updatedOrder = res.data;
                      }
                      if (updatedOrder?._id) {
                        setOrders(prev => prev.map(o => o._id === updatedOrder._id ? updatedOrder : o));
                      } else {
                        setOrders(prev => prev.map(o => o._id === selectedOrderId ? {
                          ...o,
                          ...(driverModalType === 'return' ? { returnDriverId: driver } : { driverId: driver, orderStatus: 'Out for Delivery' })
                        } : o));
                      }
                      setShowDriverModal(false);
                      toast.success(`Driver ${driver.name} assigned`);
                      fetchOrders(true).catch(() => {});
                    } catch (error) {
                      toast.error(error.response?.data?.message || 'Failed to assign driver');
                    } finally {
                      setAssigningDriverId(null);
                    }
                  }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '16px', padding: '16px', borderRadius: '20px',
                    background: 'var(--card-bg)',
                    border: isAssigningThis ? '1px solid var(--primary)' : '1px solid var(--glass-border)',
                    color: 'var(--text-main)',
                    cursor: isAnyAssigning ? 'not-allowed' : 'pointer',
                    opacity: isAnyAssigning && !isAssigningThis ? 0.55 : 1,
                    transition: '0.2s'
                  }}
                >
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
                    {isAssigningThis ? <Loader2 size={18} className="animate-spin" style={{ color: '#fff' }} /> : driver.name[0]}
                  </div>
                  <div style={{ flex: 1, textAlign: 'left' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <p style={{ fontWeight: 700, fontSize: '15px', margin: 0 }}>
                        {driver.name} {isAssigningThis && <span style={{ fontSize: '11px', color: 'var(--primary)', fontWeight: 700 }}>(Assigning...)</span>}
                      </p>
                      {(driver.vehicleNo || driver.vehicleDetails) && (
                        <span style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          color: 'var(--primary)',
                          background: 'rgba(99, 102, 241, 0.15)',
                          border: '1px solid rgba(99, 102, 241, 0.3)',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          fontFamily: 'monospace',
                          letterSpacing: '0.5px'
                        }}>
                          🚗 {driver.vehicleNo || driver.vehicleDetails}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '4px' }}>
                      <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: 0 }}>
                        📞 {driver.phone} {driver.vehicleDetails && driver.vehicleNo && driver.vehicleDetails !== driver.vehicleNo ? `• ${driver.vehicleDetails}` : ''}
                      </p>
                      {driver.cashManagement ? (
                        <span style={{ fontSize: '10px', fontWeight: 700, color: '#22c55e', background: 'rgba(34, 197, 94, 0.12)', padding: '2px 6px', borderRadius: '4px' }}>
                          ✓ Cash Mgmt
                        </span>
                      ) : (
                        <span style={{ fontSize: '10px', fontWeight: 600, color: '#94a3b8', background: 'rgba(148, 163, 184, 0.1)', padding: '2px 6px', borderRadius: '4px' }}>
                          No Cash Mgmt
                        </span>
                      )}
                    </div>
                  </div>
                </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {/* Driver Tracking Modal */}
      {showTrackingModal && trackingDriver && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '450px', borderRadius: '32px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg)' }}>
            <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <h3 style={{ fontSize: '20px', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>Driver Tracking</h3>
                <span style={{ fontSize: '12px', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>{trackingDriver.name} • {trackingDriver.phone}</span>
                  {getDriverDetails(trackingDriver)?.vehicle && (
                    <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--primary)', background: 'rgba(99, 102, 241, 0.15)', padding: '1px 6px', borderRadius: '4px' }}>
                      🚗 {getDriverDetails(trackingDriver).vehicle}
                    </span>
                  )}
                </span>
              </div>
              <button onClick={() => setShowTrackingModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer' }}><XCircle size={24} /></button>
            </div>

            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Telemetry Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase' }}>GPS Telemetry Feed</span>
                </div>
                <button
                  onClick={() => fetchDriverLocation(trackingDriver._id)}
                  disabled={loadingLocation}
                  style={{
                    background: 'rgba(99, 102, 241, 0.1)',
                    border: '1px solid rgba(99, 102, 241, 0.25)',
                    color: '#6366f1',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.2s'
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.background = 'rgba(99, 102, 241, 0.2)';
                    e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.4)';
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.background = 'rgba(99, 102, 241, 0.1)';
                    e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.25)';
                  }}
                >
                  <RefreshCw size={12} className={loadingLocation ? 'animate-spin' : ''} />
                  Refresh
                </button>
              </div>

              {loadingLocation ? (
                <div style={{ height: '280px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--card-bg)', borderRadius: '20px', border: '1px solid var(--glass-border)' }}>
                  <Loader2 className="animate-spin" style={{ color: '#6366f1' }} size={24} />
                </div>
              ) : locationError ? (
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '24px',
                  background: 'var(--card-bg)',
                  borderRadius: '24px',
                  padding: '24px',
                  border: '1px solid var(--glass-border)',
                  boxShadow: 'inset 0 0 12px rgba(255,255,255,0.02)'
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '8px' }}>
                    <div style={{
                      width: '56px',
                      height: '56px',
                      borderRadius: '16px',
                      background: 'rgba(239, 68, 68, 0.08)',
                      border: '1.5px dashed rgba(239, 68, 68, 0.3)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ef4444',
                      boxShadow: '0 0 20px rgba(239, 68, 68, 0.15)',
                      animation: 'pulse 2s infinite'
                    }}>
                      <MapPinOff size={28} />
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-main)', letterSpacing: '0.5px' }}>TELEMETRY BEACON OFFLINE</div>
                    <p style={{ fontSize: '12px', color: 'var(--text-dim)', maxWidth: '280px', lineHeight: 1.5, margin: 0 }}>
                      {locationError.includes('disabled')
                        ? 'The driver has no active picked-up shipments. Location streams only when a package is out for delivery.'
                        : locationError}
                    </p>
                  </div>

                  {/* Pipeline Tracker */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 12px', background: 'var(--card-bg)', borderRadius: '16px', border: '1px solid var(--glass-border)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', flex: 1 }}>
                      <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: '#22c55e', color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: 800 }}>✓</div>
                      <span style={{ fontSize: '10px', color: 'var(--text-main)', fontWeight: 600 }}>1. Assigned</span>
                    </div>

                    <div style={{ height: '2px', background: 'var(--glass-border)', flex: 1, margin: '0 8px', alignSelf: 'center', marginTop: '-12px' }} />

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', flex: 1 }}>
                      <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: 'var(--input-bg)', border: '1.5px solid var(--glass-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', color: 'var(--text-dim)' }}>2</div>
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)' }}>2. Picked Up</span>
                    </div>

                    <div style={{ height: '2px', background: 'var(--glass-border)', flex: 1, margin: '0 8px', alignSelf: 'center', marginTop: '-12px' }} />

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', flex: 1 }}>
                      <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', border: '1.5px solid rgba(239, 68, 68, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', color: '#ef4444' }}>📡</div>
                      <span style={{ fontSize: '10px', color: '#ef4444', fontWeight: 600 }}>3. Live GPS</span>
                    </div>
                  </div>
                </div>
              ) : driverLocation && driverLocation.lat != null ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {/* Map frame */}
                  <div style={{
                    overflow: 'hidden',
                    borderRadius: '24px',
                    border: '1.5px solid var(--glass-border)',
                    background: '#090d16',
                    position: 'relative',
                    height: '280px',
                    boxShadow: '0 8px 32px rgba(99, 102, 241, 0.15), 0 0 20px rgba(99, 102, 241, 0.1)'
                  }}>
                    <iframe
                      title="Driver Live Location"
                      width="100%"
                      height="100%"
                      style={{ border: 'none', filter: 'brightness(0.95) contrast(1.05)' }}
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${driverLocation.lng - 0.005}%2C${driverLocation.lat - 0.005}%2C${driverLocation.lng + 0.005}%2C${driverLocation.lat + 0.005}&layer=mapnik&marker=${driverLocation.lat}%2C${driverLocation.lng}`}
                    />

                    <div style={{
                      position: 'absolute',
                      top: '12px',
                      left: '12px',
                      background: 'rgba(9, 13, 22, 0.85)',
                      backdropFilter: 'blur(8px)',
                      padding: '6px 12px',
                      borderRadius: '30px',
                      border: '1px solid rgba(34, 197, 94, 0.3)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '10px',
                      fontWeight: 800,
                      letterSpacing: '1px'
                    }}>
                      <span className="animate-pulse" style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e', display: 'inline-block', boxShadow: '0 0 8px #22c55e' }} />
                      <span style={{ color: '#22c55e' }}>GPS SIGNAL SYNCED</span>
                    </div>

                    {/* HUD Coordinates info */}
                    <div style={{
                      position: 'absolute',
                      bottom: '12px',
                      left: '12px',
                      right: '12px',
                      background: 'rgba(9, 13, 22, 0.9)',
                      backdropFilter: 'blur(12px)',
                      border: '1px solid rgba(99, 102, 241, 0.3)',
                      borderRadius: '12px',
                      padding: '8px 12px',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontFamily: 'monospace', fontSize: '11px', fontWeight: 700, color: '#f8fafc' }}>
                          {driverLocation.lat.toFixed(6)}°N, {driverLocation.lng.toFixed(6)}°E
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                        <span style={{ fontSize: '10px', color: '#f8fafc', fontWeight: 700 }}>
                          {new Date(driverLocation.updatedAt).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Statuses and Navigate */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                      Broadcasting • Active Delivery
                    </span>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${driverLocation.lat},${driverLocation.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                        color: 'var(--text-main)',
                        padding: '8px 16px',
                        borderRadius: '10px',
                        fontSize: '11px',
                        fontWeight: 700,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)',
                        transition: 'all 0.2s'
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)';
                      }}
                    >
                      <MapPin size={12} />
                      Google Maps
                    </a>
                  </div>
                </div>
              ) : (
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '24px',
                  background: 'var(--card-bg)',
                  borderRadius: '24px',
                  padding: '24px',
                  border: '1px solid var(--glass-border)',
                  boxShadow: 'inset 0 0 12px rgba(255,255,255,0.02)'
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '8px' }}>
                    <div style={{
                      width: '56px',
                      height: '56px',
                      borderRadius: '16px',
                      background: 'var(--input-bg)',
                      border: '1.5px dashed var(--glass-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--text-dim)',
                      boxShadow: '0 0 20px rgba(255, 255, 255, 0.05)'
                    }}>
                      <MapPinOff size={28} />
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-main)', letterSpacing: '0.5px' }}>TELEMETRY BEACON OFFLINE</div>
                    <p style={{ fontSize: '12px', color: 'var(--text-dim)', maxWidth: '280px', lineHeight: 1.5, margin: 0 }}>
                      No GPS coordinates registered for this driver yet.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Separate Driver-to-Seller & Driver-to-Customer Journey Map Modal */}
      {journeyTrackingModal.isOpen && journeyTrackingModal.order && (() => {
        const activeModalOrder =
          orders.find((o) => o._id === journeyTrackingModal.order._id) || journeyTrackingModal.order;
        return (
          <OrderJourneyTrackingModal
            isOpen={journeyTrackingModal.isOpen}
            onClose={() => setJourneyTrackingModal({ isOpen: false, order: null, mode: 'seller' })}
            order={activeModalOrder}
            mode={journeyTrackingModal.mode}
            driverDetails={getDriverDetails(activeModalOrder.driverId)}
            sellers={sellersList}
            users={users}
          />
        );
      })()}

      {/* Create Order Modal */}
      {showCreateModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(12px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '750px', borderRadius: '32px', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', maxHeight: '90vh', overflow: 'hidden' }}>
            {/* Modal Header */}
            <div style={{ padding: '20px 32px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>Create Custom Order</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '4px 0 0' }}>Manually add a shipment consignee to the dashboard</p>
              </div>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  setCoSegment('');
                  setCoUserId('');
                  setCoAddress({ name: '', phone: '', address: '', city: '', pincode: '', state: '' });
                  setCoItems([]);
                  setCoCategoryId('');
                  setCoSubCategoryId('');
                  setCoErrors({});
                }}
                style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
              >
                <XCircle size={24} />
              </button>
            </div>

            {/* Modal Content */}
            {!coSegment ? (
              <div style={{ padding: '40px 32px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '32px', flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ textAlign: 'center' }}>
                  <h4 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-main)', margin: 0, letterSpacing: '0.5px' }}>SELECT CLIENT SEGMENT</h4>
                  <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '8px 0 0' }}>Configure manual order parameters for B2B or B2C trade channels</p>
                </div>

                <div style={{ display: 'flex', gap: '24px', width: '100%', maxWidth: '600px', flexWrap: 'wrap' }}>
                  {/* B2B Card */}
                  <button
                    onClick={() => setCoSegment('b2b')}
                    style={{
                      flex: '1 1 240px',
                      padding: '32px 24px',
                      borderRadius: '24px',
                      border: '1px solid var(--glass-border)',
                      background: 'rgba(99, 102, 241, 0.05)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '16px',
                      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                      boxShadow: '0 4px 30px rgba(0, 0, 0, 0.1)',
                      textAlign: 'center'
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.transform = 'translateY(-6px)';
                      e.currentTarget.style.borderColor = 'var(--primary)';
                      e.currentTarget.style.background = 'rgba(99, 102, 241, 0.1)';
                      e.currentTarget.style.boxShadow = '0 12px 40px rgba(99, 102, 241, 0.25), inset 0 0 12px rgba(99, 102, 241, 0.15)';
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.borderColor = 'var(--glass-border)';
                      e.currentTarget.style.background = 'rgba(99, 102, 241, 0.05)';
                      e.currentTarget.style.boxShadow = '0 4px 30px rgba(0, 0, 0, 0.1)';
                    }}
                  >
                    <div style={{
                      width: '64px',
                      height: '64px',
                      borderRadius: '20px',
                      background: 'rgba(99, 102, 241, 0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '28px',
                      boxShadow: '0 8px 24px rgba(99, 102, 241, 0.2)'
                    }}>
                      🏢
                    </div>
                    <div>
                      <h5 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-main)', margin: '0 0 6px' }}>B2B Segment</h5>
                      <p style={{ fontSize: '11px', color: 'var(--text-dim)', margin: 0, lineHeight: 1.4 }}>Wholesale merchant channels with tiered bulk pricing and tax invoicing</p>
                    </div>
                  </button>

                  {/* B2C Card */}
                  <button
                    onClick={() => setCoSegment('b2c')}
                    style={{
                      flex: '1 1 240px',
                      padding: '32px 24px',
                      borderRadius: '24px',
                      border: '1px solid var(--glass-border)',
                      background: 'rgba(236, 72, 153, 0.05)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '16px',
                      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                      boxShadow: '0 4px 30px rgba(0, 0, 0, 0.1)',
                      textAlign: 'center'
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.transform = 'translateY(-6px)';
                      e.currentTarget.style.borderColor = '#ec4899';
                      e.currentTarget.style.background = 'rgba(236, 72, 153, 0.1)';
                      e.currentTarget.style.boxShadow = '0 12px 40px rgba(236, 72, 153, 0.25), inset 0 0 12px rgba(236, 72, 153, 0.15)';
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.borderColor = 'var(--glass-border)';
                      e.currentTarget.style.background = 'rgba(236, 72, 153, 0.05)';
                      e.currentTarget.style.boxShadow = '0 4px 30px rgba(0, 0, 0, 0.1)';
                    }}
                  >
                    <div style={{
                      width: '64px',
                      height: '64px',
                      borderRadius: '20px',
                      background: 'rgba(236, 72, 153, 0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '28px',
                      boxShadow: '0 8px 24px rgba(236, 72, 153, 0.2)'
                    }}>
                      🛍️
                    </div>
                    <div>
                      <h5 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-main)', margin: '0 0 6px' }}>B2C Segment</h5>
                      <p style={{ fontSize: '11px', color: 'var(--text-dim)', margin: 0, lineHeight: 1.4 }}>Direct retail customer channels with standard retail catalog pricing</p>
                    </div>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Scrollable Form Content */}
                <div style={{ padding: '32px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '28px', flex: 1 }}>
                  {/* Channel Header Info */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '16px', borderBottom: '1px solid var(--glass-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 800, color: coSegment === 'b2b' ? 'var(--primary)' : '#ec4899', background: coSegment === 'b2b' ? 'rgba(99, 102, 241, 0.1)' : 'rgba(236, 72, 153, 0.1)', padding: '4px 10px', borderRadius: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        {coSegment === 'b2b' ? '🏢 B2B Merchant Channel' : '🛍️ B2C Retail Channel'}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        setCoSegment('');
                        setCoUserId('');
                        setCoAddress({ name: '', phone: '', address: '', city: '', pincode: '', state: '' });
                        setCoItems([]);
                        setCoCategoryId('');
                        setCoSubCategoryId('');
                      }}
                      style={{ background: 'transparent', border: '1px solid var(--glass-border)', padding: '6px 12px', borderRadius: '8px', color: 'var(--text-main)', fontSize: '11px', fontWeight: 700, cursor: 'pointer', transition: '0.2s' }}
                      onMouseOver={(e) => e.currentTarget.style.borderColor = 'var(--primary)'}
                      onMouseOut={(e) => e.currentTarget.style.borderColor = 'var(--glass-border)'}
                    >
                      ← Change Segment
                    </button>
                  </div>

                  {/* 1. Customer Intel Section */}
                  <div>
                    <h4 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--primary)', margin: '0 0 12px' }}>1. Customer Selection</h4>
                    <div style={{ display: 'flex', gap: '16px', flexDirection: 'column' }}>
                      <div style={{ position: 'relative' }}>
                        <Search size={16} style={{ position: 'absolute', left: '16px', top: '16px', color: 'var(--text-dim)' }} />
                        <input
                          type="text"
                          placeholder={`Search ${coSegment.toUpperCase()} customers by name, phone or email...`}
                          value={userSearchTerm}
                          onChange={(e) => setUserSearchTerm(e.target.value)}
                          onFocus={() => setCoUserFocused(true)}
                          onBlur={() => setTimeout(() => setCoUserFocused(false), 200)}
                          style={{ width: '100%', padding: '14px 16px 14px 44px', borderRadius: '14px', border: '1px solid var(--glass-border)', background: 'var(--card-bg)', color: 'var(--text-main)', fontSize: '13px' }}
                        />
                      </div>

                      {(userSearchTerm || coUserFocused) && (
                        <div style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)', borderRadius: '16px', maxHeight: '160px', overflowY: 'auto', padding: '6px' }}>
                          {users.filter(u =>
                            (u.role || '').toLowerCase() === coSegment.toLowerCase() && (
                              !userSearchTerm ||
                              u.name?.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
                              u.businessName?.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
                              u.email?.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
                              u.phone?.includes(userSearchTerm)
                            )
                          ).map(u => (
                            <button
                              key={u._id}
                              onClick={() => {
                                setCoUserId(u._id);
                                setUserSearchTerm('');
                                // Auto populate address if available
                                const defaultAddr = (u.savedAddresses && u.savedAddresses.length > 0)
                                  ? (u.savedAddresses.find(addr => addr.isDefault) || u.savedAddresses[0])
                                  : null;

                                setCoAddress({
                                  name: u.businessName || u.name || '',
                                  phone: defaultAddr ? (defaultAddr.phone || u.phone || '') : (u.phone || ''),
                                  address: defaultAddr ? (defaultAddr.address || u.address || '') : (u.address || ''),
                                  city: defaultAddr ? (defaultAddr.city || u.city || '') : (u.city || ''),
                                  pincode: defaultAddr ? (defaultAddr.pincode || u.pincode || '') : (u.pincode || ''),
                                  state: defaultAddr ? (defaultAddr.state || u.state || '') : (u.state || '')
                                });
                              }}
                              style={{ width: '100%', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'transparent', border: 'none', borderRadius: '10px', color: 'var(--text-main)', cursor: 'pointer', textAlign: 'left' }}
                              onMouseOver={(e) => e.currentTarget.style.background = 'rgba(99, 102, 241, 0.05)'}
                              onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                            >
                              <div>
                                <p style={{ fontWeight: 700, fontSize: '13px', margin: 0 }}>{u.businessName || u.name}</p>
                                <p style={{ fontSize: '11px', color: 'var(--text-dim)', margin: 0 }}>{u.email} • {u.phone || 'No phone'}</p>
                              </div>
                              <span style={{ fontSize: '10px', fontWeight: 800, padding: '2px 8px', borderRadius: '6px', background: u.role === 'b2b' ? 'rgba(99,102,241,0.1)' : 'rgba(236,72,153,0.1)', color: u.role === 'b2b' ? 'var(--primary)' : '#ec4899' }}>
                                {u.role?.toUpperCase()}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {coUserId && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(99, 102, 241, 0.05)', border: '1px solid rgba(99, 102, 241, 0.25)', padding: '12px 16px', borderRadius: '14px' }}>
                          <div style={{ flex: 1 }}>
                            <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>Selected Customer ({coSegment.toUpperCase()})</span>
                            <p style={{ fontWeight: 700, margin: '2px 0 0', fontSize: '14px' }}>
                              {users.find(u => u._id === coUserId)?.businessName || users.find(u => u._id === coUserId)?.name}
                            </p>
                          </div>
                          <button
                            onClick={() => {
                              setCoUserId('');
                              setCoAddress({ name: '', phone: '', address: '', city: '', pincode: '', state: '' });
                            }}
                            style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '12px', fontWeight: 700 }}
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 2. Shipping Address details */}
                  <div>
                    <h4 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--primary)', margin: '0 0 12px' }}>2. Dispatch Consignee Details</h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>Recipient Name</label>
                        <input
                          type="text"
                          id="co-recipient-name"
                          value={coAddress.name}
                          onChange={(e) => {
                            setCoAddress({ ...coAddress, name: e.target.value });
                            if (coErrors.name) setCoErrors({ ...coErrors, name: false });
                          }}
                          style={{
                            padding: '12px',
                            borderRadius: '12px',
                            border: coErrors.name ? '1.5px solid #ef4444' : '1px solid var(--glass-border)',
                            background: 'var(--input-bg)',
                            color: 'var(--text-main)',
                            fontSize: '13px',
                            boxShadow: coErrors.name ? '0 0 8px rgba(239, 68, 68, 0.25)' : 'none',
                            outline: 'none'
                          }}
                        />
                      </div>

                      {coUserId && (
                        coAddress.address ? (
                          // Customer has resolved address: show premium read-only summary
                          <div style={{
                            background: 'rgba(99, 102, 241, 0.02)',
                            border: '1.5px dashed var(--glass-border)',
                            borderRadius: '16px',
                            padding: '16px 20px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px',
                            boxShadow: 'inset 0 0 12px rgba(255,255,255,0.01)'
                          }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '11px', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                📍 Auto-Resolved Shipping Address
                              </span>
                              <span style={{ fontSize: '10px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', padding: '2px 8px', borderRadius: '6px', fontWeight: 700 }}>
                                Active
                              </span>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '8px', fontSize: '12px', color: 'var(--text-main)' }}>
                              <div>
                                <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>Address: </span>
                                {coAddress.address}
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                                <div>
                                  <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>City/State: </span>
                                  {coAddress.city || 'N/A'}{coAddress.state ? `, ${coAddress.state}` : ''}
                                </div>
                                <div>
                                  <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>Pincode: </span>
                                  {coAddress.pincode || 'N/A'}
                                </div>
                              </div>
                              {coAddress.phone && (
                                <div>
                                  <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>Phone: </span>
                                  {coAddress.phone}
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          // Customer has no address: show warning and manual phone input option
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <div style={{
                              background: 'rgba(239, 68, 68, 0.05)',
                              border: '1px solid rgba(239, 68, 68, 0.2)',
                              borderRadius: '14px',
                              padding: '12px 16px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              color: '#ef4444',
                              fontSize: '12px'
                            }}>
                              <span style={{ fontSize: '16px' }}>⚠️</span>
                              <div style={{ flex: 1, fontWeight: 500 }}>
                                This customer has no registered saved address.
                              </div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>
                                Phone Number <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>(Add manually for consignee)</span>
                              </label>
                              <input
                                type="text"
                                value={coAddress.phone}
                                onChange={(e) => setCoAddress({ ...coAddress, phone: e.target.value })}
                                placeholder="Enter manual contact number..."
                                style={{
                                  padding: '12px',
                                  borderRadius: '12px',
                                  border: '1px solid var(--glass-border)',
                                  background: 'var(--input-bg)',
                                  color: 'var(--text-main)',
                                  fontSize: '13px',
                                  outline: 'none'
                                }}
                              />
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  {/* 3. Product selector */}
                  <div>
                    <h4 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--primary)', margin: '0 0 12px' }}>3. Add Products</h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

                      {/* Category & Subcategory Dropdowns */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '8px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>Filter by Category</label>
                          <select
                            value={coCategoryId}
                            onChange={(e) => {
                              setCoCategoryId(e.target.value);
                              setCoSubCategoryId('');
                              setCoSelectedProductId('');
                              setProductSearchTerm('');
                            }}
                            style={{ padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px', outline: 'none' }}
                          >
                            <option value="">All Categories</option>
                            {categories.map(c => (
                              <option key={c._id} value={c._id}>{c.name}</option>
                            ))}
                          </select>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>Filter by Subcategory</label>
                          <select
                            value={coSubCategoryId}
                            onChange={(e) => {
                              setCoSubCategoryId(e.target.value);
                              setCoSelectedProductId('');
                              setProductSearchTerm('');
                            }}
                            disabled={!coCategoryId}
                            style={{ padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px', outline: 'none', opacity: coCategoryId ? 1 : 0.6 }}
                          >
                            <option value="">All Subcategories</option>
                            {categories.find(c => c._id === coCategoryId)?.subCategories?.map(sub => (
                              <option key={sub._id} value={sub._id}>{sub.name}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Product search and selection */}
                      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                        <div style={{ flex: 1, position: 'relative' }}>
                          <input
                            type="text"
                            placeholder={coCategoryId ? "Click to view or search products..." : "Search products by specification name..."}
                            value={productSearchTerm}
                            onChange={(e) => setProductSearchTerm(e.target.value)}
                            onFocus={() => setCoProductFocused(true)}
                            onBlur={() => setTimeout(() => setCoProductFocused(false), 200)}
                            style={{ width: '100%', padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--card-bg)', color: 'var(--text-main)', fontSize: '13px' }}
                          />
                          {(productSearchTerm || coProductFocused) && (
                            <div style={{ position: 'absolute', left: 0, right: 0, top: '48px', background: 'var(--card-bg)', border: '1px solid var(--glass-border)', borderRadius: '16px', maxHeight: '160px', overflowY: 'auto', padding: '6px', zIndex: 10 }}>
                              {products.filter(p => {
                                const matchSearch = !productSearchTerm || p.name?.toLowerCase().includes(productSearchTerm.toLowerCase());
                                const matchCategory = !coCategoryId || (p.categoryId?._id || p.categoryId) === coCategoryId;
                                const matchSubCategory = !coSubCategoryId || (p.subCategoryId?._id || p.subCategoryId) === coSubCategoryId;
                                return matchSearch && matchCategory && matchSubCategory;
                              }).map(p => (
                                <button
                                  key={p._id}
                                  onClick={() => {
                                    setCoSelectedProductId(p._id);
                                    setProductSearchTerm(p.name);
                                  }}
                                  style={{ width: '100%', padding: '10px 14px', display: 'flex', gap: '10px', alignItems: 'center', background: 'transparent', border: 'none', borderRadius: '10px', color: 'var(--text-main)', cursor: 'pointer', textAlign: 'left' }}
                                  onMouseOver={(e) => e.currentTarget.style.background = 'rgba(99, 102, 241, 0.05)'}
                                  onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                                >
                                  <img src={p.imageUrl} style={{ width: '28px', height: '28px', borderRadius: '4px', objectFit: 'cover' }} alt="" />
                                  <div style={{ flex: 1 }}>
                                    <p style={{ fontWeight: 700, fontSize: '12px', margin: 0 }}>{p.name}</p>
                                    <p style={{ fontSize: '10px', color: 'var(--text-dim)', margin: 0 }}>
                                      By: <strong style={{ color: 'var(--primary)' }}>{p.sellerName || 'Zudo Official'}</strong> • ₹{coSegment === 'b2b' ? (p.b2bPrice || p.price) : p.price} • Stock: {p.stock}
                                    </p>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div style={{ width: '100px' }}>
                          <input
                            type="number"
                            min="1"
                            value={coSelectedQty}
                            onChange={(e) => setCoSelectedQty(Number(e.target.value))}
                            style={{ width: '100%', padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px', textAlign: 'center' }}
                          />
                        </div>

                        <button
                          onClick={() => {
                            const prod = products.find(p => p._id === coSelectedProductId);
                            if (!prod) {
                              toast.error('Please select a valid product first');
                              return;
                            }
                            // Check if already in list
                            if (coItems.some(item => item.productId === prod._id)) {
                              toast.error('Product already added');
                              return;
                            }
                            setCoItems([...coItems, {
                              productId: prod._id,
                              name: prod.name,
                              sellerName: prod.sellerName,
                              quantity: coSelectedQty,
                              price: coSegment === 'b2b' ? (prod.b2bPrice || prod.price) : prod.price
                            }]);
                            setCoSelectedProductId('');
                            setProductSearchTerm('');
                            setCoSelectedQty(1);
                          }}
                          className="btn-primary"
                          style={{ padding: '12px 20px', background: 'var(--primary)', border: 'none', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '12px' }}
                        >
                          <Plus size={16} /> Add
                        </button>
                      </div>

                      {/* Added Items List Table */}
                      {coItems.length > 0 && (
                        <div style={{ border: '1px solid var(--glass-border)', borderRadius: '16px', overflow: 'hidden' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                            <thead>
                              <tr style={{ background: 'var(--card-bg)', borderBottom: '1px solid var(--glass-border)' }}>
                                <th style={{ padding: '10px 16px', textAlign: 'left', color: 'var(--text-dim)' }}>Product Name</th>
                                <th style={{ padding: '10px 16px', textAlign: 'center', color: 'var(--text-dim)', width: '130px' }}>Quantity</th>
                                <th style={{ padding: '10px 16px', textAlign: 'right', color: 'var(--text-dim)', width: '130px' }}>Est. Price</th>
                                <th style={{ padding: '10px 16px', textAlign: 'center', color: 'var(--text-dim)', width: '90px' }}>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {coItems.map((item, index) => {
                                const isEditing = editingCoItemIndex === index;
                                return (
                                  <tr key={index} style={{ borderBottom: index < coItems.length - 1 ? '1px solid var(--glass-border)' : 'none', background: isEditing ? 'rgba(99, 102, 241, 0.05)' : 'transparent' }}>
                                    <td style={{ padding: '12px 16px' }}>
                                      <div style={{ fontWeight: 600 }}>{item.name}</div>
                                      <div style={{ fontSize: '10px', color: 'var(--text-dim)', marginTop: '2px' }}>By: <strong style={{ color: 'var(--primary)' }}>{item.sellerName || 'Zudo Official'}</strong></div>
                                    </td>

                                    {/* Quantity Column */}
                                    <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                      {isEditing ? (
                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', background: 'var(--input-bg)', border: '1px solid var(--primary)', borderRadius: '8px', padding: '2px 4px' }}>
                                          <button
                                            type="button"
                                            onClick={() => setEditCoItemQty(Math.max(1, editCoItemQty - 1))}
                                            style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer', padding: '2px 6px', fontWeight: 800, fontSize: '13px' }}
                                          >
                                            -
                                          </button>
                                          <input
                                            type="number"
                                            min="1"
                                            value={editCoItemQty}
                                            onChange={(e) => setEditCoItemQty(Math.max(1, parseInt(e.target.value) || 1))}
                                            style={{ width: '42px', textAlign: 'center', background: 'transparent', border: 'none', color: 'var(--text-main)', fontWeight: 700, fontSize: '12px', outline: 'none' }}
                                          />
                                          <button
                                            type="button"
                                            onClick={() => setEditCoItemQty(editCoItemQty + 1)}
                                            style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer', padding: '2px 6px', fontWeight: 800, fontSize: '13px' }}
                                          >
                                            +
                                          </button>
                                        </div>
                                      ) : (
                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (item.quantity > 1) {
                                                const updated = [...coItems];
                                                updated[index].quantity -= 1;
                                                setCoItems(updated);
                                              }
                                            }}
                                            style={{ width: '22px', height: '22px', borderRadius: '6px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '12px' }}
                                            title="Decrease quantity"
                                          >
                                            -
                                          </button>
                                          <span style={{ fontWeight: 700, minWidth: '24px', textAlign: 'center' }}>{item.quantity}</span>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const updated = [...coItems];
                                              updated[index].quantity += 1;
                                              setCoItems(updated);
                                            }}
                                            style={{ width: '22px', height: '22px', borderRadius: '6px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '12px' }}
                                            title="Increase quantity"
                                          >
                                            +
                                          </button>
                                        </div>
                                      )}
                                    </td>

                                    {/* Est. Price Column */}
                                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                                      {isEditing ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px' }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <span style={{ fontSize: '10px', color: 'var(--text-dim)' }}>₹/unit:</span>
                                            <input
                                              type="number"
                                              min="0"
                                              step="any"
                                              value={editCoItemPrice}
                                              onChange={(e) => setEditCoItemPrice(Math.max(0, parseFloat(e.target.value) || 0))}
                                              style={{ width: '68px', padding: '3px 6px', borderRadius: '6px', border: '1px solid var(--primary)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '11px', textAlign: 'right', outline: 'none' }}
                                            />
                                          </div>
                                          <span style={{ fontWeight: 800, fontSize: '12px', color: 'var(--primary)' }}>
                                            = ₹{(editCoItemPrice * editCoItemQty).toLocaleString()}
                                          </span>
                                        </div>
                                      ) : (
                                        <div>
                                          <div style={{ fontWeight: 800, color: 'var(--primary)' }}>
                                            ₹{(item.price * item.quantity).toLocaleString()}
                                          </div>
                                          <div style={{ fontSize: '10px', color: 'var(--text-dim)' }}>
                                            ₹{Number(item.price).toLocaleString()} / unit
                                          </div>
                                        </div>
                                      )}
                                    </td>

                                    {/* Actions Column */}
                                    <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                      {isEditing ? (
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const updated = [...coItems];
                                              updated[index] = {
                                                ...updated[index],
                                                quantity: editCoItemQty,
                                                price: editCoItemPrice
                                              };
                                              setCoItems(updated);
                                              setEditingCoItemIndex(null);
                                              toast.success('Product updated');
                                            }}
                                            style={{ background: 'rgba(16, 185, 129, 0.15)', border: '1px solid #10b981', color: '#10b981', borderRadius: '6px', padding: '5px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                            title="Save Item Changes"
                                          >
                                            <Check size={14} />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setEditingCoItemIndex(null)}
                                            style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', borderRadius: '6px', padding: '5px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                            title="Cancel Editing"
                                          >
                                            <X size={14} />
                                          </button>
                                        </div>
                                      ) : (
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingCoItemIndex(index);
                                              setEditCoItemQty(item.quantity);
                                              setEditCoItemPrice(item.price);
                                            }}
                                            style={{ background: 'rgba(99, 102, 241, 0.1)', border: '1px solid rgba(99, 102, 241, 0.3)', color: 'var(--primary)', borderRadius: '6px', padding: '5px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                            title="Edit Item Quantity & Price"
                                          >
                                            <Edit size={14} />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setCoItems(coItems.filter((_, i) => i !== index))}
                                            style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '5px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                            title="Remove Product"
                                          >
                                            <Trash2 size={14} />
                                          </button>
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Payment selection & total */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px', background: 'var(--card-bg)', padding: '20px 24px', borderRadius: '20px', border: '1px solid var(--glass-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Payment Mode:</span>
                      <select
                        value={coPaymentMethod}
                        onChange={(e) => setCoPaymentMethod(e.target.value)}
                        style={{ padding: '8px 12px', borderRadius: '10px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', fontSize: '12px', fontWeight: 600 }}
                      >
                        <option value="COD">COD (Cash on Delivery)</option>
                        <option value="UPI">UPI / Online</option>
                      </select>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Estimated Grand Total</span>
                      <span style={{ fontSize: '20px', fontWeight: 800, color: '#10b981' }}>
                        ₹{coItems.reduce((sum, item) => sum + (item.price * item.quantity), 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Modal Actions */}
                <div style={{ padding: '20px 32px', borderTop: '1px solid var(--glass-border)', display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => {
                      setShowCreateModal(false);
                      setCoSegment('');
                      setCoUserId('');
                      setCoAddress({ name: '', phone: '', address: '', city: '', pincode: '', state: '' });
                      setCoItems([]);
                      setCoCategoryId('');
                      setCoSubCategoryId('');
                      setCoErrors({});
                    }}
                    className="btn-primary"
                    style={{ background: 'var(--glass-bg)', color: 'var(--text-main)', border: '1px solid var(--glass-border)' }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={async () => {
                      if (!coUserId) {
                        toast.error('Please select a customer first');
                        return;
                      }
                      if (coItems.length === 0) {
                        toast.error('Please add at least one product');
                        return;
                      }

                      const errors = {};
                      if (!coAddress.name) errors.name = true;

                      if (Object.keys(errors).length > 0) {
                        setCoErrors(errors);
                        toast.error("Please fill out the recipient name.");
                        document.getElementById('co-recipient-name')?.focus();
                        return;
                      }

                      try {
                        await axios.post('/orders/admin/create', {
                          userId: coUserId,
                          items: coItems,
                          shippingAddress: coAddress,
                          paymentMethod: coPaymentMethod
                        });
                        toast.success('Manual order successfully created!');
                        setShowCreateModal(false);
                        setCoSegment('');
                        setCoUserId('');
                        setCoAddress({ name: '', phone: '', address: '', city: '', pincode: '', state: '' });
                        setCoItems([]);
                        setCoCategoryId('');
                        setCoSubCategoryId('');
                        setCoErrors({});
                        fetchOrders();
                      } catch (err) {
                        toast.error('Failed to manually create order: ' + (err.response?.data?.message || err.message));
                      }
                    }}
                    className="btn-primary"
                  >
                    Create Order
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Edit Order Items & Details Modal */}
      {showEditItemsModal && editingOrder && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(12px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '24px' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '720px', borderRadius: '32px', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', maxHeight: '90vh', overflow: 'hidden' }}>
            {/* Modal Header */}
            <div style={{ padding: '20px 32px', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>Edit Order Details</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '4px 0 0' }}>Modify products, quantities, prices or consignee details for Order #{filteredOrders.findIndex(o => o._id === editingOrder._id) !== -1 ? filteredOrders.findIndex(o => o._id === editingOrder._id) + 1 : editingOrder._id.slice(-8).toUpperCase()}</p>
              </div>
              <button
                onClick={() => {
                  setShowEditItemsModal(false);
                  setEditingOrder(null);
                }}
                style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
              >
                <XCircle size={24} />
              </button>
            </div>

            {/* Modal Navigation Tabs */}
            <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--glass-border)', padding: '0 32px', background: 'var(--card-bg)' }}>
              <button
                type="button"
                onClick={() => setEditOrderTab('items')}
                style={{
                  padding: '12px 18px',
                  border: 'none',
                  borderBottom: editOrderTab === 'items' ? '2px solid var(--primary)' : '2px solid transparent',
                  background: 'none',
                  color: editOrderTab === 'items' ? 'var(--primary)' : 'var(--text-dim)',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                Order Products ({eoItems.length})
              </button>
              <button
                type="button"
                onClick={() => setEditOrderTab('consignee')}
                style={{
                  padding: '12px 18px',
                  border: 'none',
                  borderBottom: editOrderTab === 'consignee' ? '2px solid var(--primary)' : '2px solid transparent',
                  background: 'none',
                  color: editOrderTab === 'consignee' ? 'var(--primary)' : 'var(--text-dim)',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                Consignee & Shipping Details
              </button>
            </div>

            {/* Modal Content - Scrollable */}
            <div style={{ padding: '32px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '24px', flex: 1 }}>
              {editOrderTab === 'items' ? (
                <>
                  {/* Product Selector */}
                  <div>
                    <h4 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--primary)', margin: '0 0 12px' }}>Add New Product</h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

                      {/* Category & Subcategory Dropdowns */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '8px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>Filter by Category</label>
                          <select
                            value={eoCategoryId}
                            onChange={(e) => {
                              setEoCategoryId(e.target.value);
                              setEoSubCategoryId('');
                              setEoSelectedProductId('');
                              setEoProductSearchTerm('');
                            }}
                            style={{ padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px', outline: 'none' }}
                          >
                            <option value="">All Categories</option>
                            {categories.map(c => (
                              <option key={c._id} value={c._id}>{c.name}</option>
                            ))}
                          </select>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>Filter by Subcategory</label>
                          <select
                            value={eoSubCategoryId}
                            onChange={(e) => {
                              setEoSubCategoryId(e.target.value);
                              setEoSelectedProductId('');
                              setEoProductSearchTerm('');
                            }}
                            disabled={!eoCategoryId}
                            style={{ padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px', outline: 'none', opacity: eoCategoryId ? 1 : 0.6 }}
                          >
                            <option value="">All Subcategories</option>
                            {categories.find(c => c._id === eoCategoryId)?.subCategories?.map(sub => (
                              <option key={sub._id} value={sub._id}>{sub.name}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Product Search Input */}
                      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                        <div style={{ flex: 1, position: 'relative' }}>
                          <input
                            type="text"
                            placeholder={eoCategoryId ? "Click to view or search products..." : "Search products by specification name..."}
                            value={eoProductSearchTerm}
                            onChange={(e) => setEoProductSearchTerm(e.target.value)}
                            onFocus={() => setEoProductFocused(true)}
                            onBlur={() => setTimeout(() => setEoProductFocused(false), 200)}
                            style={{ width: '100%', padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--card-bg)', color: 'var(--text-main)', fontSize: '13px' }}
                          />
                          {(eoProductSearchTerm || eoProductFocused) && (
                            <div style={{ position: 'absolute', left: 0, right: 0, top: '48px', background: 'var(--card-bg)', border: '1px solid var(--glass-border)', borderRadius: '16px', maxHeight: '160px', overflowY: 'auto', padding: '6px', zIndex: 10 }}>
                              {products.filter(p => {
                                const matchSearch = !eoProductSearchTerm || p.name?.toLowerCase().includes(eoProductSearchTerm.toLowerCase());
                                const matchCategory = !eoCategoryId || (p.categoryId?._id || p.categoryId) === eoCategoryId;
                                const matchSubCategory = !eoSubCategoryId || (p.subCategoryId?._id || p.subCategoryId) === eoSubCategoryId;
                                return matchSearch && matchCategory && matchSubCategory;
                              }).map(p => (
                                <button
                                  key={p._id}
                                  onClick={() => {
                                    setEoSelectedProductId(p._id);
                                    setEoProductSearchTerm(p.name);
                                  }}
                                  style={{ width: '100%', padding: '10px 14px', display: 'flex', gap: '10px', alignItems: 'center', background: 'transparent', border: 'none', borderRadius: '10px', color: 'var(--text-main)', cursor: 'pointer', textAlign: 'left' }}
                                  onMouseOver={(e) => e.currentTarget.style.background = 'rgba(99, 102, 241, 0.05)'}
                                  onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                                >
                                  <img src={p.imageUrl} style={{ width: '28px', height: '28px', borderRadius: '4px', objectFit: 'cover' }} alt="" />
                                  <div style={{ flex: 1 }}>
                                    <p style={{ fontWeight: 700, fontSize: '12px', margin: 0 }}>{p.name}</p>
                                    <p style={{ fontSize: '10px', color: 'var(--text-dim)', margin: 0 }}>
                                      By: <strong style={{ color: 'var(--primary)' }}>{p.sellerName || 'Zudo Official'}</strong> • ₹{editingOrder.userId?.role === 'b2b' ? (p.b2bPrice || p.price) : p.price} • Stock: {p.stock}
                                    </p>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div style={{ width: '100px' }}>
                          <input
                            type="number"
                            min="1"
                            value={eoSelectedQty}
                            onChange={(e) => setEoSelectedQty(Number(e.target.value))}
                            style={{ width: '100%', padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px', textAlign: 'center' }}
                          />
                        </div>

                        <button
                          onClick={() => {
                            const prod = products.find(p => p._id === eoSelectedProductId);
                            if (!prod) {
                              toast.error('Please select a valid product first');
                              return;
                            }
                            if (eoItems.some(item => item.productId === prod._id)) {
                              toast.error('Product already in list');
                              return;
                            }
                            const userRole = editingOrder.userId?.role || 'b2c';
                            setEoItems([...eoItems, {
                              productId: prod._id,
                              name: prod.name,
                              sellerName: prod.sellerName,
                              quantity: eoSelectedQty,
                              price: userRole === 'b2b' ? (prod.b2bPrice || prod.price) : prod.price
                            }]);
                            setEoSelectedProductId('');
                            setEoProductSearchTerm('');
                            setEoSelectedQty(1);
                          }}
                          className="btn-primary"
                          style={{ padding: '12px 20px', background: 'var(--primary)', border: 'none', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '12px' }}
                        >
                          <Plus size={16} /> Add
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Current Items List */}
                  <div>
                    <h4 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--primary)', margin: '0 0 12px' }}>Current Products</h4>
                    <div style={{ border: '1px solid var(--glass-border)', borderRadius: '16px', overflow: 'hidden' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                        <thead>
                          <tr style={{ background: 'var(--card-bg)', borderBottom: '1px solid var(--glass-border)' }}>
                            <th style={{ padding: '10px 16px', textAlign: 'left', color: 'var(--text-dim)' }}>Product</th>
                            <th style={{ padding: '10px 16px', textAlign: 'center', color: 'var(--text-dim)', width: '130px' }}>Quantity</th>
                            <th style={{ padding: '10px 16px', textAlign: 'right', color: 'var(--text-dim)', width: '130px' }}>Estimated Price</th>
                            <th style={{ padding: '10px 16px', textAlign: 'center', color: 'var(--text-dim)', width: '90px' }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {eoItems.length === 0 ? (
                            <tr>
                              <td colSpan="4" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-dim)' }}>No products in this order. Add one above.</td>
                            </tr>
                          ) : eoItems.map((item, index) => {
                            const isEditing = editingEoItemIndex === index;
                            return (
                              <tr key={index} style={{ borderBottom: index < eoItems.length - 1 ? '1px solid var(--glass-border)' : 'none', background: isEditing ? 'rgba(99, 102, 241, 0.05)' : 'transparent' }}>
                                <td style={{ padding: '12px 16px' }}>
                                  <div style={{ fontWeight: 600 }}>{item.name}</div>
                                  <div style={{ fontSize: '10px', color: 'var(--text-dim)', marginTop: '2px' }}>By: <strong style={{ color: 'var(--primary)' }}>{item.sellerName || 'Zudo Official'}</strong></div>
                                </td>

                                {/* Quantity Column */}
                                <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                  {isEditing ? (
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', background: 'var(--input-bg)', border: '1px solid var(--primary)', borderRadius: '8px', padding: '2px 4px' }}>
                                      <button
                                        type="button"
                                        onClick={() => setEditEoItemQty(Math.max(1, editEoItemQty - 1))}
                                        style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer', padding: '2px 6px', fontWeight: 800, fontSize: '13px' }}
                                      >
                                        -
                                      </button>
                                      <input
                                        type="number"
                                        min="1"
                                        value={editEoItemQty}
                                        onChange={(e) => setEditEoItemQty(Math.max(1, parseInt(e.target.value) || 1))}
                                        style={{ width: '42px', textAlign: 'center', background: 'transparent', border: 'none', color: 'var(--text-main)', fontWeight: 700, fontSize: '12px', outline: 'none' }}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setEditEoItemQty(editEoItemQty + 1)}
                                        style={{ background: 'none', border: 'none', color: 'var(--text-main)', cursor: 'pointer', padding: '2px 6px', fontWeight: 800, fontSize: '13px' }}
                                      >
                                        +
                                      </button>
                                    </div>
                                  ) : (
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (item.quantity > 1) {
                                            const updated = [...eoItems];
                                            updated[index].quantity -= 1;
                                            setEoItems(updated);
                                          }
                                        }}
                                        style={{ width: '22px', height: '22px', borderRadius: '6px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '12px' }}
                                        title="Decrease quantity"
                                      >
                                        -
                                      </button>
                                      <span style={{ fontWeight: 700, minWidth: '24px', textAlign: 'center' }}>{item.quantity}</span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updated = [...eoItems];
                                          updated[index].quantity += 1;
                                          setEoItems(updated);
                                        }}
                                        style={{ width: '22px', height: '22px', borderRadius: '6px', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-main)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '12px' }}
                                        title="Increase quantity"
                                      >
                                        +
                                      </button>
                                    </div>
                                  )}
                                </td>

                                {/* Estimated Price Column */}
                                <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                                  {isEditing ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <span style={{ fontSize: '10px', color: 'var(--text-dim)' }}>₹/unit:</span>
                                        <input
                                          type="number"
                                          min="0"
                                          step="any"
                                          value={editEoItemPrice}
                                          onChange={(e) => setEditEoItemPrice(Math.max(0, parseFloat(e.target.value) || 0))}
                                          style={{ width: '68px', padding: '3px 6px', borderRadius: '6px', border: '1px solid var(--primary)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '11px', textAlign: 'right', outline: 'none' }}
                                        />
                                      </div>
                                      <span style={{ fontWeight: 800, fontSize: '12px', color: 'var(--primary)' }}>
                                        = ₹{(editEoItemPrice * editEoItemQty).toLocaleString()}
                                      </span>
                                    </div>
                                  ) : (
                                    <div>
                                      <div style={{ fontWeight: 800, color: 'var(--primary)' }}>
                                        ₹{(item.price * item.quantity).toLocaleString()}
                                      </div>
                                      <div style={{ fontSize: '10px', color: 'var(--text-dim)' }}>
                                        ₹{Number(item.price).toLocaleString()} / unit
                                      </div>
                                    </div>
                                  )}
                                </td>

                                {/* Actions Column */}
                                <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                  {isEditing ? (
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updated = [...eoItems];
                                          updated[index] = {
                                            ...updated[index],
                                            quantity: editEoItemQty,
                                            price: editEoItemPrice
                                          };
                                          setEoItems(updated);
                                          setEditingEoItemIndex(null);
                                          toast.success('Product updated');
                                        }}
                                        style={{ background: 'rgba(16, 185, 129, 0.15)', border: '1px solid #10b981', color: '#10b981', borderRadius: '6px', padding: '5px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                        title="Save Item Changes"
                                      >
                                        <Check size={14} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingEoItemIndex(null)}
                                        style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', borderRadius: '6px', padding: '5px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                        title="Cancel Editing"
                                      >
                                        <X size={14} />
                                      </button>
                                    </div>
                                  ) : (
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingEoItemIndex(index);
                                          setEditEoItemQty(item.quantity);
                                          setEditEoItemPrice(item.price);
                                        }}
                                        style={{ background: 'rgba(99, 102, 241, 0.1)', border: '1px solid rgba(99, 102, 241, 0.3)', color: 'var(--primary)', borderRadius: '6px', padding: '5px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                        title="Edit Item Quantity & Price"
                                      >
                                        <Edit size={14} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEoItems(eoItems.filter((_, i) => i !== index))}
                                        style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '5px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                        title="Remove Product"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Total Calculation */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', background: 'var(--card-bg)', padding: '16px 24px', borderRadius: '16px', border: '1px solid var(--glass-border)' }}>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block' }}>Recalculated Order Total</span>
                      <span style={{ fontSize: '20px', fontWeight: 800, color: '#10b981' }}>
                        ₹{eoItems.reduce((sum, item) => sum + (item.price * item.quantity), 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                /* Consignee & Shipping Details Tab */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <h4 style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--primary)', margin: '0 0 4px' }}>Edit Consignee & Delivery Address</h4>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>Recipient Name *</label>
                      <input
                        type="text"
                        value={eoShippingAddress.name}
                        onChange={e => setEoShippingAddress({ ...eoShippingAddress, name: e.target.value })}
                        placeholder="Consignee full name"
                        style={{ padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>Contact Phone *</label>
                      <input
                        type="text"
                        value={eoShippingAddress.phone}
                        onChange={e => setEoShippingAddress({ ...eoShippingAddress, phone: e.target.value })}
                        placeholder="10-digit mobile number"
                        style={{ padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>Street Address *</label>
                    <textarea
                      rows={3}
                      value={eoShippingAddress.address}
                      onChange={e => setEoShippingAddress({ ...eoShippingAddress, address: e.target.value })}
                      placeholder="Door / Building / Street address"
                      style={{ padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px', resize: 'none' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>City *</label>
                      <input
                        type="text"
                        value={eoShippingAddress.city}
                        onChange={e => setEoShippingAddress({ ...eoShippingAddress, city: e.target.value })}
                        placeholder="City"
                        style={{ padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>Pincode *</label>
                      <input
                        type="text"
                        value={eoShippingAddress.pincode}
                        onChange={e => setEoShippingAddress({ ...eoShippingAddress, pincode: e.target.value })}
                        placeholder="6-digit pincode"
                        style={{ padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)' }}>State</label>
                      <input
                        type="text"
                        value={eoShippingAddress.state}
                        onChange={e => setEoShippingAddress({ ...eoShippingAddress, state: e.target.value })}
                        placeholder="State"
                        style={{ padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--input-bg)', color: 'var(--text-main)', fontSize: '13px' }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div style={{ padding: '20px 32px', borderTop: '1px solid var(--glass-border)', display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => {
                  setShowEditItemsModal(false);
                  setEditingOrder(null);
                }}
                className="btn-primary"
                style={{ background: 'var(--glass-bg)', color: 'var(--text-main)', border: '1px solid var(--glass-border)' }}
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (eoItems.length === 0) {
                    toast.error('Order must have at least one product');
                    return;
                  }

                  try {
                    await axios.put(`/orders/admin/${editingOrder._id}/items`, {
                      items: eoItems,
                      shippingAddress: eoShippingAddress
                    });
                    toast.success('Order successfully updated!');
                    setShowEditItemsModal(false);
                    setEditingOrder(null);
                    fetchOrders();
                  } catch (err) {
                    toast.error('Failed to update order: ' + (err.response?.data?.message || err.message));
                  }
                }}
                className="btn-primary"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Status Confirmation Modal */}
      {showStatusModal && (
        <div style={{
          position: 'fixed', inset: 0,
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
          <div style={{
            background: 'var(--card-bg)', padding: '28px', borderRadius: '24px',
            border: '1px solid var(--glass-border)', width: '420px', maxWidth: '90%',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', textAlign: 'center'
          }}>
            <div style={{
              width: '52px', height: '52px', borderRadius: '26px',
              background: statusActionData.status === 'Delivered' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(99, 102, 241, 0.1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px',
              color: statusActionData.status === 'Delivered' ? '#10b981' : '#6366f1'
            }}>
              {statusActionData.status === 'Delivered' ? <ShieldCheck size={28} /> : <RefreshCw size={24} />}
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '8px' }}>
              {statusActionData.status === 'Delivered' ? 'Verify Customer Delivery OTP' : 'Confirm Status Change'}
            </h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '14px', marginBottom: '18px', lineHeight: '1.5' }}>
              {statusActionData.status === 'Delivered' ? (
                <>Enter the <strong>6-digit OTP</strong> collected from the customer to complete delivery.</>
              ) : (
                <>Are you sure you want to change order status to <strong style={{ color: 'var(--text-main)' }}>{statusActionData.status}</strong>?</>
              )}
            </p>

            {statusActionData.status === 'Delivered' && (
              <div style={{ marginBottom: '20px' }}>
                <input
                  type="text"
                  maxLength={6}
                  autoFocus
                  placeholder="000000"
                  value={statusOtpInput}
                  onChange={e => setStatusOtpInput(e.target.value.replace(/\D/g, ''))}
                  style={{
                    width: '100%', padding: '14px', borderRadius: '12px',
                    border: '2px solid #10b981', background: 'var(--input-bg)',
                    color: 'var(--text-main)', textAlign: 'center', fontSize: '26px',
                    letterSpacing: '6px', fontWeight: 800, fontFamily: 'monospace'
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                    OTP sent to customer mobile
                  </span>
                  <button
                    type="button"
                    onClick={() => handleResendOtp(statusActionData.orderId)}
                    style={{ background: 'none', border: 'none', color: '#10b981', fontSize: '12px', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
                  >
                    Resend OTP
                  </button>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                onClick={() => {
                  setShowStatusModal(false);
                  setStatusActionData({ orderId: null, status: null });
                  setStatusOtpInput('');
                }}
                style={{
                  flex: 1, padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)',
                  background: 'transparent', color: 'var(--text-main)', fontWeight: 600, cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={confirmUpdateStatus}
                style={{
                  flex: 1, padding: '12px', borderRadius: '12px', border: 'none',
                  background: statusActionData.status === 'Delivered' ? '#10b981' : '#6366f1', color: '#fff', fontWeight: 600, cursor: 'pointer'
                }}
              >
                {statusActionData.status === 'Delivered' ? 'Verify & Deliver' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div style={{
          position: 'fixed', inset: 0,
          background: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '20px'
        }}>
          <div className="dropdown-smooth" style={{
            background: 'var(--bg-sidebar, #ffffff)', padding: '28px', borderRadius: '24px',
            border: '1px solid var(--glass-border)', width: '420px', maxWidth: '100%',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.28)', textAlign: 'center'
          }}>
            <div style={{
              width: '52px', height: '52px', borderRadius: '26px', background: 'rgba(239, 68, 68, 0.12)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px',
              color: '#ef4444'
            }}>
              <Trash2 size={24} />
            </div>
            <h3 style={{ fontSize: '19px', fontWeight: 800, color: 'var(--text-main)', marginBottom: '8px' }}>
              Confirm Order Deletion
            </h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '14px', marginBottom: '24px', lineHeight: '1.5' }}>
              Are you sure you want to permanently delete{' '}
              <strong style={{ color: 'var(--text-main)' }}>
                {(() => {
                  const o = orders.find(x => x._id === deleteOrderId);
                  const lbl = o ? getOrderSnbId(o) : '';
                  return lbl && lbl !== '-' ? `Order ${lbl}` : 'this order';
                })()}
              </strong>
              ? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                disabled={deletingOrder}
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteOrderId(null);
                }}
                style={{
                  flex: 1, padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)',
                  background: 'var(--input-bg)', color: 'var(--text-main)', fontWeight: 600,
                  cursor: deletingOrder ? 'not-allowed' : 'pointer', opacity: deletingOrder ? 0.6 : 1
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingOrder}
                onClick={confirmDeleteOrder}
                style={{
                  flex: 1, padding: '12px', borderRadius: '12px', border: 'none',
                  background: '#ef4444', color: '#fff', fontWeight: 700,
                  cursor: deletingOrder ? 'not-allowed' : 'pointer', opacity: deletingOrder ? 0.8 : 1,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                }}
              >
                {deletingOrder ? <Loader2 size={16} className="animate-spin" /> : null}
                {deletingOrder ? 'Deleting...' : 'Delete Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Return Driver Modal */}
      {showReturnDriverModal && (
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
              width: '48px', height: '48px', borderRadius: '24px', background: 'rgba(99, 102, 241, 0.1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px',
              color: '#6366f1'
            }}>
              <Truck size={24} />
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-main)', marginBottom: '8px' }}>
              Assign Return Driver
            </h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '14px', marginBottom: '20px', lineHeight: '1.5' }}>
              Please enter the Driver ID for the return pickup.
            </p>

            <input
              type="text"
              placeholder="Enter Driver ID"
              value={returnDriverIdInput}
              onChange={(e) => setReturnDriverIdInput(e.target.value)}
              style={{
                width: '100%', padding: '12px 16px', borderRadius: '12px',
                border: '1px solid var(--glass-border)', background: 'var(--bg-color)',
                color: 'var(--text-main)', fontSize: '14px', marginBottom: '24px', boxSizing: 'border-box'
              }}
              autoFocus
            />

            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                onClick={() => {
                  setShowReturnDriverModal(false);
                  setReturnDriverActionData({ orderId: null });
                }}
                style={{
                  flex: 1, padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)',
                  background: 'transparent', color: 'var(--text-main)', fontWeight: 600, cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={confirmAssignReturnDriver}
                disabled={!returnDriverIdInput.trim()}
                style={{
                  flex: 1, padding: '12px', borderRadius: '12px', border: 'none',
                  background: returnDriverIdInput.trim() ? '#6366f1' : '#94a3b8',
                  color: '#fff', fontWeight: 600, cursor: returnDriverIdInput.trim() ? 'pointer' : 'not-allowed'
                }}
              >
                Assign
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Details View & Print Modal */}
      {viewingOrder && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.82)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: '20px'
        }}>
          <div className="glass-card" style={{
            width: '100%',
            maxWidth: '920px',
            maxHeight: '92vh',
            borderRadius: '28px',
            border: '1px solid var(--glass-border)',
            background: 'var(--card-bg)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 25px 60px rgba(0,0,0,0.45)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '20px 28px',
              borderBottom: '1px solid var(--glass-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              flexWrap: 'wrap',
              background: 'rgba(99, 102, 241, 0.04)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  background: 'rgba(99, 102, 241, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--primary)'
                }}>
                  <FileText size={22} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                      Order Details #{filteredOrders.findIndex(o => o._id === viewingOrder._id) !== -1 ? filteredOrders.findIndex(o => o._id === viewingOrder._id) + 1 : viewingOrder._id.slice(-8).toUpperCase()}
                    </h3>
                    <span style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '6px',
                      textTransform: 'uppercase',
                      background: (viewingOrder.userId?.role || 'b2c') === 'b2b' ? 'rgba(99, 102, 241, 0.12)' : 'rgba(236, 72, 153, 0.12)',
                      color: (viewingOrder.userId?.role || 'b2c') === 'b2b' ? 'var(--primary)' : '#ec4899',
                      border: `1px solid ${(viewingOrder.userId?.role || 'b2c') === 'b2b' ? 'rgba(99, 102, 241, 0.3)' : 'rgba(236, 72, 153, 0.3)'}`
                    }}>
                      {(viewingOrder.userId?.role || 'b2c').toUpperCase()}
                    </span>
                    {viewingOrder.placedBySalesAssociate && (
                      <span style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: '6px',
                        textTransform: 'uppercase',
                        background: 'rgba(16, 185, 129, 0.12)',
                        color: '#10b981',
                        border: '1px solid rgba(16, 185, 129, 0.3)'
                      }}>
                        {viewingOrder.salesAssociateName ? 'Sales Order · ' + viewingOrder.salesAssociateName : 'Sales Order'}
                      </span>
                    )}
                    {(() => {
                      const mStyle = getOrderStatusStyle(viewingOrder.orderStatus);
                      return (
                        <span style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: '6px',
                          textTransform: 'uppercase',
                          background: mStyle.bg,
                          color: mStyle.color,
                          border: `1px solid ${mStyle.border}`
                        }}>
                          {viewingOrder.orderStatus}
                        </span>
                      );
                    })()}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px', fontSize: '11px', color: 'var(--text-dim)', flexWrap: 'wrap' }}>
                    <span>ID: <code style={{ fontFamily: 'monospace', color: 'var(--text-main)' }}>{viewingOrder._id}</code></span>
                    <button
                      onClick={() => copyToClipboard(viewingOrder._id)}
                      style={{ background: 'transparent', border: 'none', color: 'var(--primary)', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', gap: '3px' }}
                      title="Copy Order ID"
                    >
                      {copiedId ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedId ? 'Copied' : 'Copy'}</span>
                    </button>
                    <span>&bull;</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Clock size={11} /> {new Date(viewingOrder.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  onClick={() => printOrderDetails(viewingOrder)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                    color: '#fff',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: '12px',
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)',
                    transition: 'all 0.2s'
                  }}
                  title="Print A4 Order Details"
                >
                  <Printer size={14} />
                  <span>Print Details</span>
                </button>
                <button
                  onClick={() => {
                    setViewingOrder(null);
                    setViewingOrderError(null);
                  }}
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: 'var(--glass-bg)',
                    border: '1px solid var(--glass-border)',
                    color: 'var(--text-dim)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  title="Close"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Navigation Tabs */}
            <div 
              className="custom-scrollbar"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: isMobile ? '0 12px' : '0 28px',
                borderBottom: '1px solid var(--glass-border)',
                background: 'rgba(255, 255, 255, 0.02)',
                overflowX: 'auto',
                WebkitOverflowScrolling: 'touch',
                flexShrink: 0
              }}
            >
              {[
                { id: 'all', label: 'Overview', icon: FileText },
                { id: 'products', label: `Full Product Details (${viewingOrder.items?.length || 0})`, icon: Boxes, badge: viewingOrder.items?.length || 0 },
                { id: 'customer', label: 'Customer & Delivery', icon: User },
                { id: 'logistics', label: 'Logistics & Driver', icon: Truck },
                { id: 'payment', label: 'Payment & Financials', icon: IndianRupee }
              ].map(tab => {
                const Icon = tab.icon;
                const isActive = orderModalTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setOrderModalTab(tab.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '12px 16px',
                      border: 'none',
                      borderBottom: isActive ? '2px solid var(--primary)' : '2px solid transparent',
                      background: 'transparent',
                      color: isActive ? 'var(--primary)' : 'var(--text-dim)',
                      fontWeight: isActive ? 800 : 600,
                      fontSize: '12px',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.2s'
                    }}
                  >
                    <Icon size={14} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Modal Body */}
            {viewingOrderLoading ? (
              <div style={{ padding: '60px', textAlign: 'center' }}>
                <Loader2 size={36} className="animate-spin" style={{ color: 'var(--primary)', margin: '0 auto 12px' }} />
                <p style={{ color: 'var(--text-dim)', fontSize: '14px', margin: 0 }}>Loading order details...</p>
              </div>
            ) : viewingOrderError ? (
              <div style={{ padding: '40px', textAlign: 'center' }}>
                <AlertTriangle size={36} style={{ color: '#ef4444', margin: '0 auto 12px' }} />
                <p style={{ color: '#ef4444', fontSize: '14px', fontWeight: 600 }}>{viewingOrderError}</p>
                <button
                  onClick={() => handleViewOrder(viewingOrder)}
                  className="btn-primary"
                  style={{ marginTop: '12px' }}
                >
                  Retry
                </button>
              </div>
            ) : (
              <div style={{ padding: '24px 28px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px', flex: 1, minHeight: 0 }}>
                {/* 2-Column Grid: Customer Info & Delivery Info */}
                {(orderModalTab === 'all' || orderModalTab === 'customer') && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                    {/* Customer Card */}
                    <div style={{
                      padding: '18px 20px',
                      borderRadius: '16px',
                      background: 'var(--glass-bg)',
                      border: '1px solid var(--glass-border)'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                        <User size={15} style={{ color: 'var(--primary)' }} />
                        <span style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-dim)', letterSpacing: '0.5px' }}>
                          Customer Details
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: 'var(--text-dim)' }}>Name:</span>
                          <strong style={{ color: 'var(--text-main)', textAlign: 'right' }}>{viewingOrder.userId?.name || viewingOrder.shippingAddress?.name || 'N/A'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: 'var(--text-dim)' }}>Company / Store:</span>
                          <strong style={{ color: 'var(--primary)', textAlign: 'right' }}>{getOrderCompanyName(viewingOrder)}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: 'var(--text-dim)' }}>Phone:</span>
                          <span style={{ color: 'var(--text-main)', textAlign: 'right' }}>{viewingOrder.shippingAddress?.phone || viewingOrder.userId?.phone || 'N/A'}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: 'var(--text-dim)' }}>Email:</span>
                          <span style={{ color: 'var(--text-main)', textAlign: 'right' }}>{viewingOrder.userId?.email || 'N/A'}</span>
                        </div>
                        {viewingOrder.userId?.gstNumber && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                            <span style={{ color: 'var(--text-dim)' }}>GST Number:</span>
                            <span style={{ color: 'var(--text-main)', fontFamily: 'monospace' }}>{viewingOrder.userId.gstNumber}</span>
                          </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: 'var(--text-dim)' }}>Customer Role:</span>
                          <span style={{ textTransform: 'uppercase', fontWeight: 700, color: 'var(--primary)' }}>{viewingOrder.userId?.role || 'B2C'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Delivery & Address Card */}
                    <div style={{
                      padding: '18px 20px',
                      borderRadius: '16px',
                      background: 'var(--glass-bg)',
                      border: '1px solid var(--glass-border)'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                        <MapPin size={15} style={{ color: '#10b981' }} />
                        <span style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-dim)', letterSpacing: '0.5px' }}>
                          Delivery & Address
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: 'var(--text-dim)' }}>Recipient:</span>
                          <strong style={{ color: 'var(--text-main)', textAlign: 'right' }}>{viewingOrder.shippingAddress?.name || 'N/A'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: 'var(--text-dim)' }}>Address:</span>
                          <span style={{ color: 'var(--text-main)', textAlign: 'right', maxWidth: '65%' }}>
                            {viewingOrder.shippingAddress?.address ? `${viewingOrder.shippingAddress.address}, ${viewingOrder.shippingAddress.city || ''} ${viewingOrder.shippingAddress.pincode ? '- ' + viewingOrder.shippingAddress.pincode : ''}` : 'No address provided'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: 'var(--text-dim)' }}>Delivery Slot:</span>
                          <span style={{ color: 'var(--primary)', fontWeight: 600 }}>
                            {viewingOrder.deliverySlot?.startTime ? `${viewingOrder.deliverySlot.startTime} ${viewingOrder.deliverySlot.endTime && viewingOrder.deliverySlot.endTime !== '*' ? '- ' + viewingOrder.deliverySlot.endTime : ''}` : 'Standard Delivery'}
                          </span>
                        </div>
                        {(() => {
                          const blrInfo = getBangaloreOrderDeliveryInfo(viewingOrder, localStorage.getItem('zudo_admin_db_name') || '');
                          if (!blrInfo) return null;
                          return (
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center' }}>
                              <span style={{ color: 'var(--text-dim)' }}>Expected Delivery Date:</span>
                              <span style={{ color: blrInfo.isSameDay ? '#10b981' : '#d97706', fontWeight: 700, textAlign: 'right' }}>
                                {blrInfo.dateDisplay} ({blrInfo.dayLabel})
                              </span>
                            </div>
                          );
                        })()}
                        {viewingOrder.deliveryOtp && viewingOrder.orderStatus !== 'Delivered' && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', background: 'rgba(16, 185, 129, 0.08)', padding: '6px 10px', borderRadius: '8px' }}>
                            <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>Delivery OTP:</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <strong style={{ color: '#10b981', fontFamily: 'monospace', letterSpacing: '2px', fontSize: '14px' }}>{viewingOrder.deliveryOtp}</strong>
                              <button
                                type="button"
                                onClick={() => handleResendOtp(viewingOrder._id)}
                                style={{ background: 'none', border: 'none', color: '#10b981', fontSize: '11px', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                              >
                                Resend
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Logistics & Driver Details */}
                {(orderModalTab === 'all' || orderModalTab === 'logistics') && (
                  <div style={{
                    padding: '16px 20px',
                    borderRadius: '16px',
                    background: 'var(--glass-bg)',
                    border: '1px solid var(--glass-border)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '16px',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        padding: '10px',
                        borderRadius: '12px',
                        background: 'rgba(16, 185, 129, 0.1)',
                        color: '#10b981'
                      }}>
                        <Truck size={18} />
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase' }}>Assigned Driver</div>
                        <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-main)' }}>
                          {getDriverDetails(viewingOrder.driverId)?.name || 'Unassigned'}
                          {getDriverDetails(viewingOrder.driverId)?.phone && (
                            <span style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 500, marginLeft: '6px' }}>
                              ({getDriverDetails(viewingOrder.driverId).phone})
                            </span>
                          )}
                        </div>
                        {getDriverDetails(viewingOrder.driverId)?.vehicle && (
                          <span style={{ fontSize: '10px', color: 'var(--primary)', fontWeight: 700 }}>
                            Vehicle: {getDriverDetails(viewingOrder.driverId).vehicle}
                          </span>
                        )}
                      </div>
                    </div>

                    {(() => {
                      const modalJourneyState = getOrderJourneyState(viewingOrder);
                      if (!modalJourneyState.showSellerButton && !modalJourneyState.showCustomerButton) return null;
                      return (
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          {modalJourneyState.showSellerButton && (
                            <button
                              type="button"
                              onClick={() => handleOpenJourneyTracking(viewingOrder, 'seller')}
                              style={{
                                background: 'rgba(245, 158, 11, 0.12)',
                                border: '1px solid rgba(245, 158, 11, 0.35)',
                                color: '#f59e0b',
                                padding: '7px 12px',
                                borderRadius: '10px',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                            >
                              <Store size={13} /> Driver to Seller Location
                            </button>
                          )}
                          {modalJourneyState.showCustomerButton && (
                            <button
                              type="button"
                              onClick={() => handleOpenJourneyTracking(viewingOrder, 'customer')}
                              style={{
                                background: 'rgba(99, 102, 241, 0.12)',
                                border: '1px solid rgba(99, 102, 241, 0.35)',
                                color: 'var(--primary)',
                                padding: '7px 12px',
                                borderRadius: '10px',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                            >
                              <Navigation size={13} /> Driver to Customer Location
                            </button>
                          )}
                        </div>
                      );
                    })()}

                    <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '11px' }}>
                      {viewingOrder.pickupCode && (
                        <div>
                          <span style={{ color: 'var(--text-dim)', display: 'block' }}>Pickup OTP</span>
                          <strong style={{ color: '#8b5cf6', fontFamily: 'monospace', fontSize: '12px' }}>{viewingOrder.pickupCode}</strong>
                        </div>
                      )}
                      <div>
                        <span style={{ color: 'var(--text-dim)', display: 'block' }}>From – Pickup Location</span>
                        <strong style={{ color: 'var(--text-main)' }}>{getRoute1(viewingOrder, orderRoutes) || '-'}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-dim)', display: 'block' }}>Via – Transit Location (Optional)</span>
                        <strong style={{ color: 'var(--text-main)' }}>{getRoute2(viewingOrder, orderRoutes) || '-'}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-dim)', display: 'block' }}>To – Delivery Location</span>
                        <strong style={{ color: 'var(--text-main)' }}>{getRoute3(viewingOrder, orderRoutes) || '-'}</strong>
                      </div>
                    </div>
                  </div>
                )}

                {/* FULL PRODUCT DETAILS SECTION */}
                {(orderModalTab === 'all' || orderModalTab === 'products') && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Boxes size={18} style={{ color: 'var(--primary)' }} />
                        <h4 style={{ fontSize: '15px', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                          Full Product Details ({viewingOrder.items?.length || 0} Items)
                        </h4>
                      </div>
                      <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                        Total Ordered Units: <strong style={{ color: 'var(--text-main)' }}>{(viewingOrder.items || []).reduce((sum, item) => sum + (item.quantity || 1), 0)}</strong>
                      </span>
                    </div>

                    {/* Detailed Product Cards */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      {(viewingOrder.items || []).map((item, idx) => {
                        const pInfo = getFullProductInfo(item);
                        const isExpanded = expandedItemIdx === idx;

                        return (
                          <div
                            key={idx}
                            style={{
                              padding: '18px 20px',
                              borderRadius: '18px',
                              border: '1px solid var(--glass-border)',
                              background: 'var(--card-bg)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '14px',
                              transition: 'all 0.2s',
                              boxShadow: '0 4px 16px rgba(0,0,0,0.04)'
                            }}
                          >
                            {/* Main Product Info Row */}
                            <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                              {/* Product Thumbnail */}
                              <div style={{ position: 'relative', flexShrink: 0 }}>
                                <img
                                  src={pInfo.image ? getImageUrl(pInfo.image) : 'https://placehold.co/90x90/6366f1/ffffff?text=Product'}
                                  alt={pInfo.name}
                                  style={{
                                    width: '74px',
                                    height: '74px',
                                    borderRadius: '12px',
                                    objectFit: 'cover',
                                    border: '1px solid var(--glass-border)',
                                    background: 'var(--glass-bg)',
                                    cursor: pInfo.image ? 'pointer' : 'default'
                                  }}
                                  onClick={() => pInfo.image && setPreviewImage(getImageUrl(pInfo.image))}
                                  onError={(e) => { e.currentTarget.src = 'https://placehold.co/90x90/6366f1/ffffff?text=Product'; }}
                                  title="Click to view full image"
                                />
                                <span style={{
                                  position: 'absolute',
                                  top: '-6px',
                                  left: '-6px',
                                  width: '22px',
                                  height: '22px',
                                  borderRadius: '50%',
                                  background: 'var(--primary)',
                                  color: '#fff',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '11px',
                                  fontWeight: 800
                                }}>
                                  {idx + 1}
                                </span>
                              </div>

                              {/* Title, Badges, and Attributes */}
                              <div style={{ flex: 1, minWidth: '240px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                                  <span style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-main)' }}>
                                    {pInfo.name}
                                  </span>
                                  <span style={{
                                    fontSize: '10px',
                                    fontWeight: 800,
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    background: 'rgba(99, 102, 241, 0.12)',
                                    color: 'var(--primary)'
                                  }}>
                                    Unit: {pInfo.unit}
                                  </span>
                                  <span style={{
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    background: 'rgba(16, 185, 129, 0.1)',
                                    color: '#10b981'
                                  }}>
                                    {pInfo.stockStatus}
                                  </span>
                                  {pInfo.returnStatus && (
                                    <span style={{
                                      fontSize: '10px',
                                      fontWeight: 800,
                                      padding: '2px 8px',
                                      borderRadius: '6px',
                                      background: 'rgba(245, 158, 11, 0.15)',
                                      color: '#f59e0b'
                                    }}>
                                      Return: {pInfo.returnStatus}
                                    </span>
                                  )}
                                </div>

                                {/* Product Specifications Chips */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '11px', color: 'var(--text-dim)' }}>
                                  <span>Category: <strong style={{ color: 'var(--text-main)' }}>{pInfo.categoryName}</strong></span>
                                  {pInfo.subCategoryName && (
                                    <span>SubCategory: <strong style={{ color: 'var(--text-main)' }}>{pInfo.subCategoryName}</strong></span>
                                  )}
                                  <span>HSN: <strong style={{ color: 'var(--text-main)', fontFamily: 'monospace' }}>{pInfo.hsn}</strong></span>
                                  <span>SKU / Product ID: <code style={{ fontFamily: 'monospace', color: 'var(--text-dim)' }}>{pInfo.id}</code></span>
                                </div>

                                {/* Seller Details */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', marginTop: '6px' }}>
                                  <span style={{ color: 'var(--text-dim)' }}>Seller Partner:</span>
                                  <strong style={{ color: 'var(--primary)' }}>{pInfo.sellerName}</strong>
                                  {pInfo.sellerPhone !== 'N/A' && (
                                    <span style={{ color: 'var(--text-dim)' }}>&bull; Phone: {pInfo.sellerPhone}</span>
                                  )}
                                </div>

                                {pInfo.description && (
                                  <p style={{ fontSize: '11px', color: 'var(--text-dim)', margin: '6px 0 0', lineHeight: '1.4' }}>
                                    {pInfo.description}
                                  </p>
                                )}

                                {item.note && (
                                  <div style={{
                                    marginTop: '8px',
                                    padding: '8px 12px',
                                    borderRadius: '10px',
                                    background: 'rgba(245, 158, 11, 0.1)',
                                    border: '1px solid rgba(245, 158, 11, 0.25)',
                                    fontSize: '11px',
                                    color: '#f59e0b',
                                    fontWeight: 600
                                  }}>
                                    Item Note: <span style={{ color: 'var(--text-main)' }}>{item.note}</span>
                                  </div>
                                )}
                              </div>

                              {/* Price Calculation Box */}
                              <div style={{
                                padding: '12px 18px',
                                borderRadius: '14px',
                                background: 'var(--glass-bg)',
                                border: '1px solid var(--glass-border)',
                                textAlign: 'right',
                                minWidth: '170px',
                                flexShrink: 0
                              }}>
                                <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                                  Unit Price: <strong style={{ color: 'var(--text-main)', fontSize: '13px' }}>₹{pInfo.unitPrice.toFixed(2)}</strong> &times; <strong style={{ color: 'var(--primary)', fontSize: '13px' }}>{pInfo.qty}</strong>
                                </div>
                                {pInfo.normalPrice && pInfo.normalPrice > pInfo.unitPrice && (
                                  <div style={{ fontSize: '10px', color: 'var(--text-dim)', textDecoration: 'line-through', marginTop: '2px' }}>
                                    MRP: ₹{pInfo.normalPrice.toFixed(2)}
                                  </div>
                                )}
                                <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px' }}>
                                  GST ({pInfo.gstPercent}%): +₹{pInfo.totalGst.toFixed(2)}
                                </div>
                                <div style={{
                                  fontSize: '16px',
                                  fontWeight: 800,
                                  color: 'var(--text-main)',
                                  marginTop: '6px',
                                  paddingTop: '6px',
                                  borderTop: '1px solid var(--glass-border)'
                                }}>
                                  ₹{pInfo.totalPrice.toFixed(2)}
                                </div>
                              </div>
                            </div>

                            {/* Expandable Technical Specs & Breakdown */}
                            {isExpanded && (
                              <div style={{
                                padding: '14px 18px',
                                borderRadius: '12px',
                                background: 'rgba(99, 102, 241, 0.03)',
                                border: '1px solid rgba(99, 102, 241, 0.15)',
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                                gap: '12px',
                                fontSize: '11px',
                                animation: 'fadeIn 0.2s ease-out'
                              }}>
                                <div>
                                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Package Size (per sellable pack)</span>
                                  <strong style={{ color: 'var(--text-main)' }}>1 {pInfo.packagingType} = {pInfo.unitSize} {pInfo.measurementBasis}</strong>
                                </div>
                                <div>
                                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Total Measurement Quantity</span>
                                  <strong style={{ color: 'var(--text-main)' }}>{pInfo.totalProductWeight} {pInfo.measurementBasis}</strong>
                                </div>
                                <div>
                                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Admin Commission Rate</span>
                                  <strong style={{ color: 'var(--primary)' }}>
                                    {pInfo.commissionRate > 0
                                      ? (pInfo.commissionType === 'percentage' ? `${pInfo.commissionRate}%` : `₹${pInfo.commissionRate} / ${pInfo.measurementBasis}`)
                                      : 'Standard Platform'}
                                  </strong>
                                </div>
                                <div>
                                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Commission Per Package</span>
                                  <strong style={{ color: 'var(--primary)' }}>₹{pInfo.unitCommission.toFixed(2)} / {pInfo.packagingType}</strong>
                                </div>
                                <div>
                                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Total Platform Commission</span>
                                  <strong style={{ color: '#6366f1', fontSize: '12px' }}>₹{pInfo.totalCommission.toFixed(2)}</strong>
                                </div>
                                <div>
                                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Seller Price Per Package</span>
                                  <strong style={{ color: 'var(--text-main)' }}>{pInfo.sellerPrice ? `₹${pInfo.sellerPrice.toFixed(2)} / ${pInfo.packagingType}` : 'N/A'}</strong>
                                </div>
                                <div>
                                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Total Seller Amount (Payout)</span>
                                  <strong style={{ color: '#10b981', fontSize: '12px' }}>₹{pInfo.totalSellerAmount.toFixed(2)}</strong>
                                </div>
                                <div>
                                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Available Inventory</span>
                                  <strong style={{ color: '#10b981' }}>{pInfo.stock} in stock</strong>
                                </div>
                                <div>
                                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Seller Address</span>
                                  <strong style={{ color: 'var(--text-main)' }}>{pInfo.sellerAddress}</strong>
                                </div>
                                {pInfo.returnReason && (
                                  <div style={{ gridColumn: '1 / -1', color: '#f59e0b', paddingTop: '4px' }}>
                                    <strong>Return Reason:</strong> {pInfo.returnReason}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Toggle Button */}
                            <button
                              onClick={() => setExpandedItemIdx(isExpanded ? null : idx)}
                              style={{
                                alignSelf: 'flex-start',
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--primary)',
                                fontSize: '11px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: 0
                              }}
                            >
                              {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                              <span>{isExpanded ? 'Hide Extra Product Specs' : 'View Full Product Specs & Commission'}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Financial Summary & Payment Grid */}
                {(orderModalTab === 'all' || orderModalTab === 'payment') && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                    {/* Payment Info Card */}
                    <div style={{
                      padding: '18px 20px',
                      borderRadius: '16px',
                      background: 'var(--glass-bg)',
                      border: '1px solid var(--glass-border)'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                        <CreditCard size={15} style={{ color: '#3b82f6' }} />
                        <span style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-dim)', letterSpacing: '0.5px' }}>
                          Payment Details
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: 'var(--text-dim)' }}>Payment Method:</span>
                          <strong style={{ color: 'var(--text-main)' }}>{viewingOrder.paymentMethod || 'COD'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                          <span style={{ color: 'var(--text-dim)' }}>Payment Status:</span>
                          <span style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '6px',
                            textTransform: 'uppercase',
                            background: viewingOrder.paymentStatus === 'Completed' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                            color: viewingOrder.paymentStatus === 'Completed' ? '#10b981' : '#f59e0b',
                            border: `1px solid ${viewingOrder.paymentStatus === 'Completed' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`
                          }}>
                            {viewingOrder.paymentStatus || 'Pending'}
                          </span>
                        </div>
                        {viewingOrder.paidAt && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                            <span style={{ color: 'var(--text-dim)' }}>Paid Timestamp:</span>
                            <span style={{ color: 'var(--text-main)' }}>{new Date(viewingOrder.paidAt).toLocaleString()}</span>
                          </div>
                        )}
                        {viewingOrder.paymentScreenshot && (
                          <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--glass-border)' }}>
                            <span style={{ fontSize: '11px', color: 'var(--text-dim)', display: 'block', marginBottom: '6px' }}>Payment Proof Screenshot:</span>
                            <a
                              href={getImageUrl(viewingOrder.paymentScreenshot)}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--primary)', fontSize: '11px', fontWeight: 600, textDecoration: 'none' }}
                            >
                              <ExternalLink size={12} /> View Screenshot
                            </a>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Financial Breakdown Card */}
                    <div style={{
                      padding: '18px 20px',
                      borderRadius: '16px',
                      background: 'var(--glass-bg)',
                      border: '1px solid var(--glass-border)'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                        <IndianRupee size={15} style={{ color: '#10b981' }} />
                        <span style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-dim)', letterSpacing: '0.5px' }}>
                          Financial Ledger Summary
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'var(--text-dim)' }}>Items Subtotal:</span>
                          <strong style={{ color: 'var(--text-main)' }}>
                            ₹{(viewingOrder.items || []).reduce((sum, item) => sum + ((item.price || 0) * (item.quantity || 1)), 0).toFixed(2)}
                          </strong>
                        </div>
                        {Number(viewingOrder.totalGstAmount || viewingOrder.taxAmount || 0) > 0 && (
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: 'var(--text-dim)' }}>Total GST / Tax:</span>
                            <span style={{ color: 'var(--text-main)' }}>
                              + ₹{Number(viewingOrder.totalGstAmount || viewingOrder.taxAmount || 0).toFixed(2)}
                            </span>
                          </div>
                        )}
                        {Number(viewingOrder.discountAmount || 0) > 0 && (
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: 'var(--text-dim)' }}>Discount Applied:</span>
                            <span style={{ color: '#10b981', fontWeight: 600 }}>
                              - ₹{Number(viewingOrder.discountAmount).toFixed(2)}
                            </span>
                          </div>
                        )}
                        {Number(viewingOrder.deliveryFee || 0) > 0 && (
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: 'var(--text-dim)' }}>Delivery / Shipping Fee:</span>
                            <span style={{ color: 'var(--text-main)' }}>
                              + ₹{Number(viewingOrder.deliveryFee).toFixed(2)}
                            </span>
                          </div>
                        )}
                        {(() => {
                          const orderCommission = Number(
                            viewingOrder.totalCommissionAmount !== undefined
                              ? viewingOrder.totalCommissionAmount
                              : (viewingOrder.items || []).reduce((sum, it) => {
                                const itComm = it.totalCommission !== undefined
                                  ? it.totalCommission
                                  : ((it.unitCommission || 0) * (it.quantity || 1));
                                return sum + itComm;
                              }, 0)
                          );
                          return orderCommission > 0 ? (
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6366f1' }}>
                              <span>Platform Commission:</span>
                              <strong>₹{orderCommission.toFixed(2)}</strong>
                            </div>
                          ) : null;
                        })()}
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          paddingTop: '10px',
                          borderTop: '1px solid var(--glass-border)',
                          fontSize: '15px'
                        }}>
                          <strong style={{ color: 'var(--text-main)' }}>Total Amount:</strong>
                          <strong style={{ color: 'var(--primary)', fontSize: '17px' }}>
                            ₹{Number(viewingOrder.totalAmount || 0).toFixed(2)}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Seller Bank Details Card */}
                    {(() => {
                      const modalSellerBanks = getOrderSellersBankDetails(viewingOrder);
                      return (
                        <div style={{
                          gridColumn: '1 / -1',
                          padding: '18px 20px',
                          borderRadius: '16px',
                          background: 'var(--glass-bg)',
                          border: '1px solid var(--glass-border)'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                            <Building2 size={15} style={{ color: '#10b981' }} />
                            <span style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-dim)', letterSpacing: '0.5px' }}>
                              Seller Bank Details
                            </span>
                          </div>
                          {modalSellerBanks.some((s) => s.hasBankDetails) ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                              {modalSellerBanks.filter((s) => s.hasBankDetails).map((sb, sbIdx) => (
                                <div
                                  key={sb.sellerId || `${sb.sellerName}-${sbIdx}`}
                                  style={{
                                    padding: '12px 14px',
                                    borderRadius: '12px',
                                    background: 'var(--card-bg)',
                                    border: '1px solid var(--glass-border)'
                                  }}
                                >
                                  <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--primary)', marginBottom: '8px' }}>
                                    {sb.sellerName}
                                  </div>
                                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
                                    <div>
                                      <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Branch Name</div>
                                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>{sb.branchName || 'N/A'}</div>
                                    </div>
                                    <div>
                                      <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Account Holder Name</div>
                                      <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>{sb.accountHolderName || 'N/A'}</div>
                                    </div>
                                    <div>
                                      <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>Account No</div>
                                      <div style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-main)' }}>{sb.accountNumber || 'N/A'}</div>
                                    </div>
                                    <div>
                                      <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>IFSC Code</div>
                                      <div style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-main)' }}>{sb.ifscCode || 'N/A'}</div>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                              Seller Bank Details Not Available
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Return Request Details Card */}
                {(viewingOrder.returnStatus !== 'None' || viewingOrder.returnReason || hasPendingReturn(viewingOrder)) && (
                  <div style={{
                    padding: '20px 24px',
                    borderRadius: '20px',
                    background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.05) 0%, rgba(99, 102, 241, 0.05) 100%)',
                    border: '1px solid rgba(245, 158, 11, 0.25)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <RefreshCcw size={16} style={{ color: '#f59e0b' }} />
                        <span style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', color: '#f59e0b', letterSpacing: '0.5px' }}>
                          Customer Return Request Details
                        </span>
                      </div>
                      <div>
                        {getStatusBadge(viewingOrder.orderStatus, viewingOrder.returnStatus)}
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', fontSize: '12px' }}>
                      <div style={{ background: 'var(--card-bg)', padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                        <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block', marginBottom: '3px' }}>Return Request Date</span>
                        <strong style={{ color: 'var(--text-main)' }}>
                          {viewingOrder.returnRequestedAt ? new Date(viewingOrder.returnRequestedAt).toLocaleString('en-IN') : 'Submitted with order'}
                        </strong>
                      </div>
                      <div style={{ background: 'var(--card-bg)', padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                        <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block', marginBottom: '3px' }}>Original Delivery Date</span>
                        <strong style={{ color: 'var(--text-main)' }}>
                          {viewingOrder.deliveredAt ? new Date(viewingOrder.deliveredAt).toLocaleString('en-IN') : 'N/A'}
                        </strong>
                      </div>
                      <div style={{ background: 'var(--card-bg)', padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                        <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block', marginBottom: '3px' }}>Customer Return Reason</span>
                        <strong style={{ color: '#f59e0b' }}>
                          {viewingOrder.returnReason || viewingOrder.items?.find(i => i.returnReason)?.returnReason || 'General Return'}
                        </strong>
                      </div>
                    </div>

                    {(viewingOrder.returnComment || viewingOrder.items?.some(i => i.returnComment)) && (
                      <div style={{ background: 'var(--card-bg)', padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--glass-border)', fontSize: '12px' }}>
                        <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>Customer Description / Notes</span>
                        <p style={{ margin: 0, color: 'var(--text-main)', lineHeight: '1.4' }}>
                          {viewingOrder.returnComment || viewingOrder.items?.find(i => i.returnComment)?.returnComment}
                        </p>
                      </div>
                    )}

                    {/* Uploaded Evidence Images */}
                    {(() => {
                      const allReturnImages = [];
                      if (viewingOrder.returnImage) allReturnImages.push(viewingOrder.returnImage);
                      if (Array.isArray(viewingOrder.returnImages)) allReturnImages.push(...viewingOrder.returnImages);
                      if (viewingOrder.items) {
                        viewingOrder.items.forEach(i => {
                          if (i.returnImage && !allReturnImages.includes(i.returnImage)) allReturnImages.push(i.returnImage);
                        });
                      }
                      if (allReturnImages.length === 0) return null;
                      return (
                        <div style={{ background: 'var(--card-bg)', padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                          <span style={{ fontSize: '10px', color: 'var(--text-dim)', fontWeight: 700, textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>
                            Customer Uploaded Return Images ({allReturnImages.length})
                          </span>
                          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                            {allReturnImages.map((imgUri, imgIdx) => (
                              <a
                                key={imgIdx}
                                href={getImageUrl(imgUri)}
                                target="_blank"
                                rel="noreferrer"
                                style={{ display: 'block', position: 'relative', borderRadius: '10px', overflow: 'hidden', border: '1px solid var(--glass-border)' }}
                                title="Click to view full image"
                              >
                                <img
                                  src={getImageUrl(imgUri)}
                                  alt="Return Evidence"
                                  style={{ width: '70px', height: '70px', objectFit: 'cover' }}
                                />
                              </a>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Approval / Rejection Audit Info */}
                    {viewingOrder.returnApprovedAt && (
                      <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', padding: '12px 14px', borderRadius: '12px', fontSize: '12px', color: '#10b981' }}>
                        <strong>Return Approved:</strong> Approved on {new Date(viewingOrder.returnApprovedAt).toLocaleString('en-IN')} by {viewingOrder.returnApprovedBy?.name || 'Authorized Admin'}
                      </div>
                    )}
                    {viewingOrder.returnRejectedAt && (
                      <div style={{ background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)', padding: '12px 14px', borderRadius: '12px', fontSize: '12px', color: '#ef4444' }}>
                        <div style={{ fontWeight: 'bold' }}>Return Rejected on {new Date(viewingOrder.returnRejectedAt).toLocaleString('en-IN')} by {viewingOrder.returnRejectedBy?.name || 'Authorized Admin'}</div>
                        {viewingOrder.returnRejectionReason && (
                          <div style={{ marginTop: '4px' }}><strong>Rejection Reason:</strong> {viewingOrder.returnRejectionReason}</div>
                        )}
                      </div>
                    )}

                    {/* Direct Action Buttons Inside Details Card */}
                    {hasPendingReturn(viewingOrder) && !isDriver && (
                      <div style={{ display: 'flex', gap: '10px', paddingTop: '4px' }}>
                        <button
                          onClick={() => handleApproveReturn(viewingOrder._id)}
                          disabled={approveLoadingId === viewingOrder._id}
                          className="btn-primary"
                          style={{
                            flex: 1,
                            padding: '12px',
                            background: '#10b981',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            fontWeight: 700
                          }}
                        >
                          {approveLoadingId === viewingOrder._id ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                          Approve Return Request
                        </button>
                        <button
                          onClick={() => handleOpenRejectReturnModal(viewingOrder)}
                          style={{
                            flex: 1,
                            padding: '12px',
                            borderRadius: '12px',
                            border: '1px solid rgba(239, 68, 68, 0.4)',
                            background: 'rgba(239, 68, 68, 0.1)',
                            color: '#ef4444',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          <X size={15} /> Reject Return Request
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Additional Information (Notes / Cancellation / Returns) */}
                {(viewingOrder.adminNotes || viewingOrder.notes || viewingOrder.cancellationReason) && (
                  <div style={{
                    padding: '16px 20px',
                    borderRadius: '16px',
                    background: 'rgba(255, 255, 255, 0.02)',
                    border: '1px solid var(--glass-border)',
                    fontSize: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}>
                    <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-dim)' }}>Additional Order Notes & Metadata</span>
                    {viewingOrder.adminNotes && (
                      <div><strong style={{ color: 'var(--text-main)' }}>Admin Notes:</strong> <span style={{ color: 'var(--text-dim)' }}>{viewingOrder.adminNotes}</span></div>
                    )}
                    {viewingOrder.notes && (
                      <div><strong style={{ color: 'var(--text-main)' }}>Customer Notes:</strong> <span style={{ color: 'var(--text-dim)' }}>{viewingOrder.notes}</span></div>
                    )}
                    {viewingOrder.cancellationReason && (
                      <div style={{ color: '#ef4444' }}><strong>Cancellation Reason:</strong> {viewingOrder.cancellationReason}</div>
                    )}
                    {viewingOrder.returnReason && (
                      <div style={{ color: '#f59e0b' }}><strong>Return Reason:</strong> {viewingOrder.returnReason}</div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Modal Footer */}
            <div style={{
              padding: '16px 28px',
              borderTop: '1px solid var(--glass-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '12px',
              background: 'rgba(99, 102, 241, 0.02)'
            }}>
              <button
                onClick={() => {
                  setViewingOrder(null);
                  setViewingOrderError(null);
                }}
                style={{
                  padding: '10px 20px',
                  borderRadius: '10px',
                  border: '1px solid var(--glass-border)',
                  background: 'transparent',
                  color: 'var(--text-main)',
                  fontWeight: 600,
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
              <button
                onClick={() => printOrderDetails(viewingOrder)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 22px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)'
                }}
              >
                <Printer size={16} />
                <span>Print A4 Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product Image Lightbox Preview */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.88)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1300,
            padding: '24px'
          }}
        >
          <div style={{ position: 'relative', maxWidth: '600px', maxHeight: '85vh' }} onClick={e => e.stopPropagation()}>
            <img
              src={previewImage}
              alt="Product Preview"
              style={{ width: '100%', maxHeight: '85vh', objectFit: 'contain', borderRadius: '18px', boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}
            />
            <button
              onClick={() => setPreviewImage(null)}
              style={{
                position: 'absolute',
                top: '-12px',
                right: '-12px',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: '#ef4444',
                color: '#fff',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
              }}
              title="Close image preview"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Return Rejection Reason Modal */}
      {showRejectModal && (
        <div
          onClick={() => !rejectLoading && setShowRejectModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.7)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1250,
            padding: '20px'
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: 'var(--card-bg)',
              border: '1px solid var(--glass-border)',
              borderRadius: '20px',
              padding: '24px',
              width: '100%',
              maxWidth: '480px',
              boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
                  <XCircle size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>Reject Return Request</h3>
                  <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                    Order #{rejectOrder?._id?.slice(-8)?.toUpperCase()}
                  </span>
                </div>
              </div>
              <button
                onClick={() => !rejectLoading && setShowRejectModal(false)}
                disabled={rejectLoading}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-dim)',
                  cursor: 'pointer',
                  padding: '4px'
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px' }}>
                Rejection Reason <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <textarea
                value={rejectionReasonInput}
                onChange={e => setRejectionReasonInput(e.target.value)}
                placeholder="Enter clear reason for rejecting the customer's return request..."
                rows={4}
                disabled={rejectLoading}
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-main)',
                  color: 'var(--text-main)',
                  fontSize: '13px',
                  resize: 'none',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                disabled={rejectLoading}
                style={{
                  padding: '10px 18px',
                  borderRadius: '10px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--card-bg)',
                  color: 'var(--text-main)',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRejectReturn}
                disabled={rejectLoading || !rejectionReasonInput.trim()}
                style={{
                  padding: '10px 20px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#ef4444',
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: rejectLoading || !rejectionReasonInput.trim() ? 'not-allowed' : 'pointer',
                  opacity: rejectLoading || !rejectionReasonInput.trim() ? 0.6 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                {rejectLoading ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Orders;
