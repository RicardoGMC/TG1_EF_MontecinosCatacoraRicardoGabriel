'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'

type PeriodoFiltro = 'dia' | 'semana' | 'mes' | 'anio'

interface OrdenRow {
  id: string
  taller_id: string
  placa: string
  cliente_nombre: string
  tipo_vehiculo: string | null
  estado: string
  mano_obra_costo: number
  total_calculado: number
  created_at: string
  talleres?: { nombre: string } | null
  repuestos?: { cantidad: number; precio: number; costo_unitario: number }[]
}

interface VentaRow {
  id: string
  taller_id: string
  cliente_nombre: string
  total: number
  metodo_pago: string
  estado: string
  created_at: string
  ventas_items?: { cantidad: number; precio_unitario: number; costo_unitario: number; subtotal: number }[]
}

interface GastoRow {
  id: string
  taller_id: string
  concepto: string
  detalles: string
  monto: number
  fecha_gasto: string
  created_at: string
}

interface InvRow {
  id: string
  taller_id: string
  nombre_pieza: string
  cantidad_stock: number
  precio_compra: number
  precio_venta: number
  talleres?: { nombre: string } | null
}

interface ChartBucket {
  key: string
  label: string
  sublabel: string
  facturacionBruta: number
  costoRepuestos: number
  egresosOperativos: number
  gananciaBrutaOperativa: number // Servicios + Margen Repuestos (Taller + POS)
  resultadoNeto: number // Ganancia (+) o Pérdida (-) después de gastos operativos
}

