import { z } from 'zod/v3';

import { isPersistableUserId, MAX_TAG_LENGTH } from './types';

export const MAX_USER_GROUP_NAME_LENGTH = 100;
const MAX_USER_GROUP_MEMBERS = 500;

/**
 * A named set of people on the team and the dashboard tag their dashboards
 * carry. Groups only choose what the "My groups" dashboards tab shows; every
 * team member can still open every dashboard.
 */
export const UserGroupInputSchema = z.object({
  name: z.string().trim().min(1).max(MAX_USER_GROUP_NAME_LENGTH),
  tag: z.string().trim().min(1).max(MAX_TAG_LENGTH),
  memberIds: z
    .array(z.string().refine(isPersistableUserId, 'Invalid user ID'))
    .max(MAX_USER_GROUP_MEMBERS),
});

export type UserGroupInput = z.infer<typeof UserGroupInputSchema>;

type UserGroupMember = {
  id: string;
  name?: string;
  email: string;
};

export type UserGroup = {
  id: string;
  name: string;
  tag: string;
  members: UserGroupMember[];
};
