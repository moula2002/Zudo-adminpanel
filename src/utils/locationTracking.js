/**
 * Utilities for accurate GPS coordinate validation, order journey phase detection,
 * distance/duration formatting, and road route resolution.
 * Uses only real stored/live coordinates; never synthesizes dummy coordinates.
 */

const PRE_PICKUP_STATUSES = new Set([
  'pending',
  'confirmed',
  'accepted',
  'packed',
  'assigned',
  'processing',
]);

const POST_PICKUP_STATUSES = new Set([
  'picked up',
  'shipped',
  'out for delivery',
  'delivered',
]);

const INACTIVE_ORDER_STATUSES = new Set([
  'cancelled',
  'rejected',
  'rejected by seller',
  'returned',
  'return requested',
  'return approved',
  'return rejected',
  'return driver assigned',
  'out for return',
  'return picked up',
  'partially returned',
]);

export const getOrderStatusJourneyMode = (status) => {
  switch (String(status || '').trim().toLowerCase()) {
    case 'out for delivery':
      return 'seller';
    case 'picked up':
      return 'customer';
    default:
      return null;
  }
};

/**
 * Validates that a lat/lng pair represents real, non-zero geographic coordinates.
 * @param {number|string|null|undefined} lat
 * @param {number|string|null|undefined} lng
 * @returns {{ lat: number, lng: number } | null}
 */
export const isValidCoordinatePair = (lat, lng) => {
  if (lat === null || lat === undefined || lat === '') return null;
  if (lng === null || lng === undefined || lng === '') return null;

  const numLat = Number(lat);
  const numLng = Number(lng);

  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return null;
  if (Math.abs(numLat) > 90 || Math.abs(numLng) > 180) return null;
  // (0, 0) indicates unset/default coordinates in MongoDB schemas
  if (numLat === 0 && numLng === 0) return null;

  return { lat: numLat, lng: numLng };
};

/**
 * Determines which location-tracking button should be visible for an order.
 * Out for Delivery routes to the seller, and Picked Up routes to the customer.
 * Other statuses retain the pickup-based rules.
 * @param {Object} order
 * @returns {{ hasDriver: boolean, isPickedUp: boolean, showSellerButton: boolean, showCustomerButton: boolean, driverId: string | null }}
 */
export const getOrderJourneyState = (order) => {
  if (!order) {
    return {
      hasDriver: false,
      isPickedUp: false,
      showSellerButton: false,
      showCustomerButton: false,
      driverId: null,
    };
  }

  const rawDriver = order.driverId;
  const driverId = rawDriver
    ? typeof rawDriver === 'object'
      ? rawDriver._id || rawDriver.id || null
      : String(rawDriver)
    : null;

  if (!driverId) {
    return {
      hasDriver: false,
      isPickedUp: false,
      showSellerButton: false,
      showCustomerButton: false,
      driverId: null,
    };
  }

  const normalizedStatus = String(order.orderStatus || '').trim().toLowerCase();
  if (INACTIVE_ORDER_STATUSES.has(normalizedStatus)) {
    return {
      hasDriver: true,
      isPickedUp: false,
      showSellerButton: false,
      showCustomerButton: false,
      driverId: String(driverId),
    };
  }

  const sellerPickups = Array.isArray(order.sellerPickups) ? order.sellerPickups : [];
  const allSellersPickedUp =
    sellerPickups.length > 0 &&
    sellerPickups.every((sp) => POST_PICKUP_STATUSES.has(String(sp?.status || '').trim().toLowerCase()));

  const statusMode = getOrderStatusJourneyMode(normalizedStatus);
  const isPickedUp = statusMode
    ? statusMode === 'customer'
    : POST_PICKUP_STATUSES.has(normalizedStatus) || Boolean(order.pickupCodeVerifiedAt) || allSellersPickedUp;

  const isPrePickupStatus = statusMode === 'seller' || PRE_PICKUP_STATUSES.has(normalizedStatus);

  return {
    hasDriver: true,
    isPickedUp,
    showSellerButton: !isPickedUp && isPrePickupStatus,
    showCustomerButton: isPickedUp,
    driverId: String(driverId),
  };
};

