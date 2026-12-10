export function ExclusionFields({ partner, others, withinOptionalSection = false }: {
  partner?: string
  others?: string[]
  withinOptionalSection?: boolean
}) {
  const optional = withinOptionalSection ? '' : ' (optional)'
  const placeholder = withinOptionalSection ? 'Full name' : undefined
  return (
    <>
      <div className="field-group">
        <label>Spouse or partner{optional}
          <input name="partner" maxLength={80} defaultValue={partner} placeholder={placeholder} aria-describedby="partner-hint" />
        </label>
        <small id="partner-hint">You and your partner won’t draw each other.</small>
      </div>
      <div className="field-group">
        <label>Other people I shouldn’t draw{optional}
          <textarea name="other_exclusions" rows={2} maxLength={809} defaultValue={others?.join('\n')} placeholder={placeholder} aria-describedby="others-hint" />
        </label>
        <small id="others-hint">One name per line, up to 10. Full names help.</small>
      </div>
    </>
  )
}
