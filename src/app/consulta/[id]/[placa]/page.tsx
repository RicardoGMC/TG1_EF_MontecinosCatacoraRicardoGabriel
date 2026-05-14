import { supabase } from '@/lib/supabase'
import ConsultaDashboard from '@/components/ConsultaDashboard'

export default async function ConsultaPage(props: { params: Promise<{ id: string, placa: string }> }) {
  const { id, placa } = await props.params

  const { data: orderData, error } = await supabase.rpc('get_order_by_placa_and_id', {
    p_id: id,
    p_placa: placa
  })

  if (error || !orderData) {
    return (
      <div className="container" style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>
        <h2>No se pudo encontrar la orden o no tienes acceso.</h2>
      </div>
    )
  }

  return <ConsultaDashboard orderData={orderData} />
}
