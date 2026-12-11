'use client'

export function MatchFields({ roster, initialTarget, label }: {
  roster: { id: string; name: string }[]
  initialTarget: string
  label: string
}) {
  return (
    <>
      <label>{label}
        <select name="target" defaultValue={initialTarget} required>
          <option value="">Select a Gift Giver</option>
          {roster.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <div className="draw-review-actions">
        <button name="intent" value="confirm">Confirm person</button>
        <button type="button" className="draw-review-link" onClick={(event) => {
          event.currentTarget.form?.reset()
          const disclosure = event.currentTarget.closest('details')
          if (disclosure) {
            disclosure.open = false
            disclosure.querySelector('summary')?.focus()
          }
        }}>Cancel</button>
      </div>
    </>
  )
}
