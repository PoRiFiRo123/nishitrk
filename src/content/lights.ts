/*
 * The five lights of the room, as /how-it-works takes it apart. `npm run pictures lights` makes a
 * picture of the room in each of them.
 */
export type LightId = 'sky' | 'sun' | 'gold' | 'bulb' | 'screens';

export const LIGHTS: { id: LightId; name: string; file: string; says: string; tint: string }[] = [
  {
    id: 'sky',
    name: 'Sky',
    file: 'room-lit-by-the-sky',
    says: 'The room lit only by the sky',
    tint: '#b9d0ff',
  },
  {
    id: 'sun',
    name: 'Sun',
    file: 'room-lit-by-the-sun',
    says: 'The room lit only by the sun',
    tint: '#ffe7b8',
  },
  {
    id: 'gold',
    name: 'Evening sun',
    file: 'room-lit-by-the-evening-sun',
    says: 'The room lit only by the low evening sun',
    tint: '#ff9a4a',
  },
  {
    id: 'bulb',
    name: 'Bulb',
    file: 'room-lit-by-the-bulb',
    says: 'The room lit only by its hanging bulb',
    tint: '#ffb45e',
  },
  {
    id: 'screens',
    name: 'Screens',
    file: 'room-lit-by-its-screens',
    says: 'The room lit only by its screens',
    tint: '#5ea2ff',
  },
];

export const lightPicture = (id: LightId) => `works/${LIGHTS.find((l) => l.id === id)!.file}.webp`;
