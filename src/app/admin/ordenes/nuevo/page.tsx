'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import {
  sanitizePlaca,
  sanitizePersonName,
  sanitizePhone,
  validateSelect,
  validatePlaca,
  validatePersonName,
  validatePhone,
  validateImageFile
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import VehicleDamageInspector, { DefectoVehiculo } from '@/components/VehicleDamageInspector'
import imageCompression from 'browser-image-compression'
import Link from 'next/link'
import Swal from 'sweetalert2'

export default function CheckinVehiculoPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    placa: '',
    cliente_nombre: '',
    cliente_tel: '',
    taller_id: ''
  })
  const [tipoVehiculo, setTipoVehiculo] = useState<'auto' | 'moto'>('auto')
  const [sinDefectos, setSinDefectos] = useState(false)
  const [defectos, setDefectos] = useState<DefectoVehiculo[]>([])

  const [touched, setTouched] = useState({
    taller_id: false,
    placa: false,
    cliente_nombre: false,
    cliente_tel: false,
    inspeccion: false,
    evidencia: false
  })
  const [evidenciaFile, setEvidenciaFile] = useState<File | null>(null)
  const [evidenciaPreview, setEvidenciaPreview] = useState<string | null>(null)
  const [fileError, setFileError] = useState('')
  const [rol, setRol] = useState('')
  const [talleres, setTalleres] = useState<any[]>([])

  useEffect(() => {
    fetchInit()
  }, [])

  const fetchInit = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: p } = await supabase.from('perfiles').select('rol, taller_id').eq('id', user.id).single()
    if (p) {
      setRol(p.rol)
      if (p.rol === 'admin') {
        const { data: t } = await supabase.from('talleres').select('id, nombre, tipo')
        if (t && t.length > 0) {
          setTalleres(t)
        }
      } else if (p.taller_id) {
        setFormData(prev => ({ ...prev, taller_id: p.taller_id }))
        const { data: tSingle } = await supabase.from('talleres').select('tipo').eq('id', p.taller_id).single()
        if (tSingle?.tipo === 'motos') setTipoVehiculo('moto')
      }
    }
  }

  // Validaciones en tiempo real y cadena secuencial
  const tallerCheck = validateSelect(formData.taller_id, 'una sede operativa')
  const placaLocked = rol === 'admin' && !tallerCheck.valid

  const placaCheck = validatePlaca(formData.placa)
  const nombreLocked = placaLocked || !placaCheck.valid

  const nombreCheck = validatePersonName(formData.cliente_nombre, 'El nombre del propietario')
  const telLocked = nombreLocked || !nombreCheck.valid

  const telCheck = validatePhone(formData.cliente_tel, 'El WhatsApp del cliente')
  const inspeccionLocked = telLocked || !telCheck.valid

  const inspeccionValida = sinDefectos || defectos.length > 0
  const inspeccionCheck = inspeccionValida
    ? { valid: true, error: '' }
    : { valid: false, error: 'Marca en la silueta los defectos previos o confirma que ingresó sin daños.' }

  const fotoLocked = inspeccionLocked || !inspeccionCheck.valid

  const fotoBaseCheck = validateImageFile(evidenciaFile, true, 'La fotografía de ingreso')
  const fotoCheck = fileError ? { valid: false, error: fileError } : fotoBaseCheck

  const canSubmit =
    tallerCheck.valid &&
    placaCheck.valid &&
    nombreCheck.valid &&
    telCheck.valid &&
    inspeccionCheck.valid &&
    fotoCheck.valid &&
    !loading

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setTouched(prev => ({ ...prev, evidencia: true }))
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0]
      const check = validateImageFile(file, true, 'La fotografía de ingreso')
      if (!check.valid) {
        setFileError(check.error)
        setEvidenciaFile(null)
        setEvidenciaPreview(null)
        return
      }
      setFileError('')
      try {
        const compressed = await imageCompression(file, {
          maxSizeMB: 0.5,
          maxWidthOrHeight: 1280,
          useWebWorker: true
        })
        setEvidenciaFile(compressed)
        setEvidenciaPreview(URL.createObjectURL(compressed))
      } catch (error) {
        console.error('Error al comprimir:', error)
        setFileError('No se pudo procesar la imagen seleccionada.')
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({
      taller_id: true,
      placa: true,
      cliente_nombre: true,
      cliente_tel: true,
      inspeccion: true,
      evidencia: true
    })

    if (!canSubmit || !evidenciaFile) {
      Swal.fire('Atención', 'Completa todos los pasos de recepción e inspección antes de continuar.', 'warning')
      return
    }

    setLoading(true)
    try {
      const { data: orden, error: ordenErr } = await supabase.from('ordenes_trabajo').insert({
        taller_id: formData.taller_id,
        placa: formData.placa.trim().toUpperCase(),
        cliente_nombre: formData.cliente_nombre.trim(),
        cliente_tel: formData.cliente_tel.trim(),
        tipo_vehiculo: tipoVehiculo,
        sin_defectos_ingreso: sinDefectos,
        inspeccion_ingreso: sinDefectos ? [] : defectos,
        estado: 'revision',
        mano_obra_costo: 0,
        total_calculado: 0
      }).select().single()

      if (ordenErr) throw ordenErr

      const ext = evidenciaFile.name.split('.').pop() || 'jpg'
      const fileName = `${orden.id}-ingreso-${Date.now()}.${ext}`
      
      const { error: uploadErr } = await supabase.storage
        .from('evidencias_autos')
        .upload(fileName, evidenciaFile, { contentType: evidenciaFile.type })
        
      if (uploadErr) throw uploadErr
      const { data: { publicUrl } } = supabase.storage.from('evidencias_autos').getPublicUrl(fileName)

      await supabase.from('evidencias').insert({
        orden_id: orden.id,
        url_foto: publicUrl,
        tipo: 'ingreso'
      })

      Swal.fire('Vehículo Recibido', 'Se registró el acta de inspección visual y la orden pasó a EN REVISIÓN.', 'success').then(() => {
        router.push(`/admin/ordenes/${orden.id}`)
      })

    } catch (err: any) {
      Swal.fire('Error', err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full">
      <div className="mb-6 sm:mb-8">
        <Link href={rol === 'mecanico' ? '/admin/ordenes' : '/admin'} className="text-sm font-bold text-on-surface-variant flex items-center gap-1 hover:text-primary mb-4 transition-colors">
          <span className="material-symbols-outlined text-sm">arrow_back</span> Cancelar Recepción
        </Link>
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface mb-1 flex items-center gap-2.5 sm:gap-3">
          <span className="material-symbols-outlined text-2xl sm:text-4xl text-primary">add_circle</span> Recepción de Vehículo
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant font-medium">
          Recepción transparente con acta visual de daños preexistentes y fotografía certificada.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="bg-surface-container-lowest p-4 sm:p-8 rounded-xl border border-outline-variant/10 shadow-sm space-y-6">
        {rol === 'admin' && (
          <div className="bg-primary/5 p-4 rounded-lg border border-primary/20 mb-6">
            <label className="block text-xs font-bold uppercase tracking-widest text-primary mb-2">1. Seleccionar Franquicia / Sede Operativa *</label>
            <select 
              className={getFieldClass(
                'w-full bg-surface-container-low rounded-lg px-3 py-2.5 text-sm font-bold text-slate-700 outline-none transition-all',
                { touched: touched.taller_id, hasValue: formData.taller_id.length > 0, valid: tallerCheck.valid }
              )}
              value={formData.taller_id}
              onChange={e => {
                const nextId = e.target.value
                setFormData({ ...formData, taller_id: nextId })
                setTouched(prev => ({ ...prev, taller_id: true }))
                const found = talleres.find(x => x.id === nextId)
                if (found?.tipo === 'motos') setTipoVehiculo('moto')
                else if (found?.tipo === 'autos') setTipoVehiculo('auto')
              }}
            >
              <option value="">-- Selecciona una sede operativa --</option>
              {talleres.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
            <FieldFeedback
              touched={touched.taller_id}
              hasValue={formData.taller_id.length > 0}
              valid={tallerCheck.valid}
              error={tallerCheck.error}
              validText="Sede operativa seleccionada"
            />
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">Placa de Identificación *</label>
            <input 
              required 
              type="text" 
              maxLength={8}
              disabled={placaLocked}
              placeholder="Ej: 1234ABC o ABC-123"
              className={getFieldClass(
                'w-full px-4 py-3 text-lg sm:text-2xl font-mono uppercase bg-surface-container-low rounded-lg text-on-surface outline-none transition-all',
                { locked: placaLocked, touched: touched.placa, hasValue: formData.placa.length > 0, valid: placaCheck.valid }
              )}
              value={formData.placa}
              onChange={e => {
                setFormData({ ...formData, placa: sanitizePlaca(e.target.value) })
                setTouched(prev => ({ ...prev, placa: true }))
              }}
            />
            <FieldFeedback
              locked={placaLocked}
              lockedBy="Sede Operativa"
              touched={touched.placa}
              hasValue={formData.placa.length > 0}
              valid={placaCheck.valid}
              error={placaCheck.error}
              validText="Placa alfanumérica válida"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">Propietario (Solo Letras) *</label>
            <input 
              required 
              type="text" 
              disabled={nombreLocked}
              placeholder="Ej: Juan Pérez"
              className={getFieldClass(
                'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                { locked: nombreLocked, touched: touched.cliente_nombre, hasValue: formData.cliente_nombre.length > 0, valid: nombreCheck.valid }
              )}
              value={formData.cliente_nombre}
              onChange={e => {
                setFormData({ ...formData, cliente_nombre: sanitizePersonName(e.target.value) })
                setTouched(prev => ({ ...prev, cliente_nombre: true }))
              }}
            />
            <FieldFeedback
              locked={nombreLocked}
              lockedBy="Placa de Identificación"
              touched={touched.cliente_nombre}
              hasValue={formData.cliente_nombre.length > 0}
              valid={nombreCheck.valid}
              error={nombreCheck.error}
              validText="Nombre del propietario válido"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">WhatsApp del Cliente (Solo Números) *</label>
            <input 
              required 
              type="tel" 
              inputMode="tel"
              disabled={telLocked}
              placeholder="+59170000000"
              className={getFieldClass(
                'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-mono outline-none transition-all',
                { locked: telLocked, touched: touched.cliente_tel, hasValue: formData.cliente_tel.length > 0, valid: telCheck.valid }
              )}
              value={formData.cliente_tel}
              onChange={e => {
                setFormData({ ...formData, cliente_tel: sanitizePhone(e.target.value) })
                setTouched(prev => ({ ...prev, cliente_tel: true }))
              }}
            />
            <FieldFeedback
              locked={telLocked}
              lockedBy="Propietario"
              touched={touched.cliente_tel}
              hasValue={formData.cliente_tel.length > 0}
              valid={telCheck.valid}
              error={telCheck.error}
              validText="Número telefónico válido"
            />
          </div>
        </div>

        {/* Diagrama Visual de Inspección de Defectos Preexistentes */}
        <div className="border-t border-outline-variant/10 pt-6">
          <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-3">
            <span className="material-symbols-outlined text-primary">car_crash</span>
            Inspección Visual de Ingreso (Auto / Moto) *
          </label>
          <VehicleDamageInspector
            tipoVehiculo={tipoVehiculo}
            onChangeTipoVehiculo={t => {
              setTipoVehiculo(t)
              setTouched(prev => ({ ...prev, inspeccion: true }))
            }}
            sinDefectos={sinDefectos}
            onChangeSinDefectos={val => {
              setSinDefectos(val)
              setTouched(prev => ({ ...prev, inspeccion: true }))
            }}
            defectos={defectos}
            onChangeDefectos={items => {
              setDefectos(items)
              setTouched(prev => ({ ...prev, inspeccion: true }))
            }}
            locked={inspeccionLocked}
          />
          <FieldFeedback
            locked={inspeccionLocked}
            lockedBy="WhatsApp del Cliente"
            touched={touched.inspeccion}
            hasValue={inspeccionValida}
            valid={inspeccionCheck.valid}
            error={inspeccionCheck.error}
            validText={
              sinDefectos
                ? 'Confirmado: vehículo ingresó sin defectos visibles'
                : `Registrados ${defectos.length} detalle(s) preexistente(s)`
            }
          />
        </div>

        {/* Fotografía Estructural */}
        <div className="border-t border-outline-variant/10 pt-6">
          <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-4">
            <span className="material-symbols-outlined">linked_camera</span> Fotografía Estructural (Evidencia) *
          </label>
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className={`w-full md:w-1/2 relative group ${fotoLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
              <input 
                required
                type="file" 
                accept="image/*"
                capture="environment"
                disabled={fotoLocked}
                className={`absolute inset-0 w-full h-full opacity-0 z-10 ${fotoLocked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                onChange={handleFileChange}
              />
              <div className={`w-full aspect-video rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition-all ${fotoLocked ? 'border-slate-300 bg-slate-100' : evidenciaPreview ? 'border-emerald-500 bg-emerald-50/30' : 'border-outline-variant/30 bg-surface-container hover:bg-surface-container-high'}`}>
                {evidenciaPreview ? (
                  <img src={evidenciaPreview} className="w-full h-full object-cover rounded-lg" alt="Preview"/>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-4xl text-outline mb-2 group-hover:text-primary transition-colors">
                      {fotoLocked ? 'lock' : 'add_a_photo'}
                    </span>
                    <span className="text-xs font-bold text-outline group-hover:text-primary transition-colors text-center px-4">
                      {fotoLocked ? 'Completa la inspección visual primero' : 'Tocar para tomar o subir foto'}
                    </span>
                  </>
                )}
              </div>
              <FieldFeedback
                locked={fotoLocked}
                lockedBy="Inspección Visual de Ingreso"
                touched={touched.evidencia}
                hasValue={Boolean(evidenciaFile) || Boolean(fileError)}
                valid={fotoCheck.valid}
                error={fotoCheck.error}
                validText="Fotografía comprimida y validada"
              />
            </div>
            <div className="w-full md:w-1/2">
              <ul className="text-xs text-on-surface-variant space-y-2 mt-2">
                <li className="flex items-start gap-2"><span className="material-symbols-outlined text-sm text-green-600">check_circle</span> Tanto el esquema de defectos como esta foto serán visibles para el propietario en su portal de seguimiento.</li>
                <li className="flex items-start gap-2"><span className="material-symbols-outlined text-sm text-green-600">check_circle</span> Se comprimirá usando WebWorkers sin gastar megas de subida en móviles.</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="pt-6">
          <button 
            type="submit" 
            disabled={!canSubmit}
            className="w-full py-3.5 sm:py-4 rounded-xl bg-primary text-on-primary font-black tracking-tight text-base sm:text-lg hover:bg-on-primary-fixed active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 flex items-center justify-center gap-2 shadow-xl shadow-primary/20"
          >
            {loading ? <span className="material-symbols-outlined animate-spin">sync</span> : <span className="material-symbols-outlined">inventory_2</span>}
            {loading ? 'Subiendo evidencia cifrada...' : 'Aperturar Orden de Trabajo'}
          </button>
        </div>
      </form>
    </div>
  )
}
