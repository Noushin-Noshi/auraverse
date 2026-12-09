// uploads a photo straight from the browser to Cloudinary (unsigned preset) and returns its https link
export async function uploadImage(file) {
  if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) throw Error('JPG/PNG/WebP, up to 5 MB only');
  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', import.meta.env.VITE_UPLOAD_PRESET);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${import.meta.env.VITE_CLOUD_NAME}/image/upload`, { method: 'POST', body: fd });
  const d = await r.json();
  if (!r.ok) throw Error(d.error?.message || 'Upload failed');
  return d.secure_url;
}