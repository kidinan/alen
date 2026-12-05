/** What an admin must confirm before a guardian can be approved (an approved guardian receives SOS locations). */
export const GUARDIAN_CHECKS = [
  ["phone_called", "Called the volunteer on the phone number given"],
  ["id_seen", "Saw their government ID in person (name matches)"],
  ["reference_called", "Called the referee, who vouches for them"],
  ["briefed", "Briefed them on the code of conduct (go with someone, call 991, never confront, privacy)"],
] as const;

export type GuardianApplication = {
  fullName: string;
  phone: string;
  area: string;
  organisation: string;
  referenceName: string;
  referencePhone: string;
  agreedAt: string;
};
