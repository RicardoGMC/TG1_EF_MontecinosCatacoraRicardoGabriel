'use client'

import React from 'react'
import Link from 'next/link'
import Swal from 'sweetalert2'
import { supabase } from '@/lib/supabase'
import { sanitizePersonName, validatePersonName } from '@/lib/validation'
import { useRouter, usePathname } from 'next/navigation'

interface NotificacionItem {
  id: string
  tipo: 'stock' | 'listo' | 'revision' | 'licencia'
  titulo: string
  detalle: string
  href: string
}

interface BusquedaOrdenRapida {
  id: string
  placa: string
  cliente_nombre: string
  estado: string
}

type ModalFooterTipo = 'privacidad' | 'terminos' | 'contacto' | null

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()

  const [rol, setRol] = React.useState('mecanico')
  const [userDisplayName, setUserDisplayName] = React.useState('Operador')
  const [hasTaller, setHasTaller] = React.useState(false)
  const [isActive, setIsActive] = React.useState<boolean | null>(null)
  const [subscriptionState, setSubscriptionState] = React.useState<{
    status: 'ok' | 'warning' | 'expired'
    daysLeft: number
  } | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [fabOpen, setFabOpen] = React.useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)

  // Centro de Notificaciones (Campanita superior)
  const [notifOpen, setNotifOpen] = React.useState(false)
  const [notificaciones, setNotificaciones] = React.useState<NotificacionItem[]>([])
  const [vistasIds, setVistasIds] = React.useState<string[]>([])

  // Buscador rápido superior de vehículos
  const [quickQuery, setQuickQuery] = React.useState('')
  const [quickResults, setQuickResults] = React.useState<BusquedaOrdenRapida[]>([])
  const [quickOpen, setQuickOpen] = React.useState(false)

  // Modales informativos de los botones inferiores (Footer)
  const [footerModal, setFooterModal] = React.useState<ModalFooterTipo>(null)

  React.useEffect(() => {
    setFabOpen(false)
    setNotifOpen(false)
    setQuickOpen(false)
    setMobileMenuOpen(false)
  }, [pathname])

  // El rol Mecánico no tiene acceso al Panel Financiero (/admin): redirigir directo a Operaciones
  React.useEffect(() => {
    if (!loading && rol === 'mecanico' && pathname === '/admin') {
      router.replace('/admin/ordenes')
    }
  }, [loading, rol, pathname, router])

  React.useEffect(() => {
    let channelPerfil: any = null
    let channelAlertas: any = null

    const init = async () => {
      const sess = await fetchSession()
      if (sess) {
        await cargarNotificaciones(sess.rol)

        channelPerfil = supabase
          .channel(`perfil_guard_${sess.uid}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'perfiles', filter: `id=eq.${sess.uid}` },
            async () => {
              const updated = await fetchSession()
              if (updated) cargarNotificaciones(updated.rol)
            }
          )
          .subscribe()

        channelAlertas = supabase
          .channel(`layout_alertas_${sess.uid}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'ordenes_trabajo' }, () => {
            cargarNotificaciones(sess.rol)
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'inventario' }, () => {
            cargarNotificaciones(sess.rol)
          })
          .subscribe()
      }
    }

    init()

    return () => {
      if (channelPerfil) supabase.removeChannel(channelPerfil)
      if (channelAlertas) supabase.removeChannel(channelAlertas)
    }
  }, [])

  const fetchSession = async (): Promise<{ uid: string; rol: string } | null> => {
    const {
      data: { user }
    } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      router.replace('/login')
      return null
    }

    const { data: perfil } = await supabase
      .from('perfiles')
      .select('rol, is_active, taller_id, nombre_completo')
      .eq('id', user.id)
      .single()

    let detectedRol = 'mecanico'

    if (perfil) {
      detectedRol = perfil.rol
      setRol(perfil.rol)
      setUserDisplayName(perfil.nombre_completo || user.email?.split('@')[0] || 'Usuario')
      setHasTaller(Boolean(perfil.taller_id))
      setIsActive(perfil.is_active ?? true)

      if (perfil.rol === 'soporte') {
        setIsActive(false)
        setSubscriptionState({ status: 'expired', daysLeft: 0 })
      } else if (perfil.taller_id) {
        const { data: taller } = await supabase
          .from('talleres')
          .select('fecha_vencimiento')
          .eq('id', perfil.taller_id)
          .single()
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
      } else if (perfil.rol === 'admin') {
        setSubscriptionState({ status: 'ok', daysLeft: 999 })
      } else {
        setSubscriptionState({ status: 'expired', daysLeft: 0 })
      }
    } else {
      setIsActive(false)
    }

    setLoading(false)
    return { uid: user.id, rol: detectedRol }
  }

  const cargarNotificaciones = async (rolActual?: string) => {
    const effectiveRol = rolActual || rol
    const includeInventory = effectiveRol === 'admin' || effectiveRol === 'jefe'

    const [{ data: ords }, invRes] = await Promise.all([
      supabase
        .from('ordenes_trabajo')
        .select('id, placa, cliente_nombre, estado, total_calculado')
        .is('deleted_at', null)
        .in('estado', ['listo', 'revision'])
        .order('created_at', { ascending: false })
        .limit(8),
      includeInventory
        ? supabase
            .from('inventario')
            .select('id, nombre_pieza, cantidad_stock')
            .lte('cantidad_stock', 5)
            .order('cantidad_stock', { ascending: true })
            .limit(6)
        : Promise.resolve({ data: null })
    ])

    const invs = invRes.data

    const items: NotificacionItem[] = []

    if (invs) {
      for (const it of invs) {
        const stk = Number(it.cantidad_stock || 0)
        items.push({
          id: `stk-${it.id}-${stk}`,
          tipo: 'stock',
          titulo: stk <= 0 ? `Agotado: ${it.nombre_pieza}` : `Stock bajo: ${it.nombre_pieza}`,
          detalle: stk <= 0 ? '0 unidades en bóveda — requiere reposición' : `Quedan solo ${stk} unidad(es) en bóveda`,
          href: '/admin/inventario'
        })
      }
    }

    if (ords) {
      for (const o of ords) {
        if (o.estado === 'listo') {
          items.push({
            id: `listo-${o.id}`,
            tipo: 'listo',
            titulo: `Vehículo ${o.placa} listo para entrega`,
            detalle: `${o.cliente_nombre} • Total Bs. ${Number(o.total_calculado || 0).toFixed(2)}`,
            href: `/admin/ordenes/${o.id}`
          })
        } else if (o.estado === 'revision') {
          items.push({
            id: `rev-${o.id}`,
            tipo: 'revision',
            titulo: `Ingreso pendiente: ${o.placa}`,
            detalle: `${o.cliente_nombre} • En espera de diagnóstico`,
            href: `/admin/ordenes/${o.id}`
          })
        }
      }
    }

    setNotificaciones(items)
  }

  // Búsqueda rápida en barra superior
  React.useEffect(() => {
    const term = quickQuery.trim()
    if (term.length < 2) {
      setQuickResults([])
      return
    }
    const timer = setTimeout(async () => {
      const { data } = await supabase
        .from('ordenes_trabajo')
        .select('id, placa, cliente_nombre, estado')
        .is('deleted_at', null)
        .or(`placa.ilike.%${term}%,cliente_nombre.ilike.%${term}%`)
        .order('created_at', { ascending: false })
        .limit(6)
      if (data) {
        setQuickResults(data as BusquedaOrdenRapida[])
        setQuickOpen(true)
      }
    }, 220)

    return () => clearTimeout(timer)
  }, [quickQuery])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const handleEditarMiNombre = async () => {
    const { value: nuevoNombre } = await Swal.fire({
      title: 'Mi Nombre de Operador',
      text: 'Este es el nombre que se registrará en Auditoría cuando atiendas un vehículo o realices una venta en POS.',
      input: 'text',
      inputValue: userDisplayName,
      inputPlaceholder: 'Ej: Ricardo Montecinos',
      showCancelButton: true,
      confirmButtonText: 'Guardar Nombre',
      cancelButtonText: 'Cancelar',
      inputValidator: value => {
        const limpio = sanitizePersonName(value || '')
        const check = validatePersonName(limpio, 'Tu nombre')
        if (!check.valid) return check.error
      }
    })

    if (nuevoNombre) {
      const limpio = sanitizePersonName(nuevoNombre).trim()
      const { error } = await supabase.rpc('actualizar_mi_nombre_perfil', {
        p_nombre_completo: limpio
      })
      if (error) {
        Swal.fire('Error', error.message, 'error')
      } else {
        setUserDisplayName(limpio)
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: `Nombre actualizado a «${limpio}»`,
          showConfirmButton: false,
          timer: 2200
        })
      }
    }
  }

  const isPathActive = (path: string) => {
    return path === '/admin'
      ? pathname === '/admin'
      : pathname === path || Boolean(pathname?.startsWith(`${path}/`))
  }

  const getLinkClass = (path: string) => {
    if (isPathActive(path)) {
      return 'bg-primary-container text-on-primary-container flex items-center px-3 py-2.5 rounded-md font-bold shadow-sm transition-all'
    }
    return 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 flex items-center px-3 py-2.5 transition-transform hover:translate-x-1 rounded-md'
  }

  const isFabRouteActive =
    isPathActive('/admin/talleres') ||
    isPathActive('/admin/usuarios') ||
    isPathActive('/admin/logs')

  const getRolTexto = (r: string) => {
    if (r === 'admin') return 'Super Administrador'
    if (r === 'jefe') return 'Jefe de Taller'
    return 'Técnico Mecánico'
  }

  const getEstadoTexto = (est: string) => {
    if (est === 'revision') return 'En Revisión'
    if (est === 'reparacion') return 'En Reparación'
    if (est === 'listo') return 'Listo'
    if (est === 'entregado') return 'Entregado'
    if (est === 'cancelado') return 'Cancelado'
    return est
  }

  const notificacionesNoVistas = notificaciones.filter(n => !vistasIds.includes(n.id)).length

  const marcarTodasLeidas = () => {
    setVistasIds(notificaciones.map(n => n.id))
  }

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-surface">
        <span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span>
      </div>
    )
  }

  const isGlobalScope = rol === 'admin'
  const isLocked =
    rol === 'soporte' ||
    isActive === false ||
    (!isGlobalScope && subscriptionState?.status === 'expired')

  if (isLocked) {
    return (
      <div className="h-screen w-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-lg p-10 text-center shadow-2xl space-y-6">
          <div className="w-24 h-24 bg-red-100 mx-auto rounded-full flex items-center justify-center">
            <span className="material-symbols-outlined text-red-600 text-5xl">lock</span>
          </div>
          <h1 className="text-3xl font-black text-slate-800">Acceso Restringido</h1>
          {isActive === false || rol === 'soporte' ? (
            <p className="text-slate-600 font-medium">
              Tu cuenta o rol asignado se encuentra desactivado temporalmente por el administrador del sistema.
            </p>
          ) : (
            <p className="text-slate-600 font-medium">
              La licencia comercial de este taller ha expirado y requiere renovación para continuar operando en la plataforma.
            </p>
          )}
          <button
            onClick={handleLogout}
            className="mt-8 px-8 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg w-full"
          >
            Cerrar Sesión
          </button>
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
          Atención: La vigencia operativa de tu taller vencerá en {subscriptionState.daysLeft} día(s). Contacta con administración para renovarla.
        </div>
      )}

      <div className="flex flex-1 min-w-0">
        {/* Fondo oscuro cuando el menú lateral está abierto en móvil / tablet */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-900/55 backdrop-blur-[1px] z-40 lg:hidden"
          />
        )}

        {/* Barra Lateral Izquierda (Fija en escritorio lg+, Drawer deslizable en móvil/tablet) */}
        <aside
          className={`h-screen w-64 max-w-[82vw] fixed left-0 top-0 bg-slate-100 dark:bg-slate-950 flex flex-col p-4 space-y-2 z-50 lg:z-40 transform transition-transform duration-300 ease-in-out border-r border-slate-200 dark:border-slate-800 ${
            mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          } lg:translate-x-0`}
        >
          <div className="flex items-center justify-between mb-6 px-2">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-primary-container rounded flex items-center justify-center shrink-0">
                <span
                  className="material-symbols-outlined text-on-primary-container"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  precision_manufacturing
                </span>
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50 leading-none">
                  Mecánico Pro
                </h2>
                <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mt-0.5">
                  Gestión Automotriz
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70"
              aria-label="Cerrar menú"
            >
              <span className="material-symbols-outlined text-xl">close</span>
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto pr-1">
            {(rol === 'admin' || rol === 'jefe') && (
              <Link href="/admin" className={getLinkClass('/admin')}>
                <span className="material-symbols-outlined mr-3">dashboard</span>
                <span className="text-sm font-semibold">Panel Principal</span>
              </Link>
            )}

            {rol === 'admin' && (
              <Link href="/admin/historico" className={getLinkClass('/admin/historico')}>
                <span className="material-symbols-outlined mr-3">history</span>
                <span className="text-sm font-semibold">Historial de Vehículos</span>
              </Link>
            )}

            {rol === 'jefe' && (
              <Link href="/admin/historico" className={getLinkClass('/admin/historico')}>
                <span className="material-symbols-outlined mr-3">history</span>
                <span className="text-sm font-semibold">Historial de mi Taller</span>
              </Link>
            )}

            <Link href="/admin/ordenes" className={getLinkClass('/admin/ordenes')}>
              <span className="material-symbols-outlined mr-3">handyman</span>
              <span className="text-sm font-semibold">Operaciones (Kanban)</span>
            </Link>

            <Link href="/admin/tarifario" className={getLinkClass('/admin/tarifario')}>
              <span className="material-symbols-outlined mr-3">fact_check</span>
              <span className="text-sm font-semibold">
                {rol === 'mecanico' ? 'Consultar Tarifario' : 'Tarifario Servicios'}
              </span>
            </Link>

            {(rol === 'admin' || rol === 'jefe') && (
              <Link href="/admin/inventario" className={getLinkClass('/admin/inventario')}>
                <span className="material-symbols-outlined mr-3">inventory_2</span>
                <span className="text-sm font-semibold">Bóveda e Inventario</span>
              </Link>
            )}

            <Link href="/admin/ventas" className={getLinkClass('/admin/ventas')}>
              <span className="material-symbols-outlined mr-3">point_of_sale</span>
              <span className="text-sm font-semibold">Caja (POS)</span>
            </Link>

            <Link href="/admin/ventas-realizadas" className={getLinkClass('/admin/ventas-realizadas')}>
              <span className="material-symbols-outlined mr-3">receipt_long</span>
              <span className="text-sm font-semibold">Ventas Realizadas</span>
            </Link>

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
            <Link
              href="/admin/ordenes/nuevo"
              className="w-full flex justify-center bg-primary-container hover:bg-primary text-on-primary-container hover:text-on-primary transition-colors py-3 rounded-md font-bold text-xs uppercase tracking-widest mb-4 active:scale-95 duration-200"
            >
              Recepción Vehicular
            </Link>

            <button
              onClick={handleLogout}
              className="w-full text-left text-slate-500 hover:bg-slate-200/50 flex items-center px-3 py-2 transition-transform hover:translate-x-1 rounded-md"
            >
              <span className="material-symbols-outlined mr-3">logout</span>
              <span className="text-sm font-semibold">Cerrar Sesión</span>
            </button>
          </div>
        </aside>

        {/* Área Principal */}
        <main className="ml-0 lg:ml-64 min-w-0 w-full flex-1 flex flex-col min-h-screen bg-surface">
          {/* Barra Superior */}
          <header
            className={`fixed right-0 left-0 lg:left-64 z-30 glass-header flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 lg:px-8 py-3 sm:py-4 border-b border-outline-variant/10 shadow-xl shadow-slate-900/5 ${
              subscriptionState?.status === 'warning' && rol !== 'admin' ? 'top-9' : 'top-0'
            }`}
          >
            {/* Botón Menú Móvil + Buscador Rápido Funcional */}
            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg bg-surface-container-low hover:bg-surface-container-high text-on-surface shrink-0"
                aria-label="Abrir menú de navegación"
              >
                <span className="material-symbols-outlined text-xl block">menu</span>
              </button>

              <div className="relative w-full max-w-md min-w-0">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-sm">
                  search
                </span>
                <input
                  type="text"
                  value={quickQuery}
                  onFocus={() => {
                    if (quickResults.length > 0) setQuickOpen(true)
                  }}
                  onChange={e => setQuickQuery(e.target.value)}
                  placeholder="Buscar placa o cliente..."
                  className="w-full bg-surface-container-low border border-outline-variant/20 rounded-lg pl-9 pr-8 py-2 text-xs sm:text-sm outline-none focus:border-primary transition-all"
                />
                {quickQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickQuery('')
                      setQuickResults([])
                      setQuickOpen(false)
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface"
                  >
                    <span className="material-symbols-outlined text-base">close</span>
                  </button>
                )}

                {quickOpen && quickQuery.trim().length >= 2 && (
                  <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-0 sm:top-11 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50">
                    {quickResults.length === 0 ? (
                      <p className="p-3.5 text-xs font-bold text-slate-500 text-center">
                        Sin coincidencias para «{quickQuery}»
                      </p>
                    ) : (
                      quickResults.map(item => (
                        <Link
                          key={item.id}
                          href={`/admin/ordenes/${item.id}`}
                          onClick={() => {
                            setQuickOpen(false)
                            setQuickQuery('')
                          }}
                          className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-none"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-mono font-black text-xs text-slate-900 mr-2">
                              {item.placa}
                            </span>
                            <span className="text-xs text-slate-600 font-medium">
                              {item.cliente_nombre}
                            </span>
                          </div>
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0">
                            {getEstadoTexto(item.estado)}
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Campanita de Notificaciones Activa + Perfil */}
            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(prev => !prev)
                    cargarNotificaciones(rol)
                  }}
                  title="Centro de notificaciones operativas"
                  className="relative p-2 rounded-full hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors"
                >
                  <span className="material-symbols-outlined block">notifications</span>
                  {notificacionesNoVistas > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-white text-[10px] font-black flex items-center justify-center">
                      {notificacionesNoVistas}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <>
                    <div
                      onClick={() => setNotifOpen(false)}
                      className="fixed inset-0 z-40"
                    />
                    <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
                      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
                        <div>
                          <p className="text-xs font-black uppercase tracking-wider">
                            Notificaciones Operativas
                          </p>
                          <p className="text-[10px] text-slate-300">
                            Alertas activas de taller y bóveda
                          </p>
                        </div>
                        {notificaciones.length > 0 && notificacionesNoVistas > 0 && (
                          <button
                            type="button"
                            onClick={marcarTodasLeidas}
                            className="text-[10px] font-black text-emerald-300 hover:underline"
                          >
                            Marcar vistas
                          </button>
                        )}
                      </div>

                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                        {notificaciones.length === 0 ? (
                          <div className="p-6 text-center">
                            <span className="material-symbols-outlined text-3xl text-emerald-600 mb-1">
                              notifications_paused
                            </span>
                            <p className="text-xs font-bold text-slate-700">
                              Todo al día. No hay alertas críticas pendientes.
                            </p>
                          </div>
                        ) : (
                          notificaciones.map(n => {
                            const noVista = !vistasIds.includes(n.id)
                            const iconMap = {
                              stock: { icon: 'inventory_2', cls: 'bg-rose-100 text-rose-700' },
                              listo: { icon: 'check_circle', cls: 'bg-emerald-100 text-emerald-700' },
                              revision: { icon: 'car_repair', cls: 'bg-amber-100 text-amber-800' },
                              licencia: { icon: 'warning', cls: 'bg-yellow-100 text-yellow-800' }
                            }[n.tipo]

                            return (
                              <Link
                                key={n.id}
                                href={n.href}
                                onClick={() => {
                                  if (!vistasIds.includes(n.id)) {
                                    setVistasIds(prev => [...prev, n.id])
                                  }
                                  setNotifOpen(false)
                                }}
                                className={`flex items-start gap-3 px-4 py-3 hover:bg-slate-50 transition-colors ${
                                  noVista ? 'bg-blue-50/40' : ''
                                }`}
                              >
                                <div
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${iconMap.cls}`}
                                >
                                  <span className="material-symbols-outlined text-base">
                                    {iconMap.icon}
                                  </span>
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-black text-slate-900 truncate">
                                    {n.titulo}
                                  </p>
                                  <p className="text-[11px] text-slate-600 truncate mt-0.5">
                                    {n.detalle}
                                  </p>
                                </div>
                              </Link>
                            )
                          })
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handleEditarMiNombre}
                title="Clic para configurar tu nombre personal visible en Auditoría"
                className="flex items-center gap-2.5 sm:pl-4 sm:border-l border-outline-variant/30 text-left hover:opacity-85 transition-opacity"
              >
                <div className="text-right hidden sm:block">
                  <p className="text-sm font-bold text-on-surface leading-none max-w-[150px] truncate flex items-center justify-end gap-1">
                    {userDisplayName}
                    <span className="material-symbols-outlined text-[13px] text-outline">edit</span>
                  </p>
                  <p className="text-[10px] text-on-surface-variant uppercase font-bold mt-1">
                    Rol: {getRolTexto(rol)}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-full bg-primary text-on-primary font-black text-sm flex items-center justify-center ring-2 ring-surface-container-high uppercase shrink-0">
                  {userDisplayName.slice(0, 1)}
                </div>
              </button>
            </div>
          </header>

          {/* Contenido Dinámico con Control Estricto de Rutas por Rol */}
          <div
            className={`flex-1 min-w-0 ${
              subscriptionState?.status === 'warning' && rol !== 'admin' ? 'pt-28 sm:pt-32' : 'pt-20 sm:pt-24'
            }`}
          >
            {rol === 'mecanico' && pathname === '/admin' ? (
              <div className="p-16 flex justify-center">
                <span className="material-symbols-outlined animate-spin text-4xl text-outline">sync</span>
              </div>
            ) : rol === 'mecanico' &&
              !(
                pathname === '/admin/ordenes' ||
                pathname?.startsWith('/admin/ordenes/') ||
                pathname === '/admin/ventas' ||
                pathname === '/admin/ventas-realizadas' ||
                pathname === '/admin/tarifario'
              ) ? (
              <div className="p-6 sm:p-16 text-center max-w-2xl mx-auto mt-6 sm:mt-10 bg-error/10 text-error rounded-3xl border border-error/20 space-y-4">
                <span className="material-symbols-outlined text-5xl">lock</span>
                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-widest">
                  Acceso Restringido
                </h2>
                <p className="text-sm font-medium text-on-surface-variant">
                  El perfil de Mecánico únicamente tiene habilitados los módulos de Recepción y Atención de Vehículos, Caja (POS), Verificación de Ventas Realizadas y Consulta del Tarifario Oficial.
                </p>
                <div className="pt-2">
                  <Link
                    href="/admin/ordenes"
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-black uppercase tracking-wider shadow-sm"
                  >
                    <span className="material-symbols-outlined text-sm">handyman</span>
                    Ir a Operaciones de Taller
                  </Link>
                </div>
              </div>
            ) : (pathname === '/admin/talleres' || pathname?.startsWith('/admin/talleres/')) && rol !== 'admin' ? (
              <div className="p-6 sm:p-16 text-center max-w-2xl mx-auto mt-6 sm:mt-10 bg-error/10 text-error rounded-3xl border border-error/20 space-y-4">
                <span className="material-symbols-outlined text-5xl">domain_disabled</span>
                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-widest">
                  Acceso Restringido
                </h2>
                <p className="text-sm font-medium text-on-surface-variant">
                  El módulo de administración de talleres y franquicias es exclusivo del Super Administrador.
                </p>
                <div className="pt-2">
                  <Link
                    href="/admin"
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-black uppercase tracking-wider shadow-sm"
                  >
                    <span className="material-symbols-outlined text-sm">arrow_back</span>
                    Volver al Panel Principal
                  </Link>
                </div>
              </div>
            ) : (
              children
            )}
          </div>

          {/* Pie de Página en Español con Botones Funcionales */}
          <footer className="w-full py-8 sm:py-10 px-4 sm:px-8 bg-slate-900 dark:bg-black mt-12 sm:mt-20 border-t border-slate-800">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-7xl mx-auto">
              <div className="space-y-3">
                <p className="text-lg font-black text-white">Mecánico Pro</p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Plataforma integral multisucursal para diagnóstico automotriz, control de bóveda en tiempo real y transparencia hacia el cliente — Cadena de Talleres «ROY».
                </p>
              </div>

              <div className="flex flex-col items-start space-y-2.5">
                <p className="text-[10px] font-black text-orange-500 uppercase tracking-[0.2em] mb-1">
                  Información y Normativa
                </p>
                <button
                  type="button"
                  onClick={() => setFooterModal('privacidad')}
                  className="text-xs font-bold text-slate-400 hover:text-white transition-colors text-left"
                >
                  Política de Privacidad y Datos
                </button>
                <button
                  type="button"
                  onClick={() => setFooterModal('terminos')}
                  className="text-xs font-bold text-slate-400 hover:text-white transition-colors text-left"
                >
                  Términos de Operación Interna
                </button>
                <button
                  type="button"
                  onClick={() => setFooterModal('contacto')}
                  className="text-xs font-bold text-slate-400 hover:text-white transition-colors text-left"
                >
                  Contacto y Soporte Institucional
                </button>
              </div>

              <div className="flex flex-col justify-between md:items-end gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/"
                    title="Abrir Portal Público de Consulta por Placa"
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <span className="material-symbols-outlined text-base">public</span>
                    Portal Cliente
                  </Link>
                  <Link
                    href="/admin/ordenes"
                    title="Ir al Tablero Kanban de Operaciones"
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <span className="material-symbols-outlined text-base">handyman</span>
                    Operaciones
                  </Link>
                  <button
                    type="button"
                    onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                    title="Volver al inicio de la página"
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-primary text-white transition-colors"
                  >
                    <span className="material-symbols-outlined text-base">arrow_upward</span>
                  </button>
                </div>

                <p className="text-xs text-slate-500">
                  © 2026 Mecánico Pro — Talleres «ROY». Todos los derechos reservados.
                </p>
              </div>
            </div>
          </footer>
        </main>

        {/* Botón flotante (+) con Menú Desplegable de Administración y Seguridad */}
        {(rol === 'admin' || rol === 'jefe') && (
          <>
            {fabOpen && (
              <div
                onClick={() => setFabOpen(false)}
                className="fixed inset-0 z-40 bg-slate-900/15 backdrop-blur-[1px]"
              />
            )}

            <div className="fixed bottom-5 right-4 sm:bottom-8 sm:right-8 z-50 flex flex-col items-end">
              {fabOpen && (
                <div className="mb-3 w-[calc(100vw-2rem)] max-w-72 bg-white rounded-2xl shadow-2xl border border-slate-200/90 p-2.5 space-y-1">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                      {rol === 'admin' ? 'Gobernanza y Seguridad' : 'Gestión de Sucursal'}
                    </p>
                  </div>

                  {rol === 'admin' && (
                    <Link
                      href="/admin/talleres"
                      onClick={() => setFabOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                        isPathActive('/admin/talleres')
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      <span className="material-symbols-outlined text-xl">store</span>
                      <div>
                        <p className="text-sm font-black leading-tight">Franquicias</p>
                        <p
                          className={`text-[10px] ${
                            isPathActive('/admin/talleres') ? 'text-white/80' : 'text-slate-500'
                          }`}
                        >
                          Sedes, licencias y código QR
                        </p>
                      </div>
                    </Link>
                  )}

                  <Link
                    href="/admin/usuarios"
                    onClick={() => setFabOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                      isPathActive('/admin/usuarios')
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <span className="material-symbols-outlined text-xl">manage_accounts</span>
                    <div>
                      <p className="text-sm font-black leading-tight">
                        {rol === 'admin' ? 'Usuarios y Accesos' : 'Personal (Mecánicos)'}
                      </p>
                      <p
                        className={`text-[10px] ${
                          isPathActive('/admin/usuarios') ? 'text-white/80' : 'text-slate-500'
                        }`}
                      >
                        {rol === 'admin'
                          ? 'Directorio global y credenciales'
                          : 'Equipo técnico de mi taller'}
                      </p>
                    </div>
                  </Link>

                  <Link
                    href="/admin/logs"
                    onClick={() => setFabOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                      isPathActive('/admin/logs')
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <span className="material-symbols-outlined text-xl">security</span>
                    <div>
                      <p className="text-sm font-black leading-tight">
                        {rol === 'admin' ? 'Auditoría Global' : 'Auditoría de Taller'}
                      </p>
                      <p
                        className={`text-[10px] ${
                          isPathActive('/admin/logs') ? 'text-white/80' : 'text-slate-500'
                        }`}
                      >
                        Bitácora inmutable de eventos
                      </p>
                    </div>
                  </Link>
                </div>
              )}

              <button
                type="button"
                onClick={() => setFabOpen(prev => !prev)}
                title="Abrir menú de Franquicias, Usuarios y Auditoría"
                className={`relative w-14 h-14 rounded-full shadow-2xl flex items-center justify-center active:scale-95 duration-200 transition-all ${
                  fabOpen || isFabRouteActive
                    ? 'bg-primary text-on-primary ring-4 ring-primary/25'
                    : 'bg-on-primary-container text-white hover:bg-primary'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-3xl transition-transform duration-200 ${
                    fabOpen ? 'rotate-45' : ''
                  }`}
                >
                  add
                </span>
                {isFabRouteActive && !fabOpen && (
                  <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white" />
                )}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Modales Funcionales de los Botones Inferiores (Footer) */}
      {footerModal && (
        <div
          onClick={() => setFooterModal(null)}
          className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-black text-slate-900">
                {footerModal === 'privacidad' && 'Política de Privacidad y Protección de Datos'}
                {footerModal === 'terminos' && 'Términos de Operación del Sistema'}
                {footerModal === 'contacto' && 'Contacto y Soporte Institucional'}
              </h3>
              <button
                type="button"
                onClick={() => setFooterModal(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {footerModal === 'privacidad' && (
              <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
                <p>
                  En cumplimiento del Artículo 21 de la Constitución Política del Estado y la Ley N° 164 de Telecomunicaciones y TIC, toda la información de clientes, placas vehiculares e historiales clínicos se resguarda con confidencialidad estricta.
                </p>
                <p>
                  La base de datos aplica aislamiento lógico por sucursal mediante políticas <strong>Row Level Security (RLS)</strong>, garantizando que cada sede acceda exclusivamente a sus propios registros operativos, y que el portal público exija verificación cruzada de identificador único y placa.
                </p>
              </div>
            )}

            {footerModal === 'terminos' && (
              <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
                <p>
                  1. Todo ingreso vehicular debe registrar obligatoriamente su acta visual en silueta de automóvil o motocicleta junto con evidencia fotográfica optimizada.
                </p>
                <p>
                  2. Los cobros por mostrador (Caja POS) y órdenes de servicio emiten comprobantes internos de Nota de Venta y Nota de Servicio en Efectivo o Transferencia QR.
                </p>
                <p>
                  3. Todas las operaciones críticas sobre inventarios, estados de órdenes y cuentas de personal quedan grabadas en la bitácora de auditoría inmutable.
                </p>
              </div>
            )}

            {footerModal === 'contacto' && (
              <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
                <p>
                  <strong>Institución:</strong> Cadena de Talleres Mecánicos «ROY»
                </p>
                <p>
                  <strong>Sede Principal:</strong> Calle Esteban Arce N° 2285, Zona San Antonio — La Paz, Bolivia.
                </p>
                <p>
                  <strong>Horario de Atención:</strong> Lunes a Sábado de 08:00 a 18:30.
                </p>
                <p>
                  <strong>Administración de Plataforma:</strong> Para altas de personal, renovación de vigencia o actualización de código QR bancario, comuníquese con el Super Administrador o Jefe de Taller de su sede.
                </p>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setFooterModal(null)}
                className="px-5 py-2 rounded-xl bg-primary text-on-primary text-xs font-black"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
