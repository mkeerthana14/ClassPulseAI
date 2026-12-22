import React from 'react'
import { Activity } from 'lucide-react'

export default function Logo({ compact = false, light = false }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="w-9 h-9 rounded-xl bg-[#172554] dark:bg-[#2563EB] flex items-center justify-center shadow-sm border border-blue-400/20">
        <Activity className="w-5 h-5 text-white" strokeWidth={2.4} />
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className={`text-base font-bold tracking-tight ${light ? 'text-white' : 'text-[#172554] dark:text-white'}`}>
            ClassPulse <span className={light ? 'text-violet-300' : 'text-[#8B5CF6]'}>AI</span>
          </div>
          <div className={`text-[10px] font-medium tracking-wide uppercase ${light ? 'text-blue-200' : 'text-slate-500 dark:text-slate-400'}`}>
            Privacy-First Intelligence
          </div>
        </div>
      )}
    </div>
  )
}
