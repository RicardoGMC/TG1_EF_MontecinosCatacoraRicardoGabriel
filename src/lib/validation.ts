import type React from 'react'

export interface ValidationResult {
  valid: boolean
  error: string
}

export function getTodayISO(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getCurrentMonthISO(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

// =========================================================
// BLOQUEADORES DE TECLAS PARA INPUTS NUMÉRICOS
// =========================================================

export function blockInvalidIntegerKeys(e: React.KeyboardEvent<HTMLInputElement>) {
  if (['e', 'E', '+', '-', '.', ','].includes(e.key)) {
    e.preventDefault()
  }
}

export function blockInvalidDecimalKeys(e: React.KeyboardEvent<HTMLInputElement>) {
  if (['e', 'E', '+', '-'].includes(e.key)) {
    e.preventDefault()
  }
}

export function blockInvalidCoordinateKeys(e: React.KeyboardEvent<HTMLInputElement>) {
  if (['e', 'E', '+'].includes(e.key)) {
    e.preventDefault()
  }
}

// =========================================================
// SANITIZADORES EN TIEMPO REAL
// =========================================================

export function sanitizeEmail(val: string): string {
  return val.replace(/\s+/g, '')
}

export function sanitizePlaca(val: string): string {
  let clean = val.toUpperCase().replace(/[^A-Z0-9-]/g, '')
  clean = clean.replace(/^-+/, '').replace(/-{2,}/g, '-')
  const firstDash = clean.indexOf('-')
  if (firstDash !== -1) {
    clean = clean.slice(0, firstDash + 1) + clean.slice(firstDash + 1).replace(/-/g, '')
  }
  return clean.slice(0, 8)
}

export function sanitizePersonName(val: string): string {
  return val
    .replace(/[^a-zA-ZÀ-ÿ\u00f1\u00d1\s.'-]/g, '')
    .replace(/^\s+/, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, 80)
}

export function sanitizeGeneralText(val: string, maxLen = 120): string {
  return val
    .replace(/^\s+/, '')
    .replace(/\s{2,}/g, ' ')
    .slice(0, maxLen)
}

export function sanitizePhone(val: string): string {
  const trimmed = val.trimStart()
  const hasPlus = trimmed.startsWith('+')
  const digits = trimmed.replace(/\D/g, '').slice(0, 15)
  return (hasPlus ? '+' : '') + digits
}

export function sanitizeNitCi(val: string): string {
  return val.replace(/\D/g, '').slice(0, 15)
}

export function sanitizeInteger(val: string, maxDigits = 7): string {
  return val.replace(/\D/g, '').slice(0, maxDigits)
}

export function sanitizeDecimal(val: string, maxDecimals = 2): string {
  const normalized = val.replace(/,/g, '.').replace(/[^0-9.]/g, '')
  const dotIdx = normalized.indexOf('.')
  if (dotIdx === -1) return normalized.slice(0, 9)
  const intPart = normalized.slice(0, dotIdx).slice(0, 9)
  const decPart = normalized
    .slice(dotIdx + 1)
    .replace(/\./g, '')
    .slice(0, maxDecimals)
  return `${intPart}.${decPart}`
}

export function sanitizeCoordinate(val: string): string {
  const normalized = val.replace(/,/g, '.')
  const isNeg = normalized.startsWith('-')
  const rest = normalized.replace(/[^0-9.]/g, '')
  const dotIdx = rest.indexOf('.')
  if (dotIdx === -1) return (isNeg ? '-' : '') + rest.slice(0, 4)
  const intPart = rest.slice(0, dotIdx).slice(0, 4)
  const decPart = rest
    .slice(dotIdx + 1)
    .replace(/\./g, '')
    .slice(0, 7)
  return `${isNeg ? '-' : ''}${intPart}.${decPart}`
}

// =========================================================
// VALIDADORES ESTRICTOS POR TIPO DE DATO
// =========================================================

export function validateEmail(val: string): ValidationResult {
  const trimmed = val.trim()
  if (!trimmed) return { valid: false, error: 'El correo electrónico es obligatorio.' }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/
  if (!emailRegex.test(trimmed)) {
    return { valid: false, error: 'Ingresa un correo electrónico válido (ej: usuario@dominio.com).' }
  }
  return { valid: true, error: '' }
}

export function validatePassword(val: string, minLen = 6): ValidationResult {
  if (!val) return { valid: false, error: 'La contraseña es obligatoria.' }
  if (val.length < minLen) {
    return { valid: false, error: `La contraseña debe tener al menos ${minLen} caracteres.` }
  }
  return { valid: true, error: '' }
}

export function validatePlaca(val: string): ValidationResult {
  const trimmed = val.trim().toUpperCase()
  if (!trimmed) return { valid: false, error: 'La placa es obligatoria.' }
  const rawAlnum = trimmed.replace(/-/g, '')
  if (rawAlnum.length < 5 || rawAlnum.length > 8) {
    return { valid: false, error: 'La placa debe tener entre 5 y 8 caracteres alfanuméricos.' }
  }
  if (!/[A-Z]/.test(rawAlnum) || !/[0-9]/.test(rawAlnum)) {
    return { valid: false, error: 'La placa debe combinar letras y números (ej: 1234ABC o ABC-123).' }
  }
  if (trimmed.endsWith('-')) {
    return { valid: false, error: 'La placa no puede terminar en guion.' }
  }
  return { valid: true, error: '' }
}

export function validatePersonName(val: string, label = 'El nombre'): ValidationResult {
  const trimmed = val.trim()
  if (!trimmed) return { valid: false, error: `${label} es obligatorio.` }
  if (/\d/.test(trimmed)) {
    return { valid: false, error: `${label} solo puede contener letras y espacios.` }
  }
  const letters = trimmed.replace(/[^a-zA-ZÀ-ÿ\u00f1\u00d1]/g, '')
  if (trimmed.length < 3 || letters.length < 3) {
    return { valid: false, error: `${label} debe tener al menos 3 letras.` }
  }
  return { valid: true, error: '' }
}

export function validateRequiredText(
  val: string,
  label = 'Este campo',
  minLen = 3,
  requireLetters = true
): ValidationResult {
  const trimmed = val.trim()
  if (!trimmed) return { valid: false, error: `${label} es obligatorio.` }
  if (trimmed.length < minLen) {
    return { valid: false, error: `${label} debe tener al menos ${minLen} caracteres.` }
  }
  if (requireLetters && !/[a-zA-ZÀ-ÿ\u00f1\u00d1]{2,}/.test(trimmed)) {
    return { valid: false, error: `${label} debe incluir texto descriptivo válido (no solo números o símbolos).` }
  }
  return { valid: true, error: '' }
}

export function validatePhone(val: string, label = 'El número telefónico'): ValidationResult {
  const trimmed = val.trim()
  if (!trimmed) return { valid: false, error: `${label} es obligatorio.` }
  if (!/^\+?\d+$/.test(trimmed)) {
    return { valid: false, error: `${label} solo debe contener números (y opcionalmente + al inicio).` }
  }
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) {
    return { valid: false, error: `${label} debe tener entre 7 y 15 dígitos numéricos.` }
  }
  return { valid: true, error: '' }
}

export function validateNitCi(val: string): ValidationResult {
  const trimmed = val.trim()
  if (!trimmed) return { valid: false, error: 'El NIT / CI es obligatorio (usa 0 si es S/N).' }
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, error: 'El NIT / CI debe contener únicamente números.' }
  }
  if (trimmed !== '0' && (trimmed.length < 5 || trimmed.length > 15)) {
    return { valid: false, error: 'Ingresa entre 5 y 15 dígitos numéricos (o 0 para S/N).' }
  }
  return { valid: true, error: '' }
}

export function validatePositiveInt(
  val: string,
  label = 'La cantidad',
  min = 1,
  max = 999999
): ValidationResult {
  const trimmed = val.trim()
  if (!trimmed) return { valid: false, error: `${label} es obligatoria.` }
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, error: `${label} debe ser un número entero válido.` }
  }
  const num = Number(trimmed)
  if (!Number.isInteger(num) || num < min) {
    return { valid: false, error: `${label} debe ser un número entero mayor o igual a ${min}.` }
  }
  if (num > max) {
    return { valid: false, error: `${label} no puede superar ${max}.` }
  }
  return { valid: true, error: '' }
}

