import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import retinaMarkerIcon from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import './SellerPickupLocation.css';

const initialCenter = [20.59, 78.96];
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

function PickupMap({ coordinates, onSelect }) {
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
    }).setView(start || initialCenter, start ? pickupZoom : 5);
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

function PickupLocationPicker({ location, onCancel, onConfirm }) {
  const dialog = useRef(null);
  const [fields, setFields] = useState(() => readCoordinates(location) || { lat: '', lng: '' });
  const [address, setAddress] = useState(location?.address || '');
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
      <p>Click the map or drag the pin to select the pickup location.</p>
      <PickupMap coordinates={coordinates} onSelect={selectPin} />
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

export default function SellerPickupLocation({ location, pending, disabled, onConfirm }) {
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
