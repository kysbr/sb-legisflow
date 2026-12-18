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
