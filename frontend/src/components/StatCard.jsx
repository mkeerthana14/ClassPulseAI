import React from 'react'

const COLOR_MAP = {
  blue: 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400',
  purple: 'bg-violet-50 text-[#8B5CF6] dark:bg-violet-950/60 dark:text-violet-400',
  green: 'bg-green-50 text-[#16A34A] dark:bg-green-950/60 dark:text-green-400',
  orange: 'bg-amber-50 text-[#F59E0B] dark:bg-amber-950/60 dark:text-amber-400',
  red: 'bg-red-50 text-[#DC2626] dark:bg-red-950/60 dark:text-red-400',
  navy: 'bg-slate-100 text-[#172554] dark:bg-slate-800 dark:text-slate-200',
}

export default function StatCard({ title, value, subtitle, icon: Icon, color = 'blue', badge }) {
  return (
    <div className="cp-card-hover p-5 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[#172554] dark:text-white">
            {value}
          </p>
        </div>
        {Icon && (
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${COLOR_MAP[color] || COLOR_MAP.blue}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
      {(subtitle || badge) && (
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="truncate">{subtitle}</span>
          {badge}
        </div>
      )}
    </div>
  )
}
