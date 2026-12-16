export type Region =
  | 'north'
  | 'northeast'
  | 'central'
  | 'east'
  | 'west'
  | 'south';

export type Highlight = {
  title: string;
  image: string;
};

export type Province = {
  id: string;
  nameTh: string;
  nameEn: string;
  region: Region;
  coverImage: string;
  highlights: Highlight[];
  foods: string[];
  daysSuggested: number;
  bestTime: string;
  vibe: string;
};

export type RegionFilter = Region | 'all';
