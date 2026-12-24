import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../utils/api';
import { canReviewB2BDeliveryAddresses } from '../utils/adminPermissions';
import { StatusPill } from '../utils/statusColors';
import './B2BDeliveryAddressRequests.css';

const requestsUrl = '/b2b-delivery-address/admin/requests';
const statuses = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function customerName(customer) {
  return customer.businessName || customer.name || customer.email || 'Customer';
}

function Address({ address, emptyText = 'No approved address yet.' }) {
  if (!address) return <span className="address-requests-muted">{emptyText}</span>;

  return (
    <div className="address-requests-address">
      <div>{address.address}</div>
      <div>{[address.city, [address.state, address.pincode].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</div>
    </div>
  );
}

function ReviewDialog({ review, saving, error, onCancel, onConfirm }) {
  const dialogRef = useRef(null);
  const [note, setNote] = useState('');
  const { row, action } = review;
  const rejecting = action === 'reject';

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="address-requests-dialog"
      aria-labelledby="address-review-title"
      onCancel={event => {
        event.preventDefault();
        if (!saving) onCancel();
      }}
    >
      <form onSubmit={event => {
        event.preventDefault();
        onConfirm(note.trim());
      }}>
        <h2 id="address-review-title">{rejecting ? 'Reject address request?' : 'Approve address request?'}</h2>
        <p className="address-requests-muted">{customerName(row.customer)}</p>
        <dl className="address-requests-comparison">
          <div>
            <dt>Current approved address</dt>
            <dd><Address address={row.address} /></dd>
          </div>
          <div>
            <dt>Proposed address</dt>
            <dd><Address address={row.request.proposedAddress} emptyText="Address unavailable." /></dd>
          </div>
        </dl>
        <p className="address-requests-muted">
          {rejecting
            ? 'Rejection keeps the current delivery address.'
            : 'Future orders will use the proposed address. Existing orders keep their shipping address.'}
        </p>
        {rejecting && (
          <label className="address-requests-note">
            Reason for rejection (optional, shown to the customer)
            <textarea className="input-field" rows={3} maxLength={500} value={note}
              onChange={event => setNote(event.target.value)} disabled={saving} />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="address-requests-actions">
          <button type="button" onClick={onCancel} disabled={saving}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Saving…' : rejecting ? 'Confirm rejection' : 'Confirm approval'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function RequestList({ locationId }) {
  const [query, setQuery] = useState({ status: 'pending', page: 1 });
  const [result, setResult] = useState(null);
  const [review, setReview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const { status, page } = query;
  const currentResult = result?.query === query ? result : null;
  const { data, error } = currentResult || {};

  useEffect(() => {
    let active = true;
    api.get(`${requestsUrl}?status=${query.status}&page=${query.page}`, {
      headers: { 'x-location': locationId },
      skipCache: true,
    }).then(({ data }) => {
      if (active) setResult({ query, data });
    }).catch(error => {
      if (active) setResult({ query, error: error.response?.data?.message || 'Unable to load address requests.' });
    });
    return () => { active = false; };
  }, [locationId, query]);

  function openReview(row, action) {
    setSaveError('');
    setReview({ row, action });
  }

  async function confirmReview(note) {
    if (saving) return;
    const { row, action } = review;
    const { customer, request } = row;
    setSaving(true);
    setSaveError('');

    try {
      const payload = action === 'reject' && note ? { action, note } : { action };
      await api.put(`${requestsUrl}/${customer._id}/${request._id}`, payload, {
        headers: { 'x-location': row.locationId || locationId },
      });
      toast.success(action === 'approve' ? 'Address request approved.' : 'Address request rejected.');
    } catch (error) {
      if (error.response?.status !== 409) {
        setSaveError(error.response?.data?.message || 'Unable to save the address review.');
        return;
      }
      toast.error('This address request was already reviewed or changed.');
    } finally {
      setSaving(false);
    }

    setReview(null);
    setQuery(current => ({ ...current }));
  }

  return (
    <>
      <div className="address-requests-filters" role="group" aria-label="Request status">
        {Object.entries(statuses).map(([filter, label]) => (
          <button key={filter} type="button" data-status={filter} aria-pressed={filter === status}
            onClick={() => setQuery({ status: filter, page: 1 })} disabled={saving}>
            {label}
          </button>
        ))}
      </div>

      <div className="glass address-requests-list" aria-busy={!currentResult}>
        {!currentResult && <p className="address-requests-message" role="status">Loading address requests…</p>}
        {error && (
          <div className="address-requests-message address-requests-actions">
            <p role="alert">{error}</p>
            <button type="button" onClick={() => setQuery({ status, page })}>Retry</button>
          </div>
        )}
        {data?.requests.length === 0 && (
          <p className="address-requests-message">No {status} address requests{page > 1 ? ' on this page' : ''}.</p>
        )}
        {data?.requests.length > 0 && (
          <div className="address-requests-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Customer</th>
                  {locationId === 'global' && <th scope="col">Branch</th>}
                  <th scope="col">Current approved address</th>
                  <th scope="col">Proposed address</th>
                  <th scope="col">Requested at</th>
                  <th scope="col">Status</th>
                  {status === 'pending' && <th scope="col">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {data.requests.map(row => (
                  <tr key={row.request._id}>
                    <th scope="row">{customerName(row.customer)}</th>
                    {locationId === 'global' && <td>{row.locationName || 'Global'}</td>}
                    <td><Address address={row.address} /></td>
                    <td><Address address={row.request.proposedAddress} emptyText="Address unavailable." /></td>
                    <td><time dateTime={row.request.requestedAt}>{dateFormat.format(new Date(row.request.requestedAt))}</time></td>
                    <td><StatusPill status={row.request.status} /></td>
                    {status === 'pending' && (
                      <td>
                        {row.request.status === 'pending' && (
                          <div className="address-requests-actions">
                            <button type="button" onClick={() => openReview(row, 'approve')} disabled={saving}>Approve</button>
                            <button type="button" onClick={() => openReview(row, 'reject')} disabled={saving}>Reject</button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && (data.page > 1 || data.hasMore) && (
          <div className="address-requests-pagination address-requests-actions" role="group" aria-label="Pagination">
            <button type="button" disabled={data.page === 1 || saving}
              onClick={() => setQuery({ status, page: data.page - 1 })}>Previous</button>
            <span>Page {data.page}</span>
            <button type="button" disabled={!data.hasMore || saving}
              onClick={() => setQuery({ status, page: data.page + 1 })}>Next</button>
          </div>
        )}
      </div>

      {review && <ReviewDialog review={review} saving={saving} error={saveError}
        onCancel={() => setReview(null)} onConfirm={confirmReview} />}
    </>
  );
}

export default function B2BDeliveryAddressRequests() {
  const admin = JSON.parse(localStorage.getItem('zudo_admin_user') || '{}');
  const locationId = localStorage.getItem('zudo_admin_location') || admin.locationId || 'global';
  const canReview = canReviewB2BDeliveryAddresses(admin);

  return (
    <section className="address-requests" aria-labelledby="address-requests-title">
      <h1 id="address-requests-title">B2B Delivery Address Requests</h1>
      {!canReview && <p role="alert">You don’t have permission to review B2B delivery addresses.</p>}
      {canReview && <RequestList key={locationId} locationId={locationId} />}
    </section>
  );
}
