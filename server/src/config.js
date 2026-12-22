export const production=process.env.NODE_ENV==='production'
const origin=new URL(process.env.CLIENT_ORIGIN || 'http://localhost:5173')
if (production && (origin.protocol!=='https:' || origin.pathname!=='/' || origin.search || origin.hash || origin.username || origin.password))
  throw new Error('Set CLIENT_ORIGIN to the public HTTPS origin')
export const clientOrigin=origin.origin
export const proxyHops=Number(process.env.TRUST_PROXY_HOPS || 0)
if(production && (!Number.isSafeInteger(proxyHops) || proxyHops<0))
  throw new Error('TRUST_PROXY_HOPS must be a non-negative integer')
if(production && (!process.env.SESSION_SECRET || !process.env.SESSION_ENCRYPTION_KEY ||
    process.env.SESSION_SECRET===process.env.SESSION_ENCRYPTION_KEY))
  throw new Error('Configure separate session signing and encryption secrets')
