import React from 'react'
import { Loader2 } from 'lucide-react'

export default function LoadingSpinner({ label = 'Loading data...', fullScreen = false }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 ${fullScreen ? 'min-h-screen' : 'py-16'}`}>
      <Loader2 className="w-7 h-7 animate-spin text-[#2563EB]" />
      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  )
}
