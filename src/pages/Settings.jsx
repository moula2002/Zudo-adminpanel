import React, { useState, useEffect, useRef } from 'react';
import { 
  Settings as SettingsIcon, CheckCircle, Trash2, ShieldCheck, RefreshCw, UploadCloud, Image as ImageIcon, Loader2 
} from 'lucide-react';
import api, { uploadApi, getImageUrl } from '../utils/api';

const Settings = () => {
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState({ type: '', message: '' });
  const fileInputRef = useRef(null);

  // UPI QR / Image state (preserve existing upi_config fields if present)
  const [upiImageUrl, setUpiImageUrl] = useState('');
  const [existingConfig, setExistingConfig] = useState({});

  // Load UPI image configuration from DB on mount
  useEffect(() => {
    fetchUpiConfig();
  }, []);

  const fetchUpiConfig = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/settings/upi_config');
      if (data && data.value) {
        setExistingConfig(data.value);
        setUpiImageUrl(data.value.upiImageUrl || '');
      }
    } catch (err) {
      // Setting may not exist yet
      setExistingConfig({});
      setUpiImageUrl('');
    } finally {
      setLoading(false);
    }
  };

  const saveUpiImageConfig = async (imageUrl) => {
    const nextValue = {
      ...existingConfig,
      upiImageUrl: imageUrl
    };
    await api.post('/settings/upi_config', { value: nextValue });
    setExistingConfig(nextValue);
    setUpiImageUrl(imageUrl);
    if (imageUrl) {
      localStorage.setItem('zudo_upi_image', imageUrl);
    } else {
      localStorage.removeItem('zudo_upi_image');
    }
  };

  const handleUpiImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showStatus('error', 'Please select a valid image file (PNG, JPG, WEBP).');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploadRes = await uploadApi.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const uploadedUrl =
        uploadRes.data?.url ||
        uploadRes.data?.secure_url ||
        uploadRes.data?.fileUrl ||
        uploadRes.data?.filename ||
        '';

      if (!uploadedUrl) {
        showStatus('error', 'Image upload failed. Please try again.');
        return;
      }

      await saveUpiImageConfig(uploadedUrl);
      showStatus('success', 'UPI image uploaded and saved successfully.');
    } catch (err) {
      console.error('Failed to upload UPI image:', err);
      showStatus('error', 'Failed to upload UPI image. Please try again.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveUpiImage = async () => {
    setUploading(true);
    try {
      await saveUpiImageConfig('');
      showStatus('success', 'UPI image removed successfully.');
    } catch (err) {
      console.error('Failed to remove UPI image:', err);
      showStatus('error', 'Failed to remove UPI image.');
    } finally {
      setUploading(false);
    }
  };

  const showStatus = (type, message) => {
    setStatus({ type, message });
    setTimeout(() => {
      setStatus({ type: '', message: '' });
    }, 4000);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      
      {/* Title block */}
      <div>
        <h1 className="text-3xl font-extrabold text-[var(--text-main)] m-0 flex items-center gap-3">
          <SettingsIcon size={32} className="text-[var(--primary)]" />
          Settings Panel
        </h1>
        <p className="text-sm text-[var(--text-dim)] mt-1">Manage UPI payment QR / image configuration</p>
      </div>

      {/* Success/Error Toast */}
      {status.message && (
        <div className="glass-card animate-slide" style={{ 
          padding: '16px 24px', 
          borderRadius: '16px', 
          borderColor: status.type === 'success' ? '#22c55e' : '#ef4444',
          background: status.type === 'success' ? 'rgba(34, 197, 94, 0.05)' : 'rgba(239, 68, 68, 0.05)',
          color: status.type === 'success' ? '#22c55e' : '#ef4444',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          {status.type === 'success' ? <CheckCircle size={20} /> : <Trash2 size={20} />}
          <span>{status.message}</span>
        </div>
      )}

      <div className="grid-responsive" style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '32px', alignItems: 'start' }}>
        
        {/* UPI Image Upload Box */}
        <div className="glass-card" style={{ padding: '32px', borderRadius: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div>
            <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 4px 0', color: 'var(--text-main)' }}>UPI Image Upload</h3>
            <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: 0 }}>Upload your UPI QR code image for receiving payments</p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUpiImageUpload}
            style={{ display: 'none' }}
          />

          {loading ? (
            <div style={{ padding: '48px 24px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <Loader2 className="animate-spin" size={28} color="var(--primary)" />
            </div>
          ) : upiImageUrl ? (
            <div style={{
              padding: '20px',
              borderRadius: '18px',
              border: '1px solid var(--glass-border)',
              background: 'var(--glass-bg)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '16px'
            }}>
              <div style={{
                width: '100%',
                maxWidth: '280px',
                aspectRatio: '1 / 1',
                borderRadius: '14px',
                overflow: 'hidden',
                border: '1px solid var(--glass-border)',
                background: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '12px'
              }}>
                <img
                  src={getImageUrl(upiImageUrl)}
                  alt="Uploaded UPI QR"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px', borderRadius: '12px' }}
                >
                  {uploading ? <Loader2 className="animate-spin" size={16} /> : <UploadCloud size={16} />}
                  <span>{uploading ? 'Uploading...' : 'Change UPI Image'}</span>
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={handleRemoveUpiImage}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 18px',
                    borderRadius: '12px',
                    border: '1px solid rgba(239, 68, 68, 0.25)',
                    background: 'rgba(239, 68, 68, 0.1)',
                    color: '#ef4444',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  <Trash2 size={16} />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              onClick={() => !uploading && fileInputRef.current?.click()}
              style={{
                padding: '44px 24px',
                borderRadius: '18px',
                border: '2px dashed var(--glass-border)',
                background: 'var(--glass-bg)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '12px',
                cursor: uploading ? 'not-allowed' : 'pointer',
                textAlign: 'center',
                transition: 'border-color 0.2s ease'
              }}
            >
              <div style={{
                width: '56px',
                height: '56px',
                borderRadius: '16px',
                background: 'rgba(99, 102, 241, 0.12)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {uploading ? <Loader2 className="animate-spin" size={26} /> : <UploadCloud size={26} />}
              </div>
              <div>
                <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>
                  {uploading ? 'Uploading UPI Image...' : 'Click to upload UPI QR / Payment Image'}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '4px' }}>
                  Supports PNG, JPG, JPEG, WEBP
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Informational Widget */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="glass-card" style={{ padding: '32px', borderRadius: '24px', background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.1), rgba(168, 85, 247, 0.1))' }}>
            <h4 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 12px 0', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={20} color="var(--primary)" />
              UPI Image Syncing
            </h4>
            <p style={{ fontSize: '13px', color: 'var(--text-dim)', lineHeight: '1.6', margin: 0 }}>
              The uploaded UPI QR image will be saved as your active payment image for digital checkout and order payment verification. Ensure the QR image is clear and matches your commercial bank settlements account.
            </p>
          </div>

          <div className="glass-card" style={{ padding: '24px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <RefreshCw size={20} className="text-[var(--text-dim)]" />
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', lineHeight: '1.4' }}>
              Changes take effect globally on checkout terminals. Refresh customer application caches if checkout values fail to load.
            </div>
          </div>
        </div>

      </div>

    </div>
  );
};

export default Settings;
