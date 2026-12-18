import config from './data/config';

const tz = config.timezone;

export const fmtDate = (iso, opts = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Date(iso).toLocaleDateString('en-GB', { timeZone: tz, ...opts });

export const fmtTime = (iso) =>
  new Date(iso).toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });

// What guests read as the time: a fixed phrase like "After Isha" when the event has one, else the clock time.
export const timeLabel = (ev) => ev.timeText || `${fmtTime(ev.start)} onwards`;

export const mapsHref = (v) =>
  v.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.name} ${v.address}`)}`;

// iPhone, iPad and Mac: these offer a choice between Apple Maps and Google Maps.
export const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

// Apple Maps link for a venue: its own `appleMapsUrl` from config.js if set, else a pin from `lat`/`lng`, else a name + address search.
export const appleMapsHref = (v) =>
  v.appleMapsUrl ||
  (v.lat != null && v.lng != null
    ? `https://maps.apple.com/?ll=${v.lat},${v.lng}&q=${encodeURIComponent(v.name)}`
    : `https://maps.apple.com/?q=${encodeURIComponent(`${v.name} ${v.address}`)}`);

const icsDate = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s) => s.replace(/[,;]/g, '\\$&');

// Wall-clock time in the invitation's timezone as an iCalendar local time (e.g. 20261230T213000).
const icsLocal = (d) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(d).map((x) => [x.type, x.value])
  );
  return `${p.year}${p.month}${p.day}T${p.hour}${p.minute}${p.second}`;
};

// UTC offset of the invitation's timezone at `d`, as +HHMM / -HHMM.
const tzOffset = (d) => {
  const local = icsLocal(d);
  const asUtc = Date.UTC(+local.slice(0, 4), +local.slice(4, 6) - 1, +local.slice(6, 8), +local.slice(9, 11), +local.slice(11, 13), +local.slice(13, 15));
  const mins = Math.round((asUtc - d.getTime()) / 60000);
  const sign = mins < 0 ? '-' : '+';
  const a = Math.abs(mins);
  return `${sign}${String(Math.floor(a / 60)).padStart(2, '0')}${String(a % 60).padStart(2, '0')}`;
};

export function downloadIcs(ev) {
  const title = `${ev.name}: ${config.couple.groom} & ${config.couple.bride}`;
  // one pop-up reminder per entry in config.calendarAlerts (hours before the start)
  const alarms = (config.calendarAlerts || []).flatMap((h) => [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(`${ev.name} starts in ${h} hour${h === 1 ? '' : 's'}`)}`,
    `TRIGGER:-PT${h}H`,
    'END:VALARM',
  ]);
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Invitation//EN',
    // The times are written in the invitation's own timezone (not UTC), so calendars show them as local time, not "GMT".
    'BEGIN:VTIMEZONE',
    `TZID:${tz}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    `TZOFFSETFROM:${tzOffset(new Date(ev.start))}`,
    `TZOFFSETTO:${tzOffset(new Date(ev.start))}`,
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${ev.key}-${icsDate(new Date(ev.start))}@invitation`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART;TZID=${tz}:${icsLocal(new Date(ev.start))}`,
    `DTEND;TZID=${tz}:${icsLocal(new Date(ev.end))}`,
    `SUMMARY:${esc(title)}`,
    `LOCATION:${esc(`${ev.venue.name}, ${ev.venue.address}`)}`,
    `DESCRIPTION:${esc(`${ev.name}${ev.timeText ? ` (${ev.timeText})` : ''} at ${ev.venue.name}.\\nDirections: ${mapsHref(ev.venue)}`)}`,
    ...alarms,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `${ev.key}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function gcalHref(ev) {
  const d = (x) => icsDate(new Date(x));
  const title = `${ev.name}: ${config.couple.groom} & ${config.couple.bride}`;
  return (
    'https://calendar.google.com/calendar/render?action=TEMPLATE' +
    `&text=${encodeURIComponent(title)}` +
    `&dates=${d(ev.start)}/${d(ev.end)}` +
    `&ctz=${encodeURIComponent(tz)}` + // show the event in the invitation's timezone
    `&location=${encodeURIComponent(`${ev.venue.name}, ${ev.venue.address}`)}` +
    `&details=${encodeURIComponent(`${ev.name}${ev.timeText ? ` (${ev.timeText})` : ''} at ${ev.venue.name}.\nDirections: ${mapsHref(ev.venue)}`)}`
  );
}

// One "save the date" action: Apple devices get the calendar file, everyone else gets Google Calendar.
export function saveTheDate(ev) {
  if (isApple()) downloadIcs(ev);
  else window.open(gcalHref(ev), '_blank', 'noopener');
}

// Image helper that respects the deploy base path (GitHub Pages serves from /<repo>/).
export const asset = (name) => `${import.meta.env.BASE_URL}images/${name}`;

// The Walima-only invitation uses its own couple photo.
export const coupleImage = () => asset(config.invite === 'walima' ? 'couple-walima.jpg' : 'couple.jpg');
export const handsImage = () => asset(config.invite === 'walima' ? 'hands-walima.jpg' : 'hands.jpg');