export function validateCurrency(
  val: string,
  label = 'El monto',
  allowZero = false,
  max = 9999999.99
): ValidationResult {
  const trimmed = val.trim()
  if (!trimmed) return { valid: false, error: `${label} es obligatorio.` }
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { valid: false, error: `${label} debe ser un número válido (máximo 2 decimales).` }
  }
  const num = Number(trimmed)
  if (!Number.isFinite(num)) {
    return { valid: false, error: `${label} no es un número válido.` }
  }
  if (allowZero ? num < 0 : num <= 0) {
    return {
      valid: false,
      error: allowZero
        ? `${label} no puede ser negativo.`
        : `${label} debe ser mayor a 0.`
    }
  }
  if (num > max) {
    return { valid: false, error: `${label} excede el límite permitido.` }
  }
  return { valid: true, error: '' }
}

export function validateDate(
  val: string,
  options?: {
    label?: string
    min?: string
    max?: string
    allowFuture?: boolean
    required?: boolean
  }
): ValidationResult {
  const label = options?.label || 'La fecha'
  const required = options?.required ?? true
  const trimmed = val.trim()

  if (!trimmed) {
    return required ? { valid: false, error: `${label} es obligatoria.` } : { valid: true, error: '' }
  }

  const match = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(trimmed)
  if (!match) {
    return { valid: false, error: `${label} debe tener un formato de fecha válido (AAAA-MM-DD).` }
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const check = new Date(Date.UTC(year, month - 1, day))
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return { valid: false, error: `${label} no corresponde a un día real del calendario.` }
  }

  const minDate = options?.min || '2020-01-01'
  const maxDate =
    options?.max || (options?.allowFuture === false ? getTodayISO() : '2100-12-31')

  if (trimmed < minDate) {
    return { valid: false, error: `${label} no puede ser anterior a ${minDate}.` }
  }
  if (trimmed > maxDate) {
    return {
      valid: false,
      error:
        options?.allowFuture === false
          ? `${label} no puede ser una fecha futura.`
          : `${label} no puede ser posterior a ${maxDate}.`
    }
  }

  return { valid: true, error: '' }
}

