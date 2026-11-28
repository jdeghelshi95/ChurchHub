// Roles, the groups they belong to, and the ministry teams. The API and the web app both import this file,
// so a new role only needs adding here.

// Every role a service can have, in the order they are listed.
export const ROLES = [
  'FOH', 'Lyrics', 'Livestream', 'Camera 1', 'Camera 2', 'Camera 3', 'Camera 4', 'Camera 5', 'Photos / Editing',
  'Usher', 'Greeter', 'Offering', 'Communion',
];

// Monday services only need part of the Production team.
export const MONDAY_ROLES = ['FOH', 'Lyrics', 'Livestream', 'Camera 1'];

// A group is what a volunteer signs up for. Some groups cover more than one role, like Cameras 1–3.
export const GROUP = {
  FOH: 'FOH', Lyrics: 'Lyrics', Livestream: 'Livestream',
  'Camera 1': 'CamSteady', 'Camera 2': 'CamSteady', 'Camera 3': 'CamSteady',
  'Camera 4': 'CamWireless', 'Camera 5': 'CamWireless', 'Photos / Editing': 'Photos',
  Usher: 'Usher', Greeter: 'Greeter', Offering: 'Offering', Communion: 'Communion',
};

// The name shown for each group.
export const GROUP_LABEL = {
  FOH: 'FOH', Lyrics: 'Lyrics', Livestream: 'Livestream', CamSteady: 'Cameras 1–3', CamWireless: 'Cameras 4–5', Photos: 'Photos / Editing',
  Usher: 'Usher', Greeter: 'Greeter', Offering: 'Offering', Communion: 'Communion',
};

// The ministries. Production and Diaconado share the month schedule above; Kids and Band keep their own
// schedules (api/kids.js and api/band.js).
export const TEAMS = [
  { id: 'production', name: 'Production' },
  { id: 'kids', name: 'Kids' },
  { id: 'band', name: 'Band' },
  { id: 'diaconado', name: 'Diaconado' },
];
// Which ministry each group in the month schedule belongs to.
export const TEAM_OF = {
  FOH: 'production', Lyrics: 'production', Livestream: 'production', CamSteady: 'production', CamWireless: 'production', Photos: 'production',
  Usher: 'diaconado', Greeter: 'diaconado', Offering: 'diaconado', Communion: 'diaconado',
};

export const SHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'];

// Service days, as JavaScript weekday numbers, with the position each takes in a volunteer's
// four-character day string: Friday, Saturday, Sunday, Monday.
export const DAY_BIT = { 5: 0, 6: 1, 0: 2, 1: 3 };

// Setup time for each service day, in local church time (24-hour).
export const SETUP_TIME = { 5: '18:30', 6: '18:00', 0: '07:00', 1: '18:00' };
