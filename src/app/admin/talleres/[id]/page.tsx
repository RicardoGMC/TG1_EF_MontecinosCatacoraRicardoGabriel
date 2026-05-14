'use client'

import { useEffect, useState, use } from 'react'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import Swal from 'sweetalert2'

export default function DetalleTallerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [taller, setTaller] = useState<any>(null)
  const [personal, setPersonal] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const [nuevoRol, setNuevoRol] = useState('mecanico')
  const [nuevoEmail, setNuevoEmail] = useState('')
  const [nuevoPassword, setNuevoPassword] = useState('')

  useEffect(() => {
    fetchData()
  }, [id])

  const fetchData = async () => {
    // Buscar taller
    const { data: t } = await supabase.from('talleres').select('*').eq('id', id).single()
    if (t) setTaller(t)

    // Buscar personal
    const { data: p } = await supabase.from('perfiles').select('*').eq('taller_id', id)
    if (p) setPersonal(p)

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

  const handleChangePassword = async (pId: string) => {
    const { value: currentPassword } = await Swal.fire({
      title: 'Forzar Contraseña',
      input: 'text',
      inputLabel: 'Ingresa la nueva clave a asignar',
      inputPlaceholder: 'Debe tener al menos 6 caracteres...',
      showCancelButton: true,
      inputValidator: (value) => {
        if (!value || value.length < 6) return 'Debe tener al menos 6 caracteres'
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
        Swal.fire('Restablecida', 'La contaseña ha sido forzada de raíz en Supabase Auth.', 'success')
      } catch (err: any) {
        Swal.fire('Acceso Denegado', err.message, 'error')
      }
      setLoading(false)
    }
  }

  const handleCrearPersonal = async (e: React.FormEvent) => {
    e.preventDefault()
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
           email: nuevoEmail, 
           password: nuevoPassword, 
           rol: nuevoRol, 
           taller_id: id 
        })
      });

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Server error')
      }

      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Personal creado y enlazado.', showConfirmButton: false, timer: 2000 })
      setNuevoEmail('')
      setNuevoPassword('')
      fetchData() // Recargar lista

    } catch (err: any) {
      console.error(err)
      Swal.fire('Error Técnico', err.message || 'Fallo de red al contactar servidor.', 'error')
    }

    setLoading(false)
  }

  if (loading) return <div className="p-8"><span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span></div>
  if (!taller) return <div className="p-8 text-error font-bold">Taller no encontrado.</div>

  return (
    <div className="p-8 max-w-5xl mx-auto w-full">
      <Link href="/admin/talleres" className="text-sm font-bold text-on-surface-variant flex items-center gap-1 hover:text-primary mb-6 transition-colors">
        <span className="material-symbols-outlined text-sm">arrow_back</span> Regresar a Franquicias
      </Link>
      
      <div className="flex items-end justify-between bg-surface-container-lowest p-8 rounded-xl border border-outline-variant/10 shadow-sm mb-8">
        <div className="flex items-center gap-6">
          {taller.logo_url ? (
            <img src={taller.logo_url} className="w-24 h-24 rounded-xl object-cover border border-outline-variant/20 shadow-md" alt="Logo" />
          ) : (
            <div className="w-24 h-24 bg-surface-container rounded-xl flex items-center justify-center border border-outline-variant/20">
               <span className="material-symbols-outlined text-on-surface-variant text-4xl">precision_manufacturing</span>
            </div>
          )}
          <div>
            <span className="inline-block px-3 py-1 mb-2 rounded-full bg-secondary-container text-on-secondary-container text-[10px] font-black uppercase tracking-widest border border-secondary/10">
              {taller.tipo} {taller.rescate_24h && '• 24/7 SOS'}
            </span>
            <h1 className="text-4xl font-black tracking-tighter text-on-surface mb-1">{taller.nombre}</h1>
            <p className="text-sm font-mono text-outline font-bold">ID: {taller.id}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Lista de Personal */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-2xl font-black text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined">group</span> Nómina Operativa
          </h2>
          {personal.length === 0 ? (
            <p className="text-sm text-on-surface-variant bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/10">
              No hay jefes ni mecánicos asignados a esta sucursal aún.
            </p>
          ) : (
            <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/10 shadow-sm overflow-hidden">
               <table className="w-full text-left">
                  <thead className="bg-surface-container-high border-b border-outline-variant/10">
                    <tr>
                      <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">ID/Usuario</th>
                      <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Cargo Oficial</th>
                      <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-on-surface-variant text-right">Controles</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/10">
                    {personal.map((p) => (
                      <tr key={p.id} className={`${p.is_active === false ? 'opacity-50 grayscale bg-error-container/10' : 'hover:bg-surface-container-low'} transition-all`}>
                        <td className="px-6 py-4 font-mono text-xs font-bold text-on-surface flex flex-col">
                           {p.id.split('-')[0]}***
                           {p.is_active === false && <span className="text-[9px] text-error font-black uppercase">Suspendido</span>}
                        </td>
                        <td className="px-6 py-4">
                           <select 
                             value={p.rol} 
                             onChange={(e) => handleUpdateRol(p.id, e.target.value)}
                             className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest outline-none cursor-pointer ${p.rol === 'jefe' ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container-highest text-on-surface-variant'}`}
                           >
                             <option value="mecanico">MECÁNICO</option>
                             <option value="jefe">JEFE</option>
                             <option value="admin">ADMIN</option>
                           </select>
                        </td>
                        <td className="px-6 py-4 text-right flex items-center justify-end gap-2">
                          <button 
                            onClick={() => handleChangePassword(p.id)}
                            className="bg-surface-container hover:bg-surface-container-high transition-colors text-on-surface p-1.5 rounded-md"
                            title="Resetear Contraseña"
                          >
                             <span className="material-symbols-outlined text-sm">key</span>
                          </button>
                          <button 
                            onClick={() => handleToggleEstado(p.id, p.is_active ?? true)}
                            className={`${p.is_active === false ? 'text-green-600 hover:text-green-400' : 'text-error hover:text-error-container'} transition-colors ml-2`}
                            title={p.is_active === false ? 'Restaurar Cuenta' : 'Suspender Temporalmente'}
                          >
                             <span className="material-symbols-outlined text-sm">{p.is_active === false ? 'how_to_reg' : 'person_off'}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
               </table>
            </div>
          )}
        </div>

        {/* Panel para Dar de Alta Personal */}
        <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/10 shadow-sm h-fit">
           <h3 className="text-lg font-black text-on-surface mb-4 flex items-center gap-2">
             <span className="material-symbols-outlined text-tertiary-fixed-dim">person_add</span> Alta de Empleado
           </h3>
           <form onSubmit={handleCrearPersonal} className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">Correo Electrónico Corp.</label>
                <input required type="email" value={nuevoEmail} onChange={e=>setNuevoEmail(e.target.value)} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm" placeholder="mecanico01@tuempresa.com"/>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">Contraseña Temporal</label>
                <input required type="password" value={nuevoPassword} onChange={e=>setNuevoPassword(e.target.value)} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-on-surface-variant mb-2">Rango y Acceso</label>
                <select value={nuevoRol} onChange={e=>setNuevoRol(e.target.value)} className="w-full bg-surface-container-low border-outline-variant/20 rounded-lg text-sm font-bold text-slate-700">
                  <option value="mecanico">Mecánico de Planta (Solo opera)</option>
                  <option value="jefe">Jefe de Taller (Edita inventario)</option>
                </select>
              </div>
              <button type="submit" className="w-full bg-primary text-on-primary py-3 rounded-lg font-black tracking-tighter hover:bg-on-primary-fixed hover:scale-[1.02] transition-all">
                Añadir al Equipo
              </button>
           </form>
           <p className="text-[10px] text-on-surface-variant text-center mt-4">La seguridad RLS atará automáticamente su "taller_id" a este Taller.</p>
        </div>
      </div>
    </div>
  )
}