export function validateMonth(
  val: string,
  options?: { label?: string; min?: string; max?: string }
): ValidationResult {
  const label = options?.label || 'El periodo (mes)'
  const trimmed = val.trim()
  if (!trimmed) return { valid: false, error: `${label} es obligatorio.` }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(trimmed)) {
    return { valid: false, error: `${label} debe tener formato válido (AAAA-MM).` }
  }
  const min = options?.min || '2020-01'
  const max = options?.max || '2100-12'
  if (trimmed < min || trimmed > max) {
    return { valid: false, error: `${label} debe estar entre ${min} y ${max}.` }
  }
  return { valid: true, error: '' }
}

export function validateLatitude(val: string | number, required = true): ValidationResult {
  const str = String(val ?? '').trim()
  if (!str) {
    return required
      ? { valid: false, error: 'La latitud es obligatoria (selecciona en el mapa o escríbela).' }
      : { valid: true, error: '' }
  }
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    return { valid: false, error: 'La latitud debe ser un número decimal válido (ej: -17.3895).' }
  }
  const num = Number(str)
  if (!Number.isFinite(num) || num < -90 || num > 90) {
    return { valid: false, error: 'La latitud debe estar entre -90 y 90 grados.' }
  }
  return { valid: true, error: '' }
}

export function validateLongitude(val: string | number, required = true): ValidationResult {
  const str = String(val ?? '').trim()
  if (!str) {
    return required
      ? { valid: false, error: 'La longitud es obligatoria (selecciona en el mapa o escríbela).' }
      : { valid: true, error: '' }
  }
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    return { valid: false, error: 'La longitud debe ser un número decimal válido (ej: -66.1568).' }
  }
  const num = Number(str)
  if (!Number.isFinite(num) || num < -180 || num > 180) {
    return { valid: false, error: 'La longitud debe estar entre -180 y 180 grados.' }
  }
  return { valid: true, error: '' }
}

export function validateUrl(val: string, required = false, label = 'El enlace'): ValidationResult {
  const trimmed = val.trim()
  if (!trimmed) {
    return required ? { valid: false, error: `${label} es obligatorio.` } : { valid: true, error: '' }
  }
  const urlRegex = /^https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/\S*)?$/
  if (!urlRegex.test(trimmed)) {
    return { valid: false, error: `${label} debe ser una URL válida con http:// o https://.` }
  }
  return { valid: true, error: '' }
}

export function validateSocialField(
  val: string,
  required = false,
  label = 'La red social'
): ValidationResult {
  const trimmed = val.trim()
  if (!trimmed) {
    return required ? { valid: false, error: `${label} es obligatoria.` } : { valid: true, error: '' }
  }
  const isUrl = /^https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/\S*)?$/.test(trimmed)
  const isHandle = /^@?[a-zA-Z0-9._-]{2,40}$/.test(trimmed) && /[a-zA-Z]/.test(trimmed)
  if (!isUrl && !isHandle) {
    return {
      valid: false,
      error: `${label} debe ser un enlace https://... o usuario válido (ej: @mitaller).`
    }
  }
  return { valid: true, error: '' }
}

export function validateSelect(val: string, label = 'Una opción'): ValidationResult {
  if (!val || !val.trim()) {
    return { valid: false, error: `Debes seleccionar ${label.toLowerCase()}.` }
  }
  return { valid: true, error: '' }
}

export function validateImageFile(
  file: File | null,
  required = true,
  label = 'La fotografía'
): ValidationResult {
  if (!file) {
    return required ? { valid: false, error: `${label} es obligatoria.` } : { valid: true, error: '' }
  }
  if (!file.type.startsWith('image/')) {
    return { valid: false, error: `${label} debe ser un archivo de imagen válido (JPG, PNG, WEBP).` }
  }
  const maxBytes = 15 * 1024 * 1024
  if (file.size > maxBytes) {
    return { valid: false, error: `${label} no debe superar los 15 MB.` }
  }
  return { valid: true, error: '' }
}
