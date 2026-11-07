export async function api(path, method = 'GET', body) {
  const token = localStorage.getItem('token');
  const res = await fetch('http://localhost:5000/api' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Server error: ' + text.slice(0, 50));
  }

  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}