const { localPlanet, SIGNS } = require('../utils/localEphemeris');

const DAY = 86400000;
const OFFSETS = {
  daily: [0], weekly: [0, 1, 2, 3, 4, 5, 6],
  monthly: [0, 7, 14, 21, 28], yearly: [0, 30, 60, 91, 121, 152, 182, 213, 243, 274, 304, 335],
};

function signTransit(period, date, sign) {
  const natal = SIGNS.indexOf(sign);
  if (natal < 0) throw new Error('Unknown Moon sign');
  return OFFSETS[period].map(days => {
    const instant = new Date(date.getTime() + days * DAY);
    const planets = {};
    for (const body of ['Sun', 'Moon', 'Mars', 'Mercury', 'Venus', 'Jupiter', 'Saturn']) {
      const position = localPlanet(body, instant);
      const index = SIGNS.indexOf(position?.sign);
      if (index < 0) throw new Error('Missing sidereal transit');
      planets[body] = { sign: position.sign, house: (index - natal + 12) % 12 + 1 };
      if (body === 'Moon') planets.Moon.nakshatra = position.nakshatra;
      if (body === 'Moon' || body === 'Sun') planets[body].longitude = position.nirayanaLongitude;
    }
    const elongation = (planets.Moon.longitude - planets.Sun.longitude + 360) % 360;
    return { date: instant.toISOString(), tithi: Math.floor(elongation / 12) + 1, planets };
  });
}
module.exports = { signTransit };
