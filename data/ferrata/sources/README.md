# Committed ferrata source seeds

`sat_trentino.json` holds the SAT Trentino vie ferrate from the official ODbL
register:

- Register: <https://www.sat.tn.it/sentieri/catasto/>
- List: <https://www.sat.tn.it/wp-content/uploads/2026/03/10.-Elenco-Vie-Ferrate-VF.pdf>

The register publishes the 69 vie ferrate as a PDF table, not as a stable
machine file, so the list is transcribed once and committed here. The pipeline
reads it, matches it to OSM routes by name and distance, and never edits it.

Format:

```json
{
  "source": "sat_trentino",
  "listUrl": "https://www.sat.tn.it/wp-content/uploads/2026/03/10.-Elenco-Vie-Ferrate-VF.pdf",
  "retrieved": "2026-12-09",
  "routes": [
    {
      "name": "Via ferrata ...",
      "lat": 46.1,
      "lon": 11.2,
      "grade": "3",
      "lengthM": 300,
      "equippedLengthM": 120,
      "url": "https://www.sat.tn.it/..."
    }
  ]
}
```

A row without a name or a coordinate is dropped and counted. A missing field
stays missing. Do not invent a value to fill the file.
