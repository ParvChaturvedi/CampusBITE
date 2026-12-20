import { useEffect, useState } from 'react'
import { ChevronDown, RefreshCw } from 'lucide-react'
import { api, isMock } from '../../api'

export default function ApiStatus() {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    api.getHealth(signal).then(data => {
      if (!signal.aborted) setResult(data)
    }).catch(error => {
      if (signal.aborted) return
      const message = error.name === 'TimeoutError' ? 'Backend check timed out.' : error.message
      setResult({ success: false, message })
    })
    return () => controller.abort()
  }, [attempt])

  const label = !result ? 'Checking…' : !result.success ? 'API error' : isMock ? 'Mock data' : 'API online'
  const color = !result ? 'bg-gray-400' : !result.success ? 'bg-red-600' : isMock ? 'bg-amber-500' : 'bg-emerald-600'

  return (
    <details className="relative ml-auto text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-full bg-gray-50 px-3 py-2 font-semibold">
        <span className={`size-2 rounded-full ${color}`} />
        <span role="status">{label}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </summary>
      <div className="absolute right-0 z-10 mt-2 w-60 rounded-2xl border border-gray-100 bg-white p-4 shadow-lg">
        <strong>Demo · {isMock ? 'Mock mode' : 'Express API'}</strong>
        <p className="my-2 leading-5 text-gray-600">{result?.message ?? 'Checking connection…'}</p>
        <button type="button" disabled={!result} onClick={() => {
          setResult(null)
          setAttempt(n => n + 1)
        }} className="flex items-center gap-2 py-2 font-semibold text-orange-800 disabled:opacity-50">
          <RefreshCw size={14} aria-hidden="true" />
          {result?.success === false ? 'Retry' : 'Check again'}
        </button>
      </div>
    </details>
  )
}
