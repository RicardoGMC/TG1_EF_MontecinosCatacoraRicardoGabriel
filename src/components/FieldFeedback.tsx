'use client'

import React from 'react'

interface FieldStateOptions {
  locked?: boolean
  touched?: boolean
  hasValue?: boolean
  valid?: boolean
}

export function getFieldClass(
  base: string,
  { locked = false, touched = false, hasValue = false, valid = false }: FieldStateOptions
): string {
  if (locked) {
    return `${base} border border-dashed border-slate-300 bg-slate-100/80 text-slate-400 opacity-60 cursor-not-allowed select-none`
  }
  if ((hasValue || touched) && !valid) {
    return `${base} border border-error ring-2 ring-error/20 focus:border-error focus:ring-error/30`
  }
  if (hasValue && valid) {
    return `${base} border border-emerald-500/80 ring-1 ring-emerald-500/20 focus:border-emerald-600 focus:ring-emerald-500/30`
  }
  return `${base} border border-outline-variant/30 focus:border-primary focus:ring-2 focus:ring-primary/20`
}

interface FieldFeedbackProps {
  locked?: boolean
  lockedBy?: string
  touched?: boolean
  hasValue?: boolean
  valid?: boolean
  error?: string
  validText?: string
}

export function FieldFeedback({
  locked = false,
  lockedBy,
  touched = false,
  hasValue = false,
  valid = false,
  error = '',
  validText
}: FieldFeedbackProps) {
  if (locked) {
    return (
      <p className="text-[11px] text-slate-500 font-semibold mt-1 flex items-center gap-1">
        <span className="material-symbols-outlined text-[13px]">lock</span>
        {lockedBy
          ? `Completa primero "${lockedBy}" correctamente.`
          : 'Completa primero el campo anterior para habilitar este.'}
      </p>
    )
  }

  if ((hasValue || touched) && !valid && error) {
    return (
      <p className="text-[11px] text-error font-bold mt-1 flex items-center gap-1">
        <span className="material-symbols-outlined text-[14px]">error</span>
        {error}
      </p>
    )
  }

  if (hasValue && valid) {
    return (
      <p className="text-[11px] text-emerald-700 font-bold mt-1 flex items-center gap-1">
        <span className="material-symbols-outlined text-[14px]">check_circle</span>
        {validText || 'Dato válido'}
      </p>
    )
  }

  return null
}
