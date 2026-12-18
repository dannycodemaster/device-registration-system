export type AccountType = 'ORGANIZATION' | 'INDIVIDUAL';

export type RegisteredUser = {
  id: string;
  name: string;
  email: string;
  accountType: AccountType;
  organizationName?: string;
  phone?: string;
  createdAt: string;
};

export type RegisterUserInput = {
  accountType: AccountType;
  name: string;
  email: string;
  password: string;
  organizationName?: string;
  phone?: string;
};
