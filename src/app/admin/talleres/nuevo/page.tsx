'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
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
  validateSelect,
  validateSocialField
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import imageCompression from 'browser-image-compression'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import Swal from 'sweetalert2'

const MapPicker = dynamic(() => import('@/components/MapPicker'), { ssr: false })

export default function NuevoTallerPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    nombre: '',
    telefono: '',
    ig: '',
    fb: '',
    tk: '',
    tipo: '',
    rescate_24h: false
  })
  const [latStr, setLatStr] = useState('')
  const [lngStr, setLngStr] = useState('')
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [logoError, setLogoError] = useState('')

  const [touched, setTouched] = useState({
    nombre: false,
    telefono: false,
    tipo: false,
    lat: false,
    lng: false,
    ig: false,
    fb: false,
    tk: false
  })

  // Cadena de validaciones en tiempo real
  const nombreCheck = validateRequiredText(formData.nombre, 'El nombre comercial', 3, true)

  const telLocked = !nombreCheck.valid
  const telCheck = validatePhone(formData.telefono, 'El teléfono master')

  const tipoLocked = telLocked || !telCheck.valid
  const tipoCheck = validateSelect(formData.tipo, 'una clasificación de taller')

  const extrasLocked = tipoLocked || !tipoCheck.valid

  const latLocked = extrasLocked
  const latCheck = validateLatitude(latStr, true)

  const lngLocked = latLocked || !latCheck.valid
  const lngCheck = validateLongitude(lngStr, true)

  const mapPosition: [number, number] | null =
    latCheck.valid && lngCheck.valid ? [parseFloat(latStr), parseFloat(lngStr)] : null

  const igLocked = lngLocked || !lngCheck.valid
  const igCheck = validateSocialField(formData.ig, false, 'Instagram')
  const igFilledValid = formData.ig.trim().length > 0 && igCheck.valid

  const fbLocked = igLocked || !igFilledValid
  const fbCheck = validateSocialField(formData.fb, false, 'Facebook')
  const fbFilledValid = formData.fb.trim().length > 0 && fbCheck.valid

  const tkLocked = fbLocked || !fbFilledValid
  const tkCheck = validateSocialField(formData.tk, false, 'TikTok')

  const logoCheck = logoError
    ? { valid: false, error: logoError }
    : validateImageFile(logoFile, false, 'El logotipo')

  const canSubmit =
    nombreCheck.valid &&
    telCheck.valid &&
    tipoCheck.valid &&
    latCheck.valid &&
    lngCheck.valid &&
    logoCheck.valid &&
    igCheck.valid &&
    fbCheck.valid &&
    tkCheck.valid &&
    !loading

  const handleMapChange = (pos: [number, number]) => {
    if (latLocked) return
    setLatStr(pos[0].toFixed(6))
    setLngStr(pos[1].toFixed(6))
    setTouched(prev => ({ ...prev, lat: true, lng: true }))
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0]
      const check = validateImageFile(file, false, 'El logotipo')
      if (!check.valid) {
        setLogoError(check.error)
        setLogoFile(null)
        setLogoPreview(null)
        return
      }
      setLogoError('')
      try {
        const compressedFile = await imageCompression(file, {
          maxSizeMB: 0.2,
          maxWidthOrHeight: 512,
          useWebWorker: true
        })
        setLogoFile(compressedFile)
        setLogoPreview(URL.createObjectURL(compressedFile))
      } catch (error) {
        console.error('Compression error:', error)
        setLogoError('No se pudo comprimir la imagen seleccionada.')
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({
      nombre: true,
      telefono: true,
      tipo: true,
      lat: true,
      lng: true,
      ig: Boolean(formData.ig),
      fb: Boolean(formData.fb),
      tk: Boolean(formData.tk)
    })
    if (!canSubmit) return

    setLoading(true)

    try {
      let logo_url = null
      
      if (logoFile) {
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.jpg`
        const { error: uploadError } = await supabase.storage
          .from('logos_talleres')
          .upload(fileName, logoFile, { contentType: logoFile.type })

        if (uploadError) throw uploadError
        
        const { data: { publicUrl } } = supabase.storage
          .from('logos_talleres')
          .getPublicUrl(fileName)
          
        logo_url = publicUrl
      }

      const { error: insertError } = await supabase.from('talleres').insert({
        nombre: formData.nombre.trim(),
        telefono: formData.telefono.trim(),
        latitud: parseFloat(latStr),
        longitud: parseFloat(lngStr),
        redes_ig: formData.ig.trim(),
        redes_fb: formData.fb.trim(),
        redes_tk: formData.tk.trim(),
        tipo: formData.tipo,
        rescate_24h: formData.rescate_24h,
        logo_url: logo_url
      })

      if (insertError) throw insertError

      Swal.fire('¡Éxito!', 'Taller registrado correctamente. Ahora puedes asignarle personal.', 'success').then(() => {
        router.push('/admin/talleres')
      })
    } catch (error: any) {
      Swal.fire('Error', error.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-8 max-w-4xl mx-auto w-full">
      <div className="mb-8">
        <Link href="/admin/talleres" className="text-sm font-bold text-on-surface-variant flex items-center gap-1 hover:text-primary mb-4 transition-colors">
          <span className="material-symbols-outlined text-sm">arrow_back</span> Volver
        </Link>
        <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-1">Registrar Sucursal</h1>
        <p className="text-on-surface-variant font-medium">Da de alta una nueva ubicación de taller. Completa cada paso en orden para habilitar el siguiente.</p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-8">
        {/* Basic Info */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/10 shadow-sm space-y-6">
          <h2 className="text-xl font-bold flex items-center gap-2 border-b border-outline-variant/10 pb-4">
            <span className="material-symbols-outlined text-primary">store</span> Datos Maestros
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">1. Nombre Comercial *</label>
              <input 
                required 
                type="text" 
                placeholder="Ej: Taller Central Norte"
                className={getFieldClass(
                  'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold outline-none transition-all',
                  { touched: touched.nombre, hasValue: formData.nombre.length > 0, valid: nombreCheck.valid }
                )}
                value={formData.nombre}
                onChange={e => {
                  setFormData({ ...formData, nombre: sanitizeGeneralText(e.target.value) })
                  setTouched(prev => ({ ...prev, nombre: true }))
                }}
              />
              <FieldFeedback
                touched={touched.nombre}
                hasValue={formData.nombre.length > 0}
                valid={nombreCheck.valid}
                error={nombreCheck.error}
                validText="Nombre comercial válido"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">2. Teléfono Master (Solo Números) *</label>
              <input 
                required 
                type="tel"
                inputMode="tel"
                disabled={telLocked}
                placeholder="+59170000000"
                className={getFieldClass(
                  'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-mono outline-none transition-all',
                  { locked: telLocked, touched: touched.telefono, hasValue: formData.telefono.length > 0, valid: telCheck.valid }
                )}
                value={formData.telefono}
                onChange={e => {
                  setFormData({ ...formData, telefono: sanitizePhone(e.target.value) })
                  setTouched(prev => ({ ...prev, telefono: true }))
                }}
              />
              <FieldFeedback
                locked={telLocked}
                lockedBy="Nombre Comercial"
                touched={touched.telefono}
                hasValue={formData.telefono.length > 0}
                valid={telCheck.valid}
                error={telCheck.error}
                validText="Teléfono válido"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">3. Clasificación *</label>
                <select 
                  disabled={tipoLocked}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold outline-none transition-all',
                    { locked: tipoLocked, touched: touched.tipo, hasValue: formData.tipo.length > 0, valid: tipoCheck.valid }
                  )}
                  value={formData.tipo}
                  onChange={e => {
                    setFormData({ ...formData, tipo: e.target.value })
                    setTouched(prev => ({ ...prev, tipo: true }))
                  }}
                >
                  <option value="">-- Seleccionar clasificación --</option>
                  <option value="autos">Autos</option>
                  <option value="motos">Motos</option>
                  <option value="ambos">Mixto (Autos/Motos)</option>
                </select>
                <FieldFeedback
                  locked={tipoLocked}
                  lockedBy="Teléfono Master"
                  touched={touched.tipo}
                  hasValue={formData.tipo.length > 0}
                  valid={tipoCheck.valid}
                  error={tipoCheck.error}
                  validText="Clasificación seleccionada"
                />
              </div>

              <div className={`pt-1 ${extrasLocked ? 'opacity-50 cursor-not-allowed' : ''}`}>
                <label className={`flex items-center gap-2 ${extrasLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                  <input 
                    type="checkbox" 
                    disabled={extrasLocked}
                    className="rounded text-primary focus:ring-primary"
                    checked={formData.rescate_24h}
                    onChange={e => setFormData({ ...formData, rescate_24h: e.target.checked })}
                  />
                  <span className="text-sm font-bold text-on-surface">Asistencia / Grúa 24H</span>
                </label>
              </div>
            </div>

            <div className={extrasLocked ? 'opacity-60' : ''}>
              <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">Logotipo Corporativo (Opcional)</label>
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-lg bg-surface-container border border-outline-variant/20 flex items-center justify-center overflow-hidden shrink-0">
                  {logoPreview ? (
                     <img src={logoPreview} className="w-full h-full object-cover" alt="Preview"/>
                  ) : (
                    <span className="material-symbols-outlined text-on-surface-variant">{extrasLocked ? 'lock' : 'image'}</span>
                  )}
                </div>
                <input 
                  type="file" 
                  accept="image/*" 
                  disabled={extrasLocked}
                  onChange={handleFileChange}
                  className="text-sm file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-bold file:bg-primary-container file:text-on-primary-container hover:file:bg-primary hover:file:text-on-primary transition-colors cursor-pointer disabled:cursor-not-allowed"
                />
              </div>
              <FieldFeedback
                locked={extrasLocked}
                lockedBy="Clasificación"
                touched={Boolean(logoError)}
                hasValue={Boolean(logoFile) || Boolean(logoError)}
                valid={logoCheck.valid}
                error={logoCheck.error}
                validText="Logotipo validado"
              />
              <p className="text-[10px] text-on-surface-variant mt-1 font-medium">Se comprimirá inteligentemente antes de subir.</p>
            </div>
          </div>
        </div>

        {/* Location Box */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/10 shadow-sm space-y-4">
           <h2 className="text-xl font-bold flex items-center gap-2 border-b border-outline-variant/10 pb-4">
            <span className="material-symbols-outlined text-outline">location_on</span> 4. Geoposicionamiento *
          </h2>
          <p className="text-sm text-on-surface-variant">Haz clic en el mapa o ingresa las coordenadas numéricas exactas (Latitud y Longitud) de la sucursal.</p>
          
          <div className="relative">
            {latLocked && (
              <div className="absolute inset-0 z-20 bg-slate-900/30 backdrop-blur-[2px] rounded-xl flex items-center justify-center p-4 text-center">
                <span className="bg-white text-slate-800 px-4 py-2 rounded-lg text-xs font-black shadow flex items-center gap-2">
                  <span className="material-symbols-outlined text-sm">lock</span>
                  Completa primero Datos Maestros (Clasificación) para habilitar el mapa
                </span>
              </div>
            )}
            <MapPicker position={mapPosition} onChange={handleMapChange} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">Latitud (-90 a 90) *</label>
              <input
                required
                type="number"
                step="any"
                disabled={latLocked}
                onKeyDown={blockInvalidCoordinateKeys}
                placeholder="-17.7833"
                value={latStr}
                onChange={e => {
                  setLatStr(sanitizeCoordinate(e.target.value))
                  setTouched(prev => ({ ...prev, lat: true }))
                }}
                className={getFieldClass(
                  'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-mono outline-none transition-all',
                  { locked: latLocked, touched: touched.lat, hasValue: latStr.length > 0, valid: latCheck.valid }
                )}
              />
              <FieldFeedback
                locked={latLocked}
                lockedBy="Clasificación"
                touched={touched.lat}
                hasValue={latStr.length > 0}
                valid={latCheck.valid}
                error={latCheck.error}
                validText="Latitud válida"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-1">Longitud (-180 a 180) *</label>
              <input
                required
                type="number"
                step="any"
                disabled={lngLocked}
                onKeyDown={blockInvalidCoordinateKeys}
                placeholder="-63.1821"
                value={lngStr}
                onChange={e => {
                  setLngStr(sanitizeCoordinate(e.target.value))
                  setTouched(prev => ({ ...prev, lng: true }))
                }}
                className={getFieldClass(
                  'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-mono outline-none transition-all',
                  { locked: lngLocked, touched: touched.lng, hasValue: lngStr.length > 0, valid: lngCheck.valid }
                )}
              />
              <FieldFeedback
                locked={lngLocked}
                lockedBy="Latitud"
                touched={touched.lng}
                hasValue={lngStr.length > 0}
                valid={lngCheck.valid}
                error={lngCheck.error}
                validText="Longitud válida"
              />
            </div>
          </div>
        </div>

        {/* Social Networks */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/10 shadow-sm space-y-6">
          <h2 className="text-xl font-bold flex items-center gap-2 border-b border-outline-variant/10 pb-4">
            <span className="material-symbols-outlined text-secondary">public</span> 5. Redes Sociales (Opcionales en Orden)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">Instagram (Link o @usuario)</label>
              <input 
                type="text" 
                disabled={igLocked}
                placeholder="https://instagram.com/taller o @taller"
                className={getFieldClass(
                  'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                  { locked: igLocked, touched: touched.ig, hasValue: formData.ig.length > 0, valid: igCheck.valid }
                )}
                value={formData.ig}
                onChange={e => {
                  setFormData({ ...formData, ig: e.target.value.replace(/\s+/g, '') })
                  setTouched(prev => ({ ...prev, ig: true }))
                }}
              />
              <FieldFeedback
                locked={igLocked}
                lockedBy="Geoposicionamiento"
                touched={touched.ig}
                hasValue={formData.ig.length > 0}
                valid={igCheck.valid}
                error={igCheck.error}
                validText="Instagram válido"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">Facebook (Link o @usuario)</label>
              <input 
                type="text" 
                disabled={fbLocked}
                placeholder="https://facebook.com/taller"
                className={getFieldClass(
                  'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                  { locked: fbLocked, touched: touched.fb, hasValue: formData.fb.length > 0, valid: fbCheck.valid }
                )}
                value={formData.fb}
                onChange={e => {
                  setFormData({ ...formData, fb: e.target.value.replace(/\s+/g, '') })
                  setTouched(prev => ({ ...prev, fb: true }))
                }}
              />
              <FieldFeedback
                locked={fbLocked}
                lockedBy="Instagram"
                touched={touched.fb}
                hasValue={formData.fb.length > 0}
                valid={fbCheck.valid}
                error={fbCheck.error}
                validText="Facebook válido"
              />
            </div>
            <div>
               <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">TikTok (Link o @usuario)</label>
              <input 
                type="text" 
                disabled={tkLocked}
                placeholder="@mitaller"
                className={getFieldClass(
                  'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                  { locked: tkLocked, touched: touched.tk, hasValue: formData.tk.length > 0, valid: tkCheck.valid }
                )}
                value={formData.tk}
                onChange={e => {
                  setFormData({ ...formData, tk: e.target.value.replace(/\s+/g, '') })
                  setTouched(prev => ({ ...prev, tk: true }))
                }}
              />
              <FieldFeedback
                locked={tkLocked}
                lockedBy="Facebook"
                touched={touched.tk}
                hasValue={formData.tk.length > 0}
                valid={tkCheck.valid}
                error={tkCheck.error}
                validText="TikTok válido"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-4 pt-4">
          <Link 
            href="/admin/talleres" 
            className="px-6 py-3 rounded-lg text-on-surface-variant font-bold hover:bg-surface-container-high transition-colors"
          >
            Cancelar
          </Link>
          <button 
            type="submit" 
            disabled={!canSubmit}
            className="px-8 py-3 rounded-lg bg-primary text-on-primary font-black tracking-tight hover:bg-on-primary-fixed-variant active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 flex items-center gap-2"
          >
            {loading ? <span className="material-symbols-outlined animate-spin text-sm">sync</span> : <span className="material-symbols-outlined text-sm">save</span>}
            {loading ? 'Inicializando Infraestructura...' : 'Registrar Franquicia'}
          </button>
        </div>
      </form>
    </div>
  )
}
