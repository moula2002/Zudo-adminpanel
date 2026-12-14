import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarDays, CheckCircle2, Download, Users, XCircle } from 'lucide-react'; // eslint-disable-line no-unused-vars -- Export UI is temporarily hidden.
import api from '../utils/api';
import { attendanceRoles } from '../utils/adminPermissions';
import './Attendance.css';

const roleNames = { driver: 'Driver', cash_collector: 'Cash Collector' };
const timeZone = 'Asia/Kolkata';
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
const weekdayFormat = new Intl.DateTimeFormat('en-IN', { timeZone, weekday: 'long' });
const timeFormat = new Intl.DateTimeFormat('en-IN', { timeZone, hour: '2-digit', minute: '2-digit', hour12: true });
const pageSize = 25;

function formatDate(isoDate) {
  return isoDate.split('-').reverse().join('/');
}

function formatAttendanceDate(isoDate) {
  const [year, month, day] = isoDate.split('-');
  const weekday = weekdayFormat.format(new Date(isoDate + 'T00:00:00+05:30'));
  return [day, month, year.slice(-2)].join('/') + ' (' + weekday + ')';
}

function parseDate(displayDate) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(displayDate)) return '';
  const isoDate = displayDate.split('/').reverse().join('-');
  const date = new Date(isoDate + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === isoDate ? isoDate : '';
}

function DateFilter({ name, label, value, onChange, min }) {
  return (
    <div className="attendance-date-filter">
      <label htmlFor={name}>{label}</label>
      <div className="attendance-date-control">
        <input className="input-field" type="text" id={name} name={name} value={value} onChange={onChange}
          placeholder="DD/MM/YYYY" title="Enter a date in DD/MM/YYYY format" maxLength={10} required />
        <span className="attendance-date-picker">
          <CalendarDays size={17} aria-hidden="true" />
          <input type="date" name={name} aria-label={'Open calendar for ' + label} value={parseDate(value)} min={min}
            onClick={event => event.currentTarget.showPicker?.()} onChange={onChange} />
        </span>
      </div>
    </div>
  );
}

function apiFilters(filters, employee, includeSearch) {
  const startDate = parseDate(filters.startDate);
  const dates = filters.mode === 'day'
    ? { date: startDate }
    : { startDate, endDate: parseDate(filters.endDate) };
  return {
    ...dates,
    role: employee?.role || filters.role,
    ...(employee && { employeeId: employee.employeeId }),
    ...(includeSearch && !employee && { search: filters.search.trim() })
  };
}

function requestOptions(params) {
  const global = localStorage.getItem('zudo_admin_location') === 'global';
  return { params, skipCache: true, headers: global ? { 'x-location': 'global' } : {} };
}

