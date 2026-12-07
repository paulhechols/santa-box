'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { deleteExchange, renameExchange } from '@/app/actions'

export function ExchangeMenu({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const rename = useRef<HTMLDialogElement>(null)
  const remove = useRef<HTMLDialogElement>(null)

  function show(dialog: HTMLDialogElement | null) {
    dialog?.querySelector('form')?.reset()
    setOpen(false)
    dialog?.showModal()
  }

  return (
    <div className="exchange-menu" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        setOpen(false)
        trigger.current?.focus()
      }
    }}>
      <button ref={trigger} type="button" className="exchange-menu-toggle" aria-label={`Actions for ${name}`}
        aria-expanded={open} aria-controls={`actions-${id}`} onClick={() => setOpen(!open)}>
        <img src="/brand/more-actions.svg" width={18} height={18} alt="" />
      </button>
      <div id={`actions-${id}`} className="exchange-menu-options" hidden={!open}>
        <Link href={`/organizer/${id}/settings`} onClick={() => setOpen(false)}>Exchange settings</Link>
        <button type="button" onClick={() => show(rename.current)}>
          <img src="/brand/rename-exchange.svg" width={16} height={16} alt="" /> Rename exchange
        </button>
        <button type="button" onClick={() => show(remove.current)}>
          <img src="/brand/delete-exchange.svg" width={16} height={16} alt="" /> Delete exchange
        </button>
      </div>
      <dialog ref={rename} className="exchange-dialog" aria-labelledby={`rename-${id}`} onClose={() => trigger.current?.focus()}>
        <h2 id={`rename-${id}`}>Rename exchange</h2>
        <p>Update the name that appears on the invitation and wishlist.</p>
        <form action={renameExchange.bind(null, id)}>
          <label>Exchange name<input name="name" defaultValue={name} maxLength={100} required autoFocus /></label>
          <div className="exchange-dialog-actions">
            <button className="secondary" type="button" onClick={() => rename.current?.close()}>Cancel</button>
            <button>Save changes</button>
          </div>
        </form>
      </dialog>
      <dialog ref={remove} className="exchange-dialog" aria-labelledby={`delete-${id}`}
        aria-describedby={`delete-description-${id}`} onClose={() => trigger.current?.focus()}>
        <span className="exchange-delete-icon"><img src="/brand/delete-exchange.svg" width={18} height={18} alt="" /></span>
        <h2 id={`delete-${id}`}>Delete this exchange?</h2>
        <p id={`delete-description-${id}`}>
          Deleting “{name}” is permanent. The invitation and private wishlist links will stop working.
        </p>
        <form action={deleteExchange.bind(null, id)} className="exchange-dialog-actions">
          <button className="secondary" type="button" autoFocus onClick={() => remove.current?.close()}>Cancel</button>
          <button>Delete exchange</button>
        </form>
      </dialog>
    </div>
  )
}
