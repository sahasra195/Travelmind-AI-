export interface SphericalCartesianPoint {
  x: number;
  y: number;
  z: number;
}

/**
 * Converts geographic latitude & longitude (degrees) into Three.js SphereGeometry
 * Cartesian coordinates matching standard equirectangular UV mapping (u=0 at -180deg, u=0.5 at 0deg).
 */
export function latLngToGlobeVector(
  latitude: number,
  longitude: number,
  radius: number = 1
): SphericalCartesianPoint {
  const safeLat = Number.isFinite(latitude) ? Math.max(-90, Math.min(90, latitude)) : 0;
  const safeLng = Number.isFinite(longitude) ? longitude : 0;

  const phi = ((safeLng + 180) * Math.PI) / 180;
  const theta = ((90 - safeLat) * Math.PI) / 180;

  const sinTheta = Math.sin(theta);
  return {
    x: -radius * Math.cos(phi) * sinTheta,
    y: radius * Math.cos(theta),
    z: radius * Math.sin(phi) * sinTheta,
  };
}

/**
 * Converts geographic latitude & longitude (degrees) into 2D equirectangular percentage coordinates (0..100)
 * for lightweight 2D fallback map rendering when WebGL is unavailable.
 */
export function latLngToMapPercent(
  latitude: number,
  longitude: number
): { leftPct: number; topPct: number } {
  const safeLat = Number.isFinite(latitude) ? Math.max(-85, Math.min(85, latitude)) : 0;
  const safeLng = Number.isFinite(longitude) ? Math.max(-180, Math.min(180, longitude)) : 0;
  return {
    leftPct: ((safeLng + 180) / 360) * 100,
    topPct: ((90 - safeLat) / 180) * 100,
  };
}
