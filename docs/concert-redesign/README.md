# Concert atlas

Open `/i-was-there` with the existing diary flag enabled. The tour guide stays at `/concerts-and-events`. Previously shared performance URLs still use its `/show/<id>` route and the original metadata handler. Old tab links resolve to the new experience. The lightstick map keeps its separate entry and token ownership model.

The concert map uses MapLibre GL and the original Millennium Lights night palette. Its local 1:110m Natural Earth country outlines are sufficient for exploring venues and work without external tile requests. The basemap is intended for global exploration, not street directions. Source geometry was rounded to three decimal places and reduced to country names. [Natural Earth source](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson)

The frontend joins the public catalog to 11 reviewed venue coordinates. Each entry in src/concerts/venue-points.json records the coordinate source. Historical venue names refer to the building where the performance took place. Unmapped venues remain searchable in Browse Shows. The atlas hides no diary functionality when a venue lacks coordinates. When the diary service is unconfigured the map can display the checked-in guide and reviewed history. It does not create records. A configured service is authoritative for publication and eligibility.

The current small catalog fits in a few paged public reads. For a substantially larger catalog, add a paged public venue-summary projection with stable venue IDs, reviewed coordinates and eligible date ranges, followed by a venue-scoped performances query when a panel opens. No database changes are part of this redesign.

Desktop and mobile screenshot sets were captured from the working local site with Playwright, a loopback database and development fixtures enabled. The map pins show sourced venues. See [desktop](map-1440.png), [mobile](map-390.png), [mobile venue sheet](venue-390.png) and [mobile show detail](show-390.png).

## Local verification

TypeScript and all 12 domain tests passed. Production builds passed with the diary off and on. The enabled informational guide requested zero JavaScript bytes in the cold browser audit. Existing handler tests passed, including genuine 404 responses and metadata. The large-chunk warnings for the map engines remain.

The desktop/mobile atlas journey passed at 1440 × 900 and 390 × 844. It opened a venue, followed an individual performance and restored the selected venue on return. The public browser regressions and full diary journey passed, including email OTP through local Mailpit, a second session, privacy revocation, memories, favorite, PNG sharing, upcoming conversion and original lightstick management. The disposable auth container needed its internal gateway and mail service added to its proxy bypass list. Production services were not used.
