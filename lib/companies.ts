export const companies = [
  ["sekizde-sekiz", "Sekizde Sekiz"],
  ["logos", "Logos"],
] as const;

export type Company = (typeof companies)[number][0];
export const defaultCompany: Company = "sekizde-sekiz";

export function companyName(company: Company) {
  return companies.find(([key]) => key === company)![1];
}
