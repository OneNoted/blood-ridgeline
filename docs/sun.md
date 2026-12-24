# Horizons and direct sun

## Look toward a ridge

```sh
ridgeline sight horizon examples/spur.asc 0,3 90 --eye 2
ridgeline sight skyline examples/knoll.asc 3,3 --eye 1.7 --bearings 72 -o panorama.json
ridgeline sun shadow examples/knoll.asc 315 15 -o direct.asc
```

Bearings increase clockwise from north. A horizon query starts above a measured cell and follows a horizontal ray to the edge of the center-to-center survey or the supplied maximum distance. The observer height is above the starting surface. An elevation angle is positive above horizontal and negative below it. The spur rises to 61 units above the datum at a distance of 80, an angle of about 31.49° from the example eye.

The ray crosses a sequence of bilinear patches. Within one patch the section height is a quadratic function of distance. The maximum apparent elevation can occur at a boundary, at a stationary point of height above the eye divided by distance, or in the forward derivative at a ground-level origin. The last case reports a distance of zero. Equal angles within 10⁻¹⁰ degrees keep the first candidate.

`length` gives the clipped range. `unknown` gives the length of gaps. `crest` holds the best measured angle and position, or null if no direction along that ray is measured. With gaps the angle supplies only a lower bound. A ray pointing directly out of the surveyed centers has length zero.

`sight skyline` samples 4 through 720 evenly spaced bearings beginning at north. For a horizontal receiver, `skyView` averages the squared cosine of each skyline angle clipped to 0 through 90 degrees. This estimates the projected fraction of visible sky. An incomplete panorama has no overall value.

`sun shadow` casts rays from ground height toward a supplied azimuth and altitude. One means direct light and zero means blocked. A known obstruction counts even with other gaps. Otherwise a gap leaves a missing value. A tangent within 10⁻⁹ degrees counts as lit. A vertical beam is clear at any measured cell. The computation treats space beyond the survey or radius as unobstructed. A radius must span at least a millionth of a cell.

## Study a day

```sh
ridgeline island grid bed -o ground.asc
ridgeline sun day ground.asc 105,55 --eye 1.7 --latitude 55 --declination 0
ridgeline sun path ground.asc 105,55 --eye 1.7 --latitude 55 --declination 0 --minutes 5 -o day.json
ridgeline sun chart ground.asc 105,55 --eye 1.7 --latitude 55 --declination 0 -o sky.svg
```

These are geometric scenarios. The island has no real latitude. Here the example chooses 55° north and solar declination zero. Use negative latitudes for the southern hemisphere and declinations in ±24°. Time means local apparent solar time, so noon is solar transit. The model omits clock zones, atmospheric effects, curvature, vegetation and objects outside the input.

`--minutes` sets the time between samples and `--radius` ignores ground farther away. The sampling width defaults to 10 and must divide 1,440 exactly, from 5 through 60. Each midpoint represents the whole interval. The results count night, direct light, terrain shade and unresolved minutes. Small changes in sampling can shift totals around sunrise, sunset or a ridge crossing.

`horizontalHours` adds the sine of the sun altitude times the interval duration for directly lit samples. It assumes unit intensity perpendicular to the beam. `possibleHours` adds the contributions of unresolved intervals. These bounds describe uncertainty from missing terrain within that sampling schedule. Neither value accounts for weather or actual irradiance.

`sun path` appends every time sample. `sun chart` places the zenith at the center and the horizontal plane at the rim. It samples the terrain every degree, then checks each solar position on its own exact bearing. The dots and lower timeline share a color key. Blue sectors indicate incomplete ground profiles. The numerical summaries use the same sampled day as the timeline.
