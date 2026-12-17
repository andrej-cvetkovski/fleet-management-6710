import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Removes spaces and uppercases, e.g. "mk07 3000 ..." -> "MK073000...". */
export function compact(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

/** True when the IBAN has a valid shape and its mod-97 check digits are right. */
export function isValidIban(value: string): boolean {
  const iban = compact(value);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) {
    return false;
  }
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const digits = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  let remainder = 0;
  for (const digit of digits) {
    remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

/** "DE19700202700658214930" -> "DE19 7002 0270 0658 2149 30" */
export function formatIban(value: string): string {
  return compact(value).replace(/(.{4})(?=.)/g, '$1 ');
}

/** SWIFT/BIC: 4-letter bank, 2-letter country, 2-character location, optional 3-character branch. */
export function isValidSwift(value: string): boolean {
  return /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(compact(value));
}

/** Empty values pass; use Validators.required to make a field mandatory. */
export const ibanValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  !control.value || isValidIban(control.value) ? null : { iban: true };

export const swiftValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  !control.value || isValidSwift(control.value) ? null : { swift: true };

/** Phone numbers: digits with optional +, spaces, slashes, dashes and brackets. */
export const phoneValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  !control.value || /^\+?[\d\s/()-]{6,20}$/.test(control.value) ? null : { phone: true };
