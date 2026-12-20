const baseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

async function request(path, options = {}) {
  const timeout = AbortSignal.timeout(8000)
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout
  let response
  try {
    response = await fetch(baseUrl + path, { ...options, signal })
  } catch (error) {
    if (signal.aborted) throw signal.reason
    throw new Error('Cannot reach the backend. Check the server and API address.', { cause: error })
  }

  if (!response.ok) throw new Error(`Backend returned HTTP ${response.status}.`)
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Expected JSON. Check the API address.')
  }
  return response.json()
}

export async function getHealth(signal) {
  const data = await request('/api/health', { signal, cache: 'no-store' })
  if (data?.success !== true || typeof data.message !== 'string') {
    throw new Error('Unexpected backend health response.')
  }
  return data
}
