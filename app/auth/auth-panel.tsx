import { SiteHeader } from '@/app/site-header'

export function AuthPanel({ title, message, success, children }: {
  title: string
  message?: string
  success?: boolean
  children: React.ReactNode
}) {
  return (
    <>
      <SiteHeader />
      <main className="wishlist-page account-page">
        <section className="panel account-panel">
          <h1>{title}</h1>
          {message && <p className={`notice ${success ? 'notice-success' : 'notice-error'}`} role="status">{message}</p>}
          {children}
        </section>
      </main>
    </>
  )
}

export async function authNotice(
  searchParams: Promise<{ notice?: string }>, messages: Record<string, string>,
) {
  const { notice } = await searchParams
  if (notice === 'setup') return 'Email sign-in is unavailable right now. Please try again later.'
  return notice && Object.hasOwn(messages, notice) ? messages[notice] : undefined
}
