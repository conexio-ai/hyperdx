import { UserGroupInputSchema } from '@hyperdx/common-utils/dist/userGroups';
import express from 'express';
import { z } from 'zod/v3';
import { processRequest } from 'zod-express-middleware';

import {
  areTeamMembers,
  createUserGroup,
  deleteUserGroup,
  getUserGroups,
  updateUserGroup,
} from '@/controllers/userGroup';
import { getNonNullUserWithTeam } from '@/middleware/auth';
import { isDuplicateKeyError } from '@/utils/errors';
import { setBusinessContext } from '@/utils/instrumentation';
import { objectIdSchema } from '@/utils/zod';

// Every team member can manage groups, like the rest of team settings: groups
// only change what the "My groups" dashboards tab shows, not who can see what.
const router = express.Router();

const DUPLICATE_NAME = { message: 'A group with this name already exists' };
const NOT_TEAM_MEMBERS = { message: 'Members must be people on this team' };
const NOT_FOUND = { message: 'Group not found' };

const groupContext = (id: string, memberCount?: number) =>
  setBusinessContext({
    'hyperdx.user_group.id': id,
    'hyperdx.user_group.members.count': memberCount,
  });

router.get('/', async (req, res, next) => {
  try {
    const { teamId } = getNonNullUserWithTeam(req);
    return res.json(await getUserGroups(teamId));
  } catch (e) {
    next(e);
  }
});

router.post(
  '/',
  processRequest({ body: UserGroupInputSchema }),
  async (req, res, next) => {
    try {
      const { teamId, userId } = getNonNullUserWithTeam(req);
      if (!(await areTeamMembers(teamId, req.body.memberIds))) {
        return res.status(400).json(NOT_TEAM_MEMBERS);
      }
      const group = await createUserGroup(teamId, userId, req.body);
      groupContext(group.id, group.members.length);
      return res.json(group);
    } catch (e) {
      if (isDuplicateKeyError(e)) {
        return res.status(409).json(DUPLICATE_NAME);
      }
      next(e);
    }
  },
);

router.put(
  '/:id',
  processRequest({
    params: z.object({ id: objectIdSchema }),
    body: UserGroupInputSchema,
  }),
  async (req, res, next) => {
    try {
      const { teamId } = getNonNullUserWithTeam(req);
      groupContext(req.params.id);
      if (!(await areTeamMembers(teamId, req.body.memberIds))) {
        return res.status(400).json(NOT_TEAM_MEMBERS);
      }
      const group = await updateUserGroup(teamId, req.params.id, req.body);
      if (group == null) {
        return res.status(404).json(NOT_FOUND);
      }
      groupContext(group.id, group.members.length);
      return res.json(group);
    } catch (e) {
      if (isDuplicateKeyError(e)) {
        return res.status(409).json(DUPLICATE_NAME);
      }
      next(e);
    }
  },
);

router.delete(
  '/:id',
  processRequest({ params: z.object({ id: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      const { teamId } = getNonNullUserWithTeam(req);
      groupContext(req.params.id);
      if (!(await deleteUserGroup(teamId, req.params.id))) {
        return res.status(404).json(NOT_FOUND);
      }
      return res.status(204).send();
    } catch (e) {
      next(e);
    }
  },
);

export default router;