export default function Attendance() {
  const admin = JSON.parse(localStorage.getItem('zudo_admin_user') || '{}');
  const allowedRoles = attendanceRoles(admin);
  const dateParts = Object.fromEntries(dayFormat.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  const today = [dateParts.day, dateParts.month, dateParts.year].join('/');
  const [filters, setFilters] = useState(() => ({ role: 'all', mode: 'day', startDate: today, endDate: today, search: '' }));
  const [query, setQuery] = useState(() => apiFilters(filters, null, true));
  const [employee, setEmployee] = useState(null);
  const [result, setResult] = useState(null);
  const [page, setPage] = useState(1);
  const [dateSort, setDateSort] = useState('descending');
  const [exporting, setExporting] = useState(false); // eslint-disable-line no-unused-vars -- Export UI is temporarily hidden.
  const [actionError, setActionError] = useState(''); // eslint-disable-line no-unused-vars -- Export UI is temporarily hidden.
  const canManage = allowedRoles.length > 0;
  const current = result?.query === query ? result : null;
  const rows = useMemo(() => {
    const direction = dateSort === 'ascending' ? 1 : -1;
    return [...(current?.report?.rows || [])].sort((a, b) => direction * (Date.parse(a.date) - Date.parse(b.date)));
  }, [current, dateSort]);
  const SortArrow = dateSort === 'ascending' ? ArrowUp : ArrowDown;
  const summary = current?.report?.summary;
  const lastPage = Math.max(1, Math.ceil(rows.length / pageSize));

  useEffect(() => {
    if (!canManage) return;
    let active = true;
    api.get('/attendance', requestOptions(query)).then(({ data }) => {
      if (active) setResult({ query, report: data });
    }).catch(error => {
      if (active) setResult({ query, error: error.response?.data?.message || 'Unable to load attendance.' });
    });
    return () => { active = false; };
  }, [query, canManage]);

  function updateFilter(event) {
    const { name, value, type } = event.target;
    const filterValue = type === 'date' ? formatDate(value) : value;
    setFilters(previous => ({
      ...previous,
      [name]: filterValue,
      ...(name === 'startDate' && parseDate(filterValue) > parseDate(previous.endDate) && { endDate: filterValue })
    }));
    setActionError('');
  }

  function toggleDateSort() {
    setDateSort(previous => previous === 'ascending' ? 'descending' : 'ascending');
    setPage(1);
  }

  function applyFilters(event) {
    event.preventDefault();
    if (dateInvalid) return;
    setActionError('');
    setPage(1);
    setQuery(apiFilters(filters, employee, true));
  }

  function showHistory(row) {
    const end = new Date(row.date + 'T00:00:00Z');
    const start = new Date(end.getTime() - 6 * 86400000);
    const historyFilters = {
      ...filters,
      mode: 'range',
      startDate: formatDate(query.startDate || start.toISOString().slice(0, 10)),
      endDate: formatDate(query.endDate || row.date)
    };
    setEmployee({ ...row, previousFilters: filters, previousQuery: query });
    setFilters(historyFilters);
    setPage(1);
    setActionError('');
    setQuery(apiFilters(historyFilters, row, false));
  }

  function showAllEmployees() {
    setFilters(employee.previousFilters);
    setQuery(employee.previousQuery);
    setEmployee(null);
    setPage(1);
    setActionError('');
  }

  async function exportExcel() { // eslint-disable-line no-unused-vars -- Export UI is temporarily hidden.
    setActionError('');
    setExporting(true);
    const params = apiFilters(filters, employee, false);
    try {
      const { data } = await api.get('/attendance/export', { ...requestOptions(params), responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'attendance-' + (params.date || params.startDate + '-to-' + params.endDate) + '.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      const detail = error.response?.data;
      const message = detail instanceof Blob
        ? await detail.text().then(JSON.parse).then(body => body.message).catch(() => null)
        : detail?.message;
      setActionError(message || 'Unable to export attendance.');
    } finally {
      setExporting(false);
    }
  }

  const startDate = parseDate(filters.startDate);
  const endDate = parseDate(filters.endDate);
  const dateInvalid = !startDate || (filters.mode === 'range' && (!endDate || startDate > endDate));

  return (
    <section className="attendance-page" aria-labelledby="attendance-title">
      <header className="attendance-header">
        <h1 id="attendance-title"><CalendarDays aria-hidden="true" /> Attendance Management</h1>
      </header>
      {!canManage ? <p role="alert">Attendance management permission required.</p> : (
        <>
          <form className="glass attendance-filters" onSubmit={applyFilters}>
            <label>Role
              <select className="input-field" name="role" value={employee?.role || filters.role} onChange={updateFilter} disabled={Boolean(employee)}>
                <option value="all">All</option>
                {allowedRoles.includes('driver') && <option value="driver">Drivers</option>}
                {allowedRoles.includes('cash_collector') && <option value="cash_collector">Cash Collectors</option>}
              </select>
            </label>
            <label>Period
              <select className="input-field" name="mode" value={filters.mode} onChange={updateFilter}>
                <option value="day">Single day</option>
                <option value="range">Custom date range</option>
              </select>
            </label>
            <DateFilter name="startDate" label={filters.mode === 'day' ? 'Date (IST)' : 'Start date (IST)'}
              value={filters.startDate} onChange={updateFilter} />
            {filters.mode === 'range' && (
              <DateFilter name="endDate" label="End date (IST)" value={filters.endDate} onChange={updateFilter} min={startDate || undefined} />
            )}
            <label>Employee name
              <input className="input-field" type="search" name="search" value={employee?.employeeName || filters.search} onChange={updateFilter} disabled={Boolean(employee)} />
            </label>
            <div className="attendance-actions">
              <button className="btn-primary" type="submit" disabled={dateInvalid}>Apply filters</button>
              {/* Export Excel is temporarily hidden.
              <button className="attendance-button" type="button" onClick={exportExcel} disabled={dateInvalid || exporting}>
                <Download size={17} aria-hidden="true" /> {exporting ? 'Exporting…' : 'Export Excel'}
              </button>
              */}
            </div>
          </form>
          {/* Export error message, temporarily hidden.
          {actionError && <p role="alert">{actionError}</p>}
          */}
          {employee && (
            <div className="attendance-table-heading">
              <h2>{employee.employeeName} · Attendance history</h2>
              <button className="attendance-button" type="button" onClick={showAllEmployees}>Back to employees</button>
            </div>
          )}
          {!current && <p role="status">Loading attendance…</p>}
          {current?.error && (
            <div className="attendance-table-heading">
              <p role="alert">{current.error}</p>
              <button className="attendance-button" type="button" onClick={() => setQuery({ ...query })}>Retry</button>
            </div>
          )}
          {summary && (
            <>
              <h2 className="attendance-day">Daily summary · <time dateTime={summary.date}>{formatAttendanceDate(summary.date)}</time> IST</h2>
              <div className="attendance-cards">
                {[
                  ['Total employees', summary.totalEmployees, Users, 'total'],
                  ['Present', summary.present, CheckCircle2, 'present'],
                  ['Absent', summary.absent, XCircle, 'absent']
                ].map(([label, count, Icon, style]) => (
                  <div className="glass-card attendance-card" key={label}>
                    <span className={'attendance-marker attendance-' + style}><Icon size={21} aria-hidden="true" /></span>
                    <div><p>{label}</p><strong>{count}</strong></div>
                  </div>
                ))}
              </div>
              <div className="glass attendance-results">
                <div className="attendance-table-heading"><h2>Attendance records</h2><span>{rows.length} records</span></div>
                {!rows.length ? <p className="attendance-empty">No attendance for the selected filters.</p> : (
                  <div className="attendance-table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Employee name</th><th scope="col">Role</th>
                          <th scope="col" aria-sort={dateSort}>
                            <button className="attendance-sort" type="button" onClick={toggleDateSort}>
                              Date <SortArrow size={14} aria-hidden="true" />
                            </button>
                          </th>
                          <th scope="col">Check-in time (IST)</th><th scope="col">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.slice((page - 1) * pageSize, page * pageSize).map(row => (
                          <tr key={row.role + '-' + row.employeeId + '-' + row.date}>
                            <th scope="row">
                              {employee ? row.employeeName : (
                                <button className="attendance-employee" type="button" onClick={() => showHistory(row)} aria-label={'View attendance history for ' + row.employeeName}>
                                  {row.employeeName}
                                </button>
                              )}
                            </th>
                            <td>{roleNames[row.role]}</td>
                            <td><time dateTime={row.date}>{formatAttendanceDate(row.date)}</time></td>
                            <td>{row.checkInTime ? <time dateTime={row.checkInTime}>{timeFormat.format(new Date(row.checkInTime))}</time> : '—'}</td>
                            <td><span className={'attendance-status attendance-' + row.status.toLowerCase()}>{row.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {lastPage > 1 && (
                  <nav className="attendance-pagination" aria-label="Attendance pages">
                    <button className="attendance-button" type="button" onClick={() => setPage(page - 1)} disabled={page === 1}>Previous</button>
                    <span>Page {page} of {lastPage}</span>
                    <button className="attendance-button" type="button" onClick={() => setPage(page + 1)} disabled={page === lastPage}>Next</button>
                  </nav>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
