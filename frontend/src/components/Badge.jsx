import React from 'react'

const VARIANTS = {
  green: 'bg-green-50 text-[#16A34A] border-green-200 dark:bg-green-950/50 dark:text-green-400 dark:border-green-900',
  red: 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/50 dark:text-red-400 dark:border-red-900',
  orange: 'bg-amber-50 text-[#d97706] border-amber-200 dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-900',
  blue: 'bg-blue-50 text-[#2563EB] border-blue-200 dark:bg-blue-950/50 dark:text-blue-400 dark:border-blue-900',
  purple: 'bg-violet-50 text-[#7c3aed] border-violet-200 dark:bg-violet-950/50 dark:text-violet-400 dark:border-violet-900',
  slate: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
}

export default function Badge({ children, variant = 'slate', className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${VARIANTS[variant] || VARIANTS.slate} ${className}`}>
      {children}
    </span>
  )
}
