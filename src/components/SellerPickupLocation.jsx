import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import retinaMarkerIcon from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import './SellerPickupLocation.css';

const bengaluruCenter = [12.9716, 77.5946];
const cityZoom = 12;
const pickupZoom = 17;
const pickupMarker = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: retinaMarkerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  shadowSize: [41, 41]
});

function readCoordinates(location) {
  const parseCoordinate = (value) => (
    typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN
  );
  const lat = parseCoordinate(location?.lat);
  const lng = parseCoordinate(location?.lng);
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
}

function PickupMap({ coordinates, focusLocation, onSelect }) {
  const container = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const initialPosition = useRef(coordinates);
  const [tileError, setTileError] = useState(false);
  const interactive = Boolean(onSelect);
  const { lat, lng } = coordinates || {};

  useEffect(() => {
    const start = initialPosition.current;
    const map = L.map(container.current, {
      zoomControl: interactive,
      dragging: interactive,
      touchZoom: interactive,
      doubleClickZoom: false,
      boxZoom: interactive,
      keyboard: interactive,
      scrollWheelZoom: false
    }).setView(start || bengaluruCenter, start ? pickupZoom : cityZoom);
    mapRef.current = map;

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).on('tileerror', () => setTileError(true))
      .on('tileload', () => setTileError(false))
      .addTo(map);

    if (onSelect) {
      map.on('click', ({ latlng }) => onSelect(latlng.wrap()));
    }

    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      map.remove();
      markerRef.current = null;
      mapRef.current = null;
    };
  }, [interactive, onSelect]);

  useEffect(() => {
    const map = mapRef.current;
    if (lat === undefined || lng === undefined) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    const position = L.latLng(lat, lng);
    if (markerRef.current) {
      markerRef.current.setLatLng(position);
    } else {
      const marker = L.marker(position, {
        icon: pickupMarker,
        draggable: interactive,
        keyboard: interactive,
        alt: 'Seller pickup location'
      }).addTo(map);
      if (onSelect) {
        marker.on('dragend', () => onSelect(marker.getLatLng().wrap()));
      }
      markerRef.current = marker;
    }

    if (!interactive || !map.getBounds().contains(position)) {
      map.setView(position, interactive ? map.getZoom() : pickupZoom);
    }
  }, [lat, lng, interactive, onSelect]);

  useEffect(() => {
    if (focusLocation) mapRef.current.setView(focusLocation, pickupZoom);
  }, [focusLocation]);

  return (
    <>
      <div
        ref={container}
        className="seller-pickup-map"
        role="region"
        aria-label={interactive ? 'Select a pickup location on the map' : 'Seller pickup map preview'}
      />
      {tileError && <p role="status">Map tiles are unavailable. {interactive && 'You can enter the coordinates below.'}</p>}
    </>
  );
}

function matchingPickupAddresses(sellers, query) {
  const words = query.toLowerCase().split(/\s+/);
  const matches = new Map();
  for (const { pickupLocation } of sellers) {
    const address = typeof pickupLocation?.address === 'string' ? pickupLocation.address.trim() : '';
    if (!address) continue;

    const searchableAddress = address.toLowerCase();
    if (!words.every((word) => searchableAddress.includes(word))) continue;

    const coordinates = readCoordinates(pickupLocation);
    if (!coordinates) continue;

    const key = `${searchableAddress}|${coordinates.lat}|${coordinates.lng}`;
    if (!matches.has(key)) matches.set(key, { ...coordinates, address, key });
    if (matches.size === 6) break;
  }
  return [...matches.values()];
}

