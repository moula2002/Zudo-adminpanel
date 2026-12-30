const IST_OFFSET_MS = 330 * 60 * 1000;
const BANGALORE_CUTOFF_HOUR_IST = 10;

const pad2 = (n) => String(n).padStart(2, '0');
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function isBangaloreOrder(order, activeBranchName = '') {
  const candidates = [
    order?.locationName,
    order?.location?.city,
    order?.location?.name,
    order?.location?.dbName,
    order?.shippingAddress?.city,
    ...(Array.isArray(order?.branchNames) ? order.branchNames : []),
    ...(Array.isArray(order?.locations) ? order.locations.flatMap((l) => [l?.city, l?.name, l?.dbName]) : []),
    activeBranchName,
  ];

  return candidates.some((val) => {
    if (!val) return false;
    const s = String(val).trim().toLowerCase();
    return s.includes('bangalore') || s.includes('bengaluru');
  });
}

export function formatDateKeyIST(dateKey) {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '';
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return `${WEEKDAYS_SHORT[utc.getUTCDay()]}, ${pad2(utc.getUTCDate())} ${MONTHS_SHORT[utc.getUTCMonth()]} ${utc.getUTCFullYear()}`;
}

export function calculateBangaloreDeliverySchedule(orderTimeInput = new Date()) {
  const base = orderTimeInput instanceof Date ? orderTimeInput : new Date(orderTimeInput);
  const valid = isNaN(base.getTime()) ? new Date() : base;
  const ist = new Date(valid.getTime() + IST_OFFSET_MS);

  const istHour = ist.getUTCHours();
  const isBeforeCutoff = istHour < BANGALORE_CUTOFF_HOUR_IST;
  const offsetDays = isBeforeCutoff ? 0 : 1;

  const targetUTC = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + offsetDays));
  const expectedDeliveryDateKey = `${targetUTC.getUTCFullYear()}-${pad2(targetUTC.getUTCMonth() + 1)}-${pad2(targetUTC.getUTCDate())}`;
  const expectedDeliveryDisplay = `${WEEKDAYS_SHORT[targetUTC.getUTCDay()]}, ${pad2(targetUTC.getUTCDate())} ${MONTHS_SHORT[targetUTC.getUTCMonth()]} ${targetUTC.getUTCFullYear()}`;

  return {
    isBeforeCutoff,
    isSameDayDelivery: isBeforeCutoff,
    deliveryDayLabel: isBeforeCutoff ? 'Same Day (Before 10 AM IST)' : 'Next Delivery Day (After 10 AM IST)',
    expectedDeliveryDateKey,
    expectedDeliveryDisplay,
    message: isBeforeCutoff
      ? 'Order before 10:00 AM – Get delivery today.'
      : 'Order after 10:00 AM – Get delivery on the next delivery day.',
  };
}

/**
 * Returns calculated Bangalore delivery date info for an order,
 * or null if the order does not belong to Bangalore.
 */
export function getBangaloreOrderDeliveryInfo(order, activeBranchName = '') {
  if (!order) return null;

  if (order.deliveryCutoffApplied && (order.expectedDeliveryDateKey || order.expectedDeliveryDate)) {
    const key = order.expectedDeliveryDateKey || (() => {
      const ist = new Date(new Date(order.expectedDeliveryDate).getTime() + IST_OFFSET_MS);
      return `${ist.getUTCFullYear()}-${pad2(ist.getUTCMonth() + 1)}-${pad2(ist.getUTCDate())}`;
    })();
    return {
      dateDisplay: order.expectedDeliveryDisplay || formatDateKeyIST(key),
      dateKey: key,
      dayLabel: order.expectedDeliveryDayLabel || (order.isSameDayDelivery ? 'Same Day (Today)' : 'Next Delivery Day'),
      isSameDay: Boolean(order.isSameDayDelivery),
      message: order.deliveryScheduleMessage || '',
    };
  }

  if (!isBangaloreOrder(order, activeBranchName)) {
    return null;
  }

  const computed = calculateBangaloreDeliverySchedule(order.createdAt || new Date());
  return {
    dateDisplay: computed.expectedDeliveryDisplay,
    dateKey: computed.expectedDeliveryDateKey,
    dayLabel: computed.isSameDayDelivery ? 'Same Day (Today)' : 'Next Delivery Day',
    isSameDay: computed.isSameDayDelivery,
    message: computed.message,
  };
}
