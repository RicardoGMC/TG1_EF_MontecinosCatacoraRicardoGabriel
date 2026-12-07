'use client'

import { useEffect, useState, use } from 'react'
import { supabase } from '@/lib/supabase'
import {
  sanitizeEmail,
  sanitizePersonName,
  validateEmail,
  validatePassword,
  validatePersonName,
  validateSelect
} from '@/lib/validation'
import { FieldFeedback, getFieldClass } from '@/components/FieldFeedback'
import Link from 'next/link'
import Swal from 'sweetalert2'

export default function DetalleTallerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [taller, setTaller] = useState<any>(null)
  const [personal, setPersonal] = useState<any[]>([])
  const [callerRol, setCallerRol] = useState('')
  const [loading, setLoading] = useState(true)

  const [nuevoNombre, setNuevoNombre] = useState('')
  const [nuevoEmail, setNuevoEmail] = useState('')
  const [nuevoPassword, setNuevoPassword] = useState('')
  const [nuevoRol, setNuevoRol] = useState('')
  const [touched, setTouched] = useState({
    nombre: false,
    email: false,
    password: false,
    rol: false
  })

  // Cadena secuencial en tiempo real para Alta de Empleado
  const nombreCheck = validatePersonName(nuevoNombre, 'El nombre completo')
  const emailLocked = !nombreCheck.valid
  const emailCheck = validateEmail(nuevoEmail)
  const passLocked = emailLocked || !emailCheck.valid
  const passCheck = validatePassword(nuevoPassword, 6)
  const rolLocked = passLocked || !passCheck.valid
  const effectiveRol = callerRol === 'jefe' ? 'mecanico' : nuevoRol
  const rolCheck = validateSelect(effectiveRol, 'un rango de acceso')

  const canCreateStaff =
    nombreCheck.valid &&
    emailCheck.valid &&
    passCheck.valid &&
    rolCheck.valid &&
    !loading

  useEffect(() => {
    fetchData()
  }, [id])

  const fetchData = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data: me } = await supabase.from('perfiles').select('rol').eq('id', user.id).single()
      if (me) {
        setCallerRol(me.rol)
        if (me.rol === 'jefe') setNuevoRol('mecanico')
      }
    }

    const { data: t } = await supabase.from('talleres').select('*').eq('id', id).single()
    if (t) setTaller(t)

    // Obtener nómina con nombre_completo y correo electrónico real desde el directorio seguro
    const { data: dirData, error: dirErr } = await supabase.rpc('get_admin_users_directory')
    if (!dirErr && dirData) {
      const filtrados = (dirData as any[])
        .filter(u => u.taller_id === id)
        .map(u => ({
          id: u.id,
          nombre_completo: u.nombre_completo,
          email: u.email,
          rol: u.rol,
          is_active: u.usuario_activo
        }))
      setPersonal(filtrados)
    } else {
      const { data: p } = await supabase.from('perfiles').select('*').eq('taller_id', id)
      if (p) setPersonal(p)
    }

    setLoading(false)
  }

  const handleToggleEstado = async (pId: string, currentStatus: boolean) => {
    await supabase.from('perfiles').update({ is_active: !currentStatus }).eq('id', pId)
    fetchData()
  }

  const handleUpdateRol = async (pId: string, newRol: string) => {
    await supabase.from('perfiles').update({ rol: newRol }).eq('id', pId)
    fetchData()
  }

  const handleEditNombre = async (emp: any) => {
    const { value: nuevoNom } = await Swal.fire({
      title: 'Nombre del Empleado',
      input: 'text',
      inputValue: emp.nombre_completo || '',
      inputLabel: `Correo: ${emp.email || 'Sin correo'}`,
      inputPlaceholder: 'Ej: Juan Pérez',
      showCancelButton: true,
      confirmButtonText: 'Guardar Nombre',
      cancelButtonText: 'Cancelar',
      inputValidator: (value) => {
        const check = validatePersonName(sanitizePersonName(value || ''), 'El nombre')
        if (!check.valid) return check.error
      }
    })

    if (nuevoNom) {
      const cleanName = sanitizePersonName(nuevoNom).trim()
      const { error } = await supabase
        .from('perfiles')
        .update({ nombre_completo: cleanName })
        .eq('id', emp.id)

      if (error) {
        Swal.fire('Error', error.message, 'error')
      } else {
        fetchData()
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: 'Nombre actualizado.',
          showConfirmButton: false,
          timer: 1800
        })
      }
    }
  }

  const handleChangePassword = async (pId: string) => {
    const { value: currentPassword } = await Swal.fire({
      title: 'Forzar Contraseña',
      input: 'password',
      inputLabel: 'Ingresa la nueva clave a asignar',
      inputPlaceholder: 'Debe tener al menos 6 caracteres...',
      showCancelButton: true,
      inputValidator: (value) => {
        const check = validatePassword(value || '', 6)
        if (!check.valid) return check.error
      }
    })

    if (currentPassword) {
      setLoading(true)
      const { data: sessionData } = await supabase.auth.getSession()
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/update-staff`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${sessionData?.session?.access_token}`
          },
          body: JSON.stringify({
            target_user_id: pId,
            new_password: currentPassword,
            taller_id: id
          })
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Falló la conexión backend')
        Swal.fire('Restablecida', 'La contraseña ha sido forzada de raíz en Supabase Auth.', 'success')
      } catch (err: any) {
        Swal.fire('Acceso Denegado', err.message, 'error')
      }
      setLoading(false)
    }
  }

  const handleCrearPersonal = async (e: React.FormEvent) => {
    e.preventDefault()
    setTouched({ nombre: true, email: true, password: true, rol: true })
    if (!canCreateStaff) return
    setLoading(true)
    
    const { data: sessionData } = await supabase.auth.getSession()
    
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/create-staff`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sessionData?.session?.access_token}`
        },
        body: JSON.stringify({
          nombre_completo: nuevoNombre.trim(),
          email: nuevoEmail.trim(),
          password: nuevoPassword,
          rol: effectiveRol,
          taller_id: id
        })
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Server error')
      }

      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Personal creado y enlazado.', showConfirmButton: false, timer: 2000 })
      setNuevoNombre('')
      setNuevoEmail('')
      setNuevoPassword('')
      setNuevoRol(callerRol === 'jefe' ? 'mecanico' : '')
      setTouched({ nombre: false, email: false, password: false, rol: false })
      fetchData()

    } catch (err: any) {
      console.error(err)
      Swal.fire('Error Técnico', err.message || 'Fallo de red al contactar servidor.', 'error')
    }

    setLoading(false)
  }

  if (loading) return <div className="p-8"><span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span></div>
  if (!taller) return <div className="p-8 text-error font-bold">Taller no encontrado.</div>

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full">
      <Link href="/admin/talleres" className="text-sm font-bold text-on-surface-variant flex items-center gap-1 hover:text-primary mb-6 transition-colors">
        <span className="material-symbols-outlined text-sm">arrow_back</span> Regresar a Franquicias
      </Link>
      
      <div className="flex flex-col sm:flex-row sm:items-end justify-between bg-surface-container-lowest p-4 sm:p-8 rounded-xl border border-outline-variant/10 shadow-sm mb-6 sm:mb-8 gap-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6 min-w-0">
          {taller.logo_url ? (
            <img src={taller.logo_url} className="w-16 h-16 sm:w-24 sm:h-24 rounded-xl object-cover border border-outline-variant/20 shadow-md shrink-0" alt="Logo" />
          ) : (
            <div className="w-16 h-16 sm:w-24 sm:h-24 bg-surface-container rounded-xl flex items-center justify-center border border-outline-variant/20 shrink-0">
               <span className="material-symbols-outlined text-on-surface-variant text-3xl sm:text-4xl">precision_manufacturing</span>
            </div>
          )}
          <div className="min-w-0">
            <span className="inline-block px-3 py-1 mb-2 rounded-full bg-secondary-container text-on-secondary-container text-[10px] font-black uppercase tracking-widest border border-secondary/10">
              {taller.tipo} {taller.rescate_24h && '• 24/7 SOS'}
            </span>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tighter text-on-surface mb-1">{taller.nombre}</h1>
            <p className="text-xs sm:text-sm font-mono text-outline font-bold break-all">ID: {taller.id}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        {/* Lista de Personal */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-xl sm:text-2xl font-black text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined">group</span> Nómina Operativa
          </h2>
          {personal.length === 0 ? (
            <p className="text-sm text-on-surface-variant bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/10">
              No hay jefes ni mecánicos asignados a esta sucursal aún.
            </p>
          ) : (
            <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/10 shadow-sm overflow-hidden overflow-x-auto">
               <table className="w-full text-left">
                  <thead className="bg-surface-container-high border-b border-outline-variant/10">
                    <tr>
                      <th className="px-4 sm:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Empleado / Correo Electrónico</th>
                      <th className="px-4 sm:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Cargo Oficial</th>
                      <th className="px-4 sm:px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">Controles</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/10">
                    {personal.map((p) => (
                      <tr key={p.id} className={`${p.is_active === false ? 'opacity-50 grayscale bg-error-container/10' : 'hover:bg-surface-container-low'} transition-all`}>
                        <td className="px-4 sm:px-6 py-4">
                           <div className="flex items-center gap-2">
                             <span className={`text-sm font-bold ${p.nombre_completo ? 'text-on-surface' : 'text-outline italic'}`}>
                               {p.nombre_completo || 'Sin nombre asignado'}
                             </span>
                             <button
                               type="button"
                               onClick={() => handleEditNombre(p)}
                               title="Editar nombre del empleado"
                               className="text-outline hover:text-primary transition-colors"
                             >
                               <span className="material-symbols-outlined text-[15px]">edit</span>
                             </button>
                             {p.is_active === false && (
                               <span className="px-2 py-0.5 rounded-full bg-error-container text-[9px] text-error font-black uppercase">
                                 Suspendido
                               </span>
                             )}
                           </div>
                           <p className="text-xs font-medium text-on-surface-variant flex items-center gap-1 mt-0.5">
                             <span className="material-symbols-outlined text-[13px]">mail</span>
                             {p.email || 'Sin correo'}
                           </p>
                        </td>
                        <td className="px-4 sm:px-6 py-4 whitespace-nowrap">
                           <select 
                             disabled={callerRol === 'jefe'}
                             value={p.rol} 
                             onChange={(e) => handleUpdateRol(p.id, e.target.value)}
                             className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest outline-none cursor-pointer disabled:cursor-not-allowed ${p.rol === 'jefe' ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container-highest text-on-surface-variant'}`}
                           >
                             <option value="mecanico">MECÁNICO</option>
                             <option value="jefe">JEFE</option>
                             <option value="admin">ADMIN</option>
                           </select>
                        </td>
                        <td className="px-4 sm:px-6 py-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button 
                              onClick={() => handleChangePassword(p.id)}
                              className="bg-surface-container hover:bg-surface-container-high transition-colors text-on-surface p-1.5 rounded-md"
                              title="Resetear Contraseña"
                            >
                               <span className="material-symbols-outlined text-sm">key</span>
                            </button>
                            <button 
                              onClick={() => handleToggleEstado(p.id, p.is_active ?? true)}
                              className={`${p.is_active === false ? 'text-green-600 hover:text-green-400' : 'text-error hover:text-error-container'} transition-colors ml-1`}
                              title={p.is_active === false ? 'Restaurar Cuenta' : 'Suspender Temporalmente'}
                            >
                               <span className="material-symbols-outlined text-sm">{p.is_active === false ? 'how_to_reg' : 'person_off'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
               </table>
            </div>
          )}
        </div>

        {/* Panel para Dar de Alta Personal */}
        <div className="bg-surface-container-lowest p-4 sm:p-6 rounded-xl border border-outline-variant/10 shadow-sm h-fit">
           <h3 className="text-lg font-black text-on-surface mb-4 flex items-center gap-2">
             <span className="material-symbols-outlined text-tertiary-fixed-dim">person_add</span> Alta de Empleado
           </h3>
           <form onSubmit={handleCrearPersonal} noValidate className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">1. Nombre Completo *</label>
                <input
                  required
                  type="text"
                  value={nuevoNombre}
                  onChange={e => {
                    setNuevoNombre(sanitizePersonName(e.target.value))
                    setTouched(prev => ({ ...prev, nombre: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                    { touched: touched.nombre, hasValue: nuevoNombre.length > 0, valid: nombreCheck.valid }
                  )}
                  placeholder="Ej: Carlos Méndez"
                />
                <FieldFeedback
                  touched={touched.nombre}
                  hasValue={nuevoNombre.length > 0}
                  valid={nombreCheck.valid}
                  error={nombreCheck.error}
                  validText="Nombre válido"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">2. Correo Electrónico Corp. *</label>
                <input
                  required
                  type="email"
                  disabled={emailLocked}
                  value={nuevoEmail}
                  onChange={e => {
                    setNuevoEmail(sanitizeEmail(e.target.value))
                    setTouched(prev => ({ ...prev, email: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                    { locked: emailLocked, touched: touched.email, hasValue: nuevoEmail.length > 0, valid: emailCheck.valid }
                  )}
                  placeholder="mecanico01@tuempresa.com"
                />
                <FieldFeedback
                  locked={emailLocked}
                  lockedBy="Nombre Completo"
                  touched={touched.email}
                  hasValue={nuevoEmail.length > 0}
                  valid={emailCheck.valid}
                  error={emailCheck.error}
                  validText="Correo válido"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">3. Contraseña Temporal *</label>
                <input
                  required
                  type="password"
                  disabled={passLocked}
                  placeholder="Mínimo 6 caracteres"
                  value={nuevoPassword}
                  onChange={e => {
                    setNuevoPassword(e.target.value)
                    setTouched(prev => ({ ...prev, password: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none transition-all',
                    { locked: passLocked, touched: touched.password, hasValue: nuevoPassword.length > 0, valid: passCheck.valid }
                  )}
                />
                <FieldFeedback
                  locked={passLocked}
                  lockedBy="Correo Electrónico Corp."
                  touched={touched.password}
                  hasValue={nuevoPassword.length > 0}
                  valid={passCheck.valid}
                  error={passCheck.error}
                  validText="Contraseña segura"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">4. Rango y Acceso *</label>
                <select
                  disabled={rolLocked || callerRol === 'jefe'}
                  value={effectiveRol}
                  onChange={e => {
                    setNuevoRol(e.target.value)
                    setTouched(prev => ({ ...prev, rol: true }))
                  }}
                  className={getFieldClass(
                    'w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm font-bold text-slate-700 outline-none transition-all',
                    { locked: rolLocked || callerRol === 'jefe', touched: touched.rol, hasValue: effectiveRol.length > 0, valid: rolCheck.valid }
                  )}
                >
                  <option value="">-- Seleccionar cargo --</option>
                  <option value="mecanico">Mecánico de Planta (Solo opera)</option>
                  {callerRol !== 'jefe' && (
                    <option value="jefe">Jefe de Taller (Edita inventario)</option>
                  )}
                </select>
                <FieldFeedback
                  locked={rolLocked}
                  lockedBy="Contraseña Temporal"
                  touched={touched.rol}
                  hasValue={effectiveRol.length > 0}
                  valid={rolCheck.valid}
                  error={rolCheck.error}
                  validText="Cargo asignado"
                />
              </div>
              <button
                type="submit"
                disabled={!canCreateStaff}
                className="w-full bg-primary text-on-primary py-3 rounded-lg font-black tracking-tighter hover:bg-on-primary-fixed hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              >
                Añadir al Equipo
              </button>
           </form>
           <p className="text-[10px] text-on-surface-variant text-center mt-4">La seguridad RLS atará automáticamente su &quot;taller_id&quot; a este Taller.</p>
        </div>
      </div>
    </div>
  )
}
