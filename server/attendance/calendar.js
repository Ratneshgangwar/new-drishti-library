const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const IST_OFFSET = 5.5 * HOUR;

const shiftWindows = {
  "8 AM – 2 PM": [8, 14],
  "2 PM – 8 PM": [14, 20],
  "8 AM – 8 PM": [8, 20],
  "8 PM – 8 AM": [20, 32],
  "24 Hours": [0, 24],
};

function dateAt(time, offsetHours = 0) {
  const localTime = Number(time) + IST_OFFSET - offsetHours * HOUR;
  return new Date(localTime).toISOString().slice(0, 10);
}

function bounds(day, shift) {
  const midnight = Date.parse(`${day}T00:00:00+05:30`);
  const [startHour, endHour] = shiftWindows[shift];

  return [midnight + startHour * HOUR, midnight + endHour * HOUR];
}

function shiftDay(time, shift) {
  // Night shift belongs to the date on which it started.
  return dateAt(time, shift === "8 PM – 8 AM" ? 8 : 0);
}

function monthDays(month) {
  if (typeof month !== "string" || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) {
    return [];
  }

  const days = [];
  let time = Date.parse(`${month}-01T00:00:00Z`);

  while (true) {
    const day = new Date(time).toISOString().slice(0, 10);

    if (!day.startsWith(month)) return days;

    days.push(day);
    time += DAY;
  }
}

function daily(day, periods, mark, closed, now) {
  if (mark) {
    return {
      shift: mark.shift,
      status: "Present",
      at: mark.at,
      manual: Boolean(mark.manualBy),
    };
  }

  // The caller supplies assignments in newest-first order.
  const period = periods.find((entry) => {
    const [start, end] = bounds(day, entry.shift);
    return (
      Number(entry.start) < end &&
      (!entry.end || Number(entry.end) > start) &&
      Number(entry.start) <= Number(now)
    );
  });

  if (!period) return null;

  const [start, end] = bounds(day, period.shift);

  if (closed) return { shift: period.shift, status: "Closed" };
  if (period.end && Number(period.end) < end) return null;
  if (now >= end) return { shift: period.shift, status: "Absent" };
  if (now >= start) return { shift: period.shift, status: "Pending" };

  return { shift: period.shift, status: "Upcoming" };
}

module.exports = { dateAt, bounds, shiftDay, monthDays, daily };
