import Link from 'next/link'
import { SiteHeader } from '@/app/site-header'
import { requireOrganizerAccount } from '@/lib/supabase'
import { ExchangeDetailFields } from '../exchange-detail-fields'
import { CreateForm } from './create-form'

export const dynamic = 'force-dynamic'

export default async function NewExchange() {
  const organizer = await requireOrganizerAccount()
  return (
    <>
      <SiteHeader organizer={organizer.user_metadata} />
      <main className="organizer-page exchange-setup">
        <Link href="/organizer" className="organizer-back"><span aria-hidden="true">← </span>Your exchanges</Link>
        <h1>Create a Gift Exchange</h1>
        <p className="settings-intro">Give your exchange a name and add any details you want to share with Gift Givers.</p>
        <CreateForm><ExchangeDetailFields creating /></CreateForm>
      </main>
    </>
  )
}
