const path = require('path');

module.exports = {
  RAW_DIR: path.join(__dirname, 'raw'),          // downloaded source snapshots
  OUTPUT_DIR: path.join(__dirname, 'output'),    // merged data + match report

  // Generic client name; no personal details are sent to these services.
  USER_AGENT: 'ArogyaConnect-DataPipeline/1.0 (student research project)',

  osm: {
    endpoint: 'https://overpass-api.de/api/interpreter',
    // OSM relation 1986140 = Pune District boundary -> Overpass area id 3600000000 + 1986140
    areaId: 3601986140,
  },

  cghs: {
    base: 'https://cghs.mohfw.gov.in/AHIMSG5/hislogin',
    stateCode: 27,   // Maharashtra
    cityCode: 490,   // Pune
  },

  nhp: {
    // National Hospital Directory (data.gov.in, Government Open Data License - India)
    csvUrl: 'https://data.gov.in/sites/default/files/datafile/hospital_directory.csv',
    district: 'Pune',
  },

  nabh: {
    endpoint: 'https://nabh.co/wp-admin/admin-ajax.php',
    query: 'Pune',
    delayMs: 1500,   // be gentle: ~22 pages
  },

  pmjay: {
    endpoint: 'https://hospitals.pmjay.gov.in/Search/empanelApplicationForm.htm',
    stateId: 27,
    distCode: 490,
  },

  // Matching thresholds (see lib/match.js)
  match: {
    nearMeters: 300,         // same building, names roughly similar
    nearNameSim: 0.6,
    farMeters: 1500,         // coordinates from some sources are imprecise
    farNameSim: 0.85,
    nameOnlySim: 0.92,       // sources with no coordinates (PM-JAY)
    nameOnlyMargin: 0.05,    // best match must beat the runner-up by this much
  },
};
