import { Platform } from 'react-native';

const API_BASE =
  Platform.OS === 'android'
    ? 'http://10.0.2.2:5000'
    : 'http://localhost:5000';

function buildFormData(photoUri, fields) {
  const formData = new FormData();
  const uriParts = photoUri.split('.');
  const ext = uriParts.length > 1 ? uriParts[uriParts.length - 1] : 'jpg';
  const mimeType =
    ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  const fileName = `herb_${Date.now()}.${ext}`;

  formData.append('photo', {
    uri: photoUri,
    name: fileName,
    type: mimeType,
  });

  Object.keys(fields).forEach((key) => {
    if (fields[key] !== undefined && fields[key] !== null) {
      formData.append(key, String(fields[key]));
    }
  });

  return formData;
}

export async function uploadPhoto({ photoUri, herbCode, uvIndex, elapsedHours, note }) {
  const formData = buildFormData(photoUri, {
    herb_code: herbCode,
    uv_index: uvIndex,
    elapsed_hours: elapsedHours,
    note: note || '',
  });

  const response = await fetch(`${API_BASE}/api/analyze`, {
    method: 'POST',
    body: formData,
    headers: {
      'Content-Type': 'multipart/form-data',
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`上传失败 (${response.status}): ${errorText}`);
  }

  return response.json();
}

export async function fetchHerbs() {
  const response = await fetch(`${API_BASE}/api/herbs`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`获取列表失败 (${response.status})`);
  }
  return response.json();
}

export default { uploadPhoto, fetchHerbs };
