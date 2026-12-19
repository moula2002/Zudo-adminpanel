import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { indiaData } from '../data/indiaData';
import api from '../utils/api';
import './DeliveryCharges.css';

const scopes = { default: 'Default', state: 'State', city: 'City', pincode: 'PIN code' };
const states = Object.keys(indiaData).sort();
const blankRule = { scope: 'default', state: '', city: '', pincodes: '', charge: '', enabled: true };
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

function ruleArea(rule) {
  if (rule.scope === 'pincode') return rule.pincodes.join(', ');
  if (rule.scope === 'city') return rule.city + ', ' + rule.state;
  return rule.state || 'All other areas';
}

function RuleEditor({ initial, onSave, onCancel }) {
  const [draft, setDraft] = useState(initial ? {
    ...blankRule, ...initial, pincodes: initial.pincodes?.join(', ') || ''
  } : blankRule);
  const cities = Object.keys(indiaData[draft.state] || {}).sort();
  function submit(event) {
    event.preventDefault();
    onSave({
      ...draft,
      charge: Number(draft.charge),
      pincodes: draft.pincodes.split(/[\s,;]+/).filter(Boolean)
    });
  }
  return (
    <form className="delivery-editor" onSubmit={submit}>
      <h3>{initial ? 'Edit rule' : 'New rule'}</h3>
      <div className="delivery-fields">
        <label>Apply to
          <select className="input-field" value={draft.scope}
            onChange={e => setDraft({ ...draft, scope: e.target.value })}>
            {Object.entries(scopes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {['state', 'city'].includes(draft.scope) && (
          <label>State
            <select required className="input-field" value={draft.state}
              onChange={e => setDraft({ ...draft, state: e.target.value, city: '' })}>
              <option value="">Select state</option>
              {states.map(state => <option key={state}>{state}</option>)}
            </select>
          </label>
        )}
        {draft.scope === 'city' && (
          <label>City
            <input required className="input-field" list="delivery-cities" placeholder="Select or enter city"
              disabled={!draft.state} value={draft.city}
              onChange={e => setDraft({ ...draft, city: e.target.value })} />
            <datalist id="delivery-cities">
              {cities.map(city => <option key={city} value={city} />)}
            </datalist>
          </label>
        )}
        <label>Delivery charge (₹)
          <input required className="input-field" type="number" min="0" step="0.01" value={draft.charge}
            onChange={e => setDraft({ ...draft, charge: e.target.value })} />
        </label>
      </div>
      {draft.scope === 'pincode' && (
        <label>PIN codes
          <textarea required className="input-field" rows={3} placeholder="Separate PIN codes with commas, spaces or new lines"
            value={draft.pincodes} onChange={e => setDraft({ ...draft, pincodes: e.target.value })} />
        </label>
      )}
      <div className="delivery-actions">
        <label><input type="checkbox" checked={draft.enabled}
          onChange={e => setDraft({ ...draft, enabled: e.target.checked })} /> Enabled</label>
        <button type="button" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" type="submit">Save rule</button>
      </div>
    </form>
  );
}

export default function DeliveryCharges() {
  const [pricing, setPricing] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editor, setEditor] = useState(null);
  const [threshold, setThreshold] = useState('');
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    api.get('/delivery-charges', { skipCache: true }).then(({ data }) => {
      if (!active) return;
      setPricing(data);
      setThreshold(data.freeDeliveryThreshold);
      setEnabled(data.freeDeliveryEnabled);
    }).catch(err => {
      if (active) setError(err.response?.data?.message || 'Could not load delivery charges.');
    });
    return () => { active = false; };
  }, []);

  async function save(changes) {
    setSaving(true);
    try {
      const { data } = await api.put('/delivery-charges', { ...pricing, ...changes });
      setPricing(data);
      setEditor(null);
      toast.success('Delivery pricing saved.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save delivery pricing.');
    } finally {
      setSaving(false);
    }
  }

  if (!pricing) return <p role="status">{error || 'Loading delivery charges…'}</p>;
  const { rules } = pricing;
  function updateRule(index, rule) {
    const next = [...rules];
    next[index] = rule;
    save({ rules: next });
  }

  return (
    <div className="delivery-pricing">
      <h1>Delivery Charges</h1>
      <p>B2B orders across all locations use the approved delivery address.</p>
      <fieldset disabled={saving}>
        <section className="glass-card">
          <h2>Free delivery</h2>
          <form className="delivery-actions" onSubmit={e => {
            e.preventDefault();
            save({ freeDeliveryEnabled: enabled, freeDeliveryThreshold: Number(threshold) });
          }}>
            <label><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> Enabled</label>
            <label>Minimum order value (₹)
              <input className="input-field" type="number" min="0" step="0.01" required={enabled}
                disabled={!enabled} value={threshold} onChange={e => setThreshold(e.target.value)} />
            </label>
            <button className="btn-primary" disabled={editor !== null}>Save threshold</button>
          </form>
          <p>Set to ₹0 or disable to apply regular charges at every order value.</p>
        </section>
        <section className="glass-card">
          <div className="delivery-actions">
            <h2>Pricing rules</h2>
            {editor === null && <button className="btn-primary" onClick={() => setEditor(rules.length)}>
              <Plus size={16} /> Add rule
            </button>}
          </div>
          <p>Priority follows PIN code → City → State → Default. Unmatched addresses have zero delivery charge.</p>
          {editor !== null && <RuleEditor initial={rules[editor]} onCancel={() => setEditor(null)}
            onSave={rule => updateRule(editor, rule)} />}
          {rules.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead><tr><th>Scope</th><th>Area</th><th>Charge</th><th>Enabled</th><th>Actions</th></tr></thead>
                <tbody>
                  {rules.map((rule, index) => (
                    <tr key={index}>
                      <td>{scopes[rule.scope]}</td>
                      <td>{ruleArea(rule)}</td>
                      <td>{currency.format(rule.charge)}</td>
                      <td><input type="checkbox" aria-label={'Enable ' + ruleArea(rule)}
                        disabled={editor !== null} checked={rule.enabled}
                        onChange={e => updateRule(index, { ...rule, enabled: e.target.checked })} /></td>
                      <td>
                        <div className="delivery-actions">
                          <button disabled={editor !== null} onClick={() => setEditor(index)}><Pencil size={15} /> Edit</button>
                          <button disabled={editor !== null} onClick={() => {
                            if (window.confirm('Delete the rule for ' + ruleArea(rule) + '?')) {
                              save({ rules: rules.filter((_, i) => i !== index) });
                            }
                          }}><Trash2 size={15} /> Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </fieldset>
    </div>
  );
}
