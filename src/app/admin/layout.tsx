'use client'

import React from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { useRouter, usePathname } from 'next/navigation'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()

  const [rol, setRol] = React.useState('mecanico')
  const [hasTaller, setHasTaller] = React.useState(false)
  const [isActive, setIsActive] = React.useState<boolean | null>(null)
  const [subscriptionState, setSubscriptionState] = React.useState<{ status: 'ok' | 'warning' | 'expired', daysLeft: number } | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    let channel: any = null

    const init = async () => {
      const uid = await fetchSession()
      if (uid) {
        channel = supabase
          .channel(`perfil_guard_${uid}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'perfiles', filter: `id=eq.${uid}` },
            () => {
              fetchSession()
            }
          )
          .subscribe()
      }
    }

    init()

    return () => {
      if (channel) supabase.removeChannel(channel)
    }
  }, [])

  const fetchSession = async (): Promise<string | null> => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      router.replace('/login')
      return null
    }

    const { data: perfil } = await supabase.from('perfiles').select('rol, is_active, taller_id').eq('id', user.id).single()
    if (perfil) {
      setRol(perfil.rol)
      setHasTaller(Boolean(perfil.taller_id))
      setIsActive(perfil.is_active ?? true)

      if (perfil.taller_id) {
        const { data: taller } = await supabase.from('talleres').select('fecha_vencimiento').eq('id', perfil.taller_id).single()
        if (taller) {
          const fecha = taller.fecha_vencimiento
          if (!fecha) {
            setSubscriptionState({ status: 'ok', daysLeft: 999 })
          } else {
            const limite = new Date(fecha + 'T23:59:59')
            const hoy = new Date()
            const dias = Math.ceil((limite.getTime() - hoy.getTime()) / (1000 * 3600 * 24))
            if (dias <= 0) {
              setSubscriptionState({ status: 'expired', daysLeft: 0 })
            } else if (dias <= 3) {
              setSubscriptionState({ status: 'warning', daysLeft: dias })
            } else {
              setSubscriptionState({ status: 'ok', daysLeft: dias })
            }
          }
        } else {
          setSubscriptionState({ status: 'expired', daysLeft: 0 })
        }
      } else if (perfil.rol === 'admin' || perfil.rol === 'soporte') {
        setSubscriptionState({ status: 'ok', daysLeft: 999 })
      } else {
        setSubscriptionState({ status: 'expired', daysLeft: 0 })
      }
    } else {
      setIsActive(false)
    }

    setLoading(false)
    return user.id
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const getLinkClass = (path: string) => {
    const active = path === '/admin' ? pathname === '/admin' : pathname?.startsWith(path)
    if (active) {
      return "bg-primary-container text-on-primary-container flex items-center px-3 py-2.5 rounded-md font-bold shadow-sm transition-all"
    }
    return "text-slate-500 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 flex items-center px-3 py-2.5 transition-transform hover:translate-x-1 rounded-md"
  }

  if (loading) return <div className="h-screen w-screen flex items-center justify-center bg-surface"><span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span></div>
  
  // LOCKDOWN: bloquea cualquier usuario desactivado, o usuarios de sede cuya sucursal esté inactiva/vencida (Admin y Soporte Global están exentos de sede)
  const isGlobalScope = rol === 'admin' || (rol === 'soporte' && !hasTaller)
  const isLocked = isActive === false || (!isGlobalScope && subscriptionState?.status === 'expired')

  if (isLocked) {
     return (
        <div className="h-screen w-screen bg-slate-900 flex items-center justify-center p-4">
           <div className="bg-white rounded-2xl max-w-lg p-10 text-center shadow-2xl space-y-6">
              <div className="w-24 h-24 bg-red-100 mx-auto rounded-full flex items-center justify-center">
                 <span className="material-symbols-outlined text-red-600 text-5xl">lock</span>
              </div>
              <h1 className="text-3xl font-black text-slate-800">Acceso Restringido</h1>
              {isActive === false ? (
                 <p className="text-slate-600 font-medium">Tu cuenta ha sido desactivada temporalmente por el administrador del sistema.</p>
              ) : (
                 <p className="text-slate-600 font-medium">La licencia comercial de este taller ha expirado y requiere renovación para continuar operando en la plataforma SaaS.</p>
              )}
              <button onClick={handleLogout} className="mt-8 px-8 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg w-full">Cerrar Sesión</button>
           </div>
        </div>
     )
  }

  return (
    <div className="text-on-surface bg-surface min-h-screen font-body antialiased flex flex-col">
      {/* Alerta de Vencimiento de Suscripción */}
      {subscriptionState?.status === 'warning' && rol !== 'admin' && (
        <div className="bg-yellow-500 text-yellow-950 px-4 py-2 text-center text-sm font-bold flex items-center justify-center gap-2 z-50 shadow-md">
           <span className="material-symbols-outlined text-xl">warning</span>
           Atención: La licencia de tu taller caducará en {subscriptionState.daysLeft} día(s). Por favor regularizar facturación para evitar corte de servicio.
        </div>
      )}

      <div className="flex flex-1">
      {/* SideNavBar */}
      <aside className="h-screen w-64 fixed left-0 top-0 bg-slate-100 dark:bg-slate-950 flex flex-col p-4 space-y-2 z-40 transition-all duration-300 ease-in-out border-r border-slate-200 dark:border-slate-800">
        <div className="flex items-center space-x-3 mb-8 px-2">
          <div className="w-10 h-10 bg-primary-container rounded flex items-center justify-center">
            <span className="material-symbols-outlined text-on-primary-container" style={{ fontVariationSettings: "'FILL' 1" }}>precision_manufacturing</span>
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50 leading-none">Main Garage</h2>
            <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">Foreman View</p>
          </div>
        </div>
        
        <nav className="flex-1 space-y-1 overflow-y-auto pr-1">
          <Link href="/admin" className={getLinkClass('/admin')}>
            <span className="material-symbols-outlined mr-3">dashboard</span>
            <span className="text-sm font-semibold">Dashboard Central</span>
          </Link>
          
          {rol === 'admin' && (
            <>
              <Link href="/admin/talleres" className={getLinkClass('/admin/talleres')}>
                <span className="material-symbols-outlined mr-3">store</span>
                <span className="text-sm font-semibold">Franquicias</span>
              </Link>
              <Link href="/admin/usuarios" className={getLinkClass('/admin/usuarios')}>
                <span className="material-symbols-outlined mr-3">manage_accounts</span>
                <span className="text-sm font-semibold">Usuarios y Accesos</span>
              </Link>
              <Link href="/admin/logs" className={getLinkClass('/admin/logs')}>
                <span className="material-symbols-outlined mr-3">security</span>
                <span className="text-sm font-semibold">Auditoría Global</span>
              </Link>
              <Link href="/admin/historico" className={getLinkClass('/admin/historico')}>
                <span className="material-symbols-outlined mr-3">history</span>
                <span className="text-sm font-semibold">Historial de Vehículos</span>
              </Link>
            </>
          )}

          {rol === 'jefe' && (
            <>
              <Link href="/admin/usuarios" className={getLinkClass('/admin/usuarios')}>
                <span className="material-symbols-outlined mr-3">manage_accounts</span>
                <span className="text-sm font-semibold">Personal (Mecánicos)</span>
              </Link>
              <Link href="/admin/historico" className={getLinkClass('/admin/historico')}>
                <span className="material-symbols-outlined mr-3">history</span>
                <span className="text-sm font-semibold">Historial de mi Taller</span>
              </Link>
              <Link href="/admin/logs" className={getLinkClass('/admin/logs')}>
                <span className="material-symbols-outlined mr-3">security</span>
                <span className="text-sm font-semibold">Auditoría de Taller</span>
              </Link>
            </>
          )}

          <Link href="/admin/ordenes" className={getLinkClass('/admin/ordenes')}>
            <span className="material-symbols-outlined mr-3">handyman</span>
            <span className="text-sm font-semibold">Operaciones (Kanban)</span>
          </Link>

          {(rol === 'admin' || rol === 'jefe') && (
            <>
              <Link href="/admin/tarifario" className={getLinkClass('/admin/tarifario')}>
                <span className="material-symbols-outlined mr-3">fact_check</span>
                <span className="text-sm font-semibold">Tarifario Servicios</span>
              </Link>
              <Link href="/admin/inventario" className={getLinkClass('/admin/inventario')}>
                <span className="material-symbols-outlined mr-3">inventory_2</span>
                <span className="text-sm font-semibold">Bóveda & Inventario</span>
              </Link>
              <Link href="/admin/ventas" className={getLinkClass('/admin/ventas')}>
                <span className="material-symbols-outlined mr-3">point_of_sale</span>
                <span className="text-sm font-semibold">Caja (POS)</span>
              </Link>
            </>
          )}

          {(rol === 'admin' || rol === 'jefe') && (
             <Link href="/admin/gastos" className={getLinkClass('/admin/gastos')}>
              <span className="material-symbols-outlined mr-3">payments</span>
              <span className="text-sm font-semibold">Egresos Operativos</span>
            </Link>
          )}

          {(rol === 'admin' || rol === 'jefe') && (
             <Link href="/admin/reportes" className={getLinkClass('/admin/reportes')}>
              <span className="material-symbols-outlined mr-3">summarize</span>
              <span className="text-sm font-semibold">Reportes Mensuales</span>
            </Link>
          )}
        </nav>
        
        <div className="mt-auto pt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
          <Link href="/admin/ordenes/nuevo" className="w-full flex justify-center bg-primary-container hover:bg-primary text-on-primary-container hover:text-on-primary transition-colors py-3 rounded-md font-bold text-xs uppercase tracking-widest mb-4 active:scale-95 duration-200">
            Check-In Vehículo
          </Link>
          
          <button onClick={handleLogout} className="w-full text-left text-slate-500 hover:bg-slate-200/50 flex items-center px-3 py-2 transition-transform hover:translate-x-1 rounded-md">
            <span className="material-symbols-outlined mr-3">logout</span>
            <span className="text-sm font-semibold">Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="ml-64 flex-1 flex flex-col min-h-screen bg-surface">
        {/* TopAppBar */}
        <header className={`fixed right-0 left-64 z-30 glass-header flex items-center justify-between px-8 py-4 border-b border-outline-variant/10 shadow-xl shadow-slate-900/5 ${subscriptionState?.status === 'warning' && rol !== 'admin' ? 'top-9' : 'top-0'}`}>
          <div className="flex items-center flex-1">
            <div className="relative w-96">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">search</span>
              <input 
                type="text" 
                placeholder="Search vehicle, VIN, or client..." 
                className="w-full bg-surface-container-low border-none rounded-lg pl-10 pr-4 py-2 text-sm focus:ring-2 focus:ring-on-primary-container transition-all"
              />
            </div>
          </div>
          <div className="flex items-center space-x-6">
            <div className="flex space-x-4">
              <span className="material-symbols-outlined text-on-surface-variant hover:text-on-primary-container cursor-pointer transition-colors">notifications</span>
              <span className="material-symbols-outlined text-on-surface-variant hover:text-on-primary-container cursor-pointer transition-colors">chat</span>
            </div>
            <div className="flex items-center space-x-3 pl-6 border-l border-outline-variant/30">
              <div className="text-right">
                <p className="text-sm font-bold text-on-surface leading-none">WorkshopPro</p>
                <p className="text-[10px] text-on-surface-variant uppercase font-medium">
                  Permisos: {rol === 'admin' ? 'Super Administrador' : rol}
                </p>
              </div>
              <img 
                alt="User profile" 
                className="w-9 h-9 rounded-full object-cover ring-2 ring-surface-container-high" 
                src="https://lh3.googleusercontent.com/aida-public/AB6AXuDONRBLRK0Wd4zY3tZpuE3WtZG3JURYByFPia5YZS86K3ceC1qgoj7SDm9pJGGfaGD_lsixjYn94JJFaItPGPcg5cP_AWWjF0YsRVvlFwhzBHx2lKweYjEJk6X7AN92yS0U_ZXdOsgoQMV8vlixZcI070IcwU4Ewc2k80ZlSCHqKgZgeBiMP_9qrv4LbL6E2cimKeAa6cbBaULXdr7L8Q7QBZWNMeJUBL0iultlvJpPwDifnOwNZ2pxaYC3edSKBtYZ2MHd_6k80wc"
              />
            </div>
          </div>
        </header>

        {/* Dynamic Inner Page */}
        <div className={`flex-1 ${subscriptionState?.status === 'warning' && rol !== 'admin' ? 'pt-32' : 'pt-24'}`}>
          {children}
        </div>

        {/* Footer */}
        <footer className="w-full py-12 px-8 bg-slate-900 dark:bg-black mt-20 border-t border-slate-800">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-7xl mx-auto">
            <div className="space-y-4">
              <p className="text-lg font-black text-white">WorkshopPro</p>
              <p className="text-xs uppercase tracking-widest text-slate-500 leading-loose">
                Advanced industrial diagnostics and mechanical facility management software. Engineered for precision.
              </p>
            </div>
            <div className="flex flex-col space-y-3">
              <p className="text-[10px] font-black text-orange-500 uppercase tracking-[0.2em] mb-2">Navigation</p>
              <a href="#" className="text-xs uppercase tracking-widest text-slate-500 hover:text-slate-300 transition-opacity">Privacy Policy</a>
              <a href="#" className="text-xs uppercase tracking-widest text-slate-500 hover:text-slate-300 transition-opacity">Terms of Service</a>
              <a href="#" className="text-xs uppercase tracking-widest text-slate-500 hover:text-slate-300 transition-opacity">Contact Support</a>
            </div>
            <div className="flex flex-col justify-between items-end">
              <div className="flex space-x-4">
                <span className="material-symbols-outlined text-white opacity-80 hover:opacity-100 cursor-pointer">factory</span>
                <span className="material-symbols-outlined text-white opacity-80 hover:opacity-100 cursor-pointer">construction</span>
              </div>
              <p className="text-xs uppercase tracking-widest text-slate-500 mt-8">
                © 2026 WorkshopPro Industrial. All rights reserved.
              </p>
            </div>
          </div>
        </footer>
      </main>

      {/* FAB Suppression bypass */}
      <div className="fixed bottom-8 right-8 z-50">
        <button className="w-14 h-14 bg-on-primary-container text-white rounded-full shadow-2xl flex items-center justify-center active:scale-95 duration-200 group hover:bg-primary transition-colors">
          <span className="material-symbols-outlined text-3xl group-hover:rotate-90 transition-transform">add</span>
        </button>
      </div>
      </div>
    </div>
  )
}