export default function AdminDashboardPage() {
  const [loading, setLoading] = useState(true)
  const [rol, setRol] = useState('')
  const [talleres, setTalleres] = useState<{ id: string; nombre: string }[]>([])
  const [filtroTaller, setFiltroTaller] = useState<string>('todos')
  const [periodo, setPeriodo] = useState<PeriodoFiltro>('mes')
  const [activeBarIdx, setActiveBarIdx] = useState<number | null>(null)

  const [ordenes, setOrdenes] = useState<OrdenRow[]>([])
  const [ventas, setVentas] = useState<VentaRow[]>([])
  const [gastos, setGastos] = useState<GastoRow[]>([])
  const [inventario, setInventario] = useState<InvRow[]>([])

  useEffect(() => {
    initDashboard()
  }, [])

  const initDashboard = async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      return
    }

    const { data: p } = await supabase.from('perfiles').select('rol, taller_id').eq('id', user.id).single()
    if (!p) {
      setLoading(false)
      return
    }

    setRol(p.rol)
    let targetScope = 'todos'

    if (p.rol === 'admin') {
      const { data: t } = await supabase.from('talleres').select('id, nombre').order('nombre', { ascending: true })
      if (t) setTalleres(t)
      targetScope = 'todos'
      setFiltroTaller('todos')
    } else if (p.taller_id) {
      targetScope = p.taller_id
      setFiltroTaller(p.taller_id)
    }

    await loadAllData(p.rol, targetScope)
    setLoading(false)
  }

  const loadAllData = async (currentRol: string, targetTaller: string) => {
    const filterByBranch = currentRol !== 'admin' || (targetTaller && targetTaller !== 'todos')

    let qOrd = supabase
      .from('ordenes_trabajo')
      .select('id, taller_id, placa, cliente_nombre, tipo_vehiculo, estado, mano_obra_costo, total_calculado, created_at, talleres(nombre), repuestos(cantidad, precio, costo_unitario)')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })

    let qVen = supabase
      .from('ventas_directas')
      .select('id, taller_id, cliente_nombre, total, metodo_pago, estado, created_at, ventas_items(cantidad, precio_unitario, costo_unitario, subtotal)')
      .eq('estado', 'completada')
      .order('created_at', { ascending: false })

    let qGas = supabase
      .from('gastos')
      .select('id, taller_id, concepto, detalles, monto, fecha_gasto, created_at')
      .order('fecha_gasto', { ascending: false })

    let qInv = supabase
      .from('inventario')
      .select('id, taller_id, nombre_pieza, cantidad_stock, precio_compra, precio_venta, talleres(nombre)')
      .order('cantidad_stock', { ascending: true })

    if (filterByBranch && targetTaller && targetTaller !== 'todos') {
      qOrd = qOrd.eq('taller_id', targetTaller)
      qVen = qVen.eq('taller_id', targetTaller)
      qGas = qGas.eq('taller_id', targetTaller)
      qInv = qInv.eq('taller_id', targetTaller)
    }

    const [{ data: ordData }, { data: venData }, { data: gasData }, { data: invData }] = await Promise.all([
      qOrd,
      qVen,
      qGas,
      qInv
    ])

    if (ordData) setOrdenes(ordData as any)
    if (venData) setVentas(venData as any)
    if (gasData) setGastos(gasData as any)
    if (invData) setInventario(invData as any)
  }

  // Suscripción en tiempo real y cambio de sede
  useEffect(() => {
    if (!rol) return
    loadAllData(rol, filtroTaller)

    const channel = supabase
      .channel(`dashboard_live_${filtroTaller}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ordenes_trabajo' }, () => {
        loadAllData(rol, filtroTaller)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ventas_directas' }, () => {
        loadAllData(rol, filtroTaller)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gastos' }, () => {
        loadAllData(rol, filtroTaller)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventario' }, () => {
        loadAllData(rol, filtroTaller)
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [filtroTaller, rol])

  // =========================================================================
  // CÁLCULO CONTABLE INTEGRAL (SERVICIOS + VENTAS POS + REPUESTOS - GASTOS)
  // =========================================================================
  const resumenGeneral = useMemo(() => {
    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth()

    // 1. Vehículos en atención en este momento (En Revisión + En Reparación) y Listos para recojo
    const vehiculosEnAtencion = ordenes.filter(o => o.estado === 'revision' || o.estado === 'reparacion')
    const vehiculosListosRecojo = ordenes.filter(o => o.estado === 'listo')

    // 2. Vehículos atendidos en el mes actual (excluyendo cancelados)
    const ordenesDelMes = ordenes.filter(o => {
      if (o.estado === 'cancelado') return false
      const d = new Date(o.created_at)
      return d.getFullYear() === currentYear && d.getMonth() === currentMonth
    })
    const concluidosDelMes = ordenesDelMes.filter(o => o.estado === 'listo' || o.estado === 'entregado').length

    // 3. Órdenes facturadas/liquidadas ('listo' o 'entregado')
    const ordenesFacturadas = ordenes.filter(o => o.estado === 'listo' || o.estado === 'entregado')

    let ingresosManoObra = 0
    let ingresosRepuestosOrden = 0
    let costoRepuestosOrden = 0

    for (const o of ordenesFacturadas) {
      const mo = Number(o.mano_obra_costo || 0)
      ingresosManoObra += mo
      const reps = Array.isArray(o.repuestos) ? o.repuestos : []
      for (const r of reps) {
        const cant = Number(r.cantidad || 0)
        ingresosRepuestosOrden += Number(r.precio || 0) * cant
        costoRepuestosOrden += Number(r.costo_unitario || 0) * cant
      }
    }

    const facturacionOrdenes = ordenesFacturadas.reduce((acc, o) => acc + Number(o.total_calculado || 0), 0)
    const gananciaRepuestosOrden = ingresosRepuestosOrden - costoRepuestosOrden

    // 4. Ventas Directas en Mostrador POS (completadas)
    let facturacionPOS = 0
    let costoVentasPOS = 0

    for (const v of ventas) {
      facturacionPOS += Number(v.total || 0)
      const items = Array.isArray(v.ventas_items) ? v.ventas_items : []
      for (const it of items) {
        costoVentasPOS += Number(it.costo_unitario || 0) * Number(it.cantidad || 0)
      }
    }
    const gananciaVentasPOS = facturacionPOS - costoVentasPOS

    // 5. Egresos Operacionales (gastos)
    const egresosOperativos = gastos.reduce((acc, g) => acc + Number(g.monto || 0), 0)

    // 6. Consolidado Global
    const facturacionBrutaTotal = facturacionOrdenes + facturacionPOS
    const costoMercaderiaTotal = costoRepuestosOrden + costoVentasPOS
    const gananciaBrutaServiciosYVentas = facturacionBrutaTotal - costoMercaderiaTotal
    const utilidadNeta = gananciaBrutaServiciosYVentas - egresosOperativos
    const margenNetoPct = facturacionBrutaTotal > 0 ? (utilidadNeta / facturacionBrutaTotal) * 100 : 0

    return {
      vehiculosEnAtencion,
      vehiculosListosRecojo,
      vehiculosMesTotal: ordenesDelMes.length,
      concluidosDelMes,
      ordenesFacturadasCount: ordenesFacturadas.length,
      ventasPOSCount: ventas.length,
      ingresosManoObra,
      ingresosRepuestosOrden,
      costoRepuestosOrden,
      gananciaRepuestosOrden,
      facturacionOrdenes,
      facturacionPOS,
      costoVentasPOS,
      gananciaVentasPOS,
      costoMercaderiaTotal,
      egresosOperativos,
      facturacionBrutaTotal,
      gananciaBrutaServiciosYVentas,
      utilidadNeta,
      margenNetoPct
    }
  }, [ordenes, ventas, gastos])

  // =========================================================================
  // CONSTRUCCIÓN DE LA GRÁFICA FILTRABLE: DÍA | SEMANA | MES | AÑO
  // =========================================================================
  const chartData = useMemo(() => {
    const now = new Date()
    const curY = now.getFullYear()
    const curM = now.getMonth()
    const curD = now.getDate()

    const buckets: ChartBucket[] = []

    const makeEmptyBucket = (key: string, label: string, sublabel: string): ChartBucket => ({
      key,
      label,
      sublabel,
      facturacionBruta: 0,
      costoRepuestos: 0,
      egresosOperativos: 0,
      gananciaBrutaOperativa: 0,
      resultadoNeto: 0
    })

    if (periodo === 'dia') {
      // Hoy dividido en 6 tramos de 4 horas
      const tramos = [
        { k: '0', l: '00-04h', s: 'Madrugada' },
        { k: '1', l: '04-08h', s: 'Apertura' },
        { k: '2', l: '08-12h', s: 'Mañana' },
        { k: '3', l: '12-16h', s: 'Mediodía' },
        { k: '4', l: '16-20h', s: 'Tarde' },
        { k: '5', l: '20-24h', s: 'Cierre' }
      ]
      tramos.forEach(t => buckets.push(makeEmptyBucket(t.k, t.l, t.s)))

      const isToday = (isoStr: string) => {
        const d = new Date(isoStr)
        return d.getFullYear() === curY && d.getMonth() === curM && d.getDate() === curD
      }

      for (const o of ordenes) {
        if ((o.estado === 'listo' || o.estado === 'entregado') && isToday(o.created_at)) {
          const idx = Math.min(5, Math.floor(new Date(o.created_at).getHours() / 4))
          const repsCost = (o.repuestos || []).reduce(
            (a, r) => a + Number(r.costo_unitario || 0) * Number(r.cantidad || 0),
            0
          )
          buckets[idx].facturacionBruta += Number(o.total_calculado || 0)
          buckets[idx].costoRepuestos += repsCost
        }
      }

      for (const v of ventas) {
        if (isToday(v.created_at)) {
          const idx = Math.min(5, Math.floor(new Date(v.created_at).getHours() / 4))
          const itemsCost = (v.ventas_items || []).reduce(
            (a, it) => a + Number(it.costo_unitario || 0) * Number(it.cantidad || 0),
            0
          )
          buckets[idx].facturacionBruta += Number(v.total || 0)
          buckets[idx].costoRepuestos += itemsCost
        }
      }

      const todayISO = `${curY}-${String(curM + 1).padStart(2, '0')}-${String(curD).padStart(2, '0')}`
      for (const g of gastos) {
        if (g.fecha_gasto === todayISO) {
          const hour = g.created_at ? new Date(g.created_at).getHours() : 12
          const idx = Math.min(5, Math.floor(hour / 4))
          buckets[idx].egresosOperativos += Number(g.monto || 0)
        }
      }
    } else if (periodo === 'semana') {
      // Últimos 7 días (incluyendo hoy)
      const diasNombres = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
      const mapIdx = new Map<string, number>()

      for (let i = 6; i >= 0; i--) {
        const d = new Date(curY, curM, curD - i)
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        const lbl = i === 0 ? 'Hoy' : `${diasNombres[d.getDay()]} ${d.getDate()}`
        mapIdx.set(iso, buckets.length)
        buckets.push(makeEmptyBucket(iso, lbl, iso))
      }

      const toLocalISO = (isoStr: string) => {
        const d = new Date(isoStr)
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      }

      for (const o of ordenes) {
        if (o.estado === 'listo' || o.estado === 'entregado') {
          const k = toLocalISO(o.created_at)
          const idx = mapIdx.get(k)
          if (idx !== undefined) {
            const repsCost = (o.repuestos || []).reduce(
              (a, r) => a + Number(r.costo_unitario || 0) * Number(r.cantidad || 0),
              0
            )
            buckets[idx].facturacionBruta += Number(o.total_calculado || 0)
            buckets[idx].costoRepuestos += repsCost
          }
        }
      }

      for (const v of ventas) {
        const k = toLocalISO(v.created_at)
        const idx = mapIdx.get(k)
        if (idx !== undefined) {
          const itemsCost = (v.ventas_items || []).reduce(
            (a, it) => a + Number(it.costo_unitario || 0) * Number(it.cantidad || 0),
            0
          )
          buckets[idx].facturacionBruta += Number(v.total || 0)
          buckets[idx].costoRepuestos += itemsCost
        }
      }

      for (const g of gastos) {
        const idx = mapIdx.get(g.fecha_gasto)
        if (idx !== undefined) {
          buckets[idx].egresosOperativos += Number(g.monto || 0)
        }
      }
    } else if (periodo === 'mes') {
      // Mes actual dividido en 6 bloques de 5 días para lectura clara
      const bloques = [
        { k: '0', l: 'Días 1-5', s: 'Inicio de mes' },
        { k: '1', l: 'Días 6-10', s: '1ra decena' },
        { k: '2', l: 'Días 11-15', s: 'Quincena' },
        { k: '3', l: 'Días 16-20', s: '2da decena' },
        { k: '4', l: 'Días 21-25', s: 'Pre-cierre' },
        { k: '5', l: 'Días 26-Fin', s: 'Fin de mes' }
      ]
      bloques.forEach(b => buckets.push(makeEmptyBucket(b.k, b.l, b.s)))

      const getMonthBucket = (dayOfMonth: number) => Math.min(5, Math.floor((dayOfMonth - 1) / 5))

      for (const o of ordenes) {
        if (o.estado === 'listo' || o.estado === 'entregado') {
          const d = new Date(o.created_at)
          if (d.getFullYear() === curY && d.getMonth() === curM) {
            const idx = getMonthBucket(d.getDate())
            const repsCost = (o.repuestos || []).reduce(
              (a, r) => a + Number(r.costo_unitario || 0) * Number(r.cantidad || 0),
              0
            )
            buckets[idx].facturacionBruta += Number(o.total_calculado || 0)
            buckets[idx].costoRepuestos += repsCost
          }
        }
      }

      for (const v of ventas) {
        const d = new Date(v.created_at)
        if (d.getFullYear() === curY && d.getMonth() === curM) {
          const idx = getMonthBucket(d.getDate())
          const itemsCost = (v.ventas_items || []).reduce(
            (a, it) => a + Number(it.costo_unitario || 0) * Number(it.cantidad || 0),
            0
          )
          buckets[idx].facturacionBruta += Number(v.total || 0)
          buckets[idx].costoRepuestos += itemsCost
        }
      }

      const monthPrefix = `${curY}-${String(curM + 1).padStart(2, '0')}-`
      for (const g of gastos) {
        if (g.fecha_gasto?.startsWith(monthPrefix)) {
          const dayNum = parseInt(g.fecha_gasto.slice(8, 10), 10) || 1
          const idx = getMonthBucket(dayNum)
          buckets[idx].egresosOperativos += Number(g.monto || 0)
        }
      }
    } else {
      // Año actual (12 meses)
      const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
      mesesNombres.forEach((m, idx) => buckets.push(makeEmptyBucket(String(idx), m, `${m} ${curY}`)))

      for (const o of ordenes) {
        if (o.estado === 'listo' || o.estado === 'entregado') {
          const d = new Date(o.created_at)
          if (d.getFullYear() === curY) {
            const idx = d.getMonth()
            const repsCost = (o.repuestos || []).reduce(
              (a, r) => a + Number(r.costo_unitario || 0) * Number(r.cantidad || 0),
              0
            )
            buckets[idx].facturacionBruta += Number(o.total_calculado || 0)
            buckets[idx].costoRepuestos += repsCost
          }
        }
      }

      for (const v of ventas) {
        const d = new Date(v.created_at)
        if (d.getFullYear() === curY) {
          const idx = d.getMonth()
          const itemsCost = (v.ventas_items || []).reduce(
            (a, it) => a + Number(it.costo_unitario || 0) * Number(it.cantidad || 0),
            0
          )
          buckets[idx].facturacionBruta += Number(v.total || 0)
          buckets[idx].costoRepuestos += itemsCost
        }
      }

      const yearPrefix = `${curY}-`
      for (const g of gastos) {
        if (g.fecha_gasto?.startsWith(yearPrefix)) {
          const mIdx = (parseInt(g.fecha_gasto.slice(5, 7), 10) || 1) - 1
          if (mIdx >= 0 && mIdx < 12) {
            buckets[mIdx].egresosOperativos += Number(g.monto || 0)
          }
        }
      }
    }

    // Consolidar ganancia bruta y resultado neto por bucket
    for (const b of buckets) {
      b.gananciaBrutaOperativa = b.facturacionBruta - b.costoRepuestos
      b.resultadoNeto = b.gananciaBrutaOperativa - b.egresosOperativos
    }

    const totFacturacion = buckets.reduce((a, b) => a + b.facturacionBruta, 0)
    const totCostoRepuestos = buckets.reduce((a, b) => a + b.costoRepuestos, 0)
    const totEgresos = buckets.reduce((a, b) => a + b.egresosOperativos, 0)
    const totResultadoNeto = buckets.reduce((a, b) => a + b.resultadoNeto, 0)

    const maxScale = Math.max(
      100,
      ...buckets.map(b => Math.max(b.facturacionBruta, b.costoRepuestos + b.egresosOperativos, Math.abs(b.resultadoNeto)))
    )

    return {
      buckets,
      totFacturacion,
      totCostoRepuestos,
      totEgresos,
      totResultadoNeto,
      maxScale
    }
  }, [ordenes, ventas, gastos, periodo])

  const stockCritico = useMemo(
    () => inventario.filter(i => Number(i.cantidad_stock || 0) <= 5).slice(0, 6),
    [inventario]
  )

  if (loading) {
    return (
      <div className="p-16 flex flex-col items-center justify-center gap-3">
        <span className="material-symbols-outlined animate-spin text-5xl text-primary">sync</span>
        <p className="text-xs font-black uppercase tracking-widest text-on-surface-variant">
          Consolidando métricas financieras y operativas...
        </p>
      </div>
    )
  }

  const esGananciaGlobal = resumenGeneral.utilidadNeta >= 0
  const esGananciaPeriodo = chartData.totResultadoNeto >= 0

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 sm:space-y-8">
      {/* Encabezado y Filtro Multi-Sede */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest mb-2">
            <span className="material-symbols-outlined text-[13px]">monitoring</span>
            Monitoreo Ejecutivo en Tiempo Real
          </span>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tighter text-on-surface">
            Panel Principal
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-medium mt-1">
            Control integral de ganancias y pérdidas (servicios, repuestos, POS y egresos) y flujo vehicular activo.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3 w-full lg:w-auto">
          {rol === 'admin' && (
            <div className="w-full sm:w-72">
              <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant block mb-1">
                Alcance de Franquicia
              </label>
              <select
                value={filtroTaller}
                onChange={e => setFiltroTaller(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-surface-container-lowest border border-outline-variant/20 rounded-xl text-sm font-black text-on-surface shadow-sm outline-none"
              >
                <option value="todos">Todas las Sucursales (Consolidado)</option>
                {talleres.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          <Link
            href="/admin/ordenes/nuevo"
            className="w-full sm:w-auto justify-center px-4 py-2.5 bg-primary text-on-primary rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity"
          >
            <span className="material-symbols-outlined text-base">add_circle</span>
            Recepción de Vehículo
          </Link>
        </div>
      </div>

      {/* 5 KPIs PRINCIPALES */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-5">
        {/* 1. Ganancia o Pérdida Neta */}
        <div
          className={`p-6 rounded-2xl border-l-4 shadow-sm border border-outline-variant/10 flex flex-col justify-between ${
            esGananciaGlobal
              ? 'bg-emerald-50/60 border-l-emerald-600'
              : 'bg-red-50/60 border-l-error'
          }`}
        >
          <div className="flex justify-between items-start mb-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
              {esGananciaGlobal ? 'Ganancia Neta Real' : 'Pérdida Neta Acumulada'}
            </p>
            <span
              className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                esGananciaGlobal ? 'bg-emerald-600 text-white' : 'bg-error text-white'
              }`}
            >
              {esGananciaGlobal ? 'Ganancia' : 'Pérdida'}
            </span>
          </div>
          <div>
            <h2
              className={`text-2xl font-black font-mono tracking-tight ${
                esGananciaGlobal ? 'text-emerald-800' : 'text-error'
              }`}
            >
              {esGananciaGlobal ? '+' : ''}Bs. {resumenGeneral.utilidadNeta.toFixed(2)}
            </h2>
            <p className="text-[11px] font-bold text-on-surface-variant mt-1.5">
              Margen neto: <span className="font-mono">{resumenGeneral.margenNetoPct.toFixed(1)}%</span> sobre ventas
            </p>
          </div>
        </div>

        {/* 2. Facturación Bruta */}
        <div className="bg-surface-container-lowest p-6 rounded-2xl border-l-4 border-l-blue-600 border border-outline-variant/10 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start mb-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
              Facturación Bruta
            </p>
            <div className="bg-blue-100 text-blue-700 p-1.5 rounded-lg">
              <span className="material-symbols-outlined text-sm">payments</span>
            </div>
          </div>
          <div>
            <h2 className="text-2xl font-black font-mono text-on-surface tracking-tight">
              Bs. {resumenGeneral.facturacionBrutaTotal.toFixed(2)}
            </h2>
            <p className="text-[11px] font-semibold text-on-surface-variant mt-1.5">
              Taller: Bs. {resumenGeneral.facturacionOrdenes.toFixed(0)} • POS: Bs. {resumenGeneral.facturacionPOS.toFixed(0)}
            </p>
          </div>
        </div>

        {/* 3. Egresos Operacionales + Costo Repuestos */}
        <div className="bg-surface-container-lowest p-6 rounded-2xl border-l-4 border-l-rose-500 border border-outline-variant/10 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start mb-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
              Egresos Operacionales
            </p>
            <div className="bg-rose-100 text-rose-700 p-1.5 rounded-lg">
              <span className="material-symbols-outlined text-sm">receipt_long</span>
            </div>
          </div>
          <div>
            <h2 className="text-2xl font-black font-mono text-rose-700 tracking-tight">
              Bs. {resumenGeneral.egresosOperativos.toFixed(2)}
            </h2>
            <p className="text-[11px] font-semibold text-on-surface-variant mt-1.5">
              Costo compra repuestos: Bs. {resumenGeneral.costoMercaderiaTotal.toFixed(2)}
            </p>
          </div>
        </div>

        {/* 4. Vehículos Siendo Atendidos Ahora Mismo */}
        <div className="bg-surface-container-lowest p-6 rounded-2xl border-l-4 border-l-amber-500 border border-outline-variant/10 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start mb-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
              Atendidos Ahora Mismo
            </p>
            <div className="bg-amber-100 text-amber-800 p-1.5 rounded-lg">
              <span className="material-symbols-outlined text-sm">build_circle</span>
            </div>
          </div>
          <div>
            <h2 className="text-3xl font-black font-mono text-on-surface tracking-tight">
              {resumenGeneral.vehiculosEnAtencion.length}
            </h2>
            <p className="text-[11px] font-bold text-amber-700 mt-1.5">
              En bahía hoy • {resumenGeneral.vehiculosListosRecojo.length} listos p/ entrega
            </p>
          </div>
        </div>

        {/* 5. Vehículos Atendidos en el Mes */}
        <div className="bg-surface-container-lowest p-6 rounded-2xl border-l-4 border-l-indigo-600 border border-outline-variant/10 shadow-sm flex flex-col justify-between">
          <div className="flex justify-between items-start mb-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
              Atendidos en el Mes
            </p>
            <div className="bg-indigo-100 text-indigo-700 p-1.5 rounded-lg">
              <span className="material-symbols-outlined text-sm">calendar_month</span>
            </div>
          </div>
          <div>
            <h2 className="text-3xl font-black font-mono text-on-surface tracking-tight">
              {resumenGeneral.vehiculosMesTotal}
            </h2>
            <p className="text-[11px] font-semibold text-indigo-700 mt-1.5">
              {resumenGeneral.concluidosDelMes} concluidos en este mes
            </p>
          </div>
        </div>
      </div>

      {/* GRÁFICA INTERACTIVA FILTRABLE (DÍA, SEMANA, MES, AÑO) + DESGLOSE CONTABLE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
        {/* Gráfica Principal */}
        <div className="lg:col-span-8 bg-surface-container-lowest p-4 sm:p-7 rounded-3xl border border-outline-variant/10 shadow-sm flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="text-lg sm:text-xl font-black text-on-surface">
                Evolución de Ganancias, Ventas y Egresos
              </h3>
              <p className="text-xs text-on-surface-variant font-medium mt-0.5">
                Filtra el comportamiento financiero por día, semana, mes o año (toca o pasa el cursor sobre las barras para ver el detalle).
              </p>
            </div>

            {/* Selector de Periodo: Día | Semana | Mes | Año */}
            <div className="w-full sm:w-auto grid grid-cols-4 sm:inline-flex bg-surface-container-high p-1 rounded-xl border border-outline-variant/20 self-start">
              {(
                [
                  { id: 'dia', label: 'Día' },
                  { id: 'semana', label: 'Semana' },
                  { id: 'mes', label: 'Mes' },
                  { id: 'anio', label: 'Año' }
                ] as { id: PeriodoFiltro; label: string }[]
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setPeriodo(tab.id)
                    setActiveBarIdx(null)
                  }}
                  className={`px-2 sm:px-3.5 py-1.5 rounded-lg text-xs font-black transition-all text-center ${
                    periodo === tab.id
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Resumen rápido del periodo seleccionado */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 mb-6 bg-surface-container-low p-3.5 rounded-2xl border border-outline-variant/10">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-on-surface-variant">
                Facturado ({periodo === 'anio' ? 'Año' : periodo === 'dia' ? 'Hoy' : periodo === 'semana' ? '7 días' : 'Mes'})
              </p>
              <p className="text-base sm:text-lg font-mono font-black text-blue-800">
                Bs. {chartData.totFacturacion.toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-on-surface-variant">
                Costos + Egresos
              </p>
              <p className="text-base sm:text-lg font-mono font-black text-rose-700">
                Bs. {(chartData.totCostoRepuestos + chartData.totEgresos).toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-on-surface-variant">
                {esGananciaPeriodo ? 'Ganancia del Periodo' : 'Pérdida del Periodo'}
              </p>
              <p
                className={`text-base sm:text-lg font-mono font-black ${
                  esGananciaPeriodo ? 'text-emerald-700' : 'text-error'
                }`}
              >
                {esGananciaPeriodo ? '+' : ''}Bs. {chartData.totResultadoNeto.toFixed(2)}
              </p>
            </div>
          </div>

          {/* Área de Barras Comparativas */}
          <div className="relative h-64 pt-6 pb-2 flex items-end justify-between gap-2 sm:gap-4 border-b border-outline-variant/20">
            {chartData.buckets.map((b, idx) => {
              const ingresosH = Math.max(
                b.facturacionBruta > 0 ? 6 : 2,
                Math.round((b.facturacionBruta / chartData.maxScale) * 100)
              )
              const salidasTotales = b.costoRepuestos + b.egresosOperativos
              const salidasH = Math.max(
                salidasTotales > 0 ? 6 : 2,
                Math.round((salidasTotales / chartData.maxScale) * 100)
              )
              const isPositive = b.resultadoNeto >= 0
              const isSelected = activeBarIdx === idx

              return (
                <div
                  key={b.key}
                  onClick={() => setActiveBarIdx(isSelected ? null : idx)}
                  onMouseEnter={() => setActiveBarIdx(idx)}
                  onMouseLeave={() => setActiveBarIdx(null)}
                  className="flex-1 h-full flex flex-col justify-end items-center group relative cursor-pointer"
                >
                  {/* Tooltip Flotante */}
                  {isSelected && (
                    <div
                      className={`absolute -top-4 -translate-y-full z-20 bg-slate-900 text-white rounded-xl p-3 shadow-xl text-[11px] w-48 pointer-events-none ${
                        idx === 0
                          ? 'left-0'
                          : idx === chartData.buckets.length - 1
                            ? 'right-0'
                            : 'left-1/2 -translate-x-1/2'
                      }`}
                    >
                      <p className="font-black text-amber-300 mb-1">{b.sublabel}</p>
                      <div className="flex justify-between">
                        <span className="text-slate-300">Facturación:</span>
                        <span className="font-mono font-bold">Bs. {b.facturacionBruta.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-300">Costo Repuestos:</span>
                        <span className="font-mono font-bold">-Bs. {b.costoRepuestos.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-300">Gastos Operat.:</span>
                        <span className="font-mono font-bold">-Bs. {b.egresosOperativos.toFixed(2)}</span>
                      </div>
                      <div className="border-t border-slate-700 mt-1.5 pt-1 flex justify-between font-black">
                        <span>Neto:</span>
                        <span className={isPositive ? 'text-emerald-400 font-mono' : 'text-rose-400 font-mono'}>
                          {isPositive ? '+' : ''}Bs. {b.resultadoNeto.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Etiqueta de Neto arriba de las barras */}
                  {(b.facturacionBruta > 0 || salidasTotales > 0) && (
                    <span
                      className={`text-[10px] font-mono font-black mb-1 hidden sm:block ${
                        isPositive ? 'text-emerald-700' : 'text-error'
                      }`}
                    >
                      {isPositive ? '+' : ''}
                      {b.resultadoNeto.toFixed(0)}
                    </span>
                  )}

                  {/* Par de barras: Facturación vs Costos+Gastos */}
                  <div className="w-full max-w-[44px] h-[82%] flex items-end justify-center gap-1">
                    <div
                      style={{ height: `${ingresosH}%` }}
                      className="w-1/2 bg-emerald-600 group-hover:bg-emerald-500 rounded-t-md transition-all"
                      title={`Facturación: Bs. ${b.facturacionBruta.toFixed(2)}`}
                    />
                    <div
                      style={{ height: `${salidasH}%` }}
                      className="w-1/2 bg-rose-400 group-hover:bg-rose-500 rounded-t-md transition-all"
                      title={`Costos + Egresos: Bs. ${salidasTotales.toFixed(2)}`}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Etiquetas eje X + Leyenda */}
          <div className="pt-3 space-y-3">
            <div className="flex justify-between gap-2 text-center">
              {chartData.buckets.map(b => (
                <div key={b.key} className="flex-1 text-[10px] font-black text-on-surface-variant truncate">
                  {b.label}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-bold text-on-surface-variant pt-1">
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-emerald-600 inline-block" />
                Ingresos (Servicios + Ventas POS)
              </span>
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-rose-400 inline-block" />
                Salidas (Costo Repuestos + Gastos Operativos)
              </span>
            </div>
          </div>
        </div>

        {/* Desglose Contable de Ganancias por Línea */}
        <div className="lg:col-span-4 bg-surface-container-lowest p-4 sm:p-7 rounded-3xl border border-outline-variant/10 shadow-sm flex flex-col justify-between space-y-6">
          <div>
            <h3 className="text-xl font-black text-on-surface mb-1">
              Estado de Ganancias y Pérdidas
            </h3>
            <p className="text-xs text-on-surface-variant font-medium">
              Rentabilidad real separando mano de obra, margen de repuestos y gastos fijos.
            </p>

            <div className="mt-5 space-y-3">
              <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/10 flex items-center justify-between">
                <div>
                  <p className="text-xs font-black text-on-surface">1. Servicios / Mano de Obra</p>
                  <p className="text-[10px] text-on-surface-variant">
                    {resumenGeneral.ordenesFacturadasCount} órdenes liquidadas
                  </p>
                </div>
                <span className="font-mono font-black text-sm text-emerald-700">
                  +Bs. {resumenGeneral.ingresosManoObra.toFixed(2)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/10 flex items-center justify-between">
                <div>
                  <p className="text-xs font-black text-on-surface">2. Margen Repuestos en Taller</p>
                  <p className="text-[10px] text-on-surface-variant">
                    Venta Bs. {resumenGeneral.ingresosRepuestosOrden.toFixed(0)} − Compra Bs. {resumenGeneral.costoRepuestosOrden.toFixed(0)}
                  </p>
                </div>
                <span
                  className={`font-mono font-black text-sm ${
                    resumenGeneral.gananciaRepuestosOrden >= 0 ? 'text-emerald-700' : 'text-error'
                  }`}
                >
                  {resumenGeneral.gananciaRepuestosOrden >= 0 ? '+' : ''}Bs.{' '}
                  {resumenGeneral.gananciaRepuestosOrden.toFixed(2)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/10 flex items-center justify-between">
                <div>
                  <p className="text-xs font-black text-on-surface">3. Margen Ventas Caja POS</p>
                  <p className="text-[10px] text-on-surface-variant">
                    {resumenGeneral.ventasPOSCount} notas • Venta Bs. {resumenGeneral.facturacionPOS.toFixed(0)} − Compra Bs. {resumenGeneral.costoVentasPOS.toFixed(0)}
                  </p>
                </div>
                <span
                  className={`font-mono font-black text-sm ${
                    resumenGeneral.gananciaVentasPOS >= 0 ? 'text-emerald-700' : 'text-error'
                  }`}
                >
                  {resumenGeneral.gananciaVentasPOS >= 0 ? '+' : ''}Bs.{' '}
                  {resumenGeneral.gananciaVentasPOS.toFixed(2)}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/60 flex items-center justify-between">
                <div>
                  <p className="text-xs font-black text-rose-900">4. Gastos Operativos</p>
                  <p className="text-[10px] text-rose-700">Alquiler, servicios básicos, caja chica</p>
                </div>
                <span className="font-mono font-black text-sm text-rose-700">
                  -Bs. {resumenGeneral.egresosOperativos.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          <div
            className={`p-4 rounded-2xl border-2 flex items-center justify-between ${
              esGananciaGlobal
                ? 'bg-emerald-600 text-white border-emerald-700'
                : 'bg-error text-white border-red-800'
            }`}
          >
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest opacity-90">
                Resultado Consolidado
              </p>
              <p className="text-xs font-bold opacity-95">
                {esGananciaGlobal ? 'Operación Rentable' : 'Balance en Déficit'}
              </p>
            </div>
            <span className="text-2xl font-mono font-black">
              {esGananciaGlobal ? '+' : ''}Bs. {resumenGeneral.utilidadNeta.toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {/* FILA INFERIOR: VEHÍCULOS SIENDO ATENDIDOS EN VIVO + ALERTAS DE BÓVEDA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
        {/* Vehículos en Atención en el Momento */}
        <div className="lg:col-span-7 bg-surface-container-lowest p-4 sm:p-6 rounded-3xl border border-outline-variant/10 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-lg font-black text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-amber-600">car_repair</span>
                Vehículos Siendo Atendidos en este Momento
              </h3>
              <p className="text-xs text-on-surface-variant">
                Unidades activas en revisión o reparación dentro de bahía.
              </p>
            </div>
            <Link
              href="/admin/ordenes"
              className="text-xs font-black text-primary hover:underline flex items-center gap-1"
            >
              Ir al Kanban
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </Link>
          </div>

          {resumenGeneral.vehiculosEnAtencion.length === 0 ? (
            <div className="p-8 text-center bg-surface-container-low rounded-2xl border border-outline-variant/10">
              <p className="text-sm font-bold text-outline">
                No hay vehículos en revisión o reparación activa en este instante.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-outline-variant/10">
              {resumenGeneral.vehiculosEnAtencion.slice(0, 6).map(v => (
                <div key={v.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-lg">
                        {v.tipo_vehiculo === 'moto' ? 'two_wheeler' : 'directions_car'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="font-mono font-black text-sm text-on-surface">{v.placa}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                            v.estado === 'revision'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {v.estado === 'revision' ? 'En Revisión' : 'En Reparación'}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant truncate">
                        {v.cliente_nombre}
                        {rol === 'admin' && v.talleres?.nombre ? ` • ${v.talleres.nombre}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-12 sm:pl-0">
                    <span className="font-mono font-black text-xs text-on-surface">
                      Bs. {Number(v.total_calculado || 0).toFixed(2)}
                    </span>
                    <Link
                      href={`/admin/ordenes/${v.id}`}
                      className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-primary hover:text-on-primary text-xs font-black transition-colors"
                    >
                      Abrir
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Alertas de Stock Bajo en Bóveda con acceso directo a Reabastecer */}
        <div className="lg:col-span-5 bg-surface-container-lowest p-4 sm:p-6 rounded-3xl border border-outline-variant/10 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-lg font-black text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-rose-600">inventory_2</span>
                Alertas de Bóveda (Stock Crítico)
              </h3>
              <p className="text-xs text-on-surface-variant">
                Repuestos con 5 o menos unidades para reabastecer.
              </p>
            </div>
            {(rol === 'admin' || rol === 'jefe') && (
              <Link
                href="/admin/inventario"
                className="text-xs font-black text-emerald-700 hover:underline flex items-center gap-1"
              >
                + Sumar Stock
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </Link>
            )}
          </div>

          {stockCritico.length === 0 ? (
            <div className="p-8 text-center bg-emerald-50/50 rounded-2xl border border-emerald-200/50">
              <p className="text-sm font-bold text-emerald-800">
                Todos los repuestos superan el umbral mínimo de seguridad.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-outline-variant/10">
              {stockCritico.map(item => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-on-surface truncate">{item.nombre_pieza}</p>
                    <p className="text-[10px] text-on-surface-variant font-mono">
                      Compra: Bs. {Number(item.precio_compra || 0).toFixed(2)} • Venta: Bs.{' '}
                      {Number(item.precio_venta || 0).toFixed(2)}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-black shrink-0 ${
                      Number(item.cantidad_stock) <= 0
                        ? 'bg-red-100 text-red-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {item.cantidad_stock} uds
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
