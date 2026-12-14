export function canReviewB2BDeliveryAddresses(admin) {
  if (['super_admin', 'superadmin'].includes(admin.role)) return true;
  if (admin.targetSegment === 'B2C') return false;

  return admin.role === 'b2b_admin' || (
    ['manager', 'normal_admin'].includes(admin.role) &&
    Boolean(admin.permissions?.includes('manage_b2b_verification'))
  );
}

export function attendanceRoles(admin) {
  const roles = ['driver', 'cash_collector'];
  if (roles.includes(admin.role)) return [];
  if (['super_admin', 'superadmin', 'manager'].includes(admin.role)) return roles;
  return roles.filter(role => admin.permissions?.includes(role === 'driver' ? 'manage_drivers' : 'manage_cash'));
}
