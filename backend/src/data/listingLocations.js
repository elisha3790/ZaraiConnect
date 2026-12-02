const { districtById } = require('./crops');
const demoListings = require('./demoListings');

function isCoordinate(value, limit) {
  return Number.isFinite(value) && Math.abs(value) <= limit;
}

function savedPoint(location) {
  if (location?.type !== 'Point' || !Array.isArray(location.coordinates) || location.coordinates.length !== 2) return null;
  const [lng, lat] = location.coordinates;
  return isCoordinate(lat, 90) && isCoordinate(lng, 180) && (lat !== 0 || lng !== 0) ? { lat, lng } : null;
}

function mapPoint(listing) {
  const point = savedPoint(listing.location);
  if (!point || listing.locationSource === 'demo') return null;
  if (listing.locationSource === 'seller') return point;

  // Older writes had no provenance. Recognize the exact defaults used by those writers.
  const district = districtById[listing.district];
  if (district && point.lat === district.lat && point.lng === district.lng) return null;
  if (district && demoListings.some((demo) => (demo.farmer === listing.farmer?.email || demo.description === listing.description)
    && demo.crop === listing.crop && demo.district === listing.district
    && point.lat === district.lat + demo.jitter[0] && point.lng === district.lng + demo.jitter[1])) return null;
  return point;
}

module.exports = { savedPoint, mapPoint };
