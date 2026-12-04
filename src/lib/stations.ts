import type { Station } from "@/lib/types";

/**
 * Catálogo operativo de la Línea 1 del Metro de Lima y Callao.
 *
 * Fuente de nombres, ubicación y distrito: tabla «Estaciones» de la Línea 1
 * (Wikipedia, consultada el 30/11/2026) y portal de la ATU. Coordenadas
 * públicas obtenidas de la API de Wikipedia/Wikidata. Se excluye
 * «Veintiocho de Julio» porque figura como estación pendiente (futura).
 *
 * Estas coordenadas son referenciales para calcular estaciones cercanas;
 * la aplicación NO almacena ni rastrea la ubicación precisa de los usuarios.
 */
type StationSeed = Omit<Station, "id" | "line" | "is_active">;

export const STATION_SEEDS: StationSeed[] = [
  {
    slug: "bayovar",
    name: "Bayóvar",
    order_index: 1,
    district: "San Juan de Lurigancho",
    address: "Av. Fernando Wiese con Av. Héroes del Cenepa",
    latitude: -11.95983333,
    longitude: -76.98702778,
  },
  {
    slug: "santa-rosa",
    name: "Santa Rosa",
    order_index: 2,
    district: "San Juan de Lurigancho",
    address: "Av. Fernando Wiese con Av. Santa Rosa",
    latitude: -11.968279,
    longitude: -76.993475,
  },
  {
    slug: "san-martin",
    name: "San Martín",
    order_index: 3,
    district: "San Juan de Lurigancho",
    address: "Av. Fernando Wiese con Av. Canto Rey",
    latitude: -11.97463889,
    longitude: -77,
  },
  {
    slug: "san-carlos",
    name: "San Carlos",
    order_index: 4,
    district: "San Juan de Lurigancho",
    address: "Av. Próceres de la Independencia con Av. El Sol",
    latitude: -11.984798,
    longitude: -77.006693,
  },
  {
    slug: "los-postes",
    name: "Los Postes",
    order_index: 5,
    district: "San Juan de Lurigancho",
    address: "Av. Próceres de la Independencia con Av. Los Postes",
    latitude: -11.99627778,
    longitude: -77.00988889,
  },
  {
    slug: "los-jardines",
    name: "Los Jardines",
    order_index: 6,
    district: "San Juan de Lurigancho",
    address: "Av. Próceres de la Independencia con Av. Los Jardines",
    latitude: -12.006081,
    longitude: -77.005942,
  },
  {
    slug: "piramide-del-sol",
    name: "Pirámide del Sol",
    order_index: 7,
    district: "San Juan de Lurigancho",
    address: "Av. Próceres de la Independencia con Av. Pirámide del Sol",
    latitude: -12.018149,
    longitude: -77.002787,
  },
  {
    slug: "caja-de-agua",
    name: "Caja de Agua",
    order_index: 8,
    district: "San Juan de Lurigancho",
    address: "Av. Próceres de la Independencia con Ca. El Tumi",
    latitude: -12.027572,
    longitude: -77.011156,
  },
  {
    slug: "presbitero-maestro",
    name: "Presbítero Maestro",
    order_index: 9,
    district: "Lima",
    address: "Av. Ferrocarril con Ca. Rivera y Dávalos",
    latitude: -12.04178,
    longitude: -77.011735,
  },
  {
    slug: "el-angel",
    name: "El Ángel",
    order_index: 10,
    district: "El Agustino",
    address: "Av. Locumba con Av. El Ángel",
    latitude: -12.045893,
    longitude: -77.009911,
  },
  {
    slug: "miguel-grau",
    name: "Miguel Grau",
    order_index: 11,
    district: "Lima",
    address: "Av. Miguel Grau con Av. Nicolás Ayllón",
    latitude: -12.054242,
    longitude: -77.012795,
  },
  {
    slug: "gamarra",
    name: "Gamarra",
    order_index: 12,
    district: "La Victoria",
    address: "Av. Aviación con Jr. Hipólito Unanue",
    latitude: -12.065133,
    longitude: -77.012323,
  },
  {
    slug: "nicolas-arriola",
    name: "Nicolás Arriola",
    order_index: 13,
    district: "La Victoria",
    address: "Av. Aviación con Av. Nicolás Arriola",
    latitude: -12.075208,
    longitude: -77.011027,
  },
  {
    slug: "la-cultura",
    name: "La Cultura",
    order_index: 14,
    district: "San Borja",
    address: "Av. Aviación con Av. Javier Prado Este",
    latitude: -12.087207,
    longitude: -77.003868,
  },
  {
    slug: "san-borja-sur",
    name: "San Borja Sur",
    order_index: 15,
    district: "San Borja",
    address: "Av. Aviación con Av. San Borja Sur",
    latitude: -12.100961,
    longitude: -77.00167,
  },
  {
    slug: "angamos",
    name: "Angamos",
    order_index: 16,
    district: "San Borja",
    address: "Av. Aviación con Av. Angamos Este",
    latitude: -12.110863,
    longitude: -77.000276,
  },
  {
    slug: "cabitos",
    name: "Cabitos",
    order_index: 17,
    district: "Santiago de Surco",
    address: "Av. Aviación con Óvalo Higuereta",
    latitude: -12.127395,
    longitude: -77.00049,
  },
  {
    slug: "ayacucho",
    name: "Ayacucho",
    order_index: 18,
    district: "Santiago de Surco",
    address: "Av. Tomás Marsano con Av. Ayacucho",
    latitude: -12.134738,
    longitude: -76.996992,
  },
  {
    slug: "jorge-chavez",
    name: "Jorge Chávez",
    order_index: 19,
    district: "Santiago de Surco",
    address: "Av. Tomás Marsano con Av. Andrés Tinoco",
    latitude: -12.142479,
    longitude: -76.991113,
  },
  {
    slug: "atocongo",
    name: "Atocongo",
    order_index: 20,
    district: "San Juan de Miraflores",
    address: "Av. Los Héroes con Av. Antonio Cárdenas",
    latitude: -12.151284,
    longitude: -76.979722,
  },
  {
    slug: "san-juan",
    name: "San Juan",
    order_index: 21,
    district: "San Juan de Miraflores",
    address: "Av. Los Héroes con Av. César Canevaro",
    latitude: -12.156407,
    longitude: -76.965836,
  },
  {
    slug: "maria-auxiliadora",
    name: "María Auxiliadora",
    order_index: 22,
    district: "Villa María del Triunfo / San Juan de Miraflores",
    address: "Av. Pachacútec con Jr. Angamos",
    latitude: -12.161106,
    longitude: -76.956437,
  },
  {
    slug: "villa-maria",
    name: "Villa María",
    order_index: 23,
    district: "Villa María del Triunfo",
    address: "Av. Pachacútec con Av. Santa Rosa",
    latitude: -12.169329,
    longitude: -76.950515,
  },
  {
    slug: "pumacahua",
    name: "Pumacahua",
    order_index: 24,
    district: "Villa María del Triunfo",
    address: "Av. La Unión con Ca. Capitán Elías Aguirre",
    latitude: -12.18227778,
    longitude: -76.94691667,
  },
  {
    slug: "parque-industrial",
    name: "Parque Industrial",
    order_index: 25,
    district: "Villa El Salvador",
    address: "Av. Separadora Industrial con Av. El Sol",
    latitude: -12.196553,
    longitude: -76.939615,
  },
  {
    slug: "villa-el-salvador",
    name: "Villa El Salvador",
    order_index: 26,
    district: "Villa El Salvador",
    address: "Av. Separadora Industrial con Av. Velasco Alvarado",
    latitude: -12.207291,
    longitude: -76.933478,
  },
];

/** Búsqueda tolerante a acentos y al nombre alterno «Arriola». */
export function searchStations(query: string): StationSeed[] {
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

  const term = normalize(query.trim());
  if (!term) return STATION_SEEDS;

  return STATION_SEEDS.filter((station) => {
    const haystack = normalize(`${station.name} ${station.district} ${station.slug}`);
    return haystack.includes(term) || (term === "arriola" && station.slug === "nicolas-arriola");
  });
}

/** Distancia en kilómetros mediante fórmula de Haversine. */
export function distanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.sqrt(a));
}

export function nearestStations(
  latitude: number,
  longitude: number,
  limit = 3,
): Array<StationSeed & { distance_km: number }> {
  return STATION_SEEDS.map((station) => ({
    ...station,
    distance_km: distanceKm(latitude, longitude, station.latitude, station.longitude),
  }))
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, limit);
}

/** Estaciones vecinas para sugerir rutas alternativas. */
export function adjacentStations(slug: string): StationSeed[] {
  const current = STATION_SEEDS.find((station) => station.slug === slug);
  if (!current) return [];
  return STATION_SEEDS.filter(
    (station) => Math.abs(station.order_index - current.order_index) === 1,
  );
}
