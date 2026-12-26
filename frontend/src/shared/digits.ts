/** People write digits in either script. Records keep one form. */
export const latinDigits = (value: string) =>
  value.replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)));

/** The one check for phone numbers, for forms and for the mock API. */
export const phoneFormat = /^\+?[\d\s()-]{6,20}$/;
