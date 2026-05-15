/**
 * EBS Attendance System — GPS Location Module
 * Captures GPS coordinates and reverse-geocodes to a human-readable address.
 */

/**
 * Returns the current GPS position.
 * @returns {Promise<GeolocationPosition>}
 */
export function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    });
  });
}

/**
 * Maps GeolocationPositionError codes to user-friendly messages.
 */
export function getLocationErrorMessage(error) {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return 'Location access denied. Please allow location permission in your browser settings and try again.';
    case error.POSITION_UNAVAILABLE:
      return 'Location information is unavailable. Please check your GPS signal and try again.';
    case error.TIMEOUT:
      return 'Location request timed out. Please ensure GPS is enabled and try again.';
    default:
      return 'An unknown error occurred while retrieving your location.';
  }
}

/**
 * Reverse-geocodes coordinates to a human-readable address string
 * using the OpenStreetMap Nominatim API (no API key required).
 *
 * @param {number} lat
 * @param {number} lng
 * @returns {Promise<string>} e.g. "Cairo, Cairo Governorate, Egypt"
 */
export async function reverseGeocode(lat, lng) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=en`;
    const response = await fetch(url, {
      headers: { 'User-Agent': 'EBS-Attendance-System/1.0' },
    });

    if (!response.ok) throw new Error('Geocoding service unavailable.');

    const data = await response.json();

    // Build a compact location string
    const parts = [
      data.address?.suburb || data.address?.neighbourhood || data.address?.quarter,
      data.address?.city || data.address?.town || data.address?.village || data.address?.county,
      data.address?.state,
      data.address?.country,
    ].filter(Boolean);

    return parts.length > 0 ? parts.join(', ') : data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  } catch {
    // Fallback: return coordinate string
    return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  }
}

/**
 * Generates a Google Maps link for given coordinates.
 */
export function buildMapsLink(lat, lng) {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

/**
 * Master function: captures GPS and returns full location data.
 * @returns {Promise<{lat, lng, locationText, mapsLink}>}
 */
export async function captureLocation() {
  const position = await getCurrentPosition();
  const lat = position.coords.latitude;
  const lng = position.coords.longitude;

  const [locationText] = await Promise.allSettled([reverseGeocode(lat, lng)]);

  return {
    lat,
    lng,
    locationText: locationText.status === 'fulfilled'
      ? locationText.value
      : `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
    mapsLink: buildMapsLink(lat, lng),
    accuracy: position.coords.accuracy,
  };
}
