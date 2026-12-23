'use client'

import { useState, type FormEvent } from 'react'
import type { PayoutProfileData, SitesSaleRecord } from '@/lib/checkout/sites-checkout'

const PERU_BANKS = ['BCP', 'BBVA', 'Interbank', 'Scotiabank', 'BanBif', 'Banco Pichincha', 'Otro']

function formatMoney(cents: number, currency: string): string {
  const prefix = currency === 'PEN' ? 'S/ ' : 'USD '
  return (
    prefix +
    (cents / 100).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  )
}

export function PayoutAccountCard() {
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)

  const [profile, setProfile] = useState<PayoutProfileData | null>(null)
  const [sales, setSales] = useState<SitesSaleRecord[]>([])

  const [payoutMethod, setPayoutMethod] = useState<'bank_transfer' | 'yape_plin'>('bank_transfer')
  const [bankName, setBankName] = useState('BCP')
  const [accountNumber, setAccountNumber] = useState('')
  const [cci, setCci] = useState('')
  const [walletPhone, setWalletPhone] = useState('')
  const [holderName, setHolderName] = useState('')
  const [docType, setDocType] = useState<'DNI' | 'RUC' | 'CE' | 'PASAPORTE'>('DNI')
  const [docNumber, setDocNumber] = useState('')

  async function loadPayoutData() {
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/studio/payout-profile', { cache: 'no-store' })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        profile?: PayoutProfileData | null
        sales?: SitesSaleRecord[]
        error?: string
      }
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'No pudimos cargar tu cuenta de cobro.')
      }
      setLoaded(true)
      setProfile(data.profile ?? null)
      setSales(Array.isArray(data.sales) ? data.sales : [])
      if (data.profile) {
        setPayoutMethod(data.profile.payout_method)
        setBankName(data.profile.bank_name || 'BCP')
        setAccountNumber(data.profile.account_number || '')
        setCci(data.profile.cci || '')
        setWalletPhone(data.profile.wallet_phone || '')
        setHolderName(data.profile.account_holder_name || '')
        setDocType(data.profile.document_type || 'DNI')
        setDocNumber(data.profile.document_number || '')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando cobros.')
    } finally {
      setLoading(false)
    }
  }

  function handleToggle() {
    const next = !open
    setOpen(next)
    if (next && !loaded) {
      void loadPayoutData()
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    setSavedMsg(null)
    try {
      const res = await fetch('/api/studio/payout-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payout_method: payoutMethod,
          bank_name: bankName,
          account_number: accountNumber,
          cci,
          wallet_phone: walletPhone,
          account_holder_name: holderName,
          document_type: docType,
          document_number: docNumber,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        profile?: PayoutProfileData | null
        sales?: SitesSaleRecord[]
        error?: string
      }
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'No pudimos guardar tus datos bancarios.')
      }
      setProfile(data.profile ?? null)
      if (Array.isArray(data.sales)) setSales(data.sales)
      setSavedMsg('Cuenta guardada. Tus próximas liquidaciones irán a esta cuenta.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando tu cuenta.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      aria-label="Cobros y cuenta bancaria"
      className="mt-8 rounded-2xl border border-[#E4E4E7] bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-lg font-normal text-[#0E0706]">
              Pagos y cuenta de cobro
            </h2>
            {loaded && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  profile
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {profile ? 'Cuenta configurada' : 'Pendiente (ya puedes vender)'}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#58585F]">
            Quadro procesa tarjeta (MercadoPago) y PayPal directo en tus obras con precio. Comisión Quadro:{' '}
            <strong className="text-[#0E0706]">15%</strong> · Tú recibes el{' '}
            <strong className="text-[#0E0706]">85% neto</strong> en tu cuenta (logística Lima aparte).
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggle}
          className="rounded-xl border border-[#D4D4D8] bg-[#FAFAF8] px-3.5 py-2 text-xs font-medium text-[#0E0706] transition hover:border-[#0E0706]"
        >
          {open ? 'Ocultar' : 'Configurar cuenta / Ver ventas'}
        </button>
      </div>

      {open && (
        <div className="mt-5 border-t border-[#E4E4E7] pt-5">
          {loading ? (
            <p className="text-xs text-[#58585F]">Cargando datos de cobro y ventas…</p>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <form onSubmit={handleSave} className="space-y-3.5">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#58585F]">
                  Dónde recibir tus transferencias
                </p>

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                  >
                    {error}
                  </div>
                )}

                {savedMsg && (
                  <div
                    role="status"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
                  >
                    {savedMsg}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPayoutMethod('bank_transfer')}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      payoutMethod === 'bank_transfer'
                        ? 'border-[#0E0706] bg-[#0E0706] text-white'
                        : 'border-[#D4D4D8] bg-white text-[#0E0706]'
                    }`}
                  >
                    Cuenta bancaria / CCI
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayoutMethod('yape_plin')}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      payoutMethod === 'yape_plin'
                        ? 'border-[#0E0706] bg-[#0E0706] text-white'
                        : 'border-[#D4D4D8] bg-white text-[#0E0706]'
                    }`}
                  >
                    Yape / Plin
                  </button>
                </div>

                {payoutMethod === 'bank_transfer' ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#0E0706]">Banco</label>
                      <select
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className="w-full rounded-lg border border-[#D4D4D8] bg-white px-3 py-2 text-xs text-[#0E0706]"
                      >
                        {PERU_BANKS.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#0E0706]">
                        Número de cuenta
                      </label>
                      <input
                        type="text"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="Ej. 191-12345678-0-90"
                        className="w-full rounded-lg border border-[#D4D4D8] bg-white px-3 py-2 text-xs text-[#0E0706]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-[#0E0706]">
                        CCI (20 dígitos)
                      </label>
                      <input
                        type="text"
                        value={cci}
                        onChange={(e) => setCci(e.target.value)}
                        placeholder="002191..."
                        className="w-full rounded-lg border border-[#D4D4D8] bg-white px-3 py-2 text-xs text-[#0E0706]"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#0E0706]">
                      Celular Yape / Plin
                    </label>
                    <input
                      type="tel"
                      required
                      value={walletPhone}
                      onChange={(e) => setWalletPhone(e.target.value)}
                      placeholder="+51 999 888 777"
                      className="w-full rounded-lg border border-[#D4D4D8] bg-white px-3 py-2 text-xs text-[#0E0706]"
                    />
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-medium text-[#0E0706]">
                      Nombre del titular
                    </label>
                    <input
                      type="text"
                      required
                      value={holderName}
                      onChange={(e) => setHolderName(e.target.value)}
                      placeholder="Nombre completo como figura en el banco"
                      className="w-full rounded-lg border border-[#D4D4D8] bg-white px-3 py-2 text-xs text-[#0E0706]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#0E0706]">Tipo</label>
                    <select
                      value={docType}
                      onChange={(e) =>
                        setDocType(e.target.value as 'DNI' | 'RUC' | 'CE' | 'PASAPORTE')
                      }
                      className="w-full rounded-lg border border-[#D4D4D8] bg-white px-3 py-2 text-xs text-[#0E0706]"
                    >
                      <option value="DNI">DNI</option>
                      <option value="RUC">RUC</option>
                      <option value="CE">CE</option>
                      <option value="PASAPORTE">Pasaporte</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-[#0E0706]">
                      Número de documento
                    </label>
                    <input
                      type="text"
                      required
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value)}
                      placeholder="Ej. 45678901"
                      className="w-full rounded-lg border border-[#D4D4D8] bg-white px-3 py-2 text-xs text-[#0E0706]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#0E0706] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2A2422] disabled:opacity-60"
                >
                  {saving ? 'Guardando…' : 'Guardar cuenta de cobro'}
                </button>
              </form>

              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#58585F]">
                  Ventas recientes desde tus sitios ({sales.length})
                </p>
                {sales.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D4D4D8] bg-[#FAFAF8] p-5 text-xs text-[#58585F]">
                    Aún no tienes ventas procesadas desde tu web. Apenas un coleccionista pague una obra con precio, aparecerá aquí tu liquidación neta (85%).
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {sales.map((s) => (
                      <li
                        key={s.order_id}
                        className="rounded-xl border border-[#E4E4E7] bg-[#FAFAF8] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-[#0E0706]">
                            #QD-{s.order_id} · {s.artwork_title}
                          </strong>
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            {s.payout_status === 'PAID_OUT' ? 'Transferido' : 'Por liquidar'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#58585F]">
                          Comprador: {s.buyer_name} · Obra:{' '}
                          {formatMoney(s.artwork_price_cents, s.currency)} · Fee 15%: -
                          {formatMoney(s.platform_fee_cents, s.currency)}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-[#0E0706]">
                          Neto a recibir: {formatMoney(s.artist_net_payout_cents, s.currency)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
