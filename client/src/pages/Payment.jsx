import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useApp } from '../store/useApp'

export default function Payment() {
  const [payment, setPayment] = useState(null)
  const [qr, setQr] = useState(null)
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const link = payment?.link
  useEffect(() => {
    if (!link || payment.kind !== 'qr') return
    let active = true
    import('qrcode').then(m => m.default.toDataURL(link,{width:320,margin:4}))
      .then(src => { if (active) setQr(src) })
      .catch(() => { if (active) setError('Could not display the QR. Check Swiggy before retrying.') })
    return () => { active = false }
  },[link,payment?.kind])
  useEffect(() => {
    let active = true
    let timer
    async function check() {
      try {
        const {payment:p} = await api.checkout({action:'payment'})
        if (!active) return
        setPayment(p)
        useApp.setState({pendingPayment:['pending','uncertain'].includes(p.state)})
        if (p.state === 'pending' && p.remaining > 0) {
          timer = setTimeout(check,Math.max(1000,Math.min(p.delay,p.remaining)))
        }
      } catch (err) { if(active) setError(err.message) }
    }
    timer = setTimeout(check,0)
    return () => { active=false; clearTimeout(timer) }
  },[attempt])
  return <section className="w-full self-start text-left">
    <h1 className="text-2xl font-black">{payment?.state === 'confirmed' ? 'Order confirmed' : 'UPI payment'}</h1>
    {payment && <>
      <p className="mt-3 text-xl font-bold">₹{payment.total}</p>
      <p className="my-3 break-all text-sm">Order reference · {payment.orderId}</p>
      {payment.state === 'pending' && <>
        {link && !error && <div className="rounded-2xl border border-stone-200 p-4 text-center">
          {payment.kind === 'qr' ? <>
            <p>Scan with your UPI app</p>
            {qr && <img src={qr} alt="Swiggy payment QR" className="mx-auto w-full max-w-80" />}
          </> : <a className="block rounded-xl bg-swiggy p-3 font-bold" href={link} rel="noreferrer">Open UPI app</a>}
          <p className="text-sm">Verify the amount and approve only in your UPI app. Return here to check confirmation.</p>
        </div>}
        <p className="mt-4" role="status">{payment.remaining && link ? 'Waiting for payment and order confirmation…' : 'Payment is unconfirmed. Check Swiggy Orders before paying again.'}</p>
      </>}
      {payment.state === 'failed' && <p>Payment failed or was reversed. Check your UPI app and Swiggy Orders before retrying.</p>}
      {payment.state === 'uncertain' && <p>Order confirmation is uncertain. Check Swiggy Orders and contact support with the reference above. Do not pay again.</p>}
    </>}
    {!payment && !error && <p>Checking payment…</p>}
    {error && <p role="alert" className="my-4 text-red-800">{error}</p>}
    {(error || (payment?.state === 'pending' && !payment.remaining)) &&
      <button className="my-3 block font-bold underline" onClick={()=>{setError('');retry(n=>n+1)}}>Check payment status</button>}
    <Link className="mt-6 block font-semibold text-orange-800" to="/home">Return to Home</Link>
  </section>
}
