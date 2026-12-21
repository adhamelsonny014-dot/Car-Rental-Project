// Member 1: stock photos in public/car-photos/, from Wikimedia Commons (free licences, credit required).
// Used when staff haven't added their own image URLs to a car.
const STOCK: Record<string, { by: string; license: string; page: string }> = {
  'kia-picanto': { by: 'Vauxford', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2018_Kia_Picanto_3_Automatic_1.2_Front.jpg' },
  'hyundai-i10': { by: 'M 93', license: 'CC BY-SA 3.0 de', page: 'https://commons.wikimedia.org/wiki/File:Hyundai_i10_1.0_Intro_(III)_%E2%80%93_f_03012021.jpg' },
  'hyundai-elantra': { by: 'Cutlass', license: 'CC0', page: 'https://commons.wikimedia.org/wiki/File:2023_Hyundai_Elantra_Limited_in_Silver,_front_left,_04-04-2026.jpg' },
  'toyota-corolla': { by: 'Alexander Migl', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Toyota_Corolla_Hybrid_(E210)_IMG_4338.jpg' },
  'nissan-x-trail': { by: 'LuvsMG481', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2023_Nissan_X-Trail_Ti_front.jpg' },
  'toyota-rav4': { by: 'Mr.choppers', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2024_Toyota_RAV4_Prime_XSE_Premium_in_Silver_Sky_with_Midnight_Black_roof,_front_left.jpg' },
  'toyota-hiace': { by: 'User3204', license: 'CC BY 4.0', page: 'https://commons.wikimedia.org/wiki/File:2020_Toyota_HiAce_(front).jpg' },
  'mercedes-e-class': { by: 'Alexander-93', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Mercedes-Benz_W214_1X7A1841.jpg' },
  'lamborghini-huracan': { by: 'MrWalkr', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2017_Lamborghini_Huracan_LP610.jpg' },
  'lamborghini-urus': { by: 'Alexander Migl', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Lamborghini_Urus_SE_DSC_8524.jpg' },
  'lamborghini-revuelto': { by: 'Alexander Migl', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Lamborghini_Revuelto_DSC_6985_(cropped).jpg' },
  'bugatti-chiron': { by: 'Calreyn88', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Bugatti_Chiron_1.jpg' },
  'mclaren-720s': { by: 'Vauxford', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2018_McLaren_720S_V8_S-A_4.0.jpg' },
  'ferrari-sf90-stradale': { by: 'Alexandre Prevot from Nancy, France', license: 'CC BY-SA 2.0', page: 'https://commons.wikimedia.org/wiki/File:Red_2019_Ferrari_SF90_Stradale_(48264238897)_(cropped).jpg' },
  'ford-mustang': { by: 'WMrapids', license: 'CC0', page: 'https://commons.wikimedia.org/wiki/File:Seventh_generation_2024_Ford_Mustang_(cropped).jpg' },
  'dodge-challenger': { by: 'MercurySable99', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2017_Dodge_Challenger_R_T_Scat_Pack,_front_right,_07-21-2024.jpg' },
  'chevrolet-camaro': { by: 'Kevauto', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2019_Chevrolet_Camaro_2SS_6.2L_front_3.16.19.jpg' },
  'toyota-land-cruiser': { by: 'Autosdeprimera', license: 'CC BY 3.0', page: 'https://commons.wikimedia.org/wiki/File:2021_Toyota_Land_Cruiser_300_3.4_ZX_(Colombia)_front_view_04.png' },
  'ford-f-150-raptor': { by: 'Dane from Metamora, Mi', license: 'CC BY 2.0', page: 'https://commons.wikimedia.org/wiki/File:Edit_-1-19_(54248040892)_(cropped).jpg' },
  'ford-bronco': { by: 'Alexander Migl', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Ford_Bronco_(6th_generation)_Outer_Banks_1X7A0384.jpg' },
  'nissan-patrol': { by: 'EurovisionNim', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2016_Nissan_Patrol_(Y62)_Ti-L_wagon_(2018-09-17)_01.jpg' },
  'hyundai-matrix': { by: 'OSX', license: 'Public domain', page: 'https://commons.wikimedia.org/wiki/File:2001-2004_Hyundai_Elantra_LaVita_(FC)_GLS_hatchback_(2011-11-18)_01.jpg' },
  'mg-6': { by: 'JustAnotherCarDesigner', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:MG_6_Pro_004_(cropped).jpg' },
  'mg-7': { by: 'JustAnotherCarDesigner', license: 'CC0', page: 'https://commons.wikimedia.org/wiki/File:MG_7_II_012_(cropped).jpg' },
  'mg-gt': { by: 'Navigator84', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:MG_GT_0001_China_2015-04-20.jpg' },
  'mg-zs': { by: 'Kevauto', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2018_SAIC-MG_ZS,_front_8.11.18.jpg' },
  'mg-rx5': { by: 'Kevauto', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2023_SAIC-Roewe_eRX5_charging,_front_8.18.23.jpg' },
  'mercedes-maybach-s-class': { by: 'Callum Gill', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Mercedes-Maybach_S-Class_(Z223)_001.jpg' },
  'porsche-911-carrera': { by: 'Alexander Migl', license: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:2025_Porsche_992_Carrera_convertible_DSC_7026.jpg' },
};

export interface CarPhoto {
  src: string;
  credit?: { by: string; license: string; page: string };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Staff images first; otherwise the stock photo for this make and model, if we have one. */
export function carPhotos(v: { make: string; model: string; imageUrls: string[] }): CarPhoto[] {
  if (v.imageUrls.length > 0) return v.imageUrls.map((src) => ({ src }));
  const key = slug(`${v.make} ${v.model}`);
  return STOCK[key] ? [{ src: `/car-photos/${key}.jpg`, credit: STOCK[key] }] : [];
}
