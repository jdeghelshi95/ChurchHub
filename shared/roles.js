// Roles, the groups they belong to, and the ministry teams. The API and the web app both import this file,
// so a new role only needs adding here.

// Every role a service can have, in the order they are listed.
export const ROLES = [
  'FOH', 'Lyrics', 'Livestream', 'Camera 1', 'Camera 2', 'Camera 3', 'Camera 4', 'Camera 5', 'Photos / Editing',
  'Kids lead', 'Kids helper', 'Kids check-in',
  'Worship leader', 'Vocals', 'Keys', 'Guitar', 'Bass', 'Drums',
  'Usher', 'Greeter', 'Offering', 'Communion',
];

// Monday services only need part of the Media team.
export const MONDAY_ROLES = ['FOH', 'Lyrics', 'Livestream', 'Camera 1'];

// A group is what a volunteer signs up for. Some groups cover more than one role, like Cameras 1–3.
export const GROUP = {
  FOH: 'FOH', Lyrics: 'Lyrics', Livestream: 'Livestream',
  'Camera 1': 'CamSteady', 'Camera 2': 'CamSteady', 'Camera 3': 'CamSteady',
  'Camera 4': 'CamWireless', 'Camera 5': 'CamWireless', 'Photos / Editing': 'Photos',
  'Kids lead': 'KidsLead', 'Kids helper': 'KidsHelper', 'Kids check-in': 'KidsCheckin',
  'Worship leader': 'WorshipLead', Vocals: 'Vocals', Keys: 'Keys', Guitar: 'Guitar', Bass: 'Bass', Drums: 'Drums',
  Usher: 'Usher', Greeter: 'Greeter', Offering: 'Offering', Communion: 'Communion',
};

// The name shown for each group.
export const GROUP_LABEL = {
  FOH: 'FOH', Lyrics: 'Lyrics', Livestream: 'Livestream', CamSteady: 'Cameras 1–3', CamWireless: 'Cameras 4–5', Photos: 'Photos / Editing',
  KidsLead: 'Kids lead', KidsHelper: 'Kids helper', KidsCheckin: 'Kids check-in',
  WorshipLead: 'Worship leader', Vocals: 'Vocals', Keys: 'Keys', Guitar: 'Guitar', Bass: 'Bass', Drums: 'Drums',
  Usher: 'Usher', Greeter: 'Greeter', Offering: 'Offering', Communion: 'Communion',
};

// The ministry teams, and which team each group belongs to.
export const TEAMS = [
  { id: 'media', name: 'Media' },
  { id: 'kids', name: 'Kids' },
  { id: 'worship', name: 'Worship' },
  { id: 'diaconado', name: 'Diaconado' },
];
export const TEAM_OF = {
  FOH: 'media', Lyrics: 'media', Livestream: 'media', CamSteady: 'media', CamWireless: 'media', Photos: 'media',
  KidsLead: 'kids', KidsHelper: 'kids', KidsCheckin: 'kids',
  WorshipLead: 'worship', Vocals: 'worship', Keys: 'worship', Guitar: 'worship', Bass: 'worship', Drums: 'worship',
  Usher: 'diaconado', Greeter: 'diaconado', Offering: 'diaconado', Communion: 'diaconado',
};

export const SHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'];

// Service days, as JavaScript weekday numbers, with the position each takes in a volunteer's
// four-character day string: Friday, Saturday, Sunday, Monday.
export const DAY_BIT = { 5: 0, 6: 1, 0: 2, 1: 3 };

// Setup time for each service day, in local church time (24-hour).
export const SETUP_TIME = { 5: '18:30', 6: '18:00', 0: '07:00', 1: '18:00' };