function PickupAddressSearch({ sellers, onSelect }) {
  const inputId = useId();
  const listId = `${inputId}-suggestions`;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchTerm = query.trim();
  const searching = open && searchTerm.length >= 2;
  const suggestions = searching ? matchingPickupAddresses(sellers, searchTerm) : [];
  const expanded = suggestions.length > 0;
  const selected = suggestions[activeIndex];

  const chooseAddress = (suggestion) => {
    onSelect(suggestion);
    setQuery('');
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape' && searching) {
      event.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (searchTerm.length < 2) return;
      event.preventDefault();
      setOpen(true);
      if (!expanded) return;

      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const nextIndex = activeIndex < 0 && direction === -1 ? suggestions.length - 1 : activeIndex + direction;
      const nextOption = (nextIndex + suggestions.length) % suggestions.length;
      setActiveIndex(nextOption);
      document.getElementById(`${listId}-${nextOption}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && selected) {
      event.preventDefault();
      chooseAddress(selected);
    }
  };

  return (
    <div className="seller-pickup-search">
      <label htmlFor={inputId}>Search pickup addresses</label>
      <input
        id={inputId}
        className="input-field"
        placeholder="Search saved addresses"
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={selected ? `${listId}-${activeIndex}` : undefined}
        value={query}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setActiveIndex(-1);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
      />
      {expanded && (
        <ul id={listId} className="seller-pickup-suggestions" role="listbox" aria-label="Pickup address suggestions">
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion.key}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseAddress(suggestion)}
            >
              {suggestion.address}
            </li>
          ))}
        </ul>
      )}
      {searching && !expanded && <p role="status">No matching saved pickup addresses.</p>}
    </div>
  );
}

function PickupLocationPicker({ location, sellers, onCancel, onConfirm }) {
  const dialog = useRef(null);
  const [fields, setFields] = useState(() => readCoordinates(location) || { lat: '', lng: '' });
  const [address, setAddress] = useState(location?.address || '');
  const [focusLocation, setFocusLocation] = useState(null);
  const coordinates = readCoordinates(fields);

  useLayoutEffect(() => {
    const picker = dialog.current;
    picker.showModal();
    return () => picker.close();
  }, []);

  const selectPin = useCallback(({ lat, lng }) => {
    setFields({ lat: Number(lat.toFixed(7)), lng: Number(lng.toFixed(7)) });
    setAddress('');
  }, []);

  const selectSuggestedAddress = ({ lat, lng, address: suggestedAddress }) => {
    setFields({ lat, lng });
    setAddress(suggestedAddress);
    setFocusLocation({ lat, lng });
  };

  const changeCoordinate = (event) => {
    const { name, value } = event.target;
    setFields((previous) => ({ ...previous, [name]: value }));
    setAddress('');
  };

  return createPortal(
    <dialog
      ref={dialog}
      className="seller-pickup-dialog"
      aria-labelledby="seller-pickup-dialog-title"
      onCancel={(event) => { event.preventDefault(); onCancel(); }}
    >
      <h3 id="seller-pickup-dialog-title">Change Location</h3>
      <PickupAddressSearch sellers={sellers} onSelect={selectSuggestedAddress} />
      <p>Click the map or drag the pin to select the pickup location.</p>
      <PickupMap coordinates={coordinates} focusLocation={focusLocation} onSelect={selectPin} />
      <div className="seller-pickup-coordinates">
        <label>
          Latitude
          <input className="input-field" name="lat" inputMode="decimal" value={fields.lat} onChange={changeCoordinate} />
        </label>
        <label>
          Longitude
          <input className="input-field" name="lng" inputMode="decimal" value={fields.lng} onChange={changeCoordinate} />
        </label>
      </div>
      {!coordinates && (fields.lat !== '' || fields.lng !== '') && (
        <p role="status">Enter a latitude between −90 and 90 and a longitude between −180 and 180.</p>
      )}
      <label>
        Pickup address
        <input className="input-field" value={address} onChange={(event) => setAddress(event.target.value)} />
      </label>
      <div className="seller-pickup-actions">
        <button type="button" className="seller-pickup-secondary" onClick={onCancel}>Cancel</button>
        <button
          type="button"
          className="btn-primary"
          disabled={!coordinates || !address.trim()}
          onClick={() => onConfirm({ ...coordinates, address: address.trim() })}
        >
          Confirm Location
        </button>
      </div>
    </dialog>,
    document.body
  );
}

export default function SellerPickupLocation({ location, sellers, pending, disabled, onConfirm }) {
  const [showPicker, setShowPicker] = useState(false);
  const coordinates = readCoordinates(location);

  return (
    <section className="seller-pickup-location" aria-label="Pickup location">
      <h4>Pickup Location</h4>
      {coordinates ? <PickupMap coordinates={coordinates} /> : (
        <div className="seller-pickup-map seller-pickup-placeholder">No saved map location</div>
      )}
      <div className="seller-pickup-summary">
        <div>
          <p>{location?.address || 'No pickup address saved'}</p>
          {pending && <p role="status">Save Changes to apply the selected location.</p>}
        </div>
        <button type="button" className="btn-primary" onClick={() => setShowPicker(true)} disabled={disabled}>
          Change Location
        </button>
      </div>
      {showPicker && (
        <PickupLocationPicker
          location={location}
          sellers={sellers}
          onCancel={() => setShowPicker(false)}
          onConfirm={(confirmedLocation) => {
            onConfirm(confirmedLocation);
            setShowPicker(false);
          }}
        />
      )}
    </section>
  );
}
