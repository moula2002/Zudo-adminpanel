export function canReviewB2BDeliveryAddresses(admin) {
  if (['super_admin', 'superadmin'].includes(admin.role)) return true;
  if (admin.targetSegment === 'B2C') return false;

  return admin.role === 'b2b_admin' || (
    ['manager', 'normal_admin'].includes(admin.role) &&
    Boolean(admin.permissions?.includes('manage_b2b_verification'))
  );
}
