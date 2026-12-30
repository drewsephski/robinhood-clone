const eastern = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
export const DAY = 86400000;
function local(time: number) {
  const p = Object.fromEntries(eastern.formatToParts(time).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
}
function easter(y: number) {
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100;
  const h =
    (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, 1 + (n % 31));
}
function close(day: number) {
  const d = new Date(day),
    y = d.getUTCFullYear(),
    w = d.getUTCDay(),
    m = d.getUTCMonth() + 1,
    n = d.getUTCDate();
  if (!w || w === 6) return 0;
  const observed = (month: number, date: number) =>
    m === month &&
    (n === date || (w === 1 && n === date + 1) || (month !== 1 && w === 5 && n === date - 1));
  if (
    observed(1, 1) ||
    observed(7, 4) ||
    observed(12, 25) ||
    (y >= 2022 && observed(6, 19)) ||
    (w === 1 &&
      (((m === 1 || m === 2) && n >= 15 && n <= 21) ||
        (m === 5 && n >= 25) ||
        (m === 9 && n <= 7))) ||
    day === easter(y) - 2 * DAY ||
    (m === 11 && w === 4 && n >= 22 && n <= 28) ||
    day === Date.UTC(2025, 0, 9)
  )
    return 0;
  return (m === 11 && w === 5 && n >= 23 && n <= 29) ||
    (m === 12 && n === 24) ||
    (m === 7 && n === 3)
    ? 13
    : 16;
}

export function session(time: number, continuous = false) {
  if (continuous) return { openNow: true, expires: (Math.floor(time / DAY) + 1) * DAY };
  const et = local(time);
  let day = Math.floor(et / DAY) * DAY;
  const openNow = et >= day + 570 * 60000 && et < day + close(day) * 3600000;
  while (!close(day) || et >= day + close(day) * 3600000) day += DAY;
  const noon = day + 17 * 3600000;
  return { openNow, expires: day + close(day) * 3600000 + (noon - local(noon)) };
}
export function startOfDay(time: number) {
  const day = Math.floor(local(time) / DAY) * DAY;
  const morning = day + 5 * 3600000;
  return day + morning - local(morning);
}
