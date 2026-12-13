const rad = Math.PI / 180;

/** The point on Earth where the sun is overhead. Good to about 0.1°, which is enough for a map. */
export function subsolarPoint(date: Date) {
  const days = date.getTime() / 86400000 - 10957.5; // Days since 2000-01-01 12:00 UTC.
  const mean = (280.46 + 0.9856474 * days) % 360;
  const anomaly = (357.528 + 0.9856003 * days) * rad;
  const ecliptic = (mean + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * rad;
  const tilt = (23.439 - 0.0000004 * days) * rad;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic)) / rad;
  // The equation of time: how far the real sun runs ahead of the mean sun, in degrees.
  const ahead = ((mean - ascension + 540) % 360) - 180;
  const hours = (date.getTime() % 86400000) / 3600000;
  const lng = ((-(15 * (hours - 12) + ahead) + 540) % 360) - 180;
  return { lat: Math.asin(Math.sin(tilt) * Math.sin(ecliptic)) / rad, lng };
}

/** True when the sun is above the horizon at a place. */
export function isDaytime(lat: number, lng: number, date: Date) {
  const sun = subsolarPoint(date);
  return Math.sin(lat * rad) * Math.sin(sun.lat * rad) +
    Math.cos(lat * rad) * Math.cos(sun.lat * rad) * Math.cos((lng - sun.lng) * rad) > 0;
}
