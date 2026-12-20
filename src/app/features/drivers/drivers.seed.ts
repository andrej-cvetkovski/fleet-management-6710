import type { Driver } from './drivers.store';

/** Made-up drivers. Names match the sample loads on the dashboard. */
export function seedDrivers(): Driver[] {
  const d = (id: string, firstName: string, lastName: string, phones: string[], tractorId: string | null, active = true): Driver =>
    ({ id, firstName, lastName, phones, tractorId, active, createdAt: '2024-01-10T08:00:00Z' });

  return [
    d('d-01', 'Marko', 'Petrovski', ['+389 75 318 204', '+49 151 2284 7710'], 'v-t01'),
    d('d-02', 'Dejan', 'Ilievski', ['+389 78 442 917'], 'v-t02'),
    d('d-03', 'Goran', 'Stojanov', ['+389 76 205 331'], 'v-t03'),
    d('d-04', 'Igor', 'Trajkovski', ['+389 71 830 462', '+389 2 3071 455'], 'v-t04'),
    d('d-05', 'Nikola', 'Angelov', ['+389 70 915 278'], 'v-t05'),
    d('d-06', 'Aleksandar', 'Ristov', ['+389 77 604 119'], 'v-t06'),
    d('d-07', 'Filip', 'Georgiev', ['+389 75 127 640'], 'v-t07'),
    d('d-08', 'Stefan', 'Kostov', ['+389 78 390 552', '+43 664 518 2047', '+389 2 3071 460'], 'v-t08'),
    d('d-09', 'Bojan', 'Mitrevski', ['+389 71 266 803'], 'v-t10'),
    d('d-10', 'Darko', 'Spasovski', ['+389 76 718 245'], 'v-t11'),
    d('d-11', 'Zoran', 'Velkov', [], 'v-t14'),
    d('d-12', 'Kiril', 'Jovanovski', ['+389 77 152 386'], null),
    d('d-13', 'Vasko', 'Petkov', ['+389 75 640 271'], null, false),
  ];
}
