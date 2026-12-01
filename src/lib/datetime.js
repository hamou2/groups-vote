function zoneOffsetMs(utcMs, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs));

  const values = {};
  parts.forEach((part) => {
    if (part.type !== 'literal') values[part.type] = part.value;
  });

  const asUtc = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour) % 24,
    Number(values.minute),
    Number(values.second)
  );
  return asUtc - utcMs;
}

export function detectTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
  } catch (error) {
    return 'Africa/Cairo';
  }
}

/** Converts a "YYYY-MM-DDTHH:mm" wall-clock value in the given time zone to an ISO instant. */
export function zonedInputToIso(value, timeZone) {
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return '';
  const zone = timeZone || 'Africa/Cairo';
  const [datePart, timePart] = value.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.slice(0, 5).split(':').map(Number);
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  let guess = wallAsUtc;
  try {
    for (let i = 0; i < 2; i += 1) {
      guess = wallAsUtc - zoneOffsetMs(guess, zone);
    }
  } catch (error) {
    return new Date(wallAsUtc).toISOString();
  }
  return new Date(guess).toISOString();
}

/** Converts an ISO instant to a "YYYY-MM-DDTHH:mm" value in the given time zone. */
export function isoToZonedInput(iso, timeZone) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const zone = timeZone || 'Africa/Cairo';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(date);
    const values = {};
    parts.forEach((part) => {
      if (part.type !== 'literal') values[part.type] = part.value;
    });
    const hour = String(Number(values.hour) % 24).padStart(2, '0');
    return `${values.year}-${values.month}-${values.day}T${hour}:${values.minute}`;
  } catch (error) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
}