/**
 * A real map fallback for a place without a sourced photograph.
 *
 * The OpenStreetMap embed is deliberately small and lazy: it shows the actual
 * mapped point, not an illustration made to look like a map. When a record has
 * no usable coordinate, callers show a labelled missing-location panel instead
 * of passing a fake centre.
 */
export default function LocationMap({
  lat,
  lon,
  label,
  caption,
}: {
  lat: number;
  lon: number;
  label: string;
  caption?: string;
}) {
  const deltaLat = 0.008;
  const deltaLon = 0.011;
  const bbox = [
    lon - deltaLon,
    lat - deltaLat,
    lon + deltaLon,
    lat + deltaLat,
  ]
    .map((value) => value.toFixed(5))
    .join("%2C");
  const marker = `${lat.toFixed(5)}%2C${lon.toFixed(5)}`;
  const embedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${marker}`;
  const mapUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=13/${lat}/${lon}`;

  return (
    <figure className="poi-map">
      <iframe
        title={`Map of ${label}`}
        src={embedUrl}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
      <figcaption>
        <span>
          <strong>{label}</strong>
          <small>
            {caption ?? `${lat.toFixed(5)}, ${lon.toFixed(5)}`}
          </small>
        </span>
        <a href={mapUrl} target="_blank" rel="noreferrer">
          Open map
        </a>
      </figcaption>
    </figure>
  );
}
