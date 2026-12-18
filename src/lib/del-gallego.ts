import geo from "@/data/del-gallego.json";

/**
 * Del Gallego's boundary and barangays, from OpenStreetMap (ODbL). Stored with
 * the app so the map needs no lookup. Poblacion Zones I–III are one point.
 */
export const DEL_GALLEGO = geo;

export type Barangay = { name: string; center: boolean; lng: number; lat: number };

export const BARANGAYS: Barangay[] = geo.features
  .filter((f) => f.properties.kind === "barangay")
  .map((f) => ({
    name: f.properties.name as string,
    center: Boolean((f.properties as { center?: boolean }).center),
    lng: (f.geometry.coordinates as number[])[0],
    lat: (f.geometry.coordinates as number[])[1],
  }));

/** The name to search records by: "Poblacion (Zones I–III)" → "Poblacion". */
export function searchName(b: Pick<Barangay, "name">): string {
  return b.name.replace(/\s*\(.*\)$/, "");
}

/** The town centre, where the map's callout sits. */
export const TOWN_CENTRE: Barangay = BARANGAYS.find((b) => b.center) ?? BARANGAYS[0];

/** Degrees and minutes, as on a chart: 13°55′N 122°36′E. */
export function dms(lat: number, lng: number): string {
  const part = (v: number, pos: string, neg: string) => {
    const a = Math.abs(v);
    let d = Math.floor(a);
    let m = Math.round((a - d) * 60);
    if (m === 60) {
      d += 1;
      m = 0;
    }
    return `${d}°${String(m).padStart(2, "0")}′${v >= 0 ? pos : neg}`;
  };
  return `${part(lat, "N", "S")} ${part(lng, "E", "W")}`;
}

/**
 * The Municipal Hall, from OpenStreetMap node 5577347321 ("Del Gallego
 * Municipal Government", amenity=townhall). OSM also has a way named "Del
 * Gallego Municipal Building" about 700 m north-west (way 1024382042).
 * TODO(SB Office): confirm which one is the hall and correct this point.
 */
export const MUNICIPAL_HALL = { name: "Municipal Hall", lng: 122.5961044, lat: 13.9216199 };
