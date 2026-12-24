// Request schemas for auth and users (UM-06: at least 8 characters, letters and numbers).
const { z } = require('zod');

const password = z
  .string({ required_error: 'Password is required.' })
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password must be at most 72 characters.')
  .regex(/[A-Za-z]/, 'Password must contain a letter.')
  .regex(/[0-9]/, 'Password must contain a number.');

const login = z.object({
  username: z.string({ required_error: 'Username is required.' }).trim().min(1, 'Username is required.'),
  password: z.string({ required_error: 'Password is required.' }).min(1, 'Password is required.'),
});

const changePassword = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: password,
});

const userBase = {
  fullName: z.string({ required_error: 'Full name is required.' }).trim().min(2, 'Full name is required.').max(100),
  email: z.string().trim().email('Enter a valid email address.').max(100).optional().or(z.literal('')),
  roleId: z.coerce.number({ invalid_type_error: 'Choose a role.' }).int().positive('Choose a role.'),
};

const createUser = z.object({
  username: z.string({ required_error: 'Username is required.' }).trim().min(3, 'Username must be at least 3 characters.')
    .max(50).regex(/^[a-zA-Z0-9._-]+$/, 'Username can use letters, numbers, dot, dash and underscore only.'),
  password,
  ...userBase,
});

const updateUser = z.object(userBase);
const setStatus = z.object({ isActive: z.boolean({ required_error: 'isActive is required.' }) });
const resetPassword = z.object({ newPassword: password });

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});

const auditQuery = listQuery.extend({
  userId: z.coerce.number().int().positive().optional(),
  action: z.enum(['LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'CREATE', 'UPDATE', 'DELETE', 'CANCEL']).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

module.exports = { password, login, changePassword, createUser, updateUser, setStatus, resetPassword, listQuery, auditQuery };
