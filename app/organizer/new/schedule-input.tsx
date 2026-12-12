'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { displayExchangeDate, displayExchangeTime, normalizeExchangeDate, normalizeExchangeTime } from '@/lib/exchange-schedule'

const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const monthTitle = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' })
const fullDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'full' })
const times = Array.from({ length: 48 }, (_, index) =>
  String(Math.floor(index / 2)).padStart(2, '0') + (index % 2 ? ':30' : ':00'),
)

function dateValue(date: Date) {
  return [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

export function ScheduleInput({ name, label, required = false, initialValue = '' }: {
  name: 'date' | 'time' | 'reminder'
  label: string
  required?: boolean
  initialValue?: string
}) {
  const isTime = name === 'time'
  const normalize = isTime ? normalizeExchangeTime : normalizeExchangeDate
  const display = isTime ? displayExchangeTime : displayExchangeDate
  const inputId = useId()
  const popupId = useId()
  const field = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [value, setValue] = useState(() => {
    const iso = normalize(initialValue)
    return iso ? display(iso) : initialValue
  })
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState({ year: 2000, index: 0 })
  const message = isTime ? 'Enter a time like 7:30 PM.' : 'Enter a date like 12/10/26.'
  const selected = normalize(value.trim())
  const monthStart = new Date(month.year, month.index, 1)
  const monthLength = new Date(month.year, month.index + 1, 0).getDate()

  useEffect(() => {
    if (!open) return
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !field.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  function showPicker() {
    if (open) {
      setOpen(false)
      return
    }
    const date = selected && !isTime ? new Date(selected + 'T12:00:00') : new Date()
    setMonth({ year: date.getFullYear(), index: date.getMonth() })
    setOpen(true)
  }

  function moveMonth(offset: number) {
    const date = new Date(month.year, month.index + offset, 1)
    setMonth({ year: date.getFullYear(), index: date.getMonth() })
  }

  function choose(iso: string) {
    setValue(iso ? display(iso) : '')
    input.current?.setCustomValidity('')
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div className="schedule-field" ref={field}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault()
          setOpen(false)
          trigger.current?.focus()
        }
      }}>
      <label htmlFor={inputId}>{label}</label>
      <div className="schedule-control">
        <input id={inputId} ref={input} name={name} value={value} required={required}
          placeholder={isTime ? 'HH:MM AM/PM' : 'MM/DD/YYYY'}
          autoComplete="off" spellCheck={false} maxLength={16}
          onChange={(event) => {
            const next = event.target.value
            setValue(next)
            event.target.setCustomValidity(next.trim() && !normalize(next.trim()) ? message : '')
          }}
          onBlur={() => { if (selected) setValue(display(selected)) }} />
        <button type="button" ref={trigger} className="schedule-trigger" aria-label={`Choose ${label.toLowerCase()}`}
          aria-expanded={open} aria-controls={open ? popupId : undefined} onClick={showPicker}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
            {isTime ? <><circle cx="12" cy="12" r="9" /><path d="M12 7v5h4" /></> :
              <><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 3v4m8-4v4M4 10h16m-12 4h.01m4 0h.01m4 0h.01m-8 3h.01m4 0h.01" /></>}
          </svg>
        </button>
        {open && <div id={popupId} className={`schedule-popup ${isTime ? 'schedule-time' : 'schedule-calendar'}`} role="group" aria-label={`Choose ${label.toLowerCase()}`}>
          {isTime ? <>
            {times.map((time) => <button type="button" key={time} aria-pressed={selected === time}
              onClick={() => choose(time)}>{display(time)}</button>)}
            <button type="button" onClick={() => choose('')}>Clear time</button>
          </> : <>
            <div className="schedule-month">
              <button type="button" aria-label="Previous month" disabled={month.year === 1000 && month.index === 0} onClick={() => moveMonth(-1)}>‹</button>
              <strong aria-live="polite">{monthTitle.format(monthStart)}</strong>
              <button type="button" aria-label="Next month" disabled={month.year === 9999 && month.index === 11} onClick={() => moveMonth(1)}>›</button>
            </div>
            <div className="schedule-days">
              {days.map((day) => <span key={day} aria-hidden="true">{day}</span>)}
              {Array.from({ length: monthStart.getDay() }, (_, index) => <span key={`blank-${index}`} />)}
              {Array.from({ length: monthLength }, (_, index) => {
                const date = new Date(month.year, month.index, index + 1)
                const iso = dateValue(date)
                return <button type="button" key={iso} aria-label={fullDate.format(date)}
                  aria-pressed={selected === iso} onClick={() => choose(iso)}>{index + 1}</button>
              })}
            </div>
            <div className="schedule-month">
              <button type="button" onClick={() => choose('')}>Clear</button>
              <button type="button" onClick={() => choose(dateValue(new Date()))}>Today</button>
            </div>
          </>}
        </div>}
      </div>
    </div>
  )
}

export function LocalTimeZoneInput({ initialValue, detectOnMount }: {
  initialValue?: string
  detectOnMount: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const edited = useRef(false)

  function useDeviceZone() {
    if (!input.current) return
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (zone) input.current.value = zone
  }

  useEffect(() => {
    if (detectOnMount && !input.current?.value && !edited.current) useDeviceZone()
  }, [detectOnMount])

  return (
    <div className="exchange-zone">
      <label htmlFor="exchange-zone">Time zone (optional)</label>
      <input id="exchange-zone" ref={input} name="zone" list="exchange-zones" defaultValue={initialValue}
        placeholder={detectOnMount ? 'e.g. America/Chicago' : undefined} autoComplete="off"
        autoCapitalize="none" spellCheck={false} onChange={() => { edited.current = true }} />
      {!detectOnMount && (
        <button type="button" className="exchange-zone-autofill" onClick={useDeviceZone}>Use my time zone</button>
      )}
    </div>
  )
}
