/** The things the wires link, with a small drawing for each on a 24 px grid. */
export type Node = 'start' | 'pi' | 'bulb' | 'frame' | 'phone' | 'bike' | 'sheet';

export const NAMES: Record<Node, string> = {
  start: 'Start',
  pi: 'Raspberry Pi',
  bulb: 'Bulb',
  frame: 'Wall display',
  phone: 'iPhone',
  bike: 'Bike',
  sheet: 'Stickers',
};

export const ICONS: Record<Node, string> = {
  start: 'M8.500 5.500v13l10.500-6.500z',
  pi: 'M4 6.500h16v11H4zM8 10h4v4H8zM15.500 10.200h1.500M15.500 13.800h1.500',
  bulb: 'M9.500 18h5M10.500 21h3M12 3a6 6 0 0 0-3.700 10.700c.700.600 1 1.300 1 2.100h5.400c0-.800.300-1.500 1-2.100A6 6 0 0 0 12 3z',
  frame: 'M3.500 6h17v11.500h-17zM12 8.800v3.200l2.300 1.500',
  phone:
    'M8.500 3h7A1.500 1.500 0 0 1 17 4.500v15a1.500 1.500 0 0 1-1.500 1.500h-7A1.500 1.500 0 0 1 7 19.500v-15A1.500 1.500 0 0 1 8.500 3zM11 18h2',
  bike: 'M9 16.500a3.500 3.500 0 1 1-7 0a3.500 3.500 0 0 1 7 0zM22 16.500a3.500 3.500 0 1 1-7 0a3.500 3.500 0 0 1 7 0zM5.500 16.500 9 9.500h6.500l3 7M13.500 6h2.500l1.500 3.500M9 9.500l3 7h3',
  sheet:
    'M5 4h14v10.500L13.500 20H5zM13.500 20v-5.500H19M9 8.500v.600M14 8.500v.600M8.800 11.500c1.700 1.500 3.700 1.500 5.400 0',
};
