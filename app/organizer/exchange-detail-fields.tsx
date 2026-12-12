import type { ExchangeSettings } from '@/lib/exchange-details'
import { LocalTimeZoneInput, ScheduleInput } from './new/schedule-input'

export function ExchangeDetailFields({ details, creating = false }: { details?: ExchangeSettings; creating?: boolean }) {
  return (
    <>
      <label>Name<input name="name" required maxLength={100} defaultValue={details?.name} /></label>
      {creating && <p className="optional-exchange-details">Optional details shown to Gift Givers</p>}
      <label>Gift budget per person (USD)
        <input name="budget" type="number" min={0} max={100_000} step="0.01" placeholder="100.00"
          defaultValue={details?.budget_cents === undefined ? undefined : details.budget_cents / 100} />
      </label>
      <div className="settings-dates">
        <ScheduleInput name="date" label="Exchange date" initialValue={details?.event_date} />
        <ScheduleInput name="time" label="Time" initialValue={details?.event_time?.slice(0, 5)} />
        <LocalTimeZoneInput initialValue={details?.time_zone} detectOnMount={creating} />
      </div>
      <datalist id="exchange-zones">
        {[...Intl.supportedValuesOf('timeZone'), 'UTC'].map((zone) => <option key={zone} value={zone} />)}
      </datalist>
      <label>Location or meeting link<input name="location" maxLength={300} defaultValue={details?.location} /></label>
      <label>Notes for Gift Givers<textarea name="notes" maxLength={2000} rows={3} defaultValue={details?.notes} /></label>
    </>
  )
}
