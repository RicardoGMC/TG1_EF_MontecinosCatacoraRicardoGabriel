'use client'

import { useEffect, useState, use } from 'react'
import { supabase } from '@/lib/supabase'
import {
  blockInvalidCoordinateKeys,
  sanitizeCoordinate,
  sanitizeGeneralText,
  sanitizePhone,
  validateImageFile,
  validateLatitude,
  validateLongitude,
  validatePhone,
  validateRequiredText,
  validateUrl
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import Link from 'next/link'
import Swal from 'sweetalert2'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import imageCompression from 'browser-image-compression'

const MapSelector = dynamic(() => import('@/components/MapSelector'), { 
    ssr: false, 
    loading: () => <div className="h-64 bg-surface-container flex items-center justify-center animate-pulse rounded-xl text-outline-variant font-bold">Iniciando GPS satelital...</div>
})

export default function EditarTallerIntegral({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [logoError, setLogoError] = useState('')
  const [qrError, setQrError] = useState('')

  const [taller, setTaller] = useState({
    nombre: '',
    telefono: '',
    latitud: '',
    longitud: '',
    redes_fb: '',
    redes_ig: '',
    redes_tk: '',
    logo_url: '',
    qr_pago_url: '',
    rescate_24h: false
  })
  const [touched, setTouched] = useState({
    nombre: false,
    telefono: false,
    latitud: false,
    longitud: false,
    redes_ig: false,
    redes_fb: false,
    redes_tk: false
  })

  useEffect(() => {
    fetchData()
  }, [id])

  const fetchData = async () => {
    const { data: t } = await supabase.from('talleres').select('*').eq('id', id).single()
    if (t) {
      setTaller({
        nombre: t.nombre || '',
        telefono: t.telefono || '',
        latitud: t.latitud !== null && t.latitud !== undefined ? String(t.latitud) : '',
        longitud: t.longitud !== null && t.longitud !== undefined ? String(t.longitud) : '',
        redes_fb: t.redes_fb || '',
        redes_ig: t.redes_ig || '',
        redes_tk: t.redes_tk || '',
        logo_url: t.logo_url || '',
        qr_pago_url: t.qr_pago_url || '',
        rescate_24h: t.rescate_24h || false
      })
    }
    setLoading(false)
  }

  // Cadena de validaciones en tiempo real
  const nombreCheck = validateRequiredText(taller.nombre, 'El nombre comercial', 3, true)

  const telLocked = !nombreCheck.valid
  const telCheck = validatePhone(taller.telefono, 'El teléfono principal')

  const logoLocked = telLocked || !telCheck.valid

  const latHasVal = String(taller.latitud).trim().length > 0
  const lngHasVal = String(taller.longitud).trim().length > 0

  const latLocked = logoLocked
  const latCheck = validateLatitude(taller.latitud, lngHasVal)
  const latReady = latHasVal && latCheck.valid

  const lngLocked = latLocked || !latReady
  const lngCheck = validateLongitude(taller.longitud, latHasVal)
  const coordsReady = latReady && lngHasVal && lngCheck.valid

  const igLocked = lngLocked || !coordsReady
  const igCheck = validateUrl(taller.redes_ig, false, 'Instagram (URL)')
  const igReady = taller.redes_ig.trim().length > 0 && igCheck.valid

  const fbLocked = igLocked || !igReady
  const fbCheck = validateUrl(taller.redes_fb, false, 'Facebook (URL)')
  const fbReady = taller.redes_fb.trim().length > 0 && fbCheck.valid

  const tkLocked = fbLocked || !fbReady
  const tkCheck = validateUrl(taller.redes_tk, false, 'TikTok (URL)')

  const canSave =
    nombreCheck.valid &&
    telCheck.valid &&
    latCheck.valid &&
    lngCheck.valid &&
    !logoError &&
    igCheck.valid &&
    fbCheck.valid &&
    tkCheck.valid &&
    !saving

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
     if (!e.target.files || e.target.files.length === 0) return
     const file = e.target.files[0]
     const check = validateImageFile(file, false, 'El logotipo')
     if (!check.valid) {
       setLogoError(check.error)
       return
     }
     setLogoError('')
     setSaving(true)
     try {
       const compressedFile = await imageCompression(file, { maxSizeMB: 0.5, maxWidthOrHeight: 800 })
       const fName = `logo-${id}-${Date.now()}.jpg`
       const { error: uploadError } = await supabase.storage.from('evidencias_autos').upload(`logos/${fName}`, compressedFile)
       if (uploadError) throw uploadError

       const { data: { publicUrl } } = supabase.storage.from('evidencias_autos').getPublicUrl(`logos/${fName}`)
       setTaller({ ...taller, logo_url: publicUrl })
       Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Logo Subido. ¡Recuerda Guardar!', showConfirmButton: false, timer: 3000 })
     } catch (err: any) {
       Swal.fire('Error al subir logo', err.message, 'error')
     }
     setSaving(false)
  }

  const handleUploadQrPago = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return
    const file = e.target.files[0]
    const check = validateImageFile(file, false, 'El código QR de pagos')
    if (!check.valid) {
      setQrError(check.error)
      return
    }
    setQrError('')
    setSaving(true)
    try {
      const compressedFile = await imageCompression(file, { maxSizeMB: 0.4, maxWidthOrHeight: 1000 })
      const fName = `qr-pagos/qr-${id}-${Date.now()}.jpg`
      const { error: uploadError } = await supabase.storage.from('evidencias_autos').upload(fName, compressedFile)
      if (uploadError) throw uploadError

      const { data: { publicUrl } } = supabase.storage.from('evidencias_autos').getPublicUrl(fName)
      setTaller(prev => ({ ...prev, qr_pago_url: publicUrl }))
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'QR cargado. Haz clic en Guardar Configuración.',
        showConfirmButton: false,
        timer: 2800
      })
    } catch (err: any) {
      Swal.fire('Error al subir QR', err.message, 'error')
    }
    setSaving(false)
  }

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({
      nombre: true,
      telefono: true,
      latitud: latHasVal || lngHasVal,
      longitud: latHasVal || lngHasVal,
      redes_ig: Boolean(taller.redes_ig),
      redes_fb: Boolean(taller.redes_fb),
      redes_tk: Boolean(taller.redes_tk)
    })
    if (!canSave) return
    setSaving(true)
    
    const payload = {
        nombre: taller.nombre.trim(),
        telefono: taller.telefono.trim(),
        latitud: taller.latitud ? parseFloat(taller.latitud) : null,
        longitud: taller.longitud ? parseFloat(taller.longitud) : null,
        redes_fb: taller.redes_fb.trim(),
        redes_ig: taller.redes_ig.trim(),
        redes_tk: taller.redes_tk.trim(),
        logo_url: taller.logo_url,
        qr_pago_url: taller.qr_pago_url || null,
        rescate_24h: taller.rescate_24h
    }

    const { error } = await supabase.from('talleres').update(payload).eq('id', id)
    setSaving(false)

    if (error) {
      Swal.fire('Error DB', error.message, 'error')
    } else {
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Taller Actualizado Exitosamente', showConfirmButton: false, timer: 2000 })
      router.push('/admin/talleres')
    }
  }

  if (loading) return <div className="p-8"><span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span></div>

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full">
      <Link href="/admin/talleres" className="text-sm font-bold text-on-surface-variant flex items-center gap-1 hover:text-primary mb-6 transition-colors">
        <span className="material-symbols-outlined text-sm">arrow_back</span> Regresar a Franquicias
      </Link>
      
      <div className="mb-6 sm:mb-8">
         <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-2">Editor de Franquicia</h1>
         <p className="text-on-surface-variant font-medium text-sm">Configuración integral validada en tiempo real. Cada bloque requiere que los datos previos estén completos y correctos.</p>
      </div>

      <form onSubmit={handleGuardar} noValidate className="space-y-6 sm:space-y-8">
         
         {/* SECCIÓN 1: Identidad Básica */}
         <div className="bg-surface-container-lowest p-4 sm:p-8 rounded-2xl border border-outline-variant/10 shadow-sm">
            <h2 className="text-lg font-black text-on-surface flex items-center gap-2 mb-6 pb-2 border-b border-outline-variant/10">
               <span className="material-symbols-outlined text-tertiary-fixed-dim">storefront</span> Identidad Base
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="md:col-span-2">
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 block">1. Nombre Comercial *</label>
                   <input
                     required
                     type="text"
                     value={taller.nombre}
                     onChange={e => {
                       setTaller({ ...taller, nombre: sanitizeGeneralText(e.target.value) })
                       setTouched(prev => ({ ...prev, nombre: true }))
                     }}
                     className={getFieldClass(
                       'w-full bg-surface-container-low rounded-lg text-sm text-on-surface font-bold p-3 outline-none transition-all',
                       { touched: touched.nombre, hasValue: taller.nombre.length > 0, valid: nombreCheck.valid }
                     )}
                   />
                   <FieldFeedback
                     touched={touched.nombre}
                     hasValue={taller.nombre.length > 0}
                     valid={nombreCheck.valid}
                     error={nombreCheck.error}
                     validText="Nombre comercial válido"
                   />
                </div>
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 block">2. Teléfono Principal (Solo Números) *</label>
                   <input
                     required
                     type="tel"
                     inputMode="tel"
                     disabled={telLocked}
                     placeholder="+59170000000"
                     value={taller.telefono}
                     onChange={e => {
                       setTaller({ ...taller, telefono: sanitizePhone(e.target.value) })
                       setTouched(prev => ({ ...prev, telefono: true }))
                     }}
                     className={getFieldClass(
                       'w-full bg-surface-container-low rounded-lg text-sm font-mono text-on-surface p-3 outline-none transition-all',
                       { locked: telLocked, touched: touched.telefono, hasValue: taller.telefono.length > 0, valid: telCheck.valid }
                     )}
                   />
                   <FieldFeedback
                     locked={telLocked}
                     lockedBy="Nombre Comercial"
                     touched={touched.telefono}
                     hasValue={taller.telefono.length > 0}
                     valid={telCheck.valid}
                     error={telCheck.error}
                     validText="Teléfono válido"
                   />
                </div>
                <div className={logoLocked ? 'opacity-60' : ''}>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 block">Logotipo (Actualización Subida)</label>
                   <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
                     {taller.logo_url ? <img src={taller.logo_url} className="w-12 h-12 rounded-lg object-contain bg-white border border-outline-variant/20 shrink-0" alt="Logo" /> : <div className="w-12 h-12 rounded-lg bg-surface-container flex items-center justify-center text-outline-variant shrink-0"><span className="material-symbols-outlined">{logoLocked ? 'lock' : 'image'}</span></div>}
                     <div className="w-full sm:flex-1 min-w-0">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadLogo}
                          disabled={saving || logoLocked}
                          className="w-full min-w-0 bg-surface-container-low border border-outline-variant/20 rounded-lg text-xs sm:text-sm text-on-surface py-2 px-2 disabled:cursor-not-allowed"
                        />
                     </div>
                   </div>
                   <FieldFeedback
                     locked={logoLocked}
                     lockedBy="Teléfono Principal"
                     touched={Boolean(logoError)}
                     hasValue={Boolean(logoError)}
                     valid={!logoError}
                     error={logoError}
                   />
                </div>

                <div className={`md:col-span-2 pt-4 border-t border-outline-variant/10 ${logoLocked ? 'opacity-60' : ''}`}>
                   <label className="text-[10px] uppercase font-black tracking-widest text-indigo-800 mb-2 block">
                     Código QR para Cobros (Caja POS y Servicios del Taller)
                   </label>
                   <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
                     {taller.qr_pago_url ? (
                       <img
                         src={taller.qr_pago_url}
                         className="w-16 h-16 rounded-lg object-contain bg-white border border-indigo-200 p-1 shrink-0"
                         alt="QR de Pago"
                       />
                     ) : (
                       <div className="w-16 h-16 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
                         <span className="material-symbols-outlined">{logoLocked ? 'lock' : 'qr_code_2'}</span>
                       </div>
                     )}
                     <div className="w-full sm:flex-1 min-w-0">
                       <input
                         type="file"
                         accept="image/*"
                         onChange={handleUploadQrPago}
                         disabled={saving || logoLocked}
                         className="w-full min-w-0 bg-surface-container-low border border-outline-variant/20 rounded-lg text-xs sm:text-sm text-on-surface py-2 px-2 disabled:cursor-not-allowed"
                       />
                       <p className="text-[11px] text-on-surface-variant mt-1">
                         Se mostrará automáticamente al seleccionar «Transferencia QR» en Caja POS y en Órdenes de Servicio.
                       </p>
                     </div>
                   </div>
                   {qrError && <p className="text-xs text-error font-bold mt-1">{qrError}</p>}
                </div>
            </div>
         </div>

         {/* SECCIÓN 2: Mapas y Localización */}
         <div className="bg-surface-container-lowest p-4 sm:p-8 rounded-2xl border border-outline-variant/10 shadow-sm relative overflow-hidden">
            <div className="absolute right-0 top-0 w-32 h-32 bg-blue-500/5 blur-3xl rounded-full pointer-events-none"></div>
            <h2 className="text-lg font-black text-on-surface flex items-center gap-2 mb-6 pb-2 border-b border-outline-variant/10">
               <span className="material-symbols-outlined text-blue-500">pin_drop</span> 3. Geolocalización
            </h2>
            <p className="text-xs text-on-surface-variant mb-6">Toca sobre el mapa para capturar la Latitud y Longitud exacta de tu taller, o ingrésalas manualmente.</p>
            
            <div className="mb-6 relative">
                {latLocked && (
                  <div className="absolute inset-0 z-20 bg-slate-900/30 backdrop-blur-[2px] rounded-xl flex items-center justify-center p-4 text-center">
                    <span className="bg-white text-slate-800 px-4 py-2 rounded-lg text-xs font-black shadow flex items-center gap-2">
                      <span className="material-symbols-outlined text-sm">lock</span>
                      Completa Nombre y Teléfono para habilitar el mapa
                    </span>
                  </div>
                )}
                <MapSelector 
                   latitud={taller.latitud} 
                   longitud={taller.longitud} 
                   onSelect={(lat, lng) => {
                     if (latLocked) return
                     setTaller({ ...taller, latitud: lat.toFixed(6), longitud: lng.toFixed(6) })
                     setTouched(prev => ({ ...prev, latitud: true, longitud: true }))
                   }}
                />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 block">Latitud (-90 a 90)</label>
                   <input
                     type="number"
                     step="any"
                     disabled={latLocked}
                     onKeyDown={blockInvalidCoordinateKeys}
                     value={taller.latitud}
                     onChange={e => {
                       setTaller({ ...taller, latitud: sanitizeCoordinate(e.target.value) })
                       setTouched(prev => ({ ...prev, latitud: true }))
                     }}
                     className={getFieldClass(
                       'w-full bg-surface-container-low rounded-lg text-sm font-mono text-on-surface p-3 outline-none transition-all',
                       { locked: latLocked, touched: touched.latitud, hasValue: latHasVal, valid: latCheck.valid }
                     )}
                     placeholder="-17.3895"
                   />
                   <FieldFeedback
                     locked={latLocked}
                     lockedBy="Teléfono Principal"
                     touched={touched.latitud}
                     hasValue={latHasVal}
                     valid={latCheck.valid}
                     error={latCheck.error}
                     validText="Latitud válida"
                   />
                </div>
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 block">Longitud (-180 a 180)</label>
                   <input
                     type="number"
                     step="any"
                     disabled={lngLocked}
                     onKeyDown={blockInvalidCoordinateKeys}
                     value={taller.longitud}
                     onChange={e => {
                       setTaller({ ...taller, longitud: sanitizeCoordinate(e.target.value) })
                       setTouched(prev => ({ ...prev, longitud: true }))
                     }}
                     className={getFieldClass(
                       'w-full bg-surface-container-low rounded-lg text-sm font-mono text-on-surface p-3 outline-none transition-all',
                       { locked: lngLocked, touched: touched.longitud, hasValue: lngHasVal, valid: lngCheck.valid }
                     )}
                     placeholder="-66.1568"
                   />
                   <FieldFeedback
                     locked={lngLocked}
                     lockedBy="Latitud"
                     touched={touched.longitud}
                     hasValue={lngHasVal}
                     valid={lngCheck.valid}
                     error={lngCheck.error}
                     validText="Longitud válida"
                   />
                </div>
            </div>
         </div>

         {/* SECCIÓN 3: Redes Sociales */}
         <div className="bg-surface-container-lowest p-4 sm:p-8 rounded-2xl border border-outline-variant/10 shadow-sm">
            <h2 className="text-lg font-black text-on-surface flex items-center gap-2 mb-6 pb-2 border-b border-outline-variant/10">
               <span className="material-symbols-outlined text-pink-500">public</span> 4. Presencia Digital (URLs en Orden)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 flex items-center gap-1"><span className="text-purple-600">@</span> Instagram (URL)</label>
                   <input
                     type="url"
                     disabled={igLocked}
                     placeholder="https://instagram.com/taller"
                     value={taller.redes_ig}
                     onChange={e => {
                       setTaller({ ...taller, redes_ig: e.target.value.replace(/\s+/g, '') })
                       setTouched(prev => ({ ...prev, redes_ig: true }))
                     }}
                     className={getFieldClass(
                       'w-full bg-surface-container-low rounded-lg text-sm text-on-surface p-3 outline-none transition-all',
                       { locked: igLocked, touched: touched.redes_ig, hasValue: taller.redes_ig.length > 0, valid: igCheck.valid }
                     )}
                   />
                   <FieldFeedback
                     locked={igLocked}
                     lockedBy="Latitud y Longitud"
                     touched={touched.redes_ig}
                     hasValue={taller.redes_ig.length > 0}
                     valid={igCheck.valid}
                     error={igCheck.error}
                     validText="URL de Instagram válida"
                   />
                </div>
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 flex items-center gap-1"><span className="text-blue-600">f</span> Facebook (URL)</label>
                   <input
                     type="url"
                     disabled={fbLocked}
                     placeholder="https://facebook.com/taller"
                     value={taller.redes_fb}
                     onChange={e => {
                       setTaller({ ...taller, redes_fb: e.target.value.replace(/\s+/g, '') })
                       setTouched(prev => ({ ...prev, redes_fb: true }))
                     }}
                     className={getFieldClass(
                       'w-full bg-surface-container-low rounded-lg text-sm text-on-surface p-3 outline-none transition-all',
                       { locked: fbLocked, touched: touched.redes_fb, hasValue: taller.redes_fb.length > 0, valid: fbCheck.valid }
                     )}
                   />
                   <FieldFeedback
                     locked={fbLocked}
                     lockedBy="Instagram (URL)"
                     touched={touched.redes_fb}
                     hasValue={taller.redes_fb.length > 0}
                     valid={fbCheck.valid}
                     error={fbCheck.error}
                     validText="URL de Facebook válida"
                   />
                </div>
                <div>
                   <label className="text-[10px] uppercase font-black tracking-widest text-on-surface-variant mb-1 flex items-center gap-1"><span className="text-black">♪</span> TikTok (URL)</label>
                   <input
                     type="url"
                     disabled={tkLocked}
                     placeholder="https://tiktok.com/@taller"
                     value={taller.redes_tk}
                     onChange={e => {
                       setTaller({ ...taller, redes_tk: e.target.value.replace(/\s+/g, '') })
                       setTouched(prev => ({ ...prev, redes_tk: true }))
                     }}
                     className={getFieldClass(
                       'w-full bg-surface-container-low rounded-lg text-sm text-on-surface p-3 outline-none transition-all',
                       { locked: tkLocked, touched: touched.redes_tk, hasValue: taller.redes_tk.length > 0, valid: tkCheck.valid }
                     )}
                   />
                   <FieldFeedback
                     locked={tkLocked}
                     lockedBy="Facebook (URL)"
                     touched={touched.redes_tk}
                     hasValue={taller.redes_tk.length > 0}
                     valid={tkCheck.valid}
                     error={tkCheck.error}
                     validText="URL de TikTok válida"
                   />
                </div>
            </div>
         </div>

         {/* SECCIÓN 4: Swiches Especiales */}
         <div
           className={`bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-outline-variant/10 shadow-sm flex items-start sm:items-center gap-4 transition-colors ${logoLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-slate-50'}`}
           onClick={() => {
             if (!logoLocked) setTaller({ ...taller, rescate_24h: !taller.rescate_24h })
           }}
         >
            <input type="checkbox" checked={taller.rescate_24h} disabled={logoLocked} readOnly className="w-6 h-6 rounded border-slate-300 pointer-events-none" />
            <div>
               <h3 className="font-black text-on-surface">Operaciones de Rescate SOS Activas (24/7)</h3>
               <p className="text-xs text-on-surface-variant">Si habilitas esto, el taller aparecerá con la insignia especial de grúa móvil activa.</p>
            </div>
         </div>

         {/* Submit Action */}
         <div className="pt-4 flex flex-col-reverse sm:flex-row justify-end gap-3 sm:gap-4">
             <Link href="/admin/talleres" className="w-full sm:w-auto text-center px-8 py-3 rounded-xl border border-outline-variant text-on-surface font-bold hover:bg-surface-container transition-colors">Cancelar</Link>
             <button
               disabled={!canSave}
               type="submit"
               className="w-full sm:w-auto justify-center px-8 sm:px-10 py-3 rounded-xl bg-primary text-on-primary font-black tracking-tight text-base sm:text-lg shadow-xl shadow-primary/20 hover:bg-on-primary-fixed active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
             >
                 {saving ? <span className="material-symbols-outlined animate-spin text-sm">sync</span> : <span className="material-symbols-outlined text-sm">save</span>}
                 Guardar Configuración
             </button>
         </div>
      </form>
    </div>
  )
}
