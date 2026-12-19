import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import axios from '../utils/api';
import {
  MapPin,
  MapPinOff,
  Navigation,
  RefreshCw,
  Loader2,
  XCircle,
  Truck,
  Store,
  User,
  Phone,
  Clock,
  Route,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import {
  isValidCoordinatePair,
  extractOrderSellers,
  extractCustomerLocation,
  fetchDrivingRoute,
  formatDistanceMeters,
  formatDurationSeconds,
  getOrderStatusJourneyMode,
} from '../utils/locationTracking';

const createPinIcon = ({ label, color, pulse = false, emoji = '📍' }) =>
  L.divIcon({
    className: 'zudo-journey-pin',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
        <div style="
          background:${color};
          color:#ffffff;
          font-family:'Outfit',sans-serif;
          font-size:11px;
          font-weight:800;
          padding:4px 9px;
          border-radius:999px;
          border:2px solid #ffffff;
          box-shadow:0 4px 14px rgba(15,23,42,0.45);
          white-space:nowrap;
          display:flex;
          align-items:center;
          gap:4px;
        ">
          <span>${emoji}</span>
          <span>${label}</span>
        </div>
        <div style="
          width:12px;
          height:12px;
          border-radius:50%;
          background:${color};
          border:2.5px solid #ffffff;
          margin-top:3px;
          box-shadow:0 0 0 ${pulse ? '6px' : '2px'} ${color}40;
        "></div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });

const JourneyLeafletMap = ({ driverCoords, destCoords, routeInfo, mode, driverName, destName, destAddress }) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    const resizeTimer = setTimeout(() => {
      try {
        map.invalidateSize();
      } catch {
        // Map may already be unmounted
      }
    }, 150);

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        try {
          map.invalidateSize();
        } catch {
          // Ignore resize after unmount
        }
      });
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      clearTimeout(resizeTimer);
      if (resizeObserver) resizeObserver.disconnect();
      try {
        map.remove();
      } catch {
        // Ignore cleanup errors
      }
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    const boundsPoints = [];

    if (routeInfo?.polyline && routeInfo.polyline.length >= 2) {
      const isRoad = routeInfo.routeType === 'road';
      const routeColor = mode === 'seller' ? '#f59e0b' : '#6366f1';

      L.polyline(routeInfo.polyline, {
        color: '#0f172a',
        weight: isRoad ? 7 : 4,
        opacity: 0.25,
        dashArray: isRoad ? null : '8 8',
      }).addTo(layerGroup);

      L.polyline(routeInfo.polyline, {
        color: routeColor,
        weight: isRoad ? 4.5 : 2.5,
        opacity: 0.92,
        dashArray: isRoad ? null : '8 8',
      }).addTo(layerGroup);
    }

    if (driverCoords) {
      const driverMarker = L.marker([driverCoords.lat, driverCoords.lng], {
        icon: createPinIcon({
          label: 'Driver',
          color: '#10b981',
          pulse: Boolean(driverCoords.isLive),
          emoji: '🚚',
        }),
        zIndexOffset: 200,
      }).addTo(layerGroup);

      driverMarker.bindPopup(
        `<div style="font-family:Outfit,sans-serif;min-width:160px;">
          <div style="font-weight:800;font-size:13px;color:#0f172a;">${driverName || 'Assigned Driver'}</div>
          <div style="font-size:11px;color:#059669;font-weight:700;margin-top:2px;">${driverCoords.isLive ? 'Live GPS Location' : 'Last Known GPS'}</div>
          <div style="font-size:11px;color:#475569;font-family:monospace;margin-top:4px;">${driverCoords.lat.toFixed(6)}, ${driverCoords.lng.toFixed(6)}</div>
        </div>`
      );
      boundsPoints.push([driverCoords.lat, driverCoords.lng]);
    }

    if (destCoords) {
      const isSeller = mode === 'seller';
      const destMarker = L.marker([destCoords.lat, destCoords.lng], {
        icon: createPinIcon({
          label: isSeller ? 'Seller' : 'Customer',
          color: isSeller ? '#f59e0b' : '#6366f1',
          pulse: false,
          emoji: isSeller ? '🏪' : '🏠',
        }),
        zIndexOffset: 150,
      }).addTo(layerGroup);

      destMarker.bindPopup(
        `<div style="font-family:Outfit,sans-serif;min-width:180px;">
          <div style="font-weight:800;font-size:13px;color:#0f172a;">${destName || (isSeller ? 'Seller' : 'Customer')}</div>
          ${destAddress ? `<div style="font-size:11px;color:#475569;margin-top:3px;">${destAddress}</div>` : ''}
          <div style="font-size:11px;color:#475569;font-family:monospace;margin-top:4px;">${destCoords.lat.toFixed(6)}, ${destCoords.lng.toFixed(6)}</div>
        </div>`
      );
      boundsPoints.push([destCoords.lat, destCoords.lng]);
    }

    if (boundsPoints.length >= 2) {
      const bounds = L.latLngBounds(boundsPoints);
      if (routeInfo?.polyline?.length >= 2) {
        routeInfo.polyline.forEach((pt) => bounds.extend(pt));
      }
      map.fitBounds(bounds, { padding: [55, 55], maxZoom: 16 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 15);
    }
  }, [driverCoords, destCoords, routeInfo, mode, driverName, destName, destAddress]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '340px',
        borderRadius: '20px',
        overflow: 'hidden',
        border: '1.5px solid var(--glass-border)',
        background: '#0f172a',
        position: 'relative',
        zIndex: 1,
      }}
    />
  );
};

