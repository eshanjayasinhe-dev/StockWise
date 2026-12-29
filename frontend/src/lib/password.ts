export const passwordRequirements = [
  { id: "length", label: "At least 10 characters", check: (value: string) => value.length >= 10 },
  { id: "upper", label: "An uppercase letter", check: (value: string) => /[A-Z]/.test(value) },
  { id: "lower", label: "A lowercase letter", check: (value: string) => /[a-z]/.test(value) },
  { id: "number", label: "A number", check: (value: string) => /[0-9]/.test(value) },
  { id: "symbol", label: "A symbol", check: (value: string) => /[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/.test(value) },
] as const;

export function isStrongPassword(value: string) {
  return passwordRequirements.every((requirement) => requirement.check(value));
}
