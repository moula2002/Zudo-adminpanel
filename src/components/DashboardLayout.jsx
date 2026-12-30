import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Loader2,
  LayoutDashboard,
  Package,
  Layers,
  Truck,
  Users,
  Upload,
  LogOut,
  ChevronRight,
  ShieldCheck,
  ShoppingBag,
  MessageSquare,
  BarChart3,
  Store,
  Wallet,
  Bell,
  Megaphone,
  Sun,
  Moon,
  MapPin,
  Image,
  User,
  ChevronDown,
  CheckCircle2,
  CalendarDays,
  Percent,
  Ticket,
  FileSpreadsheet,
  ReceiptIndianRupee,
  Menu,
  X,
  Settings
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import api, { cancelAllPendingRequests } from '../utils/api';
import { attendanceRoles, canReviewB2BDeliveryAddresses } from '../utils/adminPermissions';

const DashboardLayout = ({ children }) => {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const admin = JSON.parse(localStorage.getItem('zudo_admin_user') || '{}');

  const [locations, setLocations] = React.useState([]);
  const [isFetchingLocations, setIsFetchingLocations] = React.useState(false);
  const [locDropdownOpen, setLocDropdownOpen] = React.useState(false);
  const [activeDbName, setActiveDbName] = React.useState(localStorage.getItem('zudo_admin_db_name') || 'global');
  const locationChangeTimeout = React.useRef(null);
  const currentLocId = localStorage.getItem('zudo_admin_location') || admin.locationId;

  const [isSwitchingLocation, setIsSwitchingLocation] = React.useState(false);
  const [switchingLocationName, setSwitchingLocationName] = React.useState('');

  React.useEffect(() => {
    let timeoutId;
    const handleApiLoading = (e) => {
      if (isSwitchingLocation && e.detail === 0) {
        timeoutId = setTimeout(() => {
          setIsSwitchingLocation(false);
        }, 600);
      }
    };
    window.addEventListener('apiLoadingChange', handleApiLoading);
    return () => {
      window.removeEventListener('apiLoadingChange', handleApiLoading);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [isSwitchingLocation]);

  // Responsive & persistent sidebar state
  const [isMobile, setIsMobile] = React.useState(() => typeof window !== 'undefined' && window.innerWidth <= 1024);
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(() => {
    try {
      return localStorage.getItem('zudo_admin_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const isSidebarCollapsed = !isMobile && sidebarCollapsed;

  const handleToggleSidebar = () => {
    if (isMobile) {
      setSidebarOpen(prev => !prev);
    } else {
      setSidebarCollapsed(prev => {
        const next = !prev;
        try {
          localStorage.setItem('zudo_admin_sidebar_collapsed', String(next));
        } catch {
          // Ignore storage error
        }
        return next;
      });
    }
  };

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 1024);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Auto close sidebar on path change for mobile
  React.useEffect(() => {
    if (isMobile) {
      setSidebarOpen(false);
    }
  }, [location.pathname, isMobile]);

  // Lock body scroll when mobile sidebar is open
  React.useEffect(() => {
    if (isMobile && sidebarOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobile, sidebarOpen]);

  React.useEffect(() => {
    if (admin.role === 'super_admin') {
      fetchLocations();
    }
  }, [admin.role]);

  const fetchLocations = async () => {
    try {
      setIsFetchingLocations(true);
      const { data } = await api.get('/locations/active');
      setLocations(data);

      // Auto-migrate existing sessions that don't have db_name yet
      const currentLocId = localStorage.getItem('zudo_admin_location');
      if (currentLocId && !localStorage.getItem('zudo_admin_db_name')) {
        const selectedLoc = data.find(l => l._id === currentLocId);
        if (selectedLoc) {
          const dbIdentifier = selectedLoc.dbName || selectedLoc.name || `zudo-${selectedLoc.city.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
          localStorage.setItem('zudo_admin_db_name', dbIdentifier);
          setActiveDbName(dbIdentifier);
        }
      }
    } catch (err) {
      console.error('Failed to fetch locations', err);
    } finally {
      setIsFetchingLocations(false);
    }
  };

  const handleLocationChange = (locId) => {
    // Clear any pending debounced location switches
    if (locationChangeTimeout.current) clearTimeout(locationChangeTimeout.current);

    // Debounce the actual switch to prevent rapid clicking from triggering massive bursts
    locationChangeTimeout.current = setTimeout(() => {
      // Instantly abort all inflight network requests to prevent 429 errors from stacking
      cancelAllPendingRequests();

      let newDbName = 'global';
      if (locId === 'global') {
        localStorage.setItem('zudo_admin_location', 'global');
        localStorage.setItem('zudo_admin_db_name', 'global');
        setSwitchingLocationName('Global Access');
      } else {
        localStorage.setItem('zudo_admin_location', locId);
        const selectedLoc = locations.find(l => l._id === locId);
        if (selectedLoc) {
          newDbName = selectedLoc.dbName || selectedLoc.name || `zudo-${selectedLoc.city.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
          localStorage.setItem('zudo_admin_db_name', newDbName);
          setSwitchingLocationName(selectedLoc.city);
        } else {
          localStorage.removeItem('zudo_admin_db_name');
          setSwitchingLocationName('Location Data');
        }
      }
      
      setIsSwitchingLocation(true);
      // Soft-reload the main view by updating the key
      setActiveDbName(newDbName);
      setLocDropdownOpen(false);

      // Fallback timeout in case no API requests are made
      setTimeout(() => {
        setIsSwitchingLocation((prev) => {
          if (prev) return false;
          return prev;
        });
      }, 3000);
    }, 300);
  };

  const handleLogout = () => {
    localStorage.removeItem('zudo_admin_token');
    localStorage.removeItem('zudo_admin_user');
    localStorage.removeItem('zudo_admin_location');
    localStorage.removeItem('zudo_admin_db_name');
    navigate('/login');
  };

  const hasPerm = (perm) => {
    if (admin.role === 'super_admin' || admin.role === 'manager') return true;
    if (perm === 'manage_profile') return true;
    return admin.permissions && admin.permissions.includes(perm);
  };

  const rawMenuItems = [
    { id: 'dashboard', to: '/', icon: LayoutDashboard, label: 'Dashboard', perm: 'view_dashboard' },
    { id: 'orders', to: '/orders', icon: ShoppingBag, label: 'Orders', perm: 'manage_orders' },
    { id: 'delivery-charges', to: '/delivery-charges', icon: Truck, label: 'Delivery Charges', perm: 'manage_deliveries' },
    { id: 'district-delivery-info', to: '/district-delivery-info', icon: CalendarDays, label: 'District-Wise Delivery Management', perm: 'manage_deliveries' },
    { id: 'pickups', to: '/pickups', icon: MapPin, label: 'Pickups', perm: 'manage_orders' },
    { id: 'invoices', to: '/invoices', icon: ReceiptIndianRupee, label: 'Invoices', perm: 'manage_invoices' },
    { id: 'reports', to: '/reports', icon: FileSpreadsheet, label: 'Reports', perm: 'view_dashboard' },
    { id: 'products', to: '/products', icon: Package, label: 'Products', perm: 'manage_products' },
    { id: 'categories', to: '/categories', icon: Layers, label: 'Categories', perm: 'manage_categories' },
    { id: 'subcategories', to: '/subcategories', icon: Layers, label: 'Subcategories', perm: 'manage_subcategories' },
    { id: 'commissions', to: '/commissions', icon: Percent, label: 'Commission Management', perm: 'view_dashboard' },
    { id: 'coupons', to: '/coupons', icon: Ticket, label: 'Coupons', perm: 'view_dashboard' },
    { id: 'sales', to: '/sales', icon: Users, label: 'Sales Team', perm: 'manage_admins' },
    { id: 'drivers', to: '/drivers', icon: Truck, label: 'Drivers', perm: 'manage_drivers' },
    { id: 'attendance', to: '/attendance', icon: CalendarDays, label: 'Attendance Management', visible: attendanceRoles(admin).length > 0 },
    { id: 'sellers', to: '/sellers', icon: Store, label: 'Sellers', perm: 'manage_sellers' },
    { id: 'popup-ads', to: '/popup-ads', icon: Megaphone, label: 'Popup Ads', perm: 'view_dashboard' },
    { id: 'banners', to: '/banners', icon: Image, label: 'Banners', perm: 'view_dashboard' },
    { id: 'users', to: '/users', icon: Users, label: 'Users', perm: 'manage_users' },
    { id: 'admins', to: '/admins', icon: Users, label: 'Admin Management', perm: 'manage_admins' },
    { id: 'b2b-verification', to: '/b2b-verification', icon: ShieldCheck, label: 'B2B Verification', perm: 'manage_b2b_verification' },
    { id: 'b2b-delivery-address-requests', to: '/b2b-delivery-address-requests', icon: MapPin, label: 'B2B Delivery Address Requests', visible: canReviewB2BDeliveryAddresses(admin) },
    // Hidden for now; preserved for future use
    { id: 'payments', to: '/payments', icon: Wallet, label: 'Payments', perm: 'manage_sellers', visible: false },
    { id: 'cash', to: '/cash', icon: Wallet, label: 'Cash Management', perm: 'manage_cash' },
    { id: 'locations', to: '/locations', icon: MapPin, label: 'Locations', perm: 'manage_locations' },
    { id: 'reviews', to: '/reviews', icon: MessageSquare, label: 'Reviews', perm: 'manage_reviews' },
    { id: 'notifications', to: '/notifications', icon: Bell, label: 'Notifications', perm: 'view_dashboard' },
    { id: 'settings', to: '/settings', icon: Settings, label: 'Settings', perm: 'view_dashboard' },
    { id: 'profile', to: '/profile', icon: User, label: 'My Profile', perm: 'manage_profile' }
  ];

  const menuItems = React.useMemo(() => {
    return rawMenuItems
      .map(item => {
        if (item.children) {
          return {
            ...item,
            children: item.children.filter(c => !c.perm || hasPerm(c.perm))
          };
        }
        return item;
      })
      .filter(item => {
        if (item.visible === false) return false;
        const hasParentPerm = !item.perm || hasPerm(item.perm);
        const hasChildPerm = item.children && item.children.length > 0;
        return hasParentPerm || hasChildPerm;
      });
  }, [admin.role, admin.permissions, admin.targetSegment]);

  const [openSubmenus, setOpenSubmenus] = React.useState({});
  const navRef = React.useRef(null);

  const isItemActive = React.useCallback((item) => {
    if (item.to === '/') {
      return location.pathname === '/';
    }
    if (location.pathname === item.to) {
      return true;
    }
    if (item.id === 'products' && (location.pathname === '/add-product' || location.pathname.startsWith('/edit-product/'))) {
      return true;
    }
    if (item.id === 'sellers' && (location.pathname === '/sellers/history' || location.pathname === '/history' || location.pathname.startsWith('/sellers/'))) {
      return true;
    }
    if (item.children && item.children.length > 0) {
      return item.children.some(c => location.pathname === c.to.split('?')[0]);
    }
    return false;
  }, [location.pathname]);

  // Keep active submenu open automatically if children exist
  React.useEffect(() => {
    menuItems.forEach(item => {
      if (item.children) {
        const isParentActive = location.pathname === item.to;
        const hasActiveChild = item.children.some(child => location.pathname === child.to.split('?')[0]);
        if (isParentActive || hasActiveChild) {
          setOpenSubmenus(prev => ({ ...prev, [item.id]: true }));
        }
      }
    });
  }, [location.pathname, menuItems]);

  // Auto scroll active sidebar item into view cleanly & smooth scroll page top on route change
  React.useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (navRef.current) {
      const activeEl = navRef.current.querySelector('[data-active="true"]');
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, [location.pathname]);

  const toggleSubmenu = (itemId, e) => {
    e.stopPropagation();
    e.preventDefault();
    setOpenSubmenus(prev => ({
      ...prev,
      [itemId]: !prev[itemId]
    }));
  };

  const getPageTitle = () => {
    for (const item of menuItems) {
      if (item.children) {
        for (const child of item.children) {
          if (location.pathname === child.to.split('?')[0]) {
            return `${item.label} / ${child.label}`;
          }
        }
      }
      if (item.to === location.pathname) {
        return item.label;
      }
    }
    if (location.pathname.startsWith('/edit-product')) return 'Edit Product';
    if (location.pathname === '/add-product') return 'Add Product';
    if (location.pathname === '/pickups') return 'Pickups';
    if (location.pathname === '/deliveries') return 'Deliveries Slots';
    return 'Dashboard';
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', flexDirection: 'row', position: 'relative' }}>
      {/* Mobile Backdrop */}
      {isMobile && (
        <div
          onClick={() => setSidebarOpen(false)}
          aria-hidden={!sidebarOpen}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            zIndex: 9998,
            opacity: sidebarOpen ? 1 : 0,
            pointerEvents: sidebarOpen ? 'auto' : 'none',
            transition: 'opacity 0.3s ease'
          }}
        />
      )}

      {/* Sidebar */}
      <aside className="animate-slide" style={{
        width: isMobile ? '280px' : (isSidebarCollapsed ? '82px' : '280px'),
        padding: isSidebarCollapsed ? '24px 10px' : '24px 14px',
        margin: isMobile ? '0' : '16px',
        display: 'flex',
        flexDirection: 'column',
        position: 'fixed',
        height: isMobile ? '100vh' : 'calc(100vh - 32px)',
        zIndex: isMobile ? 9999 : 30,
        top: isMobile ? 0 : '16px',
        left: isMobile ? 0 : '16px',
        bottom: isMobile ? 0 : '16px',
        borderRadius: isMobile ? '0 24px 24px 0' : '16px',
        transform: isMobile ? (sidebarOpen ? 'translateX(0)' : 'translateX(-110%)') : 'none',
        transition: 'width 0.32s cubic-bezier(0.22, 1, 0.36, 1), padding 0.3s cubic-bezier(0.22, 1, 0.36, 1), transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), margin 0.3s, height 0.3s, border-radius 0.3s',
        overflow: 'visible',
        boxSizing: 'border-box',
        background: isMobile ? (theme === 'dark' ? '#0f172a' : '#ffffff') : 'var(--glass-bg)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid var(--glass-border)',
        boxShadow: isMobile && sidebarOpen ? '0 20px 40px rgba(0,0,0,0.35)' : 'none'
      }}>
        {!isMobile && (
          <button
            type="button"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            onClick={handleToggleSidebar}
            style={{
              position: 'absolute',
              right: '-16px',
              top: '50%',
              transform: 'translateY(-50%)',
              width: '32px',
              height: '44px',
              padding: 0,
              borderRadius: '9999px',
              border: theme === 'dark' ? '1px solid rgba(129, 140, 248, 0.35)' : '1px solid rgba(99, 102, 241, 0.25)',
              background: theme === 'dark' ? '#1e293b' : '#ffffff',
              color: '#6366f1',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 14px rgba(15, 23, 42, 0.14)',
              zIndex: 40,
              transition: 'background-color 0.2s ease, box-shadow 0.2s ease'
            }}
          >
            <ChevronRight
              size={18}
              style={{
                transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                transform: sidebarCollapsed ? 'rotate(0deg)' : 'rotate(180deg)'
              }}
            />
          </button>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <div style={{
          padding: isSidebarCollapsed ? '4px 0 18px' : '4px 12px 20px',
          display: 'flex',
          justifyContent: isSidebarCollapsed ? 'center' : 'space-between',
          alignItems: 'center',
          flexShrink: 0
        }}>
          <div style={{ textAlign: isSidebarCollapsed ? 'center' : 'left' }}>
            <h1 style={{
              fontSize: isSidebarCollapsed ? '22px' : '26px',
              fontWeight: 800,
              background: 'linear-gradient(135deg, #6366f1, #ec4899)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              letterSpacing: '0.5px',
              margin: 0
            }}>{isSidebarCollapsed ? 'Z' : 'ZUDO'}</h1>
            {!isSidebarCollapsed && (
              <p style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px', fontWeight: 500, whiteSpace: 'nowrap' }}>Admin Panel v1.0</p>
            )}
          </div>
          {isMobile && (
            <button
              onClick={() => setSidebarOpen(false)}
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: 'none',
                color: 'var(--text-main)',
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
          )}
        </div>

        <nav
          ref={navRef}
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
            scrollBehavior: 'smooth',
            paddingRight: isSidebarCollapsed ? '0' : '6px',
            display: 'flex',
            flexDirection: 'column',
            gap: '3px'
          }}
          className="custom-scrollbar"
        >
          {menuItems.map((item) => {
            const isActive = isItemActive(item);
            const hasChildren = item.children && item.children.length > 0;
            const isExpanded = !!openSubmenus[item.id];

            return (
              <div key={item.id} style={{ position: 'relative' }}>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <Link
                    to={item.to}
                    data-active={isActive ? 'true' : 'false'}
                    onClick={() => {
                      if (isMobile) setSidebarOpen(false);
                      if (hasChildren && !isExpanded) {
                        setOpenSubmenus(prev => ({ ...prev, [item.id]: true }));
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: isSidebarCollapsed ? 'center' : 'flex-start',
                      gap: isSidebarCollapsed ? '0' : '12px',
                      padding: isSidebarCollapsed ? '11px' : '10px 14px',
                      paddingRight: isSidebarCollapsed ? '11px' : (hasChildren ? '36px' : '14px'),
                      borderRadius: '12px',
                      width: '100%',
                      textDecoration: 'none',
                      color: isActive ? '#ffffff' : 'var(--text-dim)',
                      background: isActive
                        ? 'linear-gradient(135deg, #6366f1, #8b5cf6)'
                        : 'transparent',
                      border: '1px solid transparent',
                      transition: 'all 0.2s ease',
                      boxShadow: isActive ? '0 4px 15px rgba(99, 102, 241, 0.35)' : 'none',
                      boxSizing: 'border-box'
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.06)';
                        e.currentTarget.style.color = 'var(--text-main)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.background = 'transparent';
                        e.currentTarget.style.color = 'var(--text-dim)';
                      }
                    }}
                    title={item.label}
                  >
                    <item.icon size={18} style={{ flexShrink: 0, opacity: isActive ? 1 : 0.85 }} />
                    {!isSidebarCollapsed && (
                      <span style={{
                        fontWeight: isActive ? 600 : 500,
                        fontSize: '13.5px',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {item.label}
                      </span>
                    )}
                  </Link>

                  {hasChildren && !isSidebarCollapsed && (
                    <button
                      type="button"
                      onClick={(e) => toggleSubmenu(item.id, e)}
                      style={{
                        position: 'absolute',
                        right: '8px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        color: isActive ? '#fff' : 'var(--text-dim)',
                        cursor: 'pointer',
                        padding: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '6px',
                        transition: '0.2s',
                        zIndex: 2
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.1)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                      title={isExpanded ? 'Collapse' : 'Expand'}
                    >
                      <ChevronDown
                        size={14}
                        style={{
                          transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                          transform: isExpanded ? 'rotate(0deg)' : 'rotate(-90deg)'
                        }}
                      />
                    </button>
                  )}
                </div>

                {hasChildren && isExpanded && !isSidebarCollapsed && (
                  <div
                    className="submenu-smooth"
                    style={{
                      margin: '4px 0 6px 18px',
                      paddingLeft: '12px',
                      borderLeft: '2px solid rgba(99, 102, 241, 0.25)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '3px'
                    }}
                  >
                    {item.children.map((child) => {
                      const childActive = location.pathname === child.to.split('?')[0];
                      const ChildIcon = child.icon;
                      return (
                        <Link
                          key={child.id}
                          to={child.to}
                          data-active={childActive ? 'true' : 'false'}
                          onClick={() => {
                            if (isMobile) setSidebarOpen(false);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '8px 12px',
                            borderRadius: '10px',
                            textDecoration: 'none',
                            fontSize: '13px',
                            color: childActive ? '#ffffff' : 'var(--text-dim)',
                            background: childActive
                              ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.9), rgba(139, 92, 246, 0.9))'
                              : 'transparent',
                            boxShadow: childActive ? '0 2px 10px rgba(99, 102, 241, 0.25)' : 'none',
                            border: childActive ? '1px solid rgba(255, 255, 255, 0.2)' : '1px solid transparent',
                            transition: 'all 0.2s ease',
                            fontWeight: childActive ? 600 : 500
                          }}
                          onMouseEnter={(e) => {
                            if (!childActive) {
                              e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)';
                              e.currentTarget.style.color = 'var(--text-main)';
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!childActive) {
                              e.currentTarget.style.background = 'transparent';
                              e.currentTarget.style.color = 'var(--text-dim)';
                            }
                          }}
                          title={child.label}
                        >
                          {ChildIcon ? (
                            <ChildIcon size={14} style={{ opacity: childActive ? 1 : 0.75, flexShrink: 0 }} />
                          ) : (
                            <span style={{
                              width: '5px',
                              height: '5px',
                              borderRadius: '50%',
                              background: childActive ? '#fff' : 'var(--text-dim)',
                              display: 'inline-block',
                              flexShrink: 0
                            }} />
                          )}
                          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {child.label}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="glass-card" style={{ padding: isSidebarCollapsed ? '10px 8px' : '12px 14px', borderRadius: '14px', marginTop: '14px', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: isSidebarCollapsed ? 'center' : 'flex-start', gap: isSidebarCollapsed ? '0' : '10px', marginBottom: isSidebarCollapsed ? '10px' : '12px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #ec4899, #8b5cf6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 'bold',
              color: 'white',
              flexShrink: 0,
              fontSize: '15px'
            }} title={admin.name || 'Admin'}>
              {admin.name?.[0] || 'A'}
            </div>
            {!isSidebarCollapsed && (
              <div style={{ overflow: 'hidden', minWidth: 0 }}>
                <p style={{ fontSize: '13px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{admin.name || 'Admin'}</p>
                <p style={{ fontSize: '11px', color: 'var(--text-dim)', textTransform: 'capitalize', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{admin.role?.replace('_', ' ') || 'Super Admin'}</p>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: isSidebarCollapsed ? 'column' : 'row', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={toggleTheme}
              style={{
                flex: isSidebarCollapsed ? 'none' : 1,
                width: isSidebarCollapsed ? '100%' : 'auto',
                padding: '8px 10px',
                borderRadius: '9px',
                border: '1px solid var(--glass-border)',
                background: 'var(--glass-bg)',
                color: 'var(--text-main)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 600,
                transition: 'all 0.2s ease'
              }}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? (
                <Sun size={15} style={{ color: '#f59e0b', strokeWidth: 2.2 }} />
              ) : (
                <Moon size={15} style={{ color: '#6366f1', strokeWidth: 2.2 }} />
              )}
              {!isSidebarCollapsed && <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              style={{
                flex: isSidebarCollapsed ? 'none' : 1,
                width: isSidebarCollapsed ? '100%' : 'auto',
                padding: '8px 10px',
                borderRadius: '9px',
                border: '1px solid var(--glass-border)',
                background: 'var(--glass-bg)',
                color: '#ef4444',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 600,
                transition: 'all 0.2s ease'
              }}
              title="Logout"
            >
              <LogOut size={15} />
              {!isSidebarCollapsed && <span>Logout</span>}
            </button>
          </div>
        </div>
        </div>
      </aside>

      {/* Main Content */}
      <main style={{
        flex: 1,
        marginLeft: isMobile ? '0' : (isSidebarCollapsed ? '114px' : '312px'),
        padding: isMobile ? '14px' : '32px',
        minWidth: 0,
        maxWidth: '100%',
        overflowX: 'clip',
        boxSizing: 'border-box',
        scrollBehavior: 'smooth',
        transition: 'margin-left 0.32s cubic-bezier(0.22, 1, 0.36, 1), padding 0.3s cubic-bezier(0.22, 1, 0.36, 1)'
      }}>
        <header style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          gap: isMobile ? '12px' : '24px',
          justifyContent: 'space-between',
          alignItems: isMobile ? 'stretch' : 'center',
          marginBottom: isMobile ? '20px' : '32px'
        }}>
          {/* Top Row on Mobile / Left on Desktop */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            width: isMobile ? '100%' : 'auto'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
              {isMobile && (
                <button
                  type="button"
                  aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
                  title={sidebarOpen ? 'Close Menu' : 'Open Menu'}
                  onClick={handleToggleSidebar}
                  style={{
                    width: '42px',
                    height: '42px',
                    minWidth: '42px',
                    minHeight: '42px',
                    padding: 0,
                    borderRadius: '12px',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--card-bg)',
                    color: 'var(--text-main)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                    flexShrink: 0,
                    transition: 'transform 0.2s ease, background-color 0.2s ease'
                  }}
                >
                  <ChevronRight
                    size={20}
                    style={{
                      transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                      transform: sidebarOpen ? 'rotate(180deg)' : 'rotate(0deg)'
                    }}
                  />
                </button>
              )}
              <h2 style={{
                fontSize: isMobile ? '20px' : '24px',
                fontWeight: 700,
                margin: 0,
                color: 'var(--text-main)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
                {getPageTitle()}
              </h2>
            </div>

            {/* Mobile-visible Theme Toggle Button */}
            {isMobile && (
              <button
                type="button"
                className="theme-toggle-btn"
                aria-label="Toggle dark/light mode"
                onClick={toggleTheme}
                style={{
                  background: theme === 'dark' ? 'rgba(245, 158, 11, 0.16)' : 'rgba(99, 102, 241, 0.12)',
                  border: theme === 'dark' ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid rgba(99, 102, 241, 0.35)',
                  boxShadow: theme === 'dark' ? '0 0 14px rgba(245, 158, 11, 0.3)' : '0 2px 10px rgba(99, 102, 241, 0.2)'
                }}
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {theme === 'dark' ? (
                  <Sun size={20} style={{ color: '#f59e0b', strokeWidth: 2.3 }} />
                ) : (
                  <Moon size={20} style={{ color: '#6366f1', strokeWidth: 2.3 }} />
                )}
              </button>
            )}
          </div>

          <div style={{
            display: 'flex',
            gap: '16px',
            alignItems: 'center',
            justifyContent: isMobile ? 'space-between' : 'flex-end',
            flexWrap: 'wrap'
          }}>

            {admin.role === 'super_admin' && (
              <div style={{ position: 'relative' }}>
                <button
                  disabled={isSwitchingLocation}
                  onClick={() => setLocDropdownOpen(!locDropdownOpen)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 16px',
                    borderRadius: '14px',
                    border: theme === 'dark' ? '1px solid rgba(129, 140, 248, 0.35)' : '1px solid rgba(99, 102, 241, 0.25)',
                    background: theme === 'dark' ? '#1e293b' : 'rgba(255, 255, 255, 0.85)',
                    backdropFilter: 'blur(10px)',
                    WebkitBackdropFilter: 'blur(10px)',
                    color: 'var(--text-main)',
                    cursor: isSwitchingLocation ? 'not-allowed' : 'pointer',
                    opacity: isSwitchingLocation ? 0.6 : 1,
                    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    boxShadow: theme === 'dark' ? '0 4px 15px rgba(0, 0, 0, 0.3)' : '0 4px 15px rgba(99, 102, 241, 0.1)',
                  }}
                  onMouseEnter={(e) => {
                    if (isSwitchingLocation) return;
                    e.currentTarget.style.border = '1px solid rgba(99, 102, 241, 0.5)';
                    e.currentTarget.style.boxShadow = '0 6px 20px rgba(99, 102, 241, 0.2)';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onMouseLeave={(e) => {
                    if (isSwitchingLocation) return;
                    e.currentTarget.style.border = theme === 'dark' ? '1px solid rgba(129, 140, 248, 0.35)' : '1px solid rgba(99, 102, 241, 0.25)';
                    e.currentTarget.style.boxShadow = theme === 'dark' ? '0 4px 15px rgba(0, 0, 0, 0.3)' : '0 4px 15px rgba(99, 102, 241, 0.1)';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '24px',
                    height: '24px',
                    borderRadius: '8px',
                    background: 'rgba(99, 102, 241, 0.15)',
                    color: '#6366f1'
                  }}>
                    <MapPin size={14} />
                  </div>
                  <span style={{ fontSize: '14px', fontWeight: 700, letterSpacing: '0.3px' }}>
                    {currentLocId === 'global' ? 'Global Access' : (locations.find(l => l._id === currentLocId)?.city || 'Select Branch')}
                  </span>
                  <ChevronDown size={14} style={{ transition: '0.3s', transform: locDropdownOpen ? 'rotate(180deg)' : 'none', color: 'var(--text-dim)' }} />
                </button>

                {locDropdownOpen && (
                  <div
                    className="dropdown-smooth"
                    style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    ...(isMobile ? { left: 0 } : { right: 0 }),
                    background: theme === 'dark' ? '#1e293b' : '#ffffff',
                    border: theme === 'dark' ? '1px solid rgba(255, 255, 255, 0.15)' : '1px solid var(--glass-border)',
                    borderRadius: '16px',
                    width: '240px',
                    zIndex: 1000,
                    padding: '8px',
                    boxShadow: theme === 'dark'
                      ? '0 20px 40px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.1)'
                      : '0 15px 35px rgba(0,0,0,0.12), 0 5px 15px rgba(99, 102, 241, 0.05)',
                    maxHeight: '300px',
                    overflowY: 'auto'
                  }}>
                    <div style={{
                      fontSize: '10px',
                      color: 'var(--text-dim)',
                      padding: '6px 12px 8px',
                      fontWeight: 800,
                      letterSpacing: '1px',
                      textTransform: 'uppercase',
                      borderBottom: '1px solid var(--glass-border)',
                      marginBottom: '6px'
                    }}>
                      Operational Branches
                    </div>

                    <button
                      onClick={() => handleLocationChange('global')}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '10px 12px',
                        background: (!currentLocId || currentLocId === 'global')
                          ? 'linear-gradient(135deg, #6366f1, #8b5cf6)'
                          : 'transparent',
                        border: 'none',
                        borderRadius: '10px',
                        color: (!currentLocId || currentLocId === 'global') ? '#ffffff' : 'var(--text-main)',
                        fontWeight: (!currentLocId || currentLocId === 'global') ? 700 : 500,
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '6px',
                        boxShadow: (!currentLocId || currentLocId === 'global') ? '0 3px 10px rgba(99, 102, 241, 0.35)' : 'none',
                        transition: 'all 0.2s ease',
                      }}
                      onMouseEnter={(e) => {
                        if (currentLocId && currentLocId !== 'global') {
                          e.currentTarget.style.background = theme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (currentLocId && currentLocId !== 'global') e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <span style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        🌐 Global Access
                      </span>
                      {(!currentLocId || currentLocId === 'global') && <CheckCircle2 size={15} style={{ color: '#ffffff' }} />}
                    </button>

                    {locations.map(loc => {
                      const isActive = currentLocId === loc._id;
                      return (
                        <button
                          key={loc._id}
                          onClick={() => handleLocationChange(loc._id)}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '10px 12px',
                            background: isActive
                              ? 'linear-gradient(135deg, #6366f1, #8b5cf6)'
                              : 'transparent',
                            border: 'none',
                            borderRadius: '10px',
                            color: isActive ? '#ffffff' : 'var(--text-main)',
                            fontWeight: isActive ? 700 : 500,
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '4px',
                            boxShadow: isActive ? '0 3px 10px rgba(99, 102, 241, 0.35)' : 'none',
                            transition: 'all 0.2s ease'
                          }}
                          onMouseEnter={(e) => {
                            if (!isActive) {
                              e.currentTarget.style.background = theme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.05)';
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!isActive) e.currentTarget.style.background = 'transparent';
                          }}
                        >
                          <span style={{ fontSize: '13px' }}>
                            📍 {loc.city}
                          </span>
                          {isActive && <CheckCircle2 size={15} style={{ color: '#ffffff' }} />}
                        </button>
                      );
                    })}
                    {isFetchingLocations ? (
                      <div style={{ padding: '12px', fontSize: '13px', color: 'var(--text-dim)', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                        <Loader2 className="spinner-anim" size={14} />
                        Loading branches...
                      </div>
                    ) : locations.length === 0 && (
                      <div style={{ padding: '12px', fontSize: '13px', color: 'var(--text-dim)', textAlign: 'center' }}>
                        No branches available
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              {!isMobile && (
                <button
                  type="button"
                  className="theme-toggle-btn"
                  aria-label="Toggle dark/light mode"
                  onClick={toggleTheme}
                  style={{
                    background: theme === 'dark' ? 'rgba(245, 158, 11, 0.16)' : 'rgba(99, 102, 241, 0.12)',
                    border: theme === 'dark' ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid rgba(99, 102, 241, 0.35)',
                    boxShadow: theme === 'dark' ? '0 0 14px rgba(245, 158, 11, 0.3)' : '0 2px 10px rgba(99, 102, 241, 0.2)'
                  }}
                  title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                >
                  {theme === 'dark' ? (
                    <Sun size={20} style={{ color: '#f59e0b', strokeWidth: 2.3 }} />
                  ) : (
                    <Moon size={20} style={{ color: '#6366f1', strokeWidth: 2.3 }} />
                  )}
                </button>
              )}
              <div style={{ fontSize: isMobile ? '12px' : '14px', color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                {new Date().toLocaleDateString('en-US', {
                  weekday: isMobile ? 'short' : 'long',
                  year: 'numeric',
                  month: isMobile ? 'short' : 'long',
                  day: 'numeric'
                })}
              </div>
            </div>
          </div>
        </header>

        <div style={{ position: 'relative' }} key={activeDbName}>
          <style>{`
            @keyframes loadPulse {
              0%, 100% { opacity: 1; }
              50% { opacity: .4; }
            }
            .skeleton-loader { animation: loadPulse 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite; }
            .spinner-anim { animation: spinAnim 1s linear infinite; }
            @keyframes spinAnim { 100% { transform: rotate(360deg); } }
          `}</style>
          
          {isSwitchingLocation ? (
            <div style={{ 
              display: 'flex', 
              flexDirection: 'column', 
              alignItems: 'center', 
              justifyContent: 'center', 
              padding: '80px 20px',
              minHeight: '60vh',
              background: 'var(--card-bg)',
              borderRadius: '20px',
              boxShadow: '0 4px 20px rgba(0,0,0,0.06)',
              textAlign: 'center'
            }}>
              <Loader2 className="spinner-anim" size={56} style={{ color: '#6366f1', marginBottom: '24px' }} />
              <h3 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '12px' }}>
                Switching to {switchingLocationName}...
              </h3>
              <p style={{ color: 'var(--text-dim)', fontSize: '15px' }}>
                Please wait while we fetch the latest location data.
              </p>
              
              <div style={{ display: 'flex', gap: '24px', marginTop: '48px', width: '100%', maxWidth: '850px', flexWrap: 'wrap', justifyContent: 'center' }}>
                {[1, 2, 3].map(i => (
                  <div key={i} className="skeleton-loader" style={{ flex: '1 1 250px', height: '140px', background: 'var(--glass-bg)', borderRadius: '16px' }} />
                ))}
              </div>
              <div className="skeleton-loader" style={{ width: '100%', maxWidth: '850px', height: '240px', background: 'var(--glass-bg)', borderRadius: '16px', marginTop: '24px' }} />
            </div>
          ) : (
            <div key={location.pathname} className="page-transition-smooth">
              {children}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default DashboardLayout;
