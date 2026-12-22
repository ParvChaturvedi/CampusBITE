async function request(path, { signal, ...rest } = {}) {
  let response
  try {
    response = await fetch('/api/swiggy/' + path, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(path==='checkout'?50000:30000),
      mode: 'same-origin',
      credentials: 'same-origin',
      referrerPolicy: 'same-origin',
      ...rest,
    })
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error(path==='checkout'?'Checkout timed out. Check Swiggy Orders before trying again.':'Request timed out after 30 seconds. Please retry.')
    throw new Error('Could not reach Swiggy Fit. Check your connection and retry.', { cause: error })
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    if (response.status === 401) {
      throw Object.assign(new Error('Reconnect Swiggy to continue.'), { status: 401 })
    }
    if (response.status === 403) {
      throw new Error('Request blocked. Open Swiggy Fit at its configured address and retry.')
    }
    if (response.status >= 500) {
      throw Object.assign(new Error(`The app could not reach the server (HTTP ${response.status}). Please retry.`), { status: response.status })
    }
    throw new Error(`Unexpected response from ${path} (HTTP ${response.status}). Please retry.`)
  }
  const data = await response.json()
  if (!response.ok) {
    const error = new Error(data.message || 'Request failed.')
    error.status = response.status
    error.cartAddress = data.cartAddress
    error.replacement = data.replacement
    error.retryAfter = data.retryAfter
    error.limitedAt = data.limitedAt
    throw error
  }
  return data
}

export const api = {
  orders: (action='',body={}) => request('orders'+action,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  }),
  community: (page,body) => request('community/'+page,body ? {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  } : {}),
  diary: day => request('diary?day=' + encodeURIComponent(day)),
  logMeal: body => request('diary',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
  removeMeal: id => request('diary/remove',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}),
  checkout: body => request('checkout', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }),
  status: () => request('status'),
  profileCode: () => request('profile/code', { method: 'POST' }),
  restore: code => request('profile/restore', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }),
  }),
  saveProfile: profile => request('profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  }),
  addresses: () => request('addresses'),
  savedAddresses: () => request('saved-menus'),
  savedSearch: (query,addressId) => request('saved-menus',{
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({query,addressId}),
  }),
  async home(addressId, signal, refresh = false) {
    try {
      return await request('home', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addressId, refresh, useCache: sessionStorage.getItem('fit-ai') === 'on' }),
        signal,
      })
    } catch (error) {
      // A gateway failure can mask a lost session. Check before suggesting a retry.
      if (error.status === 502 && !signal.aborted) {
        const session = await request('status', { signal }).catch(() => null)
        if (session?.connected === false) {
          throw Object.assign(new Error('Reconnect Swiggy to load your meals.'), { status: 401 })
        }
      }
      throw error
    }
  },
  nutrition: names => request('nutrition', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ names }),
  }),
  search: (query, addressId, offset) => request('search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, addressId, offset }),
  }),
}