const normalizeText = (val) =>
  String(val || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const addressesMatch = (addrA, addrB) => {
  if (!addrA || !addrB) return false;

  const pinA = normalizeText(addrA.pincode);
  const pinB = normalizeText(addrB.pincode);
  if (pinA && pinB && pinA !== pinB) return false;

  const lineA = normalizeText(addrA.address);
  const lineB = normalizeText(addrB.address);
  if (lineA && lineB) {
    return lineA === lineB || lineA.includes(lineB) || lineB.includes(lineA);
  }

  const cityA = normalizeText(addrA.city);
  const cityB = normalizeText(addrB.city);
  return Boolean(pinA && pinB && pinA === pinB && (!cityA || !cityB || cityA === cityB));
};

/**
 * Extracts unique sellers for an order along with their exact address and GPS coordinates.
 * @param {Object} order
 * @param {Array} sellersList
 * @returns {Array<{ sellerId: string|null, name: string, phone: string, address: string, coords: {lat:number, lng:number}|null, coordSource: string|null, pickupStatus: string, items: Array }>}
 */
export const extractOrderSellers = (order, sellersList = []) => {
  if (!order) return [];

  const sellerMap = new Map();
  const sellerPickups = Array.isArray(order.sellerPickups) ? order.sellerPickups : [];

  (order.items || []).forEach((item) => {
    const populatedSeller =
      item?.seller?.sellerId && typeof item.seller.sellerId === 'object' ? item.seller.sellerId : null;

    const rawSellerId =
      populatedSeller?._id ||
      (typeof item?.seller?.sellerId === 'string' ? item.seller.sellerId : null) ||
      item?.sellerId ||
      (typeof item?.productId?.sellerId === 'object' ? item.productId.sellerId?._id : item?.productId?.sellerId) ||
      null;

    const sellerIdStr = rawSellerId ? String(rawSellerId) : null;
    const matchedCatalogSeller = sellerIdStr
      ? sellersList.find((s) => String(s._id) === sellerIdStr) || null
      : null;

    const sellerProfile = populatedSeller || matchedCatalogSeller;
    const mapKey = sellerIdStr || `name:${normalizeText(item?.seller?.name || sellerProfile?.businessName || sellerProfile?.name || 'seller')}`;

    if (!sellerMap.has(mapKey)) {
      const spEntry = sellerIdStr
        ? sellerPickups.find((sp) => sp?.sellerId && String(sp.sellerId) === sellerIdStr)
        : null;

      const name =
        sellerProfile?.businessName ||
        sellerProfile?.storeName ||
        sellerProfile?.companyName ||
        sellerProfile?.name ||
        item?.seller?.name ||
        'Seller';

      const phone = sellerProfile?.phone || item?.seller?.phone || '';
      const address =
        item?.seller?.address ||
        sellerProfile?.pickupLocation?.address ||
        sellerProfile?.businessAddress ||
        '';

      // Prefer live seller pickupLocation coordinates if available, otherwise order-item snapshot
      const profileCoords = isValidCoordinatePair(
        sellerProfile?.pickupLocation?.lat,
        sellerProfile?.pickupLocation?.lng
      );
      const itemCoords = isValidCoordinatePair(item?.seller?.lat, item?.seller?.lng);

      const coords = profileCoords || itemCoords || null;
      const coordSource = profileCoords
        ? 'Seller Pickup Profile GPS'
        : itemCoords
          ? 'Order Seller Snapshot GPS'
          : null;

      sellerMap.set(mapKey, {
        sellerId: sellerIdStr,
        name,
        phone,
        address,
        coords,
        coordSource,
        pickupStatus: spEntry?.status || order.orderStatus || 'Pending',
        items: [],
      });
    }

    sellerMap.get(mapKey).items.push({
      name: item?.name || item?.productId?.name || 'Product',
      quantity: item?.quantity || 1,
      variantSize: item?.variantSize || '',
    });
  });

  return Array.from(sellerMap.values());
};

/**
 * Extracts customer delivery address and exact GPS coordinates for an order.
 * Only uses user profile saved/B2B coordinates if they match the order's shippingAddress.
 * @param {Object} order
 * @param {Array} usersList
 * @returns {{ name: string, phone: string, addressLine: string, coords: {lat:number, lng:number}|null, coordSource: string|null }}
 */
export const extractCustomerLocation = (order, usersList = []) => {
  const shipping = order?.shippingAddress || {};
  const userObj = order?.userId && typeof order.userId === 'object' ? order.userId : null;
  const userIdStr = userObj?._id ? String(userObj._id) : order?.userId ? String(order.userId) : null;
  const matchedUser = userIdStr ? usersList.find((u) => String(u._id) === userIdStr) || null : null;
  const resolvedUser = matchedUser || userObj;

  const name =
    resolvedUser?.businessName ||
    resolvedUser?.companyName ||
    shipping.name ||
    resolvedUser?.name ||
    'Customer';

  const phone = shipping.phone || resolvedUser?.b2bDeliveryPhone || resolvedUser?.phone || '';

  const addressParts = [
    shipping.address || shipping.addressLine,
    shipping.city,
    shipping.state,
    shipping.pincode ? String(shipping.pincode) : '',
  ].filter(Boolean);
  const addressLine = addressParts.join(', ');

  let coords = isValidCoordinatePair(shipping.lat, shipping.lng);
  let coordSource = coords ? 'Order Delivery GPS' : null;

  if (!coords && resolvedUser) {
    const b2bAddr = resolvedUser.b2bDeliveryAddress;
    if (b2bAddr && addressesMatch(b2bAddr, shipping)) {
      const b2bCoords = isValidCoordinatePair(b2bAddr.lat, b2bAddr.lng);
      if (b2bCoords) {
        coords = b2bCoords;
        coordSource = 'Verified B2B Delivery GPS';
      }
    }
  }

  if (!coords && resolvedUser && Array.isArray(resolvedUser.savedAddresses)) {
    const matchingSaved = resolvedUser.savedAddresses.find(
      (addr) => isValidCoordinatePair(addr?.lat, addr?.lng) && addressesMatch(addr, shipping)
    );
    if (matchingSaved) {
      coords = isValidCoordinatePair(matchingSaved.lat, matchingSaved.lng);
      coordSource = 'Customer Saved Address GPS';
    }
  }

  return {
    name,
    phone,
    addressLine,
    coords,
    coordSource,
  };
};

/**
 * Great-circle Haversine distance in kilometers between two GPS points.
 */
export const calculateHaversineKm = (from, to) => {
  if (!from || !to) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

export const formatDistanceMeters = (meters) => {
  if (meters === null || meters === undefined || !Number.isFinite(Number(meters))) return '--';
  const m = Number(meters);
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(2)} km`;
};

export const formatDurationSeconds = (seconds) => {
  if (seconds === null || seconds === undefined || !Number.isFinite(Number(seconds))) return null;
  const totalMins = Math.max(1, Math.round(Number(seconds) / 60));
  if (totalMins < 60) return `${totalMins} min${totalMins === 1 ? '' : 's'}`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
};

/**
 * Fetches road driving route and distance between two GPS coordinates using OSRM.
 * Falls back cleanly to straight-line Haversine distance if routing service is unreachable.
 */
export const fetchDrivingRoute = async (origin, destination, signal) => {
  const straightKm = calculateHaversineKm(origin, destination);
  const straightMeters = straightKm !== null ? straightKm * 1000 : null;

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`;
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`Routing service responded with ${response.status}`);
    }
    const data = await response.json();
    const primaryRoute = data?.routes?.[0];
    const coords = primaryRoute?.geometry?.coordinates;

    if (data?.code === 'Ok' && Array.isArray(coords) && coords.length >= 2) {
      return {
        routeType: 'road',
        polyline: coords.map(([lng, lat]) => [lat, lng]),
        distanceMeters: primaryRoute.distance ?? straightMeters,
        durationSeconds: primaryRoute.duration ?? null,
      };
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
  }

  return {
    routeType: 'straight',
    polyline: [
      [origin.lat, origin.lng],
      [destination.lat, destination.lng],
    ],
    distanceMeters: straightMeters,
    durationSeconds: null,
  };
};
