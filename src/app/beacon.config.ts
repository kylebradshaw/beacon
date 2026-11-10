/**
 * Beacon runtime switches. Edit this file to turn data points on or off.
 * Kept free of Angular imports so e2e specs can read it directly.
 */
export interface BeaconConfig {
  readonly dataPoints: {
    /** Race / Ethnicity filter, choropleth, and legend title. */
    readonly ethnicity: boolean;
  };
}

export const BEACON_CONFIG: BeaconConfig = {
  dataPoints: {
    ethnicity: false,
  },
};