const OrderJourneyTrackingModal = ({
  isOpen,
  onClose,
  order,
  mode: requestedMode = 'seller',
  driverDetails,
  sellers = [],
  users = [],
}) => {
  const [fetchedOrder, setFetchedOrder] = useState(null);
  const [fetchedSellers, setFetchedSellers] = useState([]);
  const [sellerSelection, setSellerSelection] = useState({ key: '', index: 0 });

  const [driverLocation, setDriverLocation] = useState(null);
  const [driverError, setDriverError] = useState(null);
  const [loadingDriver, setLoadingDriver] = useState(false);

  const [routeState, setRouteState] = useState({ key: '', info: null, loadingKey: '' });

  const activeOrder = useMemo(() => {
    if (!order) return null;
    if (fetchedOrder && String(fetchedOrder.details._id) === String(order._id)) {
      // A status update from the Orders page takes precedence over an older fetch.
      if (fetchedOrder.statusAtRequest !== order.orderStatus) {
        return { ...fetchedOrder.details, orderStatus: order.orderStatus };
      }
      return fetchedOrder.details;
    }
    return order;
  }, [order, fetchedOrder]);

  const mode = getOrderStatusJourneyMode(activeOrder?.orderStatus) ?? requestedMode;

  const effectiveSellers = useMemo(
    () => (Array.isArray(fetchedSellers) && fetchedSellers.length > 0 ? fetchedSellers : sellers),
    [fetchedSellers, sellers]
  );

  const driverId = useMemo(() => {
    const raw = activeOrder?.driverId || driverDetails?.id;
    if (!raw) return null;
    return typeof raw === 'object' ? raw._id || raw.id || null : String(raw);
  }, [activeOrder, driverDetails]);

  const sellerTargets = useMemo(
    () => extractOrderSellers(activeOrder, effectiveSellers),
    [activeOrder, effectiveSellers]
  );

  const selectionScopeKey = `${order?._id || ''}-${mode}`;
  const selectedSellerIdx = useMemo(() => {
    if (sellerSelection.key === selectionScopeKey && sellerSelection.index < sellerTargets.length) {
      return sellerSelection.index;
    }
    const firstPendingIdx = sellerTargets.findIndex(
      (s) => !['picked up', 'shipped', 'out for delivery', 'delivered'].includes(String(s.pickupStatus || '').toLowerCase())
    );
    return firstPendingIdx >= 0 ? firstPendingIdx : 0;
  }, [sellerSelection, selectionScopeKey, sellerTargets]);

  const activeSeller = sellerTargets[selectedSellerIdx] || sellerTargets[0] || null;

  const customerTarget = useMemo(
    () => extractCustomerLocation(activeOrder, users),
    [activeOrder, users]
  );

  const destination = useMemo(() => {
    if (mode === 'seller') {
      return {
        label: 'Seller Pickup Location',
        name: activeSeller?.name || 'Seller',
        phone: activeSeller?.phone || '',
        address: activeSeller?.address || 'Seller address unavailable',
        coords: activeSeller?.coords || null,
        coordSource: activeSeller?.coordSource || null,
      };
    }
    return {
      label: 'Customer Delivery Location',
      name: customerTarget?.name || 'Customer',
      phone: customerTarget?.phone || '',
      address: customerTarget?.addressLine || 'Delivery address unavailable',
      coords: customerTarget?.coords || null,
      coordSource: customerTarget?.coordSource || null,
    };
  }, [mode, activeSeller, customerTarget]);

  const fetchLatestDriverGps = useCallback(async () => {
    if (!driverId) {
      setDriverLocation(null);
      setDriverError('No driver assigned to this order.');
      return;
    }

    setLoadingDriver(true);
    setDriverError(null);

    try {
      const { data } = await axios.get(`/drivers/${driverId}/location`, {
        skipCache: true,
        headers: { 'Cache-Control': 'no-cache' },
      });

      const valid = isValidCoordinatePair(data?.lat, data?.lng);
      if (valid && data?.active !== false) {
        setDriverLocation({
          lat: valid.lat,
          lng: valid.lng,
          updatedAt: data.updatedAt || null,
          isLive: true,
        });
        setDriverError(null);
        setLoadingDriver(false);
        return;
      }
    } catch {
      // Fallback to stored currentLocation below
    }

    try {
      const fallbackRaw =
        activeOrder?.driverId?.currentLocation ||
        driverDetails?.raw?.currentLocation;
      const validFallback = isValidCoordinatePair(fallbackRaw?.lat, fallbackRaw?.lng);

      if (validFallback) {
        setDriverLocation({
          lat: validFallback.lat,
          lng: validFallback.lng,
          updatedAt: fallbackRaw?.updatedAt || null,
          isLive: false,
        });
        setDriverError(null);
      } else if (order?._id) {
        const orderRes = await axios.get(`/orders/${order._id}`, {
          skipCache: true,
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (orderRes?.data?._id) {
          setFetchedOrder({ details: orderRes.data, statusAtRequest: order.orderStatus });
          const loc = orderRes.data?.driverId?.currentLocation;
          const validFromOrder = isValidCoordinatePair(loc?.lat, loc?.lng);
          if (validFromOrder) {
            setDriverLocation({
              lat: validFromOrder.lat,
              lng: validFromOrder.lng,
              updatedAt: loc?.updatedAt || null,
              isLive: false,
            });
            setDriverError(null);
            setLoadingDriver(false);
            return;
          }
        }
        setDriverLocation(null);
        setDriverError('Driver live GPS coordinates are not available right now.');
      } else {
        setDriverLocation(null);
        setDriverError('Driver live GPS coordinates are not available right now.');
      }
    } catch (err) {
      setDriverLocation(null);
      setDriverError(err?.response?.data?.message || 'Driver live GPS coordinates are not available right now.');
    } finally {
      setLoadingDriver(false);
    }
  }, [driverId, activeOrder, order, driverDetails]);

  const refreshOrderAndDestination = useCallback(async () => {
    if (!order?._id) return;
    try {
      const orderRes = await axios.get(`/orders/${order._id}`, {
        skipCache: true,
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (orderRes?.data?._id) {
        setFetchedOrder({ details: orderRes.data, statusAtRequest: order.orderStatus });
      }
    } catch {
      // Keep existing order snapshot if single-order fetch fails
    }

    if (mode === 'seller') {
      const missingSellerCoords = extractOrderSellers(activeOrder, effectiveSellers).some((s) => !s.coords);
      if (missingSellerCoords || effectiveSellers.length === 0) {
        try {
          const sellersRes = await axios.get('/sellers', {
            skipCache: true,
            headers: { 'Cache-Control': 'no-cache' },
          });
          if (Array.isArray(sellersRes?.data)) {
            setFetchedSellers(sellersRes.data);
          }
        } catch {
          // Keep existing sellers list if unavailable
        }
      }
    }
  }, [order, mode, activeOrder, effectiveSellers]);

  const fetchDriverGpsRef = useRef(fetchLatestDriverGps);
  const refreshDestRef = useRef(refreshOrderAndDestination);

  useEffect(() => {
    fetchDriverGpsRef.current = fetchLatestDriverGps;
    refreshDestRef.current = refreshOrderAndDestination;
  }, [fetchLatestDriverGps, refreshOrderAndDestination]);

  const handleManualRefresh = useCallback(async () => {
    await Promise.all([fetchLatestDriverGps(), refreshOrderAndDestination()]);
  }, [fetchLatestDriverGps, refreshOrderAndDestination]);

  // Fetch initial data asynchronously on open & poll driver live GPS every 10 seconds
  useEffect(() => {
    if (!isOpen || !order?._id) return;

    const initialTimer = setTimeout(() => {
      fetchDriverGpsRef.current();
      refreshDestRef.current();
    }, 0);

    const pollInterval = setInterval(() => {
      fetchDriverGpsRef.current();
    }, 10000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(pollInterval);
    };
  }, [isOpen, order?._id, driverId, mode]);

  const currentRouteKey =
    isOpen && driverLocation && destination.coords
      ? `${driverLocation.lat},${driverLocation.lng}->${destination.coords.lat},${destination.coords.lng}`
      : '';

  // Calculate driving route & distance whenever driver or destination coordinates change
  useEffect(() => {
    if (!currentRouteKey || !driverLocation || !destination.coords) return;

    const controller = new AbortController();
    const originSnapshot = { lat: driverLocation.lat, lng: driverLocation.lng };
    const destSnapshot = { lat: destination.coords.lat, lng: destination.coords.lng };

    const startTimer = setTimeout(() => {
      setRouteState((prev) => ({ ...prev, loadingKey: currentRouteKey }));
      fetchDrivingRoute(originSnapshot, destSnapshot, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) {
            setRouteState({ key: currentRouteKey, info: result, loadingKey: '' });
          }
        })
        .catch((err) => {
          if (err?.name !== 'AbortError' && !controller.signal.aborted) {
            setRouteState({ key: currentRouteKey, info: null, loadingKey: '' });
          }
        });
    }, 0);

    return () => {
      clearTimeout(startTimer);
      controller.abort();
    };
  }, [currentRouteKey, driverLocation, destination.coords]);

  const routeInfo = currentRouteKey && routeState.key === currentRouteKey ? routeState.info : null;
  const loadingRoute = Boolean(currentRouteKey && routeState.loadingKey === currentRouteKey);

  if (!isOpen || !order) return null;

  const isSellerMode = mode === 'seller';
  const accentColor = isSellerMode ? '#f59e0b' : '#6366f1';
  const orderCode =
    activeOrder?.orderRef ||
    activeOrder?.invoiceNumber ||
    (activeOrder?.orderNumber ? `SNB-${activeOrder.orderNumber}` : `#${String(activeOrder?._id || '').slice(-6).toUpperCase()}`);

  const hasDriverCoords = Boolean(driverLocation);
  const hasDestCoords = Boolean(destination.coords);
  const hasAnyCoords = hasDriverCoords || hasDestCoords;

  const googleMapsDirectionsUrl =
    hasDriverCoords && hasDestCoords
      ? `https://www.google.com/maps/dir/?api=1&origin=${driverLocation.lat},${driverLocation.lng}&destination=${destination.coords.lat},${destination.coords.lng}&travelmode=driving`
      : hasDestCoords
        ? `https://www.google.com/maps/search/?api=1&query=${destination.coords.lat},${destination.coords.lng}`
        : hasDriverCoords
          ? `https://www.google.com/maps/search/?api=1&query=${driverLocation.lat},${driverLocation.lng}`
          : null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.8)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1100,
        padding: '16px',
      }}
      onClick={onClose}
    >
      <div
        className="glass-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '820px',
          maxHeight: '92vh',
          overflowY: 'auto',
          borderRadius: '28px',
          border: '1px solid var(--glass-border)',
          background: 'var(--glass-bg)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.45)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 26px',
            borderBottom: '1px solid var(--glass-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '14px',
                background: isSellerMode ? 'rgba(245, 158, 11, 0.14)' : 'rgba(99, 102, 241, 0.14)',
                border: `1px solid ${isSellerMode ? 'rgba(245, 158, 11, 0.35)' : 'rgba(99, 102, 241, 0.35)'}`,
                color: accentColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {isSellerMode ? <Store size={20} /> : <Navigation size={20} />}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                  {isSellerMode ? 'Driver to Seller Location' : 'Driver to Customer Location'}
                </h3>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    fontFamily: 'monospace',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background: 'rgba(99, 102, 241, 0.12)',
                    color: 'var(--primary)',
                  }}
                >
                  {orderCode}
                </span>
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background: isSellerMode ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                    color: isSellerMode ? '#f59e0b' : '#10b981',
                  }}
                >
                  {activeOrder?.orderStatus || order.orderStatus}
                </span>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: '3px 0 0' }}>
                {isSellerMode
                  ? 'Live driver telemetry & route to seller pickup coordinates'
                  : 'Live driver telemetry & route to customer delivery coordinates'}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={loadingDriver}
              style={{
                background: 'rgba(99, 102, 241, 0.12)',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                color: 'var(--primary)',
                padding: '7px 12px',
                borderRadius: '10px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: loadingDriver ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <RefreshCw size={13} className={loadingDriver ? 'animate-spin' : ''} />
              Refresh GPS
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-dim)',
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
              }}
              aria-label="Close tracking modal"
            >
              <XCircle size={24} />
            </button>
          </div>
        </div>

        <div style={{ padding: '22px 26px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Multi-seller selector (only when order has items from multiple sellers in seller mode) */}
          {isSellerMode && sellerTargets.length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
                Seller Pickup Point:
              </span>
              {sellerTargets.map((seller, idx) => {
                const active = idx === selectedSellerIdx;
                return (
                  <button
                    key={`${seller.sellerId || seller.name}-${idx}`}
                    type="button"
                    onClick={() => setSellerSelection({ key: selectionScopeKey, index: idx })}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '10px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: active ? '1px solid #f59e0b' : '1px solid var(--glass-border)',
                      background: active ? 'rgba(245, 158, 11, 0.15)' : 'var(--card-bg)',
                      color: active ? '#f59e0b' : 'var(--text-main)',
                    }}
                  >
                    {seller.name} ({seller.pickupStatus})
                  </button>
                );
              })}
            </div>
          )}

          {/* Distance & ETA Summary Strip */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '12px',
            }}
          >
            <div
              style={{
                padding: '12px 16px',
                borderRadius: '16px',
                background: 'var(--card-bg)',
                border: '1px solid var(--glass-border)',
              }}
            >
              <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Route size={12} style={{ color: accentColor }} /> Distance
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                {loadingRoute ? (
                  <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>Calculating...</span>
                ) : routeInfo?.distanceMeters != null ? (
                  formatDistanceMeters(routeInfo.distanceMeters)
                ) : (
                  <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>Unavailable</span>
                )}
              </div>
              {routeInfo && (
                <div style={{ fontSize: '10px', color: 'var(--text-dim)', marginTop: '2px' }}>
                  {routeInfo.routeType === 'road' ? 'Driving road route' : 'Direct distance (road route unavailable)'}
                </div>
              )}
            </div>

            <div
              style={{
                padding: '12px 16px',
                borderRadius: '16px',
                background: 'var(--card-bg)',
                border: '1px solid var(--glass-border)',
              }}
            >
              <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Clock size={12} style={{ color: '#10b981' }} /> Est. Travel Time
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                {loadingRoute ? (
                  <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>Calculating...</span>
                ) : routeInfo?.durationSeconds != null ? (
                  formatDurationSeconds(routeInfo.durationSeconds)
                ) : (
                  <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>Unavailable</span>
                )}
              </div>
              <div style={{ fontSize: '10px', color: '#10b981', marginTop: '2px', fontWeight: 600 }}>
                Auto-syncs every 10s
              </div>
            </div>

            <div
              style={{
                padding: '12px 16px',
                borderRadius: '16px',
                background: 'var(--card-bg)',
                border: '1px solid var(--glass-border)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase' }}>
                External Navigation
              </div>
              {googleMapsDirectionsUrl ? (
                <a
                  href={googleMapsDirectionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    marginTop: '6px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '8px 12px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 700,
                    textDecoration: 'none',
                  }}
                >
                  <ExternalLink size={13} />
                  {hasDriverCoords && hasDestCoords ? 'Open Route in Google Maps' : 'Open Pin in Google Maps'}
                </a>
              ) : (
                <span style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '6px' }}>
                  No GPS coordinates to navigate
                </span>
              )}
            </div>
          </div>

          {/* Partial / Unavailable GPS Warnings */}
          {(!hasDriverCoords || !hasDestCoords) && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: '14px',
                background: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                color: '#f59e0b',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
              <div>
                {!hasDriverCoords && !hasDestCoords
                  ? `Both driver GPS coordinates and ${isSellerMode ? 'seller' : 'customer'} GPS coordinates are currently unavailable for this order.`
                  : !hasDriverCoords
                    ? `${driverError || 'Driver live GPS coordinates are unavailable.'} Showing ${isSellerMode ? 'seller' : 'customer'} exact GPS location only.`
                    : `${isSellerMode ? 'Seller' : 'Customer'} GPS coordinates are unavailable on this record. Showing driver's live GPS location only.`}
              </div>
            </div>
          )}

          {/* Map Viewport or Graceful Unavailable State */}
          {loadingDriver && !hasAnyCoords ? (
            <div
              style={{
                height: '340px',
                borderRadius: '20px',
                border: '1px solid var(--glass-border)',
                background: 'var(--card-bg)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
              }}
            >
              <Loader2 size={28} className="animate-spin" style={{ color: 'var(--primary)' }} />
              <span style={{ fontSize: '13px', color: 'var(--text-dim)', fontWeight: 600 }}>
                Fetching latest GPS coordinates...
              </span>
            </div>
          ) : hasAnyCoords ? (
            <JourneyLeafletMap
              driverCoords={driverLocation}
              destCoords={destination.coords}
              routeInfo={routeInfo}
              mode={mode}
              driverName={driverDetails?.name || activeOrder?.driverId?.name}
              destName={destination.name}
              destAddress={destination.address}
            />
          ) : (
            <div
              style={{
                height: '260px',
                borderRadius: '20px',
                border: '1px dashed var(--glass-border)',
                background: 'var(--card-bg)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                padding: '24px',
                gap: '10px',
              }}
            >
              <div
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '16px',
                  background: 'rgba(239, 68, 68, 0.1)',
                  color: '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MapPinOff size={26} />
              </div>
              <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-main)' }}>
                GPS Coordinates Unavailable
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text-dim)', maxWidth: '400px', margin: 0, lineHeight: 1.5 }}>
                Neither the driver&apos;s live GPS beacon nor the {isSellerMode ? 'seller pickup' : 'customer delivery'} GPS coordinates are registered yet. No approximate pin is shown to avoid inaccurate tracking.
              </p>
            </div>
          )}

          {/* Origin (Driver) & Destination (Seller/Customer) Details Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
            {/* Driver Card */}
            <div
              style={{
                padding: '16px',
                borderRadius: '16px',
                background: 'var(--card-bg)',
                border: '1px solid var(--glass-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#10b981', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Truck size={14} /> Driver (Origin)
                </span>
                {driverLocation ? (
                  <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
                    {driverLocation.isLive ? 'LIVE GPS' : 'LAST KNOWN GPS'}
                  </span>
                ) : (
                  <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', background: 'rgba(239, 68, 68, 0.14)', color: '#ef4444' }}>
                    GPS OFFLINE
                  </span>
                )}
              </div>

              <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-main)' }}>
                {driverDetails?.name || activeOrder?.driverId?.name || 'Assigned Driver'}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '12px', color: 'var(--text-dim)' }}>
                {(driverDetails?.phone || activeOrder?.driverId?.phone) && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Phone size={12} /> {driverDetails?.phone || activeOrder?.driverId?.phone}
                  </span>
                )}
                {(driverDetails?.vehicle || activeOrder?.driverId?.vehicleNo || activeOrder?.driverId?.vehicleDetails) && (
                  <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--primary)' }}>
                    {driverDetails?.vehicle || activeOrder?.driverId?.vehicleNo || activeOrder?.driverId?.vehicleDetails}
                  </span>
                )}
              </div>

              {driverLocation ? (
                <div style={{ fontSize: '11px', color: 'var(--text-dim)', borderTop: '1px solid var(--glass-border)', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <span style={{ fontFamily: 'monospace', color: 'var(--text-main)', fontWeight: 600 }}>
                    {driverLocation.lat.toFixed(6)}, {driverLocation.lng.toFixed(6)}
                  </span>
                  {driverLocation.updatedAt && (
                    <span>Updated {new Date(driverLocation.updatedAt).toLocaleTimeString()}</span>
                  )}
                </div>
              ) : (
                <div style={{ fontSize: '11px', color: '#ef4444', borderTop: '1px solid var(--glass-border)', paddingTop: '8px' }}>
                  {driverError || 'GPS coordinates unavailable'}
                </div>
              )}
            </div>

            {/* Destination Card (Seller or Customer) */}
            <div
              style={{
                padding: '16px',
                borderRadius: '16px',
                background: 'var(--card-bg)',
                border: '1px solid var(--glass-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    color: accentColor,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {isSellerMode ? <Store size={14} /> : <User size={14} />}
                  {destination.label}
                </span>
                {destination.coords ? (
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: '999px',
                      background: isSellerMode ? 'rgba(245, 158, 11, 0.14)' : 'rgba(99, 102, 241, 0.14)',
                      color: accentColor,
                    }}
                  >
                    GPS VERIFIED
                  </span>
                ) : (
                  <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', background: 'rgba(239, 68, 68, 0.14)', color: '#ef4444' }}>
                    NO GPS
                  </span>
                )}
              </div>

              <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-main)' }}>
                {destination.name}
              </div>

              {destination.phone && (
                <div style={{ fontSize: '12px', color: 'var(--text-dim)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Phone size={12} /> {destination.phone}
                </div>
              )}

              <div style={{ fontSize: '12px', color: 'var(--text-dim)', lineHeight: 1.4, display: 'flex', alignItems: 'flex-start', gap: '5px' }}>
                <MapPin size={13} style={{ flexShrink: 0, marginTop: '2px', color: accentColor }} />
                <span>{destination.address}</span>
              </div>

              {destination.coords ? (
                <div style={{ fontSize: '11px', color: 'var(--text-dim)', borderTop: '1px solid var(--glass-border)', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <span style={{ fontFamily: 'monospace', color: 'var(--text-main)', fontWeight: 600 }}>
                    {destination.coords.lat.toFixed(6)}, {destination.coords.lng.toFixed(6)}
                  </span>
                  {destination.coordSource && <span>{destination.coordSource}</span>}
                </div>
              ) : (
                <div style={{ fontSize: '11px', color: '#ef4444', borderTop: '1px solid var(--glass-border)', paddingTop: '8px' }}>
                  GPS coordinates unavailable for this {isSellerMode ? 'seller' : 'delivery address'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderJourneyTrackingModal;
