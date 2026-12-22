import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useApp } from '../store/useApp'

export default function Payment() {
  const navigate=useNavigate()
  const [payment, setPayment] = useState(null)
  const [qr, setQr] = useState(null)
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const [checking,setChecking]=useState(false)
  const [stopping,setStopping]=useState(false)
  const [now,tick]=useState(Date.now)
  const seconds=Math.max(0,Math.ceil(((payment?.deadline ?? 0)-now)/1000))
  const link = seconds && !stopping && !payment?.statusOnly && !payment?.stopped && payment?.state==='pending' ? payment.link : null
  useEffect(()=>{window.scrollTo(0,0)},[])
  useEffect(()=>{
    if(payment?.state!=='pending' || payment.deadline<=Date.now()) return
    const timer=setInterval(()=>{
      const time=Date.now()
      tick(time)
      if(time>=payment.deadline) clearInterval(timer)
    },1000)
    return ()=>clearInterval(timer)
  },[payment?.state, payment?.deadline])
  async function stop(){
    if(!window.confirm('Stop this payment in Swiggy Fit? This hides the QR or payment link here. It cannot cancel a bank transaction or an order. If you already approved payment, it may still complete.'))return
    setStopping(true)
    setError('')
    try{
      const {payment:p}=await api.checkout({action:'stopPayment',orderId:payment.orderId})
      setPayment({...p,deadline:Date.now()+p.remaining})
      setQr(null)
    }catch(err){setError(err.message)}
    finally{setStopping(false)}
  }
  useEffect(() => {
    if (!link || payment.kind !== 'qr') return
    let active = true
    import('qrcode').then(m => m.default.toDataURL(link,{width:640,margin:4}))
      .then(src => { if (active) setQr({link,src}) })
      .catch(() => { if (active) setError('Could not display the QR. Check payment status to reload this code without placing another order.') })
    return () => { active = false }
  },[link,payment?.kind,attempt])
  useEffect(() => {
    if(stopping)return
    let active = true
    let timer
    async function check() {
      setChecking(true)
      try {
        const {payment:p} = await api.checkout({action:'payment'})
        if (!active) return
        setPayment({...p,deadline:Date.now()+p.remaining})
        useApp.setState({pendingPayment:['pending','uncertain'].includes(p.state)})
        if (p.state === 'pending' && p.remaining > 0) {
          timer = setTimeout(check,Math.max(1000,p.delay))
        }
      } catch (err) { if(active) setError(err.message) }
      finally { if(active) setChecking(false) }
    }
    timer = setTimeout(check,0)
    return () => { active=false; clearTimeout(timer) }
  },[attempt,stopping])
  return <section className="w-full self-start text-left">
    <h1 className="text-2xl font-black">{payment?.state === 'confirmed' ? 'Order confirmed' : 'UPI payment'}</h1>
    {payment && <>
      {payment.state==='confirmed' && <Link className="mt-4 block rounded-xl bg-swiggy p-3 text-center font-bold" to="/orders" state={{track:String(payment.orderId)}}>Track order</Link>}
      <p className="mt-3 text-xl font-bold">₹{payment.total}</p>
      {payment.orderId && <p className="my-3 break-all text-sm">Order reference · {payment.orderId}</p>}
      {payment.state === 'pending' && <>
        {payment.statusOnly && <p role="alert">The delivery address could not be verified. We’re checking the existing payment. Do not start another one.</p>}
        {link && !error && <div className="rounded-2xl border border-stone-200 p-4 text-center">
          {payment.kind === 'qr' ? <>
            <p>Scan with your UPI app</p>
            {qr?.link===link ? <img src={qr.src} alt="Swiggy payment QR" className="mx-auto w-full max-w-80" /> : <p role="status" className="py-6">Preparing UPI QR…</p>}
          </> : <a className="block rounded-xl bg-swiggy p-3 font-bold" href={link} rel="noreferrer">Open UPI app</a>}
          <p className="text-sm">Verify the amount and approve only in your UPI app. Return here to check confirmation.</p>
        </div>}
        {link && <p className="mt-3 text-center text-sm">Payment window · {Math.floor(seconds/60)}m {seconds%60}s</p>}
        {seconds>0 && !payment.stopped && !payment.statusOnly && <>
          <button onClick={stop} disabled={checking || stopping} className="mt-4 w-full rounded-xl border border-red-200 p-3 font-bold text-red-800 disabled:opacity-50">
            {stopping?'Stopping…':'Cancel payment in Swiggy Fit'}
          </button>
          <p className="mt-2 text-xs text-stone-600">Hides this payment link here. It cannot reverse a debit or cancel an order.</p>
        </>}
        <p className="mt-4" role="status">{!seconds ? 'Payment window ended. Check the status before paying again.' : payment.stopped ? 'Payment stopped here. Swiggy may still process a payment you approved. You can browse while we check.' : link ? 'Waiting for payment and order confirmation…' : 'Payment unconfirmed. Check Swiggy Orders before paying again.'}</p>
      </>}
      {payment.state === 'failed' && <p>Swiggy reported payment failure. Check your UPI app before retrying.</p>}
      {payment.state === 'cancelled' && <p>Swiggy confirmed payment cancellation.</p>}
      {payment.state === 'refundPending' && <p>Swiggy reported a refund update. Check your bank for the credit.</p>}
      {payment.state === 'refunded' && <p>Swiggy reported the payment as refunded.</p>}
      {['failed','cancelled','refunded','refundPending'].includes(payment.state) && <Link to="/cart" className="mt-4 block rounded-xl bg-swiggy p-3 text-center font-bold">Review cart for a fresh order</Link>}
      {payment.state === 'uncertain' && <p>Swiggy Fit could not verify this order. Check your UPI app and Swiggy Orders before making another payment.</p>}
      {payment.state!=='confirmed' && <Link to="/orders" className="mt-4 block rounded-xl bg-orange-50 p-3 font-bold text-orange-900">Check Swiggy Orders →</Link>}
      {payment.canDismiss && <button className="mt-5 text-left text-sm underline" onClick={async()=>{
        if(!window.confirm('Have you checked Swiggy Orders and your UPI app and confirmed there is no order, pending payment or debit? This only dismisses the warning.')) return
        try{
          const result=await api.checkout({action:'dismissUnconfirmed',checkedOrders:true,orderId:payment.orderId})
          if(result.dismissed){
            useApp.setState({pendingPayment:false})
            navigate('/cart',{replace:true})
          }
        }catch(err){setError(err.message)}
      }}>I checked both apps and found no order or payment</button>}
    </>}
    {!payment && !error && <p>Checking payment…</p>}
    {error && <p role="alert" className="my-4 text-red-800">{error}</p>}
    {(error || (payment?.state === 'pending' && !seconds)) &&
      <button className="my-3 block font-bold underline" onClick={()=>{setError('');retry(n=>n+1)}}>Check payment status</button>}
    <Link className="mt-6 block rounded-xl bg-emerald-50 p-3 text-center font-bold text-emerald-900" to="/discover">Browse other meals</Link>
    <Link className="mt-4 block font-semibold text-orange-800" to="/cart">View current cart</Link>
    <Link className="mt-4 block font-semibold text-orange-800" to="/home">Return to Home</Link>
  </section>
}
