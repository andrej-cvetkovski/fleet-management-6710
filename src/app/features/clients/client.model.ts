export interface ClientContact {
  name: string;
  /** e.g. "Dispatch", "Accounting" */
  role: string;
  phone: string;
  email: string;
}

export interface Client {
  id: string;
  name: string;
  street1: string;
  street2: string;
  postalCode: string;
  /** Points into the city lookup list; the country comes from the city. */
  cityId: string;
  vatNumber: string;
  /** Company ID on the TIMOCOM freight exchange. */
  timocomId: string;
  /** Stored without spaces. */
  iban: string;
  swift: string;
  contacts: ClientContact[];
  createdAt: string;
}

export type ClientInput = Omit<Client, 'id' | 'createdAt'>;
