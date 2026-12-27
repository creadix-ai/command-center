/* Dates, money and names in Indonesian regional format (brief 13.7).
   Dates are plain "YYYY-MM-DD" strings in Asia/Jakarta time. */
Creadix.utils = (function () {
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const DAY = 86400000;
  const pad = (number) => String(number).padStart(2, "0");
  const utc = (iso) => Date.parse(iso + "T00:00:00Z");

  /* Jakarta is always 7 hours ahead of UTC, without daylight saving */
  function jakartaParts(date) {
    const [year, month, day, hour, minute] = new Date(date.getTime() + 7 * 3600000).toISOString().split(/[-T:]/);
    return { year, month, day, hour, minute };
  }

  function today() {
    const { year, month, day } = jakartaParts(new Date());
    return `${year}-${month}-${day}`;
  }

  const addDays = (iso, days) => new Date(utc(iso) + days * DAY).toISOString().slice(0, 10);
  const daysUntil = (iso) => Math.round((utc(iso) - utc(today())) / DAY);
  const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

  /* 26 Dec 2026 */
  function formatDate(iso) {
    const [year, month, day] = iso.split("-");
    return `${Number(day)} ${MONTHS[month - 1].slice(0, 3)} ${year}`;
  }

  /* 26 Dec 2026, 08:00 WIB */
  function formatDateTime(date) {
    const { year, month, day, hour, minute } = jakartaParts(date);
    return `${formatDate(`${year}-${month}-${day}`)}, ${hour}:${minute} WIB`;
  }

  function formatDue(iso) {
    const days = daysUntil(iso);
    if (days < 0) return `${plural(-days, "day")} late`;
    return days === 0 ? "Today" : days === 1 ? "Tomorrow" : formatDate(iso);
  }

  /* Rp10.000.000 */
  const formatRupiah = (amount) => "Rp" + String(Math.round(amount)).replace(/\B(?=(\d{3})+$)/g, ".");

  /* First day, last day and standard name of a monthly project, such as SMM_2027_01_JANUARY */
  function monthlyProject(service, offset) {
    const [year, month] = today().split("-").map(Number);
    const first = new Date(Date.UTC(year, month - 1 + offset, 1));
    const y = first.getUTCFullYear(), m = first.getUTCMonth();
    return {
      name: `${service}_${y}_${pad(m + 1)}_${MONTHS[m].toUpperCase()}`,
      startDate: first.toISOString().slice(0, 10),
      dueDate: new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10)
    };
  }

  /* First day of a month: 0 = this month, 1 = next month */
  const monthStart = (offset) => monthlyProject("", offset).startDate;
  const formatMonth = (iso) => formatDate(iso).split(" ").slice(1).join(" ");
  const initials = (name) => name.split(" ").map((word) => word[0]).slice(0, 2).join("").toUpperCase();

  function greeting(name) {
    const hour = Number(jakartaParts(new Date()).hour);
    const part = hour < 4 ? "evening" : hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
    return `Good ${part}, ${name}`;
  }

  return { today, addDays, daysUntil, plural, formatDate, formatDateTime, formatDue, formatRupiah, monthlyProject, monthStart, formatMonth, initials, greeting };
})();
