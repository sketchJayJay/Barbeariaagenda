const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function bookingClock(now = new Date()) {
  const parts = Object.fromEntries(formatter.formatToParts(now).map(part => [part.type, part.value]));
  return {
    today: `${parts.year}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

// O minuto em andamento já começou: só os próximos horários podem ser reservados.
function isFutureStart(date, startMinute, clock = bookingClock()) {
  return date > clock.today || (date === clock.today && startMinute > clock.minute);
}

module.exports = { bookingClock, isFutureStart };
