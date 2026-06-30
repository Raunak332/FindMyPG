import { z } from 'zod';

export const phoneSchema = z
  .string()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');

export const otpSchema = z.string().regex(/^\d{6}$/, 'OTP must be 6 digits');

export const fullNameSchema = z
  .string()
  .min(1, 'Name is required')
  .max(100, 'Name must be at most 100 characters')
  .regex(/^[a-zA-Z0-9 ]+$/, 'Name can only contain letters, numbers, and spaces');

export const ageSchema = z
  .number({ invalid_type_error: 'Age is required' })
  .int()
  .min(16, 'Age must be at least 16')
  .max(100, 'Age must be at most 100');

export const profileSetupSchema = z.object({
  fullName: fullNameSchema,
  age: ageSchema,
});

export const editProfileSchema = profileSetupSchema;

export type ProfileSetupForm = z.infer<typeof profileSetupSchema>;
