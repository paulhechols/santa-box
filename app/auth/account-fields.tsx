'use client'

import { useState } from 'react'

export function PasswordField({ label = 'Password', name = 'password', placeholder, isNew = false }: {
  label?: string
  name?: string
  placeholder: string
  isNew?: boolean
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="field-group">
      <label htmlFor={name}>{label}</label>
      <div className="account-password">
        <input id={name} type={visible ? 'text' : 'password'} name={name} placeholder={placeholder}
          autoComplete={isNew ? 'new-password' : 'current-password'} minLength={isNew ? 8 : undefined}
          maxLength={isNew ? 72 : undefined} required />
        <button type="button" aria-controls={name} aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          onClick={() => setVisible((value) => !value)}>{visible ? 'Hide' : 'Show'}</button>
      </div>
    </div>
  )
}
